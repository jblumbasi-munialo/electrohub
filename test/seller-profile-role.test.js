const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'api', 'seller-profile.js'), 'utf8');

test('api/seller-profile.js verifies seller role before any business logic', () => {
  assert.ok(
    /role\s*!==\s*['"]seller['"]/.test(SRC) || /role\s*===\s*['"]seller['"]/.test(SRC),
    'api/seller-profile.js must verify role is "seller" — buyers must not access seller endpoints'
  );
});

test('api/seller-profile.js rejects buyers with 403', () => {
  assert.ok(
    /403/.test(SRC) && /Seller role required/i.test(SRC),
    'api/seller-profile.js must return 403 with "Seller role required" for non-sellers'
  );
});

test('api/seller-profile.js verifies Firebase auth', () => {
  assert.ok(
    /verifyAuth/.test(SRC),
    'api/seller-profile.js must call verifyAuth — no unauthenticated access'
  );
});
