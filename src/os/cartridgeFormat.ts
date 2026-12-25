// Official PULSAR Cartridge v1 Specification (.pulsar.json)
// Compact, versioned, 100% portable format shared by PULSAR, Cloud Sync,
// Standalone Offline HTML5 WebApps, and Offline PWA / Steam-ready Bundles.

import {
  normalizeSpriteSize,
  type CartridgeBackdrop,
  type CartridgeProjectConfig,
  type CraftCartridge,
  type ProjectAsset,
  type SavedPaintLayer,
  type SceneTilemap,
  type SpriteSize,
  type StageConfig,
} from '../types/craft';
import { sanitizeBackdrop, sanitizeSavedLayers } from '../lib/layerCodec';
import { sanitizeProjectAssets } from '../lib/projectAssets';
import {
  sanitizeBlocklyWorkspaces,
  sanitizeProjectConfig,
  sanitizeTilemaps,
} from '../lib/tilemapCodec';
import { CRAFT_TARGET_FPS } from './hardwareClock';
import { CRAFT_SCREEN_H, CRAFT_SCREEN_W } from './hardwareDisplay';

export const CRAFT_CARTRIDGE_FORMAT = 'pulsar-cartridge' as const;
export const CRAFT_CARTRIDGE_VERSION = 1 as const;

export interface CraftCartridgeFileV1 {
  format: typeof CRAFT_CARTRIDGE_FORMAT;
  version: typeof CRAFT_CARTRIDGE_VERSION;
  hardware: {
    width: number;
    height: number;
    fps: number;
    palette: 'pulsar-ehb-64';
  };
  meta: {
    id: string;
    title: string;
    author: string;
    exportedAt: string;
  };
  sprite: {
    size: SpriteSize;
    /** Compact Run-Length Encoded pixel stream ("value:count,...") keeping cartridge files tiny */
    rle: string;
    /** Optional editable sprite layer stack */
    layers?: SavedPaintLayer[];
  };
  /** Optional multi-layer stage backdrop (up to 640×360, up to 8 editable layers) */
  backdrop?: CartridgeBackdrop;
  /** Project Asset Container entries */
  assets?: ProjectAsset[];
  /** Synced Project Properties, resolution & multi-scene metadata */
  projectConfig?: CartridgeProjectConfig;
  /** Per-scene Blockly JSON workspaces keyed by sceneId */
  blocklyWorkspaces?: Record<string, string>;
  /** Per-scene 16x16 RLE tilemaps keyed by sceneId */
  tilemaps?: Record<string, SceneTilemap>;
  copperStops: number[];
  stageConfig: StageConfig;
}

/**
 * Compact Run-Length Encoder for EHB-64 pixel arrays (-1 = transparent, 0..63 = palette index).
 * Keeps sprite sheets & tilemaps lightweight for cartridges and GitHub Store disks.
 */
export function encodePixelsRle(pixels: number[]): string {
  if (pixels.length === 0) return '';
  const parts: string[] = [];
  let current = pixels[0];
  let count = 1;
  for (let i = 1; i < pixels.length; i++) {
    if (pixels[i] === current) {
      count += 1;
    } else {
      parts.push(count > 1 ? `${current}:${count}` : `${current}`);
      current = pixels[i];
      count = 1;
    }
  }
  parts.push(count > 1 ? `${current}:${count}` : `${current}`);
  return parts.join(',');
}

/** Decodes an RLE pixel stream back to a bounded EHB-64 pixel array. */
export function decodePixelsRle(rle: string, expectedLength: number): number[] {
  const out: number[] = [];
  if (typeof rle === 'string' && rle.trim().length > 0) {
    const tokens = rle.split(',');
    for (const token of tokens) {
      if (out.length >= expectedLength) break;
      const [valStr, countStr] = token.split(':');
      const rawVal = Number(valStr);
      const val = Number.isInteger(rawVal) && rawVal >= -1 && rawVal <= 63 ? rawVal : -1;
      const rawCount = countStr ? Number(countStr) : 1;
      const count = Number.isInteger(rawCount) && rawCount > 0 ? Math.min(rawCount, expectedLength - out.length) : 1;
      for (let i = 0; i < count; i++) {
        out.push(val);
      }
    }
  }
  while (out.length < expectedLength) out.push(-1);
  return out.slice(0, expectedLength);
}

export function serializeCartridgeV1(
  cartridge: CraftCartridge,
  copperStops: number[],
  authorName = 'PULSAR 16 Creator'
): CraftCartridgeFileV1 {
  return {
    format: CRAFT_CARTRIDGE_FORMAT,
    version: CRAFT_CARTRIDGE_VERSION,
    hardware: {
      width: CRAFT_SCREEN_W,
      height: CRAFT_SCREEN_H,
      fps: CRAFT_TARGET_FPS,
      palette: 'pulsar-ehb-64',
    },
    meta: {
      id: cartridge.id,
      title: cartridge.title.trim().slice(0, 64) || 'Untitled Disk',
      author: authorName.trim().slice(0, 48) || 'PULSAR 16 Creator',
      exportedAt: new Date().toISOString(),
    },
    sprite: {
      size: normalizeSpriteSize(cartridge.spriteSize, 16),
      rle: encodePixelsRle(cartridge.spritePixels),
      ...(cartridge.spriteLayers && cartridge.spriteLayers.length > 0
        ? { layers: cartridge.spriteLayers }
        : {}),
    },
    ...(cartridge.backdrop && cartridge.backdrop.layers.length > 0
      ? { backdrop: cartridge.backdrop }
      : {}),
    ...(cartridge.assets && cartridge.assets.length > 0
      ? { assets: cartridge.assets }
      : {}),
    ...(cartridge.projectConfig ? { projectConfig: cartridge.projectConfig } : {}),
    ...(cartridge.blocklyWorkspaces && Object.keys(cartridge.blocklyWorkspaces).length > 0
      ? { blocklyWorkspaces: cartridge.blocklyWorkspaces }
      : {}),
    ...(cartridge.tilemaps && Object.keys(cartridge.tilemaps).length > 0
      ? { tilemaps: cartridge.tilemaps }
      : {}),
    copperStops: copperStops.slice(0, 8),
    stageConfig: { ...cartridge.stageConfig },
  };
}

export function parseCartridgeImport(raw: unknown): {
  cartridge: CraftCartridge;
  copperStops?: number[];
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  // Format A: Official PULSAR Cartridge v1 (.pulsar.json)
  if (obj.format === CRAFT_CARTRIDGE_FORMAT && obj.version === 1) {
    const meta = (obj.meta ?? {}) as Record<string, unknown>;
    const sprite = (obj.sprite ?? {}) as Record<string, unknown>;
    const cfg = (obj.stageConfig ?? {}) as Partial<StageConfig>;
    const size = normalizeSpriteSize(sprite.size, 16);
    const pixels = decodePixelsRle(typeof sprite.rle === 'string' ? sprite.rle : '', size * size);
    const title = typeof meta.title === 'string' && meta.title.trim() ? meta.title.trim().slice(0, 64) : 'Imported Disk';
    const copperStops = Array.isArray(obj.copperStops)
      ? obj.copperStops.filter((n): n is number => typeof n === 'number' && n >= 0 && n <= 63)
      : undefined;

    const spriteLayers = sanitizeSavedLayers(sprite.layers);
    const backdrop = sanitizeBackdrop(obj.backdrop);
    const assets = sanitizeProjectAssets(obj.assets);
    const projectConfig = sanitizeProjectConfig(obj.projectConfig);
    const blocklyWorkspaces = sanitizeBlocklyWorkspaces(obj.blocklyWorkspaces);
    const tilemaps = sanitizeTilemaps(obj.tilemaps);

    return {
      cartridge: {
        id: typeof meta.id === 'string' ? meta.id : 'default-cartridge',
        title,
        spriteSize: size,
        spritePixels: pixels,
        ...(spriteLayers ? { spriteLayers } : {}),
        ...(backdrop ? { backdrop } : {}),
        ...(assets ? { assets } : {}),
        ...(projectConfig ? { projectConfig } : {}),
        ...(blocklyWorkspaces ? { blocklyWorkspaces } : {}),
        ...(tilemaps ? { tilemaps } : {}),
        stageConfig: {
          bgColorIndex: typeof cfg.bgColorIndex === 'number' ? cfg.bgColorIndex : 1,
          copperEnabled: typeof cfg.copperEnabled === 'boolean' ? cfg.copperEnabled : true,
          spriteSpeed: typeof cfg.spriteSpeed === 'number' ? Math.max(1, Math.min(10, cfg.spriteSpeed)) : 4,
          bounceEnabled: typeof cfg.bounceEnabled === 'boolean' ? cfg.bounceEnabled : true,
          ehbShadows: typeof cfg.ehbShadows === 'boolean' ? cfg.ehbShadows : true,
        },
        updatedAtMs: Date.now(),
      },
      copperStops: copperStops && copperStops.length >= 4 ? copperStops : undefined,
    };
  }

  // Format B: Legacy raw CraftCartridge JSON
  if (typeof obj.title === 'string' && Array.isArray(obj.spritePixels)) {
    const size = normalizeSpriteSize(obj.spriteSize, 16);
    const cfg = (obj.stageConfig ?? {}) as Partial<StageConfig>;
    const pixels = (obj.spritePixels as unknown[]).slice(0, size * size).map((v) =>
      typeof v === 'number' && Number.isInteger(v) && v >= -1 && v <= 63 ? v : -1
    );
    while (pixels.length < size * size) pixels.push(-1);
    const spriteLayers = sanitizeSavedLayers(obj.spriteLayers);
    const backdrop = sanitizeBackdrop(obj.backdrop);
    const assets = sanitizeProjectAssets(obj.assets);
    const projectConfig = sanitizeProjectConfig(obj.projectConfig);
    const blocklyWorkspaces = sanitizeBlocklyWorkspaces(obj.blocklyWorkspaces);
    const tilemaps = sanitizeTilemaps(obj.tilemaps);
    return {
      cartridge: {
        id: typeof obj.id === 'string' ? obj.id : 'default-cartridge',
        title: obj.title.trim().slice(0, 64) || 'Imported Disk',
        spriteSize: size,
        spritePixels: pixels,
        ...(spriteLayers ? { spriteLayers } : {}),
        ...(backdrop ? { backdrop } : {}),
        ...(assets ? { assets } : {}),
        ...(projectConfig ? { projectConfig } : {}),
        ...(blocklyWorkspaces ? { blocklyWorkspaces } : {}),
        ...(tilemaps ? { tilemaps } : {}),
        stageConfig: {
          bgColorIndex: typeof cfg.bgColorIndex === 'number' ? cfg.bgColorIndex : 1,
          copperEnabled: typeof cfg.copperEnabled === 'boolean' ? cfg.copperEnabled : true,
          spriteSpeed: typeof cfg.spriteSpeed === 'number' ? Math.max(1, Math.min(10, cfg.spriteSpeed)) : 4,
          bounceEnabled: typeof cfg.bounceEnabled === 'boolean' ? cfg.bounceEnabled : true,
          ehbShadows: typeof cfg.ehbShadows === 'boolean' ? cfg.ehbShadows : true,
        },
        updatedAtMs: Date.now(),
      },
    };
  }

  return null;
}

export function slugifyFilename(title: string): string {
  const clean = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || 'pulsar-cartridge';
}
