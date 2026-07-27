import { getClaudeModelOptions } from '../../../../src/providers/claude/modelOptions';

const settingsWithResolved = (resolvedModelIds: Record<string, unknown>) => ({
  providerConfigs: {
    claude: { resolvedModelIds },
  },
});

describe('getClaudeModelOptions resolved-model detail', () => {
  it('annotates an alias with the model id it resolved to', () => {
    const options = getClaudeModelOptions(settingsWithResolved({
      opus: { modelId: 'claude-opus-5', seenAt: 1785100000000 },
    }));

    expect(options.find(option => option.value === 'opus')?.detail).toBe('claude-opus-5');
  });

  it('leaves selections with no recorded resolution undecorated', () => {
    const options = getClaudeModelOptions(settingsWithResolved({
      opus: { modelId: 'claude-opus-5', seenAt: 1785100000000 },
    }));

    expect(options.find(option => option.value === 'sonnet')?.detail).toBeUndefined();
  });

  it('omits the detail when it would merely repeat the selection', () => {
    // A selection that already names a concrete id gains nothing from an
    // annotation saying it resolved to itself.
    const options = getClaudeModelOptions({
      ...settingsWithResolved({
        'claude-opus-5': { modelId: 'claude-opus-5', seenAt: 1785100000000 },
      }),
      providerConfigs: {
        claude: {
          customModels: 'claude-opus-5',
          resolvedModelIds: {
            'claude-opus-5': { modelId: 'claude-opus-5', seenAt: 1785100000000 },
          },
        },
      },
    });

    const option = options.find(entry => entry.value.includes('claude-opus-5'));
    expect(option).toBeDefined();
    expect(option?.detail).toBeUndefined();
  });
});
