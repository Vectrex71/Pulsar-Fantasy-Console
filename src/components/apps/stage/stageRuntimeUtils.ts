import { deserializePaintLayers } from '../../../lib/layerCodec';
import type { IndexedBackdropSurface } from '../../../lib/layerCodec';
import { soundEngine } from '../../../lib/soundEngine';
import { blitBufferToImageData, compositeLayersToBuffer } from '../paint/paintEngine';
import type {
  DrumKind,
  GamepadAxisId,
  GamepadButtonId,
  ParticleStyleKind,
  SceneTransitionKind,
} from '../../../lib/blockRuntime';
import type { PixelHitbox, ProjectAsset, SavedPaintLayer } from '../../../types/craft';

export interface ActorGlide {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  elapsed: number;
  duration: number;
}

export interface ActorPatrol {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  speed: number;
  t: number; // 0..1 progress along segment
  dir: 1 | -1;
}

export interface StageActor {
  name: string;
  assetId: string;
  tag: string;
  x: number;
  y: number;
  prevX?: number;
  prevY?: number;
  vx: number;
  vy: number;
  size: number;
  scaleX: number;
  scaleY: number;
  angle: number; // degrees, 0 = right
  opacity: number; // 0..100
  flipX: boolean;
  flipY: boolean;
  friction: number; // 0..1 damping factor (0 = no damping)
  gravity: number;
  gravityX: number;
  restitution: number | null; // null = default lossless bounceWalls (1.0)
  grounded: boolean;
  bounceWalls: boolean;
  wrapWalls: boolean;
  visible: boolean;
  parentActor?: string;
  attachOffsetX: number;
  attachOffsetY: number;
  attachFollowRotation: boolean;
  flashColorIdx: number;
  flashTimer: number;
  tintColorIdx?: number | null;
  tintStrength?: number; // 0..100
  afterimageEnabled?: boolean;
  afterimageColorIdx?: number;
  afterimageFadeSec?: number;
  afterimageAccum?: number;
  sayText?: string;
  sayTimer: number;
  glide?: ActorGlide;
  // Multi-frame sprite animation & state clip tracking
  frameIndex: number; // 0-based
  animState: string; // normalized lowercase active state ('' = full strip)
  animStartFrame: number; // inclusive 0-based start index
  animEndFrame: number; // inclusive 0-based end index
  animFinished: boolean; // true when a non-looping clip reaches animEndFrame
  animPlaying: boolean;
  animFps: number;
  animLoop: boolean;
  animAccum: number;
  // Optional decoupled collision hitbox & per-instance custom properties
  hitboxW?: number;
  hitboxH?: number;
  hitboxOffX?: number;
  hitboxOffY?: number;
  data?: Record<string, string | number | boolean>;
  // Moving platforms & patrol paths
  isPlatform?: boolean;
  platformMode?: 'oneway' | 'solid';
  patrol?: ActorPatrol;
  // Projectiles, auto-cleanup & invulnerability frames (i-frames)
  ttl?: number; // seconds remaining before auto-removal (undefined = persistent)
  destroyOnOffscreen?: boolean;
  destroyOnWall?: boolean;
  invulnTimer?: number; // seconds remaining (auto-blinks sprite while > 0)
}

export interface StageAfterimage {
  x: number;
  y: number;
  assetId: string;
  frameIndex: number;
  size: number;
  scaleX: number;
  scaleY: number;
  angle: number;
  flipX: boolean;
  flipY: boolean;
  colorIdx: number;
  life: number;
  maxLife: number;
}

export interface StageLightningBolt {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  colorIdx: number;
  width: number;
  jitterPx: number;
  life: number;
  maxLife: number;
  seed: number;
}

export interface StageLight {
  x: number;
  y: number;
  radius: number;
  strength: number; // 0..1
}

export const MAX_AFTERIMAGES = 120;
export const MAX_LIGHTNING_BOLTS = 48;
export const MAX_LIGHTS = 64;

/** Build jagged lightning segments perpendicular to the line from (x1,y1) to (x2,y2). */
export function buildLightningPoints(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  jitterPx: number,
  seed: number
): Array<{ x: number; y: number }> {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 2) {
    return [
      { x: x1, y: y1 },
      { x: x2, y: y2 },
    ];
  }
  const segments = Math.max(3, Math.min(20, Math.round(dist / 16)));
  const nx = -dy / dist;
  const ny = dx / dist;
  const pts: Array<{ x: number; y: number }> = [{ x: x1, y: y1 }];
  let s = (Math.floor(seed * 9973) || 1) >>> 0;
  const nextRand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
  for (let i = 1; i < segments; i += 1) {
    const t = i / segments;
    const envelope = Math.sin(Math.PI * t);
    const offset = (nextRand() * 2 - 1) * jitterPx * (0.45 + 0.55 * envelope);
    pts.push({
      x: x1 + dx * t + nx * offset,
      y: y1 + dy * t + ny * offset,
    });
  }
  pts.push({ x: x2, y: y2 });
  return pts;
}

export interface StageParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  size: number;
  colorIdx: number;
  life: number;
  maxLife: number;
  style: ParticleStyleKind;
  phase: number;
}

export interface StageEmitter {
  name: string;
  style: ParticleStyleKind;
  x: number;
  y: number;
  ratePerFrame: number;
  colorIdx: number;
  accum: number;
  attachActor?: string;
  offsetX: number;
  offsetY: number;
  followRotation: boolean;
}

export interface StageTransition {
  kind: SceneTransitionKind;
  timer: number;
  duration: number;
}

export interface ScheduledTask {
  remainingSec: number;
  fn: () => void;
}

export interface StageCameraState {
  x: number;
  y: number;
  followActor: string;
  followSmooth: number;
  clampBounds: boolean;
  lookAheadX?: number;
  currentLookAheadX?: number;
}

export const MAX_STAGE_DRAWINGS = 2400;

export type DrawCmd =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; colorIdx: number; hud?: boolean }
  | {
      kind: 'rect-outline';
      x: number;
      y: number;
      w: number;
      h: number;
      colorIdx: number;
      hud?: boolean;
    }
  | { kind: 'circle'; x: number; y: number; r: number; colorIdx: number; hud?: boolean }
  | {
      kind: 'circle-outline';
      x: number;
      y: number;
      r: number;
      colorIdx: number;
      width: number;
      hud?: boolean;
    }
  | {
      kind: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      colorIdx: number;
      width: number;
      hud?: boolean;
    }
  | { kind: 'pixel'; x: number; y: number; colorIdx: number; size?: number; hud?: boolean }
  | {
      kind: 'dot-sphere';
      x: number;
      y: number;
      r: number;
      colorIdx: number;
      accentColorIdx: number;
      label: string;
      speed: number;
      hud?: boolean;
    }
  | {
      kind: 'pseudo3d-road';
      horizonY: number;
      scroll: number;
      curve: number;
      offset: number;
      colorIdx: number;
      grassColorIdx: number;
      curbColorIdx: number;
      hud?: boolean;
    }
  | {
      kind: 'mini-raycast';
      x: number;
      y: number;
      angleDeg: number;
      fovDeg: number;
      colorIdx: number;
      floorColorIdx: number;
      ceilColorIdx: number;
      hud?: boolean;
    }
  | {
      kind: 'bar';
      x: number;
      y: number;
      w: number;
      h: number;
      value: number;
      max: number;
      colorIdx: number;
      hud?: boolean;
    }
  | {
      kind: 'text';
      text: string;
      x: number;
      y: number;
      colorIdx: number;
      fontSize: number;
      hud?: boolean;
    };

// Compact 3x5 bitmap glyphs for zero-allocation 3D dot-sphere equator text.
const MINI_FONT_3X5: Record<string, number> = {
  '0': 0b111_101_101_101_111,
  '1': 0b010_110_010_010_111,
  '2': 0b111_001_111_100_111,
  '3': 0b111_001_111_001_111,
  '4': 0b101_101_111_001_001,
  '5': 0b111_100_111_001_111,
  '6': 0b111_100_111_101_111,
  '7': 0b111_001_001_010_010,
  '8': 0b111_101_111_101_111,
  '9': 0b111_101_111_001_111,
  A: 0b010_101_111_101_101,
  B: 0b110_101_110_101_110,
  C: 0b111_100_100_100_111,
  D: 0b110_101_101_101_110,
  E: 0b111_100_110_100_111,
  F: 0b111_100_110_100_100,
  G: 0b111_100_101_101_111,
  H: 0b101_101_111_101_101,
  I: 0b111_010_010_010_111,
  J: 0b001_001_001_101_111,
  K: 0b101_101_110_101_101,
  L: 0b100_100_100_100_111,
  M: 0b101_111_111_101_101,
  N: 0b111_101_101_101_101,
  O: 0b111_101_101_101_111,
  P: 0b111_101_111_100_100,
  Q: 0b111_101_101_111_001,
  R: 0b110_101_110_101_101,
  S: 0b111_100_111_001_111,
  T: 0b111_010_010_010_010,
  U: 0b101_101_101_101_111,
  V: 0b101_101_101_101_010,
  W: 0b101_101_111_111_101,
  X: 0b101_101_010_101_101,
  Y: 0b101_101_010_010_010,
  Z: 0b111_001_010_100_111,
  '.': 0b000_000_000_000_010,
  '-': 0b000_000_111_000_000,
  '!': 0b010_010_010_000_010,
  ':': 0b000_010_000_010_000,
  ' ': 0,
};

/**
 * Lightweight, zero-allocation Canvas2D 3D dot-sphere renderer inspired by classic
 * fantasy-console demoscene intros. Tuned to stay well under 0.3ms/frame on low-end
 * Chromebooks and Raspberry Pi browsers.
 */
export function renderDotSphere(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  colorHex: string,
  accentHex: string,
  label: string,
  timeSec: number,
  speed: number
): void {
  const r = Math.max(12, Math.min(240, radius));
  const yaw = timeSec * (Number.isFinite(speed) ? speed : 0.9);
  const tilt = 0.32 + Math.sin(timeSec * 0.45) * 0.08;
  const cosTilt = Math.cos(tilt);
  const sinTilt = Math.sin(tilt);
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  ctx.save();
  ctx.fillStyle = colorHex;
  ctx.strokeStyle = colorHex;

  // 1. Latitude/longitude sphere shell (~280 dots total — super fast on Pi/Chromebook)
  const latBands = 13;
  const maxLon = 26;
  for (let i = 1; i < latBands; i++) {
    const phi = (i / latBands) * Math.PI - Math.PI * 0.5;
    const cosPhi = Math.cos(phi);
    const sinPhi = Math.sin(phi);
    const lonCount = Math.max(8, Math.round(maxLon * cosPhi));
    for (let j = 0; j < lonCount; j++) {
      const theta = (j / lonCount) * Math.PI * 2;
      const lx = cosPhi * Math.cos(theta);
      const lz = cosPhi * Math.sin(theta);
      // Yaw around Y
      const rx = lx * cosY - lz * sinY;
      const rz0 = lx * sinY + lz * cosY;
      // Tilt around X
      const ry = sinPhi * cosTilt - rz0 * sinTilt;
      const rz = sinPhi * sinTilt + rz0 * cosTilt;
      const depth = (rz + 1) * 0.5;
      const px = Math.round(cx + rx * r);
      const py = Math.round(cy + ry * r);
      const sz = depth > 0.68 ? 2 : 1;
      ctx.globalAlpha = 0.16 + depth * 0.72;
      ctx.fillRect(px, py, sz, sz);
    }
  }

  // 2. Optional equator dot-matrix text (wrapping cleanly around the sphere)
  const cleanLabel = (label || '').toUpperCase().slice(0, 12);
  if (cleanLabel.length > 0) {
    ctx.fillStyle = accentHex;
    const cols = cleanLabel.length * 4;
    const arcSpan = Math.min(Math.PI * 1.45, Math.max(0.9, cleanLabel.length * 0.24));
    const startAngle = -yaw * 1.15;
    const dotSize = Math.max(2, Math.round(r / 30));
    const rowStep = 0.105;
    for (let ci = 0; ci < cleanLabel.length; ci++) {
      const glyph = MINI_FONT_3X5[cleanLabel[ci]] ?? 0;
      if (!glyph) continue;
      for (let gx = 0; gx < 3; gx++) {
        const theta = startAngle + ((ci * 4 + gx) / cols - 0.5) * arcSpan;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        for (let gy = 0; gy < 5; gy++) {
          const bit = 1 << ((4 - gy) * 3 + (2 - gx));
          if ((glyph & bit) === 0) continue;
          const phi = (gy - 2) * rowStep;
          const cosPhi = Math.cos(phi);
          const ry0 = Math.sin(phi);
          const rx = cosPhi * sinT;
          const rz0 = cosPhi * cosT;
          const ry = ry0 * cosTilt - rz0 * sinTilt;
          const rz = ry0 * sinTilt + rz0 * cosTilt;
          if (rz < -0.55) continue;
          const depth = (rz + 1) * 0.5;
          ctx.globalAlpha = rz > 0 ? 0.45 + depth * 0.55 : 0.14 + depth * 0.22;
          const px = Math.round(cx + rx * (r * 1.03)) - (dotSize >> 1);
          const py = Math.round(cy + ry * (r * 1.03)) - (dotSize >> 1);
          ctx.fillRect(px, py, dotSize, dotSize);
        }
      }
    }
  }

  // 3. Four orbiting surface sonar beacons with concentric pulsing rings
  ctx.lineWidth = 1;
  const beaconCount = 4;
  for (let b = 0; b < beaconCount; b++) {
    const phi = (b % 2 === 0 ? -0.58 : 0.52) + Math.sin(timeSec * 0.8 + b * 1.7) * 0.14;
    const theta = yaw * 0.85 + b * (Math.PI * 0.5) + 0.4;
    const cosPhi = Math.cos(phi);
    const lx = cosPhi * Math.cos(theta);
    const lz = cosPhi * Math.sin(theta);
    const ry0 = Math.sin(phi);
    const ry = ry0 * cosTilt - lz * sinTilt;
    const rz = ry0 * sinTilt + lz * cosTilt;
    if (rz < -0.2) continue;
    const bx = cx + lx * r;
    const by = cy + ry * r;
    const pulse = (timeSec * 0.9 + b * 0.25) % 1;
    const vis = Math.max(0.25, (rz + 0.2) / 1.2);
    ctx.strokeStyle = b % 2 === 0 ? '#ffffff' : colorHex;
    for (let ring = 0; ring < 3; ring++) {
      const rp = (pulse + ring * 0.33) % 1;
      const rr = 3 + rp * (r * 0.28);
      ctx.globalAlpha = (1 - rp) * 0.7 * vis;
      ctx.beginPath();
      ctx.arc(bx, by, rr, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.95 * vis;
    ctx.fillRect(Math.round(bx - 1), Math.round(by - 1), 3, 3);
  }

  ctx.restore();
}

/**
 * Classic OutRun / Lotus Turbo Esprit pseudo-3D scanline road renderer.
 * Draws banded asphalt, alternating grass stripes, rumble curbs, lane dashes,
 * and perspective curve bending in a single zero-allocation pass (< 0.2ms on Pi).
 */
export function renderPseudo3dRoad(
  ctx: CanvasRenderingContext2D,
  stageW: number,
  stageH: number,
  horizonY: number,
  scroll: number,
  curve: number,
  offset: number,
  roadHex: string,
  grassHex: string,
  curbHex: string
): void {
  const hy = Math.max(0, Math.min(stageH - 8, Math.round(horizonY)));
  const roadH = stageH - hy;
  if (roadH <= 0) return;

  const bandH = roadH > 180 ? 3 : 2;
  const safeCurve = Number.isFinite(curve) ? Math.max(-2.5, Math.min(2.5, curve)) : 0;
  const safeOffset = Number.isFinite(offset) ? Math.max(-2, Math.min(2, offset)) : 0;
  const safeScroll = Number.isFinite(scroll) ? scroll : 0;

  ctx.save();
  for (let sy = 0; sy < roadH; sy += bandH) {
    const y = hy + sy;
    const p = (sy + bandH * 0.5) / roadH; // 0 = horizon, 1 = bottom
    const z = 1 / (p + 0.08);
    const stripe = Math.floor(z * 1.15 + safeScroll * 0.08) & 1;

    // 1. Alternating grass/shoulder base
    ctx.globalAlpha = 1;
    ctx.fillStyle = grassHex;
    ctx.fillRect(0, y, stageW, bandH);
    if (stripe === 1) {
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, y, stageW, bandH);
      ctx.globalAlpha = 1;
    }

    // 2. Perspective road center, half-width, curb width
    const persp = 1 - p;
    const curveShift = safeCurve * persp * persp * stageW * 0.28;
    const playerShift = -safeOffset * p * stageW * 0.3;
    const cx = stageW * 0.5 + curveShift + playerShift;
    const halfW = (0.045 + p * 0.52) * stageW;
    const curbW = Math.max(2, halfW * 0.11);

    // 3. Rumble curbs (alternating curbColor / white)
    ctx.fillStyle = stripe === 0 ? curbHex : '#f4f8fc';
    ctx.fillRect(Math.round(cx - halfW - curbW), y, Math.round(halfW * 2 + curbW * 2), bandH);

    // 4. Asphalt deck
    ctx.fillStyle = roadHex;
    ctx.fillRect(Math.round(cx - halfW), y, Math.round(halfW * 2), bandH);
    if (stripe === 1) {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#000000';
      ctx.fillRect(Math.round(cx - halfW), y, Math.round(halfW * 2), bandH);
      ctx.globalAlpha = 1;
    }

    // 5. Center dashed lane markers
    if (stripe === 0) {
      const dashW = Math.max(1, Math.round(halfW * 0.045));
      ctx.fillStyle = '#f4f8fc';
      ctx.globalAlpha = 0.85;
      ctx.fillRect(Math.round(cx - dashW * 0.5), y, dashW, bandH);
    }
  }

  // Subtle horizon depth haze so distant bands blend cleanly into the sky
  const hazeH = Math.min(26, Math.round(roadH * 0.16));
  if (hazeH > 2) {
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#0a0f1c';
    ctx.fillRect(0, hy, stageW, Math.round(hazeH * 0.45));
    ctx.globalAlpha = 0.12;
    ctx.fillRect(0, hy + Math.round(hazeH * 0.45), stageW, Math.round(hazeH * 0.55));
  }
  ctx.restore();
}

// Built-in 10x10 fallback dungeon room so the Mini-Raycaster renders instant 3D corridors
// even before a custom tilemap has been painted on the scene.
const FALLBACK_RAY_COLS = 10;
const FALLBACK_RAY_ROWS = 10;
const FALLBACK_RAY_SOLID = new Uint8Array([
  1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
  1, 0, 0, 0, 0, 0, 0, 0, 0, 1,
  1, 0, 1, 1, 0, 0, 1, 0, 0, 1,
  1, 0, 1, 0, 0, 0, 1, 0, 0, 1,
  1, 0, 0, 0, 0, 0, 0, 0, 0, 1,
  1, 0, 0, 0, 1, 0, 0, 1, 0, 1,
  1, 0, 1, 0, 1, 0, 0, 1, 0, 1,
  1, 0, 1, 0, 0, 0, 0, 0, 0, 1,
  1, 0, 0, 0, 0, 0, 0, 0, 0, 1,
  1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
]);

/**
 * Lightweight DDA Grid Raycaster (Wolfenstein 3D style) using the scene's solid tilemap.
 * Zero per-frame allocations, fisheye-corrected, N/S vs E/W shaded, ~0.3ms/frame on Pi.
 */
export function renderMiniRaycast(
  ctx: CanvasRenderingContext2D,
  stageW: number,
  stageH: number,
  worldX: number,
  worldY: number,
  angleDeg: number,
  fovDeg: number,
  wallHex: string,
  floorHex: string,
  ceilHex: string,
  tilemap: { cols: number; rows: number; solid: Uint8Array | number[]; tileSize: number } | null
): void {
  const hasMapWalls =
    tilemap !== null &&
    tilemap.cols >= 2 &&
    tilemap.rows >= 2 &&
    tilemap.solid.length >= tilemap.cols * tilemap.rows &&
    tilemap.solid.some((v) => v === 1);

  const cols = hasMapWalls ? tilemap!.cols : FALLBACK_RAY_COLS;
  const rows = hasMapWalls ? tilemap!.rows : FALLBACK_RAY_ROWS;
  const solid = hasMapWalls ? tilemap!.solid : FALLBACK_RAY_SOLID;
  const tileSize = hasMapWalls ? Math.max(4, tilemap!.tileSize) : 32;

  let posX = (Number.isFinite(worldX) ? worldX : tileSize * 1.5) / tileSize;
  let posY = (Number.isFinite(worldY) ? worldY : tileSize * 1.5) / tileSize;
  // Clamp player safely inside map bounds so rays never start out-of-bounds
  if (!hasMapWalls && (posX < 1 || posX > cols - 1 || posY < 1 || posY > rows - 1)) {
    posX = 1.5;
    posY = 4.5;
  } else {
    posX = Math.max(0.2, Math.min(cols - 0.2, posX));
    posY = Math.max(0.2, Math.min(rows - 0.2, posY));
  }

  const baseAngle = ((Number.isFinite(angleDeg) ? angleDeg : 0) * Math.PI) / 180;
  const fovRad = ((Number.isFinite(fovDeg) ? Math.max(20, Math.min(120, fovDeg)) : 60) * Math.PI) / 180;
  const halfH = stageH * 0.5;
  const colW = stageW > 420 ? 4 : 3;
  const maxDist = Math.max(12, Math.min(28, Math.max(cols, rows) * 1.4));

  ctx.save();
  // 1. Ceiling & Floor backdrop with subtle depth shading near horizon
  ctx.fillStyle = ceilHex;
  ctx.fillRect(0, 0, stageW, Math.ceil(halfH));
  ctx.fillStyle = floorHex;
  ctx.fillRect(0, Math.floor(halfH), stageW, Math.ceil(halfH));
  ctx.fillStyle = '#000000';
  ctx.globalAlpha = 0.42;
  ctx.fillRect(0, Math.round(halfH - stageH * 0.14), stageW, Math.round(stageH * 0.28));
  ctx.globalAlpha = 1;

  // 2. DDA raycast vertical wall strips
  const rayCount = Math.ceil(stageW / colW);
  for (let i = 0; i < rayCount; i++) {
    const camX = (i / Math.max(1, rayCount - 1)) * 2 - 1;
    const rayAng = baseAngle + camX * (fovRad * 0.5);
    const dirX = Math.cos(rayAng);
    const dirY = Math.sin(rayAng);

    let mapX = Math.floor(posX);
    let mapY = Math.floor(posY);
    const deltaDistX = dirX === 0 ? 1e30 : Math.abs(1 / dirX);
    const deltaDistY = dirY === 0 ? 1e30 : Math.abs(1 / dirY);

    let stepX = 1;
    let sideDistX = 0;
    if (dirX < 0) {
      stepX = -1;
      sideDistX = (posX - mapX) * deltaDistX;
    } else {
      stepX = 1;
      sideDistX = (mapX + 1 - posX) * deltaDistX;
    }

    let stepY = 1;
    let sideDistY = 0;
    if (dirY < 0) {
      stepY = -1;
      sideDistY = (posY - mapY) * deltaDistY;
    } else {
      stepY = 1;
      sideDistY = (mapY + 1 - posY) * deltaDistY;
    }

    let hit = false;
    let side = 0;
    let steps = 0;
    while (!hit && steps < 48) {
      steps += 1;
      if (sideDistX < sideDistY) {
        sideDistX += deltaDistX;
        mapX += stepX;
        side = 0;
      } else {
        sideDistY += deltaDistY;
        mapY += stepY;
        side = 1;
      }
      if (mapX < 0 || mapY < 0 || mapX >= cols || mapY >= rows) {
        hit = true;
        break;
      }
      if (solid[mapY * cols + mapX] === 1) {
        hit = true;
      }
    }

    if (!hit) continue;
    const rawDist = side === 0 ? sideDistX - deltaDistX : sideDistY - deltaDistY;
    // Remove fisheye lens distortion by projecting onto camera forward plane
    const perpDist = Math.max(0.08, rawDist * Math.cos(rayAng - baseAngle));
    if (perpDist > maxDist) continue;

    const lineH = Math.min(stageH * 2, Math.round(stageH / perpDist));
    const drawY = Math.round(halfH - lineH * 0.5);
    const sx = i * colW;

    // Subtle texture edge seam from hit fractional coordinate
    const wallX = side === 0 ? posY + rawDist * dirY : posX + rawDist * dirX;
    const frac = wallX - Math.floor(wallX);
    const isEdge = frac < 0.06 || frac > 0.94;

    ctx.globalAlpha = 1;
    ctx.fillStyle = wallHex;
    ctx.fillRect(sx, drawY, colW, lineH);

    // Distance fog + directional N/S vs E/W shading
    const fog = Math.min(0.84, (perpDist / maxDist) * 0.88);
    const sideShade = side === 1 ? 0.28 : 0;
    const seamShade = isEdge ? 0.24 : 0;
    const shade = Math.min(0.9, fog + sideShade + seamShade);
    if (shade > 0.02) {
      ctx.fillStyle = '#070b14';
      ctx.globalAlpha = shade;
      ctx.fillRect(sx, drawY, colW, lineH);
    }
  }

  ctx.restore();
}

export interface CachedSpriteFrames {
  stamp: number;
  frames: HTMLCanvasElement[];
}

export interface CachedBackdropCanvas {
  stamp: number;
  canvas: HTMLCanvasElement;
  surface?: IndexedBackdropSurface;
  cycleSig?: string;
}

export interface StageMusicPlayerState {
  assetId: string;
  loop: boolean;
  step: number;
  accumMs: number;
  bpm: number;
  charGrid: string[][];
}

export const MAX_PARTICLES = 320;
const CONFETTI_PALETTE = [3, 4, 5, 6, 7, 13, 14, 15, 21, 22, 23];
const FIRE_PALETTE = [5, 7, 14, 21];
export const SAVE_STORAGE_PREFIX = 'pulsar_save_v1_';
export const SAFE_OPEN_APP_IDS = new Set<string>([
  'craft-stage',
  'craft-paint',
  'craft-hitbox',
  'craft-assets',
  'craft-blocks',
  'craft-sound',
  'craft-sfx',
  'craft-wave',
  'craft-project',
  'craft-system',
  'craft-monitor',
  'craft-fonts',
  'craft-text',
  'craft-store',
  'desktop-prefs',
]);

const GAMEPAD_BUTTON_INDEX: Record<GamepadButtonId, number> = {
  a: 0,
  b: 1,
  x: 2,
  y: 3,
  l1: 4,
  r1: 5,
  l2: 6,
  r2: 7,
  select: 8,
  start: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
};

const GAMEPAD_AXIS_INDEX: Record<GamepadAxisId, number> = {
  lx: 0,
  ly: 1,
  rx: 2,
  ry: 3,
};

let gamepadDeadzone = 0.15;

export function setGamepadDeadzoneValue(next: number): void {
  if (!Number.isFinite(next)) return;
  gamepadDeadzone = Math.max(0.02, Math.min(0.6, next));
}

export function getGamepadDeadzoneValue(): number {
  return gamepadDeadzone;
}

export const ALL_GAMEPAD_BUTTONS: GamepadButtonId[] = [
  'a',
  'b',
  'x',
  'y',
  'l1',
  'r1',
  'l2',
  'r2',
  'up',
  'down',
  'left',
  'right',
  'start',
  'select',
];

export function readGamepadSnapshot(padIndex: number): Gamepad | null {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return null;
  }
  try {
    const pads = navigator.getGamepads();
    const pad = pads?.[padIndex];
    return pad && pad.connected ? pad : null;
  } catch {
    return null;
  }
}

export function isPadButtonPressed(pad: Gamepad, button: GamepadButtonId): boolean {
  const idx = GAMEPAD_BUTTON_INDEX[button];
  const btn = pad.buttons[idx];
  if (btn && (btn.pressed || btn.value > 0.5)) return true;
  // Bluetooth D-Pad fallback: some controllers expose D-Pad as axes[6] / axes[7]
  if (button === 'left' && typeof pad.axes[6] === 'number' && pad.axes[6] < -0.5) return true;
  if (button === 'right' && typeof pad.axes[6] === 'number' && pad.axes[6] > 0.5) return true;
  if (button === 'up' && typeof pad.axes[7] === 'number' && pad.axes[7] < -0.5) return true;
  if (button === 'down' && typeof pad.axes[7] === 'number' && pad.axes[7] > 0.5) return true;
  return false;
}

export function readPadAxis(pad: Gamepad, axis: GamepadAxisId): number {
  const idx = GAMEPAD_AXIS_INDEX[axis];
  const raw = pad.axes[idx] ?? 0;
  if (!Number.isFinite(raw) || Math.abs(raw) < gamepadDeadzone) return 0;
  return Math.round(Math.max(-1, Math.min(1, raw)) * 100) / 100;
}

export function triggerGamepadRumble(
  padIndex: number,
  strength: number,
  durationMs: number
): void {
  const pad = readGamepadSnapshot(padIndex) as
    | (Gamepad & {
        vibrationActuator?: {
          playEffect?: (
            type: string,
            params: {
              startDelay?: number;
              duration: number;
              weakMagnitude: number;
              strongMagnitude: number;
            }
          ) => Promise<unknown>;
        };
      })
    | null;
  const actuator = pad?.vibrationActuator;
  if (!actuator || typeof actuator.playEffect !== 'function') return;
  const mag = Math.max(0, Math.min(1, Number.isFinite(strength) ? strength : 0.6));
  const dur = Math.max(20, Math.min(2000, Number.isFinite(durationMs) ? Math.round(durationMs) : 160));
  try {
    void actuator.playEffect('dual-rumble', {
      startDelay: 0,
      duration: dur,
      weakMagnitude: mag,
      strongMagnitude: mag,
    });
  } catch {
    // ignore unsupported rumble controllers
  }
}

export function rotateOffsetDeg(dx: number, dy: number, angleDeg: number): { x: number; y: number } {
  if (angleDeg === 0) return { x: dx, y: dy };
  const rad = (angleDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    x: dx * c - dy * s,
    y: dx * s + dy * c,
  };
}

export function getActorHitboxCenter(a: StageActor): { cx: number; cy: number } {
  const ox = a.hitboxOffX ? a.hitboxOffX * (a.flipX ? -1 : 1) * (a.scaleX ?? 1) : 0;
  const oy = a.hitboxOffY ? a.hitboxOffY * (a.flipY ? -1 : 1) * (a.scaleY ?? 1) : 0;
  return { cx: a.x + ox, cy: a.y + oy };
}

export function getActorHalfExtents(a: StageActor): { halfW: number; halfH: number } {
  const baseW = a.hitboxW !== undefined ? a.hitboxW : a.size;
  const baseH = a.hitboxH !== undefined ? a.hitboxH : a.size;
  return {
    halfW: Math.max(2, Math.abs(baseW * (a.scaleX ?? 1)) * 0.5),
    halfH: Math.max(2, Math.abs(baseH * (a.scaleY ?? 1)) * 0.5),
  };
}

export function renderLayersToCanvas(
  layersData: SavedPaintLayer[] | undefined,
  w: number,
  h: number
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  if (ctx) {
    const layers = deserializePaintLayers(layersData, w, h);
    const flat = compositeLayersToBuffer(layers, w, h);
    const img = ctx.createImageData(w, h);
    blitBufferToImageData(flat, img);
    ctx.putImageData(img, 0, 0);
  }
  return off;
}

export function renderSpriteAssetFrames(asset: ProjectAsset): HTMLCanvasElement[] {
  const w = asset.width ?? 16;
  const h = asset.height ?? 16;
  if (Array.isArray(asset.frames) && asset.frames.length > 0) {
    return asset.frames.map((frameLayers) => renderLayersToCanvas(frameLayers, w, h));
  }
  return [renderLayersToCanvas(asset.layers, w, h)];
}

export function toActorSlug(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_ -]+/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 24);
  return clean || 'actor';
}

export function playSynthDrum(kind: DrumKind): void {
  if (kind === 'kick') {
    soundEngine.playSample('triangle', 95, 110);
  } else if (kind === 'snare') {
    soundEngine.playSample('noise', 260, 120);
  } else if (kind === 'hihat') {
    soundEngine.playSample('noise', 1600, 45);
  } else {
    soundEngine.playSample('square', 880, 70);
  }
}

export function createStyledParticle(
  x: number,
  y: number,
  colorIdx: number,
  style: ParticleStyleKind
): StageParticle {
  const phase = Math.random() * Math.PI * 2;
  switch (style) {
    case 'fire': {
      const maxLife = 0.25 + Math.random() * 0.4;
      const fireCol =
        Math.random() < 0.45
          ? colorIdx
          : FIRE_PALETTE[Math.floor(Math.random() * FIRE_PALETTE.length)];
      return {
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 4,
        vx: (Math.random() - 0.5) * 1.1,
        vy: -(1.2 + Math.random() * 2.4),
        gravity: -0.04,
        drag: 0.02,
        size: 3 + Math.floor(Math.random() * 4),
        colorIdx: fireCol,
        life: maxLife,
        maxLife,
        style,
        phase,
      };
    }
    case 'smoke': {
      const maxLife = 0.55 + Math.random() * 0.65;
      return {
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 0.85,
        vy: -(0.5 + Math.random() * 1.1),
        gravity: -0.015,
        drag: 0.015,
        size: 4 + Math.floor(Math.random() * 5),
        colorIdx,
        life: maxLife,
        maxLife,
        style,
        phase,
      };
    }
    case 'stars': {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.6 + Math.random() * 2.8;
      const maxLife = 0.45 + Math.random() * 0.55;
      return {
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 0.01,
        drag: 0.03,
        size: 3 + Math.floor(Math.random() * 3),
        colorIdx,
        life: maxLife,
        maxLife,
        style,
        phase,
      };
    }
    case 'rain': {
      const maxLife = 0.45 + Math.random() * 0.55;
      return {
        x: x + (Math.random() - 0.5) * 28,
        y: y + (Math.random() - 0.5) * 8,
        vx: -0.9 + (Math.random() - 0.5) * 0.3,
        vy: 5.2 + Math.random() * 2.6,
        gravity: 0.08,
        drag: 0,
        size: 2,
        colorIdx,
        life: maxLife,
        maxLife,
        style,
        phase,
      };
    }
    case 'snow': {
      const maxLife = 1.2 + Math.random() * 1.2;
      return {
        x: x + (Math.random() - 0.5) * 32,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 0.6,
        vy: 0.6 + Math.random() * 1.1,
        gravity: 0.005,
        drag: 0.005,
        size: 2 + Math.floor(Math.random() * 3),
        colorIdx,
        life: maxLife,
        maxLife,
        style,
        phase,
      };
    }
    case 'bubbles': {
      const maxLife = 0.75 + Math.random() * 0.85;
      return {
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 0.7,
        vy: -(0.7 + Math.random() * 1.3),
        gravity: -0.02,
        drag: 0.01,
        size: 3 + Math.floor(Math.random() * 4),
        colorIdx,
        life: maxLife,
        maxLife,
        style,
        phase,
      };
    }
    case 'confetti': {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.2 + Math.random() * 4.2;
      const maxLife = 0.75 + Math.random() * 0.85;
      const confettiCol = CONFETTI_PALETTE[Math.floor(Math.random() * CONFETTI_PALETTE.length)];
      return {
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.8,
        gravity: 0.09,
        drag: 0.03,
        size: 3 + Math.floor(Math.random() * 3),
        colorIdx: confettiCol,
        life: maxLife,
        maxLife,
        style,
        phase,
      };
    }
    case 'sparks':
    default: {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 4.5;
      const maxLife = 0.25 + Math.random() * 0.45;
      return {
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.8,
        gravity: 0.14,
        drag: 0.01,
        size: 2 + Math.floor(Math.random() * 4),
        colorIdx,
        life: maxLife,
        maxLife,
        style: 'sparks',
        phase,
      };
    }
  }
}

export interface CollisionTilemap {
  cols: number;
  rows: number;
  solid: number[];
  /** Optional custom 16x16 pixel hitbox lookup for a tile cell */
  getTileHitbox?: (col: number, row: number) => PixelHitbox | null;
}

function getTileWorldBox(
  tm: CollisionTilemap,
  col: number,
  row: number,
  tileSize: number
): { left: number; top: number; right: number; bottom: number } {
  const hb = tm.getTileHitbox?.(col, row);
  if (hb) {
    return {
      left: col * tileSize + hb.x,
      top: row * tileSize + hb.y,
      right: col * tileSize + hb.x + hb.w,
      bottom: row * tileSize + hb.y + hb.h,
    };
  }
  return {
    left: col * tileSize,
    top: row * tileSize,
    right: (col + 1) * tileSize,
    bottom: (row + 1) * tileSize,
  };
}

export function getSlopeSurfaceY(
  tm: CollisionTilemap,
  worldX: number,
  col: number,
  row: number,
  tileSize: number = 16
): number | null {
  if (col < 0 || row < 0 || col >= tm.cols || row >= tm.rows) return null;
  const z = tm.solid[row * tm.cols + col];
  if (z !== 5 && z !== 6) return null;
  const localX = Math.max(0, Math.min(tileSize, worldX - col * tileSize));
  return z === 5 ? (row + 1) * tileSize - localX : row * tileSize + localX;
}

export function hasActorGroundUnderFeet(
  a: StageActor,
  tm: CollisionTilemap,
  tileSize: number = 16
): boolean {
  const { halfW, halfH } = getActorHalfExtents(a);
  const { cx, cy } = getActorHitboxCenter(a);
  const feetY = cy + halfH;
  const probeY = feetY + 1;
  const minCol = Math.max(0, Math.floor((cx - halfW + 1) / tileSize));
  const maxCol = Math.min(tm.cols - 1, Math.floor((cx + halfW - 1) / tileSize));
  const minCheckRow = Math.max(0, Math.floor((feetY - 1) / tileSize));
  const maxCheckRow = Math.min(tm.rows - 1, Math.floor(probeY / tileSize));
  for (let r = minCheckRow; r <= maxCheckRow; r += 1) {
    for (let c = minCol; c <= maxCol; c += 1) {
      const z = tm.solid[r * tm.cols + c];
      if (z !== 1 && z !== 4) continue;
      const box = getTileWorldBox(tm, c, r, tileSize);
      if (cx + halfW - 0.5 <= box.left || cx - halfW + 0.5 >= box.right) continue;
      if (z === 1 && probeY >= box.top && feetY <= box.top + 3) return true;
      if (z === 4 && Math.abs(feetY - box.top) <= 2) return true;
    }
  }
  const footCol = Math.floor(cx / tileSize);
  const minR = Math.max(0, Math.floor((feetY - 4) / tileSize));
  const maxR = Math.min(tm.rows - 1, Math.floor((feetY + 4) / tileSize));
  for (let r = minR; r <= maxR; r += 1) {
    const sy = getSlopeSurfaceY(tm, cx, footCol, r, tileSize);
    if (sy !== null && Math.abs(feetY - sy) <= 3) return true;
  }
  return false;
}

export function resolveActorTileCollision(
  a: StageActor,
  tm: CollisionTilemap,
  tileSize: number = 16
): boolean {
  const { halfW, halfH } = getActorHalfExtents(a);
  const { cx: curCx, cy: curCy } = getActorHitboxCenter(a);
  const ox = curCx - a.x;
  const oy = curCy - a.y;
  let prevY = (a.prevY !== undefined ? a.prevY : a.y - a.vy) + oy;
  const motionDy = a.prevY !== undefined ? a.y - a.prevY : a.vy;
  let collided = false;
  const bounce = a.restitution ?? 0;

  const findSlopeSnapY = (cx: number, prevFeetY: number, curFeetY: number): number | null => {
    const col = Math.floor(cx / tileSize);
    if (col < 0 || col >= tm.cols) return null;
    const minRow = Math.max(0, Math.floor((curFeetY - tileSize * 0.75) / tileSize));
    const maxRow = Math.min(tm.rows - 1, Math.floor((curFeetY + 8) / tileSize));
    let bestY: number | null = null;
    for (let r = minRow; r <= maxRow; r += 1) {
      const sy = getSlopeSurfaceY(tm, cx, col, r, tileSize);
      if (sy !== null) {
        const touchingOrInside = curFeetY >= sy - 1 && prevFeetY <= (r + 1) * tileSize + 2;
        const downhillStick =
          sy > curFeetY &&
          sy - curFeetY <= 10 &&
          prevFeetY <= sy + 4 &&
          prevFeetY >= sy - 12;
        if (touchingOrInside || downhillStick) {
          if (bestY === null || sy < bestY) bestY = sy;
        }
        continue;
      }
      // Crest seam: walking off the top edge of a slope_up (left) or slope_down (right) onto a solid tile
      if (tm.solid[r * tm.cols + col] === 1) {
        const topY = r * tileSize;
        const nearTop = curFeetY >= topY - 1 && curFeetY <= topY + tileSize * 0.75 && prevFeetY <= (r + 1) * tileSize + 2;
        if (nearTop) {
          const leftIsSlopeUp = col > 0 && tm.solid[r * tm.cols + (col - 1)] === 5;
          const rightIsSlopeDown = col + 1 < tm.cols && tm.solid[r * tm.cols + (col + 1)] === 6;
          if (
            (leftIsSlopeUp && cx - col * tileSize <= halfW + 1) ||
            (rightIsSlopeDown && (col + 1) * tileSize - cx <= halfW + 1)
          ) {
            if (bestY === null || topY < bestY) bestY = topY;
          }
        }
      }
    }
    return bestY;
  };

  const findSolidRect = (cx: number, cy: number) => {
    const aLeft = cx - halfW + 0.5;
    const aRight = cx + halfW - 0.5;
    const aTop = cy - halfH + 0.5;
    const aBottom = cy + halfH - 0.5;
    const minCol = Math.max(0, Math.floor(aLeft / tileSize));
    const maxCol = Math.min(tm.cols - 1, Math.floor(aRight / tileSize));
    const minRow = Math.max(0, Math.floor(aTop / tileSize));
    const maxRow = Math.min(tm.rows - 1, Math.floor(aBottom / tileSize));
    let hit = false;
    let minBoxLeft = Infinity;
    let maxBoxRight = -Infinity;
    let minBoxTop = Infinity;
    let maxBoxBottom = -Infinity;
    for (let r = minRow; r <= maxRow; r += 1) {
      for (let c = minCol; c <= maxCol; c += 1) {
        if (tm.solid[r * tm.cols + c] === 1) {
          const box = getTileWorldBox(tm, c, r, tileSize);
          if (aRight > box.left && aLeft < box.right && aBottom > box.top && aTop < box.bottom) {
            hit = true;
            if (box.left < minBoxLeft) minBoxLeft = box.left;
            if (box.right > maxBoxRight) maxBoxRight = box.right;
            if (box.top < minBoxTop) minBoxTop = box.top;
            if (box.bottom > maxBoxBottom) maxBoxBottom = box.bottom;
          }
        }
      }
    }
    return { hit, minBoxLeft, maxBoxRight, minBoxTop, maxBoxBottom };
  };

  const findPlatformLanding = (
    cx: number,
    prevBottom: number,
    nextBottom: number
  ): number | null => {
    const aLeft = cx - halfW + 0.5;
    const aRight = cx + halfW - 0.5;
    const minCol = Math.max(0, Math.floor(aLeft / tileSize));
    const maxCol = Math.min(tm.cols - 1, Math.floor(aRight / tileSize));
    const minRow = Math.max(0, Math.floor(prevBottom / tileSize));
    const maxRow = Math.min(tm.rows - 1, Math.floor(nextBottom / tileSize));
    let bestTop: number | null = null;
    for (let r = minRow; r <= maxRow; r += 1) {
      for (let c = minCol; c <= maxCol; c += 1) {
        if (tm.solid[r * tm.cols + c] === 4) {
          const box = getTileWorldBox(tm, c, r, tileSize);
          if (aRight > box.left && aLeft < box.right) {
            if (prevBottom <= box.top + 3 && nextBottom >= box.top) {
              if (bestTop === null || box.top < bestTop) bestTop = box.top;
            }
          }
        }
      }
    }
    return bestTop;
  };

  // 0. Pre-resolve 45° slope lift so climbing smoothly over a crest never snags a flat top wall
  let slopeGrounded = false;
  if (a.vy >= 0 && motionDy >= -1) {
    const snapY = findSlopeSnapY(a.x + ox, prevY + halfH, a.y + oy + halfH);
    if (snapY !== null) {
      const liftedCenterY = snapY - halfH;
      if (liftedCenterY < prevY) {
        prevY = liftedCenterY;
      }
      a.y = liftedCenterY - oy;
      a.grounded = true;
      a.vy = 0;
      slopeGrounded = true;
      collided = true;
    }
  }

  // 1. Resolve horizontal axis at true previous Y (or lifted slope Y) so floor seams don't snag
  const motionDx = a.prevX !== undefined ? a.x - a.prevX : a.vx;
  const hitX = findSolidRect(a.x + ox, prevY);
  if (hitX.hit && (a.vx !== 0 || motionDx !== 0)) {
    const dirX = a.vx !== 0 ? a.vx : motionDx;
    if (dirX > 0) {
      a.x = hitX.minBoxLeft - halfW - ox;
    } else {
      a.x = hitX.maxBoxRight + halfW - ox;
    }
    a.vx = bounce > 0 && a.vx !== 0 ? -a.vx * bounce : 0;
    collided = true;
  }

  // 2. Resolve vertical axis using actual motion displacement (floor vs ceiling)
  const hitY = findSolidRect(a.x + ox, a.y + oy);
  if (hitY.hit) {
    const overlapFloor = a.y + oy + halfH - hitY.minBoxTop;
    const overlapCeil = hitY.maxBoxBottom - (a.y + oy - halfH);
    const resolveAsFloor =
      motionDy > 0 || (motionDy === 0 && (a.vy >= 0 || overlapFloor <= overlapCeil));

    if (resolveAsFloor) {
      a.y = hitY.minBoxTop - halfH - oy;
      a.grounded = true;
      // Preserve negative vy if a jump impulse was applied earlier in this tick
      if (a.vy >= 0) {
        a.vy = bounce > 0 && Math.abs(a.vy) > 0.6 ? -a.vy * bounce : 0;
      }
    } else {
      a.y = hitY.maxBoxBottom + halfH - oy;
      if (a.vy < 0) {
        a.vy = bounce > 0 ? -a.vy * bounce : 0;
      }
    }
    collided = true;
  } else if (!slopeGrounded) {
    if (motionDy >= 0 && a.vy >= 0) {
      const platY = findPlatformLanding(a.x + ox, prevY + halfH, a.y + oy + halfH);
      if (platY !== null) {
        a.y = platY - halfH - oy;
        a.grounded = true;
        a.vy = bounce > 0 && Math.abs(a.vy) > 0.6 ? -a.vy * bounce : 0;
        collided = true;
      }
    }
    if (!collided && hasActorGroundUnderFeet(a, tm, tileSize)) {
      a.grounded = true;
      const feetY = a.y + oy + halfH;
      const floorRow = Math.floor((feetY + 1) / tileSize);
      if (motionDy >= 0 && floorRow >= 0 && floorRow < tm.rows) {
        const minCol = Math.max(0, Math.floor((a.x + ox - halfW + 1) / tileSize));
        const maxCol = Math.min(tm.cols - 1, Math.floor((a.x + ox + halfW - 1) / tileSize));
        for (let c = minCol; c <= maxCol; c += 1) {
          if (tm.solid[floorRow * tm.cols + c] === 1) {
            const box = getTileWorldBox(tm, c, floorRow, tileSize);
            if (a.x + ox + halfW - 0.5 > box.left && a.x + ox - halfW + 0.5 < box.right) {
              if (feetY > box.top && feetY - box.top <= 2) {
                a.y = box.top - halfH - oy;
                if (a.vy > 0) a.vy = 0;
                break;
              }
            }
          }
        }
      }
    }
  }

  a.prevX = a.x;
  a.prevY = a.y;
  return collided;
}

/**
 * Step all patrolling actors along their (x1, y1) <-> (x2, y2) segments and carry any
 * non-platform riders resting on top of a patrolling platform.
 */
export function stepPatrolActorsAndCarry(actors: Iterable<StageActor>): void {
  const list = Array.from(actors);
  for (const p of list) {
    if (!p.patrol) continue;
    const pat = p.patrol;
    const dist = Math.hypot(pat.x2 - pat.x1, pat.y2 - pat.y1);
    const oldX = p.x;
    const oldY = p.y;
    p.prevX = oldX;
    p.prevY = oldY;
    if (dist < 0.001 || pat.speed <= 0) {
      p.vx = 0;
      p.vy = 0;
      continue;
    }
    const stepT = pat.speed / dist;
    let nextT = pat.t + pat.dir * stepT;
    if (nextT >= 1) {
      nextT = 1;
      pat.dir = -1;
    } else if (nextT <= 0) {
      nextT = 0;
      pat.dir = 1;
    }
    pat.t = nextT;
    const newX = pat.x1 + (pat.x2 - pat.x1) * pat.t;
    const newY = pat.y1 + (pat.y2 - pat.y1) * pat.t;
    const dx = newX - oldX;
    const dy = newY - oldY;
    p.x = newX;
    p.y = newY;
    p.vx = dx;
    p.vy = dy;

    if (!p.isPlatform || !p.visible || (dx === 0 && dy === 0)) continue;
    const pExt = getActorHalfExtents(p);
    const pCenterOld = getActorHitboxCenter({ ...p, x: oldX, y: oldY });
    const pTopOld = pCenterOld.cy - pExt.halfH;

    for (const r of list) {
      if (r === p || r.isPlatform || r.parentActor || !r.visible || r.vy < -0.1) continue;
      const rExt = getActorHalfExtents(r);
      const rCenter = getActorHitboxCenter(r);
      const overlapX = Math.abs(rCenter.cx - pCenterOld.cx) < rExt.halfW + pExt.halfW - 1;
      const rBottom = rCenter.cy + rExt.halfH;
      if (overlapX && Math.abs(rBottom - pTopOld) <= 3.5) {
        r.x += dx;
        r.y += dy;
        r.prevX = (r.prevX ?? r.x - dx) + dx;
        r.prevY = (r.prevY ?? r.y - dy) + dy;
        r.grounded = true;
      }
    }
  }
}

/**
 * Resolve collision between an actor and all visible moving-platform actors (oneway or solid).
 */
export function resolveActorPlatformCollisions(
  a: StageActor,
  actors: Iterable<StageActor>,
  prevYOverride?: number
): boolean {
  if (a.isPlatform || !a.visible) return false;
  const extA = getActorHalfExtents(a);
  const cA = getActorHitboxCenter(a);
  const ox = cA.cx - a.x;
  const oy = cA.cy - a.y;
  const prevYVal = prevYOverride ?? (a.prevY !== undefined ? a.prevY : a.y - a.vy);
  const prevBottom = prevYVal + oy + extA.halfH;
  const motionDy =
    prevYOverride !== undefined
      ? a.y - prevYOverride
      : a.prevY !== undefined
        ? a.y - a.prevY
        : a.vy;
  let collided = false;
  const bounce = a.restitution ?? 0;

  for (const p of actors) {
    if (p === a || !p.isPlatform || !p.visible) continue;
    const extP = getActorHalfExtents(p);
    const cP = getActorHitboxCenter(p);
    const dx = cA.cx - cP.cx;
    const dy = cA.cy - cP.cy;
    const sumW = extA.halfW + extP.halfW;
    const sumH = extA.halfH + extP.halfH;
    const overlapX = sumW - Math.abs(dx);
    if (overlapX <= 0) continue;

    const pTop = cP.cy - extP.halfH;
    const pBottom = cP.cy + extP.halfH;
    const curBottom = a.y + oy + extA.halfH;
    const mode = p.platformMode === 'solid' ? 'solid' : 'oneway';

    if (mode === 'oneway') {
      if (motionDy >= 0 && a.vy >= 0 && prevBottom <= pTop + 4 && curBottom >= pTop) {
        a.y = pTop - extA.halfH - oy;
        a.grounded = true;
        a.vy = bounce > 0 && Math.abs(a.vy) > 0.6 ? -a.vy * bounce : 0;
        collided = true;
      }
      continue;
    }

    const overlapY = sumH - Math.abs(dy);
    if (overlapY <= 0) continue;

    // Solid moving platform: push along minimum penetration axis
    if (overlapY <= overlapX) {
      if (dy <= 0) {
        a.y = pTop - extA.halfH - oy;
        a.grounded = true;
        if (a.vy >= 0) a.vy = bounce > 0 && Math.abs(a.vy) > 0.6 ? -a.vy * bounce : 0;
      } else {
        a.y = pBottom + extA.halfH - oy;
        if (a.vy < 0) a.vy = bounce > 0 ? -a.vy * bounce : 0;
      }
    } else {
      if (dx < 0) a.x = cP.cx - sumW - ox;
      else a.x = cP.cx + sumW - ox;
      a.vx = bounce > 0 ? -a.vx * bounce : 0;
    }
    collided = true;
  }

  return collided;
}

export function isActorStandingOnPlatform(
  a: StageActor,
  actors: Iterable<StageActor>
): boolean {
  if (a.isPlatform || !a.visible) return false;
  const extA = getActorHalfExtents(a);
  const cA = getActorHitboxCenter(a);
  const feetY = cA.cy + extA.halfH;
  for (const p of actors) {
    if (p === a || !p.isPlatform || !p.visible) continue;
    const extP = getActorHalfExtents(p);
    const cP = getActorHitboxCenter(p);
    const pTop = cP.cy - extP.halfH;
    const overlapX = Math.abs(cA.cx - cP.cx) < extA.halfW + extP.halfW - 1;
    if (overlapX && Math.abs(feetY - pTop) <= 2.5) return true;
  }
  return false;
}

/**
 * Check whether any solid wall tile lies directly above the actor's hitbox
 * within `clearancePx` pixels (useful for safe crouch/morph-ball uncrouching).
 */
export function hasActorCeilingAbove(
  a: StageActor,
  clearancePx: number,
  tileSize: number,
  isSolidCell: (col: number, row: number) => boolean
): boolean {
  const clearance = Math.max(1, Number.isFinite(clearancePx) ? clearancePx : 12);
  const { cx, cy } = getActorHitboxCenter(a);
  const { halfW, halfH } = getActorHalfExtents(a);
  const left = cx - Math.max(1, halfW - 2);
  const right = cx + Math.max(1, halfW - 2);
  const top = cy - halfH;
  const checkTop = top - clearance;
  const c0 = Math.floor(left / tileSize);
  const c1 = Math.floor(right / tileSize);
  const r0 = Math.floor(checkTop / tileSize);
  const r1 = Math.floor((top - 0.5) / tileSize);
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) {
      if (isSolidCell(c, r)) return true;
    }
  }
  return false;
}
