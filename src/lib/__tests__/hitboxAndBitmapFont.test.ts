import { describe, expect, it } from 'vitest';
import {
  computeAlphaTrimHitbox,
  resolveTilePaletteHitbox,
  spriteHitboxToActorOffsets,
} from '../hitboxUtils';
import {
  buildPresetFontGlyphs,
  flipGlyphHorizontal,
  invertGlyphBits,
  measureBitmapText,
  resizeGlyphBits,
  setGlyphPixel,
  shiftGlyphBits,
} from '../bitmapFont';
import { sanitizeProjectAsset } from '../projectAssets';
import { createStarterPlatformerSnapshot } from '../starterDemo';
import {
  resolveActorTileCollision,
  type StageActor,
} from '../../components/apps/stage/stageRuntimeUtils';
import type { ProjectAsset } from '../../types/craft';

function makeActor(overrides: Partial<StageActor> = {}): StageActor {
  return {
    name: 'player',
    assetId: 'ast-hero',
    tag: 'player',
    x: 24,
    y: 20,
    prevX: 24,
    prevY: 18,
    vx: 0,
    vy: 2,
    size: 16,
    scaleX: 1,
    scaleY: 1,
    angle: 0,
    opacity: 100,
    flipX: false,
    flipY: false,
    friction: 0,
    gravity: 0.4,
    gravityX: 0,
    restitution: null,
    grounded: false,
    bounceWalls: false,
    wrapWalls: false,
    visible: true,
    attachOffsetX: 0,
    attachOffsetY: 0,
    attachFollowRotation: true,
    flashColorIdx: 2,
    flashTimer: 0,
    sayTimer: 0,
    frameIndex: 0,
    animState: '',
    animStartFrame: 0,
    animEndFrame: 0,
    animFinished: false,
    animPlaying: false,
    animFps: 8,
    animLoop: true,
    animAccum: 0,
    ...overrides,
  };
}

describe('Hitbox utilities & Stage sub-tile collision', () => {
  it('auto-trims non-transparent pixels across multiple sprite frames', () => {
    const f1 = new Array<number>(16 * 16).fill(-1);
    const f2 = new Array<number>(16 * 16).fill(-1);
    f1[3 * 16 + 4] = 5; // (4,3)
    f2[14 * 16 + 11] = 5; // (11,14)
    const box = computeAlphaTrimHitbox([f1, f2], 16, 16);
    expect(box).toEqual({ x: 4, y: 3, w: 8, h: 12 });
  });

  it('converts top-left pixel hitbox to centered Stage actor offsets', () => {
    const res = spriteHitboxToActorOffsets({ x: 4, y: 6, w: 8, h: 10 }, 16, 16, 16);
    expect(res).toEqual({
      hitboxW: 8,
      hitboxH: 10,
      hitboxOffX: 0,
      hitboxOffY: 3,
    });
  });

  it('lands actor accurately on a bottom-half custom tile hitbox slab', () => {
    // Row 2 tile (y=32..48) has a bottom-half slab (y=8, h=8 -> world top=40, bottom=48)
    const solid = new Array<number>(4 * 4).fill(0);
    solid[2 * 4 + 1] = 1; // col 1, row 2
    const actor = makeActor({
      x: 24,
      y: 34, // feet at 42 -> penetrates slab top at 40
      prevX: 24,
      prevY: 30,
      vy: 4,
    });
    const hit = resolveActorTileCollision(
      actor,
      {
        cols: 4,
        rows: 4,
        solid,
        getTileHitbox: (c, r) => (c === 1 && r === 2 ? { x: 0, y: 8, w: 16, h: 8 } : null),
      },
      16
    );
    expect(hit).toBe(true);
    expect(actor.grounded).toBe(true);
    // Center Y should rest at slab top (40) - halfH (8) = 32
    expect(actor.y).toBe(32);
  });

  it('resolves per-tile sheet hitboxes via palette key', () => {
    const tileSheet: ProjectAsset = {
      id: 'ast-sheet',
      kind: 'tile',
      name: 'World Tiles',
      width: 32,
      height: 16,
      tileHitboxes: {
        1: { x: 0, y: 8, w: 16, h: 8 },
      },
      updatedAtMs: 1,
    };
    expect(resolveTilePaletteHitbox('ast-sheet__t1', [tileSheet])).toEqual({
      x: 0,
      y: 8,
      w: 16,
      h: 8,
    });
    expect(resolveTilePaletteHitbox('ast-sheet__t0', [tileSheet])).toBeNull();
  });
});

describe('Bitmap Font model & asset sanitization', () => {
  it('supports glyph pixel edits, shifts, flips, inversion, and resizing', () => {
    const blank = '0'.repeat(64);
    const dot = setGlyphPixel(blank, 8, 8, 1, 2, true);
    expect(dot[2 * 8 + 1]).toBe('1');

    const shifted = shiftGlyphBits(dot, 8, 8, 1, 0);
    expect(shifted[2 * 8 + 2]).toBe('1');

    const flipped = flipGlyphHorizontal(dot, 8, 8);
    expect(flipped[2 * 8 + 6]).toBe('1');

    const inverted = invertGlyphBits(dot);
    expect(inverted[2 * 8 + 1]).toBe('0');
    expect(inverted[0]).toBe('1');

    const tall = resizeGlyphBits(dot, 8, 8, 8, 12);
    expect(tall.length).toBe(96);
    expect(tall[2 * 8 + 1]).toBe('1');
  });

  it('builds preset glyph maps and measures text cleanly', () => {
    const classic = buildPresetFontGlyphs('classic', 8, 8);
    expect(classic.A?.length).toBe(64);
    expect(classic.A).toContain('1');

    const m = measureBitmapText('HI', { glyphW: 8, glyphH: 8, scale: 2, letterSpacing: 1 });
    expect(m).toEqual({ width: 34, height: 16 });
  });

  it('sanitizes and preserves sprite hitbox, tileHitboxes, and bitmap font glyphs', () => {
    const glyphs = buildPresetFontGlyphs('classic', 8, 8);
    const cleanedFont = sanitizeProjectAsset({
      id: 'ast-font-custom',
      kind: 'font',
      name: 'Retro Font',
      fontText: 'PULSAR 16',
      fontColorIndex: 5,
      fontGlyphW: 8,
      fontGlyphH: 8,
      fontShadow: true,
      fontGlyphs: glyphs,
      updatedAtMs: 100,
    });
    expect(cleanedFont?.fontGlyphW).toBe(8);
    expect(cleanedFont?.fontGlyphH).toBe(8);
    expect(cleanedFont?.fontShadow).toBe(true);
    expect(cleanedFont?.fontGlyphs?.A).toBe(glyphs.A);

    const cleanedSprite = sanitizeProjectAsset({
      id: 'ast-hero',
      kind: 'sprite',
      name: 'Hero',
      width: 16,
      height: 16,
      hitbox: { x: 2, y: 4, w: 12, h: 12 },
      updatedAtMs: 100,
    });
    expect(cleanedSprite?.hitbox).toEqual({ x: 2, y: 4, w: 12, h: 12 });
  });
});

describe('Animated Tiles & Tile Sheets', () => {
  it('sanitizes and preserves multi-frame tile sheets and animFps', () => {
    const cleaned = sanitizeProjectAsset({
      id: 'ast-water',
      kind: 'tile',
      name: 'Water Sheet',
      width: 64,
      height: 16,
      layers: [{ id: 'l1', name: 'F1', visible: true, pixelsRle: '1024:-1' }],
      frames: [
        [{ id: 'l1', name: 'F1', visible: true, pixelsRle: '1024:3' }],
        [{ id: 'l1', name: 'F2', visible: true, pixelsRle: '1024:4' }],
        [{ id: 'l1', name: 'F3', visible: true, pixelsRle: '1024:5' }],
      ],
      animFps: 4,
      updatedAtMs: 200,
    });
    expect(cleaned?.kind).toBe('tile');
    expect(cleaned?.frames?.length).toBe(3);
    expect(cleaned?.animFps).toBe(4);
  });

  it('ships Pixel Runner demo with 3 animated shimmering water frames in World Tiles', () => {
    const snap = createStarterPlatformerSnapshot();
    const tiles = snap.assets?.find((a) => a.id === 'ast-demo-tiles');
    expect(tiles).toBeDefined();
    expect(tiles?.kind).toBe('tile');
    expect(tiles?.frames?.length).toBe(3);
    expect(tiles?.animFps).toBe(4);
    expect(tiles?.frames?.[0]?.[0]?.pixelsRle).not.toBe(tiles?.frames?.[1]?.[0]?.pixelsRle);
    expect(tiles?.frames?.[1]?.[0]?.pixelsRle).not.toBe(tiles?.frames?.[2]?.[0]?.pixelsRle);
  });
});

