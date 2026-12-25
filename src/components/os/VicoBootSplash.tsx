import { useEffect, useRef, useState } from 'react';
import { getEhbColor } from '../../lib/ehbPalette';
import { PulsarLogo } from './PulsarLogo';

export interface VicoBootSplashProps {
  mode: 'console' | 'cartridge';
  title?: string;
  subtitle?: string;
  spritePixels?: number[];
  spriteSize?: number;
  onDone: () => void;
}

const LOADER_SQUARES = 10;

function CartridgeMiniSprite({
  pixels,
  size,
}: {
  pixels?: number[];
  size?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hasPaintedPixels =
    Array.isArray(pixels) && pixels.some((idx) => idx >= 0 && Number.isFinite(idx));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !hasPaintedPixels || !pixels) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dim = Math.max(4, Math.min(128, Math.round(size || Math.sqrt(pixels.length) || 16)));
    ctx.clearRect(0, 0, 40, 40);
    ctx.imageSmoothingEnabled = false;
    const cell = 40 / dim;
    for (let y = 0; y < dim; y += 1) {
      for (let x = 0; x < dim; x += 1) {
        const ci = pixels[y * dim + x];
        if (ci !== undefined && ci >= 0) {
          ctx.fillStyle = getEhbColor(ci).hex;
          ctx.fillRect(
            Math.floor(x * cell),
            Math.floor(y * cell),
            Math.ceil(cell),
            Math.ceil(cell)
          );
        }
      }
    }
  }, [hasPaintedPixels, pixels, size]);

  if (!hasPaintedPixels) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      width={40}
      height={40}
      className="pixelated block h-[40px] w-[40px]"
    />
  );
}

type ConsoleBootPhase = 'loading' | 'collapse' | 'beam' | 'reveal';

export function VicoBootSplash({
  mode,
  title,
  subtitle,
  spritePixels,
  spriteSize,
  onDone,
}: VicoBootSplashProps) {
  const [exiting, setExiting] = useState(false);
  const [consolePhase, setConsolePhase] = useState<ConsoleBootPhase>('loading');
  const [filledBlocks, setFilledBlocks] = useState(1);
  const doneCalledRef = useRef(false);
  const skipTimersRef = useRef<number[]>([]);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const clearSkipTimers = () => {
    for (const id of skipTimersRef.current) {
      window.clearTimeout(id);
    }
    skipTimersRef.current = [];
  };

  const finishOnce = () => {
    if (doneCalledRef.current) return;
    doneCalledRef.current = true;
    clearSkipTimers();
    onDoneRef.current();
  };

  useEffect(() => {
    doneCalledRef.current = false;
    setExiting(false);
    setConsolePhase('loading');
    setFilledBlocks(1);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (mode === 'console') {
      const collapseAtMs = reducedMotion ? 160 : 1060;
      const beamAtMs = reducedMotion ? 200 : 1360;
      const revealAtMs = reducedMotion ? 220 : 1610;
      const totalMs = reducedMotion ? 380 : 2260;
      const stepIntervalMs = Math.max(35, Math.floor((collapseAtMs - 140) / LOADER_SQUARES));

      const stepTimer = window.setInterval(() => {
        setFilledBlocks((prev) => (prev < LOADER_SQUARES ? prev + 1 : prev));
      }, stepIntervalMs);

      const collapseTimer = window.setTimeout(() => {
        setFilledBlocks(LOADER_SQUARES);
        setConsolePhase('collapse');
      }, collapseAtMs);

      const beamTimer = window.setTimeout(() => {
        setConsolePhase('beam');
      }, beamAtMs);

      const revealTimer = window.setTimeout(() => {
        setConsolePhase('reveal');
      }, revealAtMs);

      const doneTimer = window.setTimeout(() => {
        finishOnce();
      }, totalMs);

      const triggerFastConsoleSequence = () => {
        if (skipTimersRef.current.length > 0) return;
        setFilledBlocks(LOADER_SQUARES);
        setConsolePhase((current) => {
          if (current === 'reveal') {
            finishOnce();
            return current;
          }
          if (reducedMotion) {
            setConsolePhase('reveal');
            skipTimersRef.current.push(window.setTimeout(finishOnce, 140));
            return 'reveal';
          }
          skipTimersRef.current.push(
            window.setTimeout(() => setConsolePhase('beam'), 180),
            window.setTimeout(() => setConsolePhase('reveal'), 300),
            window.setTimeout(finishOnce, 780)
          );
          return 'collapse';
        });
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerFastConsoleSequence();
        }
      };
      window.addEventListener('keydown', onKeyDown);

      return () => {
        window.clearInterval(stepTimer);
        window.clearTimeout(collapseTimer);
        window.clearTimeout(beamTimer);
        window.clearTimeout(revealTimer);
        window.clearTimeout(doneTimer);
        clearSkipTimers();
        window.removeEventListener('keydown', onKeyDown);
      };
    }

    // Cartridge mode (Stage boot — untouched fast reveal)
    const fadeAtMs = reducedMotion ? 180 : 880;
    const totalMs = reducedMotion ? 320 : 1120;
    const stepIntervalMs = Math.max(35, Math.floor((fadeAtMs - 140) / LOADER_SQUARES));

    const stepTimer = window.setInterval(() => {
      setFilledBlocks((prev) => (prev < LOADER_SQUARES ? prev + 1 : prev));
    }, stepIntervalMs);

    const fadeTimer = window.setTimeout(() => {
      setFilledBlocks(LOADER_SQUARES);
      setExiting(true);
    }, fadeAtMs);

    const doneTimer = window.setTimeout(() => {
      finishOnce();
    }, totalMs);

    return () => {
      window.clearInterval(stepTimer);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [mode, title]);

  const isConsole = mode === 'console';
  const cleanTitle = (title || 'CARTRIDGE').trim().slice(0, 24).toUpperCase();
  const cleanSubtitle =
    subtitle || (isConsole ? 'ROM v1.6 · 512K CHIP · EHB-64 · 60HZ' : '640×360 · 60HZ · EHB-64');

  const handleConsoleClick = () => {
    if (!isConsole) {
      finishOnce();
      return;
    }
    if (consolePhase === 'reveal') {
      finishOnce();
      return;
    }
    if (skipTimersRef.current.length === 0) {
      setFilledBlocks(LOADER_SQUARES);
      setConsolePhase('collapse');
      skipTimersRef.current.push(
        window.setTimeout(() => setConsolePhase('beam'), 180),
        window.setTimeout(() => setConsolePhase('reveal'), 300),
        window.setTimeout(finishOnce, 780)
      );
    }
  };

  if (isConsole) {
    const logoGone = consolePhase !== 'loading';
    const isBeamOrReveal = consolePhase === 'beam' || consolePhase === 'reveal';
    const isReveal = consolePhase === 'reveal';

    return (
      <div
        role="presentation"
        onClick={handleConsoleClick}
        className={`fixed inset-0 z-[9999] flex cursor-pointer select-none items-center justify-center overflow-hidden ${
          isReveal ? 'pointer-events-none' : ''
        }`}
      >
        {/* Secondary Phosphor Afterglow Blades (lag slightly behind main dark shutters for two-tone iris depth) */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 z-10 h-1/2 bg-[#122440] transition-transform duration-[560ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            transitionDelay: isReveal ? '95ms' : '0ms',
            transform: isReveal ? 'translateY(-102%)' : 'translateY(0%)',
          }}
        >
          <div
            className={`absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-300 to-transparent transition-opacity duration-300 ${
              isReveal ? 'opacity-95' : 'opacity-0'
            }`}
          />
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 z-10 h-1/2 bg-[#122440] transition-transform duration-[560ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            transitionDelay: isReveal ? '95ms' : '0ms',
            transform: isReveal ? 'translateY(102%)' : 'translateY(0%)',
          }}
        >
          <div
            className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-300 to-transparent transition-opacity duration-300 ${
              isReveal ? 'opacity-95' : 'opacity-0'
            }`}
          />
        </div>

        {/* Primary Dark Scanline CRT Shutters (stay opaque until logo is 100% gone, then open outward) */}
        <div
          aria-hidden="true"
          className="vico-boot-scanlines absolute inset-x-0 top-0 z-[12] h-1/2 bg-[#0a0e18] transition-transform duration-[500ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            transform: isReveal ? 'translateY(-102%)' : 'translateY(0%)',
          }}
        >
          <div
            className={`absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-sky-300 to-transparent transition-opacity duration-200 ${
              isBeamOrReveal ? 'opacity-90' : 'opacity-0'
            }`}
          />
        </div>

        <div
          aria-hidden="true"
          className="vico-boot-scanlines absolute inset-x-0 bottom-0 z-[12] h-1/2 bg-[#0a0e18] transition-transform duration-[500ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            transform: isReveal ? 'translateY(102%)' : 'translateY(0%)',
          }}
        >
          <div
            className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-sky-300 to-transparent transition-opacity duration-200 ${
              isBeamOrReveal ? 'opacity-90' : 'opacity-0'
            }`}
          />
        </div>

        {/* Center Horizontal CRT Phosphor Deflection Beam (crisp step without blurry radial glow) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 z-30 -translate-y-1/2 flex items-center justify-center"
        >
          <div
            className="h-[2px] w-full bg-sky-300 transition-all duration-[180ms] ease-linear"
            style={{
              opacity: consolePhase === 'beam' ? 1 : 0,
              transform:
                consolePhase === 'loading'
                  ? 'scaleX(0.08)'
                  : consolePhase === 'collapse'
                    ? 'scaleX(0.32)'
                    : 'scaleX(1)',
            }}
          />
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-6 z-30 transition-all duration-[280ms] ease-linear"
          style={{
            opacity: consolePhase === 'beam' ? 0.9 : 0,
            transform:
              consolePhase === 'beam'
                ? 'scale(1)'
                : isReveal
                  ? 'scale(1.06)'
                  : 'scale(0.92)',
          }}
        >
          <span className="absolute left-0 top-0 h-4 w-4 border-l-2 border-t-2 border-sky-400/80" />
          <span className="absolute right-0 top-0 h-4 w-4 border-r-2 border-t-2 border-sky-400/80" />
          <span className="absolute bottom-0 left-0 h-4 w-4 border-b-2 border-l-2 border-sky-400/80" />
          <span className="absolute bottom-0 right-0 h-4 w-4 border-b-2 border-r-2 border-sky-400/80" />
          <span className="absolute right-2 top-1.5 font-mono-tech text-[9px] font-bold tracking-[0.22em] text-sky-300/90">
            VBLANK SYNC · READY
          </span>
        </div>

        {/* Outer Collapse Wrapper (isolated from inner vico-crt-beam-in forwards animation so opacity hits 0 cleanly) */}
        <div
          className="relative z-20 flex w-[356px] max-w-[90vw] flex-col items-center transition-all duration-[240ms] ease-[cubic-bezier(0.4,0,1,1)]"
          style={{
            opacity: logoGone ? 0 : 1,
            transform: logoGone ? 'scaleX(1.16) scaleY(0.05)' : 'scaleX(1) scaleY(1)',
            filter: logoGone ? 'brightness(1.8)' : 'brightness(1)',
          }}
        >
          <div className="vico-crt-beam-in relative flex w-full flex-col items-center gap-4 px-6 py-5">
            {/* Sweeping diagonal polar jet glow behind the Pulsar emblem */}
            <div
              aria-hidden="true"
              className="pulsar-boot-beam pointer-events-none absolute left-1/2 top-10 h-1.5 w-[260px] -translate-x-1/2 rounded-full bg-gradient-to-r from-transparent via-sky-300 to-transparent blur-[2px]"
            />
            {/* Signature PULSAR Neutron-Star Emblem */}
            <div className="vico-pixel-pop relative z-10 flex flex-col items-center gap-3">
              <PulsarLogo size={82} pulse="boot" />
            </div>

            {/* Title & Hardware Spec Line */}
            <div className="vico-pixel-pop relative z-10 flex flex-col items-center gap-1 text-center">
              <span className="font-pixel text-[22px] font-bold tracking-[0.22em] text-[#F8FAFC] leading-none [text-shadow:2px_2px_0_#070a0f]">
                PULSAR
              </span>
              <span className="font-mono-tech text-[10px] font-medium tracking-widest text-[#94A3B8]">
                {cleanSubtitle}
              </span>
              <span className="mt-1 font-mono-tech text-[9px] tracking-wider text-sky-300/85">
                {filledBlocks < 4
                  ? 'CHIP RAM CHECK · 512K...'
                  : filledBlocks < 8
                    ? 'CHIP RAM 512K OK · FAST RAM 512K OK'
                    : 'DF0: / DH0: SCSI BUS READY'}
              </span>
            </div>

            {/* Simple Stepped 10-Square Loader Bar */}
            <div
              aria-hidden="true"
              className="mt-1 flex items-center justify-center gap-2"
            >
              {Array.from({ length: LOADER_SQUARES }, (_, i) => {
                const lit = i < filledBlocks;
                const allLit = filledBlocks >= LOADER_SQUARES;
                return (
                  <span
                    key={i}
                    className="h-3 w-3 border border-[#070a0f]"
                    style={{
                      backgroundColor: allLit ? '#7DD3FC' : lit ? '#CBD5E1' : '#1b2436',
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="presentation"
      onClick={finishOnce}
      className={`absolute inset-0 z-30 vico-boot-scanlines flex cursor-pointer select-none items-center justify-center overflow-hidden bg-[#0a0e18] transition-opacity duration-200 ${
        exiting ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <div
        className={`vico-crt-beam-in flex w-[300px] max-w-[90%] flex-col items-center gap-4 px-6 py-5 transition-transform duration-200 ${
          exiting ? 'scale-y-90 scale-x-105' : 'scale-100'
        }`}
      >
        {/* Cartridge Preview */}
        <div className="vico-pixel-pop flex flex-col items-center gap-3">
          <PulsarLogo size={54} pulse="boot" />
          <CartridgeMiniSprite pixels={spritePixels} size={spriteSize} />
        </div>

        {/* Title & Hardware Spec Line */}
        <div className="vico-pixel-pop flex flex-col items-center gap-1 text-center">
          <span className="font-pixel text-[14px] font-bold tracking-[0.08em] text-[#F8FAFC] leading-none [text-shadow:2px_2px_0_#070a0f]">
            {cleanTitle}
          </span>
          <span className="font-mono-tech text-[10px] font-medium tracking-widest text-[#94A3B8]">
            {cleanSubtitle}
          </span>
        </div>

        {/* Simple Stepped 10-Square Loader Bar (borderless, no white rims) */}
        <div
          aria-hidden="true"
          className="mt-1 flex items-center justify-center gap-2"
        >
          {Array.from({ length: LOADER_SQUARES }, (_, i) => {
            const lit = i < filledBlocks;
            return (
              <span
                key={i}
                className="h-3 w-3 transition-colors duration-75"
                style={{
                  backgroundColor: lit ? '#CBD5E1' : '#1b2436',
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
