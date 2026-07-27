import { toClaudeRuntimeModelId } from './modelSelection';
import { normalizeLegacyClaudeModelAlias } from './types/models';

/**
 * The concrete API model id a selected Claude model last resolved to.
 *
 * Why this is learned from the stream instead of looked up in a table:
 * `opus` / `sonnet` / `haiku` are server-side aliases, and Anthropic re-points
 * them on release day. Any mapping shipped inside the plugin is therefore
 * guaranteed to be stale exactly when the user most wants to know what they are
 * talking to. Every assistant message reports the model that answered, so we
 * keep the last answer per selection and show that instead of a guess.
 */
export interface ClaudeResolvedModel {
  /** Model id reported by the API, e.g. `claude-opus-5`. */
  modelId: string;
  /** Epoch ms of the response that reported it. */
  seenAt: number;
}

export type ClaudeResolvedModelIds = Record<string, ClaudeResolvedModel>;

/**
 * Canonical key for a model selection. Selections reach us in several shapes
 * (`opus`, an encoded selection id, a legacy alias); they all address the same
 * entry.
 */
export function claudeResolvedModelKey(model: string): string {
  return normalizeLegacyClaudeModelAlias(toClaudeRuntimeModelId(model)).trim();
}

export function normalizeClaudeResolvedModelIds(value: unknown): ClaudeResolvedModelIds {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  const resolved: ClaudeResolvedModelIds = {};
  for (const [rawKey, rawEntry] of Object.entries(value)) {
    if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
      continue;
    }

    const key = rawKey.trim();
    const { modelId, seenAt } = rawEntry as { modelId?: unknown; seenAt?: unknown };
    if (!key || typeof modelId !== 'string' || !modelId.trim()) {
      continue;
    }

    resolved[key] = {
      modelId: modelId.trim(),
      seenAt: typeof seenAt === 'number' && Number.isFinite(seenAt) && seenAt > 0 ? seenAt : 0,
    };
  }

  return resolved;
}

export function findClaudeResolvedModel(
  resolvedModelIds: ClaudeResolvedModelIds,
  model: string,
): ClaudeResolvedModel | null {
  return resolvedModelIds[claudeResolvedModelKey(model)] ?? null;
}
