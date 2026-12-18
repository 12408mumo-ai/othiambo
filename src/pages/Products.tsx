import { fetchCategories } from '../lib/categories';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Copy,
  Eye,
  MoreVertical,
  Package,
  PackagePlus,
  Pencil,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { Badge, EmptyState, ErrorState, PageHeader, Spinner } from '../components/ui/primitives';
import { ConfirmDialog } from '../components/ui/Modal';
import {
  deleteProduct,
  duplicateProduct,
  fetchProduct,
  fetchProductRows,
  setProductStatus,
} from '../lib/products';
import { formatPrice, formatRelative } from '../lib/format';
import { STOCK_LABELS, type Category, type ProductRow, type StockStatus } from '../lib/types';
import { useToast } from '../context/ToastContext';
import { recordSecurityEvent } from '../lib/security';

type SortKey = 'newest' | 'oldest' | 'name_asc' | 'name_desc' | 'price_asc' | 'price_desc' | 'updated';

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'updated', label: 'Recently updated' },
  { value: 'name_asc', label: 'Name A–Z' },
  { value: 'name_desc', label: 'Name Z–A' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
];

function stockTone(status: StockStatus) {
  if (status === 'in_stock') return 'green' as const;
  if (status === 'out_of_stock') return 'red' as const;
  return 'amber' as const;
}

interface RowMenuProps {
  product: ProductRow;
  onAction: (action: 'view' | 'edit' | 'duplicate' | 'delete' | 'toggle', product: ProductRow) => void;
}

function RowMenu({ product, onAction }: RowMenuProps) {
  const [open, setOpen] = useState(false);
  const items = [
    { key: 'view', label: 'View', icon: Eye },
    { key: 'edit', label: 'Edit', icon: Pencil },
    { key: 'duplicate', label: 'Duplicate', icon: Copy },
    {
      key: 'toggle',
      label: product.status === 'published' ? 'Unpublish' : 'Publish',
      icon: Upload,
    },
    { key: 'delete', label: 'Delete', icon: Trash2, danger: true },
  ] as const;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        className="rounded-lg p-2 text-slate-400 hover:bg-navy-50 hover:text-navy-800"
        aria-label={`Actions for ${product.title}`}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <MoreVertical size={17} />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-20 mt-1 w-44 overflow-hidden rounded-xl border border-line bg-white py-1 shadow-[var(--shadow-lift)]"
        >
          {items.map(({ key, label, icon: Icon, ...rest }) => (
            <button
              key={key}
              type="button"
              role="menuitem"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setOpen(false);
                onAction(key, product);
              }}
              className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm transition-colors hover:bg-slate-50 ${
                'danger' in rest && rest.danger ? 'text-red-600' : 'text-navy-800'
              }`}
            >
              <Icon size={15} aria-hidden />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Product management at /products. */
export default function Products() {
  const toast = useToast();
  const navigate = useNavigate();

  const [rows, setRows] = useState<ProductRow[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [sort, setSort] = useState<SortKey>('newest');

  const [confirm, setConfirm] = useState<{ open: boolean; product: ProductRow | null; busy: boolean }>({
    open: false,
    product: null,
    busy: false,
  });
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [products, cats] = await Promise.all([fetchProductRows(), fetchCategories()]);
      setRows(products);
      setCategories(cats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Products could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    let list = rows.filter((p) => {
      if (term && !(`${p.title} ${p.category} ${p.slug ?? ''}`.toLowerCase().includes(term))) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (stockFilter !== 'all' && p.stock_status !== stockFilter) return false;
      return true;
    });
    const byDate = (a: ProductRow, b: ProductRow, dir: 'asc' | 'desc') => {
      const diff = +new Date(a.created_at) - +new Date(b.created_at);
      return dir === 'asc' ? diff : -diff;
    };
    list = [...list].sort((a, b) => {
      switch (sort) {
        case 'oldest':
          return byDate(a, b, 'asc');
        case 'name_asc':
          return a.title.localeCompare(b.title);
        case 'name_desc':
          return b.title.localeCompare(a.title);
        case 'price_asc':
          return a.price - b.price;
        case 'price_desc':
          return b.price - a.price;
        case 'updated':
          return +new Date(b.updated_at || b.created_at) - +new Date(a.updated_at || a.created_at);
        default:
          return byDate(a, b, 'desc');
      }
    });
    return list;
  }, [rows, search, categoryFilter, stockFilter, sort]);

  const handleAction = async (action: 'view' | 'edit' | 'duplicate' | 'delete' | 'toggle', product: ProductRow) => {
    switch (action) {
      case 'view':
        navigate(`/products/${product.id}`);
        return;
      case 'edit':
        navigate(`/products/${product.id}/edit`);
        return;
      case 'duplicate':
        setBusyId(product.id);
        try {
          const full = await fetchProduct(product.id);
          if (!full) throw new Error('Product not found.');
          const copy = await duplicateProduct(full);
          toast.success(`“${copy.title}” created as a draft.`);
          await load();
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Could not duplicate the product.');
        } finally {
          setBusyId(null);
        }
        return;
      case 'toggle': {
        const next = product.status === 'published' ? 'draft' : 'published';
        setBusyId(product.id);
        try {
          await setProductStatus(product.id, next);
          setRows((current) => current.map((r) => (r.id === product.id ? { ...r, status: next } : r)));
          await recordSecurityEvent(next === 'published' ? 'product_published' : 'product_unpublished', {
            product: product.title,
          });
          toast.success(
            next === 'published'
              ? `“${product.title}” published successfully.`
              : `“${product.title}” moved to drafts.`,
          );
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Could not update the product.');
        } finally {
          setBusyId(null);
        }
        return;
      }
      case 'delete':
        setConfirm({ open: true, product, busy: false });
        return;
    }
  };

  const confirmDelete = async () => {
    const product = confirm.product;
    if (!product) return;
    setConfirm((c) => ({ ...c, busy: true }));
    try {
      await deleteProduct(product.id);
      await recordSecurityEvent('product_deleted', { product: product.title });
      setRows((current) => current.filter((r) => r.id !== product.id));
      toast.success(`“${product.title}” deleted.`);
      setConfirm({ open: false, product: null, busy: false });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete the product.');
      setConfirm((c) => ({ ...c, busy: false }));
    }
  };

  const hasFilters = search.trim() !== '' || categoryFilter !== 'all' || stockFilter !== 'all';

  if (loading) return <Spinner label="Loading products…" />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;

  return (
    <>
      <PageHeader
        title="Products"
        subtitle={`${rows.length} product${rows.length === 1 ? '' : 's'} in the catalogue · ${filtered.length} shown`}
        actions={
          <Link to="/products/new" className="btn-primary">
            <PackagePlus size={16} />
            Add product
          </Link>
        }
      />

      {/* Toolbar */}
      <div className="card mb-4 p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              className="field-input pl-10!"
              placeholder="Search by name, category or slug…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search products"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:flex lg:shrink-0">
            <label className="relative">
              <span className="sr-only">Filter by category</span>
              <select
                className="field-input appearance-none pr-9!"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="all">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-slate-400" />
            </label>

            <label className="relative">
              <span className="sr-only">Filter by stock status</span>
              <select
                className="field-input appearance-none pr-9!"
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value)}
              >
                <option value="all">All stock</option>
                <option value="in_stock">In Stock</option>
                <option value="out_of_stock">Out of Stock</option>
                <option value="available_on_request">On Request</option>
              </select>
              <ChevronDown size={14} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-slate-400" />
            </label>

            <label className="relative col-span-2 sm:col-span-1">
              <span className="sr-only">Sort products</span>
              <select
                className="field-input appearance-none pr-9!"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-slate-400" />
            </label>
          </div>

          {hasFilters && (
            <button
              type="button"
              className="btn-ghost shrink-0 text-slate-500!"
              onClick={() => {
                setSearch('');
                setCategoryFilter('all');
                setStockFilter('all');
              }}
            >
              <SlidersHorizontal size={14} />
              Clear
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={rows.length === 0 ? 'No products yet' : 'No products match your filters'}
          description={
            rows.length === 0
              ? 'Add your first product — it takes about a minute.'
              : 'Try a different search term or clear the filters.'
          }
          action={
            rows.length === 0 ? (
              <Link to="/products/new" className="btn-primary">
                <PackagePlus size={15} />
                Add product
              </Link>
            ) : (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setSearch('');
                  setCategoryFilter('all');
                  setStockFilter('all');
                }}
              >
                Clear filters
              </button>
            )
          }
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="card hidden overflow-visible xl:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((p) => (
                  <tr key={p.id} className="group transition-colors hover:bg-navy-50/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-navy-50">
                          {p.image_url ? (
                            <img src={p.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
                          ) : (
                            <Package size={16} className="text-navy-300" aria-hidden />
                          )}
                        </span>
                        <div className="min-w-0">
                          <Link
                            to={`/products/${p.id}`}
                            className="block truncate font-medium text-navy-900 hover:text-champagne-600"
                          >
                            {p.title}
                          </Link>
                          {p.slug && <p className="truncate text-xs text-slate-400">/{p.slug}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{p.category}</td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-navy-900">{formatPrice(p.price)}</span>
                      {p.original_price != null && p.original_price > p.price && (
                        <span className="ml-1.5 text-xs text-slate-400 line-through">{formatPrice(p.original_price)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={stockTone(p.stock_status)}>{STOCK_LABELS[p.stock_status]}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={p.status === 'published' ? 'navy' : 'slate'}>
                        {p.status === 'published' ? 'Published' : 'Draft'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatRelative(p.updated_at || p.created_at)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          className="btn-ghost px-2! py-1.5! text-xs"
                          disabled={busyId === p.id}
                          onClick={() => void handleAction('toggle', p)}
                        >
                          {busyId === p.id ? '…' : p.status === 'published' ? 'Unpublish' : 'Publish'}
                        </button>
                        <Link className="btn-ghost px-2! py-1.5! text-xs" to={`/products/${p.id}/edit`}>Edit</Link>
                        <button type="button" className="btn-ghost px-2! py-1.5! text-xs text-red-600!" onClick={() => void handleAction('delete', p)}>Delete</button>
                        <RowMenu product={p} onAction={(a, prod) => void handleAction(a, prod)} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="space-y-3 xl:hidden">
            {filtered.map((p) => (
              <div key={p.id} className="card p-4">
                <div className="flex gap-3.5">
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-navy-50">
                    {p.image_url ? (
                      <img src={p.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <Package size={20} className="text-navy-300" aria-hidden />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <Link to={`/products/${p.id}`} className="font-medium text-navy-900">
                        {p.title}
                      </Link>
                      <RowMenu product={p} onAction={(a, prod) => void handleAction(a, prod)} />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">{p.category}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Badge tone="gold">{formatPrice(p.price)}</Badge>
                      <Badge tone={stockTone(p.stock_status)}>{STOCK_LABELS[p.stock_status]}</Badge>
                      <Badge tone={p.status === 'published' ? 'navy' : 'slate'}>
                        {p.status === 'published' ? 'Published' : 'Draft'}
                      </Badge>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                  <Link className="btn-secondary px-3! py-1.5! text-xs!" to={`/products/${p.id}/edit`}>Edit</Link>
                  <button type="button" className="btn-secondary px-3! py-1.5! text-xs!" disabled={busyId === p.id} onClick={() => void handleAction('toggle', p)}>{p.status === 'published' ? 'Unpublish' : 'Publish'}</button>
                  <button type="button" className="btn-ghost ml-auto text-red-600!" onClick={() => void handleAction('delete', p)}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <ConfirmDialog
        open={confirm.open}
        title="Delete product?"
        destructive
        busy={confirm.busy}
        confirmLabel="Delete permanently"
        message={
          <>
            <strong>“{confirm.product?.title}”</strong> will be permanently removed from the catalogue and the public
            website. Product images in storage are kept so shared photos are not lost. This cannot be undone.
          </>
        }
        onConfirm={() => void confirmDelete()}
        onCancel={() => setConfirm({ open: false, product: null, busy: false })}
      />
    </>
  );
}
