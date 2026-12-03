// test/smoke.test.js
const test = require('node:test');
const assert = require('node:assert/strict');

// Smoke tests — verify the codebase is structurally sound before deploy.
// These do NOT hit the network or DB; they check that files parse and export what we expect.

test('api/products.js exports a function', () => {
  const handler = require('../api/products');
  assert.equal(typeof handler, 'function', 'api/products should export a handler function');
});

test('api/profile.js exports a function', () => {
  const handler = require('../api/profile');
  assert.equal(typeof handler, 'function', 'api/profile should export a handler function');
});

test('api/seller-profile.js exports a function', () => {
  const handler = require('../api/seller-profile');
  assert.equal(typeof handler, 'function');
});

test('lib/admin-auth.js exports getFirebaseAdmin', () => {
  const mod = require('../lib/admin-auth');
  assert.ok(mod.getFirebaseAdmin, 'lib/admin-auth should export getFirebaseAdmin');
});

test('lib/gemini-client.js exports generateWithRetry', () => {
  const mod = require('../lib/gemini-client');
  assert.ok(mod.generateWithRetry, 'lib/gemini-client should export generateWithRetry');
});

test('package.json has required runtime deps', () => {
  const pkg = require('../package.json');
  for (const dep of ['pg', 'firebase-admin', '@google/generative-ai']) {
    assert.ok(pkg.dependencies[dep], `missing dependency: ${dep}`);
  }
});
