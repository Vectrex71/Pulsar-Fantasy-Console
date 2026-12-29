import type { DesktopFolder, FolderColor, LibraryAsset } from '../types/craft';
import {
  arrayBufferToModDataUrl,
  isModMusicAsset,
} from './tracker/modAssetUtils';
import { MAX_MOD_DATA_URL_LEN } from './sfxSynth';

export const SYSTEM_ASSETS_ROOT_ID = 'sys-assets';
export const SYSTEM_ASSETS_MUSIC_ID = 'sys-assets-music';
export const SYSTEM_ASSETS_BLOCKS_ID = 'sys-assets-blocks';
export const SYSTEM_ASSETS_WALLPAPER_ID = 'sys-assets-wallpaper';
export const BUNDLED_SPACE_DEBRIS_ID = 'lib-sys-space-debris-mod';
export const BUNDLED_SPACE_DEBRIS_URL = '/space_debris.mod';
export const BUNDLED_SPACE_DEBRIS_NAME = 'SPACE DEBRIS.MOD';
export const BUNDLED_RUNNER_BLOCKS_ID = 'lib-sys-runner-blocks';
export const BUNDLED_RUNNER_BLOCKS_NAME = 'Pixel Runner Logic';

export interface BundledWallpaperSpec {
  id: string;
  name: string;
  url: string;
}

export const BUNDLED_WALLPAPER_VERSION = '2';

export const BUNDLED_WALLPAPERS: readonly BundledWallpaperSpec[] = [
  {
    id: 'lib-sys-wallpaper-01',
    name: 'PULSAR ROBOT WALLPAPER 01',
    url: `/Pulsar%20Robot%20Wallpaper%2001.jpg?v=${BUNDLED_WALLPAPER_VERSION}`,
  },
  {
    id: 'lib-sys-wallpaper-02',
    name: 'PULSAR ROBOT WALLPAPER 02',
    url: `/Pulsar%20Robot%20Wallpaper%2002.jpg?v=${BUNDLED_WALLPAPER_VERSION}`,
  },
  {
    id: 'lib-sys-wallpaper-03',
    name: 'PULSAR ROBOT WALLPAPER 03',
    url: `/Pulsar%20Robot%20Wallpaper%2003.jpg?v=${BUNDLED_WALLPAPER_VERSION}`,
  },
  {
    id: 'lib-sys-wallpaper-04',
    name: 'PULSAR ROBOT WALLPAPER 04',
    url: `/Pulsar%20Robot%20Wallpaper%2004.jpg?v=${BUNDLED_WALLPAPER_VERSION}`,
  },
  {
    id: 'lib-sys-wallpaper-05',
    name: 'PULSAR ROBOT WALLPAPER 05',
    url: `/Pulsar%20Robot%20Wallpaper%2005.jpg?v=${BUNDLED_WALLPAPER_VERSION}`,
  },
];

export const DEFAULT_BUNDLED_WALLPAPER_URL = BUNDLED_WALLPAPERS[2].url;

const BUNDLED_WALLPAPER_BASE_URL_MAP = new Map<string, string>(
  BUNDLED_WALLPAPERS.map((wp) => [wp.url.split('?')[0].toLowerCase(), wp.url])
);

export function upgradeBundledWallpaperUrl(url: string | undefined): string | undefined {
  if (!url || !url.startsWith('/')) return url;
  const basePath = url.split('?')[0].toLowerCase();
  return BUNDLED_WALLPAPER_BASE_URL_MAP.get(basePath) ?? url;
}

interface SystemFolderSpec {
  id: string;
  name: string;
  color: FolderColor;
  parentPath: '/system' | `/folders/${string}`;
}

export const SYSTEM_ASSET_FOLDER_SPECS: readonly SystemFolderSpec[] = [
  { id: SYSTEM_ASSETS_ROOT_ID, name: 'ASSETS', color: 'yellow', parentPath: '/system' },
  { id: SYSTEM_ASSETS_MUSIC_ID, name: 'MUSIC', color: 'violet', parentPath: `/folders/${SYSTEM_ASSETS_ROOT_ID}` },
  { id: 'sys-assets-soundfx', name: 'SoundFX', color: 'red', parentPath: `/folders/${SYSTEM_ASSETS_ROOT_ID}` },
  { id: SYSTEM_ASSETS_BLOCKS_ID, name: 'Blocks', color: 'blue', parentPath: `/folders/${SYSTEM_ASSETS_ROOT_ID}` },
  { id: 'sys-assets-sprites', name: 'Sprites', color: 'green', parentPath: `/folders/${SYSTEM_ASSETS_ROOT_ID}` },
  { id: 'sys-assets-backdrops', name: 'Backdrops', color: 'blue', parentPath: `/folders/${SYSTEM_ASSETS_ROOT_ID}` },
  { id: SYSTEM_ASSETS_WALLPAPER_ID, name: 'Wallpaper', color: 'blue', parentPath: `/folders/${SYSTEM_ASSETS_ROOT_ID}` },
  { id: 'sys-assets-tiles', name: 'Tiles', color: 'green', parentPath: `/folders/${SYSTEM_ASSETS_ROOT_ID}` },
  { id: 'sys-assets-fonts', name: 'Fonts', color: 'yellow', parentPath: `/folders/${SYSTEM_ASSETS_ROOT_ID}` },
  { id: 'sys-assets-text', name: 'Text', color: 'blue', parentPath: `/folders/${SYSTEM_ASSETS_ROOT_ID}` },
  { id: 'sys-assets-samples', name: 'Samples', color: 'red', parentPath: `/folders/${SYSTEM_ASSETS_ROOT_ID}` },
];

const SYSTEM_ASSET_FOLDER_ID_SET = new Set(SYSTEM_ASSET_FOLDER_SPECS.map((s) => s.id));

export function isSystemAssetFolderId(id: string): boolean {
  return SYSTEM_ASSET_FOLDER_ID_SET.has(id);
}

/**
 * Returns true if a PULSAR library asset belongs to the Wallpaper folder
 * or carries a raw uploaded image data URL (wrong resolution for Paint/Assets).
 */
export function isWallpaperLibraryAsset(
  asset: Pick<LibraryAsset, 'folderId' | 'imageDataUrl'> | null | undefined
): boolean {
  if (!asset) return false;
  return asset.folderId === SYSTEM_ASSETS_WALLPAPER_ID || Boolean(asset.imageDataUrl);
}

/**
 * Ensures the built-in SYSTEM / ASSETS folder hierarchy exists without overwriting
 * user-created folders or items inside them.
 */
export function ensureSystemAssetFolders(folders: DesktopFolder[]): DesktopFolder[] {
  const byId = new Map<string, DesktopFolder>();
  for (const f of folders) {
    byId.set(f.id, f);
  }

  const missing: DesktopFolder[] = [];
  for (const spec of SYSTEM_ASSET_FOLDER_SPECS) {
    const existing = byId.get(spec.id);
    if (!existing) {
      missing.push({
        id: spec.id,
        name: spec.name,
        color: spec.color,
        parentPath: spec.parentPath,
        itemIds: [],
      });
    } else {
      const needsPathFix = existing.parentPath !== spec.parentPath;
      const needsFontsCaseFix = spec.id === 'sys-assets-fonts' && existing.name === 'FONTS';
      if (needsPathFix || needsFontsCaseFix) {
        byId.set(spec.id, {
          ...existing,
          parentPath: spec.parentPath,
          ...(needsFontsCaseFix ? { name: spec.name } : {}),
        });
      }
    }
  }

  if (missing.length === 0) {
    return folders.map((f) => byId.get(f.id) ?? f);
  }

  const existingUpdated = folders.map((f) => byId.get(f.id) ?? f);
  return [...missing, ...existingUpdated];
}

/**
 * Lazily fetches the bundled public/space_debris.mod once and seeds it into
 * SYSTEM / ASSETS / MUSIC so it persists in IndexedDB and syncs to DH0:.
 */
export async function seedBundledSpaceDebrisMod(
  existingAssets: LibraryAsset[]
): Promise<LibraryAsset | null> {
  const already = existingAssets.find((a) => a.id === BUNDLED_SPACE_DEBRIS_ID);
  if (already && isModMusicAsset(already) && already.folderId === SYSTEM_ASSETS_MUSIC_ID) {
    return null;
  }

  if (typeof fetch !== 'function') return null;

  try {
    const resp = await fetch(BUNDLED_SPACE_DEBRIS_URL);
    if (!resp.ok) return null;
    const buf = await resp.arrayBuffer();
    if (buf.byteLength < 600) return null;
    const dataUrl = arrayBufferToModDataUrl(buf);
    if (!dataUrl || dataUrl.length > MAX_MOD_DATA_URL_LEN) return null;

    return {
      id: BUNDLED_SPACE_DEBRIS_ID,
      kind: 'music',
      name: BUNDLED_SPACE_DEBRIS_NAME,
      folderId: SYSTEM_ASSETS_MUSIC_ID,
      bpm: 125,
      audioDataUrl: dataUrl,
      updatedAtMs: Date.now(),
    };
  } catch {
    return null;
  }
}

/**
 * Seeds the Pixel Runner demo Blockly script into SYSTEM / ASSETS / Blocks once
 * so users can inspect, drag, copy, or reuse it across projects.
 */
export async function seedBundledRunnerBlocksAsset(
  existingAssets: LibraryAsset[]
): Promise<LibraryAsset | null> {
  const already = existingAssets.find((a) => a.id === BUNDLED_RUNNER_BLOCKS_ID);
  if (already && already.blocklyJson) {
    return null;
  }

  try {
    const { STARTER_BLOCKLY_JSON } = await import('./starterDemo');
    return {
      id: BUNDLED_RUNNER_BLOCKS_ID,
      kind: 'code',
      name: BUNDLED_RUNNER_BLOCKS_NAME,
      folderId: SYSTEM_ASSETS_BLOCKS_ID,
      blocklyJson: STARTER_BLOCKLY_JSON,
      stageConfig: {
        bgColorIndex: 0,
        copperEnabled: false,
        spriteSpeed: 4,
        bounceEnabled: false,
        ehbShadows: false,
      },
      updatedAtMs: Date.now(),
    };
  } catch {
    return null;
  }
}

/**
 * Seeds the 5 bundled PULSAR robot wallpapers into SYSTEM / ASSETS / Wallpaper
 * without duplicating entries the user already imported with the same name.
 */
export function seedBundledWallpapers(existingAssets: LibraryAsset[]): LibraryAsset[] {
  const existingById = new Map(existingAssets.map((a) => [a.id, a]));
  const existingWallpaperNames = new Set(
    existingAssets
      .filter((a) => a.folderId === SYSTEM_ASSETS_WALLPAPER_ID)
      .map((a) => a.name.trim().toLowerCase())
  );

  const now = Date.now();
  const seeded: LibraryAsset[] = [];

  BUNDLED_WALLPAPERS.forEach((spec, idx) => {
    const existing = existingById.get(spec.id);
    if (existing) {
      if (existing.imageDataUrl !== spec.url) {
        seeded.push({
          ...existing,
          name: spec.name,
          folderId: SYSTEM_ASSETS_WALLPAPER_ID,
          imageDataUrl: spec.url,
          updatedAtMs: now - idx,
        });
      }
      return;
    }
    if (existingWallpaperNames.has(spec.name.toLowerCase())) {
      return;
    }
    seeded.push({
      id: spec.id,
      kind: 'backdrop',
      name: spec.name,
      folderId: SYSTEM_ASSETS_WALLPAPER_ID,
      imageDataUrl: spec.url,
      updatedAtMs: now - idx,
    });
  });

  return seeded;
}
