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

export interface ClassifiedGeminiError {
  status: number;
  message: string;
  isTransient: boolean;
  rawMessage: string;
}

function extractNumericStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const obj = err as Record<string, unknown>;
  if (typeof obj.status === 'number' && Number.isFinite(obj.status)) return obj.status;
  if (typeof obj.statusCode === 'number' && Number.isFinite(obj.statusCode)) return obj.statusCode;
  if (obj.error && typeof obj.error === 'object') {
    const nested = obj.error as Record<string, unknown>;
    if (typeof nested.code === 'number' && Number.isFinite(nested.code)) return nested.code;
  }
  return undefined;
}

export function classifyGeminiError(err: unknown): ClassifiedGeminiError {
  const raw = err instanceof Error ? err.message : String(err);
  const numericStatus = extractNumericStatus(err);

  if (raw === 'GEMINI_API_KEY_MISSING') {
    return {
      status: 503,
      message: 'Ключ GEMINI_API_KEY не настроен на сервере. Добавьте его в настройках Secrets.',
      isTransient: false,
      rawMessage: raw,
    };
  }

  const isAuthError =
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('API_KEY_INVALID') ||
    raw.includes('INVALID_ARGUMENT') ||
    numericStatus === 401 ||
    numericStatus === 403 ||
    numericStatus === 400 ||
    /\b(status|code)["':\s=]+(400|401|403)\b/i.test(raw);

  if (isAuthError) {
    return {
      status: 400,
      message: 'Ошибка авторизации или параметров запроса Gemini API. Проверьте ключ GEMINI_API_KEY в Settings > Secrets.',
      isTransient: false,
      rawMessage: raw,
    };
  }

  const isRateLimit =
    raw.includes('RESOURCE_EXHAUSTED') ||
    numericStatus === 429 ||
    /\b(status|code)["':\s=]+429\b/i.test(raw);

  if (isRateLimit) {
    return {
      status: 429,
      message: 'Превышен лимит запросов к Gemini API. Повторите попытку чуть позже.',
      isTransient: false,
      rawMessage: raw,
    };
  }

  const isOverloadedOrNetwork =
    raw.includes('UNAVAILABLE') ||
    raw.includes('AI_TIMEOUT') ||
    /high demand|overloaded|temporarily unavailable|try again later|ECONNRESET|ETIMEDOUT|UND_ERR_/i.test(raw) ||
    numericStatus === 502 ||
    numericStatus === 503 ||
    numericStatus === 504 ||
    /\b(status|code)["':\s=]+(502|503|504)\b/i.test(raw);

  if (isOverloadedOrNetwork) {
    return {
      status: 503,
      message: 'Сервис анализа временно перегружен из-за высокой нагрузки. Повторите запрос через 10–15 секунд или воспользуйтесь расчётом на устройстве.',
      isTransient: true,
      rawMessage: raw,
    };
  }

  return {
    status: 500,
    message: `Не удалось получить данные из сети: ${raw}`,
    isTransient: false,
    rawMessage: raw,
  };
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label = 'AI_TIMEOUT',
  controller?: AbortController
): Promise<T> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return promise;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const timeoutErr = new Error(label);
          if (controller && !controller.signal.aborted) {
            try {
              controller.abort(timeoutErr);
            } catch {
              // Ignore abort errors in older runtimes
            }
          }
          reject(timeoutErr);
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export async function executeWithRetryAndFallback<T>(options: {
  primaryModel: string;
  fallbackModel?: string;
  maxPrimaryAttempts?: number;
  maxFallbackAttempts?: number;
  baseDelayMs?: number;
  timeoutMs?: number;
  primaryTimeoutMs?: number;
  fallbackTimeoutMs?: number;
  run: (model: string, attempt: number, signal: AbortSignal) => Promise<T>;
  sleep?: (ms: number) => Promise<void>;
}): Promise<{ result: T; modelUsed: string; attempts: number }> {
  const maxPrimaryAttempts = Math.max(1, options.maxPrimaryAttempts ?? 2);
  const maxFallbackAttempts = Math.max(1, options.maxFallbackAttempts ?? 2);
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 1200);
  const defaultTimeoutMs = options.timeoutMs ?? 50_000;
  const primaryTimeoutMs = options.primaryTimeoutMs ?? defaultTimeoutMs;
  const fallbackTimeoutMs = options.fallbackTimeoutMs ?? defaultTimeoutMs;
  const sleep =
    options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  let totalAttempts = 0;
  let lastErr: unknown;

  const tryModel = async (
    model: string,
    maxAttempts: number,
    attemptTimeoutMs: number
  ): Promise<T | undefined> => {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      totalAttempts += 1;
      const controller = new AbortController();
      try {
        return await withTimeout(
          options.run(model, attempt, controller.signal),
          attemptTimeoutMs,
          'AI_TIMEOUT',
          controller
        );
      } catch (err) {
        lastErr = err;
        const classified = classifyGeminiError(err);
        if (!classified.isTransient) {
          throw err;
        }
        if (attempt < maxAttempts && baseDelayMs > 0) {
          const jitter = Math.round(baseDelayMs * 0.2);
          await sleep(baseDelayMs * attempt + jitter);
        }
      }
    }
    return undefined;
  };

  const primaryRes = await tryModel(options.primaryModel, maxPrimaryAttempts, primaryTimeoutMs);
  if (primaryRes !== undefined) {
    return { result: primaryRes, modelUsed: options.primaryModel, attempts: totalAttempts };
  }

  if (options.fallbackModel && options.fallbackModel !== options.primaryModel) {
    const fallbackRes = await tryModel(options.fallbackModel, maxFallbackAttempts, fallbackTimeoutMs);
    if (fallbackRes !== undefined) {
      return { result: fallbackRes, modelUsed: options.fallbackModel, attempts: totalAttempts };
    }
  }

  throw lastErr;
}

