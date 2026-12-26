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

interface PixelBoingOrb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  spin: number;
  c1: string;
  c2: string;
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
const POLY_COUNT = 9;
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

    let vw = VIRTUAL_W;
    let vh = Math.max(
      180,
      Math.round((VIRTUAL_W * desktop.clientHeight) / Math.max(1, desktop.clientWidth))
    );

    const syncDims = () => {
      const cw = Math.max(320, desktop.clientWidth);
      const ch = Math.max(200, desktop.clientHeight);
      vw = VIRTUAL_W;
      vh = Math.max(180, Math.min(360, Math.round((VIRTUAL_W * ch) / cw)));
      if (canvas.width !== vw || canvas.height !== vh) {
        canvas.width = vw;
        canvas.height = vh;
      }
      ctx.imageSmoothingEnabled = false;
    };
    syncDims();

    const showStars = starsEnabled || wallpaper === 'parallax-stars';
    const stars: PixelStar[] = Array.from({ length: STAR_COUNT }, (_, i) => {
      const layer = (i % 4) as 0 | 1 | 2 | 3;
      return {
        x: (i * 47 + layer * 29) % vw,
        y: (i * 73 + layer * 17) % vh,
        wx: (((i * 61) % 100) / 100 - 0.5) * vw * 1.4,
        wy: (((i * 89) % 100) / 100 - 0.5) * vh * 1.4,
        z: 36 + ((i * 37) % 240),
        pz: 36 + ((i * 37) % 240),
        layer,
        twinkle: i * 0.7,
        colorIdx: i % 4,
      };
    });

    const polys: PixelPoly[] = Array.from({ length: POLY_COUNT }, (_, i) => ({
      cx: 40 + ((i * 97) % Math.max(100, vw - 80)),
      cy: 30 + ((i * 61) % Math.max(80, vh - 60)),
      size: 10 + (i % 3) * 5,
      rx: i * 0.6,
      ry: i * 0.9,
      rz: i * 0.4,
      sx: (i % 2 === 0 ? 1 : -1) * (0.45 + (i % 3) * 0.2),
      sy: 0.5 + (i % 4) * 0.18,
      sz: (i % 3 === 0 ? -1 : 1) * 0.35,
      dx: (i % 2 === 0 ? 1 : -1) * (6 + (i % 3) * 3),
      dy: (i % 3 === 0 ? -1 : 1) * (4 + (i % 2) * 3),
      kind: i % 2 === 0 ? 'cube' : 'octa',
      colorIdx: i % 6,
    }));

    const orbs: PixelBoingOrb[] = [
      { x: 78, y: 66, vx: 19, vy: 14, r: 17, spin: 0, c1: '#ffffff', c2: '#d9264b' },
      { x: 210, y: 112, vx: -15, vy: 17, r: 12, spin: 1.4, c1: '#f8fafc', c2: '#2052a8' },
      { x: 294, y: 58, vx: 12, vy: -15, r: 10, spin: 2.2, c1: '#fef3c7', c2: '#d95d11' },
    ];

    const mountainHeights = Array.from({ length: 64 }, (_, i) => {
      const ridge =
        Math.sin(i * 0.38) * 10 +
        Math.cos(i * 0.93) * 6 +
        Math.sin(i * 1.7 + 0.5) * 3;
      return Math.max(3, Math.round(12 + ridge));
    });

    const shockRings: ShockRing[] = [];

    const ro = new ResizeObserver(syncDims);
    ro.observe(desktop);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let smoothBass = 0;
    let smoothMid = 0;
    let smoothHigh = 0;
    let smoothLevel = 0;
    let beatPulse = 0;
    let snarePulse = 0;
    const smoothBands = new Array<number>(BAND_COUNT).fill(0);
    let checkerCache: { a: string; b: string; pattern: CanvasPattern | null } | null = null;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const smoothFollow = (cur: number, target: number, dt: number, attack: number, release: number) => {
      const rate = target > cur ? attack : release;
      return cur + (target - cur) * Math.min(1, dt * rate);
    };

    const renderStars = (dt: number, pal: ThemePixelPalette, speedBoost: number, audioActive: boolean) => {
      if (!showStars) return;
      const isWarp = parallaxDirRef.current === 'warp';
      const cx = vw * 0.5;
      const cy = vh * 0.5;

      const starPalette = wallpaper === 'pulsar-horizon' ? PULSAR_STAR_PALETTE : pal.stars;
      const starHighlight = wallpaper === 'pulsar-horizon' ? '#ffffff' : pal.highlight;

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
          if (sx < 0 || sx >= vw || sy < 0 || sy >= vh) continue;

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
          const planeSpeed = (6 + s.layer * 9) * speedBoost;
          s.x -= dt * planeSpeed;
          if (s.x < 0) {
            s.x += vw;
            s.y = (s.y + 37) % vh;
          }
          if (Math.sin(s.twinkle) < -0.78 && s.layer === 0) continue;
          const px = Math.floor(s.x);
          const py = Math.floor(s.y);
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

      if (beat && audioActive && (wallpaper === 'dots-soft' || wallpaper === 'color-orbs' || wallpaper === 'pixel-grid')) {
        shockRings.push({
          cx: wallpaper === 'color-orbs' ? Math.round(orbs[0].x) : vw >> 1,
          cy: wallpaper === 'color-orbs' ? Math.round(orbs[0].y) : vh >> 1,
          r: wallpaper === 'color-orbs' ? orbs[0].r + 2 : 8,
          maxR: wallpaper === 'color-orbs' ? 56 : Math.round(vw * 0.42),
          alpha: 0.78,
          color: snarePulse > 0.35 ? pal.accent2 : pal.accent,
        });
        if (shockRings.length > 6) shockRings.shift();
      }

      switch (wallpaper) {
        case 'workbench-blue': {
          drawBayerBand(ctx, vw, 0, vh, pal.ditherA, pal.ditherB, 1);
          // Crisp 16-bit architectural border ticks & horizon accent
          drawBayerBand(ctx, vw, vh - 24, 24, pal.ditherB, pal.skyTop, 2);
          ctx.fillStyle = pal.grid;
          for (let x = 0; x < vw; x += 32) {
            ctx.fillRect(x, 0, 1, vh);
          }
          ctx.fillStyle = pal.accent;
          ctx.globalAlpha = 0.28 + beatPulse * 0.45;
          ctx.fillRect(0, vh - 24, vw, 1);
          ctx.globalAlpha = 1;
          if (audioActive) {
            drawAudioSpectrumStrip(ctx, vw, vh, smoothBands, pal, 42, 16);
          }
          break;
        }

        case 'pixel-grid': {
          ctx.fillStyle = pal.bg;
          ctx.fillRect(0, 0, vw, vh);
          // Soft bottom depth band
          drawBayerBand(ctx, vw, Math.floor(vh * 0.72), Math.ceil(vh * 0.28), pal.bg, pal.bgAlt, 2);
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
          if (audioActive) {
            drawAudioSpectrumStrip(ctx, vw, vh, smoothBands, pal, 48, 16);
          }
          break;
        }

        case 'dots-soft': {
          ctx.fillStyle = pal.bg;
          ctx.fillRect(0, 0, vw, vh);
          const cx = vw * 0.5;
          const cy = vh * 0.5;
          const waveR = ((elapsed * 95) % (vw * 0.65));
          for (let y = 8; y < vh; y += 12) {
            const rowShift = ((y / 12) | 0) % 2 === 0 ? 0 : 6;
            for (let x = 6 + rowShift; x < vw; x += 12) {
              let sz = 1;
              let col = pal.gridCross;
              let alpha = 0.48;
              if (audioActive) {
                const d = Math.hypot(x - cx, y - cy);
                const bandIdx = Math.min(BAND_COUNT - 1, Math.floor((d / (vw * 0.55)) * BAND_COUNT));
                const bAmp = smoothBands[bandIdx] ?? 0;
                const ringHit = Math.max(0, 1 - Math.abs(d - waveR) / 22) * (smoothBass + beatPulse);
                const energy = bAmp * 0.9 + ringHit * 0.7;
                if (energy > 0.48) {
                  sz = energy > 0.85 ? 3 : 2;
                  col = energy > 0.78 ? pal.accent2 : pal.accent;
                  alpha = Math.min(1, 0.55 + energy * 0.45);
                } else {
                  alpha = 0.35 + energy * 0.4;
                }
              }
              ctx.globalAlpha = alpha;
              ctx.fillStyle = col;
              ctx.fillRect(x - (sz >> 1), y - (sz >> 1), sz, sz);
            }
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

          // 3 layered 1px-crisp pixel waves sculpted by the 16 FFT bands, each casting a stepped shadow
          const waves = [
            { base: 0.49, amp: 11, freq: 0.032, spd: 1.05, col: pal.ditherA, crest: pal.accent2, gain: 22, shadowH: 6 },
            { base: 0.64, amp: 12, freq: 0.026, spd: -0.85, col: pal.bgAlt, crest: pal.accent, gain: 18, shadowH: 7 },
            { base: 0.79, amp: 8, freq: 0.042, spd: 1.35, col: pal.skyTop, crest: pal.highlight, gain: 12, shadowH: 7 },
          ];
          const shadowAlphas = [0.58, 0.44, 0.34, 0.25, 0.18, 0.12, 0.08];

          for (let wi = 0; wi < waves.length; wi++) {
            const wv = waves[wi];
            const crestColor = snarePulse > 0.48 && wi === 0 ? pal.highlight : wv.crest;

            for (let x = 0; x < vw; x += 1) {
              const norm = Math.abs(x / vw - 0.5) * 2;
              const bIdx = Math.min(BAND_COUNT - 1, Math.floor(norm * BAND_COUNT));
              const bAmp = audioActive ? smoothBands[bIdx] ?? 0 : 0;
              const wy = Math.round(
                vh * wv.base +
                  Math.sin(x * wv.freq + elapsed * wv.spd) * (wv.amp + smoothMid * 8) +
                  Math.cos(x * wv.freq * 0.5 - elapsed * 0.6) * 4 -
                  bAmp * wv.gain
              );
              const crestH = bAmp > 0.45 ? 2 : 1;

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

          // Deep cosmic navy-black sky (clean cool Bayer dither near horizon)
          ctx.fillStyle = '#030712';
          ctx.fillRect(0, 0, vw, horizon);
          drawBayerBand(
            ctx,
            vw,
            Math.floor(horizon * 0.45),
            Math.ceil(horizon * 0.35),
            '#030712',
            '#071122',
            2
          );
          drawBayerBand(
            ctx,
            vw,
            Math.floor(horizon * 0.8),
            Math.ceil(horizon * 0.2),
            '#071122',
            '#0c1a30',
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

          // Deep dark floor & crisp scrolling perspective grid lines
          ctx.fillStyle = '#03060f';
          ctx.fillRect(0, horizon, vw, vh - horizon);
          ctx.fillStyle = mixRgb(PULSAR_ICE_PALE, PULSAR_WHITE, lum);
          ctx.fillRect(0, horizon, vw, 1);

          const scroll = (elapsed * (0.95 + smoothBass * 1.9 + beatPulse * 1.1)) % 1;
          for (let row = 0; row < 11; row++) {
            const t = (row + scroll) / 11;
            const y = horizon + Math.floor(t * t * (vh - horizon));
            ctx.globalAlpha = 0.28 + t * 0.72;
            ctx.fillStyle = t > 0.55 || beatPulse > 0.4 ? '#ffffff' : '#e2e8f0';
            ctx.fillRect(0, y, vw, 1);
          }
          ctx.globalAlpha = 0.78;
          ctx.fillStyle = beatPulse > 0.45 ? '#ffffff' : '#e2e8f0';
          for (let col = -10; col <= 10; col++) {
            drawPixelLine(ctx, starCx + col * 18, horizon, starCx + col * 58, vh - 1, vw, vh);
          }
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
          ctx.fillStyle = pal.skyTop;
          ctx.fillRect(0, 0, vw, vh);
          ctx.fillStyle = pal.grid;
          for (let x = 0; x < vw; x += 24) ctx.fillRect(x, 0, 1, vh);
          for (let y = 0; y < vh; y += 24) ctx.fillRect(0, y, vw, 1);

          for (const orb of orbs) {
            const spd = 1 + smoothBass * 0.9 + beatPulse * 0.7;
            orb.x += orb.vx * dt * spd;
            orb.y += orb.vy * dt * spd;
            orb.spin += dt * (2.4 + smoothMid * 4);
            if (orb.x - orb.r < 6) {
              orb.x = 6 + orb.r;
              orb.vx = Math.abs(orb.vx);
            } else if (orb.x + orb.r > vw - 6) {
              orb.x = vw - 6 - orb.r;
              orb.vx = -Math.abs(orb.vx);
            }
            if (orb.y - orb.r < 6) {
              orb.y = 6 + orb.r;
              orb.vy = Math.abs(orb.vy);
            } else if (orb.y + orb.r > vh - 6) {
              orb.y = vh - 6 - orb.r;
              orb.vy = -Math.abs(orb.vy);
            }

            const cx = Math.round(orb.x);
            const cy = Math.round(orb.y);
            const r = Math.round(orb.r + (audioActive ? beatPulse * 3 + smoothBass * 2 : 0));

            // Pixel drop shadow
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            for (let dy = -r; dy <= r; dy++) {
              const hw = Math.floor(Math.sqrt(r * r - dy * dy));
              ctx.fillRect(cx + 4 - hw, cy + 5 + dy, hw * 2, 1);
            }
            // Checkered Amiga Boing sphere + specular highlight
            for (let dy = -r; dy <= r; dy++) {
              const hw = Math.floor(Math.sqrt(r * r - dy * dy));
              for (let dx = -hw; dx <= hw; dx++) {
                const u = Math.floor((dx + orb.spin * 6) / 5);
                const v = Math.floor(dy / 5);
                const shade = dx + dy > r * 0.58;
                const glint = dx < -r * 0.25 && dy < -r * 0.25 && dx + dy > -r * 0.95;
                const isC1 = ((u + v) & 1) === 0;
                ctx.fillStyle = glint
                  ? '#ffffff'
                  : shade
                    ? '#111827'
                    : isC1
                      ? orb.c1
                      : orb.c2;
                ctx.fillRect(cx + dx, cy + dy, 1, 1);
              }
            }
          }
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
      }

      // Render beat shockwave rings
      for (let i = shockRings.length - 1; i >= 0; i--) {
        const ring = shockRings[i];
        ring.r += dt * (wallpaper === 'color-orbs' ? 58 : 115);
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
        renderStars(dt, pal, speedBoost, audioActive);
      }

      // Subtle screen-wide snare flash sheen (never garish, just tactile hardware energy)
      if (audioActive && snarePulse > 0.35 && smoothLevel > 0.25) {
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
      if (delta < TARGET_STEP_MS) return;
      const dt = Math.min(0.08, delta / 1000);
      lastTime = now;
      elapsed += dt;
      drawFrame(dt);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [wallpaper, theme, starsEnabled, audioReactive, parallaxDirection]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pixelated pointer-events-none absolute inset-0 z-0 h-full w-full block"
    />
  );
}
