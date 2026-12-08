'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { frontendOrigins } = require('../config/cors-origins');
test('production defaults to the official frontend only', () => {
  assert.deepEqual(frontendOrigins({ NODE_ENV: 'production' }), ['https://obits.fairviewoklibrary.org']);
});
test('development also allows local frontend', () => {
  assert.ok(frontendOrigins({}).includes('http://localhost:3000'));
});
test('configured origins override defaults and are trimmed and deduplicated', () => {
  assert.deepEqual(frontendOrigins({ FRONTEND_ORIGIN: ' https://example.org, http://localhost:3000, https://example.org, ' }), ['https://example.org', 'http://localhost:3000']);
});
