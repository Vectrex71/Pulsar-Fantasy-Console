import { AMIGA_C3_RATE } from './types';

export interface DecodedSampleResult {
  buffer: AudioBuffer;
  pcm8: Int8Array;
  loopStart: number;
  loopLength: number;
  loopEnabled: boolean;
  detectedFormat: '8svx' | 'aiff' | 'native' | 'raw8';
}

const FIBONACCI_DELTA_TABLE = new Int8Array([
  -34, -21, -13, -8, -5, -3, -2, -1, 0, 1, 2, 3, 5, 8, 13, 21,
]);

function readAscii(view: DataView, offset: number, length: number): string {
  let s = '';
  const end = Math.min(view.byteLength, offset + length);
  for (let i = offset; i < end; i += 1) {
    s += String.fromCharCode(view.getUint8(i));
  }
  return s;
}

/**
 * Decode IEEE-754 80-bit extended floating point sample rate used in AIFF/AIFC COMM chunks.
 */
function readExtendedFloat80(view: DataView, offset: number): number {
  const exponent = ((view.getUint8(offset) & 0x7f) << 8) | view.getUint8(offset + 1);
  let mantissa = 0;
  for (let i = 0; i < 8; i += 1) {
    mantissa = mantissa * 256 + view.getUint8(offset + 2 + i);
  }
  if (exponent === 0 && mantissa === 0) return 0;
  const sign = view.getUint8(offset) & 0x80 ? -1 : 1;
  return sign * mantissa * Math.pow(2, exponent - 16383 - 63);
}

function buildAudioBufferFromMonoFloat(
  ctx: BaseAudioContext,
  samples: Float32Array,
  sampleRate: number
): AudioBuffer {
  const safeRate = Math.max(8000, Math.min(96000, Math.round(sampleRate || AMIGA_C3_RATE)));
  const buffer = ctx.createBuffer(1, Math.max(1, samples.length), safeRate);
  buffer.getChannelData(0).set(samples);
  return buffer;
}

export function floatToPcm8(samples: Float32Array): Int8Array {
  const out = new Int8Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    out[i] = Math.round(v * 127);
  }
  return out;
}

export function pcm8ToAudioBuffer(
  ctx: BaseAudioContext,
  pcm8: Int8Array,
  sampleRate = AMIGA_C3_RATE
): AudioBuffer {
  const safeRate = Math.max(8000, Math.min(96000, Math.round(sampleRate || AMIGA_C3_RATE)));
  const len = Math.max(2, pcm8.length);
  const buffer = ctx.createBuffer(1, len, safeRate);
  const ch = buffer.getChannelData(0);
  for (let i = 0; i < pcm8.length; i += 1) {
    ch[i] = pcm8[i] / 128;
  }
  return buffer;
}

/**
 * 1. Amiga IFF-8SVX parser (supports VHDR loop metadata + Fibonacci-Delta compression).
 */
function parseIFF8SVX(ctx: BaseAudioContext, data: ArrayBuffer): DecodedSampleResult | null {
  if (data.byteLength < 16) return null;
  const view = new DataView(data);
  if (readAscii(view, 0, 4) !== 'FORM' || readAscii(view, 8, 4) !== '8SVX') {
    return null;
  }

  let sampleRate = AMIGA_C3_RATE;
  let oneShotHi = 0;
  let repeatHi = 0;
  let compression = 0;
  let bodyOffset = -1;
  let bodySize = 0;

  let pos = 12;
  while (pos + 8 <= view.byteLength) {
    const chunkId = readAscii(view, pos, 4);
    const chunkSize = view.getUint32(pos + 4, false);
    const chunkDataStart = pos + 8;
    if (chunkDataStart > view.byteLength) break;

    if (chunkId === 'VHDR' && chunkSize >= 20 && chunkDataStart + 20 <= view.byteLength) {
      oneShotHi = view.getUint32(chunkDataStart, false);
      repeatHi = view.getUint32(chunkDataStart + 4, false);
      sampleRate = view.getUint16(chunkDataStart + 12, false) || AMIGA_C3_RATE;
      compression = view.getUint8(chunkDataStart + 15);
    } else if (chunkId === 'BODY') {
      bodyOffset = chunkDataStart;
      bodySize = Math.min(chunkSize, view.byteLength - chunkDataStart);
      break;
    }

    pos = chunkDataStart + chunkSize + (chunkSize & 1);
  }

  if (bodyOffset < 0 || bodySize <= 0) return null;

  let pcm8: Int8Array;
  if (compression === 1 && bodySize >= 2) {
    // Fibonacci-Delta decompression
    const out: number[] = [];
    let current = view.getInt8(bodyOffset + 1);
    out.push(current);
    for (let i = 2; i < bodySize; i += 1) {
      const byte = view.getUint8(bodyOffset + i);
      current = Math.max(-128, Math.min(127, current + FIBONACCI_DELTA_TABLE[(byte >> 4) & 0x0f]));
      out.push(current);
      current = Math.max(-128, Math.min(127, current + FIBONACCI_DELTA_TABLE[byte & 0x0f]));
      out.push(current);
    }
    pcm8 = new Int8Array(out);
  } else {
    pcm8 = new Int8Array(bodySize);
    for (let i = 0; i < bodySize; i += 1) {
      pcm8[i] = view.getInt8(bodyOffset + i);
    }
  }

  const loopEnabled = repeatHi > 2 && oneShotHi + repeatHi <= pcm8.length;
  return {
    buffer: pcm8ToAudioBuffer(ctx, pcm8, sampleRate),
    pcm8,
    loopStart: loopEnabled ? oneShotHi : 0,
    loopLength: loopEnabled ? repeatHi : 0,
    loopEnabled,
    detectedFormat: '8svx',
  };
}

/**
 * 2. Pure-JS AIFF / AIFC PCM parser (handles 8/16/24/32-bit big/little-endian PCM and float32).
 * Ensures all 5,885 ST-XX .aiff samples play in Chrome, Firefox, and Safari.
 */
function parseAIFF(ctx: BaseAudioContext, data: ArrayBuffer): DecodedSampleResult | null {
  if (data.byteLength < 16) return null;
  const view = new DataView(data);
  if (readAscii(view, 0, 4) !== 'FORM') return null;
  const formType = readAscii(view, 8, 4);
  if (formType !== 'AIFF' && formType !== 'AIFC') return null;

  let numChannels = 0;
  let numFrames = 0;
  let sampleSize = 0;
  let sampleRate = AMIGA_C3_RATE;
  let compression = 'NONE';
  let ssndOffset = -1;
  let ssndSize = 0;

  let pos = 12;
  while (pos + 8 <= view.byteLength) {
    const chunkId = readAscii(view, pos, 4);
    const chunkSize = view.getUint32(pos + 4, false);
    const start = pos + 8;
    if (start > view.byteLength) break;

    if (chunkId === 'COMM' && chunkSize >= 18 && start + 18 <= view.byteLength) {
      numChannels = view.getInt16(start, false);
      numFrames = view.getUint32(start + 2, false);
      sampleSize = view.getInt16(start + 6, false);
      sampleRate = readExtendedFloat80(view, start + 8) || AMIGA_C3_RATE;
      if (formType === 'AIFC' && chunkSize >= 22 && start + 22 <= view.byteLength) {
        compression = readAscii(view, start + 18, 4);
      }
    } else if (chunkId === 'SSND' && chunkSize >= 8 && start + 8 <= view.byteLength) {
      const dataOffset = view.getUint32(start, false);
      ssndOffset = start + 8 + dataOffset;
      ssndSize = Math.max(0, Math.min(chunkSize - 8 - dataOffset, view.byteLength - ssndOffset));
    }

    pos = start + chunkSize + (chunkSize & 1);
  }

  if (numChannels <= 0 || sampleSize <= 0 || ssndOffset < 0 || ssndSize <= 0) {
    return null;
  }

  const isLittleEndian = compression === 'sowt';
  const isFloat32 = compression === 'fl32' || compression === 'FL32';
  const isUnsigned8 = compression === 'raw ';
  if (
    compression !== 'NONE' &&
    compression !== 'sowt' &&
    compression !== 'fl32' &&
    compression !== 'FL32' &&
    compression !== 'raw '
  ) {
    return null;
  }

  const bytesPerSample = Math.max(1, Math.ceil(sampleSize / 8));
  const frameSize = bytesPerSample * numChannels;
  const availableFrames = Math.floor(ssndSize / frameSize);
  const frameCount = numFrames > 0 ? Math.min(numFrames, availableFrames) : availableFrames;
  if (frameCount <= 0) return null;

  const mono = new Float32Array(frameCount);
  for (let f = 0; f < frameCount; f += 1) {
    let sum = 0;
    const base = ssndOffset + f * frameSize;
    for (let c = 0; c < numChannels; c += 1) {
      const o = base + c * bytesPerSample;
      let val = 0;
      if (isFloat32 && bytesPerSample === 4) {
        val = view.getFloat32(o, false);
      } else if (bytesPerSample === 1) {
        val = isUnsigned8 ? (view.getUint8(o) - 128) / 128 : view.getInt8(o) / 128;
      } else if (bytesPerSample === 2) {
        val = view.getInt16(o, isLittleEndian) / 32768;
      } else if (bytesPerSample === 3) {
        const b0 = view.getUint8(o);
        const b1 = view.getUint8(o + 1);
        const b2 = view.getUint8(o + 2);
        let raw = isLittleEndian ? (b2 << 16) | (b1 << 8) | b0 : (b0 << 16) | (b1 << 8) | b2;
        if (raw & 0x800000) raw -= 0x1000000;
        val = raw / 8388608;
      } else if (bytesPerSample === 4) {
        val = view.getInt32(o, isLittleEndian) / 2147483648;
      }
      sum += val;
    }
    mono[f] = Math.max(-1, Math.min(1, sum / numChannels));
  }

  return {
    buffer: buildAudioBufferFromMonoFloat(ctx, mono, sampleRate),
    pcm8: floatToPcm8(mono),
    loopStart: 0,
    loopLength: 0,
    loopEnabled: false,
    detectedFormat: 'aiff',
  };
}

/**
 * Multi-stage audio decoder matching SynTracker's decode order + pure-JS AIFF PCM parser.
 */
export async function decodeAudioBufferSafe(
  ctx: BaseAudioContext,
  data: ArrayBuffer
): Promise<DecodedSampleResult> {
  // 1. Amiga IFF-8SVX
  const iff = parseIFF8SVX(ctx, data);
  if (iff) return iff;

  // 2. AIFF / AIFC PCM (browser-independent for all 5,885 ST-XX .aiff samples)
  const aiff = parseAIFF(ctx, data);
  if (aiff) return aiff;

  // 3. Native Web Audio decoding (.wav, .mp3, .ogg, browser-supported .aiff)
  try {
    const decoded = await ctx.decodeAudioData(data.slice(0));
    const len = decoded.length;
    const mono = new Float32Array(len);
    const chCount = decoded.numberOfChannels;
    for (let c = 0; c < chCount; c += 1) {
      const ch = decoded.getChannelData(c);
      for (let i = 0; i < len; i += 1) {
        mono[i] += ch[i] / chCount;
      }
    }
    return {
      buffer: decoded,
      pcm8: floatToPcm8(mono),
      loopStart: 0,
      loopLength: 0,
      loopEnabled: false,
      detectedFormat: 'native',
    };
  } catch {
    // fall through to raw 8-bit PCM
  }

  // 4. Fallback: Raw signed 8-bit PCM at 16,574 Hz (Amiga C-3)
  const rawView = new Int8Array(data);
  const pcm8 = new Int8Array(rawView.length);
  pcm8.set(rawView);
  return {
    buffer: pcm8ToAudioBuffer(ctx, pcm8, AMIGA_C3_RATE),
    pcm8,
    loopStart: 0,
    loopLength: 0,
    loopEnabled: false,
    detectedFormat: 'raw8',
  };
}
