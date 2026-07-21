import type { RateLimitWindowInfo } from '../../../core/providers/rateLimits';

function readNumber(record: Record<string, unknown>, ...keys: string[]): number | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
  }
  return null;
}

function readResetsAt(record: Record<string, unknown>): number | undefined {
  const raw = record.resetsAt ?? record.resets_at;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw < 1e12 ? raw * 1000 : raw;
  }
  if (typeof raw === 'string' && raw) {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) {
      return parsed;
    }
  }
  const inSeconds = readNumber(record, 'resetsInSeconds', 'resets_in_seconds');
  if (inSeconds !== null && inSeconds >= 0) {
    return Date.now() + inSeconds * 1000;
  }
  return undefined;
}

function windowLabel(record: Record<string, unknown>, fallback: string): string {
  const minutes = readNumber(record, 'windowMinutes', 'window_minutes', 'windowDurationMins', 'window_duration_mins');
  if (minutes === null || minutes <= 0) {
    return fallback;
  }
  if (minutes >= 10080) {
    const weeks = Math.round(minutes / 10080);
    return weeks <= 1 ? 'Weekly' : `${weeks}w`;
  }
  if (minutes >= 1440) {
    return `${Math.round(minutes / 1440)}d`;
  }
  return `${Math.round(minutes / 60)}h`;
}

function toWindow(id: string, fallbackLabel: string, value: unknown): RateLimitWindowInfo | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const record = value as Record<string, unknown>;
  const usedPercent = readNumber(record, 'usedPercent', 'used_percent');
  if (usedPercent === null || usedPercent < 0) {
    return null;
  }
  const resetsAt = readResetsAt(record);
  return {
    id,
    label: windowLabel(record, fallbackLabel),
    usedPercent: Math.min(100, Math.round(usedPercent)),
    ...(resetsAt !== undefined ? { resetsAt } : {}),
  };
}

/**
 * Parses `account/rateLimits/updated` notification params or the
 * `account/rateLimits/read` response into normalized windows. Both carry a
 * RateLimitSnapshot ({ primary, secondary }), possibly nested under
 * `rateLimits`. Returns [] on unknown shapes.
 */
export function codexRateLimitsToWindows(payload: unknown): RateLimitWindowInfo[] {
  if (!payload || typeof payload !== 'object') {
    return [];
  }
  const record = payload as Record<string, unknown>;
  const snapshot = (record.rateLimits && typeof record.rateLimits === 'object')
    ? record.rateLimits as Record<string, unknown>
    : record;

  const windows: RateLimitWindowInfo[] = [];
  const primary = toWindow('primary', '5h', snapshot.primary);
  if (primary) {
    windows.push(primary);
  }
  const secondary = toWindow('secondary', 'Weekly', snapshot.secondary);
  if (secondary) {
    windows.push(secondary);
  }
  return windows;
}
