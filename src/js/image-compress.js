// src/js/image-compress.js
// Pure client-side image compression. No Firebase, no app code.
// Used by image-upload.js before handing the blob to Firebase Storage.
const MAX_INPUT_BYTES = 10 * 1024 * 1024;    // reject >10 MB outright
const MAX_OUTPUT_BYTES = 500 * 1024;         // target 500 KB after compression
const MAX_DIMENSION = 1200;                  // longest edge
const MIN_QUALITY = 0.5;

export async function compressImage(file) {
  if (!file || !file.type || !file.type.startsWith('image/')) {
    throw new Error('Not an image file');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Image is too large to process (max 10 MB)');
  }
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.drawImage(bitmap, 0, 0, w, h);

  // Try WebP first (smallest), fall back to JPEG.
  const types = ['image/webp', 'image/jpeg'];
  let smallest = null;
  for (const type of types) {
    for (let q = 0.85; q >= MIN_QUALITY; q -= 0.1) {
      const blob = await new Promise((res) => canvas.toBlob(res, type, q));
      if (!blob) continue;
      if (!smallest || blob.size < smallest.size) smallest = blob;
      if (blob.size <= MAX_OUTPUT_BYTES) return blob;
    }
  }
  if (!smallest) throw new Error('Compression failed');
  if (smallest.size > MAX_INPUT_BYTES) throw new Error('Could not compress below size limit');
  return smallest;
}

export function extensionFor(blob) {
  if (!blob || !blob.type) return 'bin';
  if (blob.type === 'image/webp') return 'webp';
  if (blob.type === 'image/jpeg') return 'jpg';
  if (blob.type === 'image/png')  return 'png';
  return 'bin';
}
