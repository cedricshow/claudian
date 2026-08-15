import type { RateLimitWindowInfo } from '../../../core/providers/rateLimits';

const WINDOW_LABELS: Record<string, string> = {
  five_hour: '5h',
  seven_day: 'Weekly',
  seven_day_opus: 'Opus weekly',
  seven_day_sonnet: 'Sonnet weekly',
  seven_day_overage_included: 'Overage weekly',
  overage: 'Overage',
};

function normalizeUtilization(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return Math.min(100, Math.round(value));
}

/** Accepts epoch seconds, epoch milliseconds, or an ISO 8601 string. */
export function normalizeResetTimestamp(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value < 1e12 ? value * 1000 : value;
  }
  if (typeof value === 'string' && value) {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? undefined : parsed;
  }
  return undefined;
}

/**
 * Maps an SDK `rate_limit_event` payload (SDKRateLimitInfo) to a single
 * normalized window. Returns null when there is no utilization to show.
 */
export function claudeRateLimitEventToWindow(info: unknown): RateLimitWindowInfo | null {
  if (!info || typeof info !== 'object') {
    return null;
  }
  const record = info as Record<string, unknown>;
  // Live rate_limit_event payloads report utilization as a 0-1 fraction
  // (surpassedThreshold uses the same scale); the pull-side usage response
  // uses 0-100. Values <= 1 can only mean the fractional scale here.
  const rawUtilization = record.utilization;
  const scaled = typeof rawUtilization === 'number' && rawUtilization <= 1
    ? rawUtilization * 100
    : rawUtilization;
  const usedPercent = normalizeUtilization(scaled);
  if (usedPercent === null) {
    return null;
  }
  const rateLimitType = typeof record.rateLimitType === 'string' ? record.rateLimitType : 'five_hour';
  const resetsAt = normalizeResetTimestamp(record.resetsAt);
  return {
    id: rateLimitType,
    label: WINDOW_LABELS[rateLimitType] ?? rateLimitType,
    usedPercent,
    ...(resetsAt !== undefined ? { resetsAt } : {}),
  };
}

interface UsageWindowShape {
  utilization?: number | null;
  resets_at?: string | null;
}

/**
 * Maps the experimental get-usage response (SDKControlGetUsageResponse) to
 * normalized windows. Returns [] when rate limits are unavailable (API key,
 * Bedrock, Vertex) or the response shape is unexpected.
 */
export function claudeUsageResponseToWindows(response: unknown): RateLimitWindowInfo[] {
  if (!response || typeof response !== 'object') {
    return [];
  }
  const record = response as Record<string, unknown>;
  if (record.rate_limits_available === false) {
    return [];
  }
  const rateLimits = record.rate_limits;
  if (!rateLimits || typeof rateLimits !== 'object') {
    return [];
  }
  const limits = rateLimits as Record<string, unknown>;

  const windows: RateLimitWindowInfo[] = [];
  const pushWindow = (id: string, label: string, window: unknown): void => {
    if (!window || typeof window !== 'object') {
      return;
    }
    const shape = window as UsageWindowShape;
    const usedPercent = normalizeUtilization(shape.utilization);
    if (usedPercent === null) {
      return;
    }
    const resetsAt = normalizeResetTimestamp(shape.resets_at);
    windows.push({
      id,
      label,
      usedPercent,
      ...(resetsAt !== undefined ? { resetsAt } : {}),
    });
  };

  pushWindow('five_hour', WINDOW_LABELS.five_hour, limits.five_hour);
  pushWindow('seven_day', WINDOW_LABELS.seven_day, limits.seven_day);
  pushWindow('seven_day_opus', WINDOW_LABELS.seven_day_opus, limits.seven_day_opus);
  pushWindow('seven_day_sonnet', WINDOW_LABELS.seven_day_sonnet, limits.seven_day_sonnet);

  if (Array.isArray(limits.model_scoped)) {
    for (const entry of limits.model_scoped) {
      if (!entry || typeof entry !== 'object') {
        continue;
      }
      const scoped = entry as Record<string, unknown>;
      const displayName = typeof scoped.display_name === 'string' && scoped.display_name
        ? scoped.display_name
        : 'Model';
      pushWindow(`model_scoped:${displayName}`, `${displayName} weekly`, scoped);
    }
  }

  return windows;
}
