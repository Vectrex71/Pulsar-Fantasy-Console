import { MAX_TILEMAP_PALETTE, type DecodedSceneTilemap } from '../../../lib/tilemapCodec';
import { parseTilePaletteKey, type TileBrushEntry } from './tilemapEditorUtils';

export interface AutotileBlock {
  assetId: string;
  baseIndex: number;
  keys: string[]; // length 16, indexed by N(1) | E(2) | S(4) | W(8)
}

/**
 * Resolve the 16-tile cardinal autotile block (N=1, E=2, S=4, W=8) containing `selectedKey`.
 * Returns null if the selected brush does not belong to a tile sheet with a complete 16-tile block.
 */
export function resolveAutotileBlock(
  entries: TileBrushEntry[],
  selectedKey: string
): AutotileBlock | null {
  if (!selectedKey) return null;
  const parsed = parseTilePaletteKey(selectedKey);
  if (parsed.tileIndex === null) return null;

  const baseIndex = Math.floor(parsed.tileIndex / 16) * 16;
  const byIdx = new Map<number, string>();
  for (const entry of entries) {
    const p = parseTilePaletteKey(entry.key);
    if (p.assetId === parsed.assetId && p.tileIndex !== null) {
      byIdx.set(p.tileIndex, entry.key);
    }
  }

  const keys: string[] = [];
  for (let mask = 0; mask < 16; mask += 1) {
    const key = byIdx.get(baseIndex + mask);
    if (!key) return null;
    keys.push(key);
  }
  return { assetId: parsed.assetId, baseIndex, keys };
}

/** Compute 4-bit cardinal bitmask: N=1, E=2, S=4, W=8. Map edges count as connected. */
export function computeCardinalAutotileMask(
  tiles: Uint16Array | number[],
  cols: number,
  rows: number,
  col: number,
  row: number,
  matches: (palVal: number) => boolean
): number {
  const isConnected = (c: number, r: number): boolean => {
    if (c < 0 || r < 0 || c >= cols || r >= rows) return true;
    return matches(tiles[r * cols + c] ?? 0);
  };
  let mask = 0;
  if (isConnected(col, row - 1)) mask |= 1;
  if (isConnected(col + 1, row)) mask |= 2;
  if (isConnected(col, row + 1)) mask |= 4;
  if (isConnected(col - 1, row)) mask |= 8;
  return mask;
}

/**
 * Re-mask all matching cells within `[minCol..maxCol] x [minRow..maxRow]` (expanded by 1 tile halo)
 * so borders connect automatically after brush, rect, fill, or erase operations.
 */
export function applyAutotileAroundRegion(
  tm: DecodedSceneTilemap,
  layer: 'bg' | 'fg',
  block: AutotileBlock,
  minCol: number,
  minRow: number,
  maxCol: number,
  maxRow: number
): boolean {
  const arr = layer === 'fg' ? tm.fgTiles : tm.tiles;
  const blockKeySet = new Set(block.keys);
  const matchingPalVals = new Set<number>();
  for (let i = 0; i < tm.palette.length; i += 1) {
    if (blockKeySet.has(tm.palette[i])) {
      matchingPalVals.add(i + 1);
    }
  }
  if (matchingPalVals.size === 0) return false;

  const ensurePal = (key: string): number => {
    let idx = tm.palette.indexOf(key) + 1;
    if (idx === 0 && tm.palette.length < MAX_TILEMAP_PALETTE) {
      tm.palette.push(key);
      idx = tm.palette.length;
      matchingPalVals.add(idx);
    }
    return idx;
  };

  const c0 = Math.max(0, minCol - 1);
  const r0 = Math.max(0, minRow - 1);
  const c1 = Math.min(tm.cols - 1, maxCol + 1);
  const r1 = Math.min(tm.rows - 1, maxRow + 1);

  const updates: Array<{ idx: number; val: number }> = [];
  const isMatch = (val: number) => matchingPalVals.has(val);

  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) {
      const idx = r * tm.cols + c;
      if (!isMatch(arr[idx])) continue;
      const mask = computeCardinalAutotileMask(arr, tm.cols, tm.rows, c, r, isMatch);
      const nextPalVal = ensurePal(block.keys[mask]);
      if (nextPalVal > 0 && nextPalVal !== arr[idx]) {
        updates.push({ idx, val: nextPalVal });
      }
    }
  }

  for (const u of updates) {
    arr[u.idx] = u.val;
  }
  return updates.length > 0;
}
