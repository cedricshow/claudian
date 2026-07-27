import type { ProviderHost } from '../../../core/providers/ProviderHost';
import {
  claudeResolvedModelKey,
  findClaudeResolvedModel,
} from '../resolvedModels';
import { getClaudeProviderSettings, updateClaudeProviderSettings } from '../settings';

/**
 * Persists which concrete model id each Claude selection resolves to.
 *
 * Every assistant message reports a model, so this is called many times per
 * turn. The in-memory mirror keeps the common case (nothing changed) free of
 * settings writes; only a genuine change — first sighting, or the day Anthropic
 * re-points an alias — touches disk and refreshes the picker.
 */
export class ClaudeResolvedModelRecorder {
  private lastRecorded = new Map<string, string>();

  constructor(private readonly host: ProviderHost) {}

  record(intendedModel: string, actualModel: string): void {
    const key = claudeResolvedModelKey(intendedModel);
    if (!key || !actualModel) {
      return;
    }
    if (this.lastRecorded.get(key) === actualModel) {
      return;
    }
    this.lastRecorded.set(key, actualModel);

    void this.persist(key, intendedModel, actualModel);
  }

  private async persist(key: string, intendedModel: string, actualModel: string): Promise<void> {
    let changed = false;

    await this.host.mutateSettingsConditionally(settings => {
      const existing = findClaudeResolvedModel(
        getClaudeProviderSettings(settings).resolvedModelIds,
        intendedModel,
      );
      if (existing?.modelId === actualModel) {
        return false;
      }

      updateClaudeProviderSettings(settings, {
        resolvedModelIds: {
          ...getClaudeProviderSettings(settings).resolvedModelIds,
          [key]: { modelId: actualModel, seenAt: Date.now() },
        },
      });
      changed = true;
      return true;
    });

    if (changed) {
      this.host.notifyProviderChatOptionsChanged('claude');
    }
  }
}
