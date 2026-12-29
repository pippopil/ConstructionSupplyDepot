import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SlidingWindowRateLimiter,
  TtlCache,
  clampFiniteNumber,
  classifyGeminiError,
  executeWithRetryAndFallback,
  normalizeCacheQuery,
  validateTextPrompt,
} from './serverGuards';

test('SlidingWindowRateLimiter enforces window cap and resets after window expires', () => {
  const limiter = new SlidingWindowRateLimiter({ windowMs: 60_000, maxRequests: 2 });
  const t0 = 1_000_000;

  const r1 = limiter.check('1.2.3.4:ai', t0);
  const r2 = limiter.check('1.2.3.4:ai', t0 + 1000);
  const r3 = limiter.check('1.2.3.4:ai', t0 + 2000);

  assert.equal(r1.allowed, true);
  assert.equal(r1.remaining, 1);
  assert.equal(r2.allowed, true);
  assert.equal(r2.remaining, 0);
  assert.equal(r3.allowed, false);
  assert.ok(r3.retryAfterSec >= 58);

  // Different bucket stays unaffected
  assert.equal(limiter.check('5.6.7.8:ai', t0 + 2000).allowed, true);

  // After window expires, requests succeed again
  const rAfter = limiter.check('1.2.3.4:ai', t0 + 61_000);
  assert.equal(rAfter.allowed, true);
});

test('TtlCache caches normalized queries until TTL expires and respects maxEntries', () => {
  const cache = new TtlCache<string>({ ttlMs: 10_000, maxEntries: 10 });
  const key = normalizeCacheQuery('  Стяжка   пола  М300 ');
  assert.equal(key, 'стяжка пола м300');

  cache.set(key, 'cached-guide', 1000);
  assert.equal(cache.get(key, 5000), 'cached-guide');
  assert.equal(cache.get(key, 12_000), null);

  for (let i = 0; i < 15; i++) {
    cache.set(`k-${i}`, `v-${i}`, 20_000);
  }
  assert.ok(cache.size <= 10);
});

test('validateTextPrompt and clampFiniteNumber sanitize dirty inputs cleanly', () => {
  assert.equal(
    validateTextPrompt(123, { minLen: 3, maxLen: 100, emptyMessage: 'Ошибка' }).ok,
    false
  );
  assert.equal(
    validateTextPrompt('  ab  ', { minLen: 3, maxLen: 100, emptyMessage: 'Ошибка' }).ok,
    false
  );
  const valid = validateTextPrompt('  Кладка газобетона  ', {
    minLen: 3,
    maxLen: 100,
    emptyMessage: 'Ошибка',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value, 'Кладка газобетона');
  }

  assert.equal(clampFiniteNumber(NaN, 5, 10, 7), 7);
  assert.equal(clampFiniteNumber(-20, 5, 10, 7), 5);
  assert.equal(clampFiniteNumber(999, 5, 10, 7), 10);
  assert.equal(clampFiniteNumber(8.5, 5, 10, 7), 8.5);
});

test('classifyGeminiError distinguishes transient overload from auth, rate limits, and generic errors', () => {
  const missingKey = classifyGeminiError(new Error('GEMINI_API_KEY_MISSING'));
  assert.equal(missingKey.status, 503);
  assert.equal(missingKey.isTransient, false);

  const authErr = classifyGeminiError({ status: 403, message: 'PERMISSION_DENIED' });
  assert.equal(authErr.status, 400);
  assert.equal(authErr.isTransient, false);

  // Should NOT misclassify a numeric value like "400" inside a generic message as an API key error
  const genericWith400 = classifyGeminiError(new Error('Unexpected response size 4000 bytes'));
  assert.equal(genericWith400.status, 500);

  const rateLimit = classifyGeminiError({ status: 429, message: 'RESOURCE_EXHAUSTED' });
  assert.equal(rateLimit.status, 429);
  assert.equal(rateLimit.isTransient, false);

  const overloaded = classifyGeminiError(
    new Error('{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}')
  );
  assert.equal(overloaded.status, 503);
  assert.equal(overloaded.isTransient, true);

  const timeoutErr = classifyGeminiError(new Error('AI_TIMEOUT'));
  assert.equal(timeoutErr.status, 503);
  assert.equal(timeoutErr.isTransient, true);
});

test('executeWithRetryAndFallback retries transient errors and falls back to lite model on 503', async () => {
  const calls: string[] = [];
  const res1 = await executeWithRetryAndFallback({
    primaryModel: 'gemini-4-hydrogen',
    fallbackModel: 'gemini-3.5-flash-lite',
    maxPrimaryAttempts: 2,
    baseDelayMs: 0,
    sleep: async () => {},
    run: async (model, attempt) => {
      calls.push(`${model}:${attempt}`);
      if (model === 'gemini-4-hydrogen') {
        throw new Error('503 UNAVAILABLE: high demand');
      }
      return 'ok-from-lite';
    },
  });
  assert.equal(res1.result, 'ok-from-lite');
  assert.equal(res1.modelUsed, 'gemini-3.5-flash-lite');
  assert.deepEqual(calls, ['gemini-4-hydrogen:1', 'gemini-4-hydrogen:2', 'gemini-3.5-flash-lite:1']);

  // Non-transient error must fail fast without retrying or switching models
  const nonTransientCalls: string[] = [];
  await assert.rejects(
    executeWithRetryAndFallback({
      primaryModel: 'gemini-4-hydrogen',
      fallbackModel: 'gemini-3.5-flash-lite',
      maxPrimaryAttempts: 2,
      baseDelayMs: 0,
      sleep: async () => {},
      run: async (model, attempt) => {
        nonTransientCalls.push(`${model}:${attempt}`);
        throw new Error('API_KEY_INVALID');
      },
    })
  );
  assert.deepEqual(nonTransientCalls, ['gemini-4-hydrogen:1']);
});

test('executeWithRetryAndFallback aborts hung primary signal on timeout and falls back cleanly', async () => {
  const abortedSignals: boolean[] = [];
  const res = await executeWithRetryAndFallback({
    primaryModel: 'gemini-3.5-flash-lite',
    fallbackModel: 'gemini-4-hydrogen',
    maxPrimaryAttempts: 1,
    maxFallbackAttempts: 1,
    primaryTimeoutMs: 20,
    fallbackTimeoutMs: 500,
    baseDelayMs: 0,
    sleep: async () => {},
    run: (model, _attempt, signal) => {
      if (model === 'gemini-3.5-flash-lite') {
        return new Promise<string>((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            abortedSignals.push(signal.aborted);
            reject(new Error('AI_TIMEOUT'));
          });
        });
      }
      return Promise.resolve('ok-fallback');
    },
  });
  assert.equal(res.result, 'ok-fallback');
  assert.equal(res.modelUsed, 'gemini-4-hydrogen');
  assert.deepEqual(abortedSignals, [true]);
});

