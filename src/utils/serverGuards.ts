export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly maxBuckets: number;

  constructor(options: { windowMs: number; maxRequests: number; maxBuckets?: number }) {
    this.windowMs = Math.max(1000, options.windowMs);
    this.maxRequests = Math.max(1, options.maxRequests);
    this.maxBuckets = Math.max(100, options.maxBuckets ?? 5000);
  }

  check(key: string, nowMs = Date.now()): RateLimitResult {
    const bucketKey = key.trim() || 'anonymous';
    const cutoff = nowMs - this.windowMs;
    const prev = this.hits.get(bucketKey) ?? [];
    const recent = prev.filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      const oldest = recent[0] ?? nowMs;
      const retryAfterMs = Math.max(1000, oldest + this.windowMs - nowMs);
      this.hits.set(bucketKey, recent);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: Math.ceil(retryAfterMs / 1000),
      };
    }

    recent.push(nowMs);
    if (!this.hits.has(bucketKey) && this.hits.size >= this.maxBuckets) {
      const firstKey = this.hits.keys().next().value;
      if (firstKey !== undefined) {
        this.hits.delete(firstKey);
      }
    }
    this.hits.set(bucketKey, recent);

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      retryAfterSec: 0,
    };
  }
}

export class TtlCache<T> {
  private readonly store = new Map<string, { value: T; expiresAt: number }>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(options: { ttlMs: number; maxEntries?: number }) {
    this.ttlMs = Math.max(1000, options.ttlMs);
    this.maxEntries = Math.max(10, options.maxEntries ?? 300);
  }

  get(key: string, nowMs = Date.now()): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= nowMs) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key: string, value: T, nowMs = Date.now()): void {
    if (!this.store.has(key) && this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, { value, expiresAt: nowMs + this.ttlMs });
  }

  get size(): number {
    return this.store.size;
  }
}

export function normalizeCacheQuery(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function clampFiniteNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function validateTextPrompt(
  rawValue: unknown,
  options: { minLen: number; maxLen: number; emptyMessage: string }
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof rawValue !== 'string') {
    return { ok: false, error: options.emptyMessage };
  }
  const trimmed = rawValue.trim();
  if (trimmed.length < options.minLen || trimmed.length > options.maxLen) {
    return { ok: false, error: options.emptyMessage };
  }
  return { ok: true, value: trimmed };
}
