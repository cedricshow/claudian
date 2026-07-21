import { codexRateLimitsToWindows } from '@/providers/codex/runtime/codexRateLimits';

describe('codexRateLimitsToWindows', () => {
  it('maps primary and secondary windows from a snapshot nested under rateLimits', () => {
    const windows = codexRateLimitsToWindows({
      rateLimits: {
        primary: { usedPercent: 17.2, windowMinutes: 300, resetsAt: '2026-07-21T20:00:00Z' },
        secondary: { usedPercent: 63, windowMinutes: 10080, resetsAt: '2026-07-25T00:00:00Z' },
      },
    });

    expect(windows).toEqual([
      { id: 'primary', label: '5h', usedPercent: 17, resetsAt: Date.parse('2026-07-21T20:00:00Z') },
      { id: 'secondary', label: 'Weekly', usedPercent: 63, resetsAt: Date.parse('2026-07-25T00:00:00Z') },
    ]);
  });

  it('accepts a bare snapshot and snake_case fields', () => {
    const windows = codexRateLimitsToWindows({
      primary: { used_percent: 5, window_minutes: 300 },
    });

    expect(windows).toEqual([
      { id: 'primary', label: '5h', usedPercent: 5 },
    ]);
  });

  it('converts epoch-second resets to milliseconds', () => {
    const windows = codexRateLimitsToWindows({
      primary: { usedPercent: 10, windowMinutes: 300, resetsAt: 1_800_000_000 },
    });

    expect(windows[0].resetsAt).toBe(1_800_000_000_000);
  });

  it('falls back to default labels without windowMinutes', () => {
    const windows = codexRateLimitsToWindows({
      primary: { usedPercent: 1 },
      secondary: { usedPercent: 2 },
    });

    expect(windows.map(w => w.label)).toEqual(['5h', 'Weekly']);
  });

  it('returns [] for unknown shapes', () => {
    expect(codexRateLimitsToWindows(null)).toEqual([]);
    expect(codexRateLimitsToWindows({})).toEqual([]);
    expect(codexRateLimitsToWindows({ primary: { resetsAt: 'x' } })).toEqual([]);
  });
});
