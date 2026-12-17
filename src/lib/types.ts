/** Shared types for the RAFNA INVESTMENTS admin. */

export type PublicationStatus = 'draft' | 'published';
export type StockStatus = 'in_stock' | 'out_of_stock' | 'available_on_request';

/** A named product option group, e.g. { name: 'Size', options: ['4x6', '5x6'] }. */
export interface ProductVariant {
  name: string;
  options: string[];
}

export interface Product {
  id: string;
  title: string;
  slug: string | null;
  category: string;
  price: number;
  original_price: number | null;
  description: string;
  short_description: string | null;
  image_url: string;
  images: string[];
  variants: ProductVariant[];
  status: PublicationStatus;
  stock_status: StockStatus;
  created_at: string;
  updated_at: string;
}

/** Lightweight row used in lists/tables (keeps queries fast). */
export type ProductRow = Pick<
  Product,
  | 'id'
  | 'title'
  | 'slug'
  | 'category'
  | 'price'
  | 'original_price'
  | 'image_url'
  | 'status'
  | 'stock_status'
  | 'created_at'
  | 'updated_at'
>;

export interface Category {
  id: string;
  name: string;
  slug: string | null;
  description: string | null;
  image_url: string | null;
  visible: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface SiteContentRow {
  key: string;
  value: unknown;
  updated_at: string;
}

export interface PromoBanner {
  image_url?: string;
  title?: string;
  subtitle?: string;
  link?: string;
}

export interface HomepageContent {
  hero_image: string | null;
  hero_headline: string | null;
  hero_description: string | null;
  promo_banner: PromoBanner | null;
  featured_products: string[];
  featured_categories: string[];
}

export interface SecurityEvent {
  id: string;
  actor: string | null;
  action: string;
  detail: Record<string, unknown> | null;
  created_at: string;
}

export const STOCK_LABELS: Record<StockStatus, string> = {
  in_stock: 'In Stock',
  out_of_stock: 'Out of Stock',
  available_on_request: 'Available on Request',
};

export const INITIAL_CATEGORIES = [
  'Mattresses',
  'Duvets & Bedding',
  'Pillows & Cushions',
  'Bedsheets',
  'Blankets',
  'Mattress Protectors',
  'Other Household Products',
] as const;
