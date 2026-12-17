import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Home, Image as ImageIcon, Megaphone, Package, Search, Star } from 'lucide-react';
import { Badge, ErrorState, PageHeader, Spinner } from '../components/ui/primitives';
import { SingleImageField } from '../components/product/ImageUploader';
import { fetchHomepageContent, saveHomepageContent } from '../lib/siteContent';
import { fetchCategories } from '../lib/categories';
import { fetchProductRows } from '../lib/products';
import type { Category, HomepageContent, ProductRow } from '../lib/types';
import { formatPrice } from '../lib/format';
import { useToast } from '../context/ToastContext';
import { recordSecurityEvent } from '../lib/security';

/**
 * Homepage content management at /homepage.
 * Values are stored in site_content and read by the public website through
 * the shared Supabase backend.
 */
export default function Homepage() {
  const toast = useToast();
  const [content, setContent] = useState<HomepageContent | null>(null);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [productSearch, setProductSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, p, cats] = await Promise.all([fetchHomepageContent(), fetchProductRows(), fetchCategories()]);
      setContent(c);
      setProducts(p.filter((row) => row.status === 'published'));
      setCategories(cats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Homepage content could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const patch = (updates: Partial<HomepageContent>) =>
    setContent((current) => (current ? { ...current, ...updates } : current));

  const toggleFeaturedProduct = (id: string) => {
    if (!content) return;
    const list = content.featured_products.includes(id)
      ? content.featured_products.filter((x) => x !== id)
      : [...content.featured_products, id];
    patch({ featured_products: list });
  };

  const toggleFeaturedCategory = (id: string) => {
    if (!content) return;
    const list = content.featured_categories.includes(id)
      ? content.featured_categories.filter((x) => x !== id)
      : [...content.featured_categories, id];
    patch({ featured_categories: list });
  };

  const filteredProducts = useMemo(() => {
    const term = productSearch.trim().toLowerCase();
    if (!term) return products;
    return products.filter((p) => `${p.title} ${p.category}`.toLowerCase().includes(term));
  }, [products, productSearch]);

  const save = async () => {
    if (!content) return;
    setSaving(true);
    try {
      await saveHomepageContent(content);
      await recordSecurityEvent('homepage_content_updated', {
        featured_products: content.featured_products.length,
        featured_categories: content.featured_categories.length,
      });
      toast.success('Homepage content saved — storefront integration is required to display them.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the homepage content.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner label="Loading homepage content…" />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!content) return null;

  return (
    <>
      <PageHeader
        title="Homepage content"
        subtitle="Edit what visitors see first on rafnainvestment.store. Saved content requires storefront integration before it appears publicly."
        actions={
          <button type="button" className="btn-primary" onClick={() => void save()} disabled={saving}>
            {saving ? 'Saving…' : (
              <>
                <Check size={16} /> Save changes
              </>
            )}
          </button>
        }
      />

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          {/* Hero */}
          <section className="card p-5 sm:p-6">
            <h2 className="section-title flex items-center gap-2">
              <Home size={16} className="text-champagne-500" aria-hidden />
              Hero banner
            </h2>
            <div className="mt-4 space-y-4">
              <SingleImageField
                label="Hero background image"
                folder="site"
                value={content.hero_image}
                onChange={(url) => patch({ hero_image: url })}
              />
              <div>
                <label htmlFor="hero-headline" className="field-label">
                  Hero headline
                </label>
                <input
                  id="hero-headline"
                  className="field-input"
                  placeholder="e.g. A little more comfort, every night."
                  value={content.hero_headline ?? ''}
                  onChange={(e) => patch({ hero_headline: e.target.value || null })}
                  maxLength={120}
                />
              </div>
              <div>
                <label htmlFor="hero-desc" className="field-label">
                  Hero description
                </label>
                <textarea
                  id="hero-desc"
                  className="field-input min-h-24 resize-y"
                  placeholder="Short supporting copy shown under the headline."
                  value={content.hero_description ?? ''}
                  onChange={(e) => patch({ hero_description: e.target.value || null })}
                  rows={3}
                  maxLength={300}
                />
              </div>
            </div>
          </section>

          {/* Promo banner */}
          <section className="card p-5 sm:p-6">
            <h2 className="section-title flex items-center gap-2">
              <Megaphone size={16} className="text-champagne-500" aria-hidden />
              Promotional banner
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">An optional strip for offers and seasonal promotions.</p>
            <div className="mt-4 space-y-4">
              <SingleImageField
                label="Promo image"
                folder="site"
                value={content.promo_banner?.image_url ?? null}
                onChange={(url) =>
                  patch({ promo_banner: { ...(content.promo_banner ?? {}), image_url: url ?? undefined } })
                }
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="promo-title" className="field-label">
                    Promo title
                  </label>
                  <input
                    id="promo-title"
                    className="field-input"
                    placeholder="e.g. Free Nairobi delivery"
                    value={content.promo_banner?.title ?? ''}
                    onChange={(e) =>
                      patch({ promo_banner: { ...(content.promo_banner ?? {}), title: e.target.value || undefined } })
                    }
                    maxLength={80}
                  />
                </div>
                <div>
                  <label htmlFor="promo-subtitle" className="field-label">
                    Promo subtitle
                  </label>
                  <input
                    id="promo-subtitle"
                    className="field-input"
                    placeholder="e.g. On all orders this month"
                    value={content.promo_banner?.subtitle ?? ''}
                    onChange={(e) =>
                      patch({ promo_banner: { ...(content.promo_banner ?? {}), subtitle: e.target.value || undefined } })
                    }
                    maxLength={120}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="promo-link" className="field-label">
                  Promo link (optional)
                </label>
                <input
                  id="promo-link"
                  className="field-input"
                  placeholder="https://rafnainvestment.store/products/…"
                  value={content.promo_banner?.link ?? ''}
                  onChange={(e) =>
                    patch({ promo_banner: { ...(content.promo_banner ?? {}), link: e.target.value || undefined } })
                  }
                />
              </div>
            </div>
          </section>
        </div>

        {/* Featured selections */}
        <div className="space-y-5">
          <section className="card p-5 sm:p-6">
            <h2 className="section-title flex items-center gap-2">
              <Star size={16} className="text-champagne-500" aria-hidden />
              Featured products
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              {content.featured_products.length} selected · only published products can be featured.
            </p>

            <div className="relative mt-3">
              <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
              <input
                className="field-input pl-9!"
                placeholder="Search products…"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                aria-label="Search products to feature"
              />
            </div>

            <ul className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {filteredProducts.map((p) => {
                const selected = content.featured_products.includes(p.id);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => toggleFeaturedProduct(p.id)}
                      className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                        selected ? 'border-champagne-400 bg-champagne-50' : 'border-line bg-white hover:border-slate-300'
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          selected ? 'border-champagne-500 bg-champagne-400 text-navy-900' : 'border-slate-300'
                        }`}
                      >
                        {selected && <Check size={11} strokeWidth={3} />}
                      </span>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded bg-navy-50">
                        {p.image_url ? (
                          <img src={p.image_url} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <Package size={13} className="text-navy-300" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-navy-900">{p.title}</span>
                        <span className="block text-xs text-slate-500">{formatPrice(p.price)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
              {filteredProducts.length === 0 && (
                <li className="px-1 py-6 text-center text-sm text-slate-400">No published products found.</li>
              )}
            </ul>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="section-title flex items-center gap-2">
              <ImageIcon size={16} className="text-champagne-500" aria-hidden />
              Featured categories
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">{content.featured_categories.length} selected.</p>
            <ul className="mt-3 space-y-1.5">
              {categories.map((c) => {
                const selected = content.featured_categories.includes(c.id);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => toggleFeaturedCategory(c.id)}
                      className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors ${
                        selected ? 'border-champagne-400 bg-champagne-50' : 'border-line bg-white hover:border-slate-300'
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          selected ? 'border-champagne-500 bg-champagne-400 text-navy-900' : 'border-slate-300'
                        }`}
                      >
                        {selected && <Check size={11} strokeWidth={3} />}
                      </span>
                      <span className="flex-1 text-navy-900">{c.name}</span>
                      {!c.visible && <Badge tone="red">Hidden</Badge>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>

      <div className="sticky bottom-4 mt-5 flex justify-end xl:hidden">
        <button type="button" className="btn-primary shadow-[var(--shadow-lift)]" onClick={() => void save()} disabled={saving}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>

      <p className="mt-6 text-center text-xs text-slate-400">
        The public website must be configured to read these settings from the shared database.{' '}
        <Link to="/products" className="underline">
          Manage featured products
        </Link>
      </p>
    </>
  );
}
