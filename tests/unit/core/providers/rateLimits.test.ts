import { providerRateLimitStore } from '@/core/providers/rateLimits';

describe('providerRateLimitStore', () => {
  beforeEach(() => {
    providerRateLimitStore.clearAll();
  });

  it('stores windows per provider and notifies subscribers', () => {
    const seen: string[] = [];
    const unsubscribe = providerRateLimitStore.subscribe((providerId) => {
      seen.push(providerId);
    });

    providerRateLimitStore.update('claude', [{ id: 'five_hour', label: '5h', usedPercent: 40 }]);

    expect(seen).toEqual(['claude']);
    expect(providerRateLimitStore.get('claude')?.windows).toEqual([
      { id: 'five_hour', label: '5h', usedPercent: 40 },
    ]);
    expect(providerRateLimitStore.get('codex')).toBeNull();
    unsubscribe();
  });

  it('merges partial updates by window id', () => {
    providerRateLimitStore.update('claude', [
      { id: 'five_hour', label: '5h', usedPercent: 40 },
      { id: 'seven_day', label: 'Weekly', usedPercent: 20 },
    ]);
    providerRateLimitStore.update('claude', [
      { id: 'five_hour', label: '5h', usedPercent: 55, resetsAt: 123 },
    ]);

    expect(providerRateLimitStore.get('claude')?.windows).toEqual([
      { id: 'five_hour', label: '5h', usedPercent: 55, resetsAt: 123 },
      { id: 'seven_day', label: 'Weekly', usedPercent: 20 },
    ]);
  });

  it('ignores empty updates', () => {
    providerRateLimitStore.update('claude', []);
    expect(providerRateLimitStore.get('claude')).toBeNull();
  });

  it('stops notifying after unsubscribe', () => {
    const seen: string[] = [];
    const unsubscribe = providerRateLimitStore.subscribe((providerId) => {
      seen.push(providerId);
    });
    unsubscribe();
    providerRateLimitStore.update('codex', [{ id: 'primary', label: '5h', usedPercent: 1 }]);
    expect(seen).toEqual([]);
  });
});
