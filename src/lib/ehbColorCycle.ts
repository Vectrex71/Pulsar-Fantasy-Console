import { EHB_PALETTE } from './ehbPalette';
import { clampUtf8Bytes } from './utf8Bytes';
import {
  buildCycledIndexMapKernel,
  computeCycleShiftKernel,
  fillCycledAbgrLutKernel,
  getCycleFrameSignatureKernel,
  getCycleIndicesKernel,
  hasActiveColorCycleKernel,
} from '../engine/colorCycleKernel';

const CYCLE_KERNEL_DEPS = {
  getIndices: getCycleIndicesKernel,
  computeShift: computeCycleShiftKernel,
};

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
export const getCycleIndices = getCycleIndicesKernel;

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
export const computeCycleShift = computeCycleShiftKernel;

/**
 * Checks whether any cycle range in the list is currently enabled (respecting optional runtime overrides).
 */
export function hasActiveColorCycle(
  cycles: readonly ColorCycleRange[] | undefined,
  overrides?: Map<string, ColorCycleRuntimeOverride>,
  globalEnabled = true
): boolean {
  return hasActiveColorCycleKernel(cycles, overrides, globalEnabled, getCycleIndicesKernel);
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
  return buildCycledIndexMapKernel(
    cycles,
    elapsedSec,
    outMap,
    overrides,
    globalEnabled,
    CYCLE_KERNEL_DEPS
  );
}

/**
 * Fills a 64-entry 32-bit ABGR lookup table from an index remap table.
 */
export const fillCycledAbgrLut = fillCycledAbgrLutKernel;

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
  return getCycleFrameSignatureKernel(
    cycles,
    elapsedSec,
    overrides,
    globalEnabled,
    CYCLE_KERNEL_DEPS
  );
}

export function getCycledHexColor(
  rawIndex: number,
  indexMap: Uint8Array | null | undefined
): string {
  const clamped = Math.max(0, Math.min(63, Math.round(rawIndex)));
  const mapped = indexMap ? indexMap[clamped] : clamped;
  return (EHB_PALETTE[mapped] ?? EHB_PALETTE[0]).hex;
}
