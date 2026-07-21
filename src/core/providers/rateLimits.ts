import type { ProviderId } from './types';

/**
 * One plan rate-limit window (e.g. the Anthropic 5-hour window or the Codex
 * weekly window), normalized across providers.
 */
export interface RateLimitWindowInfo {
  /** Stable identifier used to merge partial updates (e.g. 'five_hour'). */
  id: string;
  /** Short human label shown in the tooltip (e.g. '5h', 'Weekly'). */
  label: string;
  /** Percentage of the window used, 0-100. */
  usedPercent: number;
  /** Epoch milliseconds when the window resets, if known. */
  resetsAt?: number;
}

export interface ProviderRateLimitState {
  windows: RateLimitWindowInfo[];
  /** Epoch milliseconds when this state was last updated. */
  updatedAt: number;
}

type RateLimitListener = (providerId: ProviderId) => void;

/**
 * Account-level plan rate-limit usage, shared across tabs/views of a provider.
 * Runtimes write into it (push notifications + pull refreshes); UI meters
 * subscribe. Windows merge by `id` so a partial push (single window) does not
 * wipe windows learned from a full pull.
 */
class RateLimitStore {
  private states = new Map<ProviderId, ProviderRateLimitState>();
  private listeners = new Set<RateLimitListener>();

  get(providerId: ProviderId): ProviderRateLimitState | null {
    return this.states.get(providerId) ?? null;
  }

  update(providerId: ProviderId, windows: RateLimitWindowInfo[]): void {
    if (windows.length === 0) {
      return;
    }
    const merged = new Map<string, RateLimitWindowInfo>();
    for (const window of this.states.get(providerId)?.windows ?? []) {
      merged.set(window.id, window);
    }
    for (const window of windows) {
      merged.set(window.id, window);
    }
    this.states.set(providerId, {
      windows: [...merged.values()],
      updatedAt: Date.now(),
    });
    for (const listener of [...this.listeners]) {
      try {
        listener(providerId);
      } catch {
        // Listeners must never break runtime message handling.
      }
    }
  }

  subscribe(listener: RateLimitListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Test-only reset. */
  clearAll(): void {
    this.states.clear();
  }
}

export const providerRateLimitStore = new RateLimitStore();
