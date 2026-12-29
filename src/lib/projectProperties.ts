import {
  VALID_CARTRIDGE_COLORS,
  type CartridgeProjectConfig,
  type CartridgeShellColor,
  type SceneParallaxLayer,
} from '../types/craft';
import { clampUtf8Bytes } from './utf8Bytes';
import { pulsarIdbStore } from './indexedDbStore';

export const MIN_STAGE_W = 160;
export const MAX_STAGE_W = 640;
export const MIN_STAGE_H = 120;
export const MAX_STAGE_H = 360;
export const DEFAULT_STAGE_W = 320;
export const DEFAULT_STAGE_H = 180;
export const MAX_PROJECT_SCREENSHOTS = 6;
export const MAX_PROJECT_SCENES = 64;
export const MAX_PARALLAX_LAYERS = 4;
export const MAX_COVER_DATA_URL_LEN = 32768;
export const DEFAULT_SCENE_ID = 'scene_1';

export interface ProjectScene {
  id: string;
  name: string;
  bgColorIndex: number;
  backdropAssetId?: string;
  parallaxX?: number;
  parallaxY?: number;
  parallaxLayers?: SceneParallaxLayer[];
}

export function sanitizeParallaxLayers(raw: unknown): SceneParallaxLayer[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const out: SceneParallaxLayer[] = [];
  for (let i = 0; i < raw.length && out.length < MAX_PARALLAX_LAYERS; i += 1) {
    const entry = raw[i] as Record<string, unknown> | null;
    if (!entry || typeof entry !== 'object') continue;
    const assetId =
      typeof entry.assetId === 'string' &&
      /^[a-zA-Z0-9_-]{1,64}$/.test(entry.assetId.trim())
        ? entry.assetId.trim()
        : '';
    if (!assetId) continue;
    const px =
      typeof entry.parallaxX === 'number' && Number.isFinite(entry.parallaxX)
        ? Math.max(0, Math.min(200, Math.trunc(entry.parallaxX)))
        : 0;
    const py =
      typeof entry.parallaxY === 'number' && Number.isFinite(entry.parallaxY)
        ? Math.max(0, Math.min(200, Math.trunc(entry.parallaxY)))
        : 0;
    const driftX =
      typeof entry.driftX === 'number' && Number.isFinite(entry.driftX) && entry.driftX !== 0
        ? Math.max(-120, Math.min(120, Math.round(entry.driftX * 10) / 10))
        : undefined;
    out.push({
      assetId,
      parallaxX: px,
      parallaxY: py,
      ...(driftX !== undefined ? { driftX } : {}),
    });
  }
  return out.length > 0 ? out : undefined;
}

export interface ProjectScreenshot {
  id: string;
  dataUrl: string;
  label: string;
  capturedAtMs: number;
}

export interface ProjectProperties {
  stageWidth: number;
  stageHeight: number;
  stageGrid: boolean;
  coderName: string;
  version: string;
  credits: string;
  description: string;
  cartridgeColor?: CartridgeShellColor;
  iconDataUrl?: string;
  iconSpriteAssetId?: string;
  screenshots: ProjectScreenshot[];
  scenes: ProjectScene[];
  activeSceneId: string;
  startSceneId: string;
}

export interface StageResolutionPreset {
  id: string;
  modeCode?: string;
  label: string;
  tier: string;
  width: number;
  height: number;
  ratio: string;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a)) || 1;
  let y = Math.abs(Math.trunc(b)) || 1;
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

export function formatStageAspectRatio(width: number, height: number): string {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const g = gcd(w, h);
  const rw = w / g;
  const rh = h / g;
  if (rw === 1 && rh === 1) return '1:1';
  if (rw === 4 && rh === 3) return '4:3';
  if (rw === 16 && rh === 9) return '16:9';
  if (rw === 16 && rh === 10) return '16:10';
  if (rw === 9 && rh === 16) return '9:16';

  const r = w / h;
  if (Math.abs(r - 4 / 3) <= 0.035) return '~4:3';
  if (Math.abs(r - 16 / 9) <= 0.045) return '~16:9';
  if (Math.abs(r - 16 / 10) <= 0.035) return '~16:10';
  if (Math.abs(r - 9 / 16) <= 0.03) return '~9:16';
  if (Math.abs(r - 3 / 4) <= 0.03) return '~3:4';

  if (rw <= 16 && rh <= 16) return `${rw}:${rh}`;
  return r >= 1 ? `${r.toFixed(2).replace(/\.?0+$/, '')}:1` : `1:${(1 / r).toFixed(2).replace(/\.?0+$/, '')}`;
}

export function formatStageTileCount(
  width: number,
  height: number,
  tileSize: number = 16
): string {
  const safeTile = Math.max(4, tileSize || 16);
  const fmt = (px: number) => {
    const count = px / safeTile;
    return Number.isInteger(count) ? String(count) : count.toFixed(1).replace(/\.0$/, '');
  };
  return `${fmt(width)}×${fmt(height)} Tiles`;
}

export const STAGE_RESOLUTION_PRESETS: StageResolutionPreset[] = [
  { id: '320x180', modeCode: 'MODE 0', label: '320×180', tier: 'Default 16:9', width: 320, height: 180, ratio: '16:9' },
  { id: '240x180', modeCode: 'MODE 1', label: '240×180', tier: 'Retro 4:3', width: 240, height: 180, ratio: '4:3' },
  { id: '320x240', modeCode: 'MODE 2', label: '320×240', tier: 'Arcade 4:3', width: 320, height: 240, ratio: '4:3' },
  { id: '480x270', modeCode: 'MODE 3', label: '480×270', tier: 'Hi-Res 16:9', width: 480, height: 270, ratio: '16:9' },
];

const STORAGE_PREFIX = 'pulsar_project_props_v1_';

export function createDefaultScene(index = 1, name?: string, bgColorIndex = 0): ProjectScene {
  return {
    id: index === 1 ? DEFAULT_SCENE_ID : `scene_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: name?.trim() || `Scene ${index}`,
    bgColorIndex,
  };
}

export function clampStageResolution(
  width: number,
  height: number
): { stageWidth: number; stageHeight: number } {
  const safeW = Number.isFinite(width) ? Math.round(width) : DEFAULT_STAGE_W;
  const safeH = Number.isFinite(height) ? Math.round(height) : DEFAULT_STAGE_H;
  return {
    stageWidth: Math.max(MIN_STAGE_W, Math.min(MAX_STAGE_W, safeW)),
    stageHeight: Math.max(MIN_STAGE_H, Math.min(MAX_STAGE_H, safeH)),
  };
}

export function getDefaultProjectProperties(): ProjectProperties {
  const firstScene = createDefaultScene(1, 'Scene 1', 0);
  return {
    stageWidth: DEFAULT_STAGE_W,
    stageHeight: DEFAULT_STAGE_H,
    stageGrid: false,
    coderName: '',
    version: '0.1.0',
    credits: '',
    description: '',
    screenshots: [],
    scenes: [firstScene],
    activeSceneId: firstScene.id,
    startSceneId: firstScene.id,
  };
}

export function sanitizeProjectProperties(
  raw: Partial<ProjectProperties> | null | undefined
): ProjectProperties {
  const def = getDefaultProjectProperties();
  if (!raw || typeof raw !== 'object') return def;

  const { stageWidth, stageHeight } = clampStageResolution(
    typeof raw.stageWidth === 'number' ? raw.stageWidth : def.stageWidth,
    typeof raw.stageHeight === 'number' ? raw.stageHeight : def.stageHeight
  );

  const screenshots: ProjectScreenshot[] = Array.isArray(raw.screenshots)
    ? raw.screenshots
        .filter(
          (s): s is ProjectScreenshot =>
            Boolean(s) &&
            typeof s === 'object' &&
            typeof s.id === 'string' &&
            typeof s.dataUrl === 'string' &&
            s.dataUrl.startsWith('data:image/')
        )
        .slice(0, MAX_PROJECT_SCREENSHOTS)
        .map((s) => ({
          id: s.id.slice(0, 64),
          dataUrl: s.dataUrl,
          label: typeof s.label === 'string' ? s.label.trim().slice(0, 48) || 'Screenshot' : 'Screenshot',
          capturedAtMs:
            typeof s.capturedAtMs === 'number' && Number.isFinite(s.capturedAtMs)
              ? Math.trunc(s.capturedAtMs)
              : Date.now(),
        }))
    : [];

  const seenSceneIds = new Set<string>();
  const rawScenes: ProjectScene[] = Array.isArray(raw.scenes)
    ? raw.scenes
        .filter(
          (sc): sc is ProjectScene =>
            Boolean(sc) &&
            typeof sc === 'object' &&
            typeof sc.id === 'string' &&
            /^[a-zA-Z0-9_-]{1,48}$/.test(sc.id.trim())
        )
        .slice(0, MAX_PROJECT_SCENES)
        .reduce<ProjectScene[]>((acc, sc, idx) => {
          const cleanId = sc.id.trim().slice(0, 48);
          if (seenSceneIds.has(cleanId)) return acc;
          seenSceneIds.add(cleanId);
          const px =
            typeof sc.parallaxX === 'number' && Number.isFinite(sc.parallaxX)
              ? Math.max(0, Math.min(200, Math.trunc(sc.parallaxX)))
              : undefined;
          const py =
            typeof sc.parallaxY === 'number' && Number.isFinite(sc.parallaxY)
              ? Math.max(0, Math.min(200, Math.trunc(sc.parallaxY)))
              : undefined;
          const backdropAssetId =
            typeof sc.backdropAssetId === 'string' &&
            /^[a-zA-Z0-9_-]{1,64}$/.test(sc.backdropAssetId.trim())
              ? sc.backdropAssetId.trim()
              : undefined;
          const parallaxLayers = sanitizeParallaxLayers(sc.parallaxLayers);
          acc.push({
            id: cleanId,
            name:
              typeof sc.name === 'string' && sc.name.trim().length > 0
                ? clampUtf8Bytes(sc.name.trim(), 32) || `Scene ${idx + 1}`
                : `Scene ${idx + 1}`,
            bgColorIndex:
              typeof sc.bgColorIndex === 'number' && Number.isFinite(sc.bgColorIndex)
                ? Math.max(0, Math.min(63, Math.trunc(sc.bgColorIndex)))
                : 0,
            ...(backdropAssetId ? { backdropAssetId } : {}),
            ...(typeof px === 'number' && px !== 0 ? { parallaxX: px } : {}),
            ...(typeof py === 'number' && py !== 0 ? { parallaxY: py } : {}),
            ...(parallaxLayers ? { parallaxLayers } : {}),
          });
          return acc;
        }, [])
    : [];

  const scenes = rawScenes.length > 0 ? rawScenes : def.scenes;
  const activeSceneId =
    typeof raw.activeSceneId === 'string' && scenes.some((s) => s.id === raw.activeSceneId)
      ? raw.activeSceneId
      : scenes[0].id;
  const startSceneId =
    typeof raw.startSceneId === 'string' && scenes.some((s) => s.id === raw.startSceneId)
      ? raw.startSceneId
      : scenes[0].id;

  const cartridgeColor =
    typeof raw.cartridgeColor === 'string' &&
    VALID_CARTRIDGE_COLORS.includes(raw.cartridgeColor as CartridgeShellColor)
      ? (raw.cartridgeColor as CartridgeShellColor)
      : undefined;

  const cleanVersion =
    typeof raw.version === 'string' && raw.version.trim().length > 0
      ? clampUtf8Bytes(raw.version.trim(), 24) || def.version
      : def.version;

  return {
    stageWidth,
    stageHeight,
    stageGrid: typeof raw.stageGrid === 'boolean' ? raw.stageGrid : def.stageGrid,
    coderName: typeof raw.coderName === 'string' ? clampUtf8Bytes(raw.coderName, 64) : '',
    version: cleanVersion,
    credits: typeof raw.credits === 'string' ? clampUtf8Bytes(raw.credits, 120) : '',
    description: typeof raw.description === 'string' ? clampUtf8Bytes(raw.description, 600) : '',
    ...(cartridgeColor ? { cartridgeColor } : {}),
    ...(typeof raw.iconDataUrl === 'string' &&
    raw.iconDataUrl.length <= MAX_COVER_DATA_URL_LEN &&
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(raw.iconDataUrl)
      ? { iconDataUrl: raw.iconDataUrl }
      : {}),
    ...(typeof raw.iconSpriteAssetId === 'string' &&
    /^[a-zA-Z0-9_-]{1,64}$/.test(raw.iconSpriteAssetId.trim())
      ? { iconSpriteAssetId: raw.iconSpriteAssetId.trim() }
      : {}),
    screenshots,
    scenes,
    activeSceneId,
    startSceneId,
  };
}

export function loadProjectProperties(cartridgeId: string): ProjectProperties {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${cartridgeId}`);
    if (!raw) return getDefaultProjectProperties();
    return sanitizeProjectProperties(JSON.parse(raw) as Partial<ProjectProperties>);
  } catch {
    return getDefaultProjectProperties();
  }
}

export async function hydrateProjectPropertiesFromIdb(
  cartridgeId: string
): Promise<ProjectProperties | null> {
  const fromIdb = await pulsarIdbStore.loadProjectProps(cartridgeId);
  if (!fromIdb) return null;
  return sanitizeProjectProperties(fromIdb);
}

export function saveProjectProperties(cartridgeId: string, props: ProjectProperties): void {
  const clean = sanitizeProjectProperties(props);
  void pulsarIdbStore.saveProjectProps(cartridgeId, clean);
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${cartridgeId}`, JSON.stringify(clean));
  } catch (error) {
    // If localStorage hits 5MB quota due to screenshots/covers, keep lightweight metadata in localStorage;
    // full props + screenshots + cover remain safely stored in IndexedDB.
    try {
      const lite: ProjectProperties = {
        ...clean,
        screenshots: [],
      };
      window.localStorage.setItem(`${STORAGE_PREFIX}${cartridgeId}`, JSON.stringify(lite));
    } catch {
      console.warn('PULSAR localStorage project properties cache skipped (IndexedDB active):', error);
    }
  }
}

/**
 * Downscales an uploaded image file cleanly via an offscreen canvas so icons (64×64)
 * and screenshots (max 640×360) stay crisp and lightweight inside browser storage.
 */
export function resizeImageFileToDataUrl(
  file: File,
  maxW: number,
  maxH: number,
  mime: 'image/png' | 'image/jpeg' = 'image/png',
  quality = 0.88
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Empty image data.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const scale = Math.min(1, maxW / Math.max(1, img.width), maxH / Math.max(1, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.imageSmoothingEnabled = img.width > 64;
        ctx.drawImage(img, 0, 0, targetW, targetH);
        let outUrl = canvas.toDataURL(mime, quality);
        if (mime === 'image/png' && outUrl.length > MAX_COVER_DATA_URL_LEN) {
          const webpUrl = canvas.toDataURL('image/webp', 0.85);
          if (webpUrl.startsWith('data:image/webp') && webpUrl.length <= MAX_COVER_DATA_URL_LEN) {
            outUrl = webpUrl;
          } else {
            outUrl = canvas.toDataURL('image/jpeg', 0.82);
          }
        }
        resolve(outUrl);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export function extractProjectConfig(
  props: ProjectProperties
): CartridgeProjectConfig {
  const clean = sanitizeProjectProperties(props);
  return {
    stageWidth: clean.stageWidth,
    stageHeight: clean.stageHeight,
    stageGrid: clean.stageGrid,
    coderName: clean.coderName,
    version: clean.version,
    credits: clean.credits,
    description: clean.description,
    ...(clean.cartridgeColor ? { cartridgeColor: clean.cartridgeColor } : {}),
    ...(clean.iconDataUrl ? { iconDataUrl: clean.iconDataUrl } : {}),
    ...(clean.iconSpriteAssetId ? { iconSpriteAssetId: clean.iconSpriteAssetId } : {}),
    scenes: clean.scenes.map((s) => ({
      id: s.id,
      name: s.name,
      bgColorIndex: s.bgColorIndex,
      ...(s.backdropAssetId ? { backdropAssetId: s.backdropAssetId } : {}),
      ...(typeof s.parallaxX === 'number' && s.parallaxX !== 0 ? { parallaxX: s.parallaxX } : {}),
      ...(typeof s.parallaxY === 'number' && s.parallaxY !== 0 ? { parallaxY: s.parallaxY } : {}),
      ...(s.parallaxLayers && s.parallaxLayers.length > 0 ? { parallaxLayers: s.parallaxLayers } : {}),
    })),
    activeSceneId: clean.activeSceneId,
    startSceneId: clean.startSceneId,
  };
}

export function mergeProjectConfigIntoProps(
  localProps: ProjectProperties,
  config: CartridgeProjectConfig | undefined
): ProjectProperties {
  if (!config) return sanitizeProjectProperties(localProps);
  return sanitizeProjectProperties({
    ...localProps,
    stageWidth: config.stageWidth,
    stageHeight: config.stageHeight,
    stageGrid: config.stageGrid,
    coderName: config.coderName,
    version: config.version,
    credits: config.credits,
    description: config.description,
    cartridgeColor: config.cartridgeColor,
    iconDataUrl: config.iconDataUrl,
    iconSpriteAssetId: config.iconSpriteAssetId,
    scenes: config.scenes,
    activeSceneId: config.activeSceneId,
    startSceneId: config.startSceneId,
  });
}

