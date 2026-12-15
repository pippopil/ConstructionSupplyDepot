import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SlidingWindowRateLimiter,
  TtlCache,
  clampFiniteNumber,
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
