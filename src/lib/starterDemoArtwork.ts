import {
  compositeBackdropToCanvas,
  deserializePaintLayers,
} from './layerCodec';
import { decodeSceneTilemap, TILE_SIZE } from './tilemapCodec';
import {
  blitBufferToImageData,
  compositeLayersToBuffer,
} from '../components/apps/paint/paintEngine';
import type { ProjectAsset, StoreCartridgeSnapshot } from '../types/craft';

export interface StarterDemoArtwork {
  coverDataUrl?: string;
  diskCoverUrl?: string;
}

let cachedArtwork: StarterDemoArtwork | null = null;

function renderAssetToCanvas(
  asset: ProjectAsset | undefined,
  fallbackW = 16,
  fallbackH = 16
): HTMLCanvasElement | null {
  if (!asset || !asset.layers || asset.layers.length === 0 || typeof document === 'undefined') {
    return null;
  }
  const w = Math.max(1, asset.width ?? fallbackW);
  const h = Math.max(1, asset.height ?? fallbackH);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const layers = deserializePaintLayers(asset.layers, w, h);
  const flat = compositeLayersToBuffer(layers, w, h);
  const img = ctx.createImageData(w, h);
  blitBufferToImageData(flat, img);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function buildBannerDataUrl(snap: StoreCartridgeSnapshot): string | undefined {
  const width = 320;
  const height = 180;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  ctx.imageSmoothingEnabled = false;

  // Deep twilight sky base
  ctx.fillStyle = '#090d1a';
  ctx.fillRect(0, 0, width, height);

  // Real Twilight Mountains parallax backdrop
  const backdropCanvas = compositeBackdropToCanvas(snap.backdrop);
  if (backdropCanvas) {
    ctx.drawImage(backdropCanvas, 0, 0, width, height);
  }

  // Real Sector 1 tilemap slice framed to show bunker, plasma water trench, girder & action
  const tileAsset = (snap.assets ?? []).find((a) => a.id === 'ast-demo-tiles');
  const tileSheet = renderAssetToCanvas(tileAsset, 64, 16);
  const rawMap = snap.tilemaps?.scene_1;
  const camX = 32;
  const camY = 12;

  if (tileSheet && rawMap) {
    const map = decodeSceneTilemap(rawMap, width, height);
    const startCol = Math.max(0, Math.floor(camX / TILE_SIZE));
    const endCol = Math.min(map.cols - 1, Math.ceil((camX + width) / TILE_SIZE));
    const startRow = Math.max(0, Math.floor(camY / TILE_SIZE));
    const endRow = Math.min(map.rows - 1, Math.ceil((camY + height) / TILE_SIZE));

    for (let r = startRow; r <= endRow; r += 1) {
      for (let c = startCol; c <= endCol; c += 1) {
        const val = map.tiles[r * map.cols + c];
        if (!val || val <= 0) continue;
        const tileIndex = val - 1;
        const sx = tileIndex * TILE_SIZE;
        const dx = Math.round(c * TILE_SIZE - camX);
        const dy = Math.round(r * TILE_SIZE - camY);
        ctx.drawImage(
          tileSheet,
          sx,
          0,
          TILE_SIZE,
          TILE_SIZE,
          dx,
          dy,
          TILE_SIZE,
          TILE_SIZE
        );
      }
    }
  }

  // Real sprites placed dynamically in an exciting Sector 1 action shot
  const byId = new Map<string, ProjectAsset>();
  for (const asset of snap.assets ?? []) byId.set(asset.id, asset);

  const heroCanvas = renderAssetToCanvas(byId.get('ast-demo-hero'), 16, 16);
  const bulletCanvas = renderAssetToCanvas(byId.get('ast-demo-bullet'), 16, 16);
  const walkerCanvas = renderAssetToCanvas(byId.get('ast-demo-walker'), 16, 16);
  const turretCanvas = renderAssetToCanvas(byId.get('ast-demo-turret'), 16, 16);
  const coinCanvas = renderAssetToCanvas(byId.get('ast-demo-coin'), 16, 16);
  const liftCanvas = renderAssetToCanvas(byId.get('ast-demo-lift'), 32, 16);

  if (coinCanvas) {
    ctx.drawImage(coinCanvas, 108, 106, 16, 16);
    ctx.drawImage(coinCanvas, 198, 76, 16, 16);
    ctx.drawImage(coinCanvas, 224, 76, 16, 16);
  }
  if (liftCanvas) {
    ctx.drawImage(liftCanvas, 182, 114, 32, 16);
  }
  if (heroCanvas) {
    // Draw hero slightly scaled up for punchy readable silhouette
    ctx.drawImage(heroCanvas, 74, 128, 20, 20);
  }
  if (bulletCanvas) {
    ctx.drawImage(bulletCanvas, 102, 131, 18, 16);
    ctx.drawImage(bulletCanvas, 140, 131, 18, 16);
  }
  if (walkerCanvas) {
    ctx.drawImage(walkerCanvas, 246, 130, 18, 18);
  }
  if (turretCanvas) {
    ctx.drawImage(turretCanvas, 276, 86, 18, 18);
  }

  // Subtle top HUD bar mimicking live Pixel Runner gameplay
  ctx.fillStyle = 'rgba(7, 11, 22, 0.72)';
  ctx.fillRect(0, 0, width, 16);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.fillRect(0, 16, width, 1);

  ctx.font = 'bold 8px monospace';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('SCORE 00450', 8, 8.5);
  ctx.fillStyle = '#facc15';
  ctx.fillText('COINS 03', 102, 8.5);

  // Retro HP segments on top right
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('HP', 248, 8.5);
  for (let i = 0; i < 5; i += 1) {
    ctx.fillStyle = i < 4 ? '#38bdf8' : '#1e293b';
    ctx.fillRect(266 + i * 9, 4, 7, 8);
  }

  return canvas.toDataURL('image/png');
}

function buildDiskCoverDataUrl(snap: StoreCartridgeSnapshot): string | undefined {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  ctx.imageSmoothingEnabled = false;

  // Twilight gradient backdrop cropped neatly onto the floppy disk adhesive label
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.55, '#1e293b');
  grad.addColorStop(1, '#312e81');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const backdropCanvas = compositeBackdropToCanvas(snap.backdrop);
  if (backdropCanvas) {
    const srcW = Math.min(backdropCanvas.width, Math.round(backdropCanvas.height));
    ctx.drawImage(
      backdropCanvas,
      Math.round((backdropCanvas.width - srcW) * 0.15),
      0,
      srcW,
      backdropCanvas.height,
      0,
      0,
      size,
      size
    );
  }

  // Subtle horizon ground bar so the hero stands firmly on terrain
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 74, size, 22);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, 74, size, 2);

  const heroAsset = (snap.assets ?? []).find((a) => a.id === 'ast-demo-hero');
  const heroCanvas = renderAssetToCanvas(heroAsset, 16, 16);
  if (heroCanvas) {
    ctx.drawImage(heroCanvas, 16, 12, 64, 64);
  }

  return canvas.toDataURL('image/png');
}

/**
 * Generates crisp pixel-accurate Arcade banner screenshot + 3.5" disk cover sticker
 * directly from the built-in Pixel Runner snapshot (zero external URLs, zero Firestore).
 */
export function getStarterDemoArtwork(snap: StoreCartridgeSnapshot): StarterDemoArtwork {
  if (cachedArtwork) return cachedArtwork;
  if (typeof document === 'undefined') return {};
  try {
    const coverDataUrl = buildBannerDataUrl(snap);
    const diskCoverUrl = buildDiskCoverDataUrl(snap);
    cachedArtwork = { coverDataUrl, diskCoverUrl };
    return cachedArtwork;
  } catch {
    return {};
  }
}

export function isPixelRunnerCatalogItem(item: { id: string; title: string }): boolean {
  return (
    item.id === 'pixel-runner' ||
    item.id === 'builtin-pixel-runner' ||
    item.title.trim().toLowerCase() === 'pixel runner'
  );
}
