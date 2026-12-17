import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { FolderTree, Pencil, Plus, Trash2, Eye, EyeOff } from 'lucide-react';
import { Badge, EmptyState, ErrorState, PageHeader, Spinner } from '../components/ui/primitives';
import Modal, { ConfirmDialog } from '../components/ui/Modal';
import {
  categoryNameTaken,
  countProductsInCategory,
  createCategory,
  deleteCategory,
  fetchCategories,
  updateCategory,
} from '../lib/categories';
import { fetchProductRows } from '../lib/products';
import { slugify } from '../lib/format';
import type { Category } from '../lib/types';
import { useToast } from '../context/ToastContext';
import { SingleImageField } from '../components/product/ImageUploader';
import { recordSecurityEvent } from '../lib/security';

interface EditorState {
  mode: 'create' | 'edit';
  category: Category | null;
  open: boolean;
}

const EMPTY_FORM = { name: '', slug: '', description: '', image_url: '' as string | null, visible: true };

/** Category management at /categories. */
export default function Categories() {
  const toast = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [productCounts, setProductCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editor, setEditor] = useState<EditorState>({ mode: 'create', category: null, open: false });
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [formErrors, setFormErrors] = useState<{ name?: string; slug?: string }>({});
  const [saving, setSaving] = useState(false);

  const [toDelete, setToDelete] = useState<{ category: Category | null; busy: boolean }>({
    category: null,
    busy: false,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cats, products] = await Promise.all([fetchCategories(), fetchProductRows()]);
      setCategories(cats);
      const counts: Record<string, number> = {};
      for (const p of products) counts[p.category] = (counts[p.category] ?? 0) + 1;
      setProductCounts(counts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Categories could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setForm({ ...EMPTY_FORM });
    setFormErrors({});
    setEditor({ mode: 'create', category: null, open: true });
  };

  const openEdit = (category: Category) => {
    setForm({
      name: category.name,
      slug: category.slug ?? '',
      description: category.description ?? '',
      image_url: category.image_url,
      visible: category.visible,
    });
    setFormErrors({});
    setEditor({ mode: 'edit', category, open: true });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errors: { name?: string; slug?: string } = {};
    if (!form.name.trim()) errors.name = 'Category name is required.';
    if (form.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug)) {
      errors.slug = 'Use lowercase letters, numbers and hyphens only.';
    }
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    try {
      // Prevent duplicate categories.
      if (await categoryNameTaken(form.name, editor.category?.id)) {
        setFormErrors({ name: 'A category with this name already exists.' });
        toast.error('That category already exists.');
        return;
      }

      const payload = {
        name: form.name.trim(),
        slug: form.slug.trim() || slugify(form.name),
        description: form.description.trim() || null,
        image_url: form.image_url,
        visible: form.visible,
      };

      if (editor.mode === 'edit' && editor.category && editor.category.name !== payload.name && await countProductsInCategory(editor.category.name) > 0) {
        throw new Error('Reassign products in this category before renaming it.');
      }
      if (editor.mode === 'create') {
        await createCategory({ ...payload, sort_order: (categories.at(-1)?.sort_order ?? 0) + 10 });
        await recordSecurityEvent('category_created', { category: payload.name });
        toast.success(`Category “${payload.name}” created.`);
      } else if (editor.category) {
        await updateCategory(editor.category.id, payload);
        await recordSecurityEvent('category_updated', { category: payload.name });
        toast.success(`Category “${payload.name}” updated.`);
      }
      setEditor((s) => ({ ...s, open: false }));
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the category.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    const category = toDelete.category;
    if (!category) return;
    setToDelete((s) => ({ ...s, busy: true }));
    try {
      const used = await countProductsInCategory(category.name);
      if (used > 0) throw new Error('Reassign products in this category before deleting it.');
      await deleteCategory(category.id);
      await recordSecurityEvent('category_deleted', { category: category.name });
      setToDelete({ category: null, busy: false });
      toast.success(
        used > 0
          ? `Category “${category.name}” deleted. ${used} product${used === 1 ? '' : 's'} still ${used === 1 ? 'uses' : 'use'} it — update ${used === 1 ? 'its' : 'their'} category when convenient.`
          : `Category “${category.name}” deleted.`,
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete the category.');
      setToDelete((s) => ({ ...s, busy: false }));
    }
  };

  const toggleVisibility = async (category: Category) => {
    try {
      await updateCategory(category.id, { visible: !category.visible });
      setCategories((current) => current.map((c) => (c.id === category.id ? { ...c, visible: !c.visible } : c)));
      toast.success(
        category.visible
          ? `“${category.name}” is now hidden from the website.`
          : `“${category.name}” is now visible on the website.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update visibility.');
    }
  };

  if (loading) return <Spinner label="Loading categories…" />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;

  return (
    <>
      <PageHeader
        title="Categories"
        subtitle={`${categories.length} categor${categories.length === 1 ? 'y' : 'ies'} · products are grouped by these names`}
        actions={
          <button type="button" className="btn-primary" onClick={openCreate}>
            <Plus size={16} />
            New category
          </button>
        }
      />

      {categories.length === 0 ? (
        <EmptyState
          title="No categories yet"
          description="Create the categories your products will be grouped under, e.g. Mattresses, Duvets & Bedding."
          action={
            <button type="button" className="btn-primary" onClick={openCreate}>
              <Plus size={15} />
              Create category
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {categories.map((c) => (
            <article key={c.id} className="card flex flex-col overflow-hidden">
              <div className="relative h-36 bg-navy-50">
                {c.image_url ? (
                  <img src={c.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
                ) : (
                  <div className="flex h-full items-center justify-center text-navy-300">
                    <FolderTree size={34} aria-hidden />
                  </div>
                )}
                {!c.visible && (
                  <span className="absolute top-2.5 left-2.5">
                    <Badge tone="red">Hidden</Badge>
                  </span>
                )}
              </div>
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-medium text-navy-900">{c.name}</h2>
                  <Badge tone="slate">{productCounts[c.name] ?? 0} products</Badge>
                </div>
                {c.description && (
                  <p className="mt-1.5 line-clamp-2 flex-1 text-[13px] text-slate-500">{c.description}</p>
                )}
                {!c.description && <div className="flex-1" />}
                <div className="mt-3.5 flex items-center gap-1.5 border-t border-line pt-3">
                  <button type="button" className="btn-ghost px-2.5! py-1.5! text-xs" onClick={() => openEdit(c)}>
                    <Pencil size={14} /> Edit
                  </button>
                  <button
                    type="button"
                    className="btn-ghost px-2.5! py-1.5! text-xs"
                    onClick={() => void toggleVisibility(c)}
                    title={c.visible ? 'Hide from website' : 'Show on website'}
                  >
                    {c.visible ? <EyeOff size={14} /> : <Eye size={14} />}
                    {c.visible ? 'Hide' : 'Show'}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost ml-auto px-2.5! py-1.5! text-xs text-red-600! hover:bg-red-50!"
                    onClick={() => setToDelete({ category: c, busy: false })}
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create / edit dialog */}
      <Modal
        open={editor.open}
        onClose={() => setEditor((s) => ({ ...s, open: false }))}
        title={editor.mode === 'create' ? 'New category' : `Edit: ${editor.category?.name ?? ''}`}
        description="Categories group products on the public website."
        footer={
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setEditor((s) => ({ ...s, open: false }))}
              disabled={saving}
            >
              Cancel
            </button>
            <button type="submit" form="category-form" className="btn-primary" disabled={saving}>
              {saving ? 'Saving…' : editor.mode === 'create' ? 'Create category' : 'Save changes'}
            </button>
          </>
        }
      >
        <form id="category-form" onSubmit={submit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="cat-name" className="field-label">
              Category name *
            </label>
            <input
              id="cat-name"
              className="field-input"
              placeholder="e.g. Mattress Protectors"
              value={form.name}
              onChange={(e) => {
                const name = e.target.value;
                setForm((f) => ({
                  ...f,
                  name,
                  slug: f.slug && editor.mode === 'edit' ? f.slug : slugify(name),
                }));
                setFormErrors((er) => ({ ...er, name: undefined }));
              }}
              maxLength={80}
            />
            {formErrors.name && <p className="field-error">{formErrors.name}</p>}
          </div>

          <div>
            <label htmlFor="cat-slug" className="field-label">
              Slug
            </label>
            <input
              id="cat-slug"
              className="field-input font-mono text-[13px]"
              placeholder="mattress-protectors"
              value={form.slug}
              onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value.toLowerCase() }))}
            />
            {formErrors.slug && <p className="field-error">{formErrors.slug}</p>}
          </div>

          <div>
            <label htmlFor="cat-desc" className="field-label">
              Description
            </label>
            <textarea
              id="cat-desc"
              className="field-input min-h-24 resize-y"
              placeholder="Shown under the category on the website (optional)."
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              rows={3}
            />
          </div>

          <SingleImageField
            label="Category image"
            folder="categories"
            value={form.image_url}
            onChange={(url) => setForm((f) => ({ ...f, image_url: url }))}
          />

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-slate-50 p-3.5">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-navy-900"
              checked={form.visible}
              onChange={(e) => setForm((f) => ({ ...f, visible: e.target.checked }))}
            />
            <span>
              <span className="block text-sm font-medium text-navy-900">Visible on the website</span>
              <span className="block text-xs text-slate-500">
                Hidden categories do not appear in navigation or filters for customers.
              </span>
            </span>
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete.category)}
        title="Delete category?"
        destructive
        busy={toDelete.busy}
        confirmLabel="Delete category"
        message={
          <>
            <strong>“{toDelete.category?.name}”</strong> will be removed. Products currently using it keep their category
            name — you can reassign them afterwards. This cannot be undone.
          </>
        }
        onConfirm={() => void confirmDelete()}
        onCancel={() => setToDelete({ category: null, busy: false })}
      />
    </>
  );
}
