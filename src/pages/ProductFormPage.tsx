import { fetchCategories } from '../lib/categories';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Layers, Plus, Save, Tag, Trash2, UploadCloud, Boxes } from 'lucide-react';
import { Badge, ErrorState, PageHeader, Spinner } from '../components/ui/primitives';
import ImageUploader from '../components/product/ImageUploader';
import {
  createProduct,
  fetchProduct,
  mapDbError,
  slugTaken,
  updateProduct,
  type ProductDraft,
} from '../lib/products';
import { slugify } from '../lib/format';
import type { Category, Product, ProductVariant, StockStatus } from '../lib/types';
import { useToast } from '../context/ToastContext';
import { recordSecurityEvent } from '../lib/security';

interface Props {
  mode: 'create' | 'edit';
}

interface FormState {
  title: string;
  slug: string;
  slugTouched: boolean;
  category: string;
  short_description: string;
  description: string;
  price: string;
  original_price: string;
  images: string[];
  variants: ProductVariant[];
  stock_status: StockStatus;
}

const EMPTY: FormState = {
  title: '',
  slug: '',
  slugTouched: false,
  category: '',
  short_description: '',
  description: '',
  price: '',
  original_price: '',
  images: [],
  variants: [],
  stock_status: 'in_stock',
};

const STOCK_OPTIONS: { value: StockStatus; label: string; hint: string }[] = [
  { value: 'in_stock', label: 'In Stock', hint: 'Ready to sell and deliver.' },
  { value: 'out_of_stock', label: 'Out of Stock', hint: 'Mark this item as unavailable.' },
  { value: 'available_on_request', label: 'Available on Request', hint: 'Customers can enquire to order.' },
];

type Errors = Partial<Record<keyof FormState, string>>;

function validate(form: FormState): Errors {
  const errors: Errors = {};
  if (!form.title.trim()) errors.title = 'Product name is required.';
  else if (form.title.trim().length < 2) errors.title = 'Product name is too short.';

  if (!form.category) errors.category = 'Choose a category.';

  const price = Number(form.price);
  if (!form.price.trim()) errors.price = 'Selling price is required.';
  else if (!Number.isFinite(price) || price <= 0) errors.price = 'Enter a valid price greater than 0.';

  if (form.original_price.trim()) {
    const original = Number(form.original_price);
    if (!Number.isFinite(original) || original <= 0) {
      errors.original_price = 'Enter a valid original price, or leave it empty.';
    } else if (original < price) {
      errors.original_price = 'Original price should be higher than the selling price (it is the pre-discount price).';
    }
  }

  if (form.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug)) {
    errors.slug = 'Use lowercase letters, numbers and hyphens only.';
  }

  return errors;
}

/** Add (/products/new) and edit (/products/:id/edit) share this form. */
export default function ProductFormPage({ mode }: Props) {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [form, setForm] = useState<FormState>(EMPTY);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(mode === 'edit');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState<'draft' | 'publish' | 'keep' | null>(null);
  const [existing, setExisting] = useState<Product | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cats = await fetchCategories();
        if (cancelled) return;
        setCategories(cats.filter((c) => c.visible || mode === 'edit'));

        if (mode === 'edit' && id) {
          const product = await fetchProduct(id);
          if (cancelled) return;
          if (!product) {
            setLoadError('That product could not be found. It may have been deleted.');
            return;
          }
          setExisting(product);
          setForm({
            title: product.title,
            slug: product.slug ?? '',
            slugTouched: Boolean(product.slug),
            category: product.category,
            short_description: product.short_description ?? '',
            description: product.description ?? '',
            price: String(product.price ?? ''),
            original_price: product.original_price != null ? String(product.original_price) : '',
            images: product.images?.length ? product.images : product.image_url ? [product.image_url] : [],
            variants: product.variants?.length ? product.variants : [],
            stock_status: product.stock_status ?? 'in_stock',
          });
        }
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'The form could not be loaded.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, id]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  // Auto-generate the slug until the admin edits it by hand.
  const onTitleChange = (title: string) => {
    setForm((current) => ({
      ...current,
      title,
      slug: current.slugTouched ? current.slug : slugify(title),
    }));
    setErrors((current) => ({ ...current, title: undefined, slug: undefined }));
  };

  const priceNumber = Number(form.price);
  const hasPrice = form.price.trim() !== '' && Number.isFinite(priceNumber) && priceNumber > 0;

  const buildDraft = useCallback((): ProductDraft => {
    const price = Number(form.price);
    const original = form.original_price.trim() ? Number(form.original_price) : null;
    return {
      title: form.title.trim(),
      slug: form.slug.trim() || slugify(form.title),
      category: form.category,
      price,
      original_price: original != null && Number.isFinite(original) ? original : null,
      description: form.description.trim(),
      short_description: form.short_description.trim() || null,
      image_url: form.images[0] ?? '',
      images: form.images,
      variants: form.variants.filter((v) => v.name.trim() && v.options.some((o) => o.trim())).map(v => ({ name: v.name.trim(), options: [...new Set(v.options.map(o => o.trim()).filter(Boolean))] })),
      stock_status: form.stock_status,
    };
  }, [form]);

  const submit = async (intent: 'draft' | 'publish' | 'keep') => {
    if (saving || uploading) { if (uploading) toast.info('Please wait for your images to finish uploading.'); return; }
    const validation = validate(form);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      toast.error('Please fix the highlighted fields.');
      return;
    }

    const draft = buildDraft();
    setSaving(intent);
    try {
      // Slug uniqueness (excluding the product being edited).
      if (await slugTaken(draft.slug, existing?.id)) {
        setErrors({ slug: 'Another product already uses this slug. Change it slightly.' });
        toast.error('That slug is already taken.');
        return;
      }

      if (mode === 'create') {
        const status = intent === 'publish' ? 'published' : 'draft';
        const created = await createProduct(draft, status);
        await recordSecurityEvent('product_created', { product: created.title, status });
        toast.success(
          status === 'published'
            ? `“${created.title}” published successfully.`
            : `“${created.title}” saved as a draft.`,
        );
      } else if (existing) {
        const status =
          intent === 'publish' ? 'published' : intent === 'draft' ? 'draft' : existing.status;
        const updated = await updateProduct(existing.id, { ...draft, status });
        await recordSecurityEvent('product_updated', { product: updated.title, status });
        toast.success(
          intent === 'publish' && status === 'published' && existing.status === 'draft'
            ? `“${updated.title}” published successfully.`
            : `“${updated.title}” saved.`,
        );
      }
      navigate('/products');
    } catch (err) {
      toast.error(mapDbError(err instanceof Error ? err.message : 'Could not save the product.'));
    } finally {
      setSaving(null);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit(existing?.status === 'published' ? 'keep' : 'draft');
  };

  const variantErrors = useMemo(() => form.variants.map((v) => !v.name.trim()), [form.variants]);

  if (loading) return <Spinner label="Loading form…" />;
  if (loadError) return <ErrorState message={loadError} onRetry={() => navigate('/products')} />;

  const isPublished = existing?.status === 'published';

  return (
    <>
      <PageHeader
        title={mode === 'create' ? 'Add product' : `Edit: ${existing?.title ?? ''}`}
        subtitle={
          mode === 'create'
            ? 'Fill in the details below — you can save a draft and publish whenever you are ready.'
            : 'Update only the details you need to change.'
        }
        actions={
          <Link to="/products" className="btn-secondary">
            <ArrowLeft size={15} />
            Back to products
          </Link>
        }
      />

      <form onSubmit={onSubmit} noValidate className="grid gap-5 xl:grid-cols-3">
        {/* Main column */}
        <div className="space-y-5 xl:col-span-2">
          {/* Product information */}
          <section className="card p-5 sm:p-6">
            <h2 className="section-title flex items-center gap-2">
              <Tag size={16} className="text-champagne-500" aria-hidden />
              Product information
            </h2>
            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="title" className="field-label">
                  Product name *
                </label>
                <input
                  id="title"
                  className="field-input"
                  placeholder="e.g. Royal Orthopaedic Mattress 6×6"
                  value={form.title}
                  onChange={(e) => onTitleChange(e.target.value)}
                  maxLength={150}
                />
                {errors.title && <p className="field-error">{errors.title}</p>}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="slug" className="field-label">
                    URL slug
                  </label>
                  <input
                    id="slug"
                    className="field-input font-mono text-[13px]"
                    placeholder="royal-orthopaedic-mattress-6x6"
                    value={form.slug}
                    onChange={(e) => {
                      set('slug', e.target.value.toLowerCase());
                      setForm((current) => ({ ...current, slugTouched: true }));
                    }}
                  />
                  <p className="field-hint">
                    Generated from the name — editable. Used in the product link.
                  </p>
                  {errors.slug && <p className="field-error">{errors.slug}</p>}
                </div>

                <div>
                  <label htmlFor="category" className="field-label">
                    Category *
                  </label>
                  <select
                    id="category"
                    className="field-input"
                    value={form.category}
                    onChange={(e) => set('category', e.target.value)}
                  >
                    <option value="">Select a category…</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {errors.category && <p className="field-error">{errors.category}</p>}
                  {!errors.category && categories.length === 0 && (
                    <p className="field-hint">
                      No categories yet — <Link to="/categories" className="font-medium text-navy-600 underline">create one first</Link>.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="short" className="field-label">
                  Short description
                </label>
                <input
                  id="short"
                  className="field-input"
                  placeholder="One-line summary shown in product lists (optional)"
                  value={form.short_description}
                  onChange={(e) => set('short_description', e.target.value)}
                  maxLength={200}
                />
              </div>

              <div>
                <label htmlFor="description" className="field-label">
                  Full description
                </label>
                <textarea
                  id="description"
                  className="field-input min-h-36 resize-y"
                  placeholder="Materials, firmness, dimensions, care instructions — everything a customer should know."
                  value={form.description}
                  onChange={(e) => set('description', e.target.value)}
                  rows={6}
                />
              </div>
            </div>
          </section>

          {/* Pricing */}
          <section className="card p-5 sm:p-6">
            <h2 className="section-title flex items-center gap-2">
              <Layers size={16} className="text-champagne-500" aria-hidden />
              Pricing
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="price" className="field-label">
                  Selling price (KSh) *
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-medium text-slate-400">
                    KSh
                  </span>
                  <input
                    id="price"
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    className="field-input pl-14!"
                    placeholder="18500"
                    value={form.price}
                    onChange={(e) => set('price', e.target.value)}
                  />
                </div>
                {errors.price && <p className="field-error">{errors.price}</p>}
              </div>

              <div>
                <label htmlFor="original" className="field-label">
                  Original price (KSh)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-medium text-slate-400">
                    KSh
                  </span>
                  <input
                    id="original"
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    className="field-input pl-14!"
                    placeholder="22000 (optional)"
                    value={form.original_price}
                    onChange={(e) => set('original_price', e.target.value)}
                  />
                </div>
                {errors.original_price ? (
                  <p className="field-error">{errors.original_price}</p>
                ) : (
                  <p className="field-hint">Leave empty unless the product is on discount.</p>
                )}
              </div>
            </div>
          </section>

          {/* Images */}
          <section className="card p-5 sm:p-6">
            <h2 className="section-title flex items-center gap-2">
              <UploadCloud size={16} className="text-champagne-500" aria-hidden />
              Product images
            </h2>
            <div className="mt-4">
              <ImageUploader images={form.images} onChange={(imgs) => set('images', imgs)} folder="products" onUploadingChange={setUploading} />
              {uploading && <p className="field-hint">Please wait until your photos finish uploading before saving.</p>}
            </div>
          </section>

          {/* Variants */}
          <section className="card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="section-title">Product variants</h2>
              <button
                type="button"
                className="btn-secondary py-2!"
                onClick={() =>
                  set('variants', [...form.variants, { name: '', options: [] }])
                }
              >
                <Plus size={15} />
                Add option
              </button>
            </div>
            <p className="mt-1.5 text-sm text-slate-500">
              e.g. mattress sizes (4×6, 5×6, 6×6) or colours. Optional.
            </p>

            {form.variants.length === 0 ? (
              <p className="mt-4 rounded-lg border border-dashed border-line bg-slate-50 px-4 py-5 text-center text-sm text-slate-500">
                No variants — this product sells as a single option.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {form.variants.map((variant, index) => (
                  <li key={index} className="rounded-xl border border-line bg-slate-50/70 p-3.5">
                    <div className="flex flex-col gap-3 sm:flex-row">
                      <div className="sm:w-48">
                        <input
                          className="field-input"
                          placeholder="Option name (e.g. Size)"
                          aria-label={`Variant ${index + 1} name`}
                          value={variant.name}
                          onChange={(e) => {
                            const next = [...form.variants];
                            next[index] = { ...variant, name: e.target.value };
                            set('variants', next);
                          }}
                        />
                        {variantErrors[index] && (
                          <p className="field-error">Give this option a name or remove it.</p>
                        )}
                      </div>
                      <div className="flex-1">
                        <input
                          className="field-input"
                          placeholder="Options separated by commas (e.g. 4×6, 5×6, 6×6)"
                          aria-label={`Variant ${index + 1} options`}
                          value={variant.options.join(',')}
                          onChange={(e) => {
                            const next = [...form.variants];
                            next[index] = {
                              ...variant,
                              options: e.target.value.split(','),
                            };
                            set('variants', next);
                          }}
                        />
                      </div>
                      <button
                        type="button"
                        className="btn-ghost self-start text-red-600! hover:bg-red-50!"
                        aria-label="Remove variant"
                        onClick={() => set('variants', form.variants.filter((_, i) => i !== index))}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Side column */}
        <div className="space-y-5">
          {/* Inventory */}
          <section className="card p-5 sm:p-6">
            <h2 className="section-title flex items-center gap-2">
              <Boxes size={16} className="text-champagne-500" aria-hidden />
              Inventory
            </h2>
            <fieldset className="mt-4 space-y-2.5">
              <legend className="sr-only">Stock availability</legend>
              {STOCK_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                    form.stock_status === opt.value
                      ? 'border-navy-600 bg-navy-50'
                      : 'border-line bg-white hover:border-slate-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="stock_status"
                    className="mt-1 h-4 w-4 accent-navy-900"
                    checked={form.stock_status === opt.value}
                    onChange={() => set('stock_status', opt.value)}
                  />
                  <span>
                    <span className="block text-sm font-medium text-navy-900">{opt.label}</span>
                    <span className="block text-xs text-slate-500">{opt.hint}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          </section>

          {/* Publication */}
          <section className="card p-5 sm:p-6">
            <h2 className="section-title">Publication</h2>
            <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-3">
              <span className="text-sm text-slate-600">Current status</span>
              <Badge tone={isPublished ? 'green' : 'slate'}>
                {isPublished ? 'Published — visible to customers' : 'Draft — hidden from customers'}
              </Badge>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              Published products are available to the storefront through Supabase. Draft visibility depends on the deployed RLS policies.
            </p>

            <div className="mt-4 space-y-2.5">
              {mode === 'create' ? (
                <>
                  <button
                    type="submit"
                    className="btn-primary w-full py-3!"
                    disabled={saving !== null || uploading}
                    onClick={() => setSaving('draft')}
                  >
                    {saving === 'draft' ? 'Saving…' : (
                      <>
                        <Save size={16} /> Save as Draft
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className="btn-gold w-full py-3!"
                    disabled={saving !== null || uploading}
                    onClick={() => void submit('publish')}
                  >
                    {saving === 'publish' ? 'Publishing…' : (
                      <>
                        <UploadCloud size={16} /> Publish Product
                      </>
                    )}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="submit"
                    className="btn-primary w-full py-3!"
                    disabled={saving !== null || uploading}
                    onClick={() => setSaving('keep')}
                  >
                    {saving === 'keep' ? 'Saving…' : (
                      <>
                        <Save size={16} /> Save Changes
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className={isPublished ? 'btn-secondary w-full py-3!' : 'btn-gold w-full py-3!'}
                    disabled={saving !== null || uploading}
                    onClick={() => void submit(isPublished ? 'draft' : 'publish')}
                  >
                    {saving === (isPublished ? 'draft' : 'publish')
                      ? 'Working…'
                      : isPublished
                        ? 'Unpublish Product'
                        : 'Publish Product'}
                  </button>
                </>
              )}
            </div>
          </section>

          {/* Live preview hint */}
          {form.images[0] && (
            <section className="card overflow-hidden">
              <p className="border-b border-line px-5 py-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                Main image preview
              </p>
              <img src={form.images[0]} alt="Main product preview" className="aspect-square w-full object-cover" />
              <div className="px-5 py-4">
                <p className="truncate text-sm font-medium text-navy-900">{form.title || 'Untitled product'}</p>
                <p className="mt-0.5 text-sm text-champagne-600">
                  {hasPrice ? `KSh ${priceNumber.toLocaleString('en-KE')}` : 'Price not set'}
                </p>
              </div>
            </section>
          )}
        </div>
      </form>
    </>
  );
}
