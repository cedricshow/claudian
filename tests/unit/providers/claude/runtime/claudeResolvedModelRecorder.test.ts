import type { ProviderHost } from '../../../../../src/core/providers/ProviderHost';
import { ClaudeResolvedModelRecorder } from '../../../../../src/providers/claude/runtime/claudeResolvedModelRecorder';
import { getClaudeProviderSettings } from '../../../../../src/providers/claude/settings';

/** Lets the recorder's floating persist promise settle. */
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

function createHost() {
  const settings = { providerConfigs: { claude: {} } } as unknown as Parameters<
    Parameters<ProviderHost['mutateSettingsConditionally']>[0]
  >[0];

  const mutateSettingsConditionally = jest.fn(async (
    mutation: (value: typeof settings) => boolean | Promise<boolean>,
  ) => {
    await mutation(settings);
  });

  const notifyProviderChatOptionsChanged = jest.fn();

  const host = {
    settings,
    mutateSettingsConditionally,
    notifyProviderChatOptionsChanged,
  } as unknown as ProviderHost;

  return { host, settings, mutateSettingsConditionally, notifyProviderChatOptionsChanged };
}

describe('ClaudeResolvedModelRecorder', () => {
  it('persists the model an alias resolved to and refreshes the picker', async () => {
    const { host, settings, notifyProviderChatOptionsChanged } = createHost();

    new ClaudeResolvedModelRecorder(host).record('opus', 'claude-opus-5');
    await flush();

    expect(getClaudeProviderSettings(settings).resolvedModelIds.opus?.modelId)
      .toBe('claude-opus-5');
    expect(notifyProviderChatOptionsChanged).toHaveBeenCalledWith('claude');
  });

  it('does not touch settings when the same resolution repeats', async () => {
    const { host, mutateSettingsConditionally } = createHost();
    const recorder = new ClaudeResolvedModelRecorder(host);

    recorder.record('opus', 'claude-opus-5');
    await flush();
    recorder.record('opus', 'claude-opus-5');
    recorder.record('opus', 'claude-opus-5');
    await flush();

    // Every assistant message reports a model; only the first is a change.
    expect(mutateSettingsConditionally).toHaveBeenCalledTimes(1);
  });

  it('records the new id when an alias is re-pointed', async () => {
    const { host, settings } = createHost();
    const recorder = new ClaudeResolvedModelRecorder(host);

    recorder.record('opus', 'claude-opus-5');
    await flush();
    recorder.record('opus', 'claude-opus-6');
    await flush();

    expect(getClaudeProviderSettings(settings).resolvedModelIds.opus?.modelId)
      .toBe('claude-opus-6');
  });

  it('tracks selections independently', async () => {
    const { host, settings } = createHost();
    const recorder = new ClaudeResolvedModelRecorder(host);

    recorder.record('opus', 'claude-opus-5');
    await flush();
    recorder.record('sonnet', 'claude-sonnet-5');
    await flush();

    const resolved = getClaudeProviderSettings(settings).resolvedModelIds;
    expect(resolved.opus?.modelId).toBe('claude-opus-5');
    expect(resolved.sonnet?.modelId).toBe('claude-sonnet-5');
  });

  it('ignores an empty resolution', async () => {
    const { host, mutateSettingsConditionally } = createHost();

    new ClaudeResolvedModelRecorder(host).record('opus', '');
    await flush();

    expect(mutateSettingsConditionally).not.toHaveBeenCalled();
  });
});
