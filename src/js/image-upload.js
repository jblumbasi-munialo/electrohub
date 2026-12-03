// src/js/image-upload.js
// Uploads a compressed image to Firebase Storage and returns a public URL.
import { auth, storage, storageRef, uploadBytes, getDownloadURL } from './firebase-init.js';
import { compressImage, extensionFor } from './image-compress.js';

export async function uploadProductImage(file, { onProgress } = {}) {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to upload images from your device.');
  }
  onProgress?.('compressing');
  const compressed = await compressImage(file);
  onProgress?.('uploading');
  const ext = extensionFor(compressed);
  const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
  const path = `products/${user.uid}/${filename}`;
  const sRef = storageRef(storage, path);
  await uploadBytes(sRef, compressed, {
    contentType: compressed.type,
    cacheControl: 'public, max-age=31536000, immutable',
    customMetadata: { owner: user.uid },
  });
  onProgress?.('finalizing');
  const url = await getDownloadURL(sRef);
  onProgress?.('done');
  return { url, bytes: compressed.size, contentType: compressed.type };
}
