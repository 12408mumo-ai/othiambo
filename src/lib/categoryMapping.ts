import type { Category } from './types';

export interface CategoryDraft {
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  visible: boolean;
  sort_order: number;
}

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string | null;
  description: string | null;
  image_path: string | null;
  is_visible: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export function categoryFromRecord(row: CategoryRecord, toUrl: (path: string) => string): Category {
  return {
    id: row.id, name: row.name, slug: row.slug, description: row.description,
    image_url: row.image_path ? toUrl(row.image_path) : null,
    visible: row.is_visible, sort_order: row.display_order,
    created_at: row.created_at, updated_at: row.updated_at,
  };
}

/** Preserve omitted fields in partial updates, including visibility-only updates. */
export function categoryToRecord(draft: Partial<CategoryDraft>, toPath: (url: string) => string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (draft.name !== undefined) result.name = draft.name;
  if (draft.slug !== undefined) result.slug = draft.slug;
  if (draft.description !== undefined) result.description = draft.description;
  if (draft.image_url !== undefined) result.image_path = draft.image_url === null ? null : toPath(draft.image_url);
  if (draft.visible !== undefined) result.is_visible = draft.visible;
  if (draft.sort_order !== undefined) result.display_order = draft.sort_order;
  return result;
}
