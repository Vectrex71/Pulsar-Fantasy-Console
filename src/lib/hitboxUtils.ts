import type { PixelHitbox, PixelPoint, ProjectAsset } from '../types/craft';
import { TILE_SIZE } from './tilemapCodec';

export function getFullHitbox(w: number, h: number): PixelHitbox {
  return {
    x: 0,
    y: 0,
    w: Math.max(1, Math.round(w)),
    h: Math.max(1, Math.round(h)),
  };
}

export function isFullHitbox(hb: PixelHitbox | undefined, w: number, h: number): boolean {
  if (!hb) return true;
  return hb.x === 0 && hb.y === 0 && hb.w === Math.round(w) && hb.h === Math.round(h);
}

export function sanitizePixelHitbox(
  raw: unknown,
  maxW: number,
  maxH: number
): PixelHitbox | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<PixelHitbox>;
  if (
    typeof obj.x !== 'number' ||
    typeof obj.y !== 'number' ||
    typeof obj.w !== 'number' ||
    typeof obj.h !== 'number' ||
    !Number.isFinite(obj.x) ||
    !Number.isFinite(obj.y) ||
    !Number.isFinite(obj.w) ||
    !Number.isFinite(obj.h)
  ) {
    return undefined;
  }
  const safeMaxW = Math.max(1, Math.round(maxW));
  const safeMaxH = Math.max(1, Math.round(maxH));
  const x = Math.max(0, Math.min(safeMaxW - 1, Math.round(obj.x)));
  const y = Math.max(0, Math.min(safeMaxH - 1, Math.round(obj.y)));
  const w = Math.max(1, Math.min(safeMaxW - x, Math.round(obj.w)));
  const h = Math.max(1, Math.min(safeMaxH - y, Math.round(obj.h)));
  return { x, y, w, h };
}

export function sanitizeTileHitboxes(
  raw: unknown
): Record<number, PixelHitbox> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<number, PixelHitbox> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 256) break;
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0 || idx > 511) continue;
    const clean = sanitizePixelHitbox(v, TILE_SIZE, TILE_SIZE);
    if (clean) {
      out[idx] = clean;
      count += 1;
    }
  }
  return count > 0 ? out : undefined;
}

/**
 * Scans a flat EHB palette-index buffer (-1 = transparent) across one or more
 * frames and computes the tightest bounding box covering all visible pixels.
 */
export function computeAlphaTrimHitbox(
  buffers: readonly ArrayLike<number>[],
  w: number,
  h: number
): PixelHitbox {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (const buf of buffers) {
    for (let y = 0; y < h; y += 1) {
      const rowOffset = y * w;
      for (let x = 0; x < w; x += 1) {
        if ((buf[rowOffset + x] ?? -1) >= 0) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return getFullHitbox(w, h);
  }
  return {
    x: minX,
    y: minY,
    w: Math.max(1, maxX - minX + 1),
    h: Math.max(1, maxY - minY + 1),
  };
}

/**
 * Converts a sprite's top-left pixel Hitbox into Stage actor centered
 * collision extents (hitboxW, hitboxH, hitboxOffX, hitboxOffY).
 */
export function spriteHitboxToActorOffsets(
  hitbox: PixelHitbox,
  assetW: number,
  assetH: number,
  actorSize: number
): { hitboxW: number; hitboxH: number; hitboxOffX: number; hitboxOffY: number } {
  const safeW = Math.max(1, assetW);
  const safeH = Math.max(1, assetH);
  const drawW = Math.max(1, actorSize);
  const drawH = Math.max(1, Math.round(actorSize * (safeH / safeW)));
  const scaleX = drawW / safeW;
  const scaleY = drawH / safeH;

  const hitboxW = Math.max(2, Math.round(hitbox.w * scaleX * 10) / 10);
  const hitboxH = Math.max(2, Math.round(hitbox.h * scaleY * 10) / 10);
  const hbCenterX = (hitbox.x + hitbox.w * 0.5) * scaleX;
  const hbCenterY = (hitbox.y + hitbox.h * 0.5) * scaleY;
  const hitboxOffX = Math.round((hbCenterX - drawW * 0.5) * 10) / 10;
  const hitboxOffY = Math.round((hbCenterY - drawH * 0.5) * 10) / 10;

  return { hitboxW, hitboxH, hitboxOffX, hitboxOffY };
}

/**
 * Resolves a custom 16x16 PixelHitbox for a tilemap palette entry key
 * (either `assetId__tN` for a tile sheet cell or `assetId` for a single tile).
 */
export function resolveTilePaletteHitbox(
  paletteKey: string | undefined,
  assets: readonly ProjectAsset[] | undefined
): PixelHitbox | null {
  if (!paletteKey || !assets || assets.length === 0) return null;
  const sheetMatch = /^(.+)__t(\d+)$/.exec(paletteKey);
  if (sheetMatch) {
    const assetId = sheetMatch[1];
    const tileIdx = Number(sheetMatch[2]);
    const asset = assets.find((a) => a.id === assetId);
    if (!asset || !asset.tileHitboxes) return null;
    const hb = asset.tileHitboxes[tileIdx];
    return hb && !isFullHitbox(hb, TILE_SIZE, TILE_SIZE) ? hb : null;
  }
  const asset = assets.find((a) => a.id === paletteKey);
  if (!asset || !asset.hitbox) return null;
  return !isFullHitbox(asset.hitbox, TILE_SIZE, TILE_SIZE) ? asset.hitbox : null;
}

export function sanitizePixelPoint(
  raw: unknown,
  maxW: number,
  maxH: number
): PixelPoint | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Partial<PixelPoint>;
  if (
    typeof obj.x !== 'number' ||
    typeof obj.y !== 'number' ||
    !Number.isFinite(obj.x) ||
    !Number.isFinite(obj.y)
  ) {
    return undefined;
  }
  const safeMaxW = Math.max(1, Math.round(maxW));
  const safeMaxH = Math.max(1, Math.round(maxH));
  return {
    x: Math.max(0, Math.min(safeMaxW, Math.round(obj.x))),
    y: Math.max(0, Math.min(safeMaxH, Math.round(obj.y))),
  };
}

/**
 * Converts a sprite's top-left pixel anchor (e.g. gun muzzle) into a centered,
 * flip- and scale-aware world offset relative to an actor's (x, y) center.
 */
export function spriteAnchorToWorldOffset(
  anchor: PixelPoint | undefined,
  assetW: number,
  assetH: number,
  actorSize: number,
  flipX = false,
  flipY = false,
  scaleX = 1,
  scaleY = 1
): { dx: number; dy: number } {
  if (!anchor) return { dx: 0, dy: 0 };
  const safeW = Math.max(1, assetW);
  const safeH = Math.max(1, assetH);
  const drawW = Math.max(1, actorSize);
  const drawH = Math.max(1, Math.round(actorSize * (safeH / safeW)));
  const relX = (anchor.x - safeW * 0.5) * (drawW / safeW) * scaleX;
  const relY = (anchor.y - safeH * 0.5) * (drawH / safeH) * scaleY;
  return {
    dx: Math.round((flipX ? -relX : relX) * 10) / 10,
    dy: Math.round((flipY ? -relY : relY) * 10) / 10,
  };
}
