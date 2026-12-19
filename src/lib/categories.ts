import { requireClient } from './supabase';
import type { Category } from './types';
import { dashboardQueryError, mapDbError } from './databaseErrors';
import { categoryFromRecord, categoryToRecord, type CategoryDraft, type CategoryRecord } from './categoryMapping';
import { imagePath, imageUrl } from './upload';
export type { CategoryDraft } from './categoryMapping';

export async function fetchCategories(): Promise<Category[]> {
  const db = requireClient();
  const { data, error } = await db
    .from('categories')
    .select('id, name, slug, description, image_path, is_visible, display_order, created_at, updated_at')
    .order('display_order', { ascending: true })
    .order('name', { ascending: true });
  if (error) throw dashboardQueryError('Categories', error);
  return ((data ?? []) as CategoryRecord[]).map((row) => categoryFromRecord(row, imageUrl));
}

export async function createCategory(draft: CategoryDraft): Promise<Category> {
  const db = requireClient();
  const { data, error } = await db.from('categories').insert(categoryToRecord(draft, imagePath)).select('*').single();
  if (error) throw new Error(mapDbError(error.message, error.code));
  return categoryFromRecord(data as CategoryRecord, imageUrl);
}

export async function updateCategory(id: string, draft: Partial<CategoryDraft>): Promise<Category> {
  const db = requireClient();
  const { data, error } = await db.from('categories').update(categoryToRecord(draft, imagePath)).eq('id', id).select('*').single();
  if (error) throw new Error(mapDbError(error.message, error.code));
  return categoryFromRecord(data as CategoryRecord, imageUrl);
}

export async function deleteCategory(id: string): Promise<void> {
  const db = requireClient();
  const { error } = await db.from('categories').delete().eq('id', id).select('id').single();
  if (error) throw new Error(mapDbError(error.message, error.code));
}

/** True when another category already uses this name (prevents duplicates). */
export async function categoryNameTaken(name: string, excludeId?: string): Promise<boolean> {
  const db = requireClient();
  let query = db
    .from('categories')
    .select('id', { count: 'exact', head: true })
    .ilike('name', name.trim());
  if (excludeId) query = query.neq('id', excludeId);
  const { count, error } = await query;
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}

/** How many products currently reference this category ID. */
export async function countProductsInCategory(id: string): Promise<number> {
  const db = requireClient();
  const { count, error } = await db
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('category_id', id);
  if (error) throw new Error(error.message);
  return count ?? 0;
}
