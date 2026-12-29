import { sanitizeAudioDataUrl, sanitizeSfxSynthParams } from './sfxSynth';
import { clampUtf8Bytes } from './utf8Bytes';
import { sanitizePixelHitbox, sanitizePixelPoint, sanitizeTileHitboxes } from './hitboxUtils';
import { DEFAULT_FONT_H, DEFAULT_FONT_W, sanitizeFontGlyphs } from './bitmapFont';
import {
  deserializePaintLayers,
  sanitizeSavedLayers,
  serializePaintLayers,
} from './layerCodec';
import {
  compositeLayersToBuffer,
  resampleBuffer,
  toNumberArray,
} from '../components/apps/paint/paintEngine';
import {
  normalizeSpriteSize,
  MAX_LIBRARY_ASSETS,
  MAX_SPRITE_FRAMES,
  MAX_SPRITE_ANIM_STATES,
  type CartridgeBackdrop,
  type LibraryAsset,
  type ProjectAsset,
  type ProjectAssetKind,
  type ProjectAssetSfxKind,
  type ProjectAssetWaveform,
  type SavedPaintLayer,
  type SpriteAnimClip,
  type SpriteSize,
  type StageConfig,
} from '../types/craft';

export const ASSET_DRAG_MIME = 'application/x-craft-asset';
export const LIBRARY_ASSET_DRAG_MIME = 'application/x-pulsar-library-asset';

export interface LibraryDragPayload {
  source: 'project' | 'library';
  libraryAssetId?: string;
  asset: ProjectAsset;
}

export function serializeLibraryAssetDragData(payload: LibraryDragPayload): string {
  return JSON.stringify(payload);
}

export function parseLibraryAssetDragData(
  dt: DataTransfer | null | undefined
): LibraryDragPayload | null {
  if (!dt) return null;
  try {
    const raw = dt.getData(LIBRARY_ASSET_DRAG_MIME);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LibraryDragPayload>;
    if (!parsed || typeof parsed !== 'object' || !parsed.asset) return null;
    const cleanAsset = sanitizeProjectAsset(parsed.asset);
    if (!cleanAsset) return null;
    const source = parsed.source === 'library' ? 'library' : 'project';
    const libraryAssetId =
      typeof parsed.libraryAssetId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(parsed.libraryAssetId)
        ? parsed.libraryAssetId
        : source === 'library'
          ? cleanAsset.id
          : undefined;
    return {
      source,
      ...(libraryAssetId ? { libraryAssetId } : {}),
      asset: cleanAsset,
    };
  } catch {
    return null;
  }
}

export const VALID_ASSET_KINDS: ProjectAssetKind[] = [
  'sprite',
  'tile',
  'backdrop',
  'sfx',
  'music',
  'font',
  'code',
  'text',
  'sample',
];

export const VALID_ASSET_SFX_KINDS: ProjectAssetSfxKind[] = [
  'jump',
  'coin',
  'laser',
  'explosion',
  'powerup',
  'bounce',
];

/** Normalizes any user-entered SFX slot label (e.g. "Goal Whistle" -> "goal_whistle"). */
export function normalizeSfxSlot(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
}

export const VALID_ASSET_WAVEFORMS: ProjectAssetWaveform[] = [
  'square',
  'triangle',
  'sawtooth',
  'noise',
];

export const DEFAULT_TRACKER_PATTERN_ROWS: string[] = [
  '1001001001001010',
  '0010001010010010',
  '1000100010001010',
  '0010001000100011',
];

export interface TrackerNoteSpec {
  code: string;
  label: string;
  freq: number;
}

export const TRACKER_NOTES: TrackerNoteSpec[] = [
  { code: 'A', label: 'C3', freq: 130.81 },
  { code: 'B', label: 'D3', freq: 146.83 },
  { code: 'C', label: 'E3', freq: 164.81 },
  { code: 'D', label: 'F3', freq: 174.61 },
  { code: 'E', label: 'G3', freq: 196.0 },
  { code: 'F', label: 'A3', freq: 220.0 },
  { code: 'G', label: 'B3', freq: 246.94 },
  { code: 'H', label: 'C4', freq: 261.63 },
  { code: 'I', label: 'D4', freq: 293.66 },
  { code: 'J', label: 'E4', freq: 329.63 },
  { code: 'K', label: 'F4', freq: 349.23 },
  { code: 'L', label: 'G4', freq: 392.0 },
  { code: 'M', label: 'A4', freq: 440.0 },
  { code: 'N', label: 'B4', freq: 493.88 },
  { code: 'O', label: 'C5', freq: 523.25 },
  { code: 'P', label: 'D5', freq: 587.33 },
  { code: 'Q', label: 'E5', freq: 659.25 },
  { code: 'R', label: 'F5', freq: 698.46 },
  { code: 'S', label: 'G5', freq: 783.99 },
  { code: 'T', label: 'A5', freq: 880.0 },
  { code: 'U', label: 'B5', freq: 987.77 },
  { code: 'V', label: 'C6', freq: 1046.5 },
  { code: 'W', label: 'D6', freq: 1174.66 },
  { code: 'X', label: 'E6', freq: 1318.51 },
  { code: 'Y', label: 'F6', freq: 1396.91 },
  { code: 'Z', label: 'G6', freq: 1567.98 },
];

export const TRACKER_DEFAULT_FREQS = [523.25, 392.0, 130.81, 0];
const TRACKER_DEFAULT_LABELS = ['C5', 'G4', 'C3', 'HAT'];

export function decodeTrackerStepFreq(chChar: string, chIdx: number, stepIdx: number): number {
  if (!chChar || chChar === '0') return 0;
  if (chIdx === 3) return 0;
  if (chChar === '1') {
    const base = TRACKER_DEFAULT_FREQS[chIdx] ?? 261.63;
    const octaveShift = stepIdx % 8 >= 4 && chIdx < 2 ? 1.122 : 1;
    return base * octaveShift;
  }
  const upper = chChar.toUpperCase();
  const found = TRACKER_NOTES.find((n) => n.code === upper);
  return found ? found.freq : (TRACKER_DEFAULT_FREQS[chIdx] ?? 440);
}

export function getTrackerStepLabel(chChar: string, chIdx: number): string {
  if (!chChar || chChar === '0') return '';
  if (chIdx === 3) return 'HAT';
  if (chChar === '1') return TRACKER_DEFAULT_LABELS[chIdx] ?? 'NOTE';
  const upper = chChar.toUpperCase();
  const found = TRACKER_NOTES.find((n) => n.code === upper);
  return found ? found.label : (TRACKER_DEFAULT_LABELS[chIdx] ?? 'NOTE');
}

export function charGridToPatternRows(grid: string[][]): string[] {
  const rows: string[] = [];
  for (let ch = 0; ch < 4; ch += 1) {
    const src = grid[ch] ?? [];
    let row = '';
    for (let s = 0; s < 16; s += 1) {
      const c = src[s];
      row += typeof c === 'string' && /^[01A-Za-z]$/.test(c) ? c.toUpperCase() : '0';
    }
    rows.push(row);
  }
  return rows;
}

export function patternRowsToCharGrid(rows?: string[]): string[][] {
  const source =
    Array.isArray(rows) && rows.length === 4 ? rows : DEFAULT_TRACKER_PATTERN_ROWS;
  return source.map((row) =>
    Array.from({ length: 16 }, (_, idx) => {
      const c = row[idx];
      return typeof c === 'string' && /^[01A-Za-z]$/.test(c) ? c.toUpperCase() : '0';
    })
  );
}

export function patternGridToRows(grid: boolean[][]): string[] {
  const rows: string[] = [];
  for (let ch = 0; ch < 4; ch += 1) {
    const src = grid[ch] ?? [];
    let row = '';
    for (let s = 0; s < 16; s += 1) {
      row += src[s] ? '1' : '0';
    }
    rows.push(row);
  }
  return rows;
}

export function patternRowsToGrid(rows?: string[]): boolean[][] {
  const source =
    Array.isArray(rows) && rows.length === 4 ? rows : DEFAULT_TRACKER_PATTERN_ROWS;
  return source.map((row) =>
    Array.from({ length: 16 }, (_, idx) => Boolean(row[idx] && row[idx] !== '0'))
  );
}

export function generateAssetId(kind: ProjectAssetKind): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `ast-${kind}-${Date.now().toString(36)}-${rand}`;
}

export function formatStageScript(cfg: StageConfig): string {
  return [
    'on_vblank_60hz():',
    `  sprite.speed = ${cfg.spriteSpeed}`,
    `  sprite.bounce_edges(${cfg.bounceEnabled ? 'true' : 'false'})`,
    `  copper.sky_raster(${cfg.copperEnabled ? 'true' : 'false'})`,
    `  video.ehb_shadows(${cfg.ehbShadows ? 'true' : 'false'})`,
  ].join('\n');
}

export function createStarterProjectAssets(
  _stageConfig?: StageConfig,
  _spritePixels?: number[],
  _spriteSize: SpriteSize = 16,
  _spriteLayers?: SavedPaintLayer[],
  _backdrop?: CartridgeBackdrop
): ProjectAsset[] {
  return [];
}

function sanitizeStageConfigOptional(raw: unknown): StageConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const sc = raw as Partial<StageConfig>;
  return {
    bgColorIndex:
      typeof sc.bgColorIndex === 'number' && Number.isFinite(sc.bgColorIndex)
        ? Math.max(0, Math.min(63, Math.trunc(sc.bgColorIndex))) || 0
        : 0,
    copperEnabled: typeof sc.copperEnabled === 'boolean' ? sc.copperEnabled : false,
    spriteSpeed:
      typeof sc.spriteSpeed === 'number' && Number.isFinite(sc.spriteSpeed)
        ? Math.max(1, Math.min(10, Math.trunc(sc.spriteSpeed)))
        : 4,
    bounceEnabled: typeof sc.bounceEnabled === 'boolean' ? sc.bounceEnabled : false,
    ehbShadows: typeof sc.ehbShadows === 'boolean' ? sc.ehbShadows : false,
  };
}

export const MAX_WALLPAPER_IMAGE_DATA_URL_LEN = 2_500_000;
const WALLPAPER_IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const BUNDLED_WALLPAPER_PATH_RE = /^\/Pulsar%20Robot%20Wallpaper%200[1-5]\.jpg(?:\?v=\d+)?$/i;

export function sanitizeWallpaperImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return undefined;
  if (trimmed.startsWith('/')) {
    const encoded = trimmed.replace(/ /g, '%20');
    return BUNDLED_WALLPAPER_PATH_RE.test(encoded) ? encoded : undefined;
  }
  if (trimmed.length > MAX_WALLPAPER_IMAGE_DATA_URL_LEN) return undefined;
  if (!WALLPAPER_IMAGE_DATA_URL_RE.test(trimmed)) return undefined;
  return trimmed;
}

export function sanitizeProjectAsset(raw: unknown): ProjectAsset | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<ProjectAsset>;
  const id =
    typeof item.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(item.id)
      ? item.id
      : '';
  const kind =
    typeof item.kind === 'string' && VALID_ASSET_KINDS.includes(item.kind as ProjectAssetKind)
      ? (item.kind as ProjectAssetKind)
      : null;
  const name = typeof item.name === 'string' ? clampUtf8Bytes(item.name.trim(), 48) : '';
  if (!id || !kind || !name) return null;

  const clean: ProjectAsset = {
    id,
    kind,
    name,
    updatedAtMs:
      typeof item.updatedAtMs === 'number' && Number.isFinite(item.updatedAtMs) && item.updatedAtMs >= 0
        ? Math.trunc(item.updatedAtMs)
        : Date.now(),
  };

  if (typeof item.width === 'number' && Number.isFinite(item.width)) {
    clean.width = Math.max(2, Math.min(640, Math.trunc(item.width)));
  }
  if (typeof item.height === 'number' && Number.isFinite(item.height)) {
    clean.height = Math.max(2, Math.min(640, Math.trunc(item.height)));
  }
  const layers = sanitizeSavedLayers(item.layers);
  if (layers) {
    clean.layers = layers;
  }
  if (Array.isArray(item.frames) && item.frames.length > 0) {
    const validFrames: SavedPaintLayer[][] = [];
    for (const rawFrame of item.frames.slice(0, MAX_SPRITE_FRAMES)) {
      const sanitized = sanitizeSavedLayers(rawFrame);
      if (sanitized && sanitized.length > 0) {
        validFrames.push(sanitized);
      }
    }
    if (validFrames.length > 0) {
      clean.frames = validFrames;
    }
  }
  if (typeof item.animFps === 'number' && Number.isFinite(item.animFps)) {
    clean.animFps = Math.max(1, Math.min(30, Math.round(item.animFps)));
  }
  if (Array.isArray(item.animStates) && item.animStates.length > 0) {
    const frameCount = clean.frames ? clean.frames.length : clean.layers ? 1 : 1;
    const states = sanitizeSpriteAnimStates(item.animStates, Math.max(0, frameCount - 1));
    if (states.length > 0) {
      clean.animStates = states;
    }
  }
  if (item.hitbox) {
    const hbMaxW = clean.width ?? 16;
    const hbMaxH = clean.height ?? 16;
    const safeHb = sanitizePixelHitbox(item.hitbox, hbMaxW, hbMaxH);
    if (safeHb) clean.hitbox = safeHb;
  }
  if (item.tileHitboxes) {
    const safeTileHbs = sanitizeTileHitboxes(item.tileHitboxes);
    if (safeTileHbs) clean.tileHitboxes = safeTileHbs;
  }
  if (item.anchor) {
    const aMaxW = clean.width ?? 16;
    const aMaxH = clean.height ?? 16;
    const safeAnchor = sanitizePixelPoint(item.anchor, aMaxW, aMaxH);
    if (safeAnchor) clean.anchor = safeAnchor;
  }
  if (typeof item.sfxKind === 'string') {
    const slot = normalizeSfxSlot(item.sfxKind);
    if (slot) {
      clean.sfxKind = slot;
    }
  }
  if (item.sfxParams) {
    const safeParams = sanitizeSfxSynthParams(item.sfxParams);
    if (safeParams) clean.sfxParams = safeParams;
  }
  if (typeof item.audioDataUrl === 'string') {
    const safeWav = sanitizeAudioDataUrl(item.audioDataUrl);
    if (safeWav) clean.audioDataUrl = safeWav;
  }
  if (typeof item.imageDataUrl === 'string') {
    const safeImg = sanitizeWallpaperImageUrl(item.imageDataUrl);
    if (safeImg) clean.imageDataUrl = safeImg;
  }
  if (typeof item.bpm === 'number' && Number.isFinite(item.bpm)) {
    clean.bpm = Math.max(60, Math.min(220, Math.trunc(item.bpm)));
  }
  if (
    Array.isArray(item.patternRows) &&
    item.patternRows.length === 4 &&
    item.patternRows.every((r) => typeof r === 'string' && /^[01A-Za-z]{16}$/.test(r))
  ) {
    clean.patternRows = item.patternRows.map((r) => r.toUpperCase());
  }
  if (typeof item.fontText === 'string' && item.fontText.trim().length > 0) {
    const safeFont = clampUtf8Bytes(item.fontText.trim(), 64);
    if (safeFont.length > 0) clean.fontText = safeFont;
  }
  if (typeof item.fontColorIndex === 'number' && Number.isFinite(item.fontColorIndex)) {
    clean.fontColorIndex = Math.max(0, Math.min(63, Math.trunc(item.fontColorIndex)));
  }
  if (typeof item.fontGlyphW === 'number' && Number.isFinite(item.fontGlyphW)) {
    clean.fontGlyphW = Math.max(4, Math.min(16, Math.trunc(item.fontGlyphW)));
  }
  if (typeof item.fontGlyphH === 'number' && Number.isFinite(item.fontGlyphH)) {
    clean.fontGlyphH = Math.max(4, Math.min(16, Math.trunc(item.fontGlyphH)));
  }
  if (item.fontGlyphs) {
    const gw = clean.fontGlyphW ?? DEFAULT_FONT_W;
    const gh = clean.fontGlyphH ?? DEFAULT_FONT_H;
    const safeGlyphs = sanitizeFontGlyphs(item.fontGlyphs, gw, gh);
    if (safeGlyphs) clean.fontGlyphs = safeGlyphs;
  }
  if (typeof item.fontShadow === 'boolean') {
    clean.fontShadow = item.fontShadow;
  }
  if (typeof item.textBody === 'string') {
    clean.textBody = clampUtf8Bytes(item.textBody, 4000);
  }
  if (typeof item.blocklyJson === 'string' && item.blocklyJson.length > 0) {
    const safeBlockly = clampUtf8Bytes(item.blocklyJson, 512_000);
    if (safeBlockly.length > 0) clean.blocklyJson = safeBlockly;
  }
  if (item.stageConfig) {
    const cfg = sanitizeStageConfigOptional(item.stageConfig);
    if (cfg) clean.stageConfig = cfg;
  }
  if (
    typeof item.sampleWaveform === 'string' &&
    VALID_ASSET_WAVEFORMS.includes(item.sampleWaveform as ProjectAssetWaveform)
  ) {
    clean.sampleWaveform = item.sampleWaveform as ProjectAssetWaveform;
  }
  if (typeof item.sampleFreq === 'number' && Number.isFinite(item.sampleFreq)) {
    clean.sampleFreq = Math.max(40, Math.min(4000, Math.trunc(item.sampleFreq)));
  }
  if (typeof item.sampleDurationMs === 'number' && Number.isFinite(item.sampleDurationMs)) {
    clean.sampleDurationMs = Math.max(30, Math.min(2000, Math.trunc(item.sampleDurationMs)));
  }

  return clean;
}

export function sanitizeLibraryAsset(raw: unknown): LibraryAsset | null {
  const base = sanitizeProjectAsset(raw);
  if (!base) return null;
  const rawFolderId = (raw as Partial<LibraryAsset> | null)?.folderId;
  const folderId =
    typeof rawFolderId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(rawFolderId)
      ? rawFolderId
      : undefined;
  return {
    ...base,
    ...(folderId ? { folderId } : {}),
  };
}

export function sanitizeLibraryAssets(
  raw: unknown,
  cap: number = MAX_LIBRARY_ASSETS
): LibraryAsset[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: LibraryAsset[] = [];
  for (const entry of raw) {
    if (out.length >= cap) break;
    const clean = sanitizeLibraryAsset(entry);
    if (!clean || seen.has(clean.id)) continue;
    seen.add(clean.id);
    out.push(clean);
  }
  return out;
}

export const MAX_PROJECT_ASSETS = 256;

export function sanitizeProjectAssets(raw: unknown): ProjectAsset[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: ProjectAsset[] = [];
  for (const entry of raw) {
    if (out.length >= MAX_PROJECT_ASSETS) break;
    const clean = sanitizeProjectAsset(entry);
    if (!clean || seen.has(clean.id)) continue;
    seen.add(clean.id);
    out.push(clean);
  }
  return out;
}

export function normalizeAnimStateSlug(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  return clean || 'idle';
}

export function getDefaultAnimPreset(stateName: string): { fps: number; loop: boolean } {
  const key = stateName.trim().toLowerCase();
  if (key === 'walk' || key === 'run') return { fps: 10, loop: true };
  if (key === 'attack' || key === 'shoot' || key === 'cast') return { fps: 14, loop: false };
  if (key === 'hit' || key === 'hurt') return { fps: 12, loop: false };
  if (key === 'death' || key === 'die') return { fps: 8, loop: false };
  if (key === 'jump' || key === 'fall') return { fps: 10, loop: false };
  return { fps: 8, loop: true };
}

export function sanitizeSpriteAnimStates(
  raw: unknown,
  maxFrameIndex: number = MAX_SPRITE_FRAMES - 1
): SpriteAnimClip[] {
  if (!Array.isArray(raw)) return [];
  const capIdx = Math.max(0, Math.min(MAX_SPRITE_FRAMES - 1, Math.trunc(maxFrameIndex)));
  const seenIds = new Set<string>();
  const out: SpriteAnimClip[] = [];
  for (const entry of raw.slice(0, MAX_SPRITE_ANIM_STATES)) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Partial<SpriteAnimClip>;
    const name = typeof rec.name === 'string' ? clampUtf8Bytes(rec.name.trim(), 24) : '';
    if (!name) continue;
    let id =
      typeof rec.id === 'string' && /^[a-zA-Z0-9_-]{1,32}$/.test(rec.id)
        ? rec.id.toLowerCase()
        : normalizeAnimStateSlug(name);
    if (seenIds.has(id)) {
      let n = 2;
      while (seenIds.has(`${id.slice(0, 20)}_${n}`)) n += 1;
      id = `${id.slice(0, 20)}_${n}`;
    }
    seenIds.add(id);
    const rawStart =
      typeof rec.startFrame === 'number' && Number.isFinite(rec.startFrame)
        ? Math.trunc(rec.startFrame)
        : 0;
    const rawEnd =
      typeof rec.endFrame === 'number' && Number.isFinite(rec.endFrame)
        ? Math.trunc(rec.endFrame)
        : rawStart;
    const startFrame = Math.max(0, Math.min(capIdx, rawStart));
    const endFrame = Math.max(startFrame, Math.min(capIdx, rawEnd));
    const preset = getDefaultAnimPreset(name);
    const fps =
      typeof rec.fps === 'number' && Number.isFinite(rec.fps)
        ? Math.max(1, Math.min(30, Math.round(rec.fps)))
        : preset.fps;
    const loop = typeof rec.loop === 'boolean' ? rec.loop : preset.loop;
    out.push({ id, name, startFrame, endFrame, fps, loop });
  }
  return out;
}

export function resolveSpriteAnimClip(
  asset: ProjectAsset | undefined,
  stateQuery?: string
): SpriteAnimClip | null {
  if (!asset || !Array.isArray(asset.animStates) || asset.animStates.length === 0) {
    return null;
  }
  const q = (stateQuery ?? '').trim().toLowerCase();
  if (!q) {
    return (
      asset.animStates.find((s) => s.id.toLowerCase() === 'idle' || s.name.toLowerCase() === 'idle') ??
      asset.animStates[0]
    );
  }
  const slug = normalizeAnimStateSlug(q);
  return (
    asset.animStates.find(
      (s) =>
        s.id.toLowerCase() === q ||
        s.name.toLowerCase() === q ||
        s.id.toLowerCase() === slug ||
        normalizeAnimStateSlug(s.name) === slug
    ) ?? null
  );
}

export type SerializedProjectAsset = Omit<ProjectAsset, 'frames'> & {
  frameStacks?: Array<{ layers: SavedPaintLayer[] }>;
};

export function serializeSingleAsset<T extends ProjectAsset>(
  asset: T
): Omit<T, 'frames'> & { frameStacks?: Array<{ layers: SavedPaintLayer[] }> } {
  const { frames, ...rest } = asset;
  if (Array.isArray(frames) && frames.length > 0) {
    return {
      ...rest,
      frameStacks: frames.slice(0, MAX_SPRITE_FRAMES).map((layers) => ({ layers })),
    };
  }
  return rest;
}

export function deserializeSingleAssetRaw(entry: unknown): unknown {
  if (!entry || typeof entry !== 'object') return entry;
  const rec = entry as Record<string, unknown>;
  if (Array.isArray(rec.frameStacks) && rec.frameStacks.length > 0 && !Array.isArray(rec.frames)) {
    const frames = rec.frameStacks
      .map((fs) => (fs && typeof fs === 'object' ? (fs as Record<string, unknown>).layers : null))
      .filter((layers): layers is SavedPaintLayer[] => Array.isArray(layers));
    const { frameStacks: _ignored, ...rest } = rec;
    return frames.length > 0 ? { ...rest, frames } : rest;
  }
  return entry;
}

/**
 * Converts ProjectAsset[] into flat-safe maps (wrapping nested `frames` layer arrays
 * inside `{ layers }` frameStacks objects for compact JSON/snapshot storage).
 */
export function serializeProjectAssetsForBundle(assets: ProjectAsset[]): SerializedProjectAsset[] {
  return assets.map((asset) => serializeSingleAsset(asset));
}

/**
 * Restores `frameStacks` maps back into `ProjectAsset.frames` arrays.
 */
export function deserializeProjectAssets(raw: unknown): ProjectAsset[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const expanded = raw.map((entry) => deserializeSingleAssetRaw(entry));
  return sanitizeProjectAssets(expanded);
}

/** Extract composite flat pixel array & size from a Sprite ProjectAsset for Stage application. */
export function extractSpriteFromAsset(asset: ProjectAsset): {
  size: SpriteSize;
  pixels: number[];
  layers: SavedPaintLayer[];
} {
  const srcW = Math.max(2, Math.min(640, Math.round(asset.width ?? 16)));
  const srcH = Math.max(2, Math.min(640, Math.round(asset.height ?? srcW)));
  const size = normalizeSpriteSize(Math.max(srcW, srcH), 16);
  const savedLayers =
    asset.layers && asset.layers.length > 0
      ? asset.layers
      : [
          {
            id: 'layer-1',
            name: asset.name.slice(0, 32) || 'Layer 1',
            visible: true,
            pixelsRle: `-1:${srcW * srcH}`,
          },
        ];
  const paintLayers = deserializePaintLayers(savedLayers, srcW, srcH);
  const flat = compositeLayersToBuffer(paintLayers, srcW, srcH);
  const normalized =
    srcW === size && srcH === size ? flat : resampleBuffer(flat, srcW, srcH, size, size);
  return {
    size,
    pixels: toNumberArray(normalized),
    layers:
      srcW === size && srcH === size
        ? savedLayers.map((l) => ({ ...l }))
        : [
            {
              id: 'layer-1',
              name: asset.name.slice(0, 32) || 'Layer 1',
              visible: true,
              pixelsRle: serializePaintLayers(
                [{ id: 'layer-1', name: 'Layer 1', visible: true, pixels: normalized }],
                size,
                size
              )[0].pixelsRle,
            },
          ],
  };
}
