import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveApiUrl } from './apiUrl';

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
