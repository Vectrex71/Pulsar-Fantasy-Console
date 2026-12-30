import { deserializePaintLayers } from './layerCodec';
import { blitBufferToImageData, compositeLayersToBuffer } from '../components/apps/paint/paintEngine';
import type { CraftCartridge, ProjectAsset } from '../types/craft';

const spriteCoverCache = new Map<string, string>();

/**
 * Renders a visual Sprite or Backdrop ProjectAsset onto a crisp pixel-art data URL
 * suitable for displaying directly inside a 3.5" Floppy Disk adhesive cover sticker.
 */
export function renderSpriteAssetCoverUrl(
  asset: ProjectAsset | null | undefined,
  maxDim = 160
): string | undefined {
  if (!asset) return undefined;
  if (
    asset.imageDataUrl &&
    (asset.imageDataUrl.startsWith('data:image/') || asset.imageDataUrl.startsWith('/'))
  ) {
    return asset.imageDataUrl;
  }
  if (
    (asset.kind !== 'sprite' && asset.kind !== 'tile' && asset.kind !== 'backdrop') ||
    !asset.layers ||
    asset.layers.length === 0
  ) {
    return undefined;
  }
  const defaultW = asset.kind === 'backdrop' ? 640 : 16;
  const defaultH = asset.kind === 'backdrop' ? 360 : 16;
  const w = Math.max(4, asset.width ?? defaultW);
  const h = Math.max(4, asset.height ?? defaultH);
  const cacheKey = `${asset.id}:${asset.updatedAtMs}:${w}:${h}:${maxDim}`;
  const cached = spriteCoverCache.get(cacheKey);
  if (cached) return cached;

  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  const layers = deserializePaintLayers(asset.layers, w, h);
  const flat = compositeLayersToBuffer(layers, w, h);
  const img = ctx.createImageData(w, h);
  blitBufferToImageData(flat, img);
  ctx.putImageData(img, 0, 0);

  let outputCanvas = canvas;
  const cap = maxDim > 0 ? maxDim : 0;
  if (cap > 0 && (w > cap || h > cap)) {
    const scale = Math.min(cap / w, cap / h);
    const scaled = document.createElement('canvas');
    scaled.width = Math.max(4, Math.round(w * scale));
    scaled.height = Math.max(4, Math.round(h * scale));
    const sctx = scaled.getContext('2d');
    if (sctx) {
      sctx.imageSmoothingEnabled = false;
      sctx.drawImage(canvas, 0, 0, scaled.width, scaled.height);
      outputCanvas = scaled;
    }
  }

  const dataUrl = outputCanvas.toDataURL('image/png');
  if (spriteCoverCache.size > 64) {
    const firstKey = spriteCoverCache.keys().next().value;
    if (firstKey) spriteCoverCache.delete(firstKey);
  }
  spriteCoverCache.set(cacheKey, dataUrl);
  return dataUrl;
}

/**
 * Resolves a project's custom 3.5" Disk sticker cover URL from either an uploaded
 * cover image (`iconDataUrl`) or its linked painted Sprite/Backdrop asset (`iconSpriteAssetId`).
 */
export function resolveProjectDiskCoverUrl(
  project: CraftCartridge,
  uploadedCoverUrl?: string,
  overrideCoverAssetId?: string
): string | undefined {
  if (uploadedCoverUrl && uploadedCoverUrl.startsWith('data:image/')) {
    return uploadedCoverUrl;
  }
  const savedConfigCover = project.projectConfig?.iconDataUrl;
  if (savedConfigCover && savedConfigCover.startsWith('data:image/')) {
    return savedConfigCover;
  }
  const coverAssetId =
    overrideCoverAssetId !== undefined
      ? overrideCoverAssetId
      : project.projectConfig?.iconSpriteAssetId;
  if (!coverAssetId) return undefined;
  const visualAsset = (project.assets ?? []).find(
    (a) =>
      a.id === coverAssetId &&
      (a.kind === 'sprite' || a.kind === 'tile' || a.kind === 'backdrop')
  );
  return renderSpriteAssetCoverUrl(visualAsset);
}
