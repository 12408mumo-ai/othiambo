import { requireClient } from './supabase';
import type { Product, ProductRow } from './types';
import { dashboardQueryError, mapDbError } from './databaseErrors';
import { imagePath, imageUrl } from './upload';
export { mapDbError } from './databaseErrors';

/** All product columns the app relies on. */
const PRODUCT_COLUMNS =
  '*'; // Full records may contain optional fields; do not select unverified columns by name.

const ROW_COLUMNS =
  'id, title, slug, category_id, price, original_price, main_image_path, status, stock_status, created_at, updated_at';

/** Resolve category names separately: the live foreign-key constraint name is not yet verified. */
async function categoryNames(): Promise<Map<string, string>> {
  const { data, error } = await requireClient().from('categories').select('id, name');
  if (error) throw dashboardQueryError('Product categories', error);
  return new Map((data ?? []).map((category) => [String(category.id), category.name]));
}

async function categoryId(name: string): Promise<string> {
  const { data, error } = await requireClient().from('categories').select('id').eq('name', name).single();
  if (error) throw dashboardQueryError('Resolve product category', error);
  return String(data.id);
}

function parseArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try { const parsed: unknown = JSON.parse(value); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
  }
  return [];
}

/** Map database fields to the existing UI model. */
export function normaliseProduct(raw: Record<string, unknown>, categories: Map<string, string> = new Map()): Product {
  const main = imageUrl(typeof raw.main_image_path === 'string' ? raw.main_image_path : '');
  const gallery = parseArray(raw.gallery_image_paths).filter((value): value is string => typeof value === 'string').map(imageUrl).filter(Boolean);
  return {
    ...(raw as unknown as Product),
    category: categories.get(String(raw.category_id)) ?? '',
    image_url: main,
    images: gallery.length ? gallery : main ? [main] : [],
    variants: parseArray(raw.variants) as Product['variants'],
    price: Number(raw.price ?? 0),
    original_price: raw.original_price == null ? null : Number(raw.original_price),
  };
}

async function mapRows(data: Record<string, unknown>[]): Promise<Product[]> {
  if (!data.length) return [];
  const categories = await categoryNames();
  return data.map((row) => normaliseProduct(row, categories));
}

export async function fetchProducts(): Promise<Product[]> {
  const { data, error } = await requireClient().from('products').select(PRODUCT_COLUMNS).order('created_at', { ascending: false });
  if (error) throw dashboardQueryError('Products', error);
  return mapRows((data ?? []) as Record<string, unknown>[]);
}

export async function fetchProductRows(): Promise<ProductRow[]> {
  const { data, error } = await requireClient().from('products').select(ROW_COLUMNS).order('created_at', { ascending: false });
  if (error) throw dashboardQueryError('Product list', error);
  return mapRows((data ?? []) as Record<string, unknown>[]);
}

export async function fetchProduct(id: string): Promise<Product | null> {
  const { data, error } = await requireClient().from('products').select(PRODUCT_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw dashboardQueryError('Product detail', error);
  return data ? (await mapRows([data as Record<string, unknown>]))[0] : null;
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

/** Translate only provided UI fields so partial updates do not overwrite other data. */
async function productPayload(draft: Partial<ProductDraft> & { status?: Product['status'] }): Promise<Record<string, unknown>> {
  const { category, image_url, images, ...other } = draft;
  const payload: Record<string, unknown> = { ...other };
  if (category !== undefined) payload.category_id = await categoryId(category);
  if (image_url !== undefined) payload.main_image_path = imagePath(image_url);
  if (images !== undefined) payload.gallery_image_paths = images.map(imagePath);
  return payload;
}

export async function createProduct(draft: ProductDraft, status: Product['status']): Promise<Product> {
  const db = requireClient();
  const { data, error } = await db
    .from('products')
    .insert(await productPayload({ ...draft, status }))
    .select(PRODUCT_COLUMNS)
    .single();
  if (error) throw new Error(mapDbError(error.message, error.code));
  const row = data as Record<string, unknown>;
  return normaliseProduct(row, new Map([[String(row.category_id), draft.category ?? '']]));
}

export async function updateProduct(
  id: string,
  draft: Partial<ProductDraft> & { status?: Product['status'] },
): Promise<Product> {
  const db = requireClient();
  const { data, error } = await db
    .from('products')
    .update(await productPayload(draft))
    .eq('id', id)
    .select(PRODUCT_COLUMNS)
    .single();
  if (error) throw new Error(mapDbError(error.message, error.code));
  const row = data as Record<string, unknown>;
  return normaliseProduct(row, new Map([[String(row.category_id), draft.category ?? '']]));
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


/** Fetch both dashboard lists concurrently and resolve category labels once. */
export async function fetchDashboardRecentProducts(): Promise<{ added: ProductRow[]; updated: ProductRow[] }> {
  const db = requireClient();
  const [added, updated] = await Promise.all([
    db.from('products').select(ROW_COLUMNS).order('created_at', { ascending: false }).limit(5),
    db.from('products').select(ROW_COLUMNS).order('updated_at', { ascending: false }).limit(5),
  ]);
  if (added.error) throw dashboardQueryError('Recently added products', added.error);
  if (updated.error) throw dashboardQueryError('Recently updated products', updated.error);
  const addedRows = (added.data ?? []) as Record<string, unknown>[];
  const updatedRows = (updated.data ?? []) as Record<string, unknown>[];
  const categories = addedRows.length || updatedRows.length ? await categoryNames() : new Map<string, string>();
  return {
    added: addedRows.map((row) => normaliseProduct(row, categories)),
    updated: updatedRows.map((row) => normaliseProduct(row, categories)),
  };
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
  const results = [total, published, draft, outOfStock];
  const names = ['Total products', 'Published products', 'Unpublished products', 'Out-of-stock products'];
  const failedIndex = results.findIndex(result => result.error);
  if (failedIndex !== -1) throw dashboardQueryError(names[failedIndex], results[failedIndex].error!);
  return {
    total: total.count ?? 0,
    published: published.count ?? 0,
    draft: draft.count ?? 0,
    outOfStock: outOfStock.count ?? 0,
  };
}
