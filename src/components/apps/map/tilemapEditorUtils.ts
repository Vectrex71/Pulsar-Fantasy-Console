import {
  TILE_SIZE,
  type TileZoneKind,
} from '../../../lib/tilemapCodec';
import type { ProjectAsset, SceneObjectPlacement } from '../../../types/craft';
import { renderLayersToCanvas, toActorSlug } from '../stage/stageRuntimeUtils';

export interface TileBrushEntry {
  key: string;
  asset: ProjectAsset;
  tileIndex: number | null;
  label: string;
}

export type MapEditorTool =
  | 'brush'
  | 'rect'
  | 'fill'
  | 'zone'
  | 'object'
  | 'trigger'
  | 'stamp'
  | 'eraser';

export function parseTilePaletteKey(key: string): {
  assetId: string;
  tileIndex: number | null;
} {
  const m = /^(.+)__t(\d+)$/.exec(key);
  if (m) {
    return { assetId: m[1], tileIndex: Number(m[2]) };
  }
  return { assetId: key, tileIndex: null };
}

export function extractTileBrushEntries(tileAssets: ProjectAsset[]): TileBrushEntry[] {
  const entries: TileBrushEntry[] = [];
  for (const asset of tileAssets) {
    const w = asset.width ?? TILE_SIZE;
    const h = asset.height ?? TILE_SIZE;
    if (w <= TILE_SIZE && h <= TILE_SIZE) {
      entries.push({ key: asset.id, asset, tileIndex: null, label: asset.name });
      continue;
    }
    const cols = Math.max(1, Math.floor(w / TILE_SIZE));
    const rows = Math.max(1, Math.floor(h / TILE_SIZE));
    const sheetCanvas = renderLayersToCanvas(asset.frames?.[0] ?? asset.layers, w, h);
    const sctx = sheetCanvas.getContext('2d');
    let addedForSheet = 0;
    if (sctx) {
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const img = sctx.getImageData(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE).data;
          let hasPixel = false;
          for (let p = 3; p < img.length; p += 4) {
            if (img[p] > 0) {
              hasPixel = true;
              break;
            }
          }
          if (hasPixel) {
            const idx = r * cols + c;
            entries.push({
              key: `${asset.id}__t${idx}`,
              asset,
              tileIndex: idx,
              label: `${asset.name} #${idx + 1}`,
            });
            addedForSheet += 1;
          }
        }
      }
    }
    if (addedForSheet === 0) {
      entries.push({
        key: `${asset.id}__t0`,
        asset,
        tileIndex: 0,
        label: `${asset.name} #1`,
      });
    }
  }
  return entries;
}

export function defaultTagForSpriteName(name: string): string {
  const slug = toActorSlug(name);
  if (!slug) return '';
  if (
    slug.includes('coin') ||
    slug.includes('gem') ||
    slug.includes('ring') ||
    slug.includes('star')
  ) {
    return 'coin';
  }
  if (slug.includes('hero') || slug.includes('player')) return 'player';
  if (
    slug.includes('goal') ||
    slug.includes('trophy') ||
    slug.includes('flag') ||
    slug.includes('door')
  ) {
    return 'goal';
  }
  if (
    slug.includes('enemy') ||
    slug.includes('slime') ||
    slug.includes('mob') ||
    slug.includes('spike')
  ) {
    return 'enemy';
  }
  return slug;
}

export function buildUniqueObjectName(
  baseName: string,
  existing: SceneObjectPlacement[]
): string {
  const baseSlug = toActorSlug(baseName) || 'actor';
  const used = new Set(existing.map((o) => o.name.toLowerCase()));
  if (!used.has(baseSlug)) return baseSlug;
  for (let i = 2; i <= 256; i += 1) {
    const cand = `${baseSlug}${i}`;
    if (!used.has(cand)) return cand;
  }
  return `${baseSlug}_${existing.length + 1}`;
}

export function snapObjectPosition(
  rawX: number,
  rawY: number,
  size: number,
  snap: boolean,
  worldW: number,
  worldH: number
): { x: number; y: number } {
  const half = Math.round(size / 2);
  let nx = snap ? Math.round((rawX - half) / TILE_SIZE) * TILE_SIZE + half : Math.round(rawX);
  let ny = snap ? Math.round((rawY - half) / TILE_SIZE) * TILE_SIZE + half : Math.round(rawY);
  nx = Math.max(half, Math.min(Math.max(half, worldW - half), nx));
  ny = Math.max(half, Math.min(Math.max(half, worldH - half), ny));
  return { x: nx, y: ny };
}

export function renderZoneOverlay(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  zoneVal: number,
  hasTileArt: boolean
): void {
  if (zoneVal === 1) {
    ctx.fillStyle = hasTileArt ? 'rgba(239, 68, 68, 0.16)' : 'rgba(239, 68, 68, 0.30)';
    ctx.fillRect(tx, ty, TILE_SIZE, TILE_SIZE);
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.95)';
    ctx.lineWidth = 1;
    ctx.strokeRect(tx + 0.5, ty + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
  } else if (zoneVal === 2) {
    ctx.fillStyle = hasTileArt ? 'rgba(14, 165, 233, 0.20)' : 'rgba(14, 165, 233, 0.30)';
    ctx.fillRect(tx, ty, TILE_SIZE, TILE_SIZE);
    ctx.fillStyle = 'rgba(125, 211, 252, 0.9)';
    ctx.fillRect(tx + 2, ty + 5, 12, 1);
    ctx.fillRect(tx + 3, ty + 10, 10, 1);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.95)';
    ctx.lineWidth = 1;
    ctx.strokeRect(tx + 0.5, ty + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
  } else if (zoneVal === 3) {
    ctx.fillStyle = hasTileArt ? 'rgba(245, 158, 11, 0.20)' : 'rgba(245, 158, 11, 0.30)';
    ctx.fillRect(tx, ty, TILE_SIZE, TILE_SIZE);
    ctx.fillStyle = 'rgba(253, 224, 71, 0.95)';
    ctx.fillRect(tx + 7, ty + 3, 2, 6);
    ctx.fillRect(tx + 7, ty + 11, 2, 2);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.95)';
    ctx.lineWidth = 1;
    ctx.strokeRect(tx + 0.5, ty + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
  } else if (zoneVal === 4) {
    ctx.fillStyle = hasTileArt ? 'rgba(16, 185, 129, 0.12)' : 'rgba(16, 185, 129, 0.22)';
    ctx.fillRect(tx, ty, TILE_SIZE, TILE_SIZE);
    ctx.fillStyle = 'rgba(52, 211, 153, 0.95)';
    ctx.fillRect(tx, ty, TILE_SIZE, 3);
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
    ctx.lineWidth = 1;
    ctx.strokeRect(tx + 0.5, ty + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
  } else if (zoneVal === 5) {
    // Slope Up-Right (/): solid triangle from bottom-left to top-right
    ctx.beginPath();
    ctx.moveTo(tx, ty + TILE_SIZE);
    ctx.lineTo(tx + TILE_SIZE, ty);
    ctx.lineTo(tx + TILE_SIZE, ty + TILE_SIZE);
    ctx.closePath();
    ctx.fillStyle = hasTileArt ? 'rgba(168, 85, 247, 0.26)' : 'rgba(168, 85, 247, 0.42)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(216, 180, 254, 0.95)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tx, ty + TILE_SIZE);
    ctx.lineTo(tx + TILE_SIZE, ty);
    ctx.stroke();
  } else if (zoneVal === 6) {
    // Slope Down-Right (\): solid triangle from top-left to bottom-right
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + TILE_SIZE, ty + TILE_SIZE);
    ctx.lineTo(tx, ty + TILE_SIZE);
    ctx.closePath();
    ctx.fillStyle = hasTileArt ? 'rgba(236, 72, 153, 0.26)' : 'rgba(236, 72, 153, 0.42)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(249, 168, 212, 0.95)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + TILE_SIZE, ty + TILE_SIZE);
    ctx.stroke();
  }
}

export const MAP_ZONE_META: ReadonlyArray<{
  id: TileZoneKind;
  label: string;
  title: string;
  activeClass: string;
}> = [
  {
    id: 'walk',
    label: 'Walk',
    title: 'Walkable / Open — Player moves freely (clears collision)',
    activeClass: 'bg-[#15803d] border-[1.5px] border-[var(--craft-ink-border)] text-white',
  },
  {
    id: 'wall',
    label: 'Wall',
    title: 'Solid Wall — Blocks player and actors completely',
    activeClass: 'bg-[#c02828] border-[1.5px] border-[var(--craft-ink-border)] text-white',
  },
  {
    id: 'water',
    label: 'Water',
    title: 'Water Zone — Detect splash/swim in Blocks ("touching Water tile?")',
    activeClass: 'bg-[#0284c7] border-[1.5px] border-[var(--craft-ink-border)] text-white',
  },
  {
    id: 'hazard',
    label: 'Hazard',
    title: 'Hazard / Spikes / Lava — Detect damage in Blocks ("touching Hazard tile?")',
    activeClass: 'bg-[#d95d11] border-[1.5px] border-[var(--craft-ink-border)] text-white',
  },
  {
    id: 'platform',
    label: 'Platform',
    title: 'One-Way Platform — Jump up from below and land on top',
    activeClass: 'bg-[#0f766e] border-[1.5px] border-[var(--craft-ink-border)] text-white',
  },
  {
    id: 'slope_up',
    label: 'Slope ↗',
    title: '45° Ramp Up-Right (/) — Actors walk smoothly uphill and downhill',
    activeClass: 'bg-[#7e22ce] border-[1.5px] border-[var(--craft-ink-border)] text-white',
  },
  {
    id: 'slope_down',
    label: 'Slope ↘',
    title: '45° Ramp Down-Right (\\) — Actors walk smoothly downhill and uphill',
    activeClass: 'bg-[#be185d] border-[1.5px] border-[var(--craft-ink-border)] text-white',
  },
];
