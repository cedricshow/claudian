import {
  claudeRateLimitEventToWindow,
  claudeUsageResponseToWindows,
  normalizeResetTimestamp,
} from '@/providers/claude/runtime/claudeRateLimits';

describe('normalizeResetTimestamp', () => {
  it('converts epoch seconds to milliseconds', () => {
    expect(normalizeResetTimestamp(1_800_000_000)).toBe(1_800_000_000_000);
  });

  it('keeps epoch milliseconds as-is', () => {
    expect(normalizeResetTimestamp(1_800_000_000_000)).toBe(1_800_000_000_000);
  });

  it('parses ISO 8601 strings', () => {
    expect(normalizeResetTimestamp('2026-07-21T20:00:00Z')).toBe(Date.parse('2026-07-21T20:00:00Z'));
  });

  it('returns undefined for garbage', () => {
    expect(normalizeResetTimestamp('not-a-date')).toBeUndefined();
    expect(normalizeResetTimestamp(null)).toBeUndefined();
    expect(normalizeResetTimestamp(-5)).toBeUndefined();
  });
});

describe('claudeRateLimitEventToWindow', () => {
  it('maps a five_hour event with utilization and reset', () => {
    expect(claudeRateLimitEventToWindow({
      status: 'allowed',
      rateLimitType: 'five_hour',
      utilization: 42.6,
      resetsAt: 1_800_000_000,
    })).toEqual({
      id: 'five_hour',
      label: '5h',
      usedPercent: 43,
      resetsAt: 1_800_000_000_000,
    });
  });

  it('labels weekly window types', () => {
    expect(claudeRateLimitEventToWindow({ rateLimitType: 'seven_day', utilization: 61 })).toEqual({
      id: 'seven_day',
      label: 'Weekly',
      usedPercent: 61,
    });
  });

  it('scales fractional utilization (0-1) from live events to a percentage', () => {
    // A real rate_limit_event reports utilization as a 0-1 fraction
    // (e.g. 0.8 with surpassedThreshold 0.75), not a 0-100 percentage.
    expect(claudeRateLimitEventToWindow({
      status: 'allowed_warning',
      rateLimitType: 'seven_day',
      utilization: 0.8,
      resetsAt: 1_786_842_000,
    })).toEqual({
      id: 'seven_day',
      label: 'Weekly',
      usedPercent: 80,
      resetsAt: 1_786_842_000_000,
    });
  });

  it('returns null without utilization', () => {
    expect(claudeRateLimitEventToWindow({ status: 'allowed', rateLimitType: 'five_hour' })).toBeNull();
    expect(claudeRateLimitEventToWindow(undefined)).toBeNull();
  });
});

describe('claudeUsageResponseToWindows', () => {
  it('maps five_hour and seven_day windows from the usage response', () => {
    const windows = claudeUsageResponseToWindows({
      rate_limits_available: true,
      rate_limits: {
        five_hour: { utilization: 32, resets_at: '2026-07-21T20:00:00Z' },
        seven_day: { utilization: 58.4, resets_at: '2026-07-24T09:00:00Z' },
        seven_day_opus: null,
      },
    });

    expect(windows).toEqual([
      { id: 'five_hour', label: '5h', usedPercent: 32, resetsAt: Date.parse('2026-07-21T20:00:00Z') },
      { id: 'seven_day', label: 'Weekly', usedPercent: 58, resetsAt: Date.parse('2026-07-24T09:00:00Z') },
    ]);
  });

  it('includes model-scoped weekly windows', () => {
    const windows = claudeUsageResponseToWindows({
      rate_limits_available: true,
      rate_limits: {
        model_scoped: [{ display_name: 'Fable', utilization: 12, resets_at: null }],
      },
    });

    expect(windows).toEqual([
      { id: 'model_scoped:Fable', label: 'Fable weekly', usedPercent: 12 },
    ]);
  });

  it('returns [] when rate limits are unavailable or malformed', () => {
    expect(claudeUsageResponseToWindows({ rate_limits_available: false, rate_limits: null })).toEqual([]);
    expect(claudeUsageResponseToWindows({ rate_limits: 'nope' })).toEqual([]);
    expect(claudeUsageResponseToWindows(null)).toEqual([]);
  });
});
