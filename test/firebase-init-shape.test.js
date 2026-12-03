// test/firebase-init-shape.test.js
// Static-shape check: verifies firebase-init.js exports the bindings the app expects.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', 'firebase-init.js'), 'utf8');

test('firebase-init.js defines auth', () => {
  assert.ok(/const\s+auth\s*=\s*getAuth\(app\)/.test(src),
    'auth must be defined as getAuth(app) — exporting it undefined breaks every consumer');
});

test('firebase-init.js defines storage', () => {
  assert.ok(/const\s+storage\s*=\s*getStorage\(app\)/.test(src),
    'storage must be defined as getStorage(app) — uploads will fail otherwise');
});

test('firebase-init.js exports auth and storage', () => {
  const exportBlock = src.match(/export\s*\{([^}]+)\}/);
  assert.ok(exportBlock, 'firebase-init.js must have an export block');
  assert.ok(/\bauth\b/.test(exportBlock[1]), 'auth must be exported');
  assert.ok(/\bstorage\b/.test(exportBlock[1]), 'storage must be exported');
});

test('all Firebase imports use the same SDK version', () => {
  const versions = [...src.matchAll(/firebasejs\/(\d+\.\d+\.\d+)\//g)].map(m => m[1]);
  assert.ok(versions.length > 0, 'no Firebase SDK imports found');
  const unique = [...new Set(versions)];
  assert.equal(unique.length, 1, `Mixed SDK versions: ${unique.join(', ')}`);
});
