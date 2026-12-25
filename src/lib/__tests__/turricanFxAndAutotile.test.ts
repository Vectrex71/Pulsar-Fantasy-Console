import { describe, expect, it } from 'vitest';
import { buildLightningPoints } from '../../components/apps/stage/stageRuntimeUtils';
import {
  applyAutotileAroundRegion,
  computeCardinalAutotileMask,
  resolveAutotileBlock,
} from '../../components/apps/map/autotile';
import type { TileBrushEntry } from '../../components/apps/map/tilemapEditorUtils';
import type { DecodedSceneTilemap } from '../tilemapCodec';
import type { ProjectAsset } from '../../types/craft';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function makeSheetEntries(assetId: string, count: number): TileBrushEntry[] {
  const asset = { id: assetId, name: 'Cave', kind: 'tile' } as ProjectAsset;
  return Array.from({ length: count }, (_, idx) => ({
    key: `${assetId}__t${idx}`,
    asset,
    tileIndex: idx,
    label: `Cave #${idx + 1}`,
  }));
}

describe('Turrican IV game-feel FX & autotiling', () => {
  it('builds deterministic jagged lightning points with exact start and end coordinates', () => {
    const a = buildLightningPoints(10, 20, 170, 20, 12, 7);
    const b = buildLightningPoints(10, 20, 170, 20, 12, 7);
    const c = buildLightningPoints(10, 20, 170, 20, 12, 8);

    expect(a.length).toBeGreaterThanOrEqual(4);
    expect(a[0]).toEqual({ x: 10, y: 20 });
    expect(a[a.length - 1]).toEqual({ x: 170, y: 20 });
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);

    // Horizontal bolt should only jitter vertically on interior vertices
    for (let i = 1; i < a.length - 1; i += 1) {
      expect(Math.abs(a[i].y - 20)).toBeLessThanOrEqual(12.01);
    }

    // Zero-length / tiny bolts collapse cleanly to 2 endpoints
    const shortBolt = buildLightningPoints(5, 5, 5.5, 5, 10, 1);
    expect(shortBolt).toEqual([
      { x: 5, y: 5 },
      { x: 5.5, y: 5 },
    ]);
  });

  it('resolves complete 16-tile cardinal autotile blocks and rejects incomplete sheets', () => {
    const full = makeSheetEntries('cave1', 16);
    const block = resolveAutotileBlock(full, 'cave1__t5');
    expect(block).not.toBeNull();
    expect(block?.baseIndex).toBe(0);
    expect(block?.keys.length).toBe(16);
    expect(block?.keys[0]).toBe('cave1__t0');
    expect(block?.keys[15]).toBe('cave1__t15');

    const secondBlock = resolveAutotileBlock(makeSheetEntries('cave2', 32), 'cave2__t20');
    expect(secondBlock?.baseIndex).toBe(16);
    expect(secondBlock?.keys[0]).toBe('cave2__t16');

    expect(resolveAutotileBlock(makeSheetEntries('small', 8), 'small__t0')).toBeNull();
    expect(resolveAutotileBlock(full, 'singleTile')).toBeNull();
  });

  it('computes N=1 E=2 S=4 W=8 masks and remasks neighbors on paint and erase', () => {
    const entries = makeSheetEntries('sheet', 16);
    const block = resolveAutotileBlock(entries, 'sheet__t0')!;
    const tm: DecodedSceneTilemap = {
      cols: 5,
      rows: 5,
      palette: ['sheet__t0'],
      tiles: new Array(25).fill(0),
      fgTiles: new Array(25).fill(0),
      solid: new Array(25).fill(0),
      objects: [],
      triggers: [],
    };

    // Place a 3-tile horizontal strip at row 2, cols 1..3
    tm.tiles[2 * 5 + 1] = 1;
    tm.tiles[2 * 5 + 2] = 1;
    tm.tiles[2 * 5 + 3] = 1;
    applyAutotileAroundRegion(tm, 'bg', block, 1, 2, 3, 2);

    const keyAt = (c: number, r: number) => tm.palette[tm.tiles[r * 5 + c] - 1];
    expect(keyAt(1, 2)).toBe('sheet__t2'); // E
    expect(keyAt(2, 2)).toBe('sheet__t10'); // E | W
    expect(keyAt(3, 2)).toBe('sheet__t8'); // W

    // Corner cell (0,0) treats north and west map borders as connected (N=1 | W=8 = 9)
    expect(computeCardinalAutotileMask(tm.tiles, 5, 5, 0, 0, (v) => v > 0)).toBe(9);

    // Erase the middle tile (2,2) -> left and right become isolated (mask 0)
    tm.tiles[2 * 5 + 2] = 0;
    applyAutotileAroundRegion(tm, 'bg', block, 2, 2, 2, 2);
    expect(keyAt(1, 2)).toBe('sheet__t0');
    expect(keyAt(3, 2)).toBe('sheet__t0');
  });

  it('maintains Stage & PWA runtime parity for all 6 new FX blocks', () => {
    const pwaSource = readFileSync(resolve('src/os/pwaRuntimeScript.ts'), 'utf8');
    const blocksSource = readFileSync(resolve('src/components/apps/blocks/craftBlockly.ts'), 'utf8');
    const expectedBlocks = [
      'craft_actor_afterimage',
      'craft_hitstop',
      'craft_set_time_scale',
      'craft_set_ambient_darkness',
      'craft_draw_light',
      'craft_draw_lightning',
    ];
    for (const blockType of expectedBlocks) {
      expect(blocksSource).toContain(`case '${blockType}':`);
      expect(pwaSource).toContain(`case '${blockType}':`);
    }
    expect(pwaSource).toContain('destination-out');
    expect(pwaSource).toContain('buildBoltPoints');
  });
});
