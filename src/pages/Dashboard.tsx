import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Boxes,
  ExternalLink,
  FileEdit,
  FolderTree,
  Package,
  PackageCheck,
  PackagePlus,
  PencilRuler,
  Timer,
} from 'lucide-react';
import { Badge, EmptyState, ErrorState, PageHeader, Spinner } from '../components/ui/primitives';
import { fetchDashboardStats, fetchDashboardRecentProducts } from '../lib/products';
import { PUBLIC_SITE_URL } from '../lib/supabase';
import { formatPrice, formatRelative } from '../lib/format';
import { STOCK_LABELS, type ProductRow } from '../lib/types';

interface Stats {
  total: number;
  published: number;
  draft: number;
  outOfStock: number;
}

function ProductMiniRow({ product, action }: { product: ProductRow; action: 'edit' | 'view' }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-navy-50">
        {product.image_url ? (
          <img src={product.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <Package size={16} className="text-navy-400" aria-hidden />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-navy-900" title={product.title}>
          {product.title}
        </p>
        <p className="truncate text-xs text-slate-500">
          {product.category} · {formatPrice(product.price)}
        </p>
      </div>
      <div className="hidden shrink-0 text-right text-xs text-slate-500 sm:block">
        {action === 'edit' ? `Updated ${formatRelative(product.updated_at)}` : `Added ${formatRelative(product.created_at)}`}
      </div>
      <Link
        to={action === 'edit' ? `/products/${product.id}/edit` : `/products/${product.id}`}
        className="btn-ghost shrink-0 px-2! py-1.5! text-navy-600"
        aria-label={action === 'edit' ? `Edit ${product.title}` : `View ${product.title}`}
      >
        {action === 'edit' ? <PencilRuler size={15} /> : <ArrowUpRight size={15} />}
      </Link>
    </li>
  );
}

/** Dashboard overview: real Supabase aggregates, recent activity, quick actions. */
export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recentlyAdded, setRecentlyAdded] = useState<ProductRow[]>([]);
  const [recentlyUpdated, setRecentlyUpdated] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, recent] = await Promise.all([fetchDashboardStats(), fetchDashboardRecentProducts()]);
      setStats(s);
      setRecentlyAdded(recent.added);
      setRecentlyUpdated(recent.updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The dashboard data could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <Spinner label="Loading dashboard…" />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!stats) return null;

  const cards = [
    { label: 'Total products', value: stats.total, icon: Package, tone: 'bg-navy-50 text-navy-700' },
    { label: 'Published', value: stats.published, icon: PackageCheck, tone: 'bg-emerald-50 text-emerald-700' },
    { label: 'Unpublished', value: stats.draft, icon: FileEdit, tone: 'bg-champagne-50 text-champagne-700' },
    { label: 'Out of stock', value: stats.outOfStock, icon: Boxes, tone: 'bg-red-50 text-red-700' },
  ];

  return (
    <>
      <div className="mb-5 sm:hidden">
        <p className="text-xs font-semibold tracking-widest text-champagne-600 uppercase">RAFNA INVESTMENTS</p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-navy-900">Welcome back</h1>
        <p className="mt-1 text-sm text-slate-500">Here is your catalogue overview.</p>
      </div>
      <div className="hidden sm:block"><PageHeader
        title="Dashboard"
        subtitle="Everything happening across the RAFNA INVESTMENTS catalogue."
        actions={
          <a href={PUBLIC_SITE_URL} target="_blank" rel="noopener noreferrer" className="btn-secondary">
            <ExternalLink size={15} />
            View Live Website
          </a>
        }
      /></div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="card p-3 sm:p-5">
            <div className="flex items-center justify-between">
              <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}>
                <Icon size={17} aria-hidden />
              </span>
              {label === 'Out of stock' && value > 0 && <Badge tone="red">Action needed</Badge>}
            </div>
            <p className="mt-2 font-display text-2xl font-semibold text-navy-900 sm:mt-3.5 sm:text-3xl">{value}</p>
            <p className="mt-0.5 text-[13px] text-slate-500">{label}</p>
          </div>
        ))}
      </div>

      <Link to="/products/new" className="btn-primary mt-5 flex min-h-12 w-full sm:hidden"><PackagePlus size={18} /> Add Product</Link>

      {/* Quick actions remain available on larger layouts and via mobile navigation. */}
      <div className="mt-6 hidden gap-3.5 sm:grid sm:grid-cols-2 lg:grid-cols-4">
        <Link to="/products/new" className="card group flex items-center gap-4 p-5 transition-shadow hover:shadow-[var(--shadow-lift)]">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-white">
            <PackagePlus size={20} aria-hidden />
          </span>
          <span>
            <span className="block text-sm font-semibold text-navy-900">Add a product</span>
            <span className="block text-[13px] text-slate-500">Upload photos, set price and publish.</span>
          </span>
          <ArrowUpRight size={16} className="ml-auto text-slate-300 transition-colors group-hover:text-champagne-500" />
        </Link>
        <Link to="/products" className="card group flex items-center gap-4 p-5 transition-shadow hover:shadow-[var(--shadow-lift)]">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-champagne-100 text-champagne-700">
            <Package size={20} aria-hidden />
          </span>
          <span>
            <span className="block text-sm font-semibold text-navy-900">Manage products</span>
            <span className="block text-[13px] text-slate-500">Edit, duplicate, publish or remove.</span>
          </span>
          <ArrowUpRight size={16} className="ml-auto text-slate-300 transition-colors group-hover:text-champagne-500" />
        </Link>
        <Link to="/categories" className="card group flex items-center gap-4 p-5 transition-shadow hover:shadow-[var(--shadow-lift)]">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-50 text-navy-700"><FolderTree size={20} aria-hidden /></span>
          <span><span className="block text-sm font-semibold text-navy-900">Manage categories</span><span className="block text-[13px] text-slate-500">Organise your products.</span></span>
          <ArrowUpRight size={16} className="ml-auto text-slate-300" />
        </Link>
        <a
          href={PUBLIC_SITE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="card group flex items-center gap-4 p-5 transition-shadow hover:shadow-[var(--shadow-lift)]"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-50 text-navy-700">
            <ExternalLink size={20} aria-hidden />
          </span>
          <span>
            <span className="block text-sm font-semibold text-navy-900">Open the live website</span>
            <span className="block text-[13px] text-slate-500">See what customers see.</span>
          </span>
          <ArrowUpRight size={16} className="ml-auto text-slate-300 transition-colors group-hover:text-champagne-500" />
        </a>
      </div>

      {/* Recent activity */}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="card hidden overflow-hidden sm:block">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <h2 className="section-title">Recently added</h2>
            <Link to="/products" className="text-sm font-medium text-navy-600 hover:text-champagne-600">
              All products
            </Link>
          </div>
          {recentlyAdded.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No products yet"
                description="Add your first product to start building the catalogue."
                action={
                  <Link to="/products/new" className="btn-primary">
                    <PackagePlus size={15} />
                    Add product
                  </Link>
                }
              />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {recentlyAdded.map((p) => (
                <ProductMiniRow key={p.id} product={p} action="view" />
              ))}
            </ul>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <h2 className="section-title"><span className="sm:hidden">Recent activity</span><span className="hidden sm:inline">Recently updated</span></h2>
            <span className="flex items-center gap-1.5 text-xs text-slate-400">
              <Timer size={13} aria-hidden />
              Latest changes
            </span>
          </div>
          {recentlyUpdated.length === 0 ? (
            <div className="p-4">
              <EmptyState title="Nothing updated yet" description="Edits to products will appear here." />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {recentlyUpdated.map((p) => (
                <ProductMiniRow key={p.id} product={p} action="edit" />
              ))}
            </ul>
          )}
        </section>
      </div>

      <details className="card mt-4 sm:hidden">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-navy-800">Recently added products</summary>
        {recentlyAdded.length ? <ul className="divide-y divide-line border-t border-line">{recentlyAdded.map((product) => <ProductMiniRow key={product.id} product={product} action="view" />)}</ul> : <p className="px-4 pb-4 text-sm text-slate-500">No products yet.</p>}
      </details>

      {/* Stock alert */}
      {stats.outOfStock > 0 && (
        <div className="mt-6 flex flex-col gap-3 rounded-[var(--radius-card)] border border-amber-200 bg-amber-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-amber-900">
            <strong>{stats.outOfStock}</strong> product{stats.outOfStock === 1 ? ' is' : 's are'} marked out of stock.
            {stats.outOfStock === 1 ? '' : ''} Customers cannot order {stats.outOfStock === 1 ? 'it' : 'them'} right now.
          </p>
          <Link to="/stock" className="btn-secondary shrink-0 border-amber-300! bg-white! text-amber-900!">
            Manage stock
          </Link>
        </div>
      )}

      {/* Public site snapshot */}
      <p className="mt-6 text-center text-xs text-slate-400">
        Products with status “Published” appear on rafnainvestment.store · stock:{' '}
        {Object.values(STOCK_LABELS).join(' · ')}
      </p>
    </>
  );
}
