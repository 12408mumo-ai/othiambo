import { useRef, useState, type FormEvent, type ChangeEvent } from 'react';
import { Camera, FolderTree, ImagePlus, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import CameraCapture from '../components/CameraCapture';

type Category = { id: string; name: string; description: string; image: string };
const samples: Category[] = [
  { id:'mattresses', name:'Mattresses', description:'Comfort and support for a better night’s sleep.', image:'/design-images/site-pexels-com-photo-bed-pillows-bedroo-1.jpg' },
  { id:'duvets', name:'Duvets & Bedding', description:'Soft layers for every season.', image:'/design-images/site-pexels-com-photo-bed-pillows-bedroo-2.jpg' },
  { id:'pillows', name:'Pillows & Cushions', description:'The finishing touch for rest and relaxation.', image:'/design-images/folded-blankets-bedding-pillows-neutral--1.jpg' },
  { id:'bedsheets', name:'Bedsheets', description:'Beautiful essentials for everyday comfort.', image:'/design-images/site-pexels-com-photo-bed-pillows-bedroo-3.jpg' },
  { id:'blankets', name:'Blankets', description:'Warm and inviting layers for your home.', image:'/design-images/site-pexels-com-photo-bed-pillows-bedroo-4.jpg' },
  { id:'protectors', name:'Mattress Protectors', description:'Keep your mattress feeling fresh.', image:'/design-images/site-pexels-com-photo-bed-pillows-bedroo-5.jpg' },
  { id:'household', name:'Other Household Products', description:'Thoughtful essentials for your home.', image:'' },
];
const key = 'rafna.design.categories.v1';
export function loadPreviewCategories(): Category[] { try { const data = localStorage.getItem(key); const parsed: unknown = data ? JSON.parse(data) : null; return Array.isArray(parsed) ? parsed.filter((c): c is Category => c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.description === 'string' && typeof c.image === 'string') : samples; } catch { return samples; } }
export default function CategoryPreview() {
  const [categories,setCategories] = useState<Category[]>(loadPreviewCategories);
  const [search,setSearch] = useState('');
  const [open,setOpen] = useState(false);
  const [name,setName] = useState('');
  const [description,setDescription] = useState('');
  const [image,setImage] = useState('');
  const [error,setError] = useState('');
  const library = useRef<HTMLInputElement>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const save = (list: Category[]) => { try { localStorage.setItem(key,JSON.stringify(list)); setCategories(list); return true; } catch { setError('Could not save to this browser. Try a smaller image or free browser storage.'); return false; } };
  const upload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; event.target.value = ''; if (file) processImage(file);
  };
  const processImage = (file: File) => {
    if (!file.type.startsWith('image/') || file.size > 8 * 1024 * 1024) { setError('Choose an image smaller than 8 MB.'); return; }
    setError('');
    const url = URL.createObjectURL(file); const photo = new Image();
    photo.onload = () => {
      try {
        const scale = Math.min(1, 1200 / Math.max(photo.width, photo.height));
        const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(photo.width * scale)); canvas.height = Math.max(1, Math.round(photo.height * scale));
        const context = canvas.getContext('2d'); if (!context) throw new Error('Image unavailable');
        context.drawImage(photo, 0, 0, canvas.width, canvas.height); setImage(canvas.toDataURL('image/jpeg', 0.75));
      } catch { setError('Could not process this image. Try a different photo.'); }
      finally { URL.revokeObjectURL(url); }
    };
    photo.onerror = () => { URL.revokeObjectURL(url); setError('Could not read this image. Try a different photo.'); };
    photo.src = url;
  };
  const add = (event: FormEvent) => { event.preventDefault(); const clean=name.trim(); if (!clean) {setError('Please enter a category name.'); return;} if (categories.some(c=>c.name.toLowerCase()===clean.toLowerCase())) {setError('A category with this name already exists.'); return;} if (save([...categories,{id:crypto.randomUUID(),name:clean,description:description.trim(),image}])) {setOpen(false); setName('');setDescription('');setImage('');setError('');} };
  return <><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-champagne-600">Your collection</p><h1 className="mt-2 font-display text-3xl text-navy-900">Categories</h1><p className="mt-2 text-sm text-slate-500">Organise your products into collections. These are sample categories.</p></div><button className="btn-primary" onClick={()=>{setError('');setOpen(true);}}><Plus size={16}/> Add category</button></div>
    <div className="relative mt-7 max-w-sm"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><input className="field-input pl-10!" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search categories" aria-label="Search categories"/></div>
    <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{categories.filter(c=>c.name.toLowerCase().includes(search.toLowerCase().trim())).map(c=><article className="card overflow-hidden" key={c.id}><div className="h-44 bg-navy-50">{c.image ? <img className="h-full w-full object-cover" src={c.image} alt=""/> : <div className="flex h-full items-center justify-center text-navy-500"><FolderTree size={30}/></div>}</div><div className="p-5"><div className="flex items-start justify-between gap-3"><h2 className="font-display text-xl text-navy-900">{c.name}</h2><div className="flex gap-2"><button className="rounded p-1 text-slate-400 hover:text-navy-800" aria-label={`Rename ${c.name}`} onClick={()=>{const value=window.prompt('New category name',c.name); if(value === null) return; const name=value.trim(); if(!name){setError('Please enter a category name.');return;} if(categories.some(item=>item.id!==c.id && item.name.toLowerCase()===name.toLowerCase())){setError('A category with this name already exists.');return;} if(save(categories.map(item=>item.id===c.id ? {...item,name} : item)))setError('');}}><Pencil size={16}/></button><button className="rounded p-1 text-slate-400 hover:text-red-600" aria-label={`Delete ${c.name}`} onClick={()=>{if(window.confirm(`Remove “${c.name}” from this preview?`)) save(categories.filter(item=>item.id!==c.id));}}><Trash2 size={16}/></button></div></div><p className="mt-2 min-h-10 text-sm text-slate-500">{c.description || 'No description added.'}</p><p className="mt-4 border-t border-line pt-3 text-xs text-slate-400">Sample preview · no product data</p></div></article>)}</div>
    {error && !open && <p className="mt-4 text-sm text-red-600" role="alert">{error}</p>}
    {open && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-950/50 p-4" onClick={()=>setOpen(false)}><div role="dialog" aria-modal="true" aria-labelledby="new-category-heading" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl" onClick={e=>e.stopPropagation()}><div className="flex items-start justify-between"><div><h2 id="new-category-heading" className="font-display text-2xl text-navy-900">Add category</h2><p className="mt-1 text-sm text-slate-500">Saved only in this browser for the design preview.</p></div><button onClick={()=>setOpen(false)} aria-label="Close"><X size={20}/></button></div><form onSubmit={add} className="mt-6 space-y-4"><label className="block"><span className="field-label">Category name</span><input className="field-input" autoFocus value={name} onChange={e=>setName(e.target.value)} maxLength={80} placeholder="e.g. Throws" required/></label><label className="block"><span className="field-label">Description (optional)</span><textarea className="field-input" rows={3} value={description} onChange={e=>setDescription(e.target.value)} maxLength={200} placeholder="A short description"/></label><div><span className="field-label">Category image (optional, up to 8 MB)</span><div className="flex flex-wrap gap-2"><button type="button" className="btn-secondary" onClick={()=>library.current?.click()}><ImagePlus size={16}/> Choose image</button><button type="button" className="btn-secondary" onClick={()=>setCameraOpen(true)}><Camera size={16}/> Take photo</button></div><input ref={library} type="file" accept="image/*" className="hidden" onChange={upload} aria-label="Choose category image"/>{cameraOpen && <CameraCapture onClose={()=>setCameraOpen(false)} onCapture={photo=>{setCameraOpen(false);processImage(photo);}}/>}</div>{image && <img src={image} alt="Selected category preview" className="h-28 w-full rounded-lg object-cover"/>}{error && <p role="alert" className="text-sm text-red-600">{error}</p>}<div className="flex justify-end gap-2 pt-2"><button type="button" className="btn-secondary" onClick={()=>setOpen(false)}>Cancel</button><button className="btn-primary" type="submit">Add category</button></div></form></div></div>}
  </>;
}
