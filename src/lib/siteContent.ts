import { requireClient } from './supabase';
import { dashboardQueryError } from './databaseErrors';

export interface HomepageSettings {
  hero_image_path: string | null;
  hero_heading: string | null;
  hero_description: string | null;
}
export interface HomepageBanner {
  title: string | null;
  subtitle: string | null;
  image_path: string | null;
  link_url: string | null;
  is_active: boolean;
  display_order: number;
}

/** Read-only until row identities and write policies have been verified. */
export async function fetchHomepageContent() {
  const db = requireClient();
  const [settings, banners, products, categories] = await Promise.all([
    db.from('homepage_settings').select('hero_image_path, hero_heading, hero_description').limit(2),
    db.from('promo_banners').select('title, subtitle, image_path, link_url, is_active, display_order').order('display_order'),
    db.from('products').select('id, is_featured, featured_order').eq('is_featured', true).order('featured_order'),
    db.from('categories').select('id, is_featured, featured_order').eq('is_featured', true).order('featured_order'),
  ]);
  const results = [settings, banners, products, categories];
  const names = ['Homepage settings', 'Promotional banners', 'Featured products', 'Featured categories'];
  const failed = results.findIndex((result) => result.error);
  if (failed !== -1) throw dashboardQueryError(names[failed], results[failed].error!);
  if ((settings.data?.length ?? 0) > 1) throw new Error('Multiple homepage settings rows found. The active settings row must be identified before displaying or editing it.');
  return {
    settings: (settings.data?.[0] ?? null) as HomepageSettings | null,
    banners: (banners.data ?? []) as HomepageBanner[],
    productIds: (products.data ?? []).map((row) => String(row.id)),
    categoryIds: (categories.data ?? []).map((row) => String(row.id)),
  };
}
