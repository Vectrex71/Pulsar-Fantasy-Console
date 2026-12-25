// PULSAR 16 Structured ZIP Disk Format (.pulsar.zip)
// Export & Import projects with real inspectable folders:
//   Assets/Graphics/Sprites/*.png, Assets/Graphics/Backdrops/*.png,
//   Assets/Audio/{SFX,Samples,Music}/*.wav,
//   Assets/Text/*.txt, Assets/Fonts/*.json, Assets/Scripts/*.txt, Assets/Blocks/*.json
// alongside lossless cartridge.pulsar.json for exact 1:1 round-tripping.

import { EHB_PALETTE } from '../lib/ehbPalette';
import {
  deserializePaintLayers,
  serializePaintLayers,
} from '../lib/layerCodec';
import {
  decodeTrackerStepFreq,
  generateAssetId,
  sanitizeProjectAsset,
} from '../lib/projectAssets';
import {
  blitBufferToImageData,
  compositeLayersToBuffer,
  resampleBuffer,
  toNumberArray,
} from '../components/apps/paint/paintEngine';
import {
  normalizeSpriteSize,
  type CraftCartridge,
  type ProjectAsset,
  type ProjectAssetSfxKind,
  type ProjectAssetWaveform,
  type SavedPaintLayer,
  type SpriteSize,
} from '../types/craft';
import {
  parseCartridgeImport,
  serializeCartridgeV1,
  slugifyFilename,
} from './cartridgeFormat';

export interface ZipEntryInput {
  name: string;
  data: Uint8Array | string;
}

export interface QuantizedEhbImage {
  width: number;
  height: number;
  pixels: Int8Array;
}

// ---------------------------------------------------------------------------
// Zero-Dependency PKZIP Writer & Reader (Store 0 + Deflate 8 via Web Streams)
// ---------------------------------------------------------------------------

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function buildBinaryZipBlob(entries: ZipEntryInput[]): Blob {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanPath = entry.name.replace(/^\/+/, '');
    const nameBytes = encoder.encode(cleanPath);
    const dataBytes =
      typeof entry.data === 'string' ? encoder.encode(entry.data) : entry.data;
    const checksum = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Method 0: Store
    lv.setUint16(10, 0, true); // DOS time: 00:00:00
    lv.setUint16(12, 0x0021, true); // DOS date: 1980-01-01
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x0021, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralChunks.reduce((sum, c) => sum + c.length, 0);
  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const allChunks = [...localChunks, ...centralChunks, endRecord];
  const totalBytes = allChunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const output = new Uint8Array(new ArrayBuffer(totalBytes));
  let writeOffset = 0;
  for (const chunk of allChunks) {
    output.set(chunk, writeOffset);
    writeOffset += chunk.length;
  }

  return new Blob([output], { type: 'application/zip' });
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('ZIP decompression (deflate-raw) is not supported in this browser.');
  }
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

export async function readZipEntries(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const out = new Map<string, Uint8Array>();
  if (bytes.length < 22) {
    throw new Error('Invalid ZIP file (too small).');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder('utf-8');

  // Locate End of Central Directory (0x06054b50) scanning backwards up to 65KB comment
  let eocdOffset = -1;
  const minScan = Math.max(0, bytes.length - 65558);
  for (let i = bytes.length - 22; i >= minScan; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      const commentLen = view.getUint16(i + 20, true);
      if (i + 22 + commentLen <= bytes.length) {
        eocdOffset = i;
        break;
      }
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Could not find ZIP central directory.');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  let cursor = cdOffset;

  for (let idx = 0; idx < totalEntries; idx++) {
    if (cursor + 46 > bytes.length || view.getUint32(cursor, true) !== 0x02014b50) {
      break;
    }
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);

    const fileName = decoder
      .decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen))
      .replace(/\\/g, '/')
      .replace(/^\/+/, '');
    cursor += 46 + nameLen + extraLen + commentLen;

    // Skip directories & macOS metadata junk
    if (
      !fileName ||
      fileName.endsWith('/') ||
      fileName.startsWith('__MACOSX/') ||
      fileName.split('/').some((seg) => seg.startsWith('.'))
    ) {
      continue;
    }

    if (
      localOffset + 30 > bytes.length ||
      view.getUint32(localOffset, true) !== 0x04034b50
    ) {
      continue;
    }
    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const dataEnd = Math.min(bytes.length, dataStart + compressedSize);
    const rawSlice = bytes.subarray(dataStart, dataEnd);

    if (method === 0) {
      out.set(fileName, new Uint8Array(rawSlice));
    } else if (method === 8) {
      out.set(fileName, await inflateRawBytes(rawSlice));
    } else {
      throw new Error(`Unsupported ZIP compression method (${method}) for ${fileName}.`);
    }
  }

  return out;
}

export function isZipBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05) &&
    (bytes[3] === 0x04 || bytes[3] === 0x06)
  );
}

// ---------------------------------------------------------------------------
// PNG Encoding & EHB-64 Image Quantization (for Graphics/ & Paint Import)
// ---------------------------------------------------------------------------

export async function pixelBufferToPngBytes(
  pixels: Int8Array | number[],
  width: number,
  height: number
): Promise<Uint8Array> {
  if (typeof document === 'undefined') {
    return new Uint8Array(0);
  }
  const buf = pixels instanceof Int8Array ? pixels : Int8Array.from(pixels);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8Array(0);

  const imgData = ctx.createImageData(width, height);
  blitBufferToImageData(buf, imgData);
  ctx.putImageData(imgData, 0, 0);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), 'image/png');
  });
  if (!blob) return new Uint8Array(0);
  return new Uint8Array(await blob.arrayBuffer());
}

export async function renderSavedLayersToPngBytes(
  savedLayers: SavedPaintLayer[] | undefined,
  width: number,
  height: number,
  fallbackFlat?: number[]
): Promise<Uint8Array> {
  const runtimeLayers = deserializePaintLayers(savedLayers, width, height, fallbackFlat);
  const composite = compositeLayersToBuffer(runtimeLayers, width, height);
  return pixelBufferToPngBytes(composite, width, height);
}

function findNearestEhbIndex(r: number, g: number, b: number): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < EHB_PALETTE.length; i++) {
    const c = EHB_PALETTE[i];
    const dr = r - c.r;
    const dg = g - c.g;
    const db = b - c.b;
    const dist = dr * dr + dg * dg + db * db;
    if (dist === 0) return i;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

async function decodeBlobToCanvas(
  blob: Blob,
  maxW: number,
  maxH: number
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  if (typeof document === 'undefined') {
    throw new Error('Image decoding requires a browser document.');
  }
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const fitDims = (srcW: number, srcH: number) => {
    const w0 = Math.max(2, Math.round(srcW));
    const h0 = Math.max(2, Math.round(srcH));
    if (w0 <= maxW && h0 <= maxH) {
      return { w: w0, h: h0 };
    }
    const scale = Math.min(maxW / w0, maxH / h0);
    return {
      w: Math.max(2, Math.round(w0 * scale)),
      h: Math.max(2, Math.round(h0 * scale)),
    };
  };

  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob);
      const { w, h } = fitDims(bmp.width, bmp.height);
      canvas.width = w;
      canvas.height = h;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(bmp, 0, 0, w, h);
      bmp.close();
      return { canvas, width: w, height: h };
    } catch {
      // Fall back to HTMLImageElement below
    }
  }

  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = url;
    });
    const { w, h } = fitDims(img.naturalWidth || img.width, img.naturalHeight || img.height);
    canvas.width = w;
    canvas.height = h;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return { canvas, width: w, height: h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function quantizeImageToEhb64(
  blob: Blob,
  opts: { maxW?: number; maxH?: number } = {}
): Promise<QuantizedEhbImage> {
  const maxW = opts.maxW ?? 640;
  const maxH = opts.maxH ?? 360;
  const { canvas, width, height } = await decodeBlobToCanvas(blob, maxW, maxH);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const pixels = new Int8Array(width * height);

  for (let i = 0; i < pixels.length; i++) {
    const off = i * 4;
    const a = rgba[off + 3];
    if (a < 128) {
      pixels[i] = -1;
    } else {
      pixels[i] = findNearestEhbIndex(rgba[off], rgba[off + 1], rgba[off + 2]);
    }
  }
  return { width, height, pixels };
}

// ---------------------------------------------------------------------------
// Offline PCM WAV Synth Renderers (for Audio/SFX, Audio/Samples, Audio/Music)
// ---------------------------------------------------------------------------

const WAV_SAMPLE_RATE = 22050;

function encodePcm16MonoWav(samples: Float32Array, sampleRate = WAV_SAMPLE_RATE): Uint8Array {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // AudioFormat 1 = PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // ByteRate
  view.setUint16(32, 2, true); // BlockAlign
  view.setUint16(34, 16, true); // BitsPerSample
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  let outOff = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(outOff, Math.round(clamped * 32767), true);
    outOff += 2;
  }
  return new Uint8Array(buf);
}

function sampleOsc(wave: ProjectAssetWaveform | 'sine', phase: number): number {
  const p = phase - Math.floor(phase);
  switch (wave) {
    case 'square':
      return p < 0.5 ? 1 : -1;
    case 'triangle':
      return 1 - 4 * Math.abs(p - 0.5);
    case 'sawtooth':
      return 2 * p - 1;
    case 'noise':
      return Math.random() * 2 - 1;
    case 'sine':
    default:
      return Math.sin(p * Math.PI * 2);
  }
}

function addToneBurst(
  out: Float32Array,
  startSec: number,
  durSec: number,
  f0: number,
  f1: number,
  wave: ProjectAssetWaveform | 'sine',
  peak: number
) {
  const startIdx = Math.max(0, Math.floor(startSec * WAV_SAMPLE_RATE));
  const count = Math.max(1, Math.floor(durSec * WAV_SAMPLE_RATE));
  let phase = 0;
  for (let i = 0; i < count && startIdx + i < out.length; i++) {
    const progress = i / count;
    const freq = f0 * Math.pow(Math.max(20, f1) / Math.max(20, f0), progress);
    phase += freq / WAV_SAMPLE_RATE;
    const env =
      i < 48 ? i / 48 : Math.max(0, 1 - progress);
    out[startIdx + i] += sampleOsc(wave, phase) * peak * env;
  }
}

export function renderSfxWavBytes(sfxKind: string = 'coin'): Uint8Array {
  const dur =
    sfxKind === 'explosion'
      ? 0.34
      : sfxKind === 'powerup'
        ? 0.42
        : sfxKind === 'coin'
          ? 0.24
          : 0.2;
  const buf = new Float32Array(Math.ceil(dur * WAV_SAMPLE_RATE));

  switch (sfxKind) {
    case 'jump':
      addToneBurst(buf, 0, 0.16, 220, 620, 'square', 0.35);
      break;
    case 'coin':
      addToneBurst(buf, 0, 0.09, 988, 988, 'square', 0.32);
      addToneBurst(buf, 0.08, 0.15, 1319, 1319, 'square', 0.32);
      break;
    case 'laser':
      addToneBurst(buf, 0, 0.18, 920, 140, 'sawtooth', 0.34);
      break;
    case 'explosion':
      addToneBurst(buf, 0, 0.32, 180, 48, 'noise', 0.42);
      addToneBurst(buf, 0, 0.28, 120, 42, 'triangle', 0.35);
      break;
    case 'powerup':
      addToneBurst(buf, 0.0, 0.11, 440, 440, 'square', 0.28);
      addToneBurst(buf, 0.09, 0.11, 554, 554, 'square', 0.28);
      addToneBurst(buf, 0.18, 0.11, 659, 659, 'square', 0.28);
      addToneBurst(buf, 0.27, 0.14, 880, 880, 'square', 0.3);
      break;
    case 'bounce':
    default:
      addToneBurst(buf, 0, 0.14, 150, 320, 'triangle', 0.4);
      break;
  }

  return encodePcm16MonoWav(buf);
}

export function renderSampleWavBytes(
  waveform: ProjectAssetWaveform = 'square',
  freq = 440,
  durationMs = 200
): Uint8Array {
  const durSec = Math.max(0.03, Math.min(2, durationMs / 1000));
  const buf = new Float32Array(Math.ceil(durSec * WAV_SAMPLE_RATE));
  addToneBurst(buf, 0, durSec, freq, freq, waveform, 0.42);
  return encodePcm16MonoWav(buf);
}

export function renderMusicWavBytes(bpm = 128, patternRows?: string[]): Uint8Array {
  const safeBpm = Math.max(60, Math.min(220, Math.round(bpm)));
  const stepSec = 60 / safeBpm / 4; // 16th note
  const totalSec = stepSec * 16 + 0.12;
  const buf = new Float32Array(Math.ceil(totalSec * WAV_SAMPLE_RATE));
  const rows =
    Array.isArray(patternRows) && patternRows.length === 4
      ? patternRows
      : ['1001001001001010', '0010001010010010', '1000100010001010', '0010001000100011'];

  for (let step = 0; step < 16; step++) {
    const t = step * stepSec;
    const ch0 = rows[0]?.[step] ?? '0';
    if (ch0 !== '0') {
      const f0 = decodeTrackerStepFreq(ch0, 0, step);
      addToneBurst(buf, t, stepSec * 0.85, f0, f0, 'square', 0.2);
    }
    const ch1 = rows[1]?.[step] ?? '0';
    if (ch1 !== '0') {
      const f1 = decodeTrackerStepFreq(ch1, 1, step);
      addToneBurst(buf, t, stepSec * 0.75, f1, f1, 'sawtooth', 0.16);
    }
    const ch2 = rows[2]?.[step] ?? '0';
    if (ch2 !== '0') {
      const f2 = decodeTrackerStepFreq(ch2, 2, step);
      addToneBurst(buf, t, stepSec * 0.95, f2, f2, 'triangle', 0.28);
    }
    const ch3 = rows[3]?.[step] ?? '0';
    if (ch3 !== '0') {
      addToneBurst(buf, t, 0.055, 800, 400, 'noise', 0.18);
    }
  }

  return encodePcm16MonoWav(buf);
}

// ---------------------------------------------------------------------------
// Safe Archive Naming & Structured .pulsar.zip Exporter
// ---------------------------------------------------------------------------

function safeArchiveStem(name: string, fallback: string): string {
  const cleaned = name
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 42);
  return cleaned || fallback;
}

function triggerZipDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1800);
}

export async function exportProjectAsStructuredZip(
  cartridge: CraftCartridge,
  copperStops: number[],
  authorName?: string
): Promise<{ filename: string; fileCount: number }> {
  const fileV1 = serializeCartridgeV1(cartridge, copperStops, authorName);
  const slug = slugifyFilename(cartridge.title);
  const entries: ZipEntryInput[] = [];

  // 1. Lossless Cartridge Master File
  entries.push({
    name: 'cartridge.pulsar.json',
    data: JSON.stringify(fileV1, null, 2),
  });

  // 2. Main Sprite & Stage Backdrop PNGs
  const mainSpriteSize = normalizeSpriteSize(cartridge.spriteSize, 16);
  const mainSpritePng = await renderSavedLayersToPngBytes(
    cartridge.spriteLayers,
    mainSpriteSize,
    mainSpriteSize,
    cartridge.spritePixels
  );
  if (mainSpritePng.length > 0) {
    entries.push({
      name: 'Assets/Graphics/MainSprite.png',
      data: mainSpritePng,
    });
  }

  if (cartridge.backdrop && cartridge.backdrop.layers.length > 0) {
    const bdPng = await renderSavedLayersToPngBytes(
      cartridge.backdrop.layers,
      cartridge.backdrop.width,
      cartridge.backdrop.height
    );
    if (bdPng.length > 0) {
      entries.push({
        name: 'Assets/Graphics/StageBackdrop.png',
        data: bdPng,
      });
    }
  }

  // 3. Per-Asset Export Organized into Readable Subfolders
  const usedTextNames = new Set<string>();
  const assets = cartridge.assets ?? [];

  for (const asset of assets) {
    const stem = safeArchiveStem(asset.name, asset.kind);

    if (asset.kind === 'sprite') {
      const w = Math.max(2, Math.min(640, asset.width ?? 16));
      const h = Math.max(2, Math.min(640, asset.height ?? w));
      const firstFrameLayers =
        asset.frames && asset.frames.length > 0 ? asset.frames[0] : asset.layers;
      const png = await renderSavedLayersToPngBytes(firstFrameLayers, w, h);
      if (png.length > 0) {
        entries.push({
          name: `Assets/Graphics/Sprites/${stem}__${asset.id}.png`,
          data: png,
        });
      }
      if (asset.frames && asset.frames.length > 1) {
        for (let fi = 0; fi < asset.frames.length; fi++) {
          const framePng = await renderSavedLayersToPngBytes(asset.frames[fi], w, h);
          if (framePng.length > 0) {
            const frameNum = String(fi + 1).padStart(2, '0');
            entries.push({
              name: `Assets/Graphics/Sprites/${stem}__${asset.id}_frames/frame_${frameNum}.png`,
              data: framePng,
            });
          }
        }
      }
    } else if (asset.kind === 'tile') {
      const w = Math.max(2, Math.min(640, asset.width ?? 16));
      const h = Math.max(2, Math.min(640, asset.height ?? w));
      const png = await renderSavedLayersToPngBytes(asset.layers, w, h);
      if (png.length > 0) {
        entries.push({
          name: `Assets/Graphics/Tiles/${stem}__${asset.id}.png`,
          data: png,
        });
      }
    } else if (asset.kind === 'backdrop') {
      const w = Math.max(2, Math.min(640, asset.width ?? 640));
      const h = Math.max(2, Math.min(640, asset.height ?? 360));
      const png = await renderSavedLayersToPngBytes(asset.layers, w, h);
      if (png.length > 0) {
        entries.push({
          name: `Assets/Graphics/Backdrops/${stem}__${asset.id}.png`,
          data: png,
        });
      }
    } else if (asset.kind === 'sfx') {
      entries.push({
        name: `Assets/Audio/SFX/${stem}__${asset.id}.wav`,
        data: renderSfxWavBytes(asset.sfxKind ?? 'coin'),
      });
    } else if (asset.kind === 'sample') {
      entries.push({
        name: `Assets/Audio/Samples/${stem}__${asset.id}.wav`,
        data: renderSampleWavBytes(
          asset.sampleWaveform ?? 'square',
          asset.sampleFreq ?? 440,
          asset.sampleDurationMs ?? 200
        ),
      });
    } else if (asset.kind === 'music') {
      entries.push({
        name: `Assets/Audio/Music/${stem}__${asset.id}.wav`,
        data: renderMusicWavBytes(asset.bpm ?? 128, asset.patternRows),
      });
    } else if (asset.kind === 'font') {
      entries.push({
        name: `Assets/Fonts/${stem}__${asset.id}.json`,
        data: JSON.stringify(
          {
            id: asset.id,
            name: asset.name,
            fontText: asset.fontText ?? asset.name,
            fontColorIndex: asset.fontColorIndex ?? 2,
            ...(asset.fontGlyphW ? { fontGlyphW: asset.fontGlyphW } : {}),
            ...(asset.fontGlyphH ? { fontGlyphH: asset.fontGlyphH } : {}),
            ...(asset.fontShadow !== undefined ? { fontShadow: asset.fontShadow } : {}),
            ...(asset.fontGlyphs ? { fontGlyphs: asset.fontGlyphs } : {}),
          },
          null,
          2
        ),
      });
    } else if (asset.kind === 'text') {
      let textFileName = `${stem}.txt`;
      if (usedTextNames.has(textFileName.toLowerCase())) {
        textFileName = `${stem}__${asset.id}.txt`;
      }
      usedTextNames.add(textFileName.toLowerCase());
      entries.push({
        name: `Assets/Text/${textFileName}`,
        data: asset.textBody ?? '',
      });
    } else if (asset.kind === 'code') {
      entries.push({
        name: `Assets/Scripts/${stem}__${asset.id}.txt`,
        data: asset.textBody ?? '',
      });
    }
  }

  // 4. Blockly Scene Workspaces
  if (cartridge.blocklyWorkspaces) {
    for (const [sceneId, wsJson] of Object.entries(cartridge.blocklyWorkspaces)) {
      let pretty = wsJson;
      try {
        pretty = JSON.stringify(JSON.parse(wsJson), null, 2);
      } catch {
        // Keep raw JSON string
      }
      entries.push({
        name: `Assets/Blocks/${safeArchiveStem(sceneId, 'scene')}.json`,
        data: pretty,
      });
    }
  }

  // 5. Human-Readable Disk Guide
  const readme = [
    `${fileV1.meta.title} — PULSAR 16 Structured Project Disk (.pulsar.zip)`,
    `====================================================================`,
    `Author   : ${fileV1.meta.author}`,
    `Exported : ${fileV1.meta.exportedAt}`,
    `Hardware : ${fileV1.hardware.width}x${fileV1.hardware.height} · ${fileV1.hardware.fps}Hz · EHB-64`,
    `Assets   : ${assets.length} item(s)`,
    '',
    'Folder Layout:',
    '  cartridge.pulsar.json     Lossless PULSAR 16 master cartridge (all layers, tiles, blocks)',
    '  Assets/Graphics/Sprites/  Editable EHB-64 PNG sprites (+ _frames for animations)',
    '  Assets/Graphics/Backdrops/Editable EHB-64 PNG backdrops',
    '  Assets/Audio/             Standard 22.05kHz PCM .wav files for SFX, Samples & Music',
    '  Assets/Text/              Plain .txt project notes (edit & re-import ZIP anytime!)',
    '  Assets/Fonts/             Bitmap font style configs (.json)',
    '  Assets/Scripts/           Stage config scripts (.txt)',
    '  Assets/Blocks/            Visual Blockly scene logic (.json)',
    '',
    'Tip: You can edit PNGs or .txt notes outside PULSAR 16, re-zip the folder,',
    'and import it back via Project -> Import Disk (.pulsar.zip / .pulsar.json),',
    'or drop any PNG directly into PULSAR 16 Paint!',
    '',
  ].join('\n');

  entries.unshift({
    name: 'README.txt',
    data: readme,
  });

  const blob = buildBinaryZipBlob(entries);
  const filename = `${slug}.pulsar.zip`;
  triggerZipDownload(blob, filename);
  return { filename, fileCount: entries.length };
}

// ---------------------------------------------------------------------------
// Structured .pulsar.zip Importer (With External Folder Edit Overlay!)
// ---------------------------------------------------------------------------

function extractAssetIdSuffix(baseNoExt: string): { displayName: string; assetId?: string } {
  const marker = baseNoExt.lastIndexOf('__');
  if (marker > 0) {
    const maybeId = baseNoExt.slice(marker + 2);
    if (/^[a-zA-Z0-9_-]{4,128}$/.test(maybeId)) {
      return {
        displayName: baseNoExt.slice(0, marker).replace(/_/g, ' ').trim() || maybeId,
        assetId: maybeId,
      };
    }
  }
  return {
    displayName: baseNoExt.replace(/_/g, ' ').trim() || 'Imported',
  };
}

function getExtLower(path: string): string {
  const dot = path.lastIndexOf('.');
  return dot >= 0 ? path.slice(dot + 1).toLowerCase() : '';
}

function stripExt(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot >= 0 ? fileName.slice(0, dot) : fileName;
}

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);

function pixelsMatch(a: Int8Array, b: Int8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export async function importProjectFromStructuredZip(
  bytes: Uint8Array,
  fallbackTitle: string
): Promise<{
  cartridge: CraftCartridge;
  copperStops?: number[];
  summary: string;
}> {
  const entries = await readZipEntries(bytes);
  if (entries.size === 0) {
    throw new Error('The ZIP archive is empty.');
  }

  const decoder = new TextDecoder('utf-8');
  const findEntryCI = (targetLower: string): [string, Uint8Array] | undefined => {
    for (const pair of entries.entries()) {
      if (pair[0].toLowerCase() === targetLower) return pair;
    }
    return undefined;
  };

  // Case A: Structured .pulsar.zip containing cartridge.pulsar.json (+ optional external edits)
  const masterJsonEntry =
    findEntryCI('cartridge.pulsar.json') ??
    Array.from(entries.entries()).find(([p]) => p.toLowerCase().endsWith('.pulsar.json'));

  if (masterJsonEntry) {
    const rawJson = JSON.parse(decoder.decode(masterJsonEntry[1]));
    const parsed = parseCartridgeImport(rawJson);
    if (!parsed) {
      throw new Error('Invalid cartridge.pulsar.json inside ZIP archive.');
    }

    const nextCart: CraftCartridge = {
      ...parsed.cartridge,
      assets: [...(parsed.cartridge.assets ?? [])],
    };
    const assets = nextCart.assets!;
    let externalUpdates = 0;

    // 1) Overlay MainSprite.png only if user modified it externally
    const mainSpriteEntry = findEntryCI('assets/graphics/mainsprite.png');
    if (mainSpriteEntry) {
      try {
        const q = await quantizeImageToEhb64(
          new Blob([new Uint8Array(mainSpriteEntry[1])], { type: 'image/png' }),
          { maxW: 128, maxH: 128 }
        );
        const origComposite = compositeLayersToBuffer(
          deserializePaintLayers(
            nextCart.spriteLayers,
            nextCart.spriteSize,
            nextCart.spriteSize,
            nextCart.spritePixels
          ),
          nextCart.spriteSize,
          nextCart.spriteSize
        );
        const sameDims = q.width === nextCart.spriteSize && q.height === nextCart.spriteSize;
        if (!sameDims || !pixelsMatch(q.pixels, origComposite)) {
          const size = normalizeSpriteSize(Math.max(q.width, q.height), nextCart.spriteSize);
          const fitted =
            q.width === size && q.height === size
              ? q.pixels
              : resampleBuffer(q.pixels, q.width, q.height, size, size);
          nextCart.spriteSize = size;
          nextCart.spritePixels = toNumberArray(fitted);
          nextCart.spriteLayers = serializePaintLayers(
            [{ id: 'layer-1', name: 'MainSprite', visible: true, pixels: fitted }],
            size,
            size
          );
          externalUpdates += 1;
        }
      } catch {
        // Keep JSON sprite if PNG failed
      }
    }

    // 2) Overlay StageBackdrop.png only if user modified it externally
    const stageBackdropEntry = findEntryCI('assets/graphics/stagebackdrop.png');
    if (stageBackdropEntry) {
      try {
        const q = await quantizeImageToEhb64(
          new Blob([new Uint8Array(stageBackdropEntry[1])], { type: 'image/png' }),
          { maxW: 640, maxH: 360 }
        );
        const origBd = nextCart.backdrop;
        const origComposite = origBd
          ? compositeLayersToBuffer(
              deserializePaintLayers(origBd.layers, origBd.width, origBd.height),
              origBd.width,
              origBd.height
            )
          : null;
        const sameDims = Boolean(origBd && q.width === origBd.width && q.height === origBd.height);
        if (!origComposite || !sameDims || !pixelsMatch(q.pixels, origComposite)) {
          nextCart.backdrop = {
            width: q.width,
            height: q.height,
            layers: serializePaintLayers(
              [{ id: 'layer-1', name: 'Backdrop', visible: true, pixels: q.pixels }],
              q.width,
              q.height
            ),
          };
          externalUpdates += 1;
        }
      } catch {
        // Keep JSON backdrop
      }
    }

    // 3) Overlay edited or newly added files inside Assets/Text, Assets/Graphics, Assets/Blocks
    for (const [path, fileBytes] of entries.entries()) {
      const lower = path.toLowerCase();
      const baseName = path.split('/').pop() ?? path;
      const ext = getExtLower(baseName);
      const baseNoExt = stripExt(baseName);

      // Edited or new Text notes in Assets/Text/*.txt
      if (lower.startsWith('assets/text/') && (ext === 'txt' || ext === 'md')) {
        const textBody = decoder.decode(fileBytes).slice(0, 4000);
        const { displayName, assetId } = extractAssetIdSuffix(baseNoExt);
        const normDisplay = displayName.toLowerCase();
        const existingIdx = assets.findIndex(
          (a) =>
            a.kind === 'text' &&
            ((assetId && a.id === assetId) ||
              safeArchiveStem(a.name, 'text').toLowerCase() === baseNoExt.toLowerCase() ||
              a.name.trim().toLowerCase() === normDisplay)
        );
        if (existingIdx >= 0) {
          if ((assets[existingIdx].textBody ?? '') !== textBody) {
            assets[existingIdx] = {
              ...assets[existingIdx],
              textBody,
              updatedAtMs: Date.now(),
            };
            externalUpdates += 1;
          }
        } else if (assets.length < 48) {
          const added = sanitizeProjectAsset({
            id: assetId ?? generateAssetId('text'),
            kind: 'text',
            name: displayName.slice(0, 48),
            textBody,
            updatedAtMs: Date.now(),
          });
          if (added) {
            assets.unshift(added);
            externalUpdates += 1;
          }
        }
        continue;
      }

      // Edited or new Sprite PNGs (skip _frames folders to keep multi-frame stacks safe)
      if (
        lower.startsWith('assets/graphics/sprites/') &&
        !lower.includes('_frames/') &&
        IMAGE_EXTS.has(ext)
      ) {
        try {
          const q = await quantizeImageToEhb64(
            new Blob([new Uint8Array(fileBytes)], { type: `image/${ext === 'jpg' ? 'jpeg' : ext}` }),
            { maxW: 128, maxH: 128 }
          );
          const { displayName, assetId } = extractAssetIdSuffix(baseNoExt);
          const existingIdx = assets.findIndex(
            (a) =>
              a.kind === 'sprite' &&
              ((assetId && a.id === assetId) ||
                a.name.trim().toLowerCase() === displayName.toLowerCase())
          );
          if (existingIdx >= 0) {
            const prev = assets[existingIdx];
            const pw = Math.max(2, Math.min(640, prev.width ?? 16));
            const ph = Math.max(2, Math.min(640, prev.height ?? pw));
            const origFrame = prev.frames && prev.frames.length > 0 ? prev.frames[0] : prev.layers;
            const origComposite = compositeLayersToBuffer(
              deserializePaintLayers(origFrame, pw, ph),
              pw,
              ph
            );
            const unchanged = pw === q.width && ph === q.height && pixelsMatch(q.pixels, origComposite);
            if (!unchanged && (!prev.frames || prev.frames.length <= 1 || pw !== q.width || ph !== q.height)) {
              const layerStack = serializePaintLayers(
                [{ id: 'layer-1', name: displayName.slice(0, 32), visible: true, pixels: q.pixels }],
                q.width,
                q.height
              );
              assets[existingIdx] = {
                ...prev,
                width: q.width,
                height: q.height,
                layers: layerStack,
                updatedAtMs: Date.now(),
              };
              externalUpdates += 1;
            }
          } else if (assets.length < 48) {
            const layerStack = serializePaintLayers(
              [{ id: 'layer-1', name: displayName.slice(0, 32), visible: true, pixels: q.pixels }],
              q.width,
              q.height
            );
            const added = sanitizeProjectAsset({
              id: assetId ?? generateAssetId('sprite'),
              kind: 'sprite',
              name: displayName.slice(0, 48),
              width: q.width,
              height: q.height,
              layers: layerStack,
              updatedAtMs: Date.now(),
            });
            if (added) {
              assets.unshift(added);
              externalUpdates += 1;
            }
          }
        } catch {
          // ignore broken image
        }
        continue;
      }

      // Edited or new Tile PNGs
      if (lower.startsWith('assets/graphics/tiles/') && IMAGE_EXTS.has(ext)) {
        try {
          const q = await quantizeImageToEhb64(
            new Blob([new Uint8Array(fileBytes)], { type: `image/${ext === 'jpg' ? 'jpeg' : ext}` }),
            { maxW: 64, maxH: 64 }
          );
          const { displayName, assetId } = extractAssetIdSuffix(baseNoExt);
          const existingIdx = assets.findIndex(
            (a) =>
              a.kind === 'tile' &&
              ((assetId && a.id === assetId) ||
                a.name.trim().toLowerCase() === displayName.toLowerCase())
          );
          if (existingIdx >= 0) {
            const prev = assets[existingIdx];
            const pw = Math.max(2, Math.min(640, prev.width ?? 16));
            const ph = Math.max(2, Math.min(640, prev.height ?? pw));
            const origComposite = compositeLayersToBuffer(
              deserializePaintLayers(prev.layers, pw, ph),
              pw,
              ph
            );
            const unchanged = pw === q.width && ph === q.height && pixelsMatch(q.pixels, origComposite);
            if (!unchanged) {
              const layerStack = serializePaintLayers(
                [{ id: 'layer-1', name: displayName.slice(0, 32), visible: true, pixels: q.pixels }],
                q.width,
                q.height
              );
              assets[existingIdx] = {
                ...prev,
                width: q.width,
                height: q.height,
                layers: layerStack,
                updatedAtMs: Date.now(),
              };
              externalUpdates += 1;
            }
          } else if (assets.length < 48) {
            const layerStack = serializePaintLayers(
              [{ id: 'layer-1', name: displayName.slice(0, 32), visible: true, pixels: q.pixels }],
              q.width,
              q.height
            );
            const added = sanitizeProjectAsset({
              id: assetId ?? generateAssetId('tile'),
              kind: 'tile',
              name: displayName.slice(0, 48),
              width: q.width,
              height: q.height,
              layers: layerStack,
              updatedAtMs: Date.now(),
            });
            if (added) {
              assets.unshift(added);
              externalUpdates += 1;
            }
          }
        } catch {
          // ignore broken image
        }
        continue;
      }

      // Edited or new Backdrop PNGs
      if (lower.startsWith('assets/graphics/backdrops/') && IMAGE_EXTS.has(ext)) {
        try {
          const q = await quantizeImageToEhb64(
            new Blob([new Uint8Array(fileBytes)], { type: `image/${ext === 'jpg' ? 'jpeg' : ext}` }),
            { maxW: 640, maxH: 360 }
          );
          const { displayName, assetId } = extractAssetIdSuffix(baseNoExt);
          const existingIdx = assets.findIndex(
            (a) =>
              a.kind === 'backdrop' &&
              ((assetId && a.id === assetId) ||
                a.name.trim().toLowerCase() === displayName.toLowerCase())
          );
          if (existingIdx >= 0) {
            const prev = assets[existingIdx];
            const pw = Math.max(2, Math.min(640, prev.width ?? 640));
            const ph = Math.max(2, Math.min(640, prev.height ?? 360));
            const origComposite = compositeLayersToBuffer(
              deserializePaintLayers(prev.layers, pw, ph),
              pw,
              ph
            );
            const unchanged = pw === q.width && ph === q.height && pixelsMatch(q.pixels, origComposite);
            if (!unchanged) {
              const layerStack = serializePaintLayers(
                [{ id: 'layer-1', name: displayName.slice(0, 32), visible: true, pixels: q.pixels }],
                q.width,
                q.height
              );
              assets[existingIdx] = {
                ...prev,
                width: q.width,
                height: q.height,
                layers: layerStack,
                updatedAtMs: Date.now(),
              };
              externalUpdates += 1;
            }
          } else if (assets.length < 48) {
            const layerStack = serializePaintLayers(
              [{ id: 'layer-1', name: displayName.slice(0, 32), visible: true, pixels: q.pixels }],
              q.width,
              q.height
            );
            const added = sanitizeProjectAsset({
              id: assetId ?? generateAssetId('backdrop'),
              kind: 'backdrop',
              name: displayName.slice(0, 48),
              width: q.width,
              height: q.height,
              layers: layerStack,
              updatedAtMs: Date.now(),
            });
            if (added) {
              assets.unshift(added);
              externalUpdates += 1;
            }
          }
        } catch {
          // ignore broken image
        }
        continue;
      }

      // Edited Blockly Scene JSONs
      if (lower.startsWith('assets/blocks/') && ext === 'json') {
        try {
          const parsedWs = JSON.parse(decoder.decode(fileBytes));
          if (parsedWs && typeof parsedWs === 'object') {
            nextCart.blocklyWorkspaces = {
              ...(nextCart.blocklyWorkspaces ?? {}),
              [baseNoExt]: JSON.stringify(parsedWs),
            };
          }
        } catch {
          // ignore invalid JSON
        }
      }
    }

    return {
      cartridge: nextCart,
      copperStops: parsed.copperStops,
      summary:
        externalUpdates > 0
          ? `Imported ZIP "${nextCart.title}" (+${externalUpdates} external folder updates).`
          : `Imported ZIP project "${nextCart.title}" (${assets.length} assets).`,
    };
  }

  // Case B: Plain folder ZIP without cartridge.pulsar.json -> build a new project from images & text files
  const createdAssets: ProjectAsset[] = [];
  let mainSpriteSize: SpriteSize = 16;
  let mainSpritePixels = new Array<number>(256).fill(-1);
  let mainSpriteLayers: SavedPaintLayer[] | undefined;
  let assignedMainSprite = false;

  for (const [path, fileBytes] of entries.entries()) {
    if (createdAssets.length >= 48) break;
    const lower = path.toLowerCase();
    const baseName = path.split('/').pop() ?? path;
    const ext = getExtLower(baseName);
    const baseNoExt = stripExt(baseName);
    const cleanName = baseNoExt.replace(/[_-]+/g, ' ').trim().slice(0, 48) || 'Imported';

    if (ext === 'txt' || ext === 'md') {
      if (lower === 'readme.txt') continue;
      const textAsset = sanitizeProjectAsset({
        id: generateAssetId('text'),
        kind: 'text',
        name: cleanName,
        textBody: decoder.decode(fileBytes).slice(0, 4000),
        updatedAtMs: Date.now(),
      });
      if (textAsset) createdAssets.push(textAsset);
    } else if (IMAGE_EXTS.has(ext)) {
      try {
        const q = await quantizeImageToEhb64(
          new Blob([new Uint8Array(fileBytes)], { type: `image/${ext === 'jpg' ? 'jpeg' : ext}` }),
          { maxW: 640, maxH: 360 }
        );
        const isBackdrop =
          lower.includes('backdrop') ||
          lower.includes('background') ||
          (q.width > 128 || q.height > 128);
        const isTile = !isBackdrop && lower.includes('tile') && q.width <= 64 && q.height <= 64;
        const resolvedKind = isBackdrop ? 'backdrop' : isTile ? 'tile' : 'sprite';
        const layers = serializePaintLayers(
          [{ id: 'layer-1', name: cleanName.slice(0, 32), visible: true, pixels: q.pixels }],
          q.width,
          q.height
        );
        const asset = sanitizeProjectAsset({
          id: generateAssetId(resolvedKind),
          kind: resolvedKind,
          name: cleanName,
          width: q.width,
          height: q.height,
          layers,
          updatedAtMs: Date.now(),
        });
        if (asset) {
          createdAssets.push(asset);
          if (!isBackdrop && !assignedMainSprite) {
            assignedMainSprite = true;
            mainSpriteSize = normalizeSpriteSize(Math.max(q.width, q.height), 16);
            const resampled =
              q.width === mainSpriteSize && q.height === mainSpriteSize
                ? q.pixels
                : resampleBuffer(q.pixels, q.width, q.height, mainSpriteSize, mainSpriteSize);
            mainSpritePixels = toNumberArray(resampled);
            mainSpriteLayers = serializePaintLayers(
              [{ id: 'layer-1', name: 'Main', visible: true, pixels: resampled }],
              mainSpriteSize,
              mainSpriteSize
            );
          }
        }
      } catch {
        // Skip unreadable images
      }
    }
  }

  if (createdAssets.length === 0) {
    throw new Error('No cartridge.pulsar.json or importable PNG/TXT assets found in ZIP.');
  }

  const title = fallbackTitle
    .replace(/\.(pulsar\.)?zip$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .slice(0, 64) || 'Imported Folder';

  const cartridge: CraftCartridge = {
    id: `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    spriteSize: mainSpriteSize,
    spritePixels: mainSpritePixels,
    ...(mainSpriteLayers ? { spriteLayers: mainSpriteLayers } : {}),
    assets: createdAssets,
    stageConfig: {
      bgColorIndex: 1,
      copperEnabled: true,
      spriteSpeed: 4,
      bounceEnabled: true,
      ehbShadows: true,
    },
    updatedAtMs: Date.now(),
  };

  return {
    cartridge,
    summary: `Imported "${title}" from folder ZIP (${createdAssets.length} assets).`,
  };
}
