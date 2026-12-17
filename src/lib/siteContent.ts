import { requireClient } from './supabase';
import type { HomepageContent } from './types';
import { mapDbError } from './products';

const DEFAULT_CONTENT: HomepageContent = {
  hero_image: null,
  hero_headline: null,
  hero_description: null,
  promo_banner: null,
  featured_products: [],
  featured_categories: [],
};

/** Read the homepage content rows from site_content, filling defaults. */
export async function fetchHomepageContent(): Promise<HomepageContent> {
  const db = requireClient();
  const { data, error } = await db.from('site_content').select('key, value');
  if (error) throw new Error(error.message);
  const content: HomepageContent = { ...DEFAULT_CONTENT };
  for (const row of (data ?? []) as { key: string; value: unknown }[]) {
    if (row.key in content) {
      (content as unknown as Record<string, unknown>)[row.key] = row.value ?? (Array.isArray(DEFAULT_CONTENT[row.key as keyof HomepageContent]) ? [] : null);
    }
  }
  if (typeof content.hero_headline !== 'string') content.hero_headline = null;
  if (typeof content.hero_description !== 'string') content.hero_description = null;
  if (typeof content.hero_image !== 'string') content.hero_image = null;
  if (!content.promo_banner || typeof content.promo_banner !== 'object') content.promo_banner = null;
  if (!Array.isArray(content.featured_products)) content.featured_products = [];
  if (!Array.isArray(content.featured_categories)) content.featured_categories = [];
  return content;
}

/** Upsert the supplied homepage content keys. */
export async function saveHomepageContent(content: HomepageContent): Promise<void> {
  const db = requireClient();
  const rows = Object.entries(content).map(([key, value]) => ({ key, value }));
  const { error } = await db.from('site_content').upsert(rows, { onConflict: 'key' });
  if (error) throw new Error(mapDbError(error.message, error.code));
}
