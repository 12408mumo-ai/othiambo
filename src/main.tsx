import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import AdminApp from './AdminApp';
import './index.css';
import './lib/installApp';

// No private data is cached; the worker is network-only.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      console.warn('App installation is unavailable: service worker registration failed.');
    });
  });
}

// The live entry point always requires Supabase authentication.
createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><AdminApp /></BrowserRouter></StrictMode>,
);
