import { EHB_PALETTE } from './ehbPalette';
import { clampUtf8Bytes } from './utf8Bytes';

export type ColorCycleDirection = 'forward' | 'reverse' | 'pingpong';

export interface ColorCycleRange {
  id: string;
  name: string;
  enabled: boolean;
  /** Inclusive start EHB-64 palette index (0..63) — legacy fallback when `indices` is empty */
  start: number;
  /** Inclusive end EHB-64 palette index (0..63) — legacy fallback when `indices` is empty */
  end: number;
  /** Optional explicit ordered list of EHB-64 palette indices (2..64 unique items) */
  indices?: number[];
  /** Shift steps per second (1..30) */
  speed: number;
  direction: ColorCycleDirection;
}

export const MAX_COLOR_CYCLES = 8;

export interface ColorCyclePreset {
  name: string;
  indices: readonly number[];
  speed: number;
  direction: ColorCycleDirection;
}

// Visually curated EHB-64 ramps (real dark -> mid -> bright order, independent of numeric slot index)
export const COLOR_CYCLE_PRESETS: readonly ColorCyclePreset[] = [
  { name: 'Waterfall', indices: [33, 1, 42, 10, 27, 9, 26], speed: 7, direction: 'forward' },
  { name: 'Earth / Browns', indices: [63, 31, 62, 30], speed: 5, direction: 'pingpong' },
  { name: 'Fire / Lava', indices: [52, 20, 3, 4, 5, 23], speed: 8, direction: 'pingpong' },
  { name: 'Neon Pulse', indices: [43, 11, 12, 13, 14], speed: 7, direction: 'forward' },
  { name: 'Toxic Slime', indices: [56, 24, 7, 6], speed: 6, direction: 'pingpong' },
  { name: 'Steel Glow', indices: [51, 19, 18, 17, 16, 2], speed: 5, direction: 'pingpong' },
  { name: 'Frost / Teal', indices: [40, 8, 57, 25, 26], speed: 6, direction: 'forward' },
  { name: 'Twilight', indices: [60, 28, 61, 29, 46, 14], speed: 5, direction: 'pingpong' },
];

export const VALID_COLOR_CYCLE_DIRECTIONS: readonly ColorCycleDirection[] = [
  'forward',
  'reverse',
  'pingpong',
];

export function generateColorCycleId(): string {
  return `cyc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Returns the ordered list of EHB-64 indices for a cycle range.
 * Prefers explicit `indices` when present (at least 1 item); otherwise expands `start..end`.
 */
export function getCycleIndices(range: Pick<ColorCycleRange, 'start' | 'end' | 'indices'>): number[] {
  if (Array.isArray(range.indices) && range.indices.length > 0) {
    return range.indices;
  }
  const start = Math.max(0, Math.min(63, Math.trunc(range.start)));
  const end = Math.max(start, Math.min(63, Math.trunc(range.end)));
  const list: number[] = [];
  for (let i = start; i <= end; i += 1) {
    list.push(i);
  }
  return list;
}

export function sanitizeCycleIndices(raw: unknown): number[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<number>();
  const out: number[] = [];
  for (const v of raw) {
    if (out.length >= 64) break;
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const idx = Math.max(0, Math.min(63, Math.trunc(v)));
    if (seen.has(idx)) continue;
    seen.add(idx);
    out.push(idx);
  }
  return out.length > 0 ? out : undefined;
}

export function sanitizeColorCycles(raw: unknown): ColorCycleRange[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: ColorCycleRange[] = [];

  for (const item of raw) {
    if (out.length >= MAX_COLOR_CYCLES) break;
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<ColorCycleRange>;
    const id =
      typeof rec.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(rec.id)
        ? rec.id
        : '';
    const name =
      typeof rec.name === 'string' ? clampUtf8Bytes(rec.name.trim(), 24) : '';
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);

    const indices = sanitizeCycleIndices(rec.indices);
    const rawStart =
      typeof rec.start === 'number' && Number.isFinite(rec.start)
        ? Math.max(0, Math.min(63, Math.trunc(rec.start)))
        : indices?.[0] ?? 0;
    const rawEnd =
      typeof rec.end === 'number' && Number.isFinite(rec.end)
        ? Math.max(0, Math.min(63, Math.trunc(rec.end)))
        : indices?.[indices.length - 1] ?? rawStart;
    const start = indices ? indices[0] : Math.min(rawStart, rawEnd);
    const end = indices ? indices[indices.length - 1] : Math.max(rawStart, rawEnd);
    const speed =
      typeof rec.speed === 'number' && Number.isFinite(rec.speed)
        ? Math.max(1, Math.min(30, Math.round(rec.speed)))
        : 6;
    const direction: ColorCycleDirection =
      typeof rec.direction === 'string' &&
      (VALID_COLOR_CYCLE_DIRECTIONS as readonly string[]).includes(rec.direction)
        ? (rec.direction as ColorCycleDirection)
        : 'forward';

    out.push({
      id,
      name,
      enabled: typeof rec.enabled === 'boolean' ? rec.enabled : true,
      start,
      end,
      ...(indices ? { indices } : {}),
      speed,
      direction,
    });
  }

  return out;
}

export interface ColorCycleRuntimeOverride {
  enabled?: boolean;
  speed?: number;
}

/**
 * Computes the current integer rotation offset (0..span-1) for one cycle range.
 */
export function computeCycleShift(
  span: number,
  speed: number,
  direction: ColorCycleDirection,
  elapsedSec: number
): number {
  if (span <= 1 || speed <= 0) return 0;
  const step = Math.floor(Math.max(0, elapsedSec) * speed);
  if (direction === 'forward') {
    return step % span;
  }
  if (direction === 'reverse') {
    return (span - (step % span)) % span;
  }
  // pingpong: 0, 1, ..., span-1, span-2, ..., 1
  const period = (span - 1) * 2;
  const phase = step % period;
  return phase < span ? phase : period - phase;
}

/**
 * Checks whether any cycle range in the list is currently enabled (respecting optional runtime overrides).
 */
export function hasActiveColorCycle(
  cycles: readonly ColorCycleRange[] | undefined,
  overrides?: Map<string, ColorCycleRuntimeOverride>,
  globalEnabled = true
): boolean {
  if (!globalEnabled || !cycles || cycles.length === 0) return false;
  for (let i = 0; i < cycles.length; i += 1) {
    const c = cycles[i];
    const ov = overrides?.get(c.id);
    const enabled = ov?.enabled !== undefined ? ov.enabled : c.enabled;
    if (enabled && getCycleIndices(c).length > 1) return true;
  }
  return false;
}

/**
 * Fills a 64-byte index remap table mapping stored EHB index -> effective display EHB index.
 */
export function buildCycledIndexMap(
  cycles: readonly ColorCycleRange[] | undefined,
  elapsedSec: number,
  outMap: Uint8Array,
  overrides?: Map<string, ColorCycleRuntimeOverride>,
  globalEnabled = true
): boolean {
  for (let i = 0; i < 64; i += 1) {
    outMap[i] = i;
  }
  if (!globalEnabled || !cycles || cycles.length === 0) return false;

  let changed = false;
  const snapshot = new Uint8Array(64);
  for (let r = 0; r < cycles.length; r += 1) {
    const range = cycles[r];
    const ov = overrides?.get(range.id);
    const enabled = ov?.enabled !== undefined ? ov.enabled : range.enabled;
    if (!enabled) continue;
    const seq = getCycleIndices(range);
    const span = seq.length;
    if (span <= 1) continue;
    const speed = ov?.speed !== undefined ? Math.max(1, Math.min(30, ov.speed)) : range.speed;
    const shift = computeCycleShift(span, speed, range.direction, elapsedSec);
    if (shift === 0) continue;

    changed = true;
    snapshot.set(outMap);
    for (let k = 0; k < span; k += 1) {
      const dstIdx = seq[k];
      const srcIdx = seq[(k - shift + span) % span];
      outMap[dstIdx] = snapshot[srcIdx];
    }
  }
  return changed;
}

/**
 * Fills a 64-entry 32-bit ABGR lookup table from an index remap table.
 */
export function fillCycledAbgrLut(
  baseLut: Uint32Array,
  indexMap: Uint8Array,
  outLut: Uint32Array
): void {
  for (let i = 0; i < 64; i += 1) {
    outLut[i] = baseLut[indexMap[i] & 63];
  }
}

/**
 * Builds a Set of palette indices covered by currently enabled cycle ranges (for Paint swatch markers).
 */
export function getActiveCycleColorSet(cycles: readonly ColorCycleRange[] | undefined): Set<number> {
  const set = new Set<number>();
  if (!cycles) return set;
  for (const c of cycles) {
    if (!c.enabled) continue;
    const seq = getCycleIndices(c);
    if (seq.length < 2) continue;
    for (const idx of seq) {
      set.add(idx);
    }
  }
  return set;
}

/**
 * Computes a compact cache key representing the current discrete cycle frame so Stage only
 * re-blits cached backdrops when at least one cycle actually stepped.
 */
export function getCycleFrameSignature(
  cycles: readonly ColorCycleRange[] | undefined,
  elapsedSec: number,
  overrides?: Map<string, ColorCycleRuntimeOverride>,
  globalEnabled = true
): string {
  if (!globalEnabled || !cycles || cycles.length === 0) return 'off';
  let sig = '';
  for (let i = 0; i < cycles.length; i += 1) {
    const c = cycles[i];
    const ov = overrides?.get(c.id);
    const enabled = ov?.enabled !== undefined ? ov.enabled : c.enabled;
    const seq = getCycleIndices(c);
    if (!enabled || seq.length <= 1) continue;
    const speed = ov?.speed !== undefined ? Math.max(1, Math.min(30, ov.speed)) : c.speed;
    const shift = computeCycleShift(seq.length, speed, c.direction, elapsedSec);
    sig += `${i}:${seq.join(',')}=${shift}|`;
  }
  return sig || 'off';
}

export function getCycledHexColor(
  rawIndex: number,
  indexMap: Uint8Array | null | undefined
): string {
  const clamped = Math.max(0, Math.min(63, Math.round(rawIndex)));
  const mapped = indexMap ? indexMap[clamped] : clamped;
  return (EHB_PALETTE[mapped] ?? EHB_PALETTE[0]).hex;
}
