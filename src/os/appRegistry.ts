import { lazy, type ComponentType } from 'react';

const CHUNK_RELOAD_KEY = 'pulsar_chunk_reload_at';
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

let reloadInFlight = false;

export function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('Unable to preload CSS') ||
    msg.includes('ChunkLoadError')
  );
}

/**
 * Clears stale service worker registrations and Cache Storage entries before
 * reloading so a replaced Vite build never serves outdated hashed chunk URLs.
 */
export function forceReloadFreshApp(): void {
  if (typeof window === 'undefined') return;
  const doReload = () => window.location.reload();
  const tasks: Promise<unknown>[] = [];
  try {
    if ('serviceWorker' in navigator && typeof navigator.serviceWorker.getRegistrations === 'function') {
      tasks.push(
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => undefined)
      );
    }
    if ('caches' in window && typeof window.caches?.keys === 'function') {
      tasks.push(
        window.caches
          .keys()
          .then((keys) => Promise.all(keys.map((k) => window.caches.delete(k))))
          .catch(() => undefined)
      );
    }
  } catch {
    doReload();
    return;
  }
  if (tasks.length === 0) {
    doReload();
    return;
  }
  void Promise.race([
    Promise.allSettled(tasks),
    new Promise((resolve) => window.setTimeout(resolve, 1200)),
  ]).finally(doReload);
}

/**
 * Triggers a single safe page reload when a stale open tab tries to load a
 * replaced Vite chunk hash after a rebuild or deploy.
 */
export function tryReloadForStaleChunk(): boolean {
  if (typeof window === 'undefined') return false;
  if (reloadInFlight) return true;
  try {
    const now = Date.now();
    const last = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
    if (now - last < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
  } catch {
    // Proceed without loop guard only if storage throws; bail to avoid reload loops.
    return false;
  }
  reloadInFlight = true;
  forceReloadFreshApp();
  return true;
}

export function lazyWithRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>
) {
  return lazy(() =>
    loader()
      .then((mod) => {
        if (!mod || typeof mod !== 'object' || !mod.default) {
          if (reloadInFlight || tryReloadForStaleChunk()) {
            return new Promise<{ default: T }>(() => {});
          }
          throw new Error('ChunkLoadError: Dynamic module resolved without a default export.');
        }
        return mod;
      })
      .catch((err) => {
        if (isChunkLoadError(err) && (reloadInFlight || tryReloadForStaleChunk())) {
          // Keep promise pending while browser reloads the updated app shell.
          return new Promise<{ default: T }>(() => {});
        }
        throw err;
      })
  );
}

// On-demand lazy module registry:
// Each PULSAR app and Store tool is code-split into its own Vite chunk
// and loaded into memory ONLY when the user opens its window.

export const LazyCraftSystemApp = lazyWithRetry(() =>
  import('../components/apps/CraftSystemApp').then((m) => ({ default: m.CraftSystemApp }))
);

export const LazyLocalDriveApp = lazyWithRetry(() =>
  import('../components/apps/LocalDriveApp').then((m) => ({ default: m.LocalDriveApp }))
);

export const LazyCraftProjectPropsApp = lazyWithRetry(() =>
  import('../components/apps/CraftProjectPropsApp').then((m) => ({
    default: m.CraftProjectPropsApp,
  }))
);

export const LazyCraftStageApp = lazyWithRetry(() =>
  import('../components/apps/CraftStageApp').then((m) => ({ default: m.CraftStageApp }))
);

export const LazyCraftMapApp = lazyWithRetry(() =>
  import('../components/apps/CraftMapApp').then((m) => ({ default: m.CraftMapApp }))
);

export const LazyCraftPaintApp = lazyWithRetry(() =>
  import('../components/apps/CraftPaintApp').then((m) => ({ default: m.CraftPaintApp }))
);

export const LazyCraftAssetsApp = lazyWithRetry(() =>
  import('../components/apps/CraftAssetsApp').then((m) => ({ default: m.CraftAssetsApp }))
);

export const LazyCraftStoreApp = lazyWithRetry(() =>
  import('../components/apps/CraftStoreApp').then((m) => ({ default: m.CraftStoreApp }))
);

export const LazyCraftPublishApp = lazyWithRetry(() =>
  import('../components/apps/CraftPublishApp').then((m) => ({ default: m.CraftPublishApp }))
);

export const LazyCraftBbsApp = lazyWithRetry(() =>
  import('../components/apps/CraftBbsApp').then((m) => ({ default: m.CraftBbsApp }))
);

export const LazyDesktopPrefsApp = lazyWithRetry(() =>
  import('../components/apps/DesktopPrefsApp').then((m) => ({ default: m.DesktopPrefsApp }))
);

export const LazyCraftBlocksApp = lazyWithRetry(() =>
  import('../components/apps/CraftBlocksApp').then((m) => ({ default: m.CraftBlocksApp }))
);

export const LazyCraftSoundApp = lazyWithRetry(() =>
  import('../components/apps/CraftSoundApp').then((m) => ({ default: m.CraftSoundApp }))
);

export const LazyCraftSfxApp = lazyWithRetry(() =>
  import('../components/apps/CraftSfxApp').then((m) => ({ default: m.CraftSfxApp }))
);

export const LazyCraftWaveApp = lazyWithRetry(() =>
  import('../components/apps/CraftWaveApp').then((m) => ({ default: m.CraftWaveApp }))
);

export const LazyCraftHitboxApp = lazyWithRetry(() =>
  import('../components/apps/CraftHitboxApp').then((m) => ({ default: m.CraftHitboxApp }))
);

export const LazyCraftMonitorApp = lazyWithRetry(() =>
  import('../components/apps/CraftMonitorApp').then((m) => ({ default: m.CraftMonitorApp }))
);

export const LazyCraftTextApp = lazyWithRetry(() =>
  import('../components/apps/CraftTextApp').then((m) => ({ default: m.CraftTextApp }))
);

export const LazyCraftTrashApp = lazyWithRetry(() =>
  import('../components/apps/CraftTrashApp').then((m) => ({ default: m.CraftTrashApp }))
);

export const LazyCraftHelpApp = lazyWithRetry(() =>
  import('../components/apps/CraftHelpApp').then((m) => ({ default: m.CraftHelpApp }))
);

// Individual lazy Store Tool plugins
export const LazyPaletteMixerTool = lazyWithRetry(() => import('../modules/tools/PaletteMixerTool'));
export const LazyFontForgeTool = lazyWithRetry(() => import('../modules/tools/FontForgeTool'));
export const LazyCopperLabTool = lazyWithRetry(() => import('../modules/tools/CopperLabTool'));
export const LazyCartridgeLauncherTool = lazyWithRetry(
  () => import('../modules/tools/CartridgeLauncherTool')
);
