import { pcm8ToAudioBuffer } from './audioDecoder';
import {
  AMIGA_C3_RATE,
  DEFAULT_CHANNEL_PANNING,
  MAX_MOD_SAMPLES,
  PATTERN_ROWS,
  TRACKER_CHANNELS,
  createEmptyCell,
  createEmptyPattern,
  createEmptySample,
  noteIndexToPeriod,
  periodToNoteIndex,
  type TrackerNoteCell,
  type TrackerPattern,
  type TrackerSample,
  type TrackerSong,
} from './types';

const MOD_31_SIGNATURES = new Set(['M.K.', 'M!K!', 'FLT4', '4CHN', '4FLT', 'EXO4', 'OCTA']);

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let s = '';
  const end = Math.min(bytes.length, offset + length);
  for (let i = offset; i < end; i += 1) {
    const c = bytes[i];
    if (c === 0) break;
    s += c >= 32 && c < 127 ? String.fromCharCode(c) : ' ';
  }
  return s.trimEnd();
}

function writeAscii(bytes: Uint8Array, offset: number, length: number, text: string): void {
  for (let i = 0; i < length; i += 1) {
    bytes[offset + i] = i < text.length ? text.charCodeAt(i) & 0x7f : 0;
  }
}

/**
 * Parse a classic Amiga ProTracker/Soundtracker .MOD file (31-sample or 15-sample).
 */
export function parseMODFile(ctx: BaseAudioContext, arrayBuffer: ArrayBuffer): TrackerSong {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  if (bytes.length < 600) {
    throw new Error('File is too small to be a valid .MOD module.');
  }

  let sampleCount = 15;
  let signatureOffset = -1;
  if (bytes.length >= 1084) {
    const sig = readAscii(bytes, 1080, 4);
    if (MOD_31_SIGNATURES.has(sig)) {
      sampleCount = 31;
      signatureOffset = 1080;
    } else if (sig.startsWith('6CHN') || sig.startsWith('8CHN') || sig.startsWith('FLT8')) {
      throw new Error(`Unsupported MOD format "${sig}" (Pulsar 16 supports 4-channel MODs).`);
    }
  }

  const title = readAscii(bytes, 0, 20) || 'Untitled MOD';

  interface RawSampleHeader {
    name: string;
    length: number;
    finetune: number;
    volume: number;
    loopStart: number;
    loopLength: number;
  }

  const headers: RawSampleHeader[] = [];
  let offset = 20;
  for (let i = 0; i < sampleCount; i += 1) {
    const name = readAscii(bytes, offset, 22);
    const lengthWords = view.getUint16(offset + 22, false);
    const rawFinetune = bytes[offset + 24] & 0x0f;
    const finetune = rawFinetune > 7 ? rawFinetune - 16 : rawFinetune;
    const volume = Math.min(64, bytes[offset + 25]);
    const loopStartWords = view.getUint16(offset + 26, false);
    const loopLenWords = view.getUint16(offset + 28, false);
    headers.push({
      name,
      length: lengthWords * 2,
      finetune,
      volume,
      loopStart: loopStartWords * 2,
      loopLength: loopLenWords * 2,
    });
    offset += 30;
  }

  const songLength = Math.max(1, Math.min(128, bytes[offset] || 1));
  // byte offset + 1 is restart position (ignored in standard PT)
  offset += 2;

  const orderTable: number[] = [];
  let maxPattern = 0;
  for (let i = 0; i < 128; i += 1) {
    const p = bytes[offset + i] ?? 0;
    if (i < songLength) {
      orderTable.push(p);
    }
    if (p > maxPattern) maxPattern = p;
  }
  offset += 128;

  if (signatureOffset >= 0) {
    offset = 1084;
  }

  const patternCount = maxPattern + 1;
  const patterns: TrackerPattern[] = [];

  for (let p = 0; p < patternCount; p += 1) {
    const pat = createEmptyPattern();
    for (let r = 0; r < PATTERN_ROWS; r += 1) {
      for (let ch = 0; ch < TRACKER_CHANNELS; ch += 1) {
        if (offset + 4 > bytes.length) {
          pat.rows[r][ch] = createEmptyCell();
          offset += 4;
          continue;
        }
        const b0 = bytes[offset];
        const b1 = bytes[offset + 1];
        const b2 = bytes[offset + 2];
        const b3 = bytes[offset + 3];
        offset += 4;

        const sample = (b0 & 0xf0) | ((b2 >> 4) & 0x0f);
        const period = ((b0 & 0x0f) << 8) | b1;
        const effect = b2 & 0x0f;
        const param = b3;
        const note = period > 0 ? periodToNoteIndex(period) : 0;

        pat.rows[r][ch] = {
          note,
          period,
          sample: sample <= MAX_MOD_SAMPLES ? sample : 0,
          effect,
          param,
        };
      }
    }
    patterns.push(pat);
  }

  // Parse signed 8-bit PCM sample data
  const samples: TrackerSample[] = [];
  for (let i = 0; i < MAX_MOD_SAMPLES; i += 1) {
    if (i >= sampleCount) {
      samples.push(createEmptySample(i + 1));
      continue;
    }
    const h = headers[i];
    const len = h.length;
    if (len <= 0 || offset >= bytes.length) {
      const empty = createEmptySample(i + 1);
      empty.name = h.name;
      empty.finetune = h.finetune;
      empty.volume = h.volume;
      empty.panning = DEFAULT_CHANNEL_PANNING[i % 4] ?? 0;
      samples.push(empty);
      continue;
    }

    const avail = Math.min(len, bytes.length - offset);
    const pcm8 = new Int8Array(avail);
    for (let s = 0; s < avail; s += 1) {
      const u = bytes[offset + s];
      pcm8[s] = u > 127 ? u - 256 : u;
    }
    offset += avail;

    // ProTracker loop rule: repeat length > 2 bytes enables looping
    let loopStart = h.loopStart;
    let loopLength = h.loopLength;
    let loopEnabled = loopLength > 2;
    if (loopEnabled) {
      if (loopStart >= avail) {
        loopStart = 0;
      }
      if (loopStart + loopLength > avail) {
        loopLength = Math.max(0, avail - loopStart);
      }
      if (loopLength <= 2) {
        loopEnabled = false;
        loopStart = 0;
        loopLength = 0;
      }
    } else {
      loopStart = 0;
      loopLength = 0;
    }

    const buffer = pcm8ToAudioBuffer(ctx, pcm8, AMIGA_C3_RATE);
    samples.push({
      index: i + 1,
      name: h.name,
      length: avail,
      finetune: h.finetune,
      volume: h.volume,
      loopStart,
      loopLength,
      loopEnabled,
      panning: DEFAULT_CHANNEL_PANNING[i % 4] ?? 0,
      isAmigaModSample: true,
      pcm8,
      buffer,
    });
  }

  return {
    title,
    bpm: 125,
    speed: 6,
    order: orderTable.length > 0 ? orderTable : [0],
    patterns: patterns.length > 0 ? patterns : [createEmptyPattern()],
    samples,
  };
}

/**
 * Export a TrackerSong as a standard 31-sample 4-channel ProTracker "M.K." .MOD file.
 */
export function exportMODFile(song: TrackerSong): ArrayBuffer {
  // Normalize sample lengths to even bytes (max 65534 * 2 bytes per PT spec)
  const sampleChunks: Uint8Array[] = [];
  for (let i = 0; i < MAX_MOD_SAMPLES; i += 1) {
    const s = song.samples[i];
    if (!s || !s.pcm8 || s.pcm8.length === 0) {
      sampleChunks.push(new Uint8Array(0));
      continue;
    }
    const maxLen = Math.min(s.pcm8.length, 131070);
    const evenLen = maxLen & ~1;
    const chunk = new Uint8Array(evenLen);
    for (let j = 0; j < evenLen; j += 1) {
      chunk[j] = s.pcm8[j] & 0xff;
    }
    sampleChunks.push(chunk);
  }

  const patternCount = Math.max(1, song.patterns.length);
  const patternBytes = patternCount * PATTERN_ROWS * TRACKER_CHANNELS * 4;
  const totalSampleBytes = sampleChunks.reduce((acc, c) => acc + c.length, 0);
  const totalSize = 1084 + patternBytes + totalSampleBytes;

  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);

  writeAscii(out, 0, 20, song.title || 'PULSAR16 MOD');

  let pos = 20;
  for (let i = 0; i < MAX_MOD_SAMPLES; i += 1) {
    const s = song.samples[i];
    const chunk = sampleChunks[i];
    writeAscii(out, pos, 22, s?.name ?? '');
    view.setUint16(pos + 22, Math.floor(chunk.length / 2), false);
    const ft = s ? Math.max(-8, Math.min(7, Math.round(s.finetune))) : 0;
    out[pos + 24] = ft < 0 ? ft + 16 : ft;
    out[pos + 25] = s ? Math.max(0, Math.min(64, Math.round(s.volume))) : 64;

    if (s && s.loopEnabled && s.loopLength > 2 && chunk.length > 2) {
      const ls = Math.max(0, Math.min(chunk.length - 2, s.loopStart & ~1));
      const ll = Math.max(2, Math.min(chunk.length - ls, s.loopLength & ~1));
      view.setUint16(pos + 26, Math.floor(ls / 2), false);
      view.setUint16(pos + 28, Math.floor(ll / 2), false);
    } else {
      view.setUint16(pos + 26, 0, false);
      view.setUint16(pos + 28, 1, false);
    }
    pos += 30;
  }

  const orderLen = Math.max(1, Math.min(128, song.order.length));
  out[pos] = orderLen;
  out[pos + 1] = 127; // restart marker
  pos += 2;

  for (let i = 0; i < 128; i += 1) {
    out[pos + i] = i < orderLen ? Math.max(0, Math.min(patternCount - 1, song.order[i] ?? 0)) : 0;
  }
  pos += 128;

  writeAscii(out, 1080, 4, 'M.K.');
  pos = 1084;

  // Preserve non-default song BPM (125) inside the .MOD file via row-0 Fxx command if absent
  const targetBpm = Math.max(32, Math.min(255, Math.round(song.bpm || 125)));
  const firstPatIdx = Math.max(0, Math.min(patternCount - 1, song.order[0] ?? 0));
  const injectBpmRow = targetBpm !== 125 ? song.patterns[firstPatIdx]?.rows[0] : null;
  let hasRow0Bpm = false;
  let freeBpmCh = -1;
  if (injectBpmRow) {
    for (let ch = 0; ch < TRACKER_CHANNELS; ch += 1) {
      const c = injectBpmRow[ch];
      if (c && c.effect === 0x0f && c.param >= 0x20) {
        hasRow0Bpm = true;
        break;
      }
      if (freeBpmCh === -1 && (!c || (c.effect === 0 && c.param === 0))) {
        freeBpmCh = ch;
      }
    }
  }

  for (let p = 0; p < patternCount; p += 1) {
    const pat = song.patterns[p];
    for (let r = 0; r < PATTERN_ROWS; r += 1) {
      for (let ch = 0; ch < TRACKER_CHANNELS; ch += 1) {
        const cell: TrackerNoteCell = pat?.rows[r]?.[ch] ?? createEmptyCell();
        const sample = Math.max(0, Math.min(31, cell.sample || 0));
        const period =
          cell.period > 0
            ? cell.period
            : cell.note > 0
              ? noteIndexToPeriod(cell.note, song.samples[sample - 1]?.finetune ?? 0)
              : 0;
        let effect = cell.effect & 0x0f;
        let param = cell.param & 0xff;
        if (
          targetBpm !== 125 &&
          !hasRow0Bpm &&
          p === firstPatIdx &&
          r === 0 &&
          ch === freeBpmCh
        ) {
          effect = 0x0f;
          param = targetBpm;
        }

        out[pos] = (sample & 0xf0) | ((period >> 8) & 0x0f);
        out[pos + 1] = period & 0xff;
        out[pos + 2] = ((sample & 0x0f) << 4) | effect;
        out[pos + 3] = param;
        pos += 4;
      }
    }
  }

  for (const chunk of sampleChunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }

  return out.buffer;
}

/**
 * Encode an AudioBuffer into a standard 16-bit PCM WAV ArrayBuffer.
 */
export function audioBufferToWav(buffer: AudioBuffer): ArrayBuffer {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c += 1) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < length; i += 1) {
    for (let c = 0; c < numChannels; c += 1) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return out;
}

export function triggerBinaryDownload(data: ArrayBuffer, fileName: string, mime = 'application/octet-stream'): void {
  const blob = new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
