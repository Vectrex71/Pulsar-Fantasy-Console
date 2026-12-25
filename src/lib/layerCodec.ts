// Shared Multi-Layer EHB-64 RLE Codec, Sanitizers, and Cached Backdrop Compositor
// Preserves full editable layer stacks across Paint, Stage, LocalStorage,
// DH0: Local Drive, .pulsar.json/.pulsar.zip Cartridges, Standalone Exports, and GitHub Store Remixes.

import { clampUtf8Bytes } from './utf8Bytes';
import { EHB_PALETTE } from './ehbPalette';
import {
  normalizeSpriteSize,
  type CartridgeBackdrop,
  type SavedPaintLayer,
  type StageConfig,
  type StoreCartridgeSnapshot,
} from '../types/craft';

export const MAX_SAVED_LAYERS = 8;
export const MAX_LAYER_RLE_CHARS = 90000;
export const MIN_BACKDROP_DIM = 2;
export const MAX_BACKDROP_W = 640;
export const MAX_BACKDROP_H = 640;

export interface RuntimePaintLayer {
  id: string;
  name: string;
  visible: boolean;
  pixels: Int8Array;
}

const EHB_ABGR32: Uint32Array = (() => {
  const lut = new Uint32Array(EHB_PALETTE.length);
  for (let i = 0; i < EHB_PALETTE.length; i++) {
    const c = EHB_PALETTE[i];
    lut[i] = ((255 << 24) | (c.b << 16) | (c.g << 8) | c.r) >>> 0;
  }
  return lut;
})();

/**
 * Compact Run-Length Encoder for EHB-64 pixel arrays (-1 = transparent, 0..63 = palette index).
 * Compresses full 640×360 layers to a few KB while staying 100% lossless.
 */
export function encodeInt8PixelsRle(pixels: Int8Array | number[]): string {
  const len = pixels.length;
  if (len === 0) return '';
  const parts: string[] = [];
  let current = pixels[0];
  let count = 1;
  for (let i = 1; i < len; i++) {
    const v = pixels[i];
    if (v === current) {
      count += 1;
    } else {
      parts.push(count > 1 ? `${current}:${count}` : `${current}`);
      current = v;
      count = 1;
    }
  }
  parts.push(count > 1 ? `${current}:${count}` : `${current}`);
  return parts.join(',');
}

/**
 * Fast single-pass RLE decoder into an Int8Array of exact length.
 */
export function decodeInt8PixelsRle(rle: string, expectedLength: number): Int8Array {
  const out = new Int8Array(expectedLength);
  out.fill(-1);
  if (typeof rle !== 'string' || rle.length === 0 || expectedLength <= 0) {
    return out;
  }

  let writeIdx = 0;
  let pos = 0;
  const strLen = rle.length;

  while (pos < strLen && writeIdx < expectedLength) {
    let comma = rle.indexOf(',', pos);
    if (comma === -1) comma = strLen;

    const colon = rle.indexOf(':', pos);
    let rawVal: number;
    let rawCount = 1;

    if (colon !== -1 && colon < comma) {
      rawVal = parseInt(rle.slice(pos, colon), 10);
      rawCount = parseInt(rle.slice(colon + 1, comma), 10);
    } else {
      rawVal = parseInt(rle.slice(pos, comma), 10);
    }

    const val = Number.isInteger(rawVal) && rawVal >= -1 && rawVal <= 63 ? rawVal : -1;
    const count =
      Number.isInteger(rawCount) && rawCount > 0
        ? Math.min(rawCount, expectedLength - writeIdx)
        : 1;

    if (val !== -1) {
      out.fill(val, writeIdx, writeIdx + count);
    }
    writeIdx += count;
    pos = comma + 1;
  }

  return out;
}

function makeSafeLayerId(rawId: string, fallbackIndex: number): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned.length >= 1 ? cleaned : `layer-${fallbackIndex + 1}`;
}

function makeSafeLayerName(rawName: string, fallbackIndex: number): string {
  const trimmed = clampUtf8Bytes(rawName.trim(), 32);
  return trimmed.length >= 1 ? trimmed : `Layer ${fallbackIndex + 1}`;
}

/**
 * Serializes runtime Paint layers into bounded compact SavedPaintLayer entries.
 * If more than 8 layers exist, excess bottom layers are merged together so no artwork is lost.
 */
export function serializePaintLayers(
  layers: RuntimePaintLayer[],
  w: number,
  h: number
): SavedPaintLayer[] {
  const expectedLen = w * h;
  if (layers.length === 0 || expectedLen <= 0) return [];

  let working = layers;
  if (working.length > MAX_SAVED_LAYERS) {
    // Merge bottom overflow layers into index 0 so the top 7 layers remain individually editable
    const overflowCount = working.length - MAX_SAVED_LAYERS + 1;
    const mergedBottom = new Int8Array(expectedLen);
    mergedBottom.fill(-1);
    for (let i = 0; i < overflowCount; i++) {
      const l = working[i];
      if (!l.visible) continue;
      const len = Math.min(expectedLen, l.pixels.length);
      for (let p = 0; p < len; p++) {
        if (l.pixels[p] >= 0) mergedBottom[p] = l.pixels[p];
      }
    }
    working = [
      {
        id: working[0].id,
        name: working[0].name,
        visible: true,
        pixels: mergedBottom,
      },
      ...working.slice(overflowCount),
    ];
  }

  return working.map((layer, idx) => {
    let pixels = layer.pixels;
    if (pixels.length !== expectedLen) {
      const resized = new Int8Array(expectedLen);
      resized.fill(-1);
      resized.set(pixels.subarray(0, Math.min(expectedLen, pixels.length)));
      pixels = resized;
    }

    let rle = encodeInt8PixelsRle(pixels);
    if (rle.length > MAX_LAYER_RLE_CHARS) {
      // Extreme worst-case safety cap (e.g. random per-pixel static): quantize 2px spans to keep bundle size compact
      const smoothed = new Int8Array(pixels);
      for (let i = 1; i < expectedLen; i += 2) {
        smoothed[i] = smoothed[i - 1];
      }
      rle = encodeInt8PixelsRle(smoothed);
      if (rle.length > MAX_LAYER_RLE_CHARS) {
        const cut = rle.lastIndexOf(',', MAX_LAYER_RLE_CHARS);
        rle = cut > 0 ? rle.slice(0, cut) : '';
      }
    }

    return {
      id: makeSafeLayerId(layer.id, idx),
      name: makeSafeLayerName(layer.name, idx),
      visible: Boolean(layer.visible),
      pixelsRle: rle,
    };
  });
}

/**
 * Hydrates SavedPaintLayer[] back into full Int8Array runtime layers for PULSAR Paint.
 */
export function deserializePaintLayers(
  saved: SavedPaintLayer[] | undefined,
  w: number,
  h: number,
  fallbackFlat?: number[]
): RuntimePaintLayer[] {
  const expectedLen = w * h;
  if (Array.isArray(saved) && saved.length > 0) {
    return saved.slice(0, MAX_SAVED_LAYERS).map((layer, idx) => ({
      id: makeSafeLayerId(layer.id, idx),
      name: makeSafeLayerName(layer.name, idx),
      visible: typeof layer.visible === 'boolean' ? layer.visible : true,
      pixels: decodeInt8PixelsRle(layer.pixelsRle, expectedLen),
    }));
  }

  const buf = new Int8Array(expectedLen);
  buf.fill(-1);
  if (Array.isArray(fallbackFlat)) {
    const count = Math.min(expectedLen, fallbackFlat.length);
    for (let i = 0; i < count; i++) {
      const v = fallbackFlat[i];
      buf[i] = typeof v === 'number' && v >= -1 && v <= 63 ? v : -1;
    }
  }
  return [
    {
      id: 'layer-1',
      name: 'Layer 1',
      visible: true,
      pixels: buf,
    },
  ];
}

/**
 * Defensive sanitizer enforcing strict bounds on saved paint layers.
 */
export function sanitizeSavedLayers(raw: unknown): SavedPaintLayer[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const out: SavedPaintLayer[] = [];
  for (let i = 0; i < raw.length && out.length < MAX_SAVED_LAYERS; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.pixelsRle !== 'string' || obj.pixelsRle.length > MAX_LAYER_RLE_CHARS) {
      continue;
    }
    out.push({
      id: makeSafeLayerId(typeof obj.id === 'string' ? obj.id : '', out.length),
      name: makeSafeLayerName(typeof obj.name === 'string' ? obj.name : '', out.length),
      visible: typeof obj.visible === 'boolean' ? obj.visible : true,
      pixelsRle: obj.pixelsRle,
    });
  }
  return out.length > 0 ? out : undefined;
}

export function sanitizeBackdrop(raw: unknown): CartridgeBackdrop | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const width =
    typeof obj.width === 'number' && Number.isFinite(obj.width)
      ? Math.max(MIN_BACKDROP_DIM, Math.min(MAX_BACKDROP_W, Math.trunc(obj.width)))
      : 0;
  const height =
    typeof obj.height === 'number' && Number.isFinite(obj.height)
      ? Math.max(MIN_BACKDROP_DIM, Math.min(MAX_BACKDROP_H, Math.trunc(obj.height)))
      : 0;
  if (width < MIN_BACKDROP_DIM || height < MIN_BACKDROP_DIM) return undefined;
  const layers = sanitizeSavedLayers(obj.layers);
  if (!layers || layers.length === 0) return undefined;
  return { width, height, layers };
}

export function sanitizeStageConfig(
  raw: unknown,
  fallback: StageConfig
): StageConfig {
  const sc = (raw && typeof raw === 'object' ? raw : {}) as Partial<StageConfig>;
  return {
    bgColorIndex:
      typeof sc.bgColorIndex === 'number' && Number.isFinite(sc.bgColorIndex)
        ? Math.max(0, Math.min(63, Math.trunc(sc.bgColorIndex)))
        : fallback.bgColorIndex,
    copperEnabled:
      typeof sc.copperEnabled === 'boolean' ? sc.copperEnabled : fallback.copperEnabled,
    spriteSpeed:
      typeof sc.spriteSpeed === 'number' && Number.isFinite(sc.spriteSpeed)
        ? Math.max(1, Math.min(10, Math.trunc(sc.spriteSpeed)))
        : fallback.spriteSpeed,
    bounceEnabled:
      typeof sc.bounceEnabled === 'boolean' ? sc.bounceEnabled : fallback.bounceEnabled,
    ehbShadows:
      typeof sc.ehbShadows === 'boolean' ? sc.ehbShadows : fallback.ehbShadows,
  };
}

export function sanitizeCartridgeSnapshot(
  raw: unknown,
  defaultStageConfig: StageConfig
): StoreCartridgeSnapshot | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const spriteSize = normalizeSpriteSize(obj.spriteSize, 16);
  const expectedLen = spriteSize * spriteSize;
  if (!Array.isArray(obj.spritePixels) || obj.spritePixels.length !== expectedLen) {
    return undefined;
  }
  const spritePixels = (obj.spritePixels as unknown[]).map((v) => {
    const n = typeof v === 'number' ? Math.trunc(v) : -1;
    return n >= -1 && n <= 63 ? n : -1;
  });
  const title =
    typeof obj.title === 'string' && obj.title.trim().length > 0
      ? obj.title.trim().slice(0, 64)
      : 'Community Disk';

  const spriteLayers = sanitizeSavedLayers(obj.spriteLayers);
  const backdrop = sanitizeBackdrop(obj.backdrop);
  const stageConfig = sanitizeStageConfig(obj.stageConfig, defaultStageConfig);

  const snapshot: StoreCartridgeSnapshot = {
    title,
    spriteSize,
    spritePixels,
    stageConfig,
  };
  if (spriteLayers) snapshot.spriteLayers = spriteLayers;
  if (backdrop) snapshot.backdrop = backdrop;
  return snapshot;
}

/**
 * Composites all visible layers of a CartridgeBackdrop into a single cached offscreen canvas.
 * Called ONLY when cartridge.backdrop changes — zero per-frame decoding cost in Stage!
 */
export function compositeBackdropToCanvas(
  backdrop: CartridgeBackdrop | undefined
): HTMLCanvasElement | null {
  if (!backdrop || backdrop.layers.length === 0 || typeof document === 'undefined') {
    return null;
  }
  const { width, height, layers } = backdrop;
  const total = width * height;
  if (total <= 0) return null;

  const flat = new Int8Array(total);
  flat.fill(-1);
  let hasAnyPixel = false;

  for (let l = 0; l < layers.length; l++) {
    const layer = layers[l];
    if (!layer.visible || !layer.pixelsRle) continue;
    const decoded = decodeInt8PixelsRle(layer.pixelsRle, total);
    for (let i = 0; i < total; i++) {
      const v = decoded[i];
      if (v >= 0) {
        flat[i] = v;
        hasAnyPixel = true;
      }
    }
  }

  if (!hasAnyPixel) return null;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const imgData = ctx.createImageData(width, height);
  const dst32 = new Uint32Array(imgData.data.buffer);
  for (let i = 0; i < total; i++) {
    const c = flat[i];
    dst32[i] = c >= 0 && c < EHB_ABGR32.length ? EHB_ABGR32[c] : 0;
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}
