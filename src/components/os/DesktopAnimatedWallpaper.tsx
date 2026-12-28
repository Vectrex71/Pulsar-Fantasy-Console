import { useEffect, useRef } from 'react';
import type { CraftTheme, ParallaxStarDirection, WallpaperId } from '../../types/craft';
import type { RadioAudioTelemetry } from '../../os/hooks/useRadioPlayer';

interface DesktopAnimatedWallpaperProps {
  wallpaper: WallpaperId;
  theme: CraftTheme;
  starsEnabled: boolean;
  parallaxDirection: ParallaxStarDirection;
  audioReactive: boolean;
  getAudioTelemetry?: () => RadioAudioTelemetry;
}

interface PixelStar {
  x: number;
  y: number;
  wx: number;
  wy: number;
  z: number;
  pz: number;
  layer: 0 | 1 | 2 | 3;
  twinkle: number;
  colorIdx: number;
}

interface PixelPoly {
  cx: number;
  cy: number;
  size: number;
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
  dx: number;
  dy: number;
  kind: 'cube' | 'octa';
  colorIdx: number;
}

interface ShockRing {
  cx: number;
  cy: number;
  r: number;
  maxR: number;
  alpha: number;
  color: string;
}

const VIRTUAL_W = 360;
const TARGET_STEP_MS = 1000 / 30;
const STAR_COUNT = 112;
const POLY_COUNT = 4;
const BAND_COUNT = 16;

interface ThemePixelPalette {
  bg: string;
  bgAlt: string;
  ditherA: string;
  ditherB: string;
  grid: string;
  gridCross: string;
  accent: string;
  accent2: string;
  highlight: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  floorBg: string;
  copper: string[];
  stars: string[];
}

const THEME_PALETTES: Record<CraftTheme, ThemePixelPalette> = {
  'retro-beige': {
    bg: '#8a806b',
    bgAlt: '#7c725e',
    ditherA: '#948a74',
    ditherB: '#7a705d',
    grid: '#6e6452',
    gridCross: '#ebe3cf',
    accent: '#2052a8',
    accent2: '#d95d11',
    highlight: '#f7f2e4',
    skyTop: '#161b2e',
    skyMid: '#292440',
    skyHorizon: '#b84226',
    floorBg: '#121521',
    copper: ['#162e5c', '#2052a8', '#3c7dd9', '#d95d11', '#f59e0b', '#f7f2e4'],
    stars: ['#f7f2e4', '#fbbf24', '#93c5fd', '#fdba74'],
  },
  'light-neumorph': {
    bg: '#556c8a',
    bgAlt: '#4a607d',
    ditherA: '#5f7796',
    ditherB: '#495f7b',
    grid: '#3d516b',
    gridCross: '#dbeafe',
    accent: '#0b60a4',
    accent2: '#38bdf8',
    highlight: '#f1f5f9',
    skyTop: '#0f1c33',
    skyMid: '#1a3154',
    skyHorizon: '#d95d11',
    floorBg: '#0d1524',
    copper: ['#0f294a', '#1d4ed8', '#38bdf8', '#d97706', '#f59e0b', '#e0f2fe'],
    stars: ['#ffffff', '#bae6fd', '#fde68a', '#93c5fd'],
  },
  'dark-neumorph': {
    bg: '#0c111b',
    bgAlt: '#111827',
    ditherA: '#131c2e',
    ditherB: '#080c15',
    grid: '#1e2c42',
    gridCross: '#38bdf8',
    accent: '#1c6ec7',
    accent2: '#53b0ff',
    highlight: '#e2e8f0',
    skyTop: '#060913',
    skyMid: '#141a38',
    skyHorizon: '#db2777',
    floorBg: '#070a14',
    copper: ['#0f172a', '#1e40af', '#0284c7', '#38bdf8', '#7c3aed', '#f472b6'],
    stars: ['#e2e8f0', '#38bdf8', '#a5b4fc', '#fde047'],
  },
  'hybrid-dark': {
    bg: '#161614',
    bgAlt: '#1c1b18',
    ditherA: '#23211c',
    ditherB: '#121210',
    grid: '#2e2b24',
    gridCross: '#f5d76e',
    accent: '#f5d76e',
    accent2: '#f28b82',
    highlight: '#f2efe9',
    skyTop: '#12110f',
    skyMid: '#24211b',
    skyHorizon: '#8a5640',
    floorBg: '#12110f',
    copper: ['#26231e', '#5c4b37', '#8f724d', '#f5d76e', '#f28b82', '#f2efe9'],
    stars: ['#f2efe9', '#f5d76e', '#f28b82', '#7ce0b8'],
  },
  'hybrid-cream': {
    bg: '#efe5ca',
    bgAlt: '#e4dec9',
    ditherA: '#f5edd8',
    ditherB: '#d8eaf2',
    grid: '#cfc4a8',
    gridCross: '#1a1a1a',
    accent: '#d97706',
    accent2: '#7ce0b8',
    highlight: '#faf6ec',
    skyTop: '#efe5ca',
    skyMid: '#e1e8d6',
    skyHorizon: '#f48b80',
    floorBg: '#d8eaf2',
    copper: ['#efe5ca', '#f7d969', '#f48b80', '#7ce0b8', '#82b1ff', '#faf6ec'],
    stars: ['#1a1a1a', '#d97706', '#2563eb', '#059669'],
  },
  'hybrid-sage': {
    bg: '#cad6c4',
    bgAlt: '#bfceb9',
    ditherA: '#d4dfd0',
    ditherB: '#bdd0c4',
    grid: '#9db197',
    gridCross: '#1c241d',
    accent: '#2f6b4f',
    accent2: '#76c78f',
    highlight: '#f1f5ec',
    skyTop: '#c4d5c6',
    skyMid: '#dce5d4',
    skyHorizon: '#f2ca85',
    floorBg: '#b8cbbd',
    copper: ['#2f6b4f', '#52a37a', '#8ad8ce', '#b7e4a8', '#f2ca85', '#f1f5ec'],
    stars: ['#1c241d', '#2f6b4f', '#a86412', '#f1f5ec'],
  },
  'graphite-dark': {
    bg: '#181f29',
    bgAlt: '#202836',
    ditherA: '#263040',
    ditherB: '#141a23',
    grid: '#313d4f',
    gridCross: '#38bdf8',
    accent: '#0284c7',
    accent2: '#38bdf8',
    highlight: '#f1f5f9',
    skyTop: '#121822',
    skyMid: '#243044',
    skyHorizon: '#0284c7',
    floorBg: '#151b24',
    copper: ['#1e293b', '#334155', '#0369a1', '#0ea5e9', '#38bdf8', '#e0f2fe'],
    stars: ['#f1f5f9', '#7dd3fc', '#bae6fd', '#fde68a'],
  },
  'windows-bright': {
    bg: '#dbeafe',
    bgAlt: '#e8edf3',
    ditherA: '#eef4ff',
    ditherB: '#cbdcf7',
    grid: '#bfd1ea',
    gridCross: '#0067c0',
    accent: '#0067c0',
    accent2: '#2b88d8',
    highlight: '#ffffff',
    skyTop: '#3b82f6',
    skyMid: '#93c5fd',
    skyHorizon: '#e0f2fe',
    floorBg: '#dce6f2',
    copper: ['#1e3a8a', '#0067c0', '#2b88d8', '#38bdf8', '#93c5fd', '#ffffff'],
    stars: ['#0067c0', '#1e40af', '#ffffff', '#0284c7'],
  },
  'nord-frost': {
    bg: '#242933',
    bgAlt: '#2e3440',
    ditherA: '#3b4252',
    ditherB: '#232833',
    grid: '#434c5e',
    gridCross: '#88c0d0',
    accent: '#5e81ac',
    accent2: '#88c0d0',
    highlight: '#eceff4',
    skyTop: '#1d222b',
    skyMid: '#2e3440',
    skyHorizon: '#5e81ac',
    floorBg: '#232832',
    copper: ['#2e3440', '#4c566a', '#5e81ac', '#81a1c1', '#88c0d0', '#eceff4'],
    stars: ['#eceff4', '#88c0d0', '#8fbcbb', '#ebcb8b'],
  },
};

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  maxW = 400,
  maxH = 400
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;

  for (let steps = 0; steps < 640; steps++) {
    if (ix0 >= 0 && ix0 < maxW && iy0 >= 0 && iy0 < maxH) {
      ctx.fillRect(ix0, iy0, 1, 1);
    }
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

function drawBayerBand(
  ctx: CanvasRenderingContext2D,
  w: number,
  yStart: number,
  height: number,
  colorA: string,
  colorB: string,
  step = 2
): void {
  if (height <= 0) return;
  ctx.fillStyle = colorA;
  ctx.fillRect(0, yStart, w, height);
  ctx.fillStyle = colorB;
  const yEnd = yStart + height;
  for (let y = yStart; y < yEnd; y += step) {
    const offset = ((y / step) | 0) % 2 === 0 ? 0 : step;
    for (let x = offset; x < w; x += step * 2) {
      ctx.fillRect(x, y, step, step);
    }
  }
}

function drawPixelCircleOutline(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
): void {
  const ir = Math.max(1, Math.round(r));
  let x = ir;
  let y = 0;
  let err = 1 - x;
  while (x >= y) {
    ctx.fillRect(cx + x, cy + y, 1, 1);
    ctx.fillRect(cx + y, cy + x, 1, 1);
    ctx.fillRect(cx - y, cy + x, 1, 1);
    ctx.fillRect(cx - x, cy + y, 1, 1);
    ctx.fillRect(cx - x, cy - y, 1, 1);
    ctx.fillRect(cx - y, cy - x, 1, 1);
    ctx.fillRect(cx + y, cy - x, 1, 1);
    ctx.fillRect(cx + x, cy - y, 1, 1);
    y++;
    if (err < 0) {
      err += 2 * y + 1;
    } else {
      x--;
      err += 2 * (y - x + 1);
    }
  }
}

function mixRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number
): string {
  const k = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const r = Math.round(a[0] + (b[0] - a[0]) * k);
  const g = Math.round(a[1] + (b[1] - a[1]) * k);
  const bl = Math.round(a[2] + (b[2] - a[2]) * k);
  return `rgb(${r},${g},${bl})`;
}

const PULSAR_ICE_DEEP: readonly [number, number, number] = [56, 189, 248];
const PULSAR_ICE_MID: readonly [number, number, number] = [125, 211, 252];
const PULSAR_ICE_SOFT: readonly [number, number, number] = [186, 230, 253];
const PULSAR_ICE_PALE: readonly [number, number, number] = [224, 242, 254];
const PULSAR_WHITE: readonly [number, number, number] = [255, 255, 255];
const PULSAR_STAR_PALETTE = ['#ffffff', '#e0f2fe', '#bae6fd', '#7dd3fc'];

const RETRO_COLUMN_COLORS = [
  '#2C2C2E', // Charcoal Dark
  '#B3B4B6', // Classic Silver
  '#2AA146', // Retro Green
  '#264BCC', // Retro Blue
  '#F8D034', // Retro Yellow
  '#E40027', // Retro Red
] as const;

const RETRO_TILE_FLASH_COLORS = [
  '#264BCC', // Retro Blue
  '#2AA146', // Retro Green
  '#F8D034', // Retro Yellow
  '#E40027', // Retro Red
  '#B3B4B6', // Classic Silver
] as const;

function drawAudioSpectrumStrip(
  ctx: CanvasRenderingContext2D,
  vw: number,
  vh: number,
  bands: number[],
  pal: ThemePixelPalette,
  maxH: number,
  bottomMargin = 14
): void {
  const gap = 2;
  const totalSlots = BAND_COUNT * 2;
  const barW = Math.max(4, Math.floor((vw - (totalSlots - 1) * gap) / totalSlots));
  const totalW = totalSlots * barW + (totalSlots - 1) * gap;
  const startX = Math.floor((vw - totalW) / 2);
  const baseY = vh - bottomMargin;

  for (let i = 0; i < totalSlots; i++) {
    const mirrorIdx = i < BAND_COUNT ? BAND_COUNT - 1 - i : i - BAND_COUNT;
    const amp = bands[mirrorIdx] ?? 0;
    const h = Math.max(1, Math.round(amp * maxH));
    if (h <= 1) continue;
    const x = startX + i * (barW + gap);
    ctx.globalAlpha = 0.24 + amp * 0.36;
    ctx.fillStyle = amp > 0.68 ? pal.accent2 : pal.accent;
    ctx.fillRect(x, baseY - h, barW, h);
    ctx.globalAlpha = 0.52 + amp * 0.42;
    ctx.fillStyle = pal.highlight;
    ctx.fillRect(x, baseY - h, barW, 1);
  }
  ctx.globalAlpha = 1;
}

const CUBE_VERTS: readonly [number, number, number][] = [
  [-1, -1, -1],
  [1, -1, -1],
  [1, 1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
  [1, -1, 1],
  [1, 1, 1],
  [-1, 1, 1],
];

const CUBE_EDGES: readonly [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

const OCTA_VERTS: readonly [number, number, number][] = [
  [0, -1.25, 0],
  [1, 0, 0],
  [0, 0, 1],
  [-1, 0, 0],
  [0, 0, -1],
  [0, 1.25, 0],
];

const OCTA_EDGES: readonly [number, number][] = [
  [0, 1], [0, 2], [0, 3], [0, 4],
  [5, 1], [5, 2], [5, 3], [5, 4],
  [1, 2], [2, 3], [3, 4], [4, 1],
];

function rotatePoint3D(
  p: readonly [number, number, number],
  rx: number,
  ry: number,
  rz: number
): [number, number, number] {
  const [x0, y0, z0] = p;
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const y1 = y0 * cx - z0 * sx;
  const z1 = y0 * sx + z0 * cx;

  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x2 = x0 * cy + z1 * sy;
  const z2 = -x0 * sy + z1 * cy;

  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  const x3 = x2 * cz - y1 * sz;
  const y3 = x2 * sz + y1 * cz;

  return [x3, y3, z2];
}

/**
 * Refined 16-Bit Low-Res Pixel Raster Wallpaper Engine.
 * Uses all 16 live FFT spectrum bands, kick/snare beat pulses, and layered pixel
 * craft (dithered skies, mountain silhouettes, warp trails, inner wireframe cores,
 * shock rings) scaled cleanly with `image-rendering: pixelated`.
 */
export function DesktopAnimatedWallpaper({
  wallpaper,
  theme,
  starsEnabled,
  parallaxDirection,
  audioReactive,
  getAudioTelemetry,
}: DesktopAnimatedWallpaperProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioReactiveRef = useRef(audioReactive);
  audioReactiveRef.current = audioReactive;
  const telemetryFnRef = useRef(getAudioTelemetry);
  telemetryFnRef.current = getAudioTelemetry;
  const parallaxDirRef = useRef<ParallaxStarDirection>(parallaxDirection);
  parallaxDirRef.current = parallaxDirection;

  useEffect(() => {
    const canvas = canvasRef.current;
    const desktop = canvas?.parentElement;
    if (!canvas || !desktop) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isSmoothNative = wallpaper === 'color-orbs';
    let vw = VIRTUAL_W;
    let vh = Math.max(
      180,
      Math.round((VIRTUAL_W * desktop.clientHeight) / Math.max(1, desktop.clientWidth))
    );

    const syncDims = () => {
      const cw = Math.max(320, desktop.clientWidth);
      const ch = Math.max(200, desktop.clientHeight);
      if (isSmoothNative) {
        vw = cw;
        vh = ch;
      } else {
        vw = VIRTUAL_W;
        vh = Math.max(180, Math.min(360, Math.round((VIRTUAL_W * ch) / cw)));
      }
      if (canvas.width !== vw || canvas.height !== vh) {
        canvas.width = vw;
        canvas.height = vh;
      }
      ctx.imageSmoothingEnabled = isSmoothNative;
    };
    syncDims();

    const showStars = starsEnabled || wallpaper === 'parallax-stars';
    const stars: PixelStar[] = Array.from({ length: STAR_COUNT }, () => {
      // Weighted depth layers: more distant faint stars, fewer bright close stars
      const r = Math.random();
      const layer = (r < 0.44 ? 0 : r < 0.74 ? 1 : r < 0.92 ? 2 : 3) as 0 | 1 | 2 | 3;
      const z = 32 + Math.random() * 230;
      return {
        x: Math.random() * vw,
        y: Math.random() * vh,
        wx: (Math.random() - 0.5) * vw * 1.4,
        wy: (Math.random() - 0.5) * vh * 1.4,
        z,
        pz: z,
        layer,
        twinkle: Math.random() * Math.PI * 2,
        colorIdx: Math.floor(Math.random() * 4),
      };
    });

    const polyYFracs = [0.36, 0.64, 0.34, 0.66];
    const polys: PixelPoly[] = Array.from({ length: POLY_COUNT }, (_, i) => ({
      cx: Math.round(vw * (0.18 + (i / Math.max(1, POLY_COUNT - 1)) * 0.66)),
      cy: Math.round(vh * polyYFracs[i % polyYFracs.length]),
      size: i % 2 === 0 ? 13 : 11,
      rx: i * 0.85,
      ry: i * 1.15,
      rz: i * 0.55,
      sx: (i % 2 === 0 ? 1 : -1) * (0.4 + (i % 3) * 0.12),
      sy: 0.45 + (i % 2) * 0.18,
      sz: (i % 2 === 0 ? -1 : 1) * 0.28,
      dx: (i % 2 === 0 ? 1 : -1) * 5,
      dy: (i % 2 === 0 ? -1 : 1) * 4,
      kind: i % 2 === 0 ? 'cube' : 'octa',
      colorIdx: i % 6,
    }));

    const mountainHeights = Array.from({ length: 64 }, (_, i) => {
      const ridge =
        Math.sin(i * 0.38) * 10 +
        Math.cos(i * 0.93) * 6 +
        Math.sin(i * 1.7 + 0.5) * 3;
      return Math.max(3, Math.round(12 + ridge));
    });

    const shockRings: ShockRing[] = [];

    // Interactive spring-physics dot matrix (used only when wallpaper === 'dots-soft')
    interface InteractiveDot {
      hx: number;
      hy: number;
      x: number;
      y: number;
      vx: number;
      vy: number;
    }
    let dotField: InteractiveDot[] = [];
    let dotFieldW = 0;
    let dotFieldH = 0;
    const ensureDotField = () => {
      if (dotFieldW === vw && dotFieldH === vh && dotField.length > 0) return;
      dotFieldW = vw;
      dotFieldH = vh;
      const next: InteractiveDot[] = [];
      for (let y = 8; y < vh; y += 12) {
        const rowShift = ((y / 12) | 0) % 2 === 0 ? 0 : 6;
        for (let x = 6 + rowShift; x < vw; x += 12) {
          next.push({ hx: x, hy: y, x, y, vx: 0, vy: 0 });
        }
      }
      dotField = next;
    };
    if (wallpaper === 'dots-soft') {
      ensureDotField();
    }

    interface GridTileFlash {
      col: number;
      row: number;
      life: number;
      maxLife: number;
      color: string;
    }
    const gridFlashes = new Map<number, GridTileFlash>();
    const prevBandLevels = new Array<number>(BAND_COUNT).fill(0);
    let gridBeatCooldown = 0;
    let gridSnareCooldown = 0;

    // Matrix / Bit Stream state
    interface MatrixCol {
      y: number;
      speed: number;
      length: number;
      seed: number;
    }
    const matrixCols: MatrixCol[] = Array.from({ length: 64 }, () => ({
      y: Math.random() * 180 - 90,
      speed: 24 + Math.random() * 44,
      length: 6 + Math.floor(Math.random() * 12),
      seed: Math.floor(Math.random() * 1000),
    }));

    // Dither Sky cloud puffs
    interface CloudPuff {
      x: number;
      y: number;
      rx: number;
      ry: number;
      speed: number;
      layer: 0 | 1;
    }
    const cloudPuffs: CloudPuff[] = [
      { x: 40, y: 42, rx: 46, ry: 12, speed: 3.6, layer: 0 },
      { x: 155, y: 54, rx: 62, ry: 14, speed: 2.8, layer: 0 },
      { x: 280, y: 38, rx: 50, ry: 11, speed: 3.2, layer: 0 },
      { x: 345, y: 66, rx: 44, ry: 10, speed: 2.4, layer: 0 },
      { x: 85, y: 78, rx: 54, ry: 13, speed: 6.2, layer: 1 },
      { x: 225, y: 68, rx: 66, ry: 15, speed: 5.4, layer: 1 },
      { x: 330, y: 92, rx: 48, ry: 12, speed: 6.8, layer: 1 },
    ];

    // Sonar Scope blips
    interface RadarBlip {
      angle: number;
      dist: number;
      life: number;
      maxLife: number;
    }
    const radarBlips: RadarBlip[] = [
      { angle: 0.7, dist: 0.34, life: 0.9, maxLife: 1.0 },
      { angle: 2.1, dist: 0.62, life: 0.45, maxLife: 1.0 },
      { angle: 3.9, dist: 0.48, life: 0.7, maxLife: 1.0 },
      { angle: 5.2, dist: 0.78, life: 0.25, maxLife: 1.0 },
    ];
    let radarAngle = 0;
    let radarBlipCooldown = 0;

    const pointer = {
      active: false,
      x: -999,
      y: -999,
      vx: 0,
      vy: 0,
      lastMoveAt: 0,
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = desktop.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * vw;
      const ny = ((e.clientY - rect.top) / rect.height) * vh;
      if (nx < -24 || nx > vw + 24 || ny < -24 || ny > vh + 24) {
        pointer.active = false;
        pointer.vx = 0;
        pointer.vy = 0;
        return;
      }
      const nowMs = performance.now();
      const dtMs = Math.max(8, nowMs - (pointer.lastMoveAt || nowMs - 16));
      if (pointer.active) {
        const rawVx = ((nx - pointer.x) / dtMs) * 1000;
        const rawVy = ((ny - pointer.y) / dtMs) * 1000;
        pointer.vx = Math.max(-220, Math.min(220, rawVx));
        pointer.vy = Math.max(-220, Math.min(220, rawVy));
      } else {
        pointer.vx = 0;
        pointer.vy = 0;
      }
      pointer.x = nx;
      pointer.y = ny;
      pointer.active = true;
      pointer.lastMoveAt = nowMs;
    };

    const handlePointerLeave = () => {
      pointer.active = false;
      pointer.vx = 0;
      pointer.vy = 0;
    };

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const attachPointer = wallpaper === 'dots-soft' && !prefersReduced;
    if (attachPointer) {
      window.addEventListener('pointermove', handlePointerMove, { passive: true });
      document.addEventListener('pointerleave', handlePointerLeave);
      window.addEventListener('blur', handlePointerLeave);
    }

    const ro = new ResizeObserver(syncDims);
    ro.observe(desktop);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    // Continuous C1-smooth cubic Catmull-Rom spline velocity drift for Parallax Grids
    const makeGridWaypoint = (angleHint?: number): { x: number; y: number } => {
      const a = angleHint ?? Math.random() * Math.PI * 2;
      const spd = 11 + Math.random() * 14; // virtual px/sec on closest layer (never stops)
      return { x: Math.cos(a) * spd, y: Math.sin(a) * spd };
    };
    let gridCamX = 0;
    let gridCamY = 0;
    let gridSplineT = 0;
    let gridLastAngle = Math.random() * Math.PI * 2;
    const gridPts: { x: number; y: number }[] = [];
    for (let i = 0; i < 4; i++) {
      gridLastAngle += (Math.random() > 0.5 ? 1 : -1) * (0.9 + Math.random() * 1.1);
      gridPts.push(makeGridWaypoint(gridLastAngle));
    }
    const catmullRom = (p0: number, p1: number, p2: number, p3: number, t: number): number => {
      const t2 = t * t;
      const t3 = t2 * t;
      return (
        0.5 *
        (2 * p1 +
          (-p0 + p2) * t +
          (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
          (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
      );
    };
    let smoothBass = 0;
    let smoothMid = 0;
    let smoothHigh = 0;
    let smoothLevel = 0;
    let beatPulse = 0;
    let snarePulse = 0;
    const smoothBands = new Array<number>(BAND_COUNT).fill(0);
    const wbColAvg = new Array<number>(32).fill(0);
    const wbColEnv = new Array<number>(32).fill(0);
    let checkerCache: { a: string; b: string; pattern: CanvasPattern | null } | null = null;

    const smoothFollow = (cur: number, target: number, dt: number, attack: number, release: number) => {
      const rate = target > cur ? attack : release;
      return cur + (target - cur) * Math.min(1, dt * rate);
    };

    const renderStars = (
      dt: number,
      pal: ThemePixelPalette,
      speedBoost: number,
      audioActive: boolean,
      maxY?: number
    ) => {
      if (!showStars) return;
      const isWarp = parallaxDirRef.current === 'warp';
      const cx = vw * 0.5;
      const cy = vh * 0.5;

      const starPalette = wallpaper === 'pulsar-horizon' ? PULSAR_STAR_PALETTE : pal.stars;
      const starHighlight = wallpaper === 'pulsar-horizon' ? '#ffffff' : pal.highlight;
      const yLimit = maxY !== undefined ? Math.max(0, Math.min(vh, maxY)) : vh;

      if (maxY !== undefined) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, vw, yLimit);
        ctx.clip();
      }

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        s.twinkle += dt * (3 + smoothHigh * 6);
        const col = starPalette[s.colorIdx % starPalette.length];
        if (isWarp) {
          s.pz = s.z;
          s.z -= dt * (44 + s.layer * 20) * speedBoost;
          if (s.z <= 5) {
            s.z = 260;
            s.pz = 260;
            s.wx = (Math.random() - 0.5) * vw * 1.4;
            s.wy = (Math.random() - 0.5) * vh * 1.4;
          }
          const sx = Math.round(cx + (s.wx / s.z) * 140);
          const sy = Math.round(cy + (s.wy / s.z) * 140);
          const psx = Math.round(cx + (s.wx / (s.pz + beatPulse * 14 + smoothBass * 8)) * 140);
          const psy = Math.round(cy + (s.wy / (s.pz + beatPulse * 14 + smoothBass * 8)) * 140);
          if (sx < 0 || sx >= vw || sy < 0 || sy >= yLimit) continue;

          if (s.z < 120 && (audioActive || s.layer >= 2)) {
            ctx.globalAlpha = Math.min(1, 0.38 + (1 - s.z / 260) * 0.62);
            ctx.fillStyle = col;
            drawPixelLine(ctx, psx, psy, sx, sy, vw, vh);
          }
          ctx.globalAlpha = 1;
          const sz = s.z < 75 ? 2 : 1;
          ctx.fillStyle = snarePulse > 0.45 && s.layer === 3 ? starHighlight : col;
          ctx.fillRect(sx, sy, sz, sz);
        } else {
          const planeSpeed = (5 + s.layer * 8.5 + (i % 5) * 0.8) * speedBoost;
          s.x -= dt * planeSpeed;
          if (s.x < 0) {
            s.x = vw + Math.random() * 14;
            s.y = Math.random() * vh;
            s.twinkle = Math.random() * Math.PI * 2;
            s.colorIdx = Math.floor(Math.random() * 4);
          }
          if (Math.sin(s.twinkle) < -0.78 && s.layer === 0) continue;
          const px = Math.floor(s.x);
          const py = Math.floor(s.y);
          if (py >= yLimit) continue;
          const sz = s.layer >= 3 ? 2 : 1;
          ctx.fillStyle = col;
          ctx.fillRect(px, py, sz, sz);
          if (audioActive && s.layer === 3 && (snarePulse > 0.35 || smoothHigh > 0.45)) {
            ctx.globalAlpha = Math.min(0.85, 0.25 + snarePulse * 0.55 + smoothHigh * 0.3);
            ctx.fillStyle = starHighlight;
            ctx.fillRect(px - 2, py, 6, 1);
            ctx.fillRect(px, py - 2, 1, 6);
            ctx.globalAlpha = 1;
          }
        }
      }

      if (maxY !== undefined) {
        ctx.restore();
      }
    };

    const drawFrame = (dt: number) => {
      const pal = THEME_PALETTES[theme];
      ctx.imageSmoothingEnabled = false;

      let bass = 0;
      let mid = 0;
      let high = 0;
      let level = 0;
      let beat = 0;
      let snare = 0;
      let audioActive = false;
      let rawBands: number[] | null = null;

      if (audioReactiveRef.current && telemetryFnRef.current) {
        const t = telemetryFnRef.current();
        if (t.active) {
          audioActive = true;
          bass = t.bass;
          mid = t.mid;
          high = t.treble;
          level = t.level;
          beat = t.beat ? 1 : 0;
          snare = t.snare ? 1 : 0;
          rawBands = t.bands;
        }
      }

      smoothBass = smoothFollow(smoothBass, bass, dt, 19, 6);
      smoothMid = smoothFollow(smoothMid, mid, dt, 17, 6);
      smoothHigh = smoothFollow(smoothHigh, high, dt, 22, 7);
      smoothLevel = smoothFollow(smoothLevel, level, dt, 16, 5.5);
      beatPulse = Math.max(beat, beatPulse - dt * 3.4);
      snarePulse = Math.max(snare, snarePulse - dt * 4.2);

      for (let i = 0; i < BAND_COUNT; i++) {
        const target = rawBands ? rawBands[i] ?? 0 : 0;
        smoothBands[i] = smoothFollow(smoothBands[i], target, dt, 22, 7);
      }

      const speedBoost = 1 + smoothBass * 1.45 + beatPulse * 1.1;

      if (beat && audioActive && (wallpaper === 'dots-soft' || wallpaper === 'pixel-grid')) {
        shockRings.push({
          cx: vw >> 1,
          cy: vh >> 1,
          r: 8,
          maxR: Math.round(vw * 0.42),
          alpha: 0.78,
          color: snarePulse > 0.35 ? pal.accent2 : pal.accent,
        });
        if (shockRings.length > 6) shockRings.shift();
      }

      switch (wallpaper) {
        case 'workbench-blue': {
          drawBayerBand(ctx, vw, 0, vh, pal.ditherA, pal.ditherB, 1);

          // Full-height vertical columns lit from behind the dither weave by musical peaks (fades back to dark between notes)
          if (audioActive) {
            const colW = 32;
            const colCount = Math.ceil(vw / colW);
            for (let i = 0; i < colCount; i++) {
              const x = i * colW;
              const bandIdx = Math.min(
                BAND_COUNT - 1,
                Math.floor((i / Math.max(1, colCount)) * BAND_COUNT)
              );
              const raw = smoothBands[bandIdx] ?? 0;
              const slot = i % wbColAvg.length;
              const prevAvg = wbColAvg[slot];
              // Slow running average tracks constant background loudness so only real peaks pop
              const nextAvg = prevAvg + (raw - prevAvg) * Math.min(1, dt * 1.45);
              wbColAvg[slot] = nextAvg;

              const dynamic = Math.max(0, raw - nextAvg * 0.78);
              const hitBoost =
                i % 3 === 0 ? beat * 0.34 : i % 3 === 1 ? snare * 0.28 : 0;
              const shaped = Math.pow(
                Math.min(1, dynamic * 2.35 + hitBoost),
                1.85
              );
              // Fast attack on notes, smooth decay back down to dark dither
              const env = smoothFollow(wbColEnv[slot], shaped, dt, 26, 6.2);
              wbColEnv[slot] = env;

              if (env < 0.03) continue;
              const colColor = RETRO_COLUMN_COLORS[i % RETRO_COLUMN_COLORS.length];

              // Column color wash scales cleanly from invisible (0) up to vibrant peak flash
              ctx.globalAlpha = env * 0.62;
              ctx.fillStyle = colColor;
              ctx.fillRect(x + 1, 0, colW - 1, vh - 24);

              // Crisp bright edge strip only on strong transient peaks
              if (env > 0.52) {
                ctx.globalAlpha = Math.min(0.32, (env - 0.52) * 0.65);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(x + 1, 0, 1, vh - 24);
                ctx.fillRect(x + colW - 1, 0, 1, vh - 24);
              }

              // Lower reflection tint inside the horizon dither band
              ctx.globalAlpha = env * 0.34;
              ctx.fillStyle = colColor;
              ctx.fillRect(x + 1, vh - 24, colW - 1, 24);
            }
            ctx.globalAlpha = 1;
          } else {
            for (let i = 0; i < wbColEnv.length; i++) {
              wbColEnv[i] = 0;
              wbColAvg[i] = 0;
            }
          }

          // Re-apply subtle bottom Bayer depth band & crisp vertical architectural seams
          ctx.globalAlpha = audioActive ? 0.62 : 1;
          drawBayerBand(ctx, vw, vh - 24, 24, pal.ditherB, pal.skyTop, 2);
          ctx.globalAlpha = 1;

          ctx.fillStyle = pal.grid;
          for (let x = 0; x < vw; x += 32) {
            ctx.fillRect(x, 0, 1, vh);
          }

          ctx.fillStyle = pal.accent;
          ctx.globalAlpha = 0.28 + (audioActive ? beatPulse * 0.45 : 0);
          ctx.fillRect(0, vh - 24, vw, 1);
          ctx.globalAlpha = 1;
          break;
        }

        case 'pixel-grid': {
          ctx.fillStyle = pal.bg;
          ctx.fillRect(0, 0, vw, vh);
          // Soft bottom depth band
          drawBayerBand(ctx, vw, Math.floor(vh * 0.72), Math.ceil(vh * 0.28), pal.bg, pal.bgAlt, 2);

          // Transient retro-colored flashing tiles triggered by audio notes/beats (fades back to empty)
          const cols = Math.ceil(vw / 16);
          const rows = Math.ceil(vh / 16);
          const maxFlashes = Math.max(12, Math.floor(cols * rows * 0.14));
          const flashDt = Math.min(0.05, Math.max(0, dt));
          gridBeatCooldown = Math.max(0, gridBeatCooldown - flashDt);
          gridSnareCooldown = Math.max(0, gridSnareCooldown - flashDt);

          const spawnTileFlash = (col: number, row: number, color: string, duration: number) => {
            if (col < 0 || col >= cols || row < 0 || row >= rows) return;
            const key = row * 1024 + col;
            const existing = gridFlashes.get(key);
            if (!existing && gridFlashes.size >= maxFlashes) return;
            if (existing && existing.life / existing.maxLife > 0.75) return;
            gridFlashes.set(key, { col, row, life: duration, maxLife: duration, color });
          };

          if (audioActive) {
            for (let b = 0; b < BAND_COUNT; b++) {
              const cur = smoothBands[b] ?? 0;
              const delta = cur - prevBandLevels[b];
              prevBandLevels[b] = cur;
              if (delta > 0.065 && cur > 0.22) {
                const bandCenter = Math.floor(((b + 0.5) / BAND_COUNT) * cols);
                const colJitter = Math.floor((Math.random() - 0.5) * 4);
                const col = Math.max(0, Math.min(cols - 1, bandCenter + colJitter));
                const row = Math.floor(Math.random() * rows);
                const color = RETRO_TILE_FLASH_COLORS[b % RETRO_TILE_FLASH_COLORS.length];
                spawnTileFlash(col, row, color, 0.42 + cur * 0.34);
              }
            }

            if (beat && gridBeatCooldown <= 0) {
              gridBeatCooldown = 0.18;
              const count = 2 + (Math.random() > 0.5 ? 1 : 0);
              for (let k = 0; k < count; k++) {
                const col = Math.floor(Math.random() * cols);
                const row = Math.floor(Math.random() * rows);
                const color =
                  RETRO_TILE_FLASH_COLORS[Math.floor(Math.random() * RETRO_TILE_FLASH_COLORS.length)];
                spawnTileFlash(col, row, color, 0.55 + Math.random() * 0.25);
              }
            }

            if (snare && gridSnareCooldown <= 0) {
              gridSnareCooldown = 0.14;
              const col = Math.floor(Math.random() * cols);
              const row = Math.floor(Math.random() * rows);
              const color = Math.random() > 0.5 ? '#F8D034' : '#B3B4B6';
              spawnTileFlash(col, row, color, 0.36 + Math.random() * 0.18);
            }
          } else {
            for (let b = 0; b < BAND_COUNT; b++) prevBandLevels[b] = 0;
          }

          if (gridFlashes.size > 0) {
            for (const [key, flash] of gridFlashes) {
              flash.life -= flashDt;
              if (flash.life <= 0) {
                gridFlashes.delete(key);
                continue;
              }
              const norm = Math.max(0, Math.min(1, flash.life / flash.maxLife));
              const eased = norm * norm;
              const tx = flash.col * 16 + 1;
              const ty = flash.row * 16 + 1;

              ctx.globalAlpha = 0.08 + eased * 0.52;
              ctx.fillStyle = flash.color;
              ctx.fillRect(tx, ty, 15, 15);

              if (eased > 0.28) {
                ctx.globalAlpha = (eased - 0.28) * 0.45;
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(tx, ty, 15, 1);
                ctx.fillRect(tx, ty, 1, 15);
              }
            }
            ctx.globalAlpha = 1;
          }

          ctx.fillStyle = pal.grid;
          for (let x = 0; x < vw; x += 16) ctx.fillRect(x, 0, 1, vh);
          for (let y = 0; y < vh; y += 16) ctx.fillRect(0, y, vw, 1);

          // Beat-reactive crosshair intersections
          const cx = vw >> 1;
          const cy = vh >> 1;
          for (let x = 16; x < vw; x += 32) {
            for (let y = 16; y < vh; y += 32) {
              const dist = Math.hypot(x - cx, y - cy);
              const wave = audioActive ? Math.max(0, 1 - dist / (vw * 0.45)) : 0;
              const bright = wave * (smoothBass * 0.8 + beatPulse * 0.9);
              ctx.globalAlpha = Math.min(1, 0.35 + bright);
              ctx.fillStyle = bright > 0.55 ? pal.accent2 : pal.gridCross;
              ctx.fillRect(x - 1, y, 3, 1);
              ctx.fillRect(x, y - 1, 1, 3);
              if (bright > 0.72) {
                ctx.fillStyle = pal.highlight;
                ctx.fillRect(x, y, 1, 1);
              }
            }
          }
          ctx.globalAlpha = 1;
          break;
        }

        case 'dots-soft': {
          ensureDotField();
          ctx.fillStyle = pal.bg;
          ctx.fillRect(0, 0, vw, vh);
          const cx = vw * 0.5;
          const cy = vh * 0.5;
          const waveR = (elapsed * 95) % (vw * 0.65);

          // Step spring physics so dots dodge/swirl under cursor yet always snap back into exact matrix
          const stepDt = Math.min(0.05, Math.max(0, dt));
          const springK = 68;
          const damping = Math.exp(-8.2 * stepDt);
          const interactR = 30;
          const interactRSq = interactR * interactR;
          const maxDisp = 8.5;
          const pointerMoving =
            pointer.active && performance.now() - pointer.lastMoveAt < 180;
          const pvx = pointerMoving ? pointer.vx * 0.24 : 0;
          const pvy = pointerMoving ? pointer.vy * 0.24 : 0;
          if (!pointerMoving) {
            pointer.vx *= 0.8;
            pointer.vy *= 0.8;
          }

          for (let i = 0; i < dotField.length; i++) {
            const dot = dotField[i];
            if (stepDt > 0 && !prefersReduced) {
              let ax = (dot.hx - dot.x) * springK;
              let ay = (dot.hy - dot.y) * springK;

              if (pointer.active) {
                const dx = dot.x - pointer.x;
                const dy = dot.y - pointer.y;
                const distSq = dx * dx + dy * dy;
                if (distSq < interactRSq) {
                  const dist = Math.sqrt(distSq);
                  const fall = 1 - dist / interactR;
                  const nx = dist > 0.001 ? dx / dist : 0;
                  const ny = dist > 0.001 ? dy / dist : -1;
                  const push = 390 * fall * fall;
                  ax += nx * push + pvx * fall * 3.2;
                  ay += ny * push + pvy * fall * 3.2;
                }
              }

              dot.vx = (dot.vx + ax * stepDt) * damping;
              dot.vy = (dot.vy + ay * stepDt) * damping;
              dot.x += dot.vx * stepDt;
              dot.y += dot.vy * stepDt;

              // Clamp max offset so the dot matrix never tangles or loses structure
              const ox = dot.x - dot.hx;
              const oy = dot.y - dot.hy;
              const dispSq = ox * ox + oy * oy;
              if (dispSq > maxDisp * maxDisp) {
                const inv = maxDisp / Math.sqrt(dispSq);
                dot.x = dot.hx + ox * inv;
                dot.y = dot.hy + oy * inv;
              } else if (
                dispSq < 0.002 &&
                dot.vx * dot.vx + dot.vy * dot.vy < 0.04
              ) {
                dot.x = dot.hx;
                dot.y = dot.hy;
                dot.vx = 0;
                dot.vy = 0;
              }
            }

            const disp = Math.hypot(dot.x - dot.hx, dot.y - dot.hy);
            const dispRatio = Math.min(1, disp / 5.5);

            let sz = 1;
            let col = pal.gridCross;
            let alpha = 0.48;

            if (dispRatio > 0.08) {
              alpha = Math.min(1, 0.48 + dispRatio * 0.5);
              col =
                dispRatio > 0.72
                  ? pal.highlight
                  : dispRatio > 0.36
                    ? pal.accent2
                    : pal.accent;
              if (dispRatio > 0.55) {
                sz = 2;
              }
            }

            if (audioActive) {
              const d = Math.hypot(dot.hx - cx, dot.hy - cy);
              const bandIdx = Math.min(
                BAND_COUNT - 1,
                Math.floor((d / (vw * 0.55)) * BAND_COUNT)
              );
              const bAmp = smoothBands[bandIdx] ?? 0;
              const ringHit =
                Math.max(0, 1 - Math.abs(d - waveR) / 22) * (smoothBass + beatPulse);
              const energy = bAmp * 0.9 + ringHit * 0.7;
              if (energy > 0.48) {
                sz = Math.max(sz, energy > 0.85 ? 3 : 2);
                col = energy > 0.78 ? pal.accent2 : pal.accent;
                alpha = Math.max(alpha, Math.min(1, 0.55 + energy * 0.45));
              } else if (dispRatio <= 0.08) {
                alpha = 0.35 + energy * 0.4;
              }
            }

            const rx = Math.round(dot.x);
            const ry = Math.round(dot.y);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = col;
            ctx.fillRect(rx - (sz >> 1), ry - (sz >> 1), sz, sz);
          }
          ctx.globalAlpha = 1;
          break;
        }

        case 'copper-bars': {
          ctx.fillStyle = pal.skyTop;
          ctx.fillRect(0, 0, vw, vh);
          // Faint scanline background texture
          ctx.fillStyle = pal.skyMid;
          for (let y = 0; y < vh; y += 4) ctx.fillRect(0, y, vw, 1);

          const barCount = 5;
          const colors = pal.copper;
          for (let b = 0; b < barCount; b++) {
            const bandAmp = smoothBands[(b * 3) % BAND_COUNT] ?? 0;
            const swayAmp = vh * 0.33 + smoothBass * 16 + beatPulse * 10;
            const center = Math.round(vh * 0.5 + Math.sin(elapsed * 0.95 + b * 1.15) * swayAmp);
            const bandH = 18 + Math.round(bandAmp * 14 + beatPulse * 6);
            const topY = center - (bandH >> 1);
            const cDark = colors[b % colors.length];
            const cMain = colors[(b + 1) % colors.length];
            const cBright = colors[(b + 2) % colors.length];

            drawBayerBand(ctx, vw, topY - 4, 4, pal.skyTop, cDark, 2);
            ctx.fillStyle = cDark;
            ctx.fillRect(0, topY, vw, Math.max(2, Math.floor(bandH * 0.25)));
            ctx.fillStyle = cMain;
            ctx.fillRect(0, topY + Math.floor(bandH * 0.25), vw, Math.max(4, Math.floor(bandH * 0.4)));
            ctx.fillStyle = snarePulse > 0.42 && b === 2 ? pal.highlight : cBright;
            ctx.fillRect(0, topY + Math.floor(bandH * 0.48), vw, 2 + Math.round(bandAmp * 2));
            drawBayerBand(
              ctx,
              vw,
              topY + Math.floor(bandH * 0.65),
              Math.max(4, Math.floor(bandH * 0.35)),
              cMain,
              pal.skyTop,
              2
            );
          }
          // Crisp vertical meter bars on far left/right margins when radio plays
          if (audioActive) {
            for (let i = 0; i < 12; i++) {
              const amp = smoothBands[i % BAND_COUNT] ?? 0;
              const segW = Math.max(2, Math.round(amp * 28));
              const y = 20 + i * Math.floor((vh - 40) / 12);
              ctx.globalAlpha = 0.42 + amp * 0.48;
              ctx.fillStyle = pal.highlight;
              ctx.fillRect(4, y, segW, 3);
              ctx.fillRect(vw - 4 - segW, y, segW, 3);
            }
            ctx.globalAlpha = 1;
          }
          break;
        }

        case 'retroarch-waves': {
          // Pure 1x1 pixel checkerboard background (1px set, 1px empty) via a cached 2x2 pattern
          let checkerPattern: CanvasPattern | null = null;
          if (!checkerCache || checkerCache.a !== pal.skyTop || checkerCache.b !== pal.skyMid) {
            const tile = document.createElement('canvas');
            tile.width = 2;
            tile.height = 2;
            const tctx = tile.getContext('2d');
            if (tctx) {
              tctx.fillStyle = pal.skyTop;
              tctx.fillRect(0, 0, 2, 2);
              tctx.fillStyle = pal.skyMid;
              tctx.fillRect(0, 0, 1, 1);
              tctx.fillRect(1, 1, 1, 1);
              checkerPattern = ctx.createPattern(tile, 'repeat');
              checkerCache = { a: pal.skyTop, b: pal.skyMid, pattern: checkerPattern };
            }
          } else {
            checkerPattern = checkerCache.pattern;
          }
          if (checkerPattern) {
            ctx.fillStyle = checkerPattern;
            ctx.fillRect(0, 0, vw, vh);
          } else {
            drawBayerBand(ctx, vw, 0, vh, pal.skyTop, pal.skyMid, 1);
          }

          // 3 layered smooth 1px-crisp pixel waves lifted clear above the bottom equalizer
          const waves = [
            { base: 0.4, amp: 11, freq: 0.032, spd: 1.05, col: pal.ditherA, crest: pal.accent2, shadowH: 6 },
            { base: 0.54, amp: 12, freq: 0.026, spd: -0.85, col: pal.bgAlt, crest: pal.accent, shadowH: 7 },
            { base: 0.68, amp: 8, freq: 0.042, spd: 1.35, col: pal.skyTop, crest: pal.highlight, shadowH: 7 },
          ];
          const shadowAlphas = [0.58, 0.44, 0.34, 0.25, 0.18, 0.12, 0.08];

          for (let wi = 0; wi < waves.length; wi++) {
            const wv = waves[wi];
            const crestColor = snarePulse > 0.48 && wi === 0 ? pal.highlight : wv.crest;
            const waveAmp = wv.amp + (audioActive ? smoothBass * 3.5 : 0);

            for (let x = 0; x < vw; x += 1) {
              const wy = Math.round(
                vh * wv.base +
                  Math.sin(x * wv.freq + elapsed * wv.spd) * waveAmp +
                  Math.cos(x * wv.freq * 0.5 - elapsed * 0.6) * 4
              );
              const crestH = 1;

              // Cast shadow upward onto the checkerboard background / previous wave
              ctx.fillStyle = '#000000';
              for (let s = 1; s <= wv.shadowH; s++) {
                const sy = wy - s;
                if (sy < 0) continue;
                // Dither the outer fade rows at 1px for crisp integration with the checkerboard
                if (s >= wv.shadowH - 1 && ((x + sy) & 1) === 1) continue;
                ctx.globalAlpha = shadowAlphas[s - 1] ?? 0.08;
                ctx.fillRect(x, sy, 1, 1);
              }
              ctx.globalAlpha = 1;

              // Wave body
              ctx.fillStyle = wv.col;
              ctx.fillRect(x, wy, 1, vh - wy);

              // Subtle dark rim shadow directly beneath the wave crest for ribbon depth
              ctx.fillStyle = '#000000';
              ctx.globalAlpha = 0.28;
              ctx.fillRect(x, wy + crestH, 1, 1);
              ctx.globalAlpha = 0.14;
              ctx.fillRect(x, wy + crestH + 1, 1, 1);
              ctx.globalAlpha = 1;

              // Crisp bright wave crest
              ctx.fillStyle = crestColor;
              ctx.fillRect(x, wy, 1, crestH);
            }
          }
          if (audioActive) {
            // Flush bottom-anchored segmented pixel-LED equalizer (zero floating gap above taskbar)
            const gap = 2;
            const totalSlots = BAND_COUNT * 2;
            const barW = Math.max(4, Math.floor((vw - (totalSlots - 1) * gap) / totalSlots));
            const totalW = totalSlots * barW + (totalSlots - 1) * gap;
            const startX = Math.floor((vw - totalW) / 2);
            const baseY = vh;
            const maxH = Math.round(vh * 0.21);
            const segH = 2;
            const segGap = 1;
            const segStep = segH + segGap;

            for (let i = 0; i < totalSlots; i++) {
              const mirrorIdx = i < BAND_COUNT ? BAND_COUNT - 1 - i : i - BAND_COUNT;
              const amp = smoothBands[mirrorIdx] ?? 0;
              const h = Math.round(amp * maxH);
              if (h < segH) continue;
              const x = startX + i * (barW + gap);
              const segCount = Math.floor(h / segStep);
              const barColor = amp > 0.68 ? pal.accent2 : pal.accent;

              for (let s = 0; s < segCount; s++) {
                const sy = baseY - (s + 1) * segStep + segGap;
                const ratio = (s + 1) / Math.max(1, Math.floor(maxH / segStep));
                ctx.globalAlpha = 0.14 + ratio * 0.28 + amp * 0.12;
                ctx.fillStyle = barColor;
                ctx.fillRect(x, sy, barW, segH);
              }

              const capY = baseY - segCount * segStep;
              ctx.globalAlpha = 0.42 + amp * 0.42;
              ctx.fillStyle = pal.highlight;
              ctx.fillRect(x, capY, barW, 1);
            }
            ctx.globalAlpha = 1;
          }
          break;
        }

        case 'pulsar-horizon': {
          const horizon = Math.floor(vh * 0.58);
          const starCx = vw >> 1;
          // Fixed sphere radius — never grows or shrinks; pulses purely in color from ice-blue to white
          const starR = 22;
          const starCy = Math.max(starR + 12, horizon - starR - 14);
          const pulseWave = Math.sin(elapsed * 1.55) * 0.5 + 0.5;
          const lum = Math.min(
            1,
            pulseWave * 0.9 +
              (audioActive ? smoothBass * 0.22 + beatPulse * 0.28 + snarePulse * 0.16 : 0)
          );

          // Color palette interpolated between cool ice-blue (lum=0) and luminous white (lum=1)
          const colRim = mixRgb(PULSAR_ICE_DEEP, PULSAR_ICE_SOFT, lum * 0.9);
          const colOuter = mixRgb(PULSAR_ICE_DEEP, PULSAR_ICE_PALE, lum * 0.85);
          const colMid = mixRgb(PULSAR_ICE_MID, PULSAR_WHITE, lum * 0.88);
          const colCore = mixRgb(PULSAR_ICE_SOFT, PULSAR_WHITE, lum);
          const colHot = mixRgb(PULSAR_ICE_PALE, PULSAR_WHITE, Math.min(1, 0.35 + lum * 0.65));
          const glowInnerCol = mixRgb(PULSAR_ICE_DEEP, PULSAR_ICE_PALE, lum * 0.7);
          const glowOuterCol = mixRgb(PULSAR_ICE_DEEP, PULSAR_ICE_MID, lum * 0.48);
          const jetOuterCol = mixRgb(PULSAR_ICE_DEEP, PULSAR_ICE_SOFT, lum * 0.7);
          const jetInnerCol = mixRgb(PULSAR_ICE_SOFT, PULSAR_WHITE, lum);

          // Deep cosmic navy-black sky (multi-step cool Bayer dither so no hard seam forms)
          ctx.fillStyle = '#030712';
          ctx.fillRect(0, 0, vw, horizon);
          drawBayerBand(
            ctx,
            vw,
            Math.floor(horizon * 0.28),
            Math.ceil(horizon * 0.22),
            '#030712',
            '#050b18',
            2
          );
          drawBayerBand(
            ctx,
            vw,
            Math.floor(horizon * 0.5),
            Math.ceil(horizon * 0.26),
            '#050b18',
            '#071225',
            2
          );
          drawBayerBand(
            ctx,
            vw,
            Math.floor(horizon * 0.76),
            Math.ceil(horizon * 0.24),
            '#071225',
            '#0c1c36',
            2
          );

          // 1. Soft layered ambient cosmic halo (fixed radius, breathes in luminance only)
          const glowLayers = [
            { r: Math.round(starR * 2.8), a: 0.02 + lum * 0.035, col: glowOuterCol },
            { r: Math.round(starR * 2.2), a: 0.035 + lum * 0.055, col: glowOuterCol },
            { r: Math.round(starR * 1.72), a: 0.06 + lum * 0.085, col: glowInnerCol },
            { r: Math.round(starR * 1.38), a: 0.1 + lum * 0.12, col: glowInnerCol },
            { r: Math.round(starR * 1.14), a: 0.14 + lum * 0.14, col: colOuter },
          ];
          for (const g of glowLayers) {
            ctx.globalAlpha = g.a;
            ctx.fillStyle = g.col;
            for (let dy = -g.r; dy <= g.r; dy++) {
              const py = starCy + dy;
              if (py < 0 || py >= horizon) continue;
              const hw = Math.floor(Math.sqrt(g.r * g.r - dy * dy));
              ctx.fillRect(starCx - hw, py, hw * 2, 1);
            }
          }
          ctx.globalAlpha = 1;

          // 2. Smooth sweeping polar lighthouse light beams (constant width, zero speckled gaps)
          const jetAngle = -0.62 + Math.sin(elapsed * 0.42) * 0.2;
          const jetLen = Math.round(Math.min(vw * 0.46, horizon * 1.35));
          const cosJ = Math.cos(jetAngle);
          const sinJ = Math.sin(jetAngle);
          const perpX = -sinJ;
          const perpY = cosJ;

          for (const dir of [-1, 1] as const) {
            const outerTipX = starCx + cosJ * jetLen * dir;
            const outerTipY = starCy + sinJ * jetLen * dir;
            const outerSpread = 12;
            const innerSpread = 4.2;

            const beamGrad = ctx.createLinearGradient(starCx, starCy, outerTipX, outerTipY);
            beamGrad.addColorStop(0, colCore);
            beamGrad.addColorStop(0.28, jetOuterCol);
            beamGrad.addColorStop(1, 'rgba(56,189,248,0)');

            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, vw, horizon);
            ctx.clip();

            // Outer ice-blue lighthouse cone
            ctx.globalAlpha = 0.34 + lum * 0.28;
            ctx.fillStyle = beamGrad;
            ctx.beginPath();
            ctx.moveTo(starCx - perpX * 2, starCy - perpY * 2);
            ctx.lineTo(starCx + perpX * 2, starCy + perpY * 2);
            ctx.lineTo(outerTipX + perpX * outerSpread, outerTipY + perpY * outerSpread);
            ctx.lineTo(outerTipX - perpX * outerSpread, outerTipY - perpY * outerSpread);
            ctx.closePath();
            ctx.fill();

            // Crisp bright inner white-ice spine cone
            const spineGrad = ctx.createLinearGradient(starCx, starCy, outerTipX, outerTipY);
            spineGrad.addColorStop(0, '#ffffff');
            spineGrad.addColorStop(0.32, jetInnerCol);
            spineGrad.addColorStop(1, 'rgba(224,242,254,0)');

            ctx.globalAlpha = 0.62 + lum * 0.34;
            ctx.fillStyle = spineGrad;
            ctx.beginPath();
            ctx.moveTo(starCx - perpX * 1.1, starCy - perpY * 1.1);
            ctx.lineTo(starCx + perpX * 1.1, starCy + perpY * 1.1);
            ctx.lineTo(outerTipX + perpX * innerSpread, outerTipY + perpY * innerSpread);
            ctx.lineTo(outerTipX - perpX * innerSpread, outerTipY - perpY * innerSpread);
            ctx.closePath();
            ctx.fill();

            ctx.restore();
          }
          ctx.globalAlpha = 1;

          // 3. Fixed-size luminous neutron star sphere with Bayer-dithered radial ice-blue <-> white shading
          const rSq = starR * starR;
          for (let dy = -starR; dy <= starR; dy++) {
            const py = starCy + dy;
            if (py < 0 || py >= horizon) continue;
            const halfW = Math.floor(Math.sqrt(rSq - dy * dy));
            for (let dx = -halfW; dx <= halfW; dx++) {
              const px = starCx + dx;
              if (px < 0 || px >= vw) continue;
              const dist = Math.hypot(dx, dy) / starR;
              // Crisp 2x2 ordered Bayer dither threshold for authentic 16-bit smooth shading
              const bx = px & 1;
              const by = py & 1;
              const bayer = (bx === 0 ? (by === 0 ? 0 : 0.5) : by === 0 ? 0.75 : 0.25) - 0.375;
              const d = dist + bayer * 0.14;

              if (d < 0.28) {
                ctx.fillStyle = colHot;
              } else if (d < 0.54) {
                ctx.fillStyle = colCore;
              } else if (d < 0.78) {
                ctx.fillStyle = colMid;
              } else if (d < 0.93) {
                ctx.fillStyle = colOuter;
              } else {
                ctx.fillStyle = colRim;
              }
              ctx.fillRect(px, py, 1, 1);
            }
          }

          // Distant dark cosmic mountain ridge framing the pulsar with crisp white crests
          const colW = Math.ceil(vw / mountainHeights.length);
          for (let i = 0; i < mountainHeights.length; i++) {
            const distFromMid = Math.abs(i - mountainHeights.length / 2) / (mountainHeights.length / 2);
            const frameDip = Math.max(0.18, Math.min(1, distFromMid * 1.55));
            const bIdx = Math.min(BAND_COUNT - 1, Math.floor(distFromMid * BAND_COUNT));
            const eqH = audioActive ? Math.round((smoothBands[bIdx] ?? 0) * 28) : 0;
            const mh = Math.round(mountainHeights[i] * frameDip + eqH * frameDip);
            const mx = i * colW;
            ctx.fillStyle = '#03060f';
            ctx.fillRect(mx, horizon - mh, colW, mh);
            if (eqH > 5 || i % 2 === 0) {
              ctx.fillStyle = eqH > 12 ? '#ffffff' : '#e2e8f0';
              ctx.globalAlpha = eqH > 12 ? 0.95 : 0.65;
              ctx.fillRect(mx, horizon - mh, colW, 1);
            }
          }
          ctx.globalAlpha = 1;

          // Deep dark floor with subtle pulsing cyan pulsar reflection wash & crisp rim
          const floorH = vh - horizon;
          ctx.fillStyle = '#03060f';
          ctx.fillRect(0, horizon, vw, floorH);

          // Soft, subtle elliptical cyan reflection wash fading completely to zero inside the floor
          const reflR = Math.max(80, Math.floor(vw * 0.36));
          const reflScaleY = Math.min(0.38, Math.max(0.18, (floorH * 0.88) / reflR));
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, horizon, vw, floorH);
          ctx.clip();
          ctx.translate(starCx, horizon);
          ctx.scale(1, reflScaleY);
          const reflGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, reflR);
          reflGrad.addColorStop(
            0,
            `rgba(${PULSAR_ICE_MID[0]},${PULSAR_ICE_MID[1]},${PULSAR_ICE_MID[2]},${(0.11 + lum * 0.06).toFixed(3)})`
          );
          reflGrad.addColorStop(
            0.35,
            `rgba(${PULSAR_ICE_DEEP[0]},${PULSAR_ICE_DEEP[1]},${PULSAR_ICE_DEEP[2]},${(0.06 + lum * 0.035).toFixed(3)})`
          );
          reflGrad.addColorStop(
            0.72,
            `rgba(${PULSAR_ICE_DEEP[0]},${PULSAR_ICE_DEEP[1]},${PULSAR_ICE_DEEP[2]},0.018)`
          );
          reflGrad.addColorStop(1, 'rgba(3,6,15,0)');
          ctx.fillStyle = reflGrad;
          ctx.fillRect(-starCx, 0, vw, reflR);
          ctx.restore();
          ctx.globalAlpha = 1;

          // Subtle scrolling cyan-ice perspective grid fading gently toward horizon
          const scroll = (elapsed * (0.95 + smoothBass * 1.9 + beatPulse * 1.1)) % 1;
          for (let row = 0; row < 11; row++) {
            const t = (row + scroll) / 11;
            const y = horizon + Math.floor(t * t * floorH);
            const fade = Math.pow(t, 1.15);
            ctx.globalAlpha = 0.1 + fade * 0.62;
            ctx.fillStyle =
              t > 0.65 || beatPulse > 0.45
                ? mixRgb(PULSAR_ICE_SOFT, PULSAR_WHITE, 0.45 + lum * 0.3)
                : mixRgb(PULSAR_ICE_DEEP, PULSAR_ICE_SOFT, 0.5 + fade * 0.4);
            ctx.fillRect(0, y, vw, 1);
          }

          const radialGrad = ctx.createLinearGradient(0, horizon, 0, vh);
          radialGrad.addColorStop(0, 'rgba(56,189,248,0.12)');
          radialGrad.addColorStop(0.32, 'rgba(125,211,252,0.36)');
          radialGrad.addColorStop(1, beatPulse > 0.45 ? 'rgba(224,242,254,0.82)' : 'rgba(186,230,253,0.68)');
          ctx.globalAlpha = 1;
          ctx.fillStyle = radialGrad;
          for (let col = -10; col <= 10; col++) {
            drawPixelLine(ctx, starCx + col * 18, horizon, starCx + col * 58, vh - 1, vw, vh);
          }

          // Crisp glowing cyan horizon rim line anchoring sky and grid
          ctx.globalAlpha = 0.24 + lum * 0.16;
          ctx.fillStyle = `rgb(${PULSAR_ICE_MID[0]},${PULSAR_ICE_MID[1]},${PULSAR_ICE_MID[2]})`;
          ctx.fillRect(0, horizon + 1, vw, 1);
          ctx.globalAlpha = 0.12 + lum * 0.1;
          ctx.fillRect(0, horizon + 2, vw, 1);
          ctx.globalAlpha = 0.92;
          ctx.fillStyle = mixRgb(PULSAR_ICE_SOFT, PULSAR_WHITE, 0.4 + lum * 0.6);
          ctx.fillRect(0, horizon, vw, 1);
          ctx.globalAlpha = 1;
          break;
        }

        case 'synthwave-horizon': {
          const horizon = Math.floor(vh * 0.56);
          ctx.fillStyle = pal.skyTop;
          ctx.fillRect(0, 0, vw, horizon);
          drawBayerBand(
            ctx,
            vw,
            Math.floor(horizon * 0.36),
            Math.ceil(horizon * 0.44),
            pal.skyTop,
            pal.skyMid,
            2
          );
          drawBayerBand(
            ctx,
            vw,
            Math.floor(horizon * 0.78),
            Math.ceil(horizon * 0.22),
            pal.skyMid,
            pal.skyHorizon,
            2
          );

          // Pulsing retro sun halo & scanline-cut sun
          const sunCx = vw >> 1;
          const sunCy = horizon - 12;
          const sunR = Math.round(30 + smoothBass * 6 + beatPulse * 7);

          if (audioActive && (smoothBass > 0.15 || beatPulse > 0.15)) {
            ctx.globalAlpha = Math.min(0.48, 0.12 + beatPulse * 0.3 + smoothBass * 0.2);
            ctx.fillStyle = pal.accent2;
            drawPixelCircleOutline(ctx, sunCx, sunCy, sunR + 5 + Math.round(beatPulse * 5));
            ctx.globalAlpha = 1;
          }

          for (let dy = -sunR; dy <= sunR; dy++) {
            const py = sunCy + dy;
            if (py >= horizon) continue;
            if (dy > 2 && ((dy + Math.floor(elapsed * (4 + smoothBass * 6))) % 5 === 0)) continue;
            const halfW = Math.floor(Math.sqrt(sunR * sunR - dy * dy));
            ctx.fillStyle =
              dy < -sunR * 0.35
                ? snarePulse > 0.5 ? '#ffffff' : '#fef08a'
                : dy < sunR * 0.15
                  ? '#f59e0b'
                  : '#ef4444';
            ctx.fillRect(sunCx - halfW, py, halfW * 2, 1);
          }

          // Distant audio-reactive equalizer mountain range along the horizon
          const colW = Math.ceil(vw / mountainHeights.length);
          for (let i = 0; i < mountainHeights.length; i++) {
            const distFromMid = Math.abs(i - mountainHeights.length / 2) / (mountainHeights.length / 2);
            // Leave the center slightly open to frame the pulsing sun
            const frameDip = Math.max(0.28, Math.min(1, distFromMid * 1.65));
            const bIdx = Math.min(BAND_COUNT - 1, Math.floor(distFromMid * BAND_COUNT));
            const eqH = audioActive ? Math.round((smoothBands[bIdx] ?? 0) * 32) : 0;
            const mh = Math.round(mountainHeights[i] * frameDip + eqH * frameDip);
            const mx = i * colW;
            ctx.fillStyle = pal.floorBg;
            ctx.fillRect(mx, horizon - mh, colW, mh);
            if (eqH > 6 || i % 2 === 0) {
              ctx.fillStyle = eqH > 14 ? pal.highlight : pal.accent2;
              ctx.fillRect(mx, horizon - mh, colW, 1);
            }
          }

          // Floor & stepped perspective grid lines
          ctx.fillStyle = pal.floorBg;
          ctx.fillRect(0, horizon, vw, vh - horizon);
          ctx.fillStyle = snarePulse > 0.4 ? pal.highlight : pal.accent2;
          ctx.fillRect(0, horizon, vw, 1 + (beatPulse > 0.5 ? 1 : 0));

          const scroll = (elapsed * (0.95 + smoothBass * 1.9 + beatPulse * 1.1)) % 1;
          ctx.fillStyle = beatPulse > 0.45 ? pal.accent2 : pal.accent;
          for (let row = 0; row < 11; row++) {
            const t = (row + scroll) / 11;
            const y = horizon + Math.floor(t * t * (vh - horizon));
            ctx.fillRect(0, y, vw, 1);
          }
          for (let col = -10; col <= 10; col++) {
            drawPixelLine(ctx, sunCx + col * 18, horizon, sunCx + col * 58, vh - 1, vw, vh);
          }
          break;
        }

        case 'parallax-stars': {
          ctx.fillStyle = pal.floorBg;
          ctx.fillRect(0, 0, vw, vh);
          drawBayerBand(ctx, vw, vh - 42, 42, pal.floorBg, pal.skyMid, 2);
          drawBayerBand(ctx, vw, vh - 18, 18, pal.skyMid, pal.skyTop, 1);
          if (audioActive) {
            drawAudioSpectrumStrip(ctx, vw, vh, smoothBands, pal, 44, 14);
          }
          break;
        }

        case 'color-orbs': {
          // Stacked Parallax Square Grids rendered at native screen resolution with
          // sub-pixel floating-point coordinates for silky 60/120fps continuous drift.
          ctx.fillStyle = pal.skyTop;
          ctx.fillRect(0, 0, vw, vh);

          // Advance continuous spline segment (never stops; bends smoothly into new headings)
          const segDuration = 4.2;
          gridSplineT += dt / segDuration;
          while (gridSplineT >= 1) {
            gridSplineT -= 1;
            gridPts.shift();
            gridLastAngle += (Math.random() > 0.5 ? 1 : -1) * (0.85 + Math.random() * 1.25);
            gridPts.push(makeGridWaypoint(gridLastAngle));
          }

          const vx = catmullRom(gridPts[0].x, gridPts[1].x, gridPts[2].x, gridPts[3].x, gridSplineT);
          const vy = catmullRom(gridPts[0].y, gridPts[1].y, gridPts[2].y, gridPts[3].y, gridSplineT);
          const flowBoost = audioActive ? 1 + smoothBass * 0.45 : 1;
          const nativeScale = vw / VIRTUAL_W;
          gridCamX += vx * dt * flowBoost;
          gridCamY += vy * dt * flowBoost;

          const cellSize = Math.max(48, vw / 20);
          const camScaledX = gridCamX * nativeScale;
          const camScaledY = gridCamY * nativeScale;
          const lineW = Math.max(1, Math.min(2, nativeScale * 0.45));
          const layerCount = 6;
          const audioLift = audioActive ? beatPulse * 0.08 + smoothBass * 0.05 : 0;

          // Draw from deepest/darkest (barely visible) up to calm muted foreground grid (old Layer 2 brightness)
          for (let li = 0; li < layerCount; li++) {
            const depth = (li + 1) / layerCount; // 1/6 .. 1
            // Exponential fade from invisible deep plane up to calm muted top plane
            const vis = Math.pow(depth, 2.2);
            const alpha = Math.min(0.5, 0.025 + vis * (0.43 + audioLift));
            const moveFactor = Math.pow(depth, 1.55);
            const offX = ((camScaledX * moveFactor) % cellSize + cellSize) % cellSize;
            const offY = ((camScaledY * moveFactor) % cellSize + cellSize) % cellSize;

            ctx.fillStyle =
              li >= layerCount - 2
                ? pal.accent2
                : li >= layerCount - 4
                  ? pal.accent
                  : pal.gridCross;
            ctx.globalAlpha = alpha;

            for (let x = offX - cellSize; x < vw + cellSize; x += cellSize) {
              if (x + lineW >= 0 && x < vw) {
                ctx.fillRect(x, 0, lineW, vh);
              }
            }
            for (let y = offY - cellSize; y < vh + cellSize; y += cellSize) {
              if (y + lineW >= 0 && y < vh) {
                ctx.fillRect(0, y, vw, lineW);
              }
            }

            // Subtle soft intersection dot on the closest layer only (never stark white)
            if (li === layerCount - 1) {
              const dotS = Math.max(1.5, lineW * 1.4);
              const dotOff = (dotS - lineW) * 0.5;
              ctx.fillStyle = pal.accent2;
              ctx.globalAlpha = Math.min(0.48, 0.3 + audioLift);
              for (let x = offX - cellSize; x < vw + cellSize; x += cellSize) {
                if (x < -dotS || x > vw + dotS) continue;
                for (let y = offY - cellSize; y < vh + cellSize; y += cellSize) {
                  if (y < -dotS || y > vh + dotS) continue;
                  ctx.fillRect(x - dotOff, y - dotOff, dotS, dotS);
                }
              }
            }
          }
          ctx.globalAlpha = 1;
          break;
        }

        case 'hex-circuit': {
          ctx.fillStyle = pal.floorBg;
          ctx.fillRect(0, 0, vw, vh);
          const rows = 9;
          const rowStep = Math.floor((vh - 20) / rows);
          for (let row = 0; row < rows; row++) {
            const bandAmp = smoothBands[(row * 2) % BAND_COUNT] ?? 0;
            const y = 14 + row * rowStep;
            const bendX = 62 + ((row * 57) % (vw - 124));
            const bendX2 = vw - 54 - ((row * 31) % 64);

            // Trace
            ctx.fillStyle = pal.grid;
            ctx.fillRect(0, y, bendX, 1);
            ctx.fillRect(bendX, y, 1, 10);
            ctx.fillRect(bendX, y + 10, bendX2 - bendX, 1);
            ctx.fillRect(bendX2, y + 10, 1, -10);
            ctx.fillRect(bendX2, y, vw - bendX2, 1);

            // Audio-lit vias / solder pads
            ctx.fillStyle = bandAmp > 0.45 ? pal.highlight : pal.accent;
            ctx.fillRect(bendX - 1, y - 1, 3, 3);
            ctx.fillRect(bendX - 1, y + 9, 3, 3);
            ctx.fillRect(bendX2 - 1, y + 9, 3, 3);
            ctx.fillRect(bendX2 - 1, y - 1, 3, 3);

            // IC pad rectangle every third row
            if (row % 3 === 1) {
              ctx.fillStyle = pal.bgAlt;
              ctx.fillRect(bendX + 18, y + 6, 12, 9);
              ctx.fillStyle = bandAmp > 0.5 ? pal.accent2 : pal.accent;
              ctx.fillRect(bendX + 20, y + 8, 8, 5);
            }

            // Dual bright traveling data packets accelerated by audio
            const packetCount = audioActive && beatPulse > 0.25 ? 2 : 1;
            for (let p = 0; p < packetCount; p++) {
              const pktX = Math.floor(
                (elapsed * (46 + row * 8) * speedBoost + row * 47 + p * 110) % vw
              );
              const pktY =
                pktX < bendX || pktX > bendX2 ? y - 1 : y + 9;
              ctx.fillStyle = p === 1 || snarePulse > 0.45 ? pal.highlight : pal.accent2;
              ctx.fillRect(pktX, pktY, 4, 3);
            }
          }
          break;
        }

        case 'warp-cubes': {
          ctx.fillStyle = pal.floorBg;
          ctx.fillRect(0, 0, vw, vh);
          ctx.fillStyle = pal.grid;
          for (let x = 0; x < vw; x += 24) ctx.fillRect(x, 0, 1, vh);
          for (let y = 0; y < vh; y += 24) ctx.fillRect(0, y, vw, 1);

          for (let pi = 0; pi < polys.length; pi++) {
            const poly = polys[pi];
            const bAmp = smoothBands[(pi * 2) % BAND_COUNT] ?? 0;
            poly.cx += poly.dx * dt * (1 + smoothBass * 0.45);
            poly.cy += poly.dy * dt * (1 + smoothBass * 0.45);
            if (poly.cx < 20) {
              poly.cx = 20;
              poly.dx = Math.abs(poly.dx);
            } else if (poly.cx > vw - 20) {
              poly.cx = vw - 20;
              poly.dx = -Math.abs(poly.dx);
            }
            if (poly.cy < 20) {
              poly.cy = 20;
              poly.dy = Math.abs(poly.dy);
            } else if (poly.cy > vh - 20) {
              poly.cy = vh - 20;
              poly.dy = -Math.abs(poly.dy);
            }
            poly.rx += poly.sx * dt * speedBoost;
            poly.ry += poly.sy * dt * speedBoost;
            poly.rz += poly.sz * dt * speedBoost;

            const scale = poly.size * (1 + (audioActive ? bAmp * 0.35 + beatPulse * 0.25 : 0));
            const verts = poly.kind === 'cube' ? CUBE_VERTS : OCTA_VERTS;
            const edges = poly.kind === 'cube' ? CUBE_EDGES : OCTA_EDGES;
            const proj = verts.map((v) => {
              const [px, py, pz] = rotatePoint3D(v, poly.rx, poly.ry, poly.rz);
              const persp = 4.2 / (4.2 + pz);
              return [poly.cx + px * scale * persp, poly.cy + py * scale * persp] as const;
            });
            ctx.fillStyle =
              snarePulse > 0.48
                ? pal.highlight
                : pal.copper[(poly.colorIdx + (beatPulse > 0.4 ? 1 : 0)) % pal.copper.length];
            for (const [a, b] of edges) {
              drawPixelLine(ctx, proj[a][0], proj[a][1], proj[b][0], proj[b][1], vw, vh);
            }
            // Inner counter-rotating core pixel wireframe
            const innerProj = verts.map((v) => {
              const [px, py, pz] = rotatePoint3D(v, -poly.rx * 1.4, -poly.ry * 1.2, poly.rz);
              const persp = 4.2 / (4.2 + pz);
              return [
                poly.cx + px * (scale * 0.42) * persp,
                poly.cy + py * (scale * 0.42) * persp,
              ] as const;
            });
            ctx.globalAlpha = 0.55 + bAmp * 0.45;
            ctx.fillStyle = pal.highlight;
            for (const [a, b] of edges) {
              drawPixelLine(ctx, innerProj[a][0], innerProj[a][1], innerProj[b][0], innerProj[b][1], vw, vh);
            }
            ctx.globalAlpha = 1;
          }
          break;
        }

        case 'dither-clouds': {
          const isBright = theme === 'windows-bright' || theme === 'hybrid-cream' || theme === 'hybrid-sage';
          const horizonY = Math.round(vh * 0.68);
          // Stepped Bayer-dithered sky bands
          ctx.fillStyle = pal.skyTop;
          ctx.fillRect(0, 0, vw, vh);
          for (let y = 0; y < vh; y += 2) {
            const t = Math.max(0, Math.min(1, y / Math.max(1, horizonY)));
            const rowFlip = ((y >> 1) & 1) === 0 ? 0 : 2;
            if (t > 0.22 && t < 0.78) {
              ctx.fillStyle = pal.skyMid;
              const density = t < 0.4 ? 4 : 2;
              for (let x = rowFlip; x < vw; x += density) {
                ctx.fillRect(x, y, 2, 1);
              }
              if (t >= 0.56) {
                ctx.fillRect(0, y, vw, 2);
              }
            } else if (t >= 0.78 && y < horizonY + 12) {
              ctx.fillStyle = pal.skyMid;
              ctx.fillRect(0, y, vw, 2);
              ctx.fillStyle = pal.skyHorizon;
              const hMix = Math.max(0, 1 - Math.abs(y - horizonY) / 18);
              if (hMix > 0.45) {
                for (let x = rowFlip; x < vw; x += 4) {
                  ctx.fillRect(x, y, 2, 1);
                }
              }
            } else if (y >= horizonY + 12) {
              ctx.fillStyle = pal.floorBg;
              ctx.fillRect(0, y, vw, 2);
              if (y < horizonY + 26) {
                ctx.fillStyle = pal.skyHorizon;
                ctx.globalAlpha = 0.22 + (audioActive ? smoothBass * 0.14 : 0);
                for (let x = (y & 2) ? 1 : 3; x < vw; x += 4) {
                  ctx.fillRect(x, y, 2, 1);
                }
                ctx.globalAlpha = 1;
              }
            }
          }

          // Soft horizon sun/moon disc with subtle bass glow
          const sunX = Math.round(vw * 0.5);
          const sunY = Math.round(horizonY - 4);
          const sunR = Math.round(18 + (audioActive ? smoothBass * 4 : 0));
          ctx.fillStyle = isBright ? '#fff7ed' : pal.highlight;
          ctx.globalAlpha = isBright ? 0.45 : 0.14 + (audioActive ? smoothBass * 0.08 : 0);
          drawPixelCircleOutline(ctx, sunX, sunY, sunR + 6);
          ctx.globalAlpha = isBright ? 0.75 : 0.24;
          for (let dy = -sunR; dy <= sunR; dy += 2) {
            const halfW = Math.round(Math.sqrt(Math.max(0, sunR * sunR - dy * dy)));
            if (sunY + dy < horizonY + 2) {
              ctx.fillRect(sunX - halfW, sunY + dy, halfW * 2, 1);
            }
          }
          ctx.globalAlpha = 1;

          // Drifting layered Bayer-dithered clouds
          for (const puff of cloudPuffs) {
            puff.x += puff.speed * dt * (1 + (audioActive ? smoothBass * 0.4 : 0));
            if (puff.x - puff.rx > vw + 16) puff.x = -puff.rx - 12;
            const cy = Math.round((puff.y / 180) * vh);
            const cx = Math.round(puff.x);
            const isFront = puff.layer === 1;
            const topColor = isBright
              ? isFront ? '#ffffff' : '#e0f2fe'
              : isFront ? pal.highlight : pal.accent2;
            const bodyColor = isBright
              ? isFront ? '#eff6ff' : '#bfdbfe'
              : isFront ? pal.ditherA : pal.bgAlt;
            ctx.globalAlpha = isBright ? (isFront ? 0.85 : 0.55) : (isFront ? 0.42 : 0.24);
            for (let dy = -puff.ry; dy <= puff.ry; dy += 2) {
              const frac = 1 - (dy * dy) / Math.max(1, puff.ry * puff.ry);
              if (frac <= 0) continue;
              const hw = Math.round(puff.rx * Math.sqrt(frac));
              const py = cy + dy;
              if (py < 0 || py >= horizonY + 4) continue;
              const dither = dy > 2;
              ctx.fillStyle = dy < -puff.ry * 0.25 ? topColor : bodyColor;
              if (!dither) {
                ctx.fillRect(cx - hw, py, hw * 2, 2);
              } else {
                const startX = cx - hw + (((py >> 1) & 1) * 2);
                for (let px = startX; px < cx + hw; px += 4) {
                  ctx.fillRect(px, py, 2, 1);
                }
              }
            }
          }
          ctx.globalAlpha = 1;
          break;
        }

        case 'matrix-rain': {
          const isBright = theme === 'windows-bright' || theme === 'hybrid-cream' || theme === 'hybrid-sage';
          ctx.fillStyle = isBright ? pal.bgAlt : pal.floorBg;
          ctx.fillRect(0, 0, vw, vh);
          const colW = 7;
          const stepY = 5;
          const numCols = Math.min(matrixCols.length, Math.ceil(vw / colW));
          const rainColor = isBright ? pal.accent : theme === 'nord-frost' ? '#88c0d0' : theme === 'hybrid-dark' ? '#f5d76e' : '#34d399';
          const headColor = isBright ? '#0f172a' : '#ecfdf5';

          for (let i = 0; i < numCols; i++) {
            const col = matrixCols[i];
            const bandAmp = audioActive ? (smoothBands[i % BAND_COUNT] ?? 0) : 0;
            col.y += col.speed * dt * (1 + bandAmp * 1.45);
            if (col.y - col.length * stepY > vh + 10) {
              col.y = -Math.random() * 60;
              col.speed = 24 + Math.random() * 44;
              col.length = 6 + Math.floor(Math.random() * 12);
              col.seed = Math.floor(Math.random() * 1000);
            }
            const x = i * colW + 2;
            const headRow = Math.floor(col.y / stepY);
            for (let t = 0; t < col.length; t++) {
              const py = (headRow - t) * stepY;
              if (py < -stepY || py > vh) continue;
              const fade = 1 - t / col.length;
              if (t === 0) {
                ctx.globalAlpha = Math.min(1, 0.85 + bandAmp * 0.25);
                ctx.fillStyle = headColor;
                ctx.fillRect(x, py, 3, 3);
              } else {
                // Minimalist crisp pixel bit glyph alternating per row/seed
                const bit = ((col.seed + headRow - t * 3 + Math.floor(elapsed * 2.5)) & 3);
                ctx.globalAlpha = fade * (isBright ? 0.55 : 0.62 + bandAmp * 0.28);
                ctx.fillStyle = rainColor;
                if (bit === 0) {
                  ctx.fillRect(x, py, 3, 1);
                  ctx.fillRect(x + 1, py + 2, 2, 1);
                } else if (bit === 1) {
                  ctx.fillRect(x, py, 1, 3);
                  ctx.fillRect(x + 2, py, 1, 3);
                } else if (bit === 2) {
                  ctx.fillRect(x + 1, py, 1, 3);
                } else {
                  ctx.fillRect(x, py, 3, 1);
                  ctx.fillRect(x, py + 2, 3, 1);
                }
              }
            }
          }
          ctx.globalAlpha = 1;
          break;
        }

        case 'orbit-rings': {
          const isBright = theme === 'windows-bright' || theme === 'hybrid-cream' || theme === 'hybrid-sage';
          ctx.fillStyle = pal.floorBg;
          ctx.fillRect(0, 0, vw, vh);
          const cx = Math.round(vw * 0.5);
          const cy = Math.round(vh * 0.5);
          const bassBump = audioActive ? smoothBass * 6 : 0;

          // Subtle background star specks
          ctx.fillStyle = pal.stars[0];
          for (let i = 0; i < 36; i++) {
            const sx = (i * 97 + 19) % vw;
            const sy = (i * 61 + 13) % vh;
            ctx.globalAlpha = 0.2 + ((i * 17) % 10) * 0.03;
            ctx.fillRect(sx, sy, 1, 1);
          }
          ctx.globalAlpha = 1;

          // Tilted elliptical orbit rings + orbiting moons
          const rings = [
            { rx: 38 + bassBump * 0.5, ry: 13, speed: 0.48, color: pal.accent2, moonR: 2, phase: 0.4 },
            { rx: 66 + bassBump * 0.8, ry: 22, speed: -0.31, color: pal.gridCross, moonR: 3, phase: 2.1 },
            { rx: 98 + bassBump * 1.1, ry: 32, speed: 0.22, color: pal.accent, moonR: 2, phase: 4.3 },
            { rx: 132 + bassBump * 1.3, ry: 42, speed: -0.14, color: pal.grid, moonR: 2, phase: 1.2 },
          ];
          const tilt = -0.22;
          const cosT = Math.cos(tilt);
          const sinT = Math.sin(tilt);

          // Draw back halves of rings
          for (const r of rings) {
            ctx.fillStyle = r.color;
            ctx.globalAlpha = isBright ? 0.48 : 0.42;
            const steps = Math.max(48, Math.round(r.rx * 2.2));
            for (let s = 0; s < steps; s++) {
              const a = Math.PI + (s / steps) * Math.PI;
              const ex = Math.cos(a) * r.rx;
              const ey = Math.sin(a) * r.ry;
              const px = Math.round(cx + ex * cosT - ey * sinT);
              const py = Math.round(cy + ex * sinT + ey * cosT);
              ctx.fillRect(px, py, 1, 1);
            }
          }

          // Central pixel planet with shading band
          const planetR = Math.round(16 + (audioActive ? smoothBass * 2.5 : 0));
          for (let dy = -planetR; dy <= planetR; dy++) {
            const hw = Math.round(Math.sqrt(Math.max(0, planetR * planetR - dy * dy)));
            const row = cy + dy;
            ctx.globalAlpha = 1;
            ctx.fillStyle = dy < -4 ? pal.accent2 : dy < 6 ? pal.accent : pal.bgAlt;
            ctx.fillRect(cx - hw, row, hw * 2, 1);
            if (dy < 0) {
              ctx.fillStyle = pal.highlight;
              ctx.globalAlpha = 0.22;
              ctx.fillRect(cx - hw, row, Math.max(2, Math.round(hw * 0.65)), 1);
            }
          }
          ctx.globalAlpha = 1;

          // Front halves of rings + orbiting moons
          for (const r of rings) {
            ctx.fillStyle = r.color;
            ctx.globalAlpha = isBright ? 0.72 : 0.68;
            const steps = Math.max(48, Math.round(r.rx * 2.2));
            for (let s = 0; s < steps; s++) {
              const a = (s / steps) * Math.PI;
              const ex = Math.cos(a) * r.rx;
              const ey = Math.sin(a) * r.ry;
              const px = Math.round(cx + ex * cosT - ey * sinT);
              const py = Math.round(cy + ex * sinT + ey * cosT);
              ctx.fillRect(px, py, 1, 1);
            }
            const ma = elapsed * r.speed * speedBoost + r.phase;
            const mx0 = Math.cos(ma) * r.rx;
            const my0 = Math.sin(ma) * r.ry;
            const mx = Math.round(cx + mx0 * cosT - my0 * sinT);
            const my = Math.round(cy + mx0 * sinT + my0 * cosT);
            ctx.globalAlpha = 1;
            ctx.fillStyle = pal.highlight;
            ctx.fillRect(mx - r.moonR, my - r.moonR, r.moonR * 2, r.moonR * 2);
            ctx.fillStyle = r.color;
            ctx.fillRect(mx - r.moonR, my, r.moonR * 2, r.moonR);
          }
          ctx.globalAlpha = 1;
          break;
        }

        case 'radar-sweep': {
          const isBright = theme === 'windows-bright' || theme === 'hybrid-cream' || theme === 'hybrid-sage';
          const bg = isBright ? pal.bgAlt : '#061310';
          const phosphor = isBright ? pal.accent : theme === 'nord-frost' ? '#88c0d0' : theme === 'hybrid-dark' ? '#f5d76e' : '#34d399';
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, vw, vh);

          const cx = Math.round(vw * 0.5);
          const cy = Math.round(vh * 0.5);
          const maxR = Math.round(Math.min(vw, vh) * 0.44);

          // Crosshair axes
          ctx.fillStyle = phosphor;
          ctx.globalAlpha = 0.16;
          ctx.fillRect(cx - maxR, cy, maxR * 2, 1);
          ctx.fillRect(cx, cy - maxR, 1, maxR * 2);

          // Concentric range rings
          for (let ri = 1; ri <= 4; ri++) {
            ctx.globalAlpha = ri === 4 ? 0.38 : 0.2;
            drawPixelCircleOutline(ctx, cx, cy, Math.round((maxR * ri) / 4));
          }

          // Advance sweep angle
          const prevAngle = radarAngle;
          radarAngle = (radarAngle + dt * (0.95 + (audioActive ? smoothBass * 0.55 : 0))) % (Math.PI * 2);

          // Fading sweep trail wedge (drawn with crisp radial lines)
          const trailSteps = 18;
          for (let s = 0; s < trailSteps; s++) {
            const frac = s / trailSteps;
            const a = radarAngle - frac * 0.65;
            ctx.globalAlpha = (1 - frac) * (1 - frac) * (isBright ? 0.24 : 0.28);
            ctx.fillStyle = phosphor;
            drawPixelLine(
              ctx,
              cx,
              cy,
              cx + Math.cos(a) * maxR,
              cy + Math.sin(a) * maxR,
              vw,
              vh
            );
          }
          // Bright leading beam
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = isBright ? '#0f172a' : '#ecfdf5';
          drawPixelLine(
            ctx,
            cx,
            cy,
            cx + Math.cos(radarAngle) * maxR,
            cy + Math.sin(radarAngle) * maxR,
            vw,
            vh
          );

          // Spawn extra blips on audio beat
          radarBlipCooldown = Math.max(0, radarBlipCooldown - dt);
          if (audioActive && beatPulse > 0.45 && radarBlipCooldown <= 0 && radarBlips.length < 12) {
            radarBlips.push({
              angle: radarAngle,
              dist: 0.2 + Math.random() * 0.72,
              life: 1.0,
              maxLife: 1.0,
            });
            radarBlipCooldown = 0.28;
          }

          // Update & draw blips (re-ping when sweep crosses their angle)
          for (let i = radarBlips.length - 1; i >= 0; i--) {
            const b = radarBlips[i];
            const crossed =
              radarAngle >= prevAngle
                ? b.angle >= prevAngle && b.angle <= radarAngle
                : b.angle >= prevAngle || b.angle <= radarAngle;
            if (crossed) {
              b.life = 1.0;
            } else {
              b.life -= dt * 0.22;
            }
            if (b.life <= 0) {
              if (radarBlips.length > 4) {
                radarBlips.splice(i, 1);
                continue;
              } else {
                b.life = 0.05;
              }
            }
            const bx = Math.round(cx + Math.cos(b.angle) * (b.dist * maxR));
            const by = Math.round(cy + Math.sin(b.angle) * (b.dist * maxR));
            ctx.globalAlpha = Math.max(0, b.life);
            ctx.fillStyle = phosphor;
            ctx.fillRect(bx - 1, by - 1, 3, 3);
            if (b.life > 0.65) {
              ctx.globalAlpha = (b.life - 0.65) * 2.2;
              drawPixelCircleOutline(ctx, bx, by, Math.round(3 + (1 - b.life) * 14));
            }
          }

          // Center hub dot
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = phosphor;
          ctx.fillRect(cx - 1, cy - 1, 3, 3);
          ctx.globalAlpha = 1;
          break;
        }

        case 'custom-image': {
          // Transparent canvas so the full-bleed custom uploaded/painted image underneath shows through
          ctx.clearRect(0, 0, vw, vh);
          break;
        }
      }

      // Render beat shockwave rings
      for (let i = shockRings.length - 1; i >= 0; i--) {
        const ring = shockRings[i];
        ring.r += dt * (wallpaper === 'color-orbs' ? 92 : 115);
        ring.alpha -= dt * 1.15;
        if (ring.alpha <= 0 || ring.r >= ring.maxR) {
          shockRings.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = ring.alpha;
        ctx.fillStyle = ring.color;
        drawPixelCircleOutline(ctx, ring.cx, ring.cy, ring.r);
      }
      ctx.globalAlpha = 1;

      if (wallpaper !== 'parallax-stars' || showStars) {
        const starMaxY =
          wallpaper === 'pulsar-horizon' ? Math.floor(vh * 0.58) : undefined;
        renderStars(dt, pal, speedBoost, audioActive, starMaxY);
      }

      // Subtle screen-wide snare flash sheen (never garish, just tactile hardware energy)
      if (wallpaper !== 'custom-image' && audioActive && snarePulse > 0.35 && smoothLevel > 0.25) {
        ctx.globalAlpha = Math.min(0.08, snarePulse * 0.08);
        ctx.fillStyle = pal.highlight;
        ctx.fillRect(0, 0, vw, vh);
        ctx.globalAlpha = 1;
      }
    };

    drawFrame(0);
    if (prefersReduced) {
      return () => {
        ro.disconnect();
      };
    }

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const delta = now - lastTime;
      if (!isSmoothNative && delta < TARGET_STEP_MS) return;
      const dt = Math.min(0.05, Math.max(0.0001, delta / 1000));
      lastTime = now;
      elapsed += dt;
      drawFrame(dt);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      if (attachPointer) {
        window.removeEventListener('pointermove', handlePointerMove);
        document.removeEventListener('pointerleave', handlePointerLeave);
        window.removeEventListener('blur', handlePointerLeave);
      }
    };
  }, [wallpaper, theme, starsEnabled, audioReactive, parallaxDirection]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`${wallpaper === 'color-orbs' ? '' : 'pixelated '}pointer-events-none absolute inset-0 z-0 h-full w-full block`}
    />
  );
}
