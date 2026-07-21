import { spawn } from 'child_process';

import type { ProviderHost } from '../../../core/providers/ProviderHost';
import type { ProviderTransitionOwnerContext } from '../../../core/providers/types';
import { resolveWindowsCmdShimSpawnSpec } from '../../../utils/windowsCmdShim';
import {
  type CodexDiscoveredModel,
  normalizeCodexDiscoveredModels,
} from '../models';
import { getCodexProviderSettings } from '../settings';
import { CodexAppServerProcess } from './CodexAppServerProcess';
import {
  initializeCodexAppServerTransport,
  resolveCodexAppServerLaunchSpec,
} from './codexAppServerSupport';
import type { ModelListResult } from './codexAppServerTypes';
import { CODEX_APP_SERVER_ARGS } from './CodexLaunchSpecBuilder';
import type { CodexLaunchSpec } from './codexLaunchTypes';
import { CodexRpcTransport } from './CodexRpcTransport';

export type CodexModelDiscoveryResult =
  | {
    kind: 'completed';
    diagnostics?: string;
    models: CodexDiscoveredModel[];
  }
  | {
    kind: 'skipped';
    reason: 'provider-disabled';
  };

export interface CodexModelDiscoveryServiceLike {
  discoverModels(
    signal?: AbortSignal,
    context?: ProviderTransitionOwnerContext,
  ): Promise<CodexModelDiscoveryResult>;
}

const MODEL_LIST_PAGE_SIZE = 100;
const CODEX_MODEL_CATALOG_MAX_BYTES = 5 * 1024 * 1024;
const CODEX_MODEL_CATALOG_TIMEOUT_MS = 30_000;

/**
 * Reads per-model context windows from `codex debug models`; the app-server
 * model/list response does not expose them.
 */
function discoverCodexModelContextWindows(
  launchSpec: CodexLaunchSpec,
): Promise<Map<string, number>> {
  return new Promise(resolve => {
    const debugLaunchSpec: CodexLaunchSpec = {
      ...launchSpec,
      args: [
        ...launchSpec.args.slice(0, -CODEX_APP_SERVER_ARGS.length),
        'debug',
        'models',
      ],
    };
    const resolvedSpawnSpec = resolveWindowsCmdShimSpawnSpec(debugLaunchSpec);
    const proc = spawn(resolvedSpawnSpec.command, resolvedSpawnSpec.args, {
      stdio: ['ignore', 'pipe', 'ignore'],
      cwd: debugLaunchSpec.spawnCwd,
      env: debugLaunchSpec.env,
      windowsHide: true,
      ...(resolvedSpawnSpec.windowsVerbatimArguments ? { windowsVerbatimArguments: true } : {}),
    });

    let stdout = '';
    let settled = false;
    const finish = (result: Map<string, number>) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(result);
    };
    const timer = window.setTimeout(() => {
      proc.kill('SIGKILL');
      finish(new Map());
    }, CODEX_MODEL_CATALOG_TIMEOUT_MS);

    proc.stdout?.on('data', (chunk: Buffer | string) => {
      if (stdout.length >= CODEX_MODEL_CATALOG_MAX_BYTES) return;
      stdout += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
      if (stdout.length > CODEX_MODEL_CATALOG_MAX_BYTES) {
        stdout = stdout.slice(0, CODEX_MODEL_CATALOG_MAX_BYTES);
      }
    });
    proc.on('error', () => finish(new Map()));
    proc.on('close', code => {
      if (code !== 0) {
        finish(new Map());
        return;
      }
      try {
        const parsed: unknown = JSON.parse(stdout);
        const models = Array.isArray((parsed as { models?: unknown })?.models)
          ? (parsed as { models: unknown[] }).models
          : [];
        finish(new Map(models.flatMap((entry): Array<[string, number]> => {
          const record = entry as { slug?: unknown; context_window?: unknown; effective_context_window_percent?: unknown } | null;
          const model = typeof record?.slug === 'string' ? record.slug.trim() : '';
          const contextWindow = record?.context_window;
          const effectivePercent = record?.effective_context_window_percent;
          const effectiveContextWindow = typeof contextWindow === 'number'
            && Number.isFinite(contextWindow)
            && contextWindow > 0
            ? Math.floor(contextWindow * (
              typeof effectivePercent === 'number'
                && Number.isFinite(effectivePercent)
                && effectivePercent > 0
                && effectivePercent <= 100
                ? effectivePercent
                : 100
            ) / 100)
            : 0;
          return model && effectiveContextWindow > 0 ? [[model, effectiveContextWindow]] : [];
        })));
      } catch {
        finish(new Map());
      }
    });
  });
}

export class CodexModelDiscoveryService implements CodexModelDiscoveryServiceLike {
  constructor(private readonly plugin: ProviderHost) {}

  async discoverModels(
    signal?: AbortSignal,
    context?: ProviderTransitionOwnerContext,
  ): Promise<CodexModelDiscoveryResult> {
    if (!getCodexProviderSettings(this.plugin.settings).enabled) {
      return { kind: 'skipped', reason: 'provider-disabled' };
    }

    if (signal?.aborted) {
      return {
        kind: 'completed',
        diagnostics: 'Codex model discovery was cancelled',
        models: [],
      };
    }

    let process: CodexAppServerProcess | null = null;
    let transport: CodexRpcTransport | null = null;
    let abortListener: (() => void) | null = null;

    try {
      const launchSpec = await resolveCodexAppServerLaunchSpec(
        this.plugin,
        'codex',
        context,
      );
      if (signal?.aborted) {
        return {
          kind: 'completed',
          diagnostics: 'Codex model discovery was cancelled',
          models: [],
        };
      }
      process = new CodexAppServerProcess(launchSpec);
      process.start();
      transport = new CodexRpcTransport(process);
      transport.start();

      abortListener = () => {
        transport?.dispose();
        if (process) {
          void process.shutdown().catch(() => {});
        }
      };
      signal?.addEventListener('abort', abortListener, { once: true });

      await initializeCodexAppServerTransport(transport);

      if (signal?.aborted) {
        return {
          kind: 'completed',
          diagnostics: 'Codex model discovery was cancelled',
          models: [],
        };
      }

      const entries: unknown[] = [];
      const seenCursors = new Set<string>();
      let cursor: string | null = null;
      do {
        const result: ModelListResult = await transport.request<ModelListResult>('model/list', {
          ...(cursor ? { cursor } : {}),
          includeHidden: false,
          limit: MODEL_LIST_PAGE_SIZE,
        });
        entries.push(...result.data);

        const nextCursor: string | null = typeof result.nextCursor === 'string' && result.nextCursor.trim()
          ? result.nextCursor
          : null;
        if (nextCursor && seenCursors.has(nextCursor)) {
          throw new Error('Codex model/list returned a repeated cursor');
        }
        if (nextCursor) {
          seenCursors.add(nextCursor);
        }
        cursor = nextCursor;

        if (signal?.aborted) {
          return {
            kind: 'completed',
            diagnostics: 'Codex model discovery was cancelled',
            models: [],
          };
        }
      } while (cursor);

      const contextWindows = await discoverCodexModelContextWindows(launchSpec);
      const entriesWithContextWindows = contextWindows.size === 0
        ? entries
        : entries.map(entry => {
          if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
            return entry;
          }
          const record = entry as Record<string, unknown>;
          const model = typeof record.model === 'string'
            ? record.model
            : typeof record.id === 'string' ? record.id : '';
          const contextWindow = contextWindows.get(model);
          return contextWindow ? { ...record, contextWindow } : entry;
        });
      return {
        kind: 'completed',
        models: normalizeCodexDiscoveredModels(entriesWithContextWindows),
      };
    } catch (error) {
      if (signal?.aborted) {
        return {
          kind: 'completed',
          diagnostics: 'Codex model discovery was cancelled',
          models: [],
        };
      }
      const message = error instanceof Error ? error.message : 'Codex model discovery failed';
      const stderr = process?.getStderrSnapshot() ?? '';
      return {
        diagnostics: stderr ? `${message}\n\n${stderr}` : message,
        kind: 'completed',
        models: [],
      };
    } finally {
      if (abortListener && signal) {
        signal.removeEventListener('abort', abortListener);
      }
      transport?.dispose();
      if (process) {
        await process.shutdown().catch(() => {});
      }
    }
  }
}
