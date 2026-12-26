import {
  VALID_CARTRIDGE_COLORS,
  type CartridgeProjectConfig,
  type CartridgeSceneEntry,
  type CartridgeShellColor,
  type SceneObjectPlacement,
  type SceneTilemap,
  type SceneTriggerZone,
  type SceneTriggerZoneKind,
} from '../types/craft';
import { clampUtf8Bytes, utf8ByteLength } from './utf8Bytes';
import {
  DEFAULT_SCENE_ID,
  MAX_PROJECT_SCENES,
  clampStageResolution,
  getDefaultProjectProperties,
  sanitizeParallaxLayers,
} from './projectProperties';
import { MAX_SCRIPT_MODULES } from './scriptModules';

export const GLOBAL_SCENE_ID = '__global__' as const;
export const TILE_SIZE = 16 as const;
export const MAX_TILEMAP_PALETTE = 128;
export const MAX_TILEMAP_COLS = 256;
export const MAX_TILEMAP_ROWS = 128;
export const MAX_TILEMAP_RLE_LEN = 120000;
export const MAX_TILE_ZONE = 6;
export const MAX_SCENE_OBJECTS = 512;
export const MAX_SCENE_TRIGGERS = 128;
export const BLOCKLY_WORKSPACE_MAX_BYTES = 512000;

export type TileZoneKind =
  | 'walk'
  | 'wall'
  | 'water'
  | 'hazard'
  | 'platform'
  | 'slope_up'
  | 'slope_down';

export const TILE_ZONE_CODES: Record<TileZoneKind, number> = {
  walk: 0,
  wall: 1,
  water: 2,
  hazard: 3,
  platform: 4,
  slope_up: 5,
  slope_down: 6,
};

export function tileZoneToCode(zone: string | number | undefined): number {
  if (typeof zone === 'number' && Number.isFinite(zone)) {
    return Math.max(0, Math.min(MAX_TILE_ZONE, Math.trunc(zone)));
  }
  if (typeof zone === 'string' && zone in TILE_ZONE_CODES) {
    return TILE_ZONE_CODES[zone as TileZoneKind];
  }
  return 0;
}

export function encodeTileRle(values: number[]): string {
  if (values.length === 0) return '';
  const parts: string[] = [];
  let current = values[0];
  let count = 1;
  for (let i = 1; i < values.length; i += 1) {
    if (values[i] === current) {
      count += 1;
    } else {
      parts.push(count > 1 ? `${current}:${count}` : `${current}`);
      current = values[i];
      count = 1;
    }
  }
  parts.push(count > 1 ? `${current}:${count}` : `${current}`);
  return parts.join(',');
}

export function decodeTileRle(
  rle: string,
  expectedLength: number,
  maxVal = MAX_TILEMAP_PALETTE
): number[] {
  const out: number[] = [];
  if (typeof rle === 'string' && rle.trim().length > 0) {
    const tokens = rle.split(',');
    for (const token of tokens) {
      if (out.length >= expectedLength) break;
      const [valStr, countStr] = token.split(':');
      const rawVal = Number(valStr);
      const val =
        Number.isInteger(rawVal) && rawVal >= 0 && rawVal <= maxVal ? rawVal : 0;
      const rawCount = countStr ? Number(countStr) : 1;
      const count =
        Number.isInteger(rawCount) && rawCount > 0
          ? Math.min(rawCount, expectedLength - out.length)
          : 1;
      for (let i = 0; i < count; i += 1) {
        out.push(val);
      }
    }
  }
  while (out.length < expectedLength) out.push(0);
  return out.slice(0, expectedLength);
}

export interface DecodedSceneTilemap {
  cols: number;
  rows: number;
  palette: string[];
  tiles: number[]; // length = cols * rows, 0 = empty, 1..palette.length (background layer)
  fgTiles: number[]; // length = cols * rows, 0 = empty, 1..palette.length (foreground layer above actors)
  solid: number[]; // length = cols * rows, 0=walk, 1=wall, 2=water, 3=hazard, 4=platform
  objects: SceneObjectPlacement[];
  triggers: SceneTriggerZone[];
}

export function sanitizeSceneObjects(
  raw: unknown,
  maxW = MAX_TILEMAP_COLS * TILE_SIZE,
  maxH = MAX_TILEMAP_ROWS * TILE_SIZE
): SceneObjectPlacement[] {
  if (!Array.isArray(raw)) return [];
  const safeMaxW = Math.max(TILE_SIZE, Math.trunc(maxW));
  const safeMaxH = Math.max(TILE_SIZE, Math.trunc(maxH));
  const out: SceneObjectPlacement[] = [];
  const usedIds = new Set<string>();
  const usedNames = new Set<string>();

  for (let i = 0; i < raw.length && out.length < MAX_SCENE_OBJECTS; i += 1) {
    const item = raw[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    const assetId =
      typeof item.assetId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(item.assetId.trim())
        ? item.assetId.trim()
        : '';
    if (!assetId) continue;

    let id =
      typeof item.id === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(item.id.trim())
        ? item.id.trim()
        : `obj_${out.length + 1}`;
    while (usedIds.has(id)) {
      id = `${id.slice(0, 42)}_${out.length + 1}`;
    }
    usedIds.add(id);

    const rawName =
      typeof item.name === 'string' && item.name.trim().length > 0
        ? clampUtf8Bytes(item.name.trim(), 32)
        : `actor_${out.length + 1}`;
    let name = rawName || `actor_${out.length + 1}`;
    if (usedNames.has(name.toLowerCase())) {
      let suffix = 2;
      while (usedNames.has(`${name}_${suffix}`.toLowerCase())) {
        suffix += 1;
      }
      name = `${name.slice(0, 26)}_${suffix}`;
    }
    usedNames.add(name.toLowerCase());

    const x =
      typeof item.x === 'number' && Number.isFinite(item.x)
        ? Math.max(0, Math.min(safeMaxW, Math.round(item.x)))
        : 8;
    const y =
      typeof item.y === 'number' && Number.isFinite(item.y)
        ? Math.max(0, Math.min(safeMaxH, Math.round(item.y)))
        : 8;
    const tag =
      typeof item.tag === 'string' && item.tag.trim().length > 0
        ? clampUtf8Bytes(item.tag.trim().toLowerCase(), 32)
        : undefined;
    const size =
      typeof item.size === 'number' && Number.isFinite(item.size)
        ? Math.max(4, Math.min(256, Math.round(item.size)))
        : undefined;
    const hasPatrol =
      typeof item.patrolToX === 'number' &&
      Number.isFinite(item.patrolToX) &&
      typeof item.patrolToY === 'number' &&
      Number.isFinite(item.patrolToY);
    const patrolToX = hasPatrol
      ? Math.max(0, Math.min(safeMaxW, Math.round(item.patrolToX as number)))
      : undefined;
    const patrolToY = hasPatrol
      ? Math.max(0, Math.min(safeMaxH, Math.round(item.patrolToY as number)))
      : undefined;
    const patrolSpeed =
      hasPatrol && typeof item.patrolSpeed === 'number' && Number.isFinite(item.patrolSpeed)
        ? Math.max(8, Math.min(400, Math.round(item.patrolSpeed)))
        : undefined;

    out.push({
      id,
      name,
      assetId,
      x,
      y,
      ...(tag ? { tag } : {}),
      ...(typeof size === 'number' ? { size } : {}),
      ...(hasPatrol
        ? {
            patrolToX,
            patrolToY,
            ...(typeof patrolSpeed === 'number' ? { patrolSpeed } : {}),
          }
        : {}),
    });
  }
  return out;
}

const VALID_TRIGGER_KINDS = new Set<SceneTriggerZoneKind>([
  'broadcast',
  'checkpoint',
  'camera_lock',
]);

export function sanitizeSceneTriggers(
  raw: unknown,
  maxW = MAX_TILEMAP_COLS * TILE_SIZE,
  maxH = MAX_TILEMAP_ROWS * TILE_SIZE
): SceneTriggerZone[] {
  if (!Array.isArray(raw)) return [];
  const safeMaxW = Math.max(TILE_SIZE, Math.trunc(maxW));
  const safeMaxH = Math.max(TILE_SIZE, Math.trunc(maxH));
  const out: SceneTriggerZone[] = [];
  const usedIds = new Set<string>();

  for (let i = 0; i < raw.length && out.length < MAX_SCENE_TRIGGERS; i += 1) {
    const item = raw[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    let id =
      typeof item.id === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(item.id.trim())
        ? item.id.trim()
        : `trg_${out.length + 1}`;
    while (usedIds.has(id)) {
      id = `${id.slice(0, 42)}_${out.length + 1}`;
    }
    usedIds.add(id);

    const kind: SceneTriggerZoneKind =
      typeof item.kind === 'string' && VALID_TRIGGER_KINDS.has(item.kind as SceneTriggerZoneKind)
        ? (item.kind as SceneTriggerZoneKind)
        : 'broadcast';

    const rawName =
      typeof item.name === 'string' && item.name.trim().length > 0
        ? clampUtf8Bytes(item.name.trim(), 32)
        : kind === 'checkpoint'
          ? `checkpoint_${out.length + 1}`
          : kind === 'camera_lock'
            ? `boss_room_${out.length + 1}`
            : `trigger_${out.length + 1}`;

    const x =
      typeof item.x === 'number' && Number.isFinite(item.x)
        ? Math.max(0, Math.min(safeMaxW - 8, Math.round(item.x)))
        : 0;
    const y =
      typeof item.y === 'number' && Number.isFinite(item.y)
        ? Math.max(0, Math.min(safeMaxH - 8, Math.round(item.y)))
        : 0;
    const w =
      typeof item.w === 'number' && Number.isFinite(item.w)
        ? Math.max(8, Math.min(safeMaxW - x, Math.round(item.w)))
        : 32;
    const h =
      typeof item.h === 'number' && Number.isFinite(item.h)
        ? Math.max(8, Math.min(safeMaxH - y, Math.round(item.h)))
        : 32;

    const message =
      typeof item.message === 'string' && item.message.trim().length > 0
        ? clampUtf8Bytes(item.message.trim(), 48)
        : undefined;
    const once = typeof item.once === 'boolean' ? item.once : undefined;

    out.push({
      id,
      name: rawName,
      kind,
      x,
      y,
      w,
      h,
      ...(message ? { message } : {}),
      ...(once ? { once: true } : {}),
    });
  }
  return out;
}

export function getTilemapGridDims(
  stageWidth: number,
  stageHeight: number
): { cols: number; rows: number } {
  return {
    cols: Math.max(1, Math.min(MAX_TILEMAP_COLS, Math.floor(stageWidth / TILE_SIZE))),
    rows: Math.max(1, Math.min(MAX_TILEMAP_ROWS, Math.floor(stageHeight / TILE_SIZE))),
  };
}

export function decodeSceneTilemap(
  tm: SceneTilemap | undefined,
  stageWidth: number,
  stageHeight: number
): DecodedSceneTilemap {
  const { cols: screenCols, rows: screenRows } = getTilemapGridDims(stageWidth, stageHeight);
  if (!tm) {
    const len = screenCols * screenRows;
    return {
      cols: screenCols,
      rows: screenRows,
      palette: [],
      tiles: new Array<number>(len).fill(0),
      fgTiles: new Array<number>(len).fill(0),
      solid: new Array<number>(len).fill(0),
      objects: [],
      triggers: [],
    };
  }

  const srcCols = Math.max(1, Math.min(MAX_TILEMAP_COLS, Math.trunc(tm.cols)));
  const srcRows = Math.max(1, Math.min(MAX_TILEMAP_ROWS, Math.trunc(tm.rows)));
  const cols = Math.max(screenCols, srcCols);
  const rows = Math.max(screenRows, srcRows);
  const len = cols * rows;
  const srcTiles = decodeTileRle(tm.tilesRle, srcCols * srcRows, tm.palette.length);
  const srcFgTiles = tm.fgTilesRle
    ? decodeTileRle(tm.fgTilesRle, srcCols * srcRows, tm.palette.length)
    : new Array<number>(srcCols * srcRows).fill(0);
  const srcSolid = decodeTileRle(tm.solidRle, srcCols * srcRows, MAX_TILE_ZONE);
  const objects = sanitizeSceneObjects(tm.objects, cols * TILE_SIZE, rows * TILE_SIZE);
  const triggers = sanitizeSceneTriggers(tm.triggers, cols * TILE_SIZE, rows * TILE_SIZE);

  if (srcCols === cols && srcRows === rows) {
    return {
      cols,
      rows,
      palette: [...tm.palette],
      tiles: srcTiles,
      fgTiles: srcFgTiles,
      solid: srcSolid,
      objects,
      triggers,
    };
  }

  const tiles = new Array<number>(len).fill(0);
  const fgTiles = new Array<number>(len).fill(0);
  const solid = new Array<number>(len).fill(0);
  const copyCols = Math.min(cols, srcCols);
  const copyRows = Math.min(rows, srcRows);
  for (let r = 0; r < copyRows; r += 1) {
    for (let c = 0; c < copyCols; c += 1) {
      const dstIdx = r * cols + c;
      const srcIdx = r * srcCols + c;
      tiles[dstIdx] = srcTiles[srcIdx];
      fgTiles[dstIdx] = srcFgTiles[srcIdx];
      solid[dstIdx] = srcSolid[srcIdx];
    }
  }
  return {
    cols,
    rows,
    palette: [...tm.palette],
    tiles,
    fgTiles,
    solid,
    objects,
    triggers,
  };
}

export function resizeDecodedTilemap(
  tm: DecodedSceneTilemap,
  nextColsRaw: number,
  nextRowsRaw: number
): DecodedSceneTilemap {
  const nextCols = Math.max(1, Math.min(MAX_TILEMAP_COLS, Math.trunc(nextColsRaw)));
  const nextRows = Math.max(1, Math.min(MAX_TILEMAP_ROWS, Math.trunc(nextRowsRaw)));
  const tiles = new Array<number>(nextCols * nextRows).fill(0);
  const fgTiles = new Array<number>(nextCols * nextRows).fill(0);
  const solid = new Array<number>(nextCols * nextRows).fill(0);
  const copyCols = Math.min(tm.cols, nextCols);
  const copyRows = Math.min(tm.rows, nextRows);
  for (let r = 0; r < copyRows; r += 1) {
    for (let c = 0; c < copyCols; c += 1) {
      const dstIdx = r * nextCols + c;
      const srcIdx = r * tm.cols + c;
      tiles[dstIdx] = tm.tiles[srcIdx] ?? 0;
      fgTiles[dstIdx] = tm.fgTiles?.[srcIdx] ?? 0;
      solid[dstIdx] = tm.solid[srcIdx] ?? 0;
    }
  }
  const maxW = nextCols * TILE_SIZE;
  const maxH = nextRows * TILE_SIZE;
  const objects = (tm.objects ?? [])
    .filter((obj) => obj.x >= 0 && obj.x <= maxW && obj.y >= 0 && obj.y <= maxH)
    .map((obj) => ({ ...obj }));
  const triggers = sanitizeSceneTriggers(
    (tm.triggers ?? []).filter((trg) => trg.x < maxW && trg.y < maxH),
    maxW,
    maxH
  );
  return {
    cols: nextCols,
    rows: nextRows,
    palette: [...tm.palette],
    tiles,
    fgTiles,
    solid,
    objects,
    triggers,
  };
}

/**
 * Compacts unused palette entries so saved tilemaps stay minimal and never hit palette cap prematurely.
 * Returns null if the tilemap is completely empty (no tiles, no solid cells, and no placed objects).
 */
export function encodeSceneTilemap(
  cols: number,
  rows: number,
  palette: string[],
  tiles: number[],
  solid: number[],
  objects: SceneObjectPlacement[] = [],
  fgTiles?: number[],
  triggers: SceneTriggerZone[] = []
): SceneTilemap | null {
  const safeCols = Math.max(1, Math.min(MAX_TILEMAP_COLS, Math.trunc(cols)));
  const safeRows = Math.max(1, Math.min(MAX_TILEMAP_ROWS, Math.trunc(rows)));
  const len = safeCols * safeRows;
  const cleanObjects = sanitizeSceneObjects(objects, safeCols * TILE_SIZE, safeRows * TILE_SIZE);
  const cleanTriggers = sanitizeSceneTriggers(triggers, safeCols * TILE_SIZE, safeRows * TILE_SIZE);

  let hasAnyContent = cleanObjects.length > 0 || cleanTriggers.length > 0;
  let hasFgTiles = false;
  const usedIndices = new Set<number>();
  for (let i = 0; i < len; i += 1) {
    const t = tiles[i] ?? 0;
    const fg = fgTiles?.[i] ?? 0;
    const rawS = solid[i] ?? 0;
    const s = Number.isFinite(rawS) ? Math.max(0, Math.min(MAX_TILE_ZONE, Math.trunc(rawS))) : 0;
    if (t > 0 && t <= palette.length) {
      usedIndices.add(t);
      hasAnyContent = true;
    }
    if (fg > 0 && fg <= palette.length) {
      usedIndices.add(fg);
      hasFgTiles = true;
      hasAnyContent = true;
    }
    if (s > 0) {
      hasAnyContent = true;
    }
  }

  if (!hasAnyContent) return null;

  const compactPalette: string[] = [];
  const remap = new Map<number, number>();
  for (let oldIdx = 1; oldIdx <= palette.length; oldIdx += 1) {
    if (!usedIndices.has(oldIdx)) continue;
    const assetId = palette[oldIdx - 1];
    if (!assetId) continue;
    let newIdx = compactPalette.indexOf(assetId) + 1;
    if (newIdx === 0) {
      if (compactPalette.length >= MAX_TILEMAP_PALETTE) continue;
      compactPalette.push(assetId);
      newIdx = compactPalette.length;
    }
    remap.set(oldIdx, newIdx);
  }

  const outTiles = new Array<number>(len).fill(0);
  const outFgTiles = hasFgTiles ? new Array<number>(len).fill(0) : null;
  const outSolid = new Array<number>(len).fill(0);
  for (let i = 0; i < len; i += 1) {
    outTiles[i] = remap.get(tiles[i] ?? 0) ?? 0;
    if (outFgTiles && fgTiles) {
      outFgTiles[i] = remap.get(fgTiles[i] ?? 0) ?? 0;
    }
    const rawS = solid[i] ?? 0;
    outSolid[i] = Number.isFinite(rawS)
      ? Math.max(0, Math.min(MAX_TILE_ZONE, Math.trunc(rawS)))
      : 0;
  }

  return {
    tileSize: TILE_SIZE,
    cols: safeCols,
    rows: safeRows,
    palette: compactPalette,
    tilesRle: encodeTileRle(outTiles).slice(0, MAX_TILEMAP_RLE_LEN),
    ...(outFgTiles ? { fgTilesRle: encodeTileRle(outFgTiles).slice(0, MAX_TILEMAP_RLE_LEN) } : {}),
    solidRle: encodeTileRle(outSolid).slice(0, MAX_TILEMAP_RLE_LEN),
    ...(cleanObjects.length > 0 ? { objects: cleanObjects } : {}),
    ...(cleanTriggers.length > 0 ? { triggers: cleanTriggers } : {}),
  };
}

export function sanitizeSceneTilemap(raw: unknown): SceneTilemap | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const cols =
    typeof obj.cols === 'number' && Number.isFinite(obj.cols)
      ? Math.max(1, Math.min(MAX_TILEMAP_COLS, Math.trunc(obj.cols)))
      : 0;
  const rows =
    typeof obj.rows === 'number' && Number.isFinite(obj.rows)
      ? Math.max(1, Math.min(MAX_TILEMAP_ROWS, Math.trunc(obj.rows)))
      : 0;
  if (cols <= 0 || rows <= 0) return null;

  const palette = Array.isArray(obj.palette)
    ? obj.palette
        .filter(
          (id): id is string =>
            typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id)
        )
        .slice(0, MAX_TILEMAP_PALETTE)
    : [];
  const tilesRle =
    typeof obj.tilesRle === 'string' ? obj.tilesRle.slice(0, MAX_TILEMAP_RLE_LEN) : '';
  const fgTilesRle =
    typeof obj.fgTilesRle === 'string' ? obj.fgTilesRle.slice(0, MAX_TILEMAP_RLE_LEN) : '';
  const solidRle =
    typeof obj.solidRle === 'string' ? obj.solidRle.slice(0, MAX_TILEMAP_RLE_LEN) : '';

  const len = cols * rows;
  const tiles = decodeTileRle(tilesRle, len, palette.length);
  const fgTiles = fgTilesRle ? decodeTileRle(fgTilesRle, len, palette.length) : undefined;
  const solid = decodeTileRle(solidRle, len, MAX_TILE_ZONE);
  const objects = sanitizeSceneObjects(obj.objects, cols * TILE_SIZE, rows * TILE_SIZE);
  const triggers = sanitizeSceneTriggers(obj.triggers, cols * TILE_SIZE, rows * TILE_SIZE);
  return encodeSceneTilemap(cols, rows, palette, tiles, solid, objects, fgTiles, triggers);
}

export function sanitizeTilemaps(
  raw: unknown
): Record<string, SceneTilemap> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, SceneTilemap> = {};
  let count = 0;
  for (const [sceneId, tmRaw] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= MAX_PROJECT_SCENES) break;
    if (!/^[a-zA-Z0-9_-]{1,48}$/.test(sceneId)) continue;
    const clean = sanitizeSceneTilemap(tmRaw);
    if (!clean) continue;
    out[sceneId] = clean;
    count += 1;
  }
  return count > 0 ? out : undefined;
}

export function sanitizeProjectConfig(
  raw: unknown
): CartridgeProjectConfig | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const def = getDefaultProjectProperties();
  const { stageWidth, stageHeight } = clampStageResolution(
    typeof obj.stageWidth === 'number' ? obj.stageWidth : def.stageWidth,
    typeof obj.stageHeight === 'number' ? obj.stageHeight : def.stageHeight
  );

  const seenIds = new Set<string>();
  const scenes: CartridgeSceneEntry[] = [];
  if (Array.isArray(obj.scenes)) {
    for (let i = 0; i < obj.scenes.length && scenes.length < MAX_PROJECT_SCENES; i += 1) {
      const sc = obj.scenes[i] as Record<string, unknown> | null;
      if (!sc || typeof sc !== 'object') continue;
      const rawId = typeof sc.id === 'string' ? sc.id.trim().slice(0, 48) : '';
      if (!/^[a-zA-Z0-9_-]{1,48}$/.test(rawId) || seenIds.has(rawId)) continue;
      seenIds.add(rawId);
      const name =
        typeof sc.name === 'string' && sc.name.trim().length > 0
          ? clampUtf8Bytes(sc.name.trim(), 32) || `Scene ${scenes.length + 1}`
          : `Scene ${scenes.length + 1}`;
      const bgColorIndex =
        typeof sc.bgColorIndex === 'number' && Number.isFinite(sc.bgColorIndex)
          ? Math.max(0, Math.min(63, Math.trunc(sc.bgColorIndex)))
          : 0;
      const backdropAssetId =
        typeof sc.backdropAssetId === 'string' &&
        /^[a-zA-Z0-9_-]{1,64}$/.test(sc.backdropAssetId.trim())
          ? sc.backdropAssetId.trim()
          : undefined;
      const parallaxX =
        typeof sc.parallaxX === 'number' && Number.isFinite(sc.parallaxX)
          ? Math.max(0, Math.min(200, Math.trunc(sc.parallaxX)))
          : undefined;
      const parallaxY =
        typeof sc.parallaxY === 'number' && Number.isFinite(sc.parallaxY)
          ? Math.max(0, Math.min(200, Math.trunc(sc.parallaxY)))
          : undefined;
      const parallaxLayers = sanitizeParallaxLayers(sc.parallaxLayers);
      scenes.push({
        id: rawId,
        name,
        bgColorIndex,
        ...(backdropAssetId ? { backdropAssetId } : {}),
        ...(typeof parallaxX === 'number' && parallaxX !== 0 ? { parallaxX } : {}),
        ...(typeof parallaxY === 'number' && parallaxY !== 0 ? { parallaxY } : {}),
        ...(parallaxLayers ? { parallaxLayers } : {}),
      });
    }
  }

  const finalScenes: CartridgeSceneEntry[] =
    scenes.length > 0
      ? scenes
      : [{ id: DEFAULT_SCENE_ID, name: 'Scene 1', bgColorIndex: 0 }];
  const activeSceneId =
    typeof obj.activeSceneId === 'string' &&
    finalScenes.some((s) => s.id === obj.activeSceneId)
      ? obj.activeSceneId
      : finalScenes[0].id;
  const startSceneId =
    typeof obj.startSceneId === 'string' &&
    finalScenes.some((s) => s.id === obj.startSceneId)
      ? obj.startSceneId
      : finalScenes[0].id;

  const cartridgeColor =
    typeof obj.cartridgeColor === 'string' &&
    VALID_CARTRIDGE_COLORS.includes(obj.cartridgeColor as CartridgeShellColor)
      ? (obj.cartridgeColor as CartridgeShellColor)
      : undefined;

  const iconDataUrl =
    typeof obj.iconDataUrl === 'string' &&
    obj.iconDataUrl.length <= 32768 &&
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(obj.iconDataUrl)
      ? obj.iconDataUrl
      : undefined;

  const iconSpriteAssetId =
    typeof obj.iconSpriteAssetId === 'string' &&
    /^[a-zA-Z0-9_-]{1,64}$/.test(obj.iconSpriteAssetId.trim())
      ? obj.iconSpriteAssetId.trim()
      : undefined;

  const cleanVersion =
    typeof obj.version === 'string' && obj.version.trim().length > 0
      ? clampUtf8Bytes(obj.version.trim(), 24)
      : '';

  return {
    stageWidth,
    stageHeight,
    stageGrid: typeof obj.stageGrid === 'boolean' ? obj.stageGrid : def.stageGrid,
    coderName: typeof obj.coderName === 'string' ? clampUtf8Bytes(obj.coderName, 64) : '',
    version: cleanVersion || def.version,
    credits: typeof obj.credits === 'string' ? clampUtf8Bytes(obj.credits, 120) : '',
    description: typeof obj.description === 'string' ? clampUtf8Bytes(obj.description, 600) : '',
    ...(cartridgeColor ? { cartridgeColor } : {}),
    ...(iconDataUrl ? { iconDataUrl } : {}),
    ...(iconSpriteAssetId ? { iconSpriteAssetId } : {}),
    scenes: finalScenes,
    activeSceneId,
    startSceneId,
  };
}

export function sanitizeBlocklyWorkspaces(
  raw: unknown
): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, string> = {};
  let count = 0;
  const maxEntries = MAX_PROJECT_SCENES + MAX_SCRIPT_MODULES + 1; // +1 for GLOBAL_SCENE_ID
  for (const [sceneId, jsonRaw] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= maxEntries) break;
    if (
      sceneId !== GLOBAL_SCENE_ID &&
      !/^(?:mod:)?[a-zA-Z0-9_-]{1,48}$/.test(sceneId)
    ) {
      continue;
    }
    if (
      typeof jsonRaw !== 'string' ||
      jsonRaw.length === 0 ||
      utf8ByteLength(jsonRaw) > BLOCKLY_WORKSPACE_MAX_BYTES
    ) {
      continue;
    }
    out[sceneId] = jsonRaw;
    count += 1;
  }
  return count > 0 ? out : undefined;
}
