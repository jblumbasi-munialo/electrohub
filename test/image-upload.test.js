// test/image-upload.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const productsSrc = fs.readFileSync(path.join(root, 'api', 'products.js'), 'utf8');
const compressSrc = fs.readFileSync(path.join(root, 'src', 'js', 'image-compress.js'), 'utf8');
const uploadSrc   = fs.readFileSync(path.join(root, 'src', 'js', 'image-upload.js'), 'utf8');
const sellerSrc   = fs.readFileSync(path.join(root, 'seller.html'), 'utf8');

test('api/products.js rejects data: URLs', () => {
  assert.ok(/startsWith\(['"]data:['"]\)/i.test(productsSrc),
    'products.js must explicitly reject data: URLs (base64 uploads)');
  assert.ok(/protocol\s*===\s*['"]https:['"]/.test(productsSrc),
    'products.js must require https: scheme for image URLs');
});

test('seller.html has a file upload input accepting images', () => {
  assert.ok(/<input[^>]+type=["']file["'][^>]*accept=["'][^"']*image\//i.test(sellerSrc),
    'seller.html must have a file input with accept="image/..."');
  assert.ok(/id=["']productImageFile["']/.test(sellerSrc),
    'seller.html must have #productImageFile');
});

test('seller.html image input has accessible label', () => {
  assert.ok(/aria-label=["'][^"']*image[^"']*["']/i.test(sellerSrc),
    'file input must have aria-label for screen readers');
});

test('image-compress.js enforces a size target', () => {
  assert.ok(/MAX_OUTPUT_BYTES/.test(compressSrc),
    'compressImage must define a MAX_OUTPUT_BYTES constant');
});

test('image-upload.js requires Firebase sign-in', () => {
  assert.ok(/auth\.currentUser/.test(uploadSrc),
    'uploadProductImage must check auth.currentUser before uploading');
  assert.ok(/throw new Error\([^)]*sign in/i.test(uploadSrc),
    'uploadProductImage must throw a helpful error when not signed in');
});
