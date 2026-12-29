import { useEffect, useState } from 'react';

export const MIN_WALLPAPER_PIXEL_WIDTH = 160;
export const DEFAULT_WALLPAPER_PIXEL_WIDTH = 480;
export const MAX_WALLPAPER_PIXEL_WIDTH = 960;

const pixelatedCache = new Map<string, string>();
const MAX_CACHE_ENTRIES = 24;

function clampTargetWidth(raw?: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return DEFAULT_WALLPAPER_PIXEL_WIDTH;
  return Math.max(MIN_WALLPAPER_PIXEL_WIDTH, Math.min(MAX_WALLPAPER_PIXEL_WIDTH, Math.round(raw)));
}

function cacheKeyFor(src: string, targetWidth: number): string {
  return `${targetWidth}:${src.length}:${src.slice(0, 64)}:${src.slice(-48)}`;
}

/**
 * Returns a real downsampled data URL at `targetWidth` (default 480px, PULSAR Hi-Res 16:9)
 * when `enabled` is true and the source image is wider than `targetWidth`, so CSS
 * `image-rendering: pixelated` produces a genuine, tunable pixel-art wallpaper instead of
 * being a no-op on 2K/4K images.
 * Native low-res pixel-art backdrops (<= targetWidth) are returned unchanged.
 */
export function usePixelatedWallpaperUrl(
  src: string | undefined | null,
  enabled: boolean,
  targetWidth?: number
): string | undefined {
  const width = clampTargetWidth(targetWidth);
  const [resolved, setResolved] = useState<string | undefined>(() => {
    if (!src) return undefined;
    if (!enabled) return src;
    return pixelatedCache.get(cacheKeyFor(src, width)) ?? src;
  });

  useEffect(() => {
    if (!src) {
      setResolved(undefined);
      return;
    }
    if (!enabled) {
      setResolved(src);
      return;
    }

    const key = cacheKeyFor(src, width);
    const cached = pixelatedCache.get(key);
    if (cached) {
      setResolved(cached);
      return;
    }

    let active = true;
    const img = new Image();
    img.onload = () => {
      if (!active) return;
      const nw = img.naturalWidth;
      const nh = img.naturalHeight;
      if (nw <= 0 || nh <= 0 || nw <= width) {
        // Already native pixel-art resolution — CSS nearest-neighbor handles it sharply.
        setResolved(src);
        return;
      }
      try {
        const outW = width;
        const outH = Math.max(1, Math.round((nh / nw) * outW));
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setResolved(src);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(img, 0, 0, outW, outH);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
        if (pixelatedCache.size >= MAX_CACHE_ENTRIES) {
          const firstKey = pixelatedCache.keys().next().value;
          if (firstKey) pixelatedCache.delete(firstKey);
        }
        pixelatedCache.set(key, dataUrl);
        setResolved(dataUrl);
      } catch {
        setResolved(src);
      }
    };
    img.onerror = () => {
      if (active) setResolved(src);
    };
    img.src = src;

    return () => {
      active = false;
    };
  }, [src, enabled, width]);

  return resolved;
}
