import { useEffect, useRef } from 'react';
import type { RadioAudioTelemetry } from '../../os/hooks/useRadioPlayer';

export type ScreensaverMode = 'logo' | 'starfield' | 'copper';
export type ScreensaverTimeoutSec = 60 | 120 | 180 | 240 | 300;

export const SCREENSAVER_TIMEOUT_OPTIONS: readonly { value: ScreensaverTimeoutSec; label: string }[] = [
  { value: 60, label: '60 s' },
  { value: 120, label: '2 min' },
  { value: 180, label: '3 min' },
  { value: 240, label: '4 min' },
  { value: 300, label: '5 min' },
];

export const SCREENSAVER_MODE_OPTIONS: readonly { value: ScreensaverMode; label: string }[] = [
  { value: 'logo', label: 'PULSAR Logo' },
  { value: 'starfield', label: 'Warp Stars' },
  { value: 'copper', label: 'Copper Bars' },
];

interface RetroScreensaverProps {
  active: boolean;
  mode: ScreensaverMode;
  getAudioTelemetry?: () => RadioAudioTelemetry;
  onDismiss: () => void;
}

const BOUNCE_COLORS = ['#53b0ff', '#f59e0b', '#22c55e', '#f43f5e', '#a78bfa', '#38bdf8'];
const COPPER_PAL = ['#0f172a', '#1d4ed8', '#38bdf8', '#7c3aed', '#f472b6', '#fde047'];
const FIREWORK_PALETTES = [
  { main: '#38bdf8', tip: '#e0f2fe', inner: '#f472b6' }, // Cyan / Pink
  { main: '#fbbf24', tip: '#fef9c3', inner: '#fb923c' }, // Gold / Orange
  { main: '#f43f5e', tip: '#ffe4e6', inner: '#38bdf8' }, // Rose / Ice
  { main: '#34d399', tip: '#d1fae5', inner: '#fde047' }, // Emerald / Gold
  { main: '#a78bfa', tip: '#ede9fe', inner: '#f472b6' }, // Violet / Rose
  { main: '#fb923c', tip: '#ffedd5', inner: '#a78bfa' }, // Coral / Violet
] as const;

interface FireworkRocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  palIdx: number;
  style: 0 | 1 | 2;
  trail: { x: number; y: number }[];
}

interface FireworkSpark {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  tipColor: string;
  gravity: number;
  drag: number;
  twinkle: boolean;
}

interface FireworkFlash {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
}

export function RetroScreensaver({
  active,
  mode,
  getAudioTelemetry,
  onDismiss,
}: RetroScreensaverProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const telemetryRef = useRef(getAudioTelemetry);
  telemetryRef.current = getAudioTelemetry;
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (!active) return;

    const armedAt = performance.now() + 350;
    let lastPtrX: number | null = null;
    let lastPtrY: number | null = null;

    const dismiss = (e?: Event) => {
      if (performance.now() < armedAt) return;
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      onDismissRef.current();
    };

    const handleMove = (e: PointerEvent) => {
      if (performance.now() < armedAt) {
        lastPtrX = e.clientX;
        lastPtrY = e.clientY;
        return;
      }
      if (lastPtrX === null || lastPtrY === null) {
        lastPtrX = e.clientX;
        lastPtrY = e.clientY;
        return;
      }
      if (Math.hypot(e.clientX - lastPtrX, e.clientY - lastPtrY) > 10) {
        dismiss(e);
      }
    };

    const handleInstant = (e: Event) => dismiss(e);

    window.addEventListener('pointermove', handleMove, true);
    window.addEventListener('pointerdown', handleInstant, true);
    window.addEventListener('keydown', handleInstant, true);
    window.addEventListener('wheel', handleInstant, { capture: true, passive: false });
    window.addEventListener('touchstart', handleInstant, { capture: true, passive: false });

    return () => {
      window.removeEventListener('pointermove', handleMove, true);
      window.removeEventListener('pointerdown', handleInstant, true);
      window.removeEventListener('keydown', handleInstant, true);
      window.removeEventListener('wheel', handleInstant, true);
      window.removeEventListener('touchstart', handleInstant, true);
    };
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const VW = 480;
    let VH = Math.max(240, Math.round((VW * window.innerHeight) / Math.max(1, window.innerWidth)));

    const resize = () => {
      VH = Math.max(240, Math.min(480, Math.round((VW * window.innerHeight) / Math.max(1, window.innerWidth))));
      canvas.width = VW;
      canvas.height = VH;
      ctx.imageSmoothingEnabled = false;
    };
    resize();
    window.addEventListener('resize', resize);

    // Logo state
    let lx = VW * 0.28;
    let ly = VH * 0.34;
    let lvx = 54;
    let lvy = 39;
    let colorIdx = 0;
    const boxW = 148;
    const boxH = 44;

    // Logo fireworks state (true random faint sky stars + rising shells + bursts)
    const skyStars = Array.from({ length: 24 }, () => ({
      x: Math.floor(Math.random() * VW),
      y: Math.floor(Math.random() * VH),
      phase: Math.random() * Math.PI * 2,
      speed: 1.2 + Math.random() * 2.2,
    }));
    const rockets: FireworkRocket[] = [];
    const sparks: FireworkSpark[] = [];
    const flashes: FireworkFlash[] = [];
    let nextLaunchTimer = 0.15;
    let lastPalIdx = Math.floor(Math.random() * FIREWORK_PALETTES.length);
    let beatLaunchCooldown = 0;

    const launchFirework = () => {
      if (rockets.length + flashes.length >= 5) return;
      lastPalIdx = (lastPalIdx + 1 + Math.floor(Math.random() * 2)) % FIREWORK_PALETTES.length;
      const startX = VW * (0.14 + Math.random() * 0.72);
      const targetY = VH * (0.16 + Math.random() * 0.36);
      const riseDist = VH + 4 - targetY;
      const gravity = 120;
      const vy = -Math.sqrt(2 * gravity * riseDist) * (0.94 + Math.random() * 0.12);
      rockets.push({
        x: startX,
        y: VH + 2,
        vx: (Math.random() - 0.5) * 44,
        vy,
        targetY,
        palIdx: lastPalIdx,
        style: Math.floor(Math.random() * 3) as 0 | 1 | 2,
        trail: [],
      });
    };

    const detonateRocket = (r: FireworkRocket) => {
      const pal = FIREWORK_PALETTES[r.palIdx];
      flashes.push({
        x: r.x,
        y: r.y,
        life: 0.22,
        maxLife: 0.22,
        color: pal.main,
      });

      const spawnRing = (
        count: number,
        minSpd: number,
        maxSpd: number,
        color: string,
        tipColor: string,
        grav: number,
        drag: number,
        minLife: number,
        maxLife: number,
        twinkle: boolean
      ) => {
        const angleOffset = Math.random() * Math.PI * 2;
        for (let i = 0; i < count; i++) {
          const angle = angleOffset + (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.16;
          const spd = minSpd + Math.random() * (maxSpd - minSpd);
          const life = minLife + Math.random() * (maxLife - minLife);
          sparks.push({
            x: r.x,
            y: r.y,
            px: r.x,
            py: r.y,
            vx: Math.cos(angle) * spd,
            vy: Math.sin(angle) * spd,
            life,
            maxLife: life,
            color,
            tipColor,
            gravity: grav,
            drag,
            twinkle,
          });
        }
      };

      if (r.style === 0) {
        // Peony burst with bright inner scatter
        spawnRing(30, 42, 76, pal.main, pal.tip, 44, 1.55, 0.9, 1.45, true);
        spawnRing(12, 16, 36, pal.tip, '#ffffff', 38, 1.4, 0.55, 0.9, false);
      } else if (r.style === 1) {
        // Double contrasting ring
        spawnRing(26, 62, 74, pal.main, pal.tip, 36, 1.65, 1.0, 1.5, true);
        spawnRing(16, 28, 36, pal.inner, '#ffffff', 34, 1.5, 0.85, 1.25, false);
      } else {
        // Drooping willow cascade
        spawnRing(32, 34, 68, pal.main, '#fef9c3', 66, 1.25, 1.25, 1.9, true);
      }
    };

    // Starfield state
    const stars = Array.from({ length: 140 }, (_, i) => ({
      x: (((i * 67) % 100) / 100 - 0.5) * VW * 1.6,
      y: (((i * 89) % 100) / 100 - 0.5) * VH * 1.6,
      z: 20 + ((i * 29) % 260),
      pz: 20 + ((i * 29) % 260),
      col: BOUNCE_COLORS[i % BOUNCE_COLORS.length],
    }));

    let rafId = 0;
    let last = performance.now();
    let elapsed = 0;
    let smoothBass = 0;
    let beatPulse = 0;

    const drawPixelLine = (x0: number, y0: number, x1: number, y1: number) => {
      let ix0 = Math.round(x0);
      let iy0 = Math.round(y0);
      const ix1 = Math.round(x1);
      const iy1 = Math.round(y1);
      const dx = Math.abs(ix1 - ix0);
      const dy = Math.abs(iy1 - iy0);
      const sx = ix0 < ix1 ? 1 : -1;
      const sy = iy0 < iy1 ? 1 : -1;
      let err = dx - dy;
      for (let s = 0; s < 240; s++) {
        if (ix0 >= 0 && ix0 < VW && iy0 >= 0 && iy0 < VH) {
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
    };

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      elapsed += dt;

      let bass = 0;
      let beat = 0;
      if (telemetryRef.current) {
        const t = telemetryRef.current();
        if (t.active) {
          bass = t.bass;
          beat = t.beat ? 1 : 0;
        }
      }
      smoothBass += (bass - smoothBass) * Math.min(1, dt * 12);
      beatPulse = Math.max(beat, beatPulse - dt * 3.4);

      if (mode === 'starfield') {
        ctx.fillStyle = '#02040a';
        ctx.fillRect(0, 0, VW, VH);
        const cx = VW * 0.5;
        const cy = VH * 0.5;
        const spd = 76 + smoothBass * 120 + beatPulse * 95;
        for (const s of stars) {
          s.pz = s.z;
          s.z -= dt * spd;
          if (s.z <= 4) {
            s.z = 260;
            s.pz = 260;
            s.x = (Math.random() - 0.5) * VW * 1.6;
            s.y = (Math.random() - 0.5) * VH * 1.6;
          }
          const sx = cx + (s.x / s.z) * 165;
          const sy = cy + (s.y / s.z) * 165;
          const psx = cx + (s.x / (s.pz + beatPulse * 10)) * 165;
          const psy = cy + (s.y / (s.pz + beatPulse * 10)) * 165;
          if (sx < 0 || sx >= VW || sy < 0 || sy >= VH) continue;
          ctx.globalAlpha = Math.min(1, 0.25 + (1 - s.z / 260) * 0.85);
          ctx.fillStyle = s.z < 90 ? '#ffffff' : s.col;
          drawPixelLine(psx, psy, sx, sy);
          if (s.z < 85) ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
        }
        ctx.globalAlpha = 1;
      } else if (mode === 'copper') {
        ctx.fillStyle = '#04060c';
        ctx.fillRect(0, 0, VW, VH);
        for (let b = 0; b < 6; b++) {
          const cy = Math.round(
            VH * 0.5 + Math.sin(elapsed * 1.15 + b * 1.05) * (VH * 0.36 + smoothBass * 16)
          );
          const bh = 22 + Math.round(beatPulse * 10 + smoothBass * 12);
          const top = cy - (bh >> 1);
          const c1 = COPPER_PAL[b % COPPER_PAL.length];
          const c2 = COPPER_PAL[(b + 1) % COPPER_PAL.length];
          ctx.fillStyle = c1;
          ctx.fillRect(0, top, VW, bh);
          ctx.fillStyle = c2;
          ctx.fillRect(0, top + Math.floor(bh * 0.35), VW, Math.max(3, Math.floor(bh * 0.3)));
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(0, top + Math.floor(bh * 0.46), VW, 2);
          // Dither edge rows
          ctx.fillStyle = '#04060c';
          for (let x = 0; x < VW; x += 2) {
            ctx.fillRect(x, top, 1, 1);
            ctx.fillRect(x + 1, top + bh - 1, 1, 1);
          }
        }
      } else {
        // Bouncing PULSAR 16 Logo over animated pixel fireworks night sky
        ctx.fillStyle = '#02040a';
        ctx.fillRect(0, 0, VW, VH);

        // Soft twinkling distant random stars (no grid/diagonal pattern)
        for (const st of skyStars) {
          const tw = 0.22 + 0.35 * (0.5 + 0.5 * Math.sin(elapsed * st.speed + st.phase));
          ctx.globalAlpha = tw;
          ctx.fillStyle = tw > 0.48 ? '#cbd5e1' : '#64748b';
          ctx.fillRect(st.x, st.y, 1, 1);
        }
        ctx.globalAlpha = 1;

        // Schedule alternating firework launches (also nudged by audio beats)
        nextLaunchTimer -= dt;
        beatLaunchCooldown = Math.max(0, beatLaunchCooldown - dt);
        if (nextLaunchTimer <= 0) {
          launchFirework();
          nextLaunchTimer = 0.65 + Math.random() * 0.7;
        } else if (beat > 0 && beatLaunchCooldown <= 0 && rockets.length < 3) {
          launchFirework();
          beatLaunchCooldown = 0.45;
        }

        // Update & draw rising rockets
        for (let i = rockets.length - 1; i >= 0; i--) {
          const r = rockets[i];
          r.trail.push({ x: r.x, y: r.y });
          if (r.trail.length > 7) r.trail.shift();
          r.vy += 120 * dt;
          r.x += r.vx * dt;
          r.y += r.vy * dt;

          for (let t = 0; t < r.trail.length; t++) {
            const p = r.trail[t];
            ctx.globalAlpha = ((t + 1) / r.trail.length) * 0.65;
            ctx.fillStyle = t >= r.trail.length - 2 ? '#fef08a' : '#f97316';
            ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
          }
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(r.x), Math.round(r.y), 2, 2);

          if (r.y <= r.targetY || r.vy >= -14) {
            detonateRocket(r);
            rockets.splice(i, 1);
          }
        }

        // Update & draw brief explosion core flashes
        for (let i = flashes.length - 1; i >= 0; i--) {
          const f = flashes[i];
          f.life -= dt;
          if (f.life <= 0) {
            flashes.splice(i, 1);
            continue;
          }
          const k = f.life / f.maxLife;
          const rad = Math.round(4 + (1 - k) * 18);
          ctx.globalAlpha = k * 0.22;
          ctx.fillStyle = f.color;
          ctx.fillRect(Math.round(f.x - rad), Math.round(f.y - rad * 0.6), rad * 2, Math.round(rad * 1.2));
          ctx.fillRect(Math.round(f.x - rad * 0.6), Math.round(f.y - rad), Math.round(rad * 1.2), rad * 2);
          ctx.globalAlpha = k * 0.85;
          ctx.fillStyle = '#ffffff';
          const cRad = Math.max(1, Math.round(k * 4));
          ctx.fillRect(Math.round(f.x - cRad), Math.round(f.y - cRad), cRad * 2, cRad * 2);
        }

        // Update & draw bursting firework sparks with crisp pixel trails
        for (let i = sparks.length - 1; i >= 0; i--) {
          const s = sparks[i];
          s.life -= dt;
          if (s.life <= 0) {
            sparks.splice(i, 1);
            continue;
          }
          s.px = s.x;
          s.py = s.y;
          const damp = Math.exp(-s.drag * dt);
          s.vx *= damp;
          s.vy = s.vy * damp + s.gravity * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;

          const norm = s.life / s.maxLife;
          if (s.twinkle && norm < 0.35 && Math.sin(elapsed * 42 + i * 1.9) < -0.25) {
            continue;
          }
          ctx.globalAlpha = Math.min(1, norm * 1.35);
          ctx.fillStyle = norm > 0.72 ? s.tipColor : s.color;
          drawPixelLine(s.px, s.py, s.x, s.y);
          if (norm > 0.45) {
            ctx.fillStyle = norm > 0.78 ? '#ffffff' : s.tipColor;
            ctx.fillRect(Math.round(s.x), Math.round(s.y), norm > 0.82 ? 2 : 1, norm > 0.82 ? 2 : 1);
          }
        }
        ctx.globalAlpha = 1;

        const speed = 1 + smoothBass * 0.55 + beatPulse * 0.35;
        lx += lvx * dt * speed;
        ly += lvy * dt * speed;

        let bounced = false;
        if (lx <= 8) {
          lx = 8;
          lvx = Math.abs(lvx);
          bounced = true;
        } else if (lx + boxW >= VW - 8) {
          lx = VW - 8 - boxW;
          lvx = -Math.abs(lvx);
          bounced = true;
        }
        if (ly <= 8) {
          ly = 8;
          lvy = Math.abs(lvy);
          bounced = true;
        } else if (ly + boxH >= VH - 8) {
          ly = VH - 8 - boxH;
          lvy = -Math.abs(lvy);
          bounced = true;
        }
        if (bounced) {
          colorIdx = (colorIdx + 1) % BOUNCE_COLORS.length;
        }

        const accent = BOUNCE_COLORS[colorIdx];
        const bx = Math.round(lx);
        const by = Math.round(ly);
        const scalePad = Math.round(beatPulse * 2);

        // Outer subtle glow border
        ctx.globalAlpha = 0.28 + beatPulse * 0.35;
        ctx.fillStyle = accent;
        ctx.fillRect(bx - 3 - scalePad, by - 3 - scalePad, boxW + 6 + scalePad * 2, boxH + 6 + scalePad * 2);
        ctx.globalAlpha = 1;

        // Crisp 16-bit chassis badge
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(bx, by, boxW, boxH);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.strokeRect(bx + 1, by + 1, boxW - 2, boxH - 2);

        // Rainbow micro stripe across top
        for (let i = 0; i < BOUNCE_COLORS.length; i++) {
          ctx.fillStyle = BOUNCE_COLORS[i];
          ctx.fillRect(bx + 6 + i * 22, by + 6, 18, 3);
        }

        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 16px "Silkscreen", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('PULSAR', bx + boxW / 2, by + 26);

        ctx.fillStyle = accent;
        ctx.font = 'bold 7px "JetBrains Mono", monospace';
        ctx.fillText('640x360  EHB-64  STANDBY', bx + boxW / 2, by + 37);
      }

      // Subtle CRT scanline sheen over screensaver
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      for (let y = 0; y < VH; y += 3) {
        ctx.fillRect(0, y, VW, 1);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [active, mode]);

  if (!active) return null;

  return (
    <div
      role="dialog"
      aria-label="PULSAR Screensaver"
      className="fixed inset-0 z-[5000] cursor-none bg-black"
      style={{ animation: 'craftFadeIn 450ms ease-out both' }}
    >
      <canvas
        ref={canvasRef}
        className="pixelated block h-full w-full"
      />
      <div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 font-pixel text-[9px] tracking-widest text-white/30">
        MOVE MOUSE OR PRESS ANY KEY TO WAKE
      </div>
    </div>
  );
}
