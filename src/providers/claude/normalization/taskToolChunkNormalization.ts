import type { StreamChunk } from '../../../core/types';
import type { ClaudeTaskToolNormalizer } from './ClaudeTaskToolNormalizer';

/**
 * Routes stream chunks through the Claude task tool normalizer so incremental
 * TaskCreate / TaskGet / TaskList / TaskUpdate tool calls render as TodoWrite
 * progress. Non-task chunks pass through unchanged.
 *
 * Backported from upstream c59fbcd6 (#1019); upstream mounts this inside
 * ClaudeExecutionEventNormalizer, which does not exist on this branch.
 */
export function normalizeTaskToolChunk(
  chunk: StreamChunk,
  normalizer: ClaudeTaskToolNormalizer,
): StreamChunk[] {
  if (chunk.type === 'tool_use') {
    const normalized = normalizer.normalizeToolUse(chunk.id, chunk.name, chunk.input);
    if (!normalized) return [chunk];
    return [{
      ...chunk,
      name: normalized.name,
      input: normalized.input,
      providerPayload: normalized.providerPayload,
    }];
  }

  if (chunk.type === 'tool_result') {
    const normalized = normalizer.normalizeToolResult(
      chunk.id,
      chunk.toolUseResult,
      {
        fallbackContent: chunk.content,
        isError: chunk.isError,
      },
    );
    if (!normalized) return [chunk];
    return [
      {
        type: 'tool_use',
        id: chunk.id,
        name: normalized.name,
        input: normalized.input,
        providerPayload: normalized.providerPayload,
      },
      chunk,
    ];
  }

  return [chunk];
}
