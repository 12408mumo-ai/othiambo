import { requireClient } from './supabase';

export const IMAGE_BUCKET = 'product-images';
/** The app's existing bucket convention; verify against the live project. */
export function imageUrl(path: string): string {
  if (!path || /^(https?:|data:|blob:)/i.test(path)) return path;
  return requireClient().storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}

export function imagePath(url: string): string {
  const base = requireClient().storage.from(IMAGE_BUCKET).getPublicUrl('').data.publicUrl;
  if (!url.startsWith(base)) return url;
  try { return decodeURIComponent(url.slice(base.length).split('?')[0]); }
  catch { throw new Error('The image URL is invalid.'); }
}

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'];

export function validateImageFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return `"${file.name}" is not a supported image. Use JPG, PNG, WebP, AVIF or GIF.`;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return `"${file.name}" is larger than 8 MB. Please compress it first.`;
  }
  return null;
}

function safeFileName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .slice(-80);
}

/**
 * Upload one image to the `product-images` bucket.
 * `onProgress` reports 0→95 while uploading and 100 on completion
 * (Supabase's upload API does not stream byte-level progress).
 */
export async function uploadImage(
  file: File,
  folder: 'products' | 'categories' | 'site',
  onProgress?: (percent: number) => void,
): Promise<string> {
  const db = requireClient();
  const invalid = validateImageFile(file);
  if (invalid) throw new Error(invalid);

  onProgress?.(5);
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeFileName(file.name)}`;

  // Fake-but-honest progress: climb to 95 while the request is in flight.
  let percent = 5;
  const timer = window.setInterval(() => {
    percent = Math.min(95, percent + Math.max(1, Math.round((95 - percent) / 6)));
    onProgress?.(percent);
  }, 120);

  try {
    const { error } = await db.storage.from(IMAGE_BUCKET).upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type,
    });
    if (error) throw new Error(mapUploadError(error.message));
    window.clearInterval(timer);
    onProgress?.(100);
    const { data } = db.storage.from(IMAGE_BUCKET).getPublicUrl(path);
    return data.publicUrl;
  } catch (err) {
    window.clearInterval(timer);
    onProgress?.(0);
    throw err;
  }
}

/** Upload several images sequentially, reporting overall progress. */
export async function uploadImages(
  files: File[],
  folder: 'products' | 'categories' | 'site',
  onOverallProgress?: (percent: number) => void,
): Promise<string[]> {
  const urls: string[] = [];
  for (let i = 0; i < files.length; i += 1) {
    const url = await uploadImage(files[i], folder, (p) => {
      onOverallProgress?.(Math.round(((i + p / 100) / files.length) * 100));
    });
    urls.push(url);
  }
  onOverallProgress?.(100);
  return urls;
}

/** Best effort: remove an object from storage (never blocks a save). */
export async function removeStoredImage(publicUrl: string): Promise<void> {
  try {
    const db = requireClient();
    const marker = `/${IMAGE_BUCKET}/`;
    const idx = publicUrl.indexOf(marker);
    if (idx === -1) return;
    const path = decodeURIComponent(publicUrl.slice(idx + marker.length).split('?')[0]);
    if (!path) return;
    await db.storage.from(IMAGE_BUCKET).remove([path]);
  } catch {
    // Storage cleanup is best effort — the database record is what matters.
  }
}

function mapUploadError(message: string): string {
  if (/row-level security|not authorized|unauthorized/i.test(message)) {
    return 'You are not authorised to upload images. Sign in with the administrator account.';
  }
  if (/mime|content type|unsupported/i.test(message)) {
    return 'That file type is not allowed. Use JPG, PNG, WebP, AVIF or GIF.';
  }
  if (/too large|size/i.test(message)) {
    return 'The image is larger than the 8 MB limit.';
  }
  if (/failed to fetch|network/i.test(message)) {
    return 'The upload failed — check your connection and try again.';
  }
  return `Upload failed: ${message}`;
}
