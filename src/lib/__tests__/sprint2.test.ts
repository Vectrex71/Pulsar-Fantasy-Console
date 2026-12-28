import { describe, expect, it } from 'vitest';
import {
  getSlopeSurfaceY,
  hasActorGroundUnderFeet,
  isActorStandingOnPlatform,
  resolveActorPlatformCollisions,
  resolveActorTileCollision,
  stepPatrolActorsAndCarry,
  type StageActor,
} from '../../components/apps/stage/stageRuntimeUtils';
import {
  MAX_AUDIO_DATA_URL_LEN,
  sanitizeAudioDataUrl,
} from '../sfxSynth';
import {
  MOD_DATA_URL_PREFIX,
  arrayBufferToModDataUrl,
  isModMusicAsset,
  modDataUrlToArrayBuffer,
} from '../tracker/modAssetUtils';
import { exportMODFile } from '../tracker/modCodec';
import { createEmptySong } from '../tracker/types';

function makeActor(overrides: Partial<StageActor> = {}): StageActor {
  return {
    name: 'player',
    assetId: 'ast-1',
    tag: 'player',
    x: 40,
    y: 80,
    prevX: 40,
    prevY: 80,
    vx: 0,
    vy: 0,
    size: 16,
    scaleX: 1,
    scaleY: 1,
    angle: 0,
    opacity: 100,
    flipX: false,
    flipY: false,
    friction: 0,
    gravity: 0,
    gravityX: 0,
    restitution: null,
    grounded: false,
    bounceWalls: false,
    wrapWalls: false,
    visible: true,
    attachOffsetX: 0,
    attachOffsetY: 0,
    attachFollowRotation: false,
    flashColorIdx: 0,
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

describe('Sprint 2 — Slopes physics', () => {
  const cols = 6;
  const rows = 8;

  function makeRampMap() {
    const solid = new Array<number>(cols * rows).fill(0);
    // Floor at row 6 cols 0..1, slope_up at col 2 row 5, solid crest at col 3 row 5, slope_down at col 4 row 5
    solid[6 * cols + 0] = 1;
    solid[6 * cols + 1] = 1;
    solid[5 * cols + 2] = 5; // slope_up (/)
    solid[5 * cols + 3] = 1; // crest wall/floor
    solid[5 * cols + 4] = 6; // slope_down (\)
    solid[6 * cols + 5] = 1;
    return { cols, rows, solid };
  }

  it('computes exact 45-degree slope surfaces for slope_up (5) and slope_down (6)', () => {
    const tm = makeRampMap();
    expect(getSlopeSurfaceY(tm, 32, 2, 5, 16)).toBe(96);
    expect(getSlopeSurfaceY(tm, 40, 2, 5, 16)).toBe(88);
    expect(getSlopeSurfaceY(tm, 48, 2, 5, 16)).toBe(80);
    expect(getSlopeSurfaceY(tm, 64, 4, 5, 16)).toBe(80);
    expect(getSlopeSurfaceY(tm, 72, 4, 5, 16)).toBe(88);
    expect(getSlopeSurfaceY(tm, 80, 4, 5, 16)).toBe(96);
  });

  it('walks smoothly uphill and sticks going downhill without snagging', () => {
    const tm = makeRampMap();
    const p = makeActor({ x: 36, y: 88, prevX: 32, prevY: 88, vx: 4, vy: 0 });
    expect(resolveActorTileCollision(p, tm, 16)).toBe(true);
    expect(p.grounded).toBe(true);
    // At x=36 on slope_up (32..48), surfaceY = 96 - 4 = 92; center y = 92 - 8 = 84
    expect(p.y).toBeCloseTo(84, 2);
    expect(hasActorGroundUnderFeet(p, tm, 16)).toBe(true);

    // Move right onto crest edge (x=48) — should lift cleanly to y=72 and NOT snag solid col 3
    p.x = 48;
    p.vx = 4;
    p.vy = 0;
    p.grounded = false;
    resolveActorTileCollision(p, tm, 16);
    expect(p.x).toBe(48);
    expect(p.y).toBeCloseTo(72, 2);
    expect(p.grounded).toBe(true);

    // While back toe still overlaps solid crest col 3 (x=68, left edge=60 < 64), feet remain supported at y=80
    p.x = 68;
    p.y = 72;
    p.prevX = 64;
    p.prevY = 72;
    p.vx = 4;
    p.vy = 0;
    resolveActorTileCollision(p, tm, 16);
    expect(p.y).toBeCloseTo(72, 2);
    expect(p.grounded).toBe(true);

    // Once clear of crest corner (x=73, left edge=65 > 64), downhill stickiness snaps onto slope_down (80 + 9 = 89 -> y = 81)
    p.x = 73;
    p.prevX = 68;
    p.prevY = 72;
    p.vx = 5;
    p.vy = 0;
    p.grounded = false;
    resolveActorTileCollision(p, tm, 16);
    expect(p.y).toBeCloseTo(81, 2);
    expect(p.grounded).toBe(true);
  });

  it('releases cleanly when jumping upward off a slope', () => {
    const tm = makeRampMap();
    const p = makeActor({ x: 40, y: 74, prevX: 40, prevY: 80, vx: 0, vy: -6 });
    resolveActorTileCollision(p, tm, 16);
    expect(p.vy).toBe(-6);
    expect(p.y).toBe(74);
    expect(p.grounded).toBe(false);
  });
});

describe('Sprint 2 — Moving platforms & patrol carry', () => {
  it('carries a rider horizontally and vertically with a patrolling platform', () => {
    const plat = makeActor({
      name: 'lift',
      x: 100,
      y: 200,
      size: 32,
      isPlatform: true,
      platformMode: 'oneway',
      patrol: { x1: 100, y1: 200, x2: 200, y2: 100, speed: 10, t: 0, dir: 1 },
    });
    // Platform top is 200 - 16 = 184; player bottom is 176 + 8 = 184
    const player = makeActor({ name: 'player', x: 100, y: 176, prevX: 100, prevY: 176, size: 16 });
    expect(isActorStandingOnPlatform(player, [plat, player])).toBe(true);

    const oldPlatX = plat.x;
    const oldPlatY = plat.y;
    stepPatrolActorsAndCarry([plat, player]);
    const dx = plat.x - oldPlatX;
    const dy = plat.y - oldPlatY;

    expect(dx).toBeGreaterThan(0);
    expect(dy).toBeLessThan(0);
    expect(player.x).toBeCloseTo(100 + dx, 4);
    expect(player.y).toBeCloseTo(176 + dy, 4);
    expect(player.grounded).toBe(true);
  });

  it('distinguishes one-way pass-through from solid moving platform blocking', () => {
    const oneway = makeActor({
      name: 'ow',
      x: 100,
      y: 100,
      size: 32,
      isPlatform: true,
      platformMode: 'oneway',
    });
    const jumper = makeActor({ name: 'p1', x: 100, y: 110, prevX: 100, prevY: 118, vy: -5, size: 16 });
    expect(resolveActorPlatformCollisions(jumper, [oneway, jumper])).toBe(false);
    expect(jumper.vy).toBe(-5);

    const solid = makeActor({
      name: 'sp',
      x: 100,
      y: 100,
      size: 32,
      isPlatform: true,
      platformMode: 'solid',
    });
    const blocker = makeActor({ name: 'p2', x: 100, y: 118, prevX: 100, prevY: 126, vy: -5, size: 16 });
    expect(resolveActorPlatformCollisions(blocker, [solid, blocker])).toBe(true);
    expect(blocker.y).toBe(124); // bottom of solid (116) + halfH (8)
    expect(blocker.vy).toBe(0);
  });

  it('catches falling actors on thin one-way moving platforms using swept prevYOverride', () => {
    // Mirrors Demo lift1: size 32, thin 12px hitbox (top=122, bottom=134)
    const lift = makeActor({
      name: 'lift1',
      x: 528,
      y: 128,
      size: 32,
      hitboxW: 32,
      hitboxH: 12,
      isPlatform: true,
      platformMode: 'oneway',
    });
    // Actor falls with vy=6 so curBottom (128.5) is already > pTop + 4 (126),
    // and actor.prevY was already overwritten by resolveActorTileCollision.
    const lander = makeActor({
      name: 'player',
      x: 528,
      y: 120.5,
      prevX: 528,
      prevY: 120.5,
      vy: 6,
      size: 16,
    });
    expect(resolveActorPlatformCollisions(lander, [lift, lander], 114.5)).toBe(true);
    expect(lander.y).toBe(114); // pTop (122) - halfH (8)
    expect(lander.grounded).toBe(true);
    expect(lander.vy).toBe(0);

    // High-speed fall completely past platform bottom in a single step still lands cleanly
    const fast = makeActor({
      name: 'fast',
      x: 528,
      y: 146,
      prevX: 528,
      prevY: 110,
      vy: 36,
      size: 16,
    });
    expect(resolveActorPlatformCollisions(fast, [lift, fast])).toBe(true);
    expect(fast.y).toBe(114);
    expect(fast.grounded).toBe(true);
    expect(fast.vy).toBe(0);
  });
});

describe('Sprint 2 — .MOD asset utilities & sanitization', () => {
  it('roundtrips a binary .MOD buffer through base64 data URL', () => {
    const raw = new Uint8Array(1200);
    raw[0] = 77; // 'M'
    raw[1080] = 'M'.charCodeAt(0);
    raw[1081] = '.'.charCodeAt(0);
    raw[1082] = 'K'.charCodeAt(0);
    raw[1083] = '.'.charCodeAt(0);
    raw[1199] = 0x7f;

    const url = arrayBufferToModDataUrl(raw.buffer);
    expect(url.startsWith(MOD_DATA_URL_PREFIX)).toBe(true);
    expect(sanitizeAudioDataUrl(url)).toBe(url);
    expect(isModMusicAsset({ kind: 'music', audioDataUrl: url })).toBe(true);
    expect(isModMusicAsset({ kind: 'sfx', audioDataUrl: url })).toBe(false);

    const decoded = modDataUrlToArrayBuffer(url);
    expect(decoded).not.toBeNull();
    const back = new Uint8Array(decoded!);
    expect(back.length).toBe(1200);
    expect(back[1080]).toBe('M'.charCodeAt(0));
    expect(back[1199]).toBe(0x7f);
  });

  it('keeps WAV SFX size cap intact while allowing larger .MOD assets', () => {
    const hugeWav = `data:audio/wav;base64,${'A'.repeat(MAX_AUDIO_DATA_URL_LEN + 10)}`;
    expect(sanitizeAudioDataUrl(hugeWav)).toBeUndefined();

    const midMod = `${MOD_DATA_URL_PREFIX}${'A'.repeat(MAX_AUDIO_DATA_URL_LEN + 5000)}`;
    expect(sanitizeAudioDataUrl(midMod)).toBe(midMod);
  });

  it('persists non-default BPM inside exported .MOD via row-0 Fxx when absent', () => {
    const song = createEmptySong('BPM Test');
    song.bpm = 148;
    const buf = exportMODFile(song);
    const bytes = new Uint8Array(buf);
    // Pattern 0 row 0 starts at byte 1084 (4 bytes per channel)
    expect(bytes[1084 + 2] & 0x0f).toBe(0x0f);
    expect(bytes[1084 + 3]).toBe(148);

    // Existing row-0 BPM command is preserved instead of overwritten
    song.patterns[0].rows[0][1] = { note: 0, period: 0, sample: 0, effect: 0x0f, param: 162 };
    const buf2 = exportMODFile(song);
    const bytes2 = new Uint8Array(buf2);
    expect(bytes2[1084 + 2] & 0x0f).toBe(0x00);
    expect(bytes2[1084 + 4 + 2] & 0x0f).toBe(0x0f);
    expect(bytes2[1084 + 4 + 3]).toBe(162);

    // Default 125 BPM does not inject an unnecessary Fxx command
    const defSong = createEmptySong('Default BPM');
    defSong.bpm = 125;
    const buf3 = exportMODFile(defSong);
    const bytes3 = new Uint8Array(buf3);
    expect(bytes3[1084 + 2] & 0x0f).toBe(0x00);
    expect(bytes3[1084 + 3]).toBe(0x00);
  });
});
