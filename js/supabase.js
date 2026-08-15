/**
 * Supabase client
 * ================
 * Single source of truth for the Supabase connection.
 * All modules that need to access the backend import from here.
 *
 * Uses the CDN build of supabase-js loaded via ESM import.
 */

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';

const SUPABASE_URL = 'https://qduxutrjxmovrbuxdgun.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_JFNwH93OParQ6Bijj8xlsw_x4-IEnEo';

// Buckets
export const BUCKETS = {
  productImages: 'product-images',
  customDesigns: 'custom-designs',
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    storage: window.localStorage,
    storageKey: 'fermar-supabase-auth',
  },
});

/** Get the public URL for a file in a bucket */
export function publicUrl(bucket, path) {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

/** Upload a file (from a File object or a data URL) to a bucket */
export async function uploadToStorage(bucket, file, folder = '') {
  let blob;
  let ext = 'jpg';

  if (file instanceof File) {
    blob = file;
    ext = file.name.split('.').pop().toLowerCase() || 'jpg';
  } else if (typeof file === 'string' && file.startsWith('data:')) {
    // Convert data URL to Blob
    const res = await fetch(file);
    blob = await res.blob();
    const mimeMatch = file.match(/data:image\/(\w+)/);
    ext = mimeMatch ? mimeMatch[1] : 'jpg';
  } else {
    throw new Error('Unsupported file type');
  }

  const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
  const path = folder ? `${folder}/${filename}` : filename;

  const { data, error } = await supabase.storage
    .from(bucket)
    .upload(path, blob, { cacheControl: '31536000', upsert: false });

  if (error) throw error;
  return { path: data.path, url: publicUrl(bucket, data.path) };
}

/** Delete a file from storage by URL or path */
export async function deleteFromStorage(bucket, urlOrPath) {
  if (!urlOrPath) return;
  let path = urlOrPath;
  // Extract path from public URL if needed
  const marker = `/${bucket}/`;
  const idx = urlOrPath.indexOf(marker);
  if (idx >= 0) path = urlOrPath.slice(idx + marker.length);
  await supabase.storage.from(bucket).remove([path]);
}
