import type { ProjectAssetSfxKind } from '../types/craft';

export type SfxWaveform = 'square' | 'triangle' | 'sawtooth' | 'sine' | 'noise';

export interface SfxSynthParams {
  waveform: SfxWaveform;
  baseFreq: number; // 40..2200 Hz
  freqEnd: number; // 40..2200 Hz
  attackMs: number; // 0..200 ms
  decayMs: number; // 30..1200 ms
  punch: number; // 0..1 initial transient boost
  vibratoDepth: number; // 0..1
  vibratoHz: number; // 2..24 Hz
  bitCrush: number; // 0..1 retro quantization amount
  lowpassHz: number; // 300..12000 Hz
}

export const SFX_SAMPLE_RATE = 16000;
export const MAX_WAVE_DURATION_SEC = 2.5;
export const MAX_AUDIO_DATA_URL_LEN = 128_000; // ~96 KB raw WAV max per asset
export const MAX_MOD_DATA_URL_LEN = 1_200_000; // ~900 KB raw 4-ch Amiga .MOD max per asset

export const SFX_WAVEFORMS: { id: SfxWaveform; label: string }[] = [
  { id: 'square', label: 'Square' },
  { id: 'triangle', label: 'Tri' },
  { id: 'sawtooth', label: 'Saw' },
  { id: 'sine', label: 'Sine' },
  { id: 'noise', label: 'Noise' },
];

export const SFX_PRESETS: Record<ProjectAssetSfxKind, SfxSynthParams> = {
  jump: {
    waveform: 'square',
    baseFreq: 210,
    freqEnd: 620,
    attackMs: 2,
    decayMs: 160,
    punch: 0.3,
    vibratoDepth: 0.08,
    vibratoHz: 14,
    bitCrush: 0.15,
    lowpassHz: 4800,
  },
  coin: {
    waveform: 'triangle',
    baseFreq: 988,
    freqEnd: 1320,
    attackMs: 1,
    decayMs: 220,
    punch: 0.35,
    vibratoDepth: 0.0,
    vibratoHz: 10,
    bitCrush: 0.05,
    lowpassHz: 9500,
  },
  laser: {
    waveform: 'sawtooth',
    baseFreq: 920,
    freqEnd: 130,
    attackMs: 1,
    decayMs: 180,
    punch: 0.45,
    vibratoDepth: 0.12,
    vibratoHz: 20,
    bitCrush: 0.25,
    lowpassHz: 5200,
  },
  explosion: {
    waveform: 'noise',
    baseFreq: 380,
    freqEnd: 60,
    attackMs: 2,
    decayMs: 420,
    punch: 0.65,
    vibratoDepth: 0.0,
    vibratoHz: 6,
    bitCrush: 0.45,
    lowpassHz: 1600,
  },
  powerup: {
    waveform: 'square',
    baseFreq: 330,
    freqEnd: 880,
    attackMs: 4,
    decayMs: 320,
    punch: 0.25,
    vibratoDepth: 0.35,
    vibratoHz: 18,
    bitCrush: 0.1,
    lowpassHz: 6200,
  },
  bounce: {
    waveform: 'sine',
    baseFreq: 210,
    freqEnd: 95,
    attackMs: 2,
    decayMs: 110,
    punch: 0.5,
    vibratoDepth: 0.0,
    vibratoHz: 8,
    bitCrush: 0.05,
    lowpassHz: 3200,
  },
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function sanitizeSfxSynthParams(raw: unknown): SfxSynthParams | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<SfxSynthParams>;
  const validWf: SfxWaveform[] = ['square', 'triangle', 'sawtooth', 'sine', 'noise'];
  const waveform: SfxWaveform =
    typeof r.waveform === 'string' && validWf.includes(r.waveform as SfxWaveform)
      ? (r.waveform as SfxWaveform)
      : 'square';
  const num = (v: unknown, fallback: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : fallback;
  return {
    waveform,
    baseFreq: Math.round(num(r.baseFreq, 440, 40, 2200)),
    freqEnd: Math.round(num(r.freqEnd, 220, 40, 2200)),
    attackMs: Math.round(num(r.attackMs, 2, 0, 200)),
    decayMs: Math.round(num(r.decayMs, 180, 30, 1200)),
    punch: Number(num(r.punch, 0.25, 0, 1).toFixed(2)),
    vibratoDepth: Number(num(r.vibratoDepth, 0, 0, 1).toFixed(2)),
    vibratoHz: Math.round(num(r.vibratoHz, 12, 2, 24)),
    bitCrush: Number(num(r.bitCrush, 0.1, 0, 1).toFixed(2)),
    lowpassHz: Math.round(num(r.lowpassHz, 6000, 300, 12000)),
  };
}

export function sanitizeAudioDataUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || raw.length === 0) return undefined;
  if (raw.startsWith('data:audio/wav;base64,')) {
    return raw.length <= MAX_AUDIO_DATA_URL_LEN ? raw : undefined;
  }
  if (raw.startsWith('data:audio/x-mod;base64,')) {
    return raw.length <= MAX_MOD_DATA_URL_LEN ? raw : undefined;
  }
  return undefined;
}

export function mutateSfxParams(base: SfxSynthParams, amount = 0.22): SfxSynthParams {
  const jitter = (val: number, span: number, min: number, max: number) =>
    clamp(val + (Math.random() * 2 - 1) * span * amount, min, max);
  return {
    waveform: base.waveform,
    baseFreq: Math.round(jitter(base.baseFreq, 420, 40, 2200)),
    freqEnd: Math.round(jitter(base.freqEnd, 420, 40, 2200)),
    attackMs: Math.round(jitter(base.attackMs, 40, 0, 200)),
    decayMs: Math.round(jitter(base.decayMs, 220, 30, 1200)),
    punch: Number(jitter(base.punch, 0.4, 0, 1).toFixed(2)),
    vibratoDepth: Number(jitter(base.vibratoDepth, 0.35, 0, 1).toFixed(2)),
    vibratoHz: Math.round(jitter(base.vibratoHz, 8, 2, 24)),
    bitCrush: Number(jitter(base.bitCrush, 0.3, 0, 1).toFixed(2)),
    lowpassHz: Math.round(jitter(base.lowpassHz, 3200, 300, 12000)),
  };
}

export function randomizeSfxParams(): SfxSynthParams {
  const wfs: SfxWaveform[] = ['square', 'triangle', 'sawtooth', 'sine', 'noise'];
  const waveform = wfs[Math.floor(Math.random() * wfs.length)];
  const baseFreq = Math.round(80 + Math.random() * 1100);
  const sweepDir = Math.random() < 0.5 ? -1 : 1;
  const freqEnd = Math.round(clamp(baseFreq + sweepDir * (80 + Math.random() * 750), 40, 2200));
  return {
    waveform,
    baseFreq,
    freqEnd,
    attackMs: Math.round(Math.random() * 25),
    decayMs: Math.round(90 + Math.random() * 480),
    punch: Number((Math.random() * 0.7).toFixed(2)),
    vibratoDepth: Number((Math.random() < 0.45 ? Math.random() * 0.6 : 0).toFixed(2)),
    vibratoHz: Math.round(5 + Math.random() * 17),
    bitCrush: Number((Math.random() * 0.55).toFixed(2)),
    lowpassHz: Math.round(900 + Math.random() * 9000),
  };
}

/**
 * Deterministic mono Float32Array synthesis for live waveform display, editing, and WAV export.
 */
export function renderSfxToPcmFloat(
  params: SfxSynthParams,
  sampleRate = SFX_SAMPLE_RATE
): Float32Array {
  const totalSec = clamp((params.attackMs + params.decayMs) / 1000, 0.04, MAX_WAVE_DURATION_SEC);
  const len = Math.max(64, Math.floor(totalSec * sampleRate));
  const out = new Float32Array(len);

  const attackSamples = Math.max(1, Math.floor((params.attackMs / 1000) * sampleRate));
  const decaySamples = Math.max(1, len - attackSamples);
  const lpAlpha = clamp((2 * Math.PI * params.lowpassHz) / (sampleRate + 2 * Math.PI * params.lowpassHz), 0.01, 1);

  let phase = 0;
  let noiseVal = 0;
  let lpPrev = 0;
  let noiseHoldCounter = 0;
  let crushHeld = 0;
  const crushStep = Math.max(1, Math.round(1 + params.bitCrush * 7));
  const quantLevels = Math.max(6, Math.round(128 - params.bitCrush * 116));

  // Deterministic seed so identical parameters draw identical waveforms
  let seed = (params.baseFreq * 131 + params.freqEnd * 31 + params.decayMs * 17) | 0;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) | 0;
    return ((seed >>> 0) / 0xffffffff) * 2 - 1;
  };

  for (let i = 0; i < len; i += 1) {
    const t = i / len;
    const sec = i / sampleRate;

    // Envelope with punch boost during first 20% of decay
    let env: number;
    if (i < attackSamples) {
      env = i / attackSamples;
    } else {
      const dt = (i - attackSamples) / decaySamples;
      env = Math.pow(Math.max(0, 1 - dt), 1.45);
      if (dt < 0.2) {
        env *= 1 + params.punch * (1 - dt / 0.2) * 0.65;
      }
    }

    // Frequency sweep + vibrato
    let freq = params.baseFreq * Math.pow(Math.max(40, params.freqEnd) / Math.max(40, params.baseFreq), t);
    if (params.vibratoDepth > 0) {
      freq *= 1 + Math.sin(2 * Math.PI * params.vibratoHz * sec) * params.vibratoDepth * 0.16;
    }
    freq = clamp(freq, 30, sampleRate * 0.45);

    // Oscillator / noise sample
    let s = 0;
    if (params.waveform === 'noise') {
      const periodSamples = Math.max(1, Math.round(sampleRate / Math.max(40, freq * 2.2)));
      if (noiseHoldCounter <= 0) {
        noiseVal = nextRand();
        noiseHoldCounter = periodSamples;
      } else {
        noiseHoldCounter -= 1;
      }
      s = noiseVal;
    } else {
      phase += freq / sampleRate;
      if (phase >= 1) phase -= Math.floor(phase);
      switch (params.waveform) {
        case 'square':
          s = phase < 0.5 ? 0.85 : -0.85;
          break;
        case 'triangle':
          s = phase < 0.5 ? phase * 4 - 1 : 3 - phase * 4;
          break;
        case 'sawtooth':
          s = phase * 2 - 1;
          break;
        case 'sine':
          s = Math.sin(phase * 2 * Math.PI);
          break;
      }
    }

    // Retro sample-rate reduction & bit-crush
    if (i % crushStep === 0) {
      crushHeld = params.bitCrush > 0.02 ? Math.round(s * quantLevels) / quantLevels : s;
    }
    s = crushHeld;

    // 1-pole lowpass filter
    lpPrev += lpAlpha * (s - lpPrev);
    out[i] = clamp(lpPrev * env * 0.85, -1, 1);
  }

  return normalizePcm(out, 0.92);
}

// --- Mini Wave-Editor pure DSP transforms ---

export function trimPcm(samples: Float32Array, startRatio: number, endRatio: number): Float32Array {
  const s = clamp(startRatio, 0, 0.98);
  const e = clamp(endRatio, s + 0.02, 1);
  const i0 = Math.floor(s * samples.length);
  const i1 = Math.max(i0 + 16, Math.floor(e * samples.length));
  return samples.slice(i0, Math.min(samples.length, i1));
}

export function normalizePcm(samples: Float32Array, targetPeak = 0.94): Float32Array {
  const out = new Float32Array(samples.length);
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }
  if (peak < 0.001) return out;
  const scale = targetPeak / peak;
  for (let i = 0; i < samples.length; i += 1) {
    out[i] = clamp(samples[i] * scale, -1, 1);
  }
  return out;
}

export function reversePcm(samples: Float32Array): Float32Array {
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    out[i] = samples[samples.length - 1 - i];
  }
  return out;
}

export function fadePcm(
  samples: Float32Array,
  edge: 'in' | 'out',
  ratio = 0.25
): Float32Array {
  const out = new Float32Array(samples);
  const span = Math.max(8, Math.floor(samples.length * clamp(ratio, 0.04, 0.9)));
  if (edge === 'in') {
    for (let i = 0; i < span; i += 1) {
      out[i] *= i / span;
    }
  } else {
    const start = samples.length - span;
    for (let i = 0; i < span; i += 1) {
      out[start + i] *= 1 - i / span;
    }
  }
  return out;
}

export function bitCrushPcm(samples: Float32Array, levels = 12, hold = 2): Float32Array {
  const out = new Float32Array(samples.length);
  let held = 0;
  for (let i = 0; i < samples.length; i += 1) {
    if (i % hold === 0) {
      held = Math.round(samples[i] * levels) / levels;
    }
    out[i] = held;
  }
  return out;
}

export function gainScalePcm(samples: Float32Array, factor: number): Float32Array {
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    out[i] = clamp(samples[i] * factor, -1, 1);
  }
  return out;
}

/**
 * Encodes mono Float32Array into compact 8-bit unsigned PCM WAV (ideal for 16-bit retro SFX).
 * At 16 kHz mono 8-bit, 0.5 s = only ~8 KB raw (~11 KB base64).
 */
export function pcmFloatToWavBytes(samples: Float32Array, sampleRate = SFX_SAMPLE_RATE): Uint8Array {
  const dataLen = samples.length;
  const buf = new ArrayBuffer(44 + dataLen);
  const view = new DataView(buf);
  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(off + i, str.charCodeAt(i));
    }
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataLen, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // byte rate (mono 8-bit)
  view.setUint16(32, 1, true); // block align
  view.setUint16(34, 8, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataLen, true);

  for (let i = 0; i < dataLen; i += 1) {
    const u8 = Math.round((clamp(samples[i], -1, 1) * 0.5 + 0.5) * 255);
    view.setUint8(44 + i, clamp(u8, 0, 255));
  }
  return new Uint8Array(buf);
}

export function pcmFloatToWavDataUrl(
  samples: Float32Array,
  sampleRate = SFX_SAMPLE_RATE
): { dataUrl: string; sampleRate: number } {
  // Automatically downsample if needed to stay safely within MAX_AUDIO_DATA_URL_LEN
  let working = samples;
  let rate = sampleRate;
  const maxRawBytes = Math.floor((MAX_AUDIO_DATA_URL_LEN - 32) * 0.75) - 44;
  if (working.length > maxRawBytes) {
    const ratio = working.length / maxRawBytes;
    const nextRate = Math.max(8000, Math.round(rate / ratio));
    const nextLen = Math.min(maxRawBytes, Math.floor((working.length * nextRate) / rate));
    const resampled = new Float32Array(nextLen);
    for (let i = 0; i < nextLen; i += 1) {
      const srcIdx = Math.min(working.length - 1, Math.floor((i * working.length) / nextLen));
      resampled[i] = working[srcIdx];
    }
    working = resampled;
    rate = nextRate;
  }

  const bytes = pcmFloatToWavBytes(working, rate);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return {
    dataUrl: `data:audio/wav;base64,${btoa(binary)}`,
    sampleRate: rate,
  };
}

export function wavDataUrlToPcmFloat(dataUrl: string): { samples: Float32Array; sampleRate: number } | null {
  try {
    if (!dataUrl.startsWith('data:audio/wav;base64,')) return null;
    const b64 = dataUrl.slice('data:audio/wav;base64,'.length);
    const bin = atob(b64);
    if (bin.length < 44) return null;
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const view = new DataView(bytes.buffer);
    const channels = view.getUint16(22, true) || 1;
    const sampleRate = view.getUint32(24, true) || SFX_SAMPLE_RATE;
    const bits = view.getUint16(34, true) || 8;

    // Locate 'data' chunk safely
    let offset = 12;
    let dataOffset = 44;
    let dataSize = bytes.length - 44;
    while (offset + 8 <= bytes.length) {
      const id = String.fromCharCode(
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3]
      );
      const size = view.getUint32(offset + 4, true);
      if (id === 'data') {
        dataOffset = offset + 8;
        dataSize = Math.min(size, bytes.length - dataOffset);
        break;
      }
      offset += 8 + size;
    }

    const bytesPerSample = Math.max(1, bits / 8);
    const frameCount = Math.floor(dataSize / (bytesPerSample * channels));
    if (frameCount <= 0) return null;
    const out = new Float32Array(frameCount);
    for (let i = 0; i < frameCount; i += 1) {
      const pos = dataOffset + i * bytesPerSample * channels;
      if (bits === 8) {
        out[i] = (bytes[pos] - 128) / 128;
      } else if (bits === 16) {
        out[i] = view.getInt16(pos, true) / 32768;
      }
    }
    return { samples: out, sampleRate };
  } catch {
    return null;
  }
}

export async function decodeAudioFileToMonoPcm(
  file: File,
  targetRate = SFX_SAMPLE_RATE,
  maxSec = MAX_WAVE_DURATION_SEC
): Promise<{ samples: Float32Array; sampleRate: number }> {
  const arrBuf = await file.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API unavailable in this browser.');
  }
  const tmpCtx = new AudioCtx();
  try {
    const decoded = await tmpCtx.decodeAudioData(arrBuf.slice(0));
    const ch0 = decoded.getChannelData(0);
    const ch1 = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : null;
    const cappedDur = Math.min(maxSec, decoded.duration);
    const outLen = Math.max(64, Math.floor(cappedDur * targetRate));
    const out = new Float32Array(outLen);
    const srcLen = Math.min(decoded.length, Math.floor(cappedDur * decoded.sampleRate));

    for (let i = 0; i < outLen; i += 1) {
      const srcPos = (i * srcLen) / outLen;
      const idx = Math.min(srcLen - 1, Math.floor(srcPos));
      out[i] = ch1 ? (ch0[idx] + ch1[idx]) * 0.5 : ch0[idx];
    }
    return { samples: normalizePcm(out, 0.94), sampleRate: targetRate };
  } finally {
    await tmpCtx.close().catch(() => {});
  }
}
