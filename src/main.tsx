import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { CraftErrorBoundary } from './components/os/ErrorBoundary.tsx';
import { sendMonitorWakeBeacon } from './lib/monitorBeacon.ts';
import { tryReloadForStaleChunk } from './os/appRegistry.ts';
import './index.css';

window.addEventListener('vite:preloadError', () => {
  // Do not call event.preventDefault(): swallowing the rejection makes Vite's
  // preload helper resolve the dynamic import to `undefined`, triggering a
  // React.lazy error. Letting it reject allows lazyWithRetry to hold the
  // promise pending until the reload completes (or show ModuleErrorBoundary).
  tryReloadForStaleChunk();
});

sendMonitorWakeBeacon();

createRoot(document.getElementById('root')!).render(
  <CraftErrorBoundary>
    <App />
  </CraftErrorBoundary>
);
