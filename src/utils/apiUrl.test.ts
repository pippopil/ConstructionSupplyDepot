import test from 'node:test';
import assert from 'node:assert/strict';
import { isLocalNativeWebView, resolveApiUrl } from './apiUrl';

test('resolveApiUrl keeps relative /api path when baseUrl is empty', () => {
  assert.equal(resolveApiUrl('/api/weather?region=Казань'), '/api/weather?region=Казань');
  assert.equal(resolveApiUrl('api/health', ''), '/api/health');
});

test('resolveApiUrl prepends configured backend origin without duplicate slashes', () => {
  assert.equal(
    resolveApiUrl('/api/project/analyze', 'https://stroybaza.example.com/'),
    'https://stroybaza.example.com/api/project/analyze'
  );
  assert.equal(
    resolveApiUrl('api/guides/generate', 'https://stroybaza.example.com'),
    'https://stroybaza.example.com/api/guides/generate'
  );
});

test('isLocalNativeWebView detects standalone Capacitor APK without VITE_API_BASE_URL', () => {
  assert.equal(
    isLocalNativeWebView({
      protocol: 'https:',
      hostname: 'localhost',
      hasNativeBridge: true,
      configuredBaseUrl: '',
    }),
    true
  );
  assert.equal(
    isLocalNativeWebView({
      protocol: 'capacitor:',
      hostname: 'localhost',
      hasNativeBridge: false,
      configuredBaseUrl: '',
    }),
    true
  );
  assert.equal(
    isLocalNativeWebView({
      protocol: 'https:',
      hostname: 'localhost',
      hasNativeBridge: true,
      configuredBaseUrl: 'https://api.stroybaza.ru',
    }),
    false
  );
  assert.equal(
    isLocalNativeWebView({
      protocol: 'https:',
      hostname: 'localhost',
      port: '',
      hasNativeBridge: false,
      configuredBaseUrl: '',
    }),
    true
  );
  assert.equal(
    isLocalNativeWebView({
      protocol: 'http:',
      hostname: 'localhost',
      port: '3000',
      hasNativeBridge: false,
      configuredBaseUrl: '',
    }),
    false
  );
});
