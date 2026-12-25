export const PAL_CLOCK = 7093789.2;
export const AMIGA_C2_RATE = 8287.1369; // PAL_CLOCK / (428 * 2)
export const AMIGA_C3_RATE = 16574.2738; // PAL_CLOCK / (214 * 2)
export const MAX_MOD_SAMPLES = 31;
export const PATTERN_ROWS = 64;
export const TRACKER_CHANNELS = 4;

// Standard ProTracker 2.3d period table (finetune 0, C-1..B-3 = 36 notes)
export const PROTRACKER_PERIODS_FT0: readonly number[] = [
  // Octave 1 (index 0..11, note 1..12)
  856, 808, 762, 720, 678, 640, 604, 570, 538, 508, 480, 453,
  // Octave 2 (index 12..23, note 13..24)
  428, 404, 381, 360, 339, 320, 302, 285, 269, 254, 240, 226,
  // Octave 3 (index 24..35, note 25..36)
  214, 202, 190, 180, 170, 160, 151, 143, 135, 127, 120, 113,
];

// Full 16 finetune tables (0..7 = +0..+7, 8..15 = -8..-1) from ProTracker specification
export const PROTRACKER_FINETUNE_TABLES: readonly (readonly number[])[] = [
  [856, 808, 762, 720, 678, 640, 604, 570, 538, 508, 480, 453, 428, 404, 381, 360, 339, 320, 302, 285, 269, 254, 240, 226, 214, 202, 190, 180, 170, 160, 151, 143, 135, 127, 120, 113],
  [850, 802, 757, 715, 674, 637, 601, 567, 535, 505, 477, 450, 425, 401, 379, 357, 337, 318, 300, 284, 268, 253, 239, 225, 213, 201, 189, 179, 169, 159, 150, 142, 134, 126, 119, 113],
  [844, 796, 752, 709, 670, 632, 597, 563, 532, 502, 474, 447, 422, 398, 376, 355, 335, 316, 298, 282, 266, 251, 237, 224, 211, 199, 188, 177, 167, 158, 149, 141, 133, 125, 118, 112],
  [838, 791, 746, 704, 665, 628, 592, 559, 528, 498, 470, 444, 419, 395, 373, 352, 332, 314, 296, 280, 264, 249, 235, 222, 209, 198, 187, 176, 166, 157, 148, 140, 132, 125, 118, 111],
  [832, 785, 741, 699, 660, 623, 588, 555, 524, 495, 467, 441, 416, 392, 370, 350, 330, 312, 294, 278, 262, 247, 233, 220, 208, 196, 185, 175, 165, 156, 147, 139, 131, 124, 117, 110],
  [826, 779, 736, 694, 655, 619, 584, 551, 520, 491, 463, 437, 413, 390, 368, 347, 328, 309, 292, 276, 260, 245, 232, 219, 206, 195, 184, 174, 164, 155, 146, 138, 130, 123, 116, 109],
  [820, 774, 730, 689, 651, 614, 580, 547, 516, 487, 460, 434, 410, 387, 365, 345, 325, 307, 290, 274, 258, 244, 230, 217, 205, 193, 183, 172, 163, 154, 145, 137, 129, 122, 115, 109],
  [814, 768, 725, 684, 646, 610, 575, 543, 513, 484, 457, 431, 407, 384, 363, 342, 323, 305, 288, 272, 256, 242, 228, 216, 204, 192, 181, 171, 161, 152, 144, 136, 128, 121, 114, 108],
  [907, 856, 808, 762, 720, 678, 640, 604, 570, 538, 508, 480, 453, 428, 404, 381, 360, 339, 320, 302, 285, 269, 254, 240, 226, 214, 202, 190, 180, 170, 160, 151, 143, 135, 127, 120],
  [900, 850, 802, 757, 715, 675, 636, 601, 567, 535, 505, 477, 450, 425, 401, 379, 357, 337, 318, 300, 284, 268, 253, 238, 225, 212, 200, 189, 179, 169, 159, 150, 142, 134, 126, 119],
  [894, 844, 796, 752, 709, 670, 632, 597, 563, 532, 502, 474, 447, 422, 398, 376, 355, 335, 316, 298, 282, 266, 251, 237, 223, 211, 199, 188, 177, 167, 158, 149, 141, 133, 125, 118],
  [887, 838, 791, 746, 704, 665, 628, 592, 559, 528, 498, 470, 444, 419, 395, 373, 352, 332, 314, 296, 280, 264, 249, 235, 222, 209, 198, 187, 176, 166, 157, 148, 140, 132, 125, 118],
  [881, 832, 785, 741, 699, 660, 623, 588, 555, 524, 494, 467, 441, 416, 392, 370, 350, 330, 312, 294, 278, 262, 247, 233, 220, 208, 196, 185, 175, 165, 156, 147, 139, 131, 123, 117],
  [875, 826, 779, 736, 694, 655, 619, 584, 551, 520, 491, 463, 437, 413, 390, 368, 347, 328, 309, 292, 276, 260, 245, 232, 219, 206, 195, 184, 174, 164, 155, 146, 138, 130, 123, 116],
  [868, 820, 774, 730, 689, 651, 614, 580, 547, 516, 487, 460, 434, 410, 387, 365, 345, 325, 307, 290, 274, 258, 244, 230, 217, 205, 193, 183, 172, 163, 154, 145, 137, 129, 122, 115],
  [862, 814, 768, 725, 684, 646, 610, 575, 543, 513, 484, 457, 431, 407, 384, 363, 342, 323, 305, 288, 272, 256, 242, 228, 216, 203, 192, 181, 171, 161, 152, 144, 136, 128, 121, 114],
];

export const NOTE_NAMES: readonly string[] = [
  'C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-',
];

// Amiga LRRL hardware panning default
export const DEFAULT_CHANNEL_PANNING: readonly number[] = [-0.5, 0.5, 0.5, -0.5];

export interface TrackerNoteCell {
  /** 1..36 (C-1..B-3) or 0 for empty */
  note: number;
  /** Original raw period from MOD if loaded (for 1:1 accuracy) */
  period: number;
  /** 1..31 or 0 for none */
  sample: number;
  /** 0x0..0xF */
  effect: number;
  /** 0x00..0xFF */
  param: number;
}

export interface TrackerSample {
  /** 1-based slot (1..31) */
  index: number;
  name: string;
  /** Sample length in bytes (for PCM8) or frames */
  length: number;
  /** Signed finetune -8..+7 */
  finetune: number;
  /** ProTracker volume 0..64 */
  volume: number;
  /** Loop start in samples */
  loopStart: number;
  /** Loop length in samples */
  loopLength: number;
  loopEnabled: boolean;
  /** -1 (L) .. +1 (R) */
  panning: number;
  /**
   * True when loaded from a classic Amiga .MOD (playbackRate = paulaFreq / buffer.sampleRate).
   * False for ST-XX / WAV / AIFF samples (playbackRate = paulaFreq / AMIGA_C2_RATE).
   */
  isAmigaModSample: boolean;
  sourceDiskId?: string;
  sourceFileName?: string;
  /** Decoded PCM8 mono data (used for .MOD export and fast waveform rendering) */
  pcm8: Int8Array | null;
  buffer: AudioBuffer | null;
}

export interface TrackerPattern {
  rows: TrackerNoteCell[][]; // [64][4]
}

export interface TrackerSong {
  title: string;
  bpm: number;
  speed: number;
  order: number[];
  patterns: TrackerPattern[];
  samples: TrackerSample[]; // always 31 entries (index 1..31)
}

export interface StDiskEntry {
  id: string;
  name: string;
  count: number;
  samples: string[];
}

export function createEmptyCell(): TrackerNoteCell {
  return { note: 0, period: 0, sample: 0, effect: 0, param: 0 };
}

export function createEmptyPattern(): TrackerPattern {
  return {
    rows: Array.from({ length: PATTERN_ROWS }, () =>
      Array.from({ length: TRACKER_CHANNELS }, () => createEmptyCell())
    ),
  };
}

export function createEmptySample(index: number): TrackerSample {
  return {
    index,
    name: '',
    length: 0,
    finetune: 0,
    volume: 64,
    loopStart: 0,
    loopLength: 0,
    loopEnabled: false,
    panning: DEFAULT_CHANNEL_PANNING[(index - 1) % 4] ?? 0,
    isAmigaModSample: false,
    pcm8: null,
    buffer: null,
  };
}

export function createEmptySong(title = 'Untitled Module'): TrackerSong {
  return {
    title,
    bpm: 125,
    speed: 6,
    order: [0],
    patterns: [createEmptyPattern()],
    samples: Array.from({ length: MAX_MOD_SAMPLES }, (_, i) => createEmptySample(i + 1)),
  };
}

export function finetuneToTableIndex(finetune: number): number {
  const clamped = Math.max(-8, Math.min(7, Math.round(finetune)));
  return clamped < 0 ? clamped + 16 : clamped;
}

export function noteIndexToPeriod(note: number, finetune = 0): number {
  if (note < 1 || note > 36) return 0;
  const table = PROTRACKER_FINETUNE_TABLES[finetuneToTableIndex(finetune)];
  return table[note - 1] ?? 0;
}

export function periodToNoteIndex(period: number): number {
  if (!period || period <= 0) return 0;
  let bestIdx = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < PROTRACKER_PERIODS_FT0.length; i += 1) {
    const diff = Math.abs(PROTRACKER_PERIODS_FT0[i] - period);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx + 1;
}

export function periodToPaulaHz(period: number): number {
  if (!period || period <= 0) return 0;
  return PAL_CLOCK / (period * 2);
}

export function formatNote(note: number): string {
  if (!note || note < 1 || note > 36) return '---';
  const idx = note - 1;
  const octave = Math.floor(idx / 12) + 1;
  const name = NOTE_NAMES[idx % 12];
  return `${name}${octave}`;
}

export function formatSampleHex(sample: number): string {
  if (!sample || sample <= 0) return '..';
  return sample.toString(16).toUpperCase().padStart(2, '0');
}

export function formatEffect(effect: number, param: number): string {
  if (effect === 0 && param === 0) return '...';
  return `${effect.toString(16).toUpperCase()}${param.toString(16).toUpperCase().padStart(2, '0')}`;
}
