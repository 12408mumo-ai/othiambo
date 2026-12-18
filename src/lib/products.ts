import { requireClient } from './supabase';
import type { Product, ProductRow } from './types';

/** All product columns the app relies on. */
const PRODUCT_COLUMNS =
  'id, title, slug, category, price, original_price, description, short_description, image_url, images, variants, status, stock_status, created_at, updated_at';

const ROW_COLUMNS =
  'id, title, slug, category, price, original_price, image_url, status, stock_status, created_at, updated_at';

/** Convert a DB row (jsonb may arrive as a string) into a typed Product. */
export function normaliseProduct(raw: Record<string, unknown>): Product {
  const parseJson = (value: unknown, fallback: unknown) => {
    if (value == null) return fallback;
    if (typeof value === 'string') {
      try {
        return JSON.parse(value);
      } catch {
        return fallback;
      }
    }
    return value;
  };
  return {
    ...(raw as unknown as Product),
    images: (parseJson(raw.images, []) as string[]) ?? [],
    variants: (parseJson(raw.variants, []) as Product['variants']) ?? [],
    price: Number(raw.price ?? 0),
    original_price: raw.original_price == null ? null : Number(raw.original_price),
  };
}

export async function fetchProducts(): Promise<Product[]> {
  const db = requireClient();
  const { data, error } = await db
    .from('products')
    .select(PRODUCT_COLUMNS)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(normaliseProduct);
}

export async function fetchProductRows(): Promise<ProductRow[]> {
  const db = requireClient();
  const { data, error } = await db
    .from('products')
    .select(ROW_COLUMNS)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as ProductRow[];
}

export async function fetchProduct(id: string): Promise<Product | null> {
  const db = requireClient();
  const { data, error } = await db.from('products').select(PRODUCT_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? normaliseProduct(data as Record<string, unknown>) : null;
}

export interface ProductDraft {
  title: string;
  slug: string;
  category: string;
  price: number;
  original_price: number | null;
  description: string;
  short_description: string | null;
  image_url: string;
  images: string[];
  variants: Product['variants'];
  stock_status: Product['stock_status'];
}

export async function createProduct(draft: ProductDraft, status: Product['status']): Promise<Product> {
  const db = requireClient();
  const { data, error } = await db
    .from('products')
    .insert({ ...draft, status })
    .select(PRODUCT_COLUMNS)
    .single();
  if (error) throw new Error(mapDbError(error.message, error.code));
  return normaliseProduct(data as Record<string, unknown>);
}

export async function updateProduct(
  id: string,
  draft: Partial<ProductDraft> & { status?: Product['status'] },
): Promise<Product> {
  const db = requireClient();
  const { data, error } = await db
    .from('products')
    .update(draft)
    .eq('id', id)
    .select(PRODUCT_COLUMNS)
    .single();
  if (error) throw new Error(mapDbError(error.message, error.code));
  return normaliseProduct(data as Record<string, unknown>);
}

export async function setProductStatus(id: string, status: Product['status']): Promise<void> {
  const db = requireClient();
  const { error } = await db.from('products').update({ status }).eq('id', id).select('id').single();
  if (error) throw new Error(mapDbError(error.message, error.code));
}

export async function deleteProduct(id: string): Promise<void> {
  const db = requireClient();
  const { error } = await db.from('products').delete().eq('id', id).select('id').single();
  if (error) throw new Error(mapDbError(error.message, error.code));
}

/** Duplicate an existing product as a fresh draft with a unique slug. */
export async function duplicateProduct(product: Product): Promise<Product> {
  const db = requireClient();
  const baseSlug = `${product.slug || slugFromTitle(product.title)}-copy`;
  const { count } = await db
    .from('products')
    .select('id', { count: 'exact', head: true })
    .or(`slug.eq.${baseSlug},slug.like.${baseSlug}-%`);
  const slug = count && count > 0 ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

  return createProduct(
    {
      title: `${product.title} (Copy)`,
      slug,
      category: product.category,
      price: product.price,
      original_price: product.original_price,
      description: product.description,
      short_description: product.short_description,
      image_url: product.image_url,
      images: product.images,
      variants: product.variants,
      stock_status: product.stock_status,
    },
    'draft',
  );
}

function slugFromTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70);
}

/** True when another product already uses this slug. */
export async function slugTaken(slug: string, excludeId?: string): Promise<boolean> {
  if (!slug) return false;
  const db = requireClient();
  let query = db.from('products').select('id', { count: 'exact', head: true }).eq('slug', slug);
  if (excludeId) query = query.neq('id', excludeId);
  const { count, error } = await query;
  if (error) throw new Error(mapDbError(error.message, error.code));
  return (count ?? 0) > 0;
}


/** Fetch only the five most recent records for each dashboard list. */
export async function fetchRecentProducts(order: 'created_at' | 'updated_at'): Promise<ProductRow[]> {
  const { data, error } = await requireClient().from('products').select(ROW_COLUMNS).order(order, { ascending: false }).limit(5);
  if (error) throw new Error(mapDbError(error.message, error.code));
  return (data ?? []) as ProductRow[];
}

/** Dashboard counters — real aggregates, never invented numbers. */
export async function fetchDashboardStats(): Promise<{
  total: number;
  published: number;
  draft: number;
  outOfStock: number;
}> {
  const db = requireClient();
  const head = { count: 'exact' as const, head: true };
  const [total, published, draft, outOfStock] = await Promise.all([
    db.from('products').select('id', head),
    db.from('products').select('id', { ...head }).eq('status', 'published'),
    db.from('products').select('id', { ...head }).eq('status', 'draft'),
    db.from('products').select('id', { ...head }).eq('stock_status', 'out_of_stock'),
  ]);
  const firstError = [total, published, draft, outOfStock].find((r) => r.error)?.error;
  if (firstError) throw new Error(firstError.message);
  return {
    total: total.count ?? 0,
    published: published.count ?? 0,
    draft: draft.count ?? 0,
    outOfStock: outOfStock.count ?? 0,
  };
}

/** Friendlier messages for common Postgres/RLS errors. */
export function mapDbError(message: string, code?: string): string {
  if (code === '42501' || /row-level security/i.test(message)) {
    return 'You are not authorised to perform this action. Sign in with the administrator account.';
  }
  if (code === '23505' || /duplicate key/i.test(message)) {
    return 'That value is already in use. Choose a different name or slug.';
  }
  if (code === '23514' || /check constraint/i.test(message)) {
    return 'The value is not allowed. Check the status and price fields.';
  }
  if (/failed to fetch|network/i.test(message)) {
    return 'Could not reach the database. Check your connection and try again.';
  }
  return 'Something went wrong. Please try again, or check your connection.';
}
