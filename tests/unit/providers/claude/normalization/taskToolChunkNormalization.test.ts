import { TOOL_TODO_WRITE } from '@/core/tools/toolNames';
import type { StreamChunk } from '@/core/types';
import { ClaudeTaskToolNormalizer } from '@/providers/claude/normalization/ClaudeTaskToolNormalizer';
import { normalizeTaskToolChunk } from '@/providers/claude/normalization/taskToolChunkNormalization';

// Equivalent coverage to upstream's ClaudeExecutionEventNormalizer.test.ts
// (c59fbcd6): that file targets the post-2.0.42 execution layer which does not
// exist on this branch, so the stream-chunk hook is tested directly instead.
describe('normalizeTaskToolChunk', () => {
  it('adapts main-thread task mutations and preserves native payloads', () => {
    const normalizer = new ClaudeTaskToolNormalizer();

    const useChunk: StreamChunk = {
      type: 'tool_use',
      id: 'create-1',
      name: 'TaskCreate',
      input: { subject: 'Implement fix', activeForm: 'Implementing fix' },
    };
    const useResult = normalizeTaskToolChunk(useChunk, normalizer);
    expect(useResult).toHaveLength(1);
    expect(useResult[0]).toEqual(expect.objectContaining({
      type: 'tool_use',
      id: 'create-1',
      name: TOOL_TODO_WRITE,
      input: {
        todos: [{
          content: 'Implement fix',
          activeForm: 'Implementing fix',
          status: 'pending',
        }],
      },
      providerPayload: {
        rawName: 'TaskCreate',
        rawInput: { subject: 'Implement fix', activeForm: 'Implementing fix' },
      },
    }));

    const resultChunk: StreamChunk = {
      type: 'tool_result',
      id: 'create-1',
      content: 'Task #1 created successfully: Implement fix',
      toolUseResult: { task: { id: '1', subject: 'Implement fix' } },
    };
    const resultEvents = normalizeTaskToolChunk(resultChunk, normalizer);
    // Emits a refreshed TodoWrite snapshot first, then the original result.
    expect(resultEvents).toHaveLength(2);
    expect(resultEvents[0]).toEqual(expect.objectContaining({
      type: 'tool_use',
      id: 'create-1',
      name: TOOL_TODO_WRITE,
      input: {
        todos: [{
          id: '1',
          content: 'Implement fix',
          activeForm: 'Implementing fix',
          status: 'pending',
        }],
      },
      providerPayload: expect.objectContaining({
        rawName: 'TaskCreate',
        rawOutput: { task: { id: '1', subject: 'Implement fix' } },
      }),
    }));
    expect(resultEvents[1]).toBe(resultChunk);
  });

  it('passes non-task tool chunks through unchanged', () => {
    const normalizer = new ClaudeTaskToolNormalizer();

    const readChunk: StreamChunk = {
      type: 'tool_use',
      id: 'read-1',
      name: 'Read',
      input: { file_path: '/tmp/a.md' },
    };
    expect(normalizeTaskToolChunk(readChunk, normalizer)).toEqual([readChunk]);

    const readResult: StreamChunk = {
      type: 'tool_result',
      id: 'read-1',
      content: 'file contents',
    };
    expect(normalizeTaskToolChunk(readResult, normalizer)).toEqual([readResult]);
  });

  it('passes tool results with no tracked call through unchanged', () => {
    const normalizer = new ClaudeTaskToolNormalizer();
    const orphanResult: StreamChunk = {
      type: 'tool_result',
      id: 'unknown-1',
      content: 'Task #1 created successfully',
    };
    expect(normalizeTaskToolChunk(orphanResult, normalizer)).toEqual([orphanResult]);
  });

  it('does not add subagent task mutations to the main TodoWrite list', () => {
    const normalizer = new ClaudeTaskToolNormalizer();
    // Subagent tool calls arrive as subagent_tool_use chunks, which the hook
    // must leave untouched.
    const subagentChunk: StreamChunk = {
      type: 'subagent_tool_use',
      subagentId: 'agent-1',
      id: 'create-1',
      name: 'TaskCreate',
      input: { subject: 'Subagent work' },
    };
    expect(normalizeTaskToolChunk(subagentChunk, normalizer)).toEqual([subagentChunk]);

    // And the main-thread normalizer state must stay empty: a later main-thread
    // result for that id passes through untouched.
    const subagentResult: StreamChunk = {
      type: 'tool_result',
      id: 'create-1',
      content: 'Task #1 created successfully: Subagent work',
    };
    expect(normalizeTaskToolChunk(subagentResult, normalizer)).toEqual([subagentResult]);
  });

  it('passes non-tool chunks through unchanged', () => {
    const normalizer = new ClaudeTaskToolNormalizer();
    const textChunk: StreamChunk = { type: 'text', content: 'hello' };
    expect(normalizeTaskToolChunk(textChunk, normalizer)).toEqual([textChunk]);
  });
});
