import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import App from './App';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 } },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
        <Toaster
          position="top-center"
          closeButton
          toastOptions={{
            className: 'font-sans !rounded-[12px] !border-border !bg-card !text-foreground !text-[13px] !shadow-lift',
          }}
        />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);

/** Fade the static splash out as soon as the app has mounted (no artificial delay). */
function hideSplash() {
  const splash = document.getElementById('evcare-splash');
  if (!splash) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.add('splash-hide');
  window.setTimeout(() => splash.remove(), reduce ? 0 : 240);
}
requestAnimationFrame(() => {
  // Wait one paint so the first screen is ready underneath the fading splash.
  window.setTimeout(hideSplash, 30);
});
