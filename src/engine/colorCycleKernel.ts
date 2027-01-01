// Single-source-of-truth EHB-64 Color Cycling Kernel for PULSAR.
// Used directly by ehbColorCycle.ts (TypeScript / Stage / Paint) AND serialized
// verbatim into standalone HTML5/PWA exports via buildSharedColorCycleKernelJs().
//
// IMPORTANT: Every exported *Kernel function MUST remain 100% self-contained
// (no references to module-scoped constants or imports) so `.toString()` stays
// safe under Vite/esbuild production minification.

export type ColorCycleDir = 'forward' | 'reverse' | 'pingpong';

export interface ColorCycleSpec {
  id: string;
  name: string;
  enabled: boolean;
  start: number;
  end: number;
  indices?: number[];
  speed: number;
  direction: ColorCycleDir;
}

export interface ColorCycleOverride {
  enabled?: boolean;
  speed?: number;
}

export interface ColorCycleKernelDeps {
  getIndices: typeof getCycleIndicesKernel;
  computeShift: typeof computeCycleShiftKernel;
}

export function getCycleIndicesKernel(
  range: Pick<ColorCycleSpec, 'start' | 'end' | 'indices'>
): number[] {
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

export function computeCycleShiftKernel(
  span: number,
  speed: number,
  direction: ColorCycleDir,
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
  const period = (span - 1) * 2;
  const phase = step % period;
  return phase < span ? phase : period - phase;
}

export function hasActiveColorCycleKernel(
  cycles: readonly ColorCycleSpec[] | undefined,
  overrides: Map<string, ColorCycleOverride> | undefined,
  globalEnabled: boolean,
  getIndices: typeof getCycleIndicesKernel
): boolean {
  if (!globalEnabled || !cycles || cycles.length === 0) return false;
  for (let i = 0; i < cycles.length; i += 1) {
    const c = cycles[i];
    const ov = overrides ? overrides.get(c.id) : undefined;
    const enabled = ov && ov.enabled !== undefined ? ov.enabled : c.enabled;
    if (enabled && getIndices(c).length > 1) return true;
  }
  return false;
}

export function buildCycledIndexMapKernel(
  cycles: readonly ColorCycleSpec[] | undefined,
  elapsedSec: number,
  outMap: Uint8Array,
  overrides: Map<string, ColorCycleOverride> | undefined,
  globalEnabled: boolean,
  deps: ColorCycleKernelDeps
): boolean {
  for (let i = 0; i < 64; i += 1) {
    outMap[i] = i;
  }
  if (!globalEnabled || !cycles || cycles.length === 0) return false;

  let changed = false;
  const snapshot = new Uint8Array(64);
  for (let r = 0; r < cycles.length; r += 1) {
    const range = cycles[r];
    const ov = overrides ? overrides.get(range.id) : undefined;
    const enabled = ov && ov.enabled !== undefined ? ov.enabled : range.enabled;
    if (!enabled) continue;
    const seq = deps.getIndices(range);
    const span = seq.length;
    if (span <= 1) continue;
    const speed =
      ov && ov.speed !== undefined ? Math.max(1, Math.min(30, ov.speed)) : range.speed;
    const shift = deps.computeShift(span, speed, range.direction, elapsedSec);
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

export function getCycleFrameSignatureKernel(
  cycles: readonly ColorCycleSpec[] | undefined,
  elapsedSec: number,
  overrides: Map<string, ColorCycleOverride> | undefined,
  globalEnabled: boolean,
  deps: ColorCycleKernelDeps
): string {
  if (!globalEnabled || !cycles || cycles.length === 0) return 'off';
  let sig = '';
  for (let i = 0; i < cycles.length; i += 1) {
    const c = cycles[i];
    const ov = overrides ? overrides.get(c.id) : undefined;
    const enabled = ov && ov.enabled !== undefined ? ov.enabled : c.enabled;
    const seq = deps.getIndices(c);
    if (!enabled || seq.length <= 1) continue;
    const speed =
      ov && ov.speed !== undefined ? Math.max(1, Math.min(30, ov.speed)) : c.speed;
    const shift = deps.computeShift(seq.length, speed, c.direction, elapsedSec);
    sig += i + ':' + seq.join(',') + '=' + shift + '|';
  }
  return sig || 'off';
}

export function fillCycledAbgrLutKernel(
  baseLut: Uint32Array,
  indexMap: Uint8Array,
  outLut: Uint32Array
): void {
  for (let i = 0; i < 64; i += 1) {
    outLut[i] = baseLut[indexMap[i] & 63];
  }
}

export function buildBaseAbgrLutKernel(paletteHex: readonly string[]): Uint32Array {
  const lut = new Uint32Array(64);
  for (let i = 0; i < 64; i += 1) {
    const hex = paletteHex[i] || '#000000';
    const clean = hex.charAt(0) === '#' ? hex.slice(1) : hex;
    const r = parseInt(clean.slice(0, 2), 16) || 0;
    const g = parseInt(clean.slice(2, 4), 16) || 0;
    const b = parseInt(clean.slice(4, 6), 16) || 0;
    lut[i] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
  }
  return lut;
}

export function refreshIndexedSurfaceKernel(
  surface: {
    pixels: Int16Array;
    u32: Uint32Array;
    imgData: ImageData;
    ctx: CanvasRenderingContext2D;
  },
  lut: Uint32Array
): void {
  const px = surface.pixels;
  const u32 = surface.u32;
  const len = px.length;
  for (let i = 0; i < len; i += 1) {
    const ci = px[i];
    u32[i] = ci >= 0 && ci < 64 ? lut[ci] : 0;
  }
  surface.ctx.putImageData(surface.imgData, 0, 0);
}

/**
 * Emits the exact shared color-cycling kernel as standalone pure JS for
 * HTML5/PWA exports. Guarantees zero drift between Stage and exported games.
 */
export function buildSharedColorCycleKernelJs(): string {
  return [
    `const __getCycleIndicesKernel = ${getCycleIndicesKernel.toString()};`,
    `const __computeCycleShiftKernel = ${computeCycleShiftKernel.toString()};`,
    `const __hasActiveColorCycleKernel = ${hasActiveColorCycleKernel.toString()};`,
    `const __buildCycledIndexMapKernel = ${buildCycledIndexMapKernel.toString()};`,
    `const __getCycleFrameSignatureKernel = ${getCycleFrameSignatureKernel.toString()};`,
    `const __fillCycledAbgrLutKernel = ${fillCycledAbgrLutKernel.toString()};`,
    `const __buildBaseAbgrLutKernel = ${buildBaseAbgrLutKernel.toString()};`,
    `const __refreshIndexedSurfaceKernel = ${refreshIndexedSurfaceKernel.toString()};`,
    `const __CYCLE_KERNEL_DEPS = { getIndices: __getCycleIndicesKernel, computeShift: __computeCycleShiftKernel };`,
  ].join('\n');
}
