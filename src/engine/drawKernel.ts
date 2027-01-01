// Single-source-of-truth Canvas2D Drawing & Pseudo-3D Kernel for PULSAR.
// Used directly by CraftStageApp (TypeScript) AND serialized verbatim into standalone
// HTML5/PWA exports via buildSharedDrawKernelJs() — zero duplication, zero drift.
//
// IMPORTANT: Every exported render* function MUST remain 100% self-contained
// (no references to module-scoped constants or imports) so `.toString()` stays
// safe under Vite/esbuild production minification.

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

export interface RaycastTilemapInput {
  cols: number;
  rows: number;
  solid: Uint8Array | number[];
  tileSize: number;
}

// Compact 3x5 bitmap glyphs for zero-allocation 3D dot-sphere equator text.
export const MINI_FONT_3X5: Record<string, number> = {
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

// Built-in 10x10 fallback dungeon room so the Mini-Raycaster renders instant 3D corridors
// even before a custom tilemap has been painted on the scene.
export const FALLBACK_RAY_COLS = 10;
export const FALLBACK_RAY_ROWS = 10;
export const FALLBACK_RAY_SOLID = new Uint8Array([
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
 * Zero-allocation Canvas2D 3D dot-sphere renderer.
 * Self-contained for safe `.toString()` serialization into standalone HTML/PWA exports.
 */
export function renderDotSphereKernel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  colorHex: string,
  accentHex: string,
  label: string,
  timeSec: number,
  speed: number,
  fontTable: Record<string, number>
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

  // 1. Latitude/longitude sphere shell (~280 dots total)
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
      const rx = lx * cosY - lz * sinY;
      const rz0 = lx * sinY + lz * cosY;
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

  // 2. Optional equator dot-matrix text
  const cleanLabel = String(label || '').toUpperCase().slice(0, 12);
  if (cleanLabel.length > 0 && fontTable) {
    ctx.fillStyle = accentHex;
    const cols = cleanLabel.length * 4;
    const arcSpan = Math.min(Math.PI * 1.45, Math.max(0.9, cleanLabel.length * 0.24));
    const startAngle = -yaw * 1.15;
    const dotSize = Math.max(2, Math.round(r / 30));
    const rowStep = 0.105;
    for (let ci = 0; ci < cleanLabel.length; ci++) {
      const glyph = fontTable[cleanLabel[ci]] || 0;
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
  for (let b = 0; b < 4; b++) {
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
 * Self-contained for safe `.toString()` serialization into standalone HTML/PWA exports.
 */
export function renderPseudo3dRoadKernel(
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
    const p = (sy + bandH * 0.5) / roadH;
    const z = 1 / (p + 0.08);
    const stripe = Math.floor(z * 1.15 + safeScroll * 0.08) & 1;

    ctx.globalAlpha = 1;
    ctx.fillStyle = grassHex;
    ctx.fillRect(0, y, stageW, bandH);
    if (stripe === 1) {
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, y, stageW, bandH);
      ctx.globalAlpha = 1;
    }

    const persp = 1 - p;
    const curveShift = safeCurve * persp * persp * stageW * 0.28;
    const playerShift = -safeOffset * p * stageW * 0.3;
    const cx = stageW * 0.5 + curveShift + playerShift;
    const halfW = (0.045 + p * 0.52) * stageW;
    const curbW = Math.max(2, halfW * 0.11);

    ctx.fillStyle = stripe === 0 ? curbHex : '#f4f8fc';
    ctx.fillRect(Math.round(cx - halfW - curbW), y, Math.round(halfW * 2 + curbW * 2), bandH);

    ctx.fillStyle = roadHex;
    ctx.fillRect(Math.round(cx - halfW), y, Math.round(halfW * 2), bandH);
    if (stripe === 1) {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#000000';
      ctx.fillRect(Math.round(cx - halfW), y, Math.round(halfW * 2), bandH);
      ctx.globalAlpha = 1;
    }

    if (stripe === 0) {
      const dashW = Math.max(1, Math.round(halfW * 0.045));
      ctx.fillStyle = '#f4f8fc';
      ctx.globalAlpha = 0.85;
      ctx.fillRect(Math.round(cx - dashW * 0.5), y, dashW, bandH);
    }
  }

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

/**
 * Lightweight DDA Grid Raycaster (Wolfenstein 3D style) using the scene's solid tilemap.
 * Self-contained for safe `.toString()` serialization into standalone HTML/PWA exports.
 */
export function renderMiniRaycastKernel(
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
  tilemap: RaycastTilemapInput | null,
  fallbackCols: number,
  fallbackRows: number,
  fallbackSolid: Uint8Array | number[]
): void {
  const hasMapWalls =
    tilemap !== null &&
    tilemap.cols >= 2 &&
    tilemap.rows >= 2 &&
    tilemap.solid.length >= tilemap.cols * tilemap.rows &&
    tilemap.solid.some((v) => v === 1);

  const cols = hasMapWalls ? tilemap!.cols : fallbackCols;
  const rows = hasMapWalls ? tilemap!.rows : fallbackRows;
  const solid = hasMapWalls ? tilemap!.solid : fallbackSolid;
  const tileSize = hasMapWalls ? Math.max(4, tilemap!.tileSize) : 32;

  let posX = (Number.isFinite(worldX) ? worldX : tileSize * 1.5) / tileSize;
  let posY = (Number.isFinite(worldY) ? worldY : tileSize * 1.5) / tileSize;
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
  ctx.fillStyle = ceilHex;
  ctx.fillRect(0, 0, stageW, Math.ceil(halfH));
  ctx.fillStyle = floorHex;
  ctx.fillRect(0, Math.floor(halfH), stageW, Math.ceil(halfH));
  ctx.fillStyle = '#000000';
  ctx.globalAlpha = 0.42;
  ctx.fillRect(0, Math.round(halfH - stageH * 0.14), stageW, Math.round(stageH * 0.28));
  ctx.globalAlpha = 1;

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
    const perpDist = Math.max(0.08, rawDist * Math.cos(rayAng - baseAngle));
    if (perpDist > maxDist) continue;

    const lineH = Math.min(stageH * 2, Math.round(stageH / perpDist));
    const drawY = Math.round(halfH - lineH * 0.5);
    const sx = i * colW;

    const wallX = side === 0 ? posY + rawDist * dirY : posX + rawDist * dirX;
    const frac = wallX - Math.floor(wallX);
    const isEdge = frac < 0.06 || frac > 0.94;

    ctx.globalAlpha = 1;
    ctx.fillStyle = wallHex;
    ctx.fillRect(sx, drawY, colW, lineH);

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

export interface DrawCmdKernelDeps {
  fontTable: Record<string, number>;
  fallbackCols: number;
  fallbackRows: number;
  fallbackSolid: Uint8Array | number[];
  dotSphere: typeof renderDotSphereKernel;
  road: typeof renderPseudo3dRoadKernel;
  raycast: typeof renderMiniRaycastKernel;
  renderText?: (
    ctx: CanvasRenderingContext2D,
    cmd: Extract<DrawCmd, { kind: 'text' }>,
    colorHex: string
  ) => boolean;
}

/**
 * Shared command-list dispatcher for BOTH CraftStageApp and standalone HTML/PWA exports.
 * Self-contained for safe `.toString()` serialization (all helpers passed via `deps`).
 */
export function renderDrawCmdListKernel(
  ctx: CanvasRenderingContext2D,
  cmds: DrawCmd[],
  hudOnly: boolean,
  getColorHex: (colorIdx: number) => string,
  stageW: number,
  stageH: number,
  timeSec: number,
  tilemap: RaycastTilemapInput | null,
  deps: DrawCmdKernelDeps
): void {
  let lastColorIdx = -1;
  let lastCol = '';
  for (let i = 0; i < cmds.length; i++) {
    const cmd = cmds[i];
    if (Boolean(cmd.hud) !== hudOnly) continue;
    if (cmd.colorIdx !== lastColorIdx) {
      lastColorIdx = cmd.colorIdx;
      lastCol = getColorHex(cmd.colorIdx);
      ctx.fillStyle = lastCol;
      ctx.strokeStyle = lastCol;
    }
    if (cmd.kind === 'pixel') {
      const s = cmd.size ?? 1;
      ctx.fillRect(Math.round(cmd.x), Math.round(cmd.y), s, s);
    } else if (cmd.kind === 'rect') {
      ctx.fillRect(Math.round(cmd.x), Math.round(cmd.y), Math.round(cmd.w), Math.round(cmd.h));
    } else if (cmd.kind === 'rect-outline') {
      ctx.lineWidth = 2;
      ctx.strokeRect(
        Math.round(cmd.x) + 1,
        Math.round(cmd.y) + 1,
        Math.max(0, Math.round(cmd.w) - 2),
        Math.max(0, Math.round(cmd.h) - 2)
      );
    } else if (cmd.kind === 'circle') {
      ctx.beginPath();
      ctx.arc(cmd.x, cmd.y, cmd.r, 0, Math.PI * 2);
      ctx.fill();
    } else if (cmd.kind === 'circle-outline') {
      ctx.lineWidth = cmd.width || 1;
      ctx.beginPath();
      ctx.arc(cmd.x, cmd.y, cmd.r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (cmd.kind === 'line') {
      ctx.lineWidth = cmd.width;
      ctx.beginPath();
      ctx.moveTo(cmd.x1, cmd.y1);
      ctx.lineTo(cmd.x2, cmd.y2);
      ctx.stroke();
    } else if (cmd.kind === 'dot-sphere') {
      deps.dotSphere(
        ctx,
        cmd.x,
        cmd.y,
        cmd.r,
        lastCol,
        getColorHex(cmd.accentColorIdx),
        cmd.label,
        timeSec,
        cmd.speed,
        deps.fontTable
      );
      lastColorIdx = -1;
    } else if (cmd.kind === 'pseudo3d-road') {
      deps.road(
        ctx,
        stageW,
        stageH,
        cmd.horizonY,
        cmd.scroll,
        cmd.curve,
        cmd.offset,
        lastCol,
        getColorHex(cmd.grassColorIdx),
        getColorHex(cmd.curbColorIdx)
      );
      lastColorIdx = -1;
    } else if (cmd.kind === 'mini-raycast') {
      deps.raycast(
        ctx,
        stageW,
        stageH,
        cmd.x,
        cmd.y,
        cmd.angleDeg,
        cmd.fovDeg,
        lastCol,
        getColorHex(cmd.floorColorIdx),
        getColorHex(cmd.ceilColorIdx),
        tilemap,
        deps.fallbackCols,
        deps.fallbackRows,
        deps.fallbackSolid
      );
      lastColorIdx = -1;
    } else if (cmd.kind === 'bar') {
      const ratio = Math.max(0, Math.min(1, cmd.max > 0 ? cmd.value / cmd.max : 0));
      const rx = Math.round(cmd.x);
      const ry = Math.round(cmd.y);
      const rw = Math.max(4, Math.round(cmd.w));
      const rh = Math.max(4, Math.round(cmd.h));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.fillStyle = lastCol;
      ctx.fillRect(rx + 1, ry + 1, Math.round((rw - 2) * ratio), rh - 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
      lastColorIdx = -1;
    } else if (cmd.kind === 'text') {
      if (!deps.renderText || !deps.renderText(ctx, cmd, lastCol)) {
        ctx.font = 'bold ' + cmd.fontSize + 'px monospace';
        ctx.fillText(cmd.text, Math.round(cmd.x), Math.round(cmd.y));
      }
    }
  }
}

const DEFAULT_DRAW_DEPS: DrawCmdKernelDeps = {
  fontTable: MINI_FONT_3X5,
  fallbackCols: FALLBACK_RAY_COLS,
  fallbackRows: FALLBACK_RAY_ROWS,
  fallbackSolid: FALLBACK_RAY_SOLID,
  dotSphere: renderDotSphereKernel,
  road: renderPseudo3dRoadKernel,
  raycast: renderMiniRaycastKernel,
};

/** Convenience wrapper used by CraftStageApp so callers pass only live runtime args. */
export function renderDrawCmdList(
  ctx: CanvasRenderingContext2D,
  cmds: DrawCmd[],
  hudOnly: boolean,
  getColorHex: (colorIdx: number) => string,
  stageW: number,
  stageH: number,
  timeSec: number,
  tilemap: RaycastTilemapInput | null,
  renderText?: DrawCmdKernelDeps['renderText']
): void {
  renderDrawCmdListKernel(
    ctx,
    cmds,
    hudOnly,
    getColorHex,
    stageW,
    stageH,
    timeSec,
    tilemap,
    renderText ? { ...DEFAULT_DRAW_DEPS, renderText } : DEFAULT_DRAW_DEPS
  );
}

/** Backwards-compatible wrapper used by Stage/stageRuntimeUtils. */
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
  renderDotSphereKernel(
    ctx,
    cx,
    cy,
    radius,
    colorHex,
    accentHex,
    label,
    timeSec,
    speed,
    MINI_FONT_3X5
  );
}

/** Backwards-compatible wrapper used by Stage/stageRuntimeUtils. */
export const renderPseudo3dRoad = renderPseudo3dRoadKernel;

/** Backwards-compatible wrapper used by Stage/stageRuntimeUtils. */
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
  tilemap: RaycastTilemapInput | null
): void {
  renderMiniRaycastKernel(
    ctx,
    stageW,
    stageH,
    worldX,
    worldY,
    angleDeg,
    fovDeg,
    wallHex,
    floorHex,
    ceilHex,
    tilemap,
    FALLBACK_RAY_COLS,
    FALLBACK_RAY_ROWS,
    FALLBACK_RAY_SOLID
  );
}

/**
 * Emits the exact shared drawing & pseudo-3D engine as standalone pure JS for
 * HTML5/PWA exports. Guarantees zero drift between CraftStageApp and exported games.
 */
export function buildSharedDrawKernelJs(): string {
  return [
    `const __DRAW_KERNEL_FONT = ${JSON.stringify(MINI_FONT_3X5)};`,
    `const __DRAW_KERNEL_FALLBACK_COLS = ${FALLBACK_RAY_COLS};`,
    `const __DRAW_KERNEL_FALLBACK_ROWS = ${FALLBACK_RAY_ROWS};`,
    `const __DRAW_KERNEL_FALLBACK_SOLID = new Uint8Array(${JSON.stringify(Array.from(FALLBACK_RAY_SOLID))});`,
    `const __renderDotSphereKernel = ${renderDotSphereKernel.toString()};`,
    `const __renderPseudo3dRoadKernel = ${renderPseudo3dRoadKernel.toString()};`,
    `const __renderMiniRaycastKernel = ${renderMiniRaycastKernel.toString()};`,
    `const __renderDrawCmdListKernel = ${renderDrawCmdListKernel.toString()};`,
    `const __DRAW_KERNEL_DEPS = { fontTable: __DRAW_KERNEL_FONT, fallbackCols: __DRAW_KERNEL_FALLBACK_COLS, fallbackRows: __DRAW_KERNEL_FALLBACK_ROWS, fallbackSolid: __DRAW_KERNEL_FALLBACK_SOLID, dotSphere: __renderDotSphereKernel, road: __renderPseudo3dRoadKernel, raycast: __renderMiniRaycastKernel };`,
  ].join('\n');
}
