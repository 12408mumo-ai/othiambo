import { lazy, Suspense, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import DesignPreview from './design/DesignPreview';
import './index.css';

// The real application and its Supabase client are loaded only when explicitly enabled.
const AdminApp = lazy(() => import('./AdminApp'));

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter>
    {import.meta.env.VITE_ENABLE_ADMIN === 'true'
      ? <Suspense fallback={<div className="p-8">Loading…</div>}><AdminApp /></Suspense>
      : <DesignPreview />}
  </BrowserRouter></StrictMode>,
);
