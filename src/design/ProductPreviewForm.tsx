import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Tag } from 'lucide-react';
import { loadPreviewCategories } from './CategoryPreview';
import PreviewImages from './PreviewImages';

/** Design only: categories come from this browser; product details are not saved. */
export default function ProductPreviewForm({ onCategories }: { onCategories: () => void }) {
  const [categories, setCategories] = useState(loadPreviewCategories);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [price, setPrice] = useState('');
  const [availability, setAvailability] = useState('in_stock');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const refresh = () => setCategories(loadPreviewCategories());
    window.addEventListener('storage', refresh);
    window.addEventListener('focus', refresh);
    return () => { window.removeEventListener('storage', refresh); window.removeEventListener('focus', refresh); };
  }, []);

  const preview = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice('This is a design preview. The product has not been saved or published.');
  };

  return <div className="mx-auto max-w-3xl">
    <p className="text-xs font-semibold uppercase tracking-[.18em] text-champagne-600">Your catalogue</p>
    <h1 className="mt-2 font-display text-3xl text-navy-900 sm:text-4xl">Add a product</h1>
    <p className="mt-2 text-sm text-slate-500">Just the essentials to get your product ready.</p>
    <form onSubmit={preview} className="mt-7 space-y-5">
      <section className="card space-y-5 p-5 sm:p-7">
        <div className="flex items-center gap-2"><Tag size={17} className="text-champagne-600"/><h2 className="section-title">Product details</h2></div>
        <label className="block"><span className="field-label">Product name</span><input className="field-input" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Premium mattress" maxLength={150} required /></label>
        <div><label htmlFor="preview-category" className="field-label">Category</label><select id="preview-category" className="field-input" value={category} onChange={e => setCategory(e.target.value)} required><option value="">Choose a category</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select><p className="mt-2 text-xs text-slate-500">Categories come from your Categories page. <button type="button" onClick={onCategories} className="font-medium text-navy-700 underline">Manage categories</button></p></div>
        <label className="block"><span className="field-label">Price (KSh)</span><input className="field-input" type="number" inputMode="decimal" min="0.01" step="0.01" value={price} onChange={e => setPrice(e.target.value)} placeholder="0.00" required /></label>
      </section>
      <section className="card p-5 sm:p-7"><h2 className="section-title">Product images</h2><p className="mt-1 text-sm text-slate-500">Add photos from your device or take a new one.</p><PreviewImages /></section>
      <fieldset className="card p-5 sm:p-7"><legend className="sr-only">Availability</legend><h2 className="section-title">Availability</h2><p className="mt-1 text-sm text-slate-500">Let customers know if this product is available.</p><div className="mt-4 grid gap-2 sm:grid-cols-3">{[{value:'in_stock',label:'In Stock'},{value:'out_of_stock',label:'Out of Stock'},{value:'available_on_request',label:'Available on Request'}].map(option => <label key={option.value} className={`flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm ${availability === option.value ? 'border-navy-600 bg-navy-50 text-navy-900' : 'border-line text-slate-600'}`}><input type="radio" name="availability" value={option.value} checked={availability === option.value} onChange={e => setAvailability(e.target.value)} className="accent-navy-900"/>{option.label}</label>)}</div></fieldset>
      {notice && <p role="status" className="rounded-lg bg-champagne-50 p-4 text-sm text-champagne-700">{notice}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-500">Preview only — products are not saved.</p><button type="submit" className="btn-primary">Preview product <ArrowRight size={16}/></button></div>
    </form>
  </div>;
}
