import { describe, expect, it } from 'vitest';
import {
  COMPRESSED_LAYER_PREFIX,
  decodeInt8PixelsRle,
  deserializePaintLayers,
  encodeInt8PixelsCompact,
  encodeInt8PixelsRle,
  expandLayerRleToLegacy,
  serializePaintLayers,
} from '../layerCodec';
import {
  charGridToPatternRows,
  decodeTrackerStepFreq,
  getTrackerStepLabel,
  patternRowsToCharGrid,
  patternRowsToGrid,
  sanitizeProjectAsset,
} from '../projectAssets';
import {
  decodeSceneTilemap,
  decodeTileRle,
  encodeSceneTilemap,
  encodeTileRle,
  resizeDecodedTilemap,
  sanitizeProjectConfig,
  sanitizeSceneObjects,
  sanitizeSceneTilemap,
} from '../tilemapCodec';
import {
  createPixelBuffer,
  resizePaintLayers,
  resizePixelBuffer,
  type PaintLayer,
} from '../../components/apps/paint/paintEngine';

describe('layerCodec RLE & multi-layer serialization', () => {
  it('round-trips Int8 pixel arrays cleanly with RLE', () => {
    const pixels = new Int8Array(16 * 16).fill(-1);
    pixels[0] = 0;
    pixels[1] = 0;
    pixels[2] = 15;
    pixels[255] = 63;

    const encoded = encodeInt8PixelsRle(pixels);
    const decoded = decodeInt8PixelsRle(encoded, 256);
    expect(Array.from(decoded)).toEqual(Array.from(pixels));
  });

  it('compresses detailed 640x360 layers losslessly with z1: prefix and expands back to legacy RLE', () => {
    const w = 640;
    const h = 360;
    const pixels = new Int8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // High-detail gradient + dither pattern simulating imported pixel-art wallpaper
        pixels[y * w + x] = ((x * 3 + y * 5 + ((x ^ y) & 3)) % 64);
      }
    }
    const legacy = encodeInt8PixelsRle(pixels);
    const compact = encodeInt8PixelsCompact(pixels);
    expect(compact.startsWith(COMPRESSED_LAYER_PREFIX)).toBe(true);
    expect(compact.length).toBeLessThan(legacy.length / 4);

    const decoded = decodeInt8PixelsRle(compact, w * h);
    expect(decoded.length).toBe(pixels.length);
    for (let i = 0; i < pixels.length; i++) {
      if (decoded[i] !== pixels[i]) {
        throw new Error(`Pixel mismatch at ${i}: ${decoded[i]} !== ${pixels[i]}`);
      }
    }

    const expanded = expandLayerRleToLegacy(compact, w * h);
    expect(expanded).toBe(legacy);
  });

  it('merges overflow layers (>8) without losing visible artwork', () => {
    const layers = Array.from({ length: 10 }, (_, idx) => {
      const buf = new Int8Array(16).fill(-1);
      buf[idx] = idx + 1;
      return {
        id: `layer-${idx + 1}`,
        name: `Layer ${idx + 1}`,
        visible: true,
        pixels: buf,
      };
    });

    const saved = serializePaintLayers(layers, 4, 4);
    expect(saved.length).toBe(8);

    const restored = deserializePaintLayers(saved, 4, 4);
    expect(restored[0].pixels[0]).toBe(1);
    expect(restored[0].pixels[1]).toBe(2);
    expect(restored[0].pixels[2]).toBe(3);
    expect(restored[7].pixels[9]).toBe(10);
  });
});

describe('tilemapCodec & projectConfig sanitization', () => {
  it('encodes, compacts palette, and decodes scene tilemaps losslessly', () => {
    const cols = 10;
    const rows = 6;
    const tiles = new Array<number>(cols * rows).fill(0);
    const solid = new Array<number>(cols * rows).fill(0);

    // Palette index 2 used, palette index 1 unused -> should compact to index 1
    tiles[0] = 2;
    solid[0] = 1;
    tiles[cols * 2 + 4] = 2;

    const encoded = encodeSceneTilemap(cols, rows, ['unused_tile', 'brick_wall'], tiles, solid);
    expect(encoded).not.toBeNull();
    expect(encoded!.palette).toEqual(['brick_wall']);

    const decoded = decodeSceneTilemap(encoded!, cols * 16, rows * 16);
    expect(decoded.palette).toEqual(['brick_wall']);
    expect(decoded.tiles[0]).toBe(1);
    expect(decoded.tiles[cols * 2 + 4]).toBe(1);
    expect(decoded.solid[0]).toBe(1);
  });

  it('preserves multi-zone collision codes (0=walk, 1=wall, 2=water, 3=hazard, 4=platform, 5=slope_up, 6=slope_down)', () => {
    const cols = 8;
    const rows = 4;
    const tiles = new Array<number>(cols * rows).fill(0);
    const solid = new Array<number>(cols * rows).fill(0);
    solid[0] = 0; // walk
    solid[1] = 1; // wall
    solid[2] = 2; // water
    solid[3] = 3; // hazard
    solid[4] = 4; // platform
    solid[5] = 5; // slope_up
    solid[6] = 6; // slope_down
    solid[7] = 99; // clamped to MAX_TILE_ZONE (6)

    const encoded = encodeSceneTilemap(cols, rows, [], tiles, solid);
    expect(encoded).not.toBeNull();
    const clean = sanitizeSceneTilemap(encoded);
    expect(clean).not.toBeNull();
    const decoded = decodeSceneTilemap(clean!, cols * 16, rows * 16);
    expect(decoded.solid.slice(0, 8)).toEqual([0, 1, 2, 3, 4, 5, 6, 6]);
  });

  it('decodes malformed RLE safely without out-of-range values', () => {
    expect(encodeTileRle([1, 1, 0, 2])).toBe('1:2,0,2');
    const decoded = decodeTileRle('999,-5,2:3', 6, 4);
    expect(decoded).toEqual([0, 0, 2, 2, 2, 0]);
    expect(sanitizeSceneTilemap({ cols: 0, rows: 0 })).toBeNull();
  });

  it('validates iconDataUrl size and format inside sanitizeProjectConfig', () => {
    const validPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk';
    const oversized = `data:image/png;base64,${'A'.repeat(40000)}`;

    const validCfg = sanitizeProjectConfig({
      stageWidth: 320,
      stageHeight: 240,
      iconDataUrl: validPng,
      iconSpriteAssetId: 'ast-sprite-1',
    });
    expect(validCfg?.stageWidth).toBe(320);
    expect(validCfg?.stageHeight).toBe(240);
    expect(validCfg?.iconDataUrl).toBe(validPng);
    expect(validCfg?.iconSpriteAssetId).toBe('ast-sprite-1');

    const badCfg = sanitizeProjectConfig({
      stageWidth: 9999,
      stageHeight: 10,
      iconDataUrl: oversized,
    });
    expect(badCfg?.stageWidth).toBe(640);
    expect(badCfg?.stageHeight).toBe(120);
    expect(badCfg?.iconDataUrl).toBeUndefined();
  });

  it('preserves scrolling tilemaps larger than viewport and resizes decoded tilemaps safely', () => {
    const cols = 120;
    const rows = 30;
    const tiles = new Array<number>(cols * rows).fill(0);
    const solid = new Array<number>(cols * rows).fill(0);
    tiles[rows * cols - 1] = 1;
    solid[rows * cols - 1] = 1;

    const encoded = encodeSceneTilemap(cols, rows, ['ground'], tiles, solid);
    expect(encoded).not.toBeNull();
    expect(encoded!.cols).toBe(120);
    expect(encoded!.rows).toBe(30);

    const decoded = decodeSceneTilemap(encoded!, 640, 360);
    expect(decoded.cols).toBe(120);
    expect(decoded.rows).toBe(30);
    expect(decoded.tiles[rows * cols - 1]).toBe(1);
    expect(decoded.solid[rows * cols - 1]).toBe(1);

    const grown = resizeDecodedTilemap(decoded, 160, 44);
    expect(grown.cols).toBe(160);
    expect(grown.rows).toBe(44);
    expect(grown.tiles[(rows - 1) * 160 + (cols - 1)]).toBe(1);
    expect(grown.solid[(rows - 1) * 160 + (cols - 1)]).toBe(1);
  });

  it('clamps per-scene parallaxX and parallaxY (0..200) in sanitizeProjectConfig', () => {
    const cfg = sanitizeProjectConfig({
      stageWidth: 640,
      stageHeight: 360,
      scenes: [
        { id: 's1', name: 'Level 1', bgColorIndex: 1, parallaxX: 50, parallaxY: 25 },
        { id: 's2', name: 'Clamp Test', bgColorIndex: 2, parallaxX: 999, parallaxY: -40 },
      ],
    });
    expect(cfg?.scenes?.[0].parallaxX).toBe(50);
    expect(cfg?.scenes?.[0].parallaxY).toBe(25);
    expect(cfg?.scenes?.[1].parallaxX).toBe(200);
    expect(cfg?.scenes?.[1].parallaxY).toBeUndefined();
  });

  it('round-trips and sanitizes visually placed scene objects across save, load, and map resize', () => {
    const cols = 20;
    const rows = 12;
    const emptyTiles = new Array<number>(cols * rows).fill(0);
    const emptySolid = new Array<number>(cols * rows).fill(0);

    const sanitizedObjs = sanitizeSceneObjects(
      [
        { id: 'obj1', name: 'coin', assetId: 'ast-coin', x: 100.4, y: 80.2, tag: ' Coin ', size: 16 },
        { id: 'obj1', name: 'coin', assetId: 'ast-coin', x: 9999, y: -10, tag: 'coin' },
        { id: 'bad', name: 'missing', assetId: '' },
      ],
      cols * 16,
      rows * 16
    );
    expect(sanitizedObjs.length).toBe(2);
    expect(sanitizedObjs[0]).toMatchObject({
      id: 'obj1',
      name: 'coin',
      assetId: 'ast-coin',
      x: 100,
      y: 80,
      tag: 'coin',
      size: 16,
    });
    expect(sanitizedObjs[1].id).not.toBe(sanitizedObjs[0].id);
    expect(sanitizedObjs[1].name).toBe('coin_2');
    expect(sanitizedObjs[1].x).toBe(cols * 16);
    expect(sanitizedObjs[1].y).toBe(0);

    // Even with zero painted tiles, a scene with placed objects must encode as non-null
    const encoded = encodeSceneTilemap(cols, rows, [], emptyTiles, emptySolid, sanitizedObjs);
    expect(encoded).not.toBeNull();
    expect(encoded!.objects).toHaveLength(2);

    const sanitizedMap = sanitizeSceneTilemap(encoded);
    expect(sanitizedMap?.objects).toHaveLength(2);

    const decoded = decodeSceneTilemap(sanitizedMap!, 320, 180);
    expect(decoded.objects).toHaveLength(2);

    const resized = resizeDecodedTilemap(decoded, 40, 12);
    expect(resized.objects).toHaveLength(2);
    expect(resized.objects[0].x).toBe(100);
  });
});

describe('projectAssets pitched tracker & sample sanitization', () => {
  it('supports pitched 16-char patternRows (A-Z) and default triggers (1)', () => {
    const grid = [
      ['O', '0', 'Q', '0', 'S', '0', 'V', '0', '0', '0', '0', '0', '0', '0', '0', '0'],
      Array(16).fill('0'),
      ['A', '0', '0', '0', '1', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0'],
      ['0', '0', '1', '0', '0', '0', '1', '0', '0', '0', '0', '0', '0', '0', '0', '0'],
    ];

    const rows = charGridToPatternRows(grid);
    expect(rows[0]).toBe('O0Q0S0V000000000');
    expect(decodeTrackerStepFreq('O', 0, 0)).toBeCloseTo(523.25, 2);
    expect(decodeTrackerStepFreq('A', 2, 0)).toBeCloseTo(130.81, 2);
    expect(getTrackerStepLabel('Q', 0)).toBe('E5');
    expect(getTrackerStepLabel('1', 3)).toBe('HAT');

    const sanitized = sanitizeProjectAsset({
      id: 'ast-music-1',
      kind: 'music',
      name: 'Boss Theme',
      bpm: 140,
      patternRows: rows,
    });
    expect(sanitized?.patternRows).toEqual(rows);
    expect(patternRowsToCharGrid(sanitized?.patternRows)[0][2]).toBe('Q');
    expect(patternRowsToGrid(sanitized?.patternRows)[0][2]).toBe(true);
    expect(patternRowsToGrid(sanitized?.patternRows)[0][1]).toBe(false);
  });

  it('sanitizes sample assets with waveform, frequency, and duration bounds', () => {
    const sample = sanitizeProjectAsset({
      id: 'ast-sample-1',
      kind: 'sample',
      name: 'Laser Zap',
      sampleWaveform: 'sawtooth',
      sampleFreq: 660,
      sampleDurationMs: 240,
    });
    expect(sample).not.toBeNull();
    expect(sample?.sampleWaveform).toBe('sawtooth');
    expect(sample?.sampleFreq).toBe(660);
    expect(sample?.sampleDurationMs).toBe(240);
  });
});

describe('paintEngine non-destructive canvas & tilesheet resize', () => {
  it('expands a 64x16 tilesheet to 80x16 (+1 tile col) preserving all existing tiles', () => {
    const src = createPixelBuffer(64, 16, -1);
    src[0] = 5;
    src[63] = 12; // top-right of 4th tile
    src[15 * 64 + 48] = 24; // bottom-left of 4th tile

    const expanded = resizePixelBuffer(src, 64, 16, 80, 16);
    expect(expanded.length).toBe(80 * 16);
    expect(expanded[0]).toBe(5);
    expect(expanded[63]).toBe(12);
    expect(expanded[15 * 80 + 48]).toBe(24);
    // Newly added 5th tile column (x=64..79) must be transparent (-1)
    expect(expanded[64]).toBe(-1);
    expect(expanded[15 * 80 + 79]).toBe(-1);
  });

  it('expands layers vertically (64x16 -> 64x32) and crops safely when shrunk', () => {
    const layerA = createPixelBuffer(64, 16, -1);
    layerA[2 * 64 + 10] = 9;
    layerA[15 * 64 + 63] = 31;
    const layers: PaintLayer[] = [
      { id: 'l1', name: 'Tiles', visible: true, pixels: layerA },
    ];

    const taller = resizePaintLayers(layers, 64, 16, 64, 32);
    expect(taller[0].pixels.length).toBe(64 * 32);
    expect(taller[0].pixels[2 * 64 + 10]).toBe(9);
    expect(taller[0].pixels[15 * 64 + 63]).toBe(31);
    expect(taller[0].pixels[16 * 64]).toBe(-1);
    expect(taller[0].pixels[31 * 64 + 63]).toBe(-1);

    const cropped = resizePaintLayers(taller, 64, 32, 16, 16);
    expect(cropped[0].pixels.length).toBe(16 * 16);
    expect(cropped[0].pixels[2 * 16 + 10]).toBe(9);
  });
});
