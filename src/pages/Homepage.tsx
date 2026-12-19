import { useCallback, useEffect, useState } from 'react';
import { ErrorState, PageHeader, Spinner } from '../components/ui/primitives';
import { fetchHomepageContent, type HomepageBanner, type HomepageSettings } from '../lib/siteContent';
import { fetchProductRows } from '../lib/products';
import { fetchCategories } from '../lib/categories';
import { imageUrl } from '../lib/upload';
import type { Category, ProductRow } from '../lib/types';

export default function Homepage() {
  const [content, setContent] = useState<{settings: HomepageSettings | null; banners: HomepageBanner[]; productIds: string[]; categoryIds: string[]} | null>(null);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [data, productRows, categoryRows] = await Promise.all([fetchHomepageContent(), fetchProductRows(), fetchCategories()]);
      setContent(data); setProducts(productRows); setCategories(categoryRows);
    } catch (err) { setError(err instanceof Error ? err.message : 'Homepage content could not be loaded.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (loading) return <Spinner label="Loading homepage content…" />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!content) return null;
  return <>
    <PageHeader title="Homepage content" subtitle="Review the current homepage settings and featured selections." />
    <p role="status" className="mb-5 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">Read-only: editing is unavailable until the existing settings and banner row identities and write permissions are verified. This page does not confirm what the public storefront displays.</p>
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="card p-6"><h2 className="section-title">Hero banner</h2>
        {!content.settings ? <p className="mt-3 text-sm">No settings row found.</p> : <div className="mt-3 space-y-2 text-sm">
          {content.settings.hero_image_path && <img src={imageUrl(content.settings.hero_image_path)} alt="Hero" className="max-h-48 rounded object-cover" />}
          <p><strong>Heading:</strong> {content.settings.hero_heading || 'Not set'}</p><p><strong>Description:</strong> {content.settings.hero_description || 'Not set'}</p>
        </div>}
      </section>
      <section className="card p-6"><h2 className="section-title">Promotional banners</h2>
        {content.banners.length === 0 && <p className="mt-3 text-sm">No banners found.</p>}
        <ul className="mt-3 space-y-4">{content.banners.map((banner, index) => <li key={index} className="border-b border-line pb-3 text-sm">
          {banner.image_path && <img src={imageUrl(banner.image_path)} alt="" className="mb-2 max-h-28 rounded object-cover" />}
          <p><strong>{banner.title || 'Untitled banner'}</strong> · {banner.is_active ? 'Active' : 'Inactive'} · Order {banner.display_order}</p><p>{banner.subtitle}</p><p className="break-all">{banner.link_url}</p>
        </li>)}</ul>
      </section>
      <section className="card p-6"><h2 className="section-title">Featured products</h2><p className="mt-1 text-sm text-slate-500">Published, in-stock items are eligible. Ineligible selections are flagged.</p>
        <ul className="mt-3 space-y-2">{content.productIds.map((id) => { const p = products.find(row => String(row.id) === id); return <li key={id} className="text-sm">{p?.title ?? 'Product unavailable to this account'}{p && p.status !== 'published' && ' — Unpublished'}{p && p.stock_status !== 'in_stock' && ` — ${p.stock_status.replaceAll('_', ' ')}`}</li>; })}</ul>
        {!content.productIds.length && <p className="mt-3 text-sm">No featured products found.</p>}
      </section>
      <section className="card p-6"><h2 className="section-title">Featured categories</h2><p className="mt-1 text-sm text-slate-500">Hidden selections are flagged.</p>
        <ul className="mt-3 space-y-2">{content.categoryIds.map((id) => { const c = categories.find(row => String(row.id) === id); return <li key={id} className="text-sm">{c?.name ?? 'Category unavailable to this account'}{c && !c.visible && ' — Hidden'}</li>; })}</ul>
        {!content.categoryIds.length && <p className="mt-3 text-sm">No featured categories found.</p>}
      </section>
    </div>
  </>;
}
