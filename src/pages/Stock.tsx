import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Boxes, Check, Package, PackageX, Search, Undo2 } from 'lucide-react';
import { Badge, EmptyState, ErrorState, PageHeader, Spinner } from '../components/ui/primitives';
import { fetchProductRows, mapDbError } from '../lib/products';
import { fetchCategories } from '../lib/categories';
import { formatPrice, formatRelative } from '../lib/format';
import { STOCK_LABELS, type Category, type ProductRow, type StockStatus } from '../lib/types';
import { useToast } from '../context/ToastContext';
import { requireClient } from '../lib/supabase';

type Filter = 'all' | StockStatus;

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All products' },
  { value: 'in_stock', label: 'In Stock' },
  { value: 'out_of_stock', label: 'Out of Stock' },
  { value: 'available_on_request', label: 'Available on Request' },
];

function tone(status: StockStatus) {
  if (status === 'in_stock') return 'green' as const;
  if (status === 'out_of_stock') return 'red' as const;
  return 'amber' as const;
}

/**
 * Stock management at /stock — intentionally simple: update availability,
 * mark out of stock, restore stock, filter. No warehouse accounting.
 */
export default function Stock() {
  const toast = useToast();
  const [rows, setRows] = useState<ProductRow[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [products, cats] = await Promise.all([fetchProductRows(), fetchCategories()]);
      setRows(products);
      setCategories(cats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stock data could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((p) => {
      if (filter !== 'all' && p.stock_status !== filter) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (term && !p.title.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [rows, filter, categoryFilter, search]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: rows.length, in_stock: 0, out_of_stock: 0, available_on_request: 0 };
    for (const p of rows) c[p.stock_status] += 1;
    return c;
  }, [rows]);

  const setStock = async (product: ProductRow, status: StockStatus) => {
    if (product.stock_status === status) return;
    setBusyId(product.id);
    try {
      const db = requireClient();
      const { error: err } = await db.from('products').update({ stock_status: status }).eq('id', product.id).select('id').single();
      if (err) throw new Error(mapDbError(err.message, err.code));
      setRows((current) => current.map((r) => (r.id === product.id ? { ...r, stock_status: status } : r)));
      toast.success(`“${product.title}” → ${STOCK_LABELS[status]}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update stock.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <Spinner label="Loading stock…" />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;

  return (
    <>
      <PageHeader
        title="Stock management"
        subtitle="Update availability in one click. Public display of stock requires storefront support."
        actions={
          <Link to="/products/new" className="btn-secondary">
            <Package size={15} />
            Add product
          </Link>
        }
      />

      {/* Summary chips */}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {FILTERS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`card p-4 text-left transition-colors ${
              filter === value ? '!border-navy-600 ring-2 ring-navy-100' : 'hover:border-slate-300'
            }`}
          >
            <span className="flex items-center gap-2 text-[13px] text-slate-500">
              <Boxes size={14} aria-hidden className={value === 'out_of_stock' && counts[value] > 0 ? 'text-red-500' : 'text-navy-400'} />
              {label}
            </span>
            <span className="mt-1.5 block font-display text-2xl font-semibold text-navy-900">{counts[value]}</span>
          </button>
        ))}
      </div>

      {/* Toolbar */}
      <div className="card mb-4 flex flex-col gap-3 p-3.5 sm:flex-row">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            className="field-input pl-10!"
            placeholder="Search products…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search products"
          />
        </div>
        <select
          className="field-input sm:w-56"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
        >
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={rows.length === 0 ? 'No products yet' : 'No products match this filter'}
          description={rows.length === 0 ? 'Add products to start managing stock.' : 'Try a different filter.'}
        />
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-line">
            {filtered.map((p) => (
              <li key={p.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-navy-50">
                    {p.image_url ? (
                      <img src={p.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <Package size={16} className="text-navy-300" aria-hidden />
                    )}
                  </span>
                  <div className="min-w-0">
                    <Link to={`/products/${p.id}`} className="block truncate text-sm font-medium text-navy-900 hover:text-champagne-600">
                      {p.title}
                    </Link>
                    <p className="truncate text-xs text-slate-500">
                      {p.category} · {formatPrice(p.price)} · updated {formatRelative(p.updated_at || p.created_at)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <Badge tone={tone(p.stock_status)}>{STOCK_LABELS[p.stock_status]}</Badge>
                  <div className="flex gap-1.5">
                    {p.stock_status !== 'in_stock' && (
                      <button
                        type="button"
                        className="btn-secondary px-3! py-1.5! text-xs!"
                        disabled={busyId === p.id}
                        onClick={() => void setStock(p, 'in_stock')}
                        title="Restore stock"
                      >
                        <Undo2 size={13} />
                        Restore stock
                      </button>
                    )}
                    {p.stock_status !== 'out_of_stock' && (
                      <button
                        type="button"
                        className="btn-secondary px-3! py-1.5! text-xs! text-red-700! hover:border-red-200! hover:bg-red-50!"
                        disabled={busyId === p.id}
                        onClick={() => void setStock(p, 'out_of_stock')}
                        title="Mark out of stock"
                      >
                        <PackageX size={13} />
                        Out of stock
                      </button>
                    )}
                    {p.stock_status !== 'available_on_request' && (
                      <button
                        type="button"
                        className="btn-secondary px-3! py-1.5! text-xs!"
                        disabled={busyId === p.id}
                        onClick={() => void setStock(p, 'available_on_request')}
                        title="Mark available on request"
                      >
                        <Check size={13} />
                        On request
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
