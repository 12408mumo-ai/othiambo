import { useCallback, useRef, useState, type DragEvent } from 'react';
import { Camera, CheckCircle2, ImagePlus, Loader2, Star, Trash2, UploadCloud, X } from 'lucide-react';
import { uploadImage, validateImageFile } from '../../lib/upload';
import { useToast } from '../../context/ToastContext';
import CameraCapture from '../CameraCapture';

type Folder = 'products' | 'categories' | 'site';

interface PendingUpload {
  id: string;
  name: string;
  preview: string;
  percent: number;
  error?: string;
}

interface ImageUploaderProps {
  /** Uploaded image URLs. The FIRST URL is the main product image. */
  images: string[];
  onChange: (images: string[]) => void;
  folder?: Folder;
  label?: string;
  hint?: string;
  max?: number;
  onUploadingChange?: (uploading: boolean) => void;
}

/**
 * Drag-and-drop multi-image uploader with previews, per-file progress,
 * main-image selection and removal.
 */
export default function ImageUploader({
  images,
  onChange,
  folder = 'products',
  label = 'Product images',
  hint = 'Drag photos here, or browse. The first image is the main photo. JPG, PNG, WebP, AVIF or GIF · up to 8 MB each.',
  max = 8,
  onUploadingChange,
}: ImageUploaderProps) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const uploadingRef = useRef(false);

  // Track the latest images array so sequential uploads stay in order.
  const imagesRef = useRef(images);
  imagesRef.current = images;

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;
      if (uploadingRef.current) { toast.info('Please wait for the current images to finish uploading.'); return; }

      const room = max - imagesRef.current.length;
      if (room <= 0) {
        toast.error(`You can store up to ${max} images per product.`);
        return;
      }
      const accepted = list.slice(0, room);
      if (accepted.length < list.length) {
        toast.info(`Only ${room} more image${room === 1 ? '' : 's'} can be added — the rest were skipped.`);
      }

      uploadingRef.current = true;
      onUploadingChange?.(true);
      const entries: PendingUpload[] = accepted.map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        name: file.name,
        preview: URL.createObjectURL(file),
        percent: 0,
      }));
      setPending((current) => [...current, ...entries]);

      for (let i = 0; i < accepted.length; i += 1) {
        const file = accepted[i];
        const entry = entries[i];
        const invalid = validateImageFile(file);
        if (invalid) {
          setPending((current) =>
            current.map((p) => (p.id === entry.id ? { ...p, percent: 0, error: invalid } : p)),
          );
          toast.error(invalid);
          continue;
        }
        try {
          const url = await uploadImage(file, folder, (percent) =>
            setPending((current) => current.map((p) => (p.id === entry.id ? { ...p, percent } : p))),
          );
          const next = [...imagesRef.current, url];
          imagesRef.current = next;
          onChange(next);
          setPending((current) => current.filter((p) => p.id !== entry.id));
          URL.revokeObjectURL(entry.preview);
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Upload failed.';
          setPending((current) =>
            current.map((p) => (p.id === entry.id ? { ...p, percent: 0, error: message } : p)),
          );
          toast.error(message);
        }
      }
      uploadingRef.current = false;
      onUploadingChange?.(false);
    },
    // imagesRef keeps the callback fresh without re-creating the loop.
    [folder, max, onChange, onUploadingChange, toast], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) void handleFiles(e.dataTransfer.files);
  };

  const makeMain = (index: number) => {
    if (index === 0) return;
    const next = [...images];
    const [moved] = next.splice(index, 1);
    next.unshift(moved);
    onChange(next);
  };

  const removeAt = (index: number) => {
    onChange(images.filter((_, i) => i !== index));
  };

  return (
    <div>
      <span className="field-label">{label}</span>

      <div
        role="button"
        tabIndex={0}
        aria-label="Upload images"
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
          dragging
            ? 'border-champagne-400 bg-champagne-50'
            : 'border-slate-200 bg-slate-50/70 hover:border-navy-300 hover:bg-navy-50/50'
        }`}
      >
        {dragging ? (
          <UploadCloud size={26} className="text-champagne-600" aria-hidden />
        ) : (
          <ImagePlus size={26} className="text-navy-400" aria-hidden />
        )}
        <p className="text-sm font-medium text-navy-900">
          {dragging ? 'Drop the photos here' : 'Drag & drop photos, or click to browse'}
        </p>
        <p className="max-w-md text-xs text-slate-500">{hint}</p>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn-secondary" onClick={() => inputRef.current?.click()}><ImagePlus size={16} /> Choose images</button>
        <button type="button" className="btn-secondary" onClick={() => setCameraOpen(true)}><Camera size={16} /> Take photo</button>
        {cameraOpen && <CameraCapture onClose={() => setCameraOpen(false)} onCapture={(photo) => { setCameraOpen(false); void handleFiles([photo]); }} />}
      </div>

      {/* Upload progress */}
      {pending.length > 0 && (
        <ul className="mt-3 space-y-2">
          {pending.map((item) => (
            <li key={item.id} className="rounded-lg border border-line bg-white px-3 py-2.5">
              <div className="flex items-center gap-3">
                <img src={item.preview} alt="" className="h-10 w-10 rounded-md object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-navy-900">{item.name}</p>
                  {item.error ? (
                    <p className="text-xs text-red-600">{item.error}</p>
                  ) : (
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-champagne-400 transition-[width] duration-200"
                        style={{ width: `${item.percent}%` }}
                      />
                    </div>
                  )}
                </div>
                <span className="text-xs tabular-nums text-slate-500">
                  {item.error ? 'Failed' : item.percent >= 100 ? 'Done' : `${item.percent}%`}
                </span>
                {!item.error && item.percent < 100 && <Loader2 size={14} className="animate-spin text-navy-500" />}
                {item.error && <button type="button" aria-label={`Dismiss failed upload ${item.name}`} onClick={() => { URL.revokeObjectURL(item.preview); setPending(current => current.filter(p => p.id !== item.id)); }}><X size={16} /></button>}
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Uploaded previews */}
      {images.length > 0 && (
        <ul className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {images.map((url, index) => (
            <li key={url} className="group relative overflow-hidden rounded-lg border border-line bg-white">
              <img src={url} alt={`Product image ${index + 1}`} className="aspect-square w-full object-cover" />
              {index === 0 && (
                <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-navy-900/85 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">
                  <CheckCircle2 size={10} aria-hidden /> Main
                </span>
              )}
              <div className="absolute inset-x-0 bottom-0 flex justify-end gap-1 bg-gradient-to-t from-black/60 to-transparent p-1.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                {index !== 0 && (
                  <button
                    type="button"
                    onClick={() => makeMain(index)}
                    className="rounded-md bg-white/90 p-1.5 text-navy-900 hover:bg-white"
                    aria-label="Set as main image"
                    title="Set as main image"
                  >
                    <Star size={13} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removeAt(index)}
                  className="rounded-md bg-white/90 p-1.5 text-red-600 hover:bg-white"
                  aria-label="Remove image"
                  title="Remove image"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Small standalone uploader for single-image fields (categories, banners). */
export function SingleImageField({
  value,
  onChange,
  folder = 'categories',
  label,
  aspect = 'aspect-video',
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  folder?: Folder;
  label: string;
  aspect?: string;
}) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(0);

  const handleFile = async (file: File) => {
    setBusy(true);
    setPercent(0);
    try {
      const url = await uploadImage(file, folder, setPercent);
      onChange(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
      setPercent(0);
    }
  };

  return (
    <div>
      <span className="field-label">{label}</span>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`relative flex min-h-28 w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-200 bg-slate-50 sm:w-56 ${aspect}`}
        >
          {busy ? (
            <span className="flex flex-col items-center gap-2 text-xs text-navy-600">
              <Loader2 size={18} className="animate-spin" />
              Uploading {percent}%
            </span>
          ) : value ? (
            <img src={value} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="flex flex-col items-center gap-1.5 text-xs text-slate-500">
              <ImagePlus size={20} aria-hidden />
              Click to upload
            </span>
          )}
        </div>
        <div className="flex-1">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
              e.target.value = '';
            }}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => inputRef.current?.click()}><ImagePlus size={15} /> Choose image</button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setCameraOpen(true)}><Camera size={15} /> Take photo</button>
          </div>
          {cameraOpen && <CameraCapture onClose={() => setCameraOpen(false)} onCapture={(photo) => { setCameraOpen(false); void handleFile(photo); }} />}
          <p className="field-hint">JPG, PNG, WebP or GIF · up to 8 MB.</p>
          {value && (
            <button
              type="button"
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:underline"
              onClick={() => onChange(null)}
            >
              <X size={13} /> Remove image
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
