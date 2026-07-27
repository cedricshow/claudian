import {
  claudeResolvedModelKey,
  findClaudeResolvedModel,
  normalizeClaudeResolvedModelIds,
} from '../../../../src/providers/claude/resolvedModels';

describe('claudeResolvedModelKey', () => {
  it('keys aliases by their canonical form', () => {
    expect(claudeResolvedModelKey('opus')).toBe('opus');
    expect(claudeResolvedModelKey('  Opus  ')).toBe('opus');
  });

  it('keys concrete model ids by the id itself', () => {
    expect(claudeResolvedModelKey('claude-opus-5')).toBe('claude-opus-5');
  });
});

describe('normalizeClaudeResolvedModelIds', () => {
  it('returns an empty map for non-object input', () => {
    expect(normalizeClaudeResolvedModelIds(undefined)).toEqual({});
    expect(normalizeClaudeResolvedModelIds(null)).toEqual({});
    expect(normalizeClaudeResolvedModelIds('opus')).toEqual({});
    expect(normalizeClaudeResolvedModelIds([])).toEqual({});
  });

  it('keeps well-formed entries and trims them', () => {
    expect(normalizeClaudeResolvedModelIds({
      opus: { modelId: ' claude-opus-5 ', seenAt: 1785100000000 },
    })).toEqual({
      opus: { modelId: 'claude-opus-5', seenAt: 1785100000000 },
    });
  });

  it('drops entries without a usable model id', () => {
    expect(normalizeClaudeResolvedModelIds({
      opus: { modelId: '   ', seenAt: 1 },
      sonnet: { seenAt: 1 },
      haiku: 'claude-haiku-4-5',
      '': { modelId: 'claude-opus-5', seenAt: 1 },
    })).toEqual({});
  });

  it('defaults an unusable timestamp to zero rather than dropping the mapping', () => {
    expect(normalizeClaudeResolvedModelIds({
      opus: { modelId: 'claude-opus-5', seenAt: 'yesterday' },
    })).toEqual({
      opus: { modelId: 'claude-opus-5', seenAt: 0 },
    });
  });
});

describe('findClaudeResolvedModel', () => {
  const resolved = {
    opus: { modelId: 'claude-opus-5', seenAt: 1785100000000 },
  };

  it('finds an entry regardless of the casing or padding of the lookup', () => {
    expect(findClaudeResolvedModel(resolved, ' OPUS ')?.modelId).toBe('claude-opus-5');
  });

  it('returns null for an unseen selection', () => {
    expect(findClaudeResolvedModel(resolved, 'haiku')).toBeNull();
  });
});
