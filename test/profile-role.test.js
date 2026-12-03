// test/profile-role.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('api/profile.js does not read role from req.body', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'api', 'profile.js'), 'utf8');
  assert.ok(
    !/let\s*{[^}]*\brole\b[^}]*}\s*=\s*req\.body/.test(src),
    'api/profile.js must not destructure `role` from req.body — that is a self-promotion vulnerability'
  );
});

test('api/profile.js inserts role as buyer by default', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'api', 'profile.js'), 'utf8');
  assert.ok(
    /VALUES\s*\([^)]*'buyer'/.test(src),
    "api/profile.js INSERT must hardcode 'buyer' for the role column"
  );
});
