import { useEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';

interface Props {
  onCapture: (photo: File) => void;
  onClose: () => void;
}

/** An explicit camera session, separate from the native file/library picker. */
export default function CameraCapture({ onCapture, onClose }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let stream: MediaStream | undefined;
    let cancelled = false;
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Camera access is unavailable. Open this page over HTTPS or localhost in a supported browser, or choose an image instead.');
        return;
      }
      try {
        const active = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        if (cancelled) { active.getTracks().forEach(track => track.stop()); return; }
        stream = active;
        if (video.current) {
          video.current.srcObject = active;
          await video.current.play();
          if (!cancelled) setReady(true);
        }
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof DOMException ? err.name : '';
        setError(name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access in your browser settings, then try again.' : name === 'NotFoundError' ? 'No camera was found. Connect a camera or choose an image instead.' : 'Unable to open the camera. Check that it is available and not in use by another app.');
      }
    }
    void start();
    return () => { cancelled = true; stream?.getTracks().forEach(track => track.stop()); };
  }, []);

  const capture = () => {
    const source = video.current;
    if (!source || !source.videoWidth || !source.videoHeight) { setError('The camera is not ready yet. Please try again.'); return; }
    const canvas = document.createElement('canvas');
    canvas.width = source.videoWidth; canvas.height = source.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) { setError('Unable to capture this photo. Please try again.'); return; }
    context.drawImage(source, 0, 0);
    canvas.toBlob(blob => {
      if (!blob) { setError('Unable to capture this photo. Please try again.'); return; }
      onCapture(new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.9);
  };

  return <div className="fixed inset-0 z-[120] flex items-center justify-center bg-navy-950/75 p-4" role="presentation" onClick={onClose}>
    <section role="dialog" aria-modal="true" aria-labelledby="camera-title" className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-xl" onClick={event => event.stopPropagation()}>
      <div className="flex items-center justify-between gap-4"><h2 id="camera-title" className="font-display text-xl text-navy-900">Take a photo</h2><button type="button" onClick={onClose} aria-label="Close camera" className="rounded p-2 hover:bg-slate-100"><X size={20}/></button></div>
      <p className="mt-1 text-sm text-slate-500">Allow camera access if your browser asks.</p>
      <video ref={video} muted playsInline autoPlay className="mt-4 aspect-video w-full rounded-xl bg-navy-950 object-contain" aria-label="Live camera preview" />
      {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
      {!error && !ready && <p className="mt-3 text-sm text-slate-500">Starting camera…</p>}
      <div className="mt-4 flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><button type="button" className="btn-primary" disabled={!ready} onClick={capture}><Camera size={16}/> Capture photo</button></div>
    </section>
  </div>;
}
