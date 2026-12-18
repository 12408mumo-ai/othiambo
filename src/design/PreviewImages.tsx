import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import CameraCapture from '../components/CameraCapture';

export default function PreviewImages() {
  const [images, setImages] = useState<{ id: string; url: string }[]>([]);
  const urls = useRef<string[]>([]);
  const library = useRef<HTMLInputElement>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => { urls.current.forEach(URL.revokeObjectURL); }, []);
  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    addFiles(files);
    event.target.value = '';
  };
  const addFiles = (files: File[]) => {
    const valid = files.filter(file => file.type.startsWith('image/') && file.size <= 8 * 1024 * 1024);
    setError(valid.length === files.length ? '' : 'Choose image files up to 8 MB each.');
    const entries = valid.slice(0, Math.max(0, 8 - images.length)).map(file => ({ id: crypto.randomUUID(), url: URL.createObjectURL(file) }));
    urls.current.push(...entries.map(item => item.url));
    setImages(current => [...current, ...entries]);
  };
  return <div className="mt-4"><div className="rounded-xl border-2 border-dashed border-line p-6 text-center"><ImagePlus className="mx-auto text-navy-500" size={24}/><p className="mt-2 text-sm text-slate-600">Choose photos or use your phone’s camera</p><p className="mt-1 text-xs text-slate-400">Preview only · up to 8 images, 8 MB each</p><div className="mt-4 flex flex-wrap justify-center gap-2"><button type="button" className="btn-secondary" onClick={() => library.current?.click()}><ImagePlus size={16}/> Choose images</button><button type="button" className="btn-secondary" onClick={() => setCameraOpen(true)}><Camera size={16}/> Take photo</button></div><input ref={library} type="file" accept="image/*" multiple className="hidden" onChange={choose} aria-label="Choose product images"/>{cameraOpen && <CameraCapture onClose={() => setCameraOpen(false)} onCapture={photo => { setCameraOpen(false); addFiles([photo]); }}/>}</div>{error && <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>}{images.length > 0 && <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4">{images.map((image, index) => <div key={image.id} className="relative"><img src={image.url} alt={`Product preview ${index+1}`} className="aspect-square w-full rounded-lg object-cover"/><button type="button" aria-label={`Remove photo ${index+1}`} className="absolute right-1 top-1 rounded bg-white p-2 text-red-600" onClick={() => { URL.revokeObjectURL(image.url); urls.current = urls.current.filter(url => url !== image.url); setImages(current => current.filter(item => item.id !== image.id)); }}><Trash2 size={15}/></button></div>)}</div>}</div>;
}
