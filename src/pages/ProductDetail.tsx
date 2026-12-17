import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Copy, ExternalLink, Package, Pencil, Trash2 } from 'lucide-react';
import { Badge, ErrorState, PageHeader, Spinner } from '../components/ui/primitives';
import { ConfirmDialog } from '../components/ui/Modal';
import { deleteProduct, duplicateProduct, fetchProduct, setProductStatus } from '../lib/products';
import { formatDate, formatPrice, formatRelative } from '../lib/format';
import { STOCK_LABELS, type Product } from '../lib/types';
import { useToast } from '../context/ToastContext';
import { PUBLIC_SITE_URL } from '../lib/supabase';
import { recordSecurityEvent } from '../lib/security';

/** Read-only product view at /products/:id. */
export default function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const p = await fetchProduct(id);
      if (!p) setError('That product could not be found. It may have been deleted.');
      setProduct(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The product could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleStatus = async () => {
    if (!product) return;
    setBusy(true);
    try {
      const next = product.status === 'published' ? 'draft' : 'published';
      await setProductStatus(product.id, next);
      await recordSecurityEvent(next === 'published' ? 'product_published' : 'product_unpublished', {
        product: product.title,
      });
      setProduct({ ...product, status: next });
      toast.success(next === 'published' ? 'Product is now live.' : 'Product unpublished.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update the product.');
    } finally {
      setBusy(false);
    }
  };

  const duplicate = async () => {
    if (!product) return;
    setBusy(true);
    try {
      const copy = await duplicateProduct(product);
      toast.success(`“${copy.title}” created as a draft.`);
      navigate(`/products/${copy.id}/edit`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not duplicate the product.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!product) return;
    setBusy(true);
    try {
      await deleteProduct(product.id);
      await recordSecurityEvent('product_deleted', { product: product.title });
      toast.success(`“${product.title}” deleted.`);
      navigate('/products');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete the product.');
      setBusy(false);
      setConfirmDelete(false);
    }
  };

  if (loading) return <Spinner label="Loading product…" />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!product) return null;

  const gallery = product.images?.length ? product.images : product.image_url ? [product.image_url] : [];

  return (
    <>
      <PageHeader
        title={product.title}
        subtitle={`Added ${formatDate(product.created_at)} · updated ${formatRelative(product.updated_at || product.created_at)}`}
        actions={
          <>
            <Link to="/products" className="btn-secondary">
              <ArrowLeft size={15} />
              All products
            </Link>
            <Link to={`/products/${product.id}/edit`} className="btn-primary">
              <Pencil size={15} />
              Edit
            </Link>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Gallery */}
        <div className="space-y-3 lg:col-span-2">
          {gallery.length > 0 ? (
            <>
              <div className="card overflow-hidden">
                <img
                  src={gallery[0]}
                  alt={product.title}
                  className="max-h-[460px] w-full object-cover"
                />
              </div>
              {gallery.length > 1 && (
                <ul className="grid grid-cols-4 gap-3 sm:grid-cols-6">
                  {gallery.slice(1).map((url, i) => (
                    <li key={url} className="overflow-hidden rounded-lg border border-line bg-white">
                      <img src={url} alt={`${product.title} ${i + 2}`} className="aspect-square w-full object-cover" />
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <div className="card flex aspect-video items-center justify-center">
              <div className="text-center text-slate-400">
                <Package size={40} className="mx-auto" aria-hidden />
                <p className="mt-2 text-sm">No image uploaded yet</p>
                <Link to={`/products/${product.id}/edit`} className="mt-1 inline-block text-sm font-medium text-navy-600 underline">
                  Add images
                </Link>
              </div>
            </div>
          )}

          <section className="card p-5 sm:p-6">
            <h2 className="section-title">Description</h2>
            {product.short_description && (
              <p className="mt-2 text-sm font-medium text-navy-700">{product.short_description}</p>
            )}
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-600">
              {product.description || 'No description yet.'}
            </p>
          </section>

          {product.variants?.length > 0 && (
            <section className="card p-5 sm:p-6">
              <h2 className="section-title">Variants</h2>
              <div className="mt-3 space-y-3">
                {product.variants.map((v) => (
                  <div key={v.name}>
                    <p className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">{v.name}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {v.options.map((opt) => (
                        <Badge key={opt} tone="gold">
                          {opt}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Facts + actions */}
        <div className="space-y-5">
          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone={product.status === 'published' ? 'green' : 'slate'}>
                {product.status === 'published' ? 'Published' : 'Draft'}
              </Badge>
              <Badge
                tone={
                  product.stock_status === 'in_stock'
                    ? 'green'
                    : product.stock_status === 'out_of_stock'
                      ? 'red'
                      : 'amber'
                }
              >
                {STOCK_LABELS[product.stock_status]}
              </Badge>
              <Badge tone="navy">{product.category}</Badge>
            </div>

            <p className="mt-4 font-display text-3xl font-semibold text-navy-900">{formatPrice(product.price)}</p>
            {product.original_price != null && product.original_price > product.price && (
              <p className="mt-0.5 text-sm text-slate-400 line-through">{formatPrice(product.original_price)}</p>
            )}

            <dl className="mt-4 space-y-2.5 border-t border-line pt-4 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Slug</dt>
                <dd className="truncate font-mono text-[13px] text-navy-800">/{product.slug || '—'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Created</dt>
                <dd className="text-navy-800">{formatDate(product.created_at)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Last updated</dt>
                <dd className="text-navy-800">{formatDate(product.updated_at)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Images</dt>
                <dd className="text-navy-800">{gallery.length}</dd>
              </div>
            </dl>

            <div className="mt-5 space-y-2.5">
              <button type="button" className="btn-primary w-full" onClick={() => void toggleStatus()} disabled={busy}>
                {product.status === 'published' ? 'Unpublish' : 'Publish now'}
              </button>
              <a
                href={PUBLIC_SITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary w-full"
              >
                <ExternalLink size={15} />
                View live website
              </a>
              <button type="button" className="btn-secondary w-full" onClick={() => void duplicate()} disabled={busy}>
                <Copy size={15} />
                Duplicate as draft
              </button>
              <button
                type="button"
                className="btn-ghost w-full text-red-600! hover:bg-red-50!"
                onClick={() => setConfirmDelete(true)}
                disabled={busy}
              >
                <Trash2 size={15} />
                Delete product
              </button>
            </div>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete product?"
        destructive
        busy={busy}
        confirmLabel="Delete permanently"
        message={
          <>
            <strong>“{product.title}”</strong> will be permanently removed from the catalogue and the public website.
            This cannot be undone.
          </>
        }
        onConfirm={() => void remove()}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
