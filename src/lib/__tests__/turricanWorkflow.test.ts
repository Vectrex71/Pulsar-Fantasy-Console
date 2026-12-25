import { describe, expect, it } from 'vitest';
import {
  formatScriptModuleLabel,
  isScriptModuleKey,
  listScriptModules,
  makeScriptModuleKey,
} from '../scriptModules';
import {
  decodeSceneTilemap,
  encodeSceneTilemap,
  resizeDecodedTilemap,
  sanitizeSceneTilemap,
  sanitizeSceneTriggers,
} from '../tilemapCodec';
import { sanitizePixelPoint, spriteAnchorToWorldOffset } from '../hitboxUtils';
import { sanitizeProjectAsset } from '../projectAssets';

describe('Modular Script Tabs (mod:*)', () => {
  it('creates, labels, detects, and lists unique script module keys', () => {
    const key = makeScriptModuleKey('Boss 1!');
    expect(key).toBe('mod:boss_1');
    expect(isScriptModuleKey(key)).toBe(true);
    expect(isScriptModuleKey('scene_1')).toBe(false);
    expect(isScriptModuleKey('__global__')).toBe(false);
    expect(formatScriptModuleLabel(key)).toBe('Boss 1');

    const mods = listScriptModules(
      { __global__: '{}', scene_1: '{}', 'mod:player': '{}', 'mod:weapons': '{}' },
      ['mod:player', 'mod:boss']
    );
    expect(mods.map((m) => m.key)).toEqual(['mod:player', 'mod:weapons', 'mod:boss']);
  });
});

describe('Scene Trigger Zones & Tilemap Persistence', () => {
  it('sanitizes, encodes, decodes, and resizes broadcast/checkpoint/camera_lock triggers', () => {
    const triggers = sanitizeSceneTriggers(
      [
        {
          id: 't1',
          name: 'boss_room',
          kind: 'camera_lock',
          x: 320,
          y: 0,
          w: 320,
          h: 180,
        },
        {
          id: 't2',
          name: 'cp_1',
          kind: 'checkpoint',
          x: 160,
          y: 80,
          w: 32,
          h: 64,
          once: true,
        },
        {
          id: 't3',
          name: 'alert',
          kind: 'broadcast',
          x: 64,
          y: 64,
          w: 16,
          h: 16,
          message: 'spawn_wave_1',
        },
      ],
      640,
      192
    );
    expect(triggers.length).toBe(3);

    const len = 40 * 12;
    const encoded = encodeSceneTilemap(
      40,
      12,
      [],
      new Array<number>(len).fill(0),
      new Array<number>(len).fill(0),
      [],
      undefined,
      triggers
    );
    expect(encoded).not.toBeNull();
    expect(encoded?.triggers?.length).toBe(3);

    const roundTrip = sanitizeSceneTilemap(encoded);
    expect(roundTrip?.triggers?.[0].kind).toBe('camera_lock');
    expect(roundTrip?.triggers?.[2].message).toBe('spawn_wave_1');

    const decoded = decodeSceneTilemap(roundTrip ?? undefined, 320, 180);
    expect(decoded.triggers.length).toBe(3);

    // Shrinking map drops out-of-bounds triggers (boss_room at x=320 >= 160)
    const shrunk = resizeDecodedTilemap(decoded, 10, 12);
    expect(shrunk.triggers.map((t) => t.id)).toEqual(['t3']);
  });
});

describe('Sprite Muzzle / Spawn Anchor Point', () => {
  it('clamps anchor coordinates and mirrors offsets when flipped horizontally', () => {
    expect(sanitizePixelPoint({ x: 15, y: 7 }, 16, 16)).toEqual({ x: 15, y: 7 });
    expect(sanitizePixelPoint({ x: 99, y: -4 }, 16, 16)).toEqual({ x: 16, y: 0 });

    const right = spriteAnchorToWorldOffset({ x: 14, y: 8 }, 16, 16, 16, false, false);
    const left = spriteAnchorToWorldOffset({ x: 14, y: 8 }, 16, 16, 16, true, false);
    expect(right).toEqual({ dx: 6, dy: 0 });
    expect(left).toEqual({ dx: -6, dy: 0 });

    const cleaned = sanitizeProjectAsset({
      id: 'ast-gunner',
      kind: 'sprite',
      name: 'Gunner',
      width: 16,
      height: 16,
      anchor: { x: 15, y: 7 },
      updatedAtMs: 1,
    });
    expect(cleaned?.anchor).toEqual({ x: 15, y: 7 });
  });
});
