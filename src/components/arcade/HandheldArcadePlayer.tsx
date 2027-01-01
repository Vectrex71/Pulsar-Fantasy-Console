import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { CraftStageApp } from '../apps/CraftStageApp';
import { CraftCubeLogo } from '../os/CraftCubeLogo';
import { PulsarLogo } from '../os/PulsarLogo';
import { RotateToPortraitOverlay, usePortraitLock } from './RotateToPortraitOverlay';
import type { CraftCartridge, StageConfig } from '../../types/craft';

const DEFAULT_COPPER_STOPS = [1, 10, 9, 27, 33];
const PLAYER_BG_WALLPAPER_SRC = '/ArcadeBack001.jpg';

interface KeyBinding {
  key: string;
  code: string;
}

const DPAD_KEYS = {
  up: { key: 'ArrowUp', code: 'ArrowUp' },
  down: { key: 'ArrowDown', code: 'ArrowDown' },
  left: { key: 'ArrowLeft', code: 'ArrowLeft' },
  right: { key: 'ArrowRight', code: 'ArrowRight' },
} as const;

const ACTION_KEYS = {
  jump: { key: ' ', code: 'Space' },
  fire: { key: 'x', code: 'KeyX' },
  beam: { key: 'c', code: 'KeyC' },
} as const;

function emitKey(binding: KeyBinding, type: 'keydown' | 'keyup') {
  window.dispatchEvent(
    new KeyboardEvent(type, {
      key: binding.key,
      code: binding.code,
      bubbles: true,
      cancelable: true,
    })
  );
}

function triggerHaptic(ms = 8) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // Ignore vibration permission/unsupported errors
  }
}

interface DpadDirs {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

const EMPTY_DIRS: DpadDirs = { up: false, down: false, left: false, right: false };

function computeDpadDirs(dx: number, dy: number, radius: number): DpadDirs {
  const dist = Math.hypot(dx, dy);
  const deadzone = radius * 0.20;
  if (dist < deadzone) return EMPTY_DIRS;

  const angle = Math.atan2(dy, dx); // -PI..PI (0 = right, PI/2 = down)
  // Smooth 8-way sectors so diagonals work effortlessly during jump+run
  const right = angle > -Math.PI * 0.38 && angle < Math.PI * 0.38;
  const left = angle > Math.PI * 0.62 || angle < -Math.PI * 0.62;
  const down = angle > Math.PI * 0.14 && angle < Math.PI * 0.86;
  const up = angle < -Math.PI * 0.14 && angle > -Math.PI * 0.86;
  return { up, down, left, right };
}

/**
 * Continuous 1-piece tactile Game Boy / retro handheld D-Pad.
 * Tracks pointer movement inside a single capture zone so players can slide their
 * thumb smoothly between Left, Right, Up, Down, and diagonals without lifting.
 */
function TactileDpad({
  size = 148,
  activeDirs,
  onChangeDirs,
}: {
  size?: number;
  activeDirs: DpadDirs;
  onChangeDirs: (dirs: DpadDirs) => void;
}) {
  const padRef = useRef<HTMLDivElement>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const lastDirsRef = useRef<DpadDirs>(EMPTY_DIRS);

  const applyDirs = useCallback(
    (next: DpadDirs) => {
      const prev = lastDirsRef.current;
      if (
        prev.up === next.up &&
        prev.down === next.down &&
        prev.left === next.left &&
        prev.right === next.right
      ) {
        return;
      }
      if (
        (next.up && !prev.up) ||
        (next.down && !prev.down) ||
        (next.left && !prev.left) ||
        (next.right && !prev.right)
      ) {
        triggerHaptic(6);
      }
      lastDirsRef.current = next;
      onChangeDirs(next);
    },
    [onChangeDirs]
  );

  const updateFromEvent = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const el = padRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      applyDirs(computeDpadDirs(e.clientX - cx, e.clientY - cy, Math.min(rect.width, rect.height) / 2));
    },
    [applyDirs]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
    updateFromEvent(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateFromEvent(e);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    activePointerIdRef.current = null;
    applyDirs(EMPTY_DIRS);
  };

  const tiltX = activeDirs.right ? 4 : activeDirs.left ? -4 : 0;
  const tiltY = activeDirs.down ? 4 : activeDirs.up ? -4 : 0;

  return (
    <div
      ref={padRef}
      role="group"
      aria-label="Directional Pad"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onLostPointerCapture={handlePointerUp}
      style={{ width: size, height: size }}
      className="relative flex shrink-0 items-center justify-center rounded-full border-2 border-[#11161e] bg-gradient-to-b from-[#181e28] to-[#252e3c] p-[6%] shadow-[inset_0_3px_10px_#0a0e14,0_1px_0_#4c5d75] touch-none select-none cursor-pointer"
    >
      <div className="relative flex h-full w-full items-center justify-center rounded-full border-2 border-[#11161e] bg-gradient-to-b from-[#181e28] via-[#202733] to-[#27303e] shadow-[inset_0_5px_14px_#0c1017,0_1px_0_#4c5d75]">
        {/* Subtle cross mold */}
        <div
          className="relative h-[80%] w-[80%] transition-transform duration-75"
          style={{
            transform: `perspective(240px) rotateX(${-tiltY * 2.2}deg) rotateY(${tiltX * 2.2}deg)`,
          }}
        >
          {/* Vertical arm */}
          <div className="absolute inset-y-0 left-1/2 w-[34%] -translate-x-1/2 rounded-[8px] border-2 border-[#11161e] bg-gradient-to-b from-[#4c5b73] via-[#343e50] to-[#232b38] shadow-[0_6px_12px_#0a0e14,inset_0_1px_0_#768aa6,inset_0_-1px_0_#141a24]" />
          {/* Horizontal arm */}
          <div className="absolute inset-x-0 top-1/2 h-[34%] -translate-y-1/2 rounded-[8px] border-2 border-[#11161e] bg-gradient-to-r from-[#46546b] via-[#343e50] to-[#283140] shadow-[0_6px_12px_#0a0e14,inset_0_1px_0_#768aa6,inset_0_-1px_0_#141a24]" />
          {/* Center seam fill so the cross feels 1 solid molded piece */}
          <div className="absolute left-1/2 top-1/2 h-[32%] w-[32%] -translate-x-1/2 -translate-y-1/2 bg-[#343e50]" />

          {/* Pulsar blue-white breathing LED micro-bars at each outer arm */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-1/2 top-[3.5%] h-[2.5px] w-[16%] -translate-x-1/2 rounded-full ${
              activeDirs.up
                ? 'bg-[#e0f2fe] opacity-100 shadow-[0_0_9px_#38bdf8,0_0_3px_#ffffff]'
                : 'pulsar-ice-pulse'
            }`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-1/2 bottom-[3.5%] h-[2.5px] w-[16%] -translate-x-1/2 rounded-full ${
              activeDirs.down
                ? 'bg-[#e0f2fe] opacity-100 shadow-[0_0_9px_#38bdf8,0_0_3px_#ffffff]'
                : 'pulsar-ice-pulse'
            }`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-1/2 left-[3.5%] h-[16%] w-[2.5px] -translate-y-1/2 rounded-full ${
              activeDirs.left
                ? 'bg-[#e0f2fe] opacity-100 shadow-[0_0_9px_#38bdf8,0_0_3px_#ffffff]'
                : 'pulsar-ice-pulse-vertical'
            }`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-1/2 right-[3.5%] h-[16%] w-[2.5px] -translate-y-1/2 rounded-full ${
              activeDirs.right
                ? 'bg-[#e0f2fe] opacity-100 shadow-[0_0_9px_#38bdf8,0_0_3px_#ffffff]'
                : 'pulsar-ice-pulse-vertical'
            }`}
          />

          {/* Center thumb dish */}
          <div className="absolute left-1/2 top-1/2 h-[22%] w-[22%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#11161e] bg-gradient-to-br from-[#141a24] to-[#435166] shadow-[inset_0_2px_6px_#0a0e14,0_1px_0_rgba(148,163,184,0.15)]" />

          {/* Directional ridge arrows lighting up cyan on press */}
          <span
            className={`pointer-events-none absolute left-1/2 top-[11%] h-0 w-0 -translate-x-1/2 border-x-[6px] border-b-[9px] border-x-transparent transition-all duration-75 ${
              activeDirs.up ? 'border-b-[#bae6fd] drop-shadow-[0_0_8px_#38bdf8]' : 'border-b-[#6f839e]'
            }`}
          />
          <span
            className={`pointer-events-none absolute left-1/2 bottom-[11%] h-0 w-0 -translate-x-1/2 border-x-[6px] border-t-[9px] border-x-transparent transition-all duration-75 ${
              activeDirs.down ? 'border-t-[#bae6fd] drop-shadow-[0_0_8px_#38bdf8]' : 'border-t-[#6f839e]'
            }`}
          />
          <span
            className={`pointer-events-none absolute top-1/2 left-[11%] h-0 w-0 -translate-y-1/2 border-y-[6px] border-r-[9px] border-y-transparent transition-all duration-75 ${
              activeDirs.left ? 'border-r-[#bae6fd] drop-shadow-[0_0_8px_#38bdf8]' : 'border-r-[#6f839e]'
            }`}
          />
          <span
            className={`pointer-events-none absolute top-1/2 right-[11%] h-0 w-0 -translate-y-1/2 border-y-[6px] border-l-[9px] border-y-transparent transition-all duration-75 ${
              activeDirs.right ? 'border-l-[#bae6fd] drop-shadow-[0_0_8px_#38bdf8]' : 'border-l-[#6f839e]'
            }`}
          />
        </div>
      </div>
    </div>
  );
}

type ActionButtonAccent = 'cyan' | 'rose' | 'teal';

function ActionButton({
  label,
  ariaLabel,
  accent,
  size,
  socketPad,
  active,
  onPress,
  onRelease,
}: {
  label: string;
  ariaLabel: string;
  accent: ActionButtonAccent;
  size: number;
  socketPad: number;
  active: boolean;
  onPress: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onRelease: (e: React.PointerEvent<HTMLButtonElement>) => void;
}) {
  const accentColors =
    accent === 'cyan'
      ? {
          ring: 'ring-[#38bdf8]/80',
          glow: '0 0 14px rgba(56,189,248,0.52)',
          textActive: 'text-[#e0f2fe]',
        }
      : accent === 'rose'
        ? {
            ring: 'ring-[#38bdf8]/80',
            glow: '0 0 14px rgba(56,189,248,0.5)',
            textActive: 'text-[#e0f2fe]',
          }
        : {
            ring: 'ring-[#38bdf8]/80',
            glow: '0 0 14px rgba(56,189,248,0.48)',
            textActive: 'text-[#e0f2fe]',
          };

  const fontSize = Math.round(size * 0.34);

  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full border border-[#0e131b] bg-[#11161f] shadow-[inset_0_2px_6px_rgba(0,0,0,0.92),0_1px_0_rgba(148,163,184,0.16)]"
      style={{ width: size + socketPad * 2, height: size + socketPad * 2, padding: socketPad }}
    >
      <button
        type="button"
        aria-label={ariaLabel}
        onPointerDown={onPress}
        onPointerUp={onRelease}
        onPointerCancel={onRelease}
        onLostPointerCapture={onRelease}
        style={{
          width: size,
          height: size,
          boxShadow: active
            ? `inset 0 2px 6px rgba(0,0,0,0.72), 0 0 0 1px rgba(14,19,27,0.9), ${accentColors.glow}`
            : '0 3px 0 #0d121a, 0 6px 10px rgba(0,0,0,0.52), inset 0 1px 0 rgba(186,202,224,0.34), inset 0 -1px 0 rgba(10,14,20,0.65)',
        }}
        className={`pulsar-dpad-surface relative flex items-center justify-center rounded-full border border-[#0f141c] touch-none select-none cursor-pointer transition-transform duration-75 ${
          active ? `translate-y-[2.5px] scale-[0.96] ring-1 ${accentColors.ring}` : ''
        }`}
      >
        {/* Subtle machined inner lip ring matching the D-Pad dish */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[12%] rounded-full border border-[#0e131b]/55 shadow-[inset_0_1px_2px_rgba(0,0,0,0.45),0_1px_0_rgba(186,202,224,0.12)]"
        />

        <span
          style={{ fontSize }}
          className={`relative z-10 font-mono-tech font-bold leading-none tracking-normal transition-colors duration-75 drop-shadow-[0_1px_0_rgba(0,0,0,0.75)] ${
            active ? accentColors.textActive : 'text-[#b7c4d6]'
          }`}
        >
          {label}
        </span>

        {/* Pulsar blue-white breathing hairline indicator bar */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-[17%] left-1/2 h-[2.5px] w-[18%] -translate-x-1/2 rounded-full ${
            active
              ? 'bg-[#e0f2fe] opacity-100 shadow-[0_0_9px_#38bdf8,0_0_3px_#ffffff]'
              : 'pulsar-ice-pulse'
          }`}
        />
      </button>
    </div>
  );
}

type ClusterPreset = 'phone-landscape' | 'phone-portrait' | 'tablet-landscape' | 'tablet-portrait';

const CLUSTER_METRICS: Record<
  ClusterPreset,
  {
    bayW: number;
    bayH: number;
    radius: number;
    btnSize: number;
    socketPad: number;
    c: [number, number];
    b: [number, number];
    a: [number, number];
  }
> = {
  'phone-landscape': {
    bayW: 140,
    bayH: 132,
    radius: 24,
    btnSize: 46,
    socketPad: 3,
    c: [63, 31],
    b: [36, 95],
    a: [102, 85],
  },
  'phone-portrait': {
    bayW: 160,
    bayH: 150,
    radius: 28,
    btnSize: 54,
    socketPad: 3,
    c: [72, 35],
    b: [41, 108],
    a: [117, 96],
  },
  'tablet-landscape': {
    bayW: 186,
    bayH: 174,
    radius: 32,
    btnSize: 62,
    socketPad: 4,
    c: [84, 41],
    b: [48, 125],
    a: [136, 112],
  },
  'tablet-portrait': {
    bayW: 200,
    bayH: 188,
    radius: 34,
    btnSize: 66,
    socketPad: 4,
    c: [90, 44],
    b: [52, 136],
    a: [146, 121],
  },
};

function ActionButtonCluster({
  preset,
  pressedActionCodes,
  onPress,
  onRelease,
}: {
  preset: ClusterPreset;
  pressedActionCodes: ReadonlySet<string>;
  onPress: (binding: KeyBinding) => (e: React.PointerEvent<HTMLButtonElement>) => void;
  onRelease: (e: React.PointerEvent<HTMLButtonElement>) => void;
}) {
  const m = CLUSTER_METRICS[preset];

  return (
    <div
      className="relative shrink-0 border border-[#0e131b] bg-[#141a23] shadow-[inset_0_4px_12px_rgba(0,0,0,0.88),0_1px_0_rgba(148,163,184,0.18)]"
      style={{ width: m.bayW, height: m.bayH, borderRadius: m.radius }}
    >
      <div
        className="absolute -translate-x-1/2 -translate-y-1/2"
        style={{ left: m.c[0], top: m.c[1] }}
      >
        <ActionButton
          label="C"
          ariaLabel="Button C"
          accent="teal"
          size={m.btnSize}
          socketPad={m.socketPad}
          active={pressedActionCodes.has(ACTION_KEYS.beam.code)}
          onPress={onPress(ACTION_KEYS.beam)}
          onRelease={onRelease}
        />
      </div>
      <div
        className="absolute -translate-x-1/2 -translate-y-1/2"
        style={{ left: m.b[0], top: m.b[1] }}
      >
        <ActionButton
          label="B"
          ariaLabel="Button B"
          accent="rose"
          size={m.btnSize}
          socketPad={m.socketPad}
          active={pressedActionCodes.has(ACTION_KEYS.fire.code)}
          onPress={onPress(ACTION_KEYS.fire)}
          onRelease={onRelease}
        />
      </div>
      <div
        className="absolute -translate-x-1/2 -translate-y-1/2"
        style={{ left: m.a[0], top: m.a[1] }}
      >
        <ActionButton
          label="A"
          ariaLabel="Button A"
          accent="cyan"
          size={m.btnSize}
          socketPad={m.socketPad}
          active={pressedActionCodes.has(ACTION_KEYS.jump.code)}
          onPress={onPress(ACTION_KEYS.jump)}
          onRelease={onRelease}
        />
      </div>
    </div>
  );
}

function VentGrille({
  side,
  size = 'md',
}: {
  side: 'left' | 'right';
  size?: 'sm' | 'md' | 'lg';
}) {
  // Bold graduated molded vent slots styled like the FDD/HDD louver vents
  const heights =
    size === 'lg'
      ? side === 'left'
        ? [38, 46, 54, 62, 66, 66, 62, 54, 46]
        : [46, 54, 62, 66, 66, 62, 54, 46, 38]
      : size === 'sm'
        ? side === 'left'
          ? [14, 18, 22, 24, 22, 18]
          : [18, 22, 24, 22, 18, 14]
        : side === 'left'
          ? [24, 30, 36, 40, 38, 32]
          : [32, 38, 40, 36, 30, 24];

  const gapClass = size === 'lg' ? 'gap-2.5' : size === 'sm' ? 'gap-1' : 'gap-1.5';
  const widthClass = size === 'lg' ? 'w-[10px]' : size === 'sm' ? 'w-[4.5px]' : 'w-[7px]';

  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center ${gapClass} ${
        side === 'left' ? '-rotate-[20deg]' : 'rotate-[20deg]'
      }`}
    >
      {heights.map((h, idx) => (
        <span
          key={idx}
          style={{ height: h }}
          className={`rounded-full border border-[#0b0f15] bg-gradient-to-b from-[#070a0f] via-[#0e131b] to-[#131924] shadow-[inset_0_2px_5px_#05070a,0_1px_0_rgba(148,163,184,0.22)] ${widthClass}`}
        />
      ))}
    </div>
  );
}

function ChassisScrew({ rotate = 18 }: { rotate?: number }) {
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex h-[11px] w-[11px] shrink-0 items-center justify-center rounded-full border border-[#0a0e14] bg-gradient-to-br from-[#3a4659] via-[#212834] to-[#121720] shadow-[inset_0_1px_1px_rgba(255,255,255,0.22),0_1px_0_rgba(148,163,184,0.16)]"
      style={{ transform: `rotate(${rotate}deg)` }}
    >
      <span className="h-[1.5px] w-[6.5px] rounded-full bg-[#090c11]/85 shadow-[0_0.5px_0_rgba(255,255,255,0.14)]" />
      <span className="absolute h-[6.5px] w-[1.5px] rounded-full bg-[#090c11]/85 shadow-[0.5px_0_0_rgba(255,255,255,0.14)]" />
    </span>
  );
}

function PowerLed({ isPlaying }: { isPlaying: boolean }) {
  return (
    <span
      className={`h-2.5 w-2.5 shrink-0 rounded-full border border-[#0b0f15] transition-all duration-200 ${
        isPlaying
          ? 'pulsar-led-active bg-gradient-to-br from-[#bbf7d0] via-[#22c55e] to-[#15803d] shadow-[0_0_9px_rgba(34,197,94,0.85),inset_0_1px_1px_rgba(255,255,255,0.7)]'
          : 'bg-gradient-to-br from-[#fde68a] via-[#f59e0b] to-[#b45309] shadow-[0_0_8px_rgba(245,158,11,0.65),inset_0_1px_1px_rgba(255,255,255,0.55)]'
      }`}
    />
  );
}

function PowerSlideSwitch({
  isOn,
  compact,
  onToggleOff,
}: {
  isOn: boolean;
  compact?: boolean;
  onToggleOff: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-label="Power switch — switch off to return to Arcade"
      title="Power OFF (Return to Arcade)"
      onClick={onToggleOff}
      className={`group relative inline-flex shrink-0 items-center rounded-[7px] border border-[#0b0f15] bg-[#0e131b] p-[2px] shadow-[inset_0_2px_5px_rgba(0,0,0,0.88),0_1px_0_rgba(148,163,184,0.16)] cursor-pointer select-none ${
        compact ? 'h-7 w-[74px]' : 'h-8 w-[84px]'
      }`}
    >
      {/* Track Labels: OFF (left) / ON (right) */}
      <span
        aria-hidden="true"
        className={`pointer-events-none flex-1 text-center font-pixel font-bold tracking-[0.06em] transition-colors duration-200 ${
          compact ? 'text-[5.5px]' : 'text-[6px]'
        } ${
          isOn
            ? 'text-[#475569]'
            : 'text-[#f87171] drop-shadow-[0_0_4px_rgba(248,113,113,0.55)]'
        }`}
      >
        OFF
      </span>
      <span
        aria-hidden="true"
        className={`pointer-events-none flex-1 text-center font-pixel font-bold tracking-[0.06em] transition-colors duration-200 ${
          compact ? 'text-[5.5px]' : 'text-[6px]'
        } ${
          isOn
            ? 'text-[#bae6fd] drop-shadow-[0_0_5px_rgba(56,189,248,0.55)]'
            : 'text-[#475569]'
        }`}
      >
        ON
      </span>

      {/* Physical Anodized Ribbed Slider Thumb */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-[2px] bottom-[2px] left-[2px] flex w-[calc(50%-2px)] items-center justify-center gap-[3px] rounded-[5px] border border-[#0c1017] bg-gradient-to-b from-[#4c5c75] via-[#374457] to-[#262f3e] shadow-[0_1px_2px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(226,232,240,0.34),inset_0_-1px_0_rgba(15,23,42,0.55)] transition-transform duration-[180ms] ease-out group-hover:from-[#576883] group-hover:to-[#2e3848] ${
          isOn ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Subtle glowing edge indicator line inside thumb */}
        <span
          className={`absolute top-[4px] bottom-[4px] w-[2px] rounded-full transition-all duration-200 ${
            isOn
              ? 'right-[4px] pulsar-ice-pulse-vertical bg-[#e0f2fe]'
              : 'left-[4px] bg-[#64748b]/50'
          }`}
        />
        {/* Tactile molded grip ridges */}
        <span className="h-[10px] w-[1.5px] rounded-full bg-[#11161f]/80 shadow-[0.5px_0_0_rgba(226,232,240,0.22)]" />
        <span className="h-[10px] w-[1.5px] rounded-full bg-[#11161f]/80 shadow-[0.5px_0_0_rgba(226,232,240,0.22)]" />
      </span>
    </button>
  );
}

interface HandheldArcadePlayerProps {
  cartridge: CraftCartridge;
  authorName?: string;
  activeSceneId: string | undefined;
  isPlaying: boolean;
  resetNonce: number;
  fps: number;
  onExit: () => void;
  onTogglePlay: () => void;
  onPause: () => void;
  onRestart: () => void;
  onActiveSceneChange: (sceneId: string) => void;
  onChangeStageConfig: (patch: Partial<StageConfig>) => void;
  onFpsUpdate: (fps: number) => void;
  unlockOrientationOnUnmount?: boolean;
}

export function HandheldArcadePlayer({
  cartridge,
  authorName,
  activeSceneId,
  isPlaying,
  resetNonce,
  fps: _fps,
  onExit,
  onTogglePlay,
  onPause,
  onRestart,
  onActiveSceneChange,
  onChangeStageConfig,
  onFpsUpdate,
  unlockOrientationOnUnmount = true,
}: HandheldArcadePlayerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenSupported, setFullscreenSupported] = useState(false);
  const {
    isMobileOrTablet,
    isLandscapeLocked,
    isPhoneLandscape,
    isTabletPortrait,
    isTabletLandscape,
  } = usePortraitLock({ unlockOnUnmount: unlockOrientationOnUnmount });
  const [bgFailed, setBgFailed] = useState(false);

  // Separate tracked states for continuous D-Pad and multi-touch action buttons
  const [dpadDirs, setDpadDirs] = useState<DpadDirs>(EMPTY_DIRS);
  const prevDpadDirsRef = useRef<DpadDirs>(EMPTY_DIRS);
  const activeActionPointersRef = useRef<Map<number, KeyBinding>>(new Map());
  const [pressedActionCodes, setPressedActionCodes] = useState<ReadonlySet<string>>(() => new Set());

  const stageWidth = cartridge.projectConfig?.stageWidth ?? 320;
  const stageHeight = cartridge.projectConfig?.stageHeight ?? 240;
  const scenes = cartridge.projectConfig?.scenes;
  const startSceneId = cartridge.projectConfig?.startSceneId;
  const rawAuthor = (cartridge.projectConfig?.coderName || authorName || '').trim();
  const displayAuthor = rawAuthor.length > 0 ? `by ${rawAuthor}` : '';

  useEffect(() => {
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    setFullscreenSupported(Boolean(el.requestFullscreen || el.webkitRequestFullscreen));
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const fs = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
      setIsFullscreen(fs);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void>;
      };
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
        return;
      }
      const target = (rootRef.current ?? document.documentElement) as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      if (target.requestFullscreen) {
        await target.requestFullscreen();
      } else if (target.webkitRequestFullscreen) {
        await target.webkitRequestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial (e.g. iOS Safari or iframe sandbox)
    }
  }, []);

  // Sync D-pad direction transitions into clean keyboard events
  const handleDpadDirsChange = useCallback((next: DpadDirs) => {
    const prev = prevDpadDirsRef.current;
    (Object.keys(DPAD_KEYS) as Array<keyof typeof DPAD_KEYS>).forEach((dir) => {
      if (next[dir] && !prev[dir]) emitKey(DPAD_KEYS[dir], 'keydown');
      if (!next[dir] && prev[dir]) emitKey(DPAD_KEYS[dir], 'keyup');
    });
    prevDpadDirsRef.current = next;
    setDpadDirs(next);
  }, []);

  const syncActionPressed = useCallback(() => {
    const next = new Set<string>();
    for (const b of activeActionPointersRef.current.values()) {
      next.add(b.code);
    }
    setPressedActionCodes(next);
  }, []);

  const releaseAllKeys = useCallback(() => {
    const prev = prevDpadDirsRef.current;
    (Object.keys(DPAD_KEYS) as Array<keyof typeof DPAD_KEYS>).forEach((dir) => {
      if (prev[dir]) emitKey(DPAD_KEYS[dir], 'keyup');
    });
    prevDpadDirsRef.current = EMPTY_DIRS;
    setDpadDirs(EMPTY_DIRS);

    const seen = new Set<string>();
    for (const b of activeActionPointersRef.current.values()) {
      if (!seen.has(b.code)) {
        seen.add(b.code);
        emitKey(b, 'keyup');
      }
    }
    activeActionPointersRef.current.clear();
    setPressedActionCodes(new Set());
  }, []);

  useEffect(() => {
    return () => releaseAllKeys();
  }, [releaseAllKeys]);

  const handleActionPress = useCallback(
    (binding: KeyBinding) => (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if unavailable
      }
      const prev = activeActionPointersRef.current.get(e.pointerId);
      if (prev && prev.code === binding.code) return;
      if (prev) emitKey(prev, 'keyup');

      const alreadyHeld = Array.from(activeActionPointersRef.current.values()).some(
        (b) => b.code === binding.code
      );
      activeActionPointersRef.current.set(e.pointerId, binding);
      if (!alreadyHeld) {
        triggerHaptic(10);
        emitKey(binding, 'keydown');
      }
      syncActionPressed();
    },
    [syncActionPressed]
  );

  const handleActionRelease = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const binding = activeActionPointersRef.current.get(e.pointerId);
      if (!binding) return;
      activeActionPointersRef.current.delete(e.pointerId);
      const stillHeld = Array.from(activeActionPointersRef.current.values()).some(
        (b) => b.code === binding.code
      );
      if (!stillHeld) emitKey(binding, 'keyup');
      syncActionPressed();
    },
    [syncActionPressed]
  );

  const showHandheldDeck = isMobileOrTablet;

  // Automatically release keys and pause gameplay whenever a phone/tablet is turned to landscape
  useEffect(() => {
    if (isLandscapeLocked) {
      releaseAllKeys();
      if (isPlaying) {
        onPause();
      }
    }
  }, [isLandscapeLocked, isPlaying, onPause, releaseAllKeys]);

  const [isPoweringOff, setIsPoweringOff] = useState(false);
  const powerOffTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (powerOffTimerRef.current !== null) {
        window.clearTimeout(powerOffTimerRef.current);
      }
    };
  }, []);

  const handleExitClean = () => {
    releaseAllKeys();
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      void toggleFullscreen();
    }
    onExit();
  };

  const handlePowerSwitchOff = () => {
    if (isPoweringOff) return;
    setIsPoweringOff(true);
    releaseAllKeys();
    powerOffTimerRef.current = window.setTimeout(() => {
      powerOffTimerRef.current = null;
      handleExitClean();
    }, 240);
  };

  const stageElement = (
    <CraftStageApp
      cartridge={cartridge}
      copperStops={DEFAULT_COPPER_STOPS}
      stageWidth={stageWidth}
      stageHeight={stageHeight}
      scenes={scenes}
      activeSceneId={activeSceneId}
      startSceneId={startSceneId}
      onActiveSceneChange={onActiveSceneChange}
      isPlaying={isPlaying}
      crtEnabled={true}
      resetNonce={resetNonce}
      onChangeStageConfig={onChangeStageConfig}
      onFpsUpdate={onFpsUpdate}
      onPauseStage={onPause}
      onTogglePlayStage={onTogglePlay}
      onResetStage={onRestart}
      stageMode="play"
      isFullscreen={true}
      hideBuiltinTouchControls={true}
    />
  );

  const screenOverlays = (
    <>
      <div aria-hidden="true" className="pulsar-screen-glare pointer-events-none absolute inset-0 z-10" />
      {!isPlaying && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#06090f]/45 backdrop-blur-[1px]"
        >
          <span className="pulsar-pause-blink rounded-[6px] border-2 border-[#f59e0b]/70 bg-[#0b1019]/90 px-4 py-1.5 font-pixel text-[12px] font-bold tracking-[0.26em] text-[#fde68a] shadow-[0_6px_24px_rgba(0,0,0,0.65),0_0_16px_rgba(245,158,11,0.22)]">
            PAUSED
          </span>
        </div>
      )}
    </>
  );

  // --- Portrait "Pulsar Pocket", Phone/Tablet Landscape Side-Grip Deck, OR Desktop Console Player ---
  const usePhoneLandscapeDeck = showHandheldDeck && isPhoneLandscape;
  const useTabletLandscapeDeck = showHandheldDeck && isTabletLandscape;
  const useSideGripDeck = usePhoneLandscapeDeck || useTabletLandscapeDeck;
  const desktopFull = isFullscreen && !showHandheldDeck;
  const stageAspectRatio = `${stageWidth} / ${stageHeight}`;

  return (
    <div
      ref={rootRef}
      className={`fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col items-center overflow-hidden text-[#f1f5f9] select-none ${
        desktopFull
          ? 'justify-center bg-[#070a11]'
          : showHandheldDeck
            ? 'justify-between bg-gradient-to-b from-[#2b3443] via-[#202733] to-[#181e28]'
            : 'justify-between bg-[#0a0f1c]'
      }`}
    >
      {/* Background studio artwork on Desktop (windowed & fullscreen ultrawide framing) */}
      {!showHandheldDeck && !bgFailed && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#070a11] select-none"
        >
          <img
            src={PLAYER_BG_WALLPAPER_SRC}
            alt=""
            onError={() => setBgFailed(true)}
            className="h-full w-full object-cover object-center opacity-[0.72] brightness-[0.86] saturate-[1.05]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#070b14]/56 via-[#070b14]/64 to-[#070b14]/82" />
        </div>
      )}


      {/* Top Pocket Header Strip */}
      {!desktopFull && (
        <header
          className={`pulsar-handheld-ribs relative z-10 flex w-full shrink-0 items-center justify-between gap-2 border-b border-[#0e131b] shadow-[inset_0_1px_0_rgba(148,163,184,0.14),0_3px_10px_rgba(0,0,0,0.42)] ${
            usePhoneLandscapeDeck
              ? 'max-w-none pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.35rem,env(safe-area-inset-top))] pb-1.5'
              : useTabletLandscapeDeck
                ? 'max-w-none px-5 py-2'
                : showHandheldDeck
                  ? isTabletPortrait
                    ? 'max-w-none px-5 pt-[max(0.65rem,env(safe-area-inset-top))] pb-2.5'
                    : 'max-w-[560px] px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2'
                  : 'mt-2 max-w-[1020px] rounded-[10px] border px-4 py-2'
          }`}
        >
          <PowerSlideSwitch
            isOn={!isPoweringOff}
            compact={usePhoneLandscapeDeck}
            onToggleOff={handlePowerSwitchOff}
          />

          <div className="flex min-w-0 flex-1 items-center justify-center px-1">
            <div
              title={displayAuthor ? `${cartridge.title} ${displayAuthor}` : cartridge.title}
              className={`min-w-0 max-w-full rounded-[5px] border border-[#0e131b] bg-[#161c26]/95 text-center shadow-[inset_0_1px_2px_rgba(0,0,0,0.55),0_1px_0_rgba(148,163,184,0.12)] ${
                usePhoneLandscapeDeck
                  ? 'flex items-baseline justify-center gap-2 px-3 py-1'
                  : 'px-3.5 py-1'
              }`}
            >
              <p
                className={`min-w-0 truncate font-pixel font-bold tracking-wider text-[#f8fafc] leading-tight ${
                  usePhoneLandscapeDeck ? 'text-[8.5px]' : 'text-[10px]'
                }`}
              >
                {cartridge.title}
              </p>
              {displayAuthor && (
                <p
                  className={`truncate font-mono-tech text-[#94a3b8] leading-tight ${
                    usePhoneLandscapeDeck
                      ? 'hidden shrink-0 max-w-[42%] text-[8.5px] sm:block'
                      : 'mt-0.5 text-[9px]'
                  }`}
                >
                  {displayAuthor}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {fullscreenSupported && !showHandheldDeck ? (
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#0b101b]/75 text-[#e2e8f0] hover:bg-white/15 cursor-pointer"
              >
                {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              </button>
            ) : (
              showHandheldDeck && (
                <span
                  aria-hidden="true"
                  className={usePhoneLandscapeDeck ? 'w-[74px] shrink-0' : 'w-[84px] shrink-0'}
                />
              )
            )}
          </div>
        </header>
      )}

      {/* === LAYOUT A0: Compact Switch-Lite Side-Grip Layout (Smartphone Landscape) === */}
      {usePhoneLandscapeDeck ? (
        <div className="relative z-10 flex w-full flex-1 min-h-0 items-stretch justify-between gap-0 bg-[#1a202b] pb-[env(safe-area-inset-bottom)]">
          {/* Left Compact Controller Grip */}
          <aside
            aria-label="Directional controls"
            className="pulsar-chassis-grain relative flex w-[calc(152px+max(0.6rem,env(safe-area-inset-left)))] shrink-0 flex-col items-center justify-between border-r border-[#0e131b] pl-[max(0.6rem,env(safe-area-inset-left))] pr-2 py-2.5 shadow-[inset_-1px_0_0_rgba(148,163,184,0.12)]"
          >
            <div aria-hidden="true" className="pulsar-grip-knurl pointer-events-none absolute inset-y-4 left-1 w-[4px] rounded-full opacity-75" />

            <div className="flex w-full items-center justify-between">
              <div className="flex items-center gap-1.5">
                <PowerLed isPlaying={isPlaying} />
                <span className="font-mono-tech text-[8px] font-bold tracking-[0.14em] text-[#94a3b8]">
                  {isPlaying ? 'POWER' : 'PAUSED'}
                </span>
              </div>
              <ChassisScrew rotate={16} />
            </div>

            <div className="my-auto flex flex-col items-center justify-center gap-3">
              <button
                type="button"
                onClick={onRestart}
                aria-label="Restart game"
                className="inline-flex h-7 w-[112px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[#0e131b] bg-gradient-to-b from-[#3f4d63] to-[#283140] font-pixel text-[7px] font-bold tracking-wider text-[#e2e8f0] shadow-[0_2px_0_#0d121a,inset_0_1px_0_rgba(186,202,224,0.28)] hover:from-[#4b5b73] hover:to-[#303a4b] active:translate-y-[1px] cursor-pointer"
              >
                <RotateCcw size={10} className="shrink-0" />
                <span>RESET</span>
              </button>
              <TactileDpad size={120} activeDirs={dpadDirs} onChangeDirs={handleDpadDirsChange} />
            </div>

            <div className="flex w-full items-center justify-between gap-1 pt-1">
              <div className="pl-1">
                <VentGrille side="left" size="sm" />
              </div>
              <ChassisScrew rotate={-24} />
            </div>
          </aside>

          {/* Center Maximized Exact-Ratio Display with matching PULSAR POCKET bezel chin */}
          <main className="flex min-w-0 flex-1 items-center justify-center bg-[#0f141c] p-2 shadow-[inset_0_0_24px_rgba(0,0,0,0.5)]">
            <div className="pulsar-chassis-grain-deep flex max-h-full max-w-full flex-col items-center rounded-[12px] border border-[#0e131b] p-1.5 shadow-[0_10px_24px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(148,163,184,0.2)]">
              <div
                className="relative overflow-hidden rounded-[6px] border-[3px] border-[#090c12] bg-[#06080c] shadow-[inset_0_2px_6px_#05070a]"
                style={{
                  aspectRatio: stageAspectRatio,
                  height: 'calc(100dvh - 102px - env(safe-area-inset-top) - env(safe-area-inset-bottom))',
                  maxWidth: `min(100%, calc((100dvh - 102px - env(safe-area-inset-top) - env(safe-area-inset-bottom)) * ${stageWidth} / ${stageHeight}))`,
                }}
              >
                {stageElement}
                {screenOverlays}
              </div>

              <div className="mt-1 flex w-full shrink-0 items-center justify-between gap-2 px-1">
                <div className="relative flex flex-1 items-center justify-start gap-1">
                  {isPlaying && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -left-1 h-4 w-4 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.26)_0%,transparent_72%)]"
                    />
                  )}
                  <PulsarLogo size={11} pulse="idle" />
                </div>
                <span className="shrink-0 font-pixel text-[7.5px] font-bold tracking-[0.2em] text-[#cbd5e1]">
                  PULSAR POCKET
                </span>
                <div className="flex flex-1 items-center justify-end">
                  <CraftCubeLogo height={8} className="shrink-0 opacity-95" />
                </div>
              </div>
            </div>
          </main>

          {/* Right Compact Controller Grip */}
          <aside
            aria-label="Action controls"
            className="pulsar-chassis-grain relative flex w-[calc(152px+max(0.6rem,env(safe-area-inset-right)))] shrink-0 flex-col items-center justify-between border-l border-[#0e131b] pl-2 pr-[max(0.6rem,env(safe-area-inset-right))] py-2.5 shadow-[inset_1px_0_0_rgba(148,163,184,0.12)]"
          >
            <div aria-hidden="true" className="pulsar-grip-knurl pointer-events-none absolute inset-y-4 right-1 w-[4px] rounded-full opacity-75" />

            <div className="flex w-full items-center justify-between">
              <ChassisScrew rotate={-20} />
              <span className="font-mono-tech text-[8px] font-bold tracking-[0.16em] text-[#94a3b8]">
                CONTROLS
              </span>
            </div>

            <div className="my-auto flex flex-col items-center justify-center gap-3">
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause game' : 'Resume game'}
                className={`inline-flex h-7 w-[112px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] border font-pixel text-[7px] font-bold tracking-wider shadow-[0_2px_0_#0d121a,inset_0_1px_0_rgba(148,163,184,0.2)] active:translate-y-[1px] cursor-pointer ${
                  isPlaying
                    ? 'border-[#0e131b] bg-[#1a2230] text-[#e0f2fe]'
                    : 'border-[#f59e0b]/55 bg-[#342612] text-[#fde68a]'
                }`}
              >
                {isPlaying ? (
                  <Pause size={10} className="shrink-0" />
                ) : (
                  <Play size={10} className="shrink-0" />
                )}
                <span>{isPlaying ? 'PAUSE' : 'PLAY'}</span>
              </button>
              <ActionButtonCluster
                preset="phone-landscape"
                pressedActionCodes={pressedActionCodes}
                onPress={handleActionPress}
                onRelease={handleActionRelease}
              />
            </div>

            <div className="flex w-full items-center justify-between gap-1 pt-1">
              <ChassisScrew rotate={18} />
              <div className="pr-1">
                <VentGrille side="right" size="sm" />
              </div>
            </div>
          </aside>
        </div>
      ) : useTabletLandscapeDeck ? (
        <div className="relative z-10 flex w-full flex-1 min-h-0 items-stretch justify-between gap-0 bg-[#1a202b]">
          {/* Left Molded Controller Grip (D-Pad anchored ergonomically with outer palm knurling) */}
          <aside
            aria-label="Directional controls"
            className="pulsar-chassis-grain relative flex w-[clamp(200px,23vw,260px)] shrink-0 flex-col items-center justify-between border-r border-[#0e131b] pl-5 pr-4 pt-4 pb-6 shadow-[inset_-1px_0_0_rgba(148,163,184,0.12)]"
          >
            {/* Outer tactile palm-grip knurling rail */}
            <div aria-hidden="true" className="pulsar-grip-knurl pointer-events-none absolute inset-y-6 left-1 w-[5px] rounded-full opacity-80" />

            <div className="flex w-full items-center justify-between">
              <div className="flex items-center gap-2">
                <PowerLed isPlaying={isPlaying} />
                <span className="font-mono-tech text-[9px] font-bold tracking-[0.16em] text-[#94a3b8]">
                  {isPlaying ? 'POWER' : 'PAUSED'}
                </span>
              </div>
              <ChassisScrew rotate={14} />
            </div>

            <div className="mt-auto mb-[clamp(76px,14dvh,112px)] flex flex-col items-center justify-center gap-6">
              <button
                type="button"
                onClick={onRestart}
                aria-label="Restart game"
                className="inline-flex h-9 w-[158px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[#0e131b] bg-gradient-to-b from-[#3f4d63] to-[#283140] px-3 font-pixel text-[8px] font-bold tracking-widest text-[#e2e8f0] shadow-[0_2px_0_#0d121a,inset_0_1px_0_rgba(186,202,224,0.28)] hover:from-[#4b5b73] hover:to-[#303a4b] active:translate-y-[1px] cursor-pointer"
              >
                <RotateCcw size={12} className="shrink-0" />
                <span>RESET</span>
              </button>
              <TactileDpad size={172} activeDirs={dpadDirs} onChangeDirs={handleDpadDirsChange} />
            </div>

            <div className="flex w-full items-center justify-between">
              <ChassisScrew rotate={62} />
              <span aria-hidden="true" className="h-[3px] w-10 rounded-full bg-[#11161e]/55 shadow-[0_1px_0_rgba(148,163,184,0.12)]" />
              <ChassisScrew rotate={-28} />
            </div>
          </aside>

          {/* Center Column: Exact-Ratio Screen at TOP + Molded Lower Speaker Chassis */}
          <main className="flex min-w-0 flex-1 flex-col items-stretch justify-start gap-3 bg-[#10151d] p-3 shadow-[inset_0_0_32px_rgba(0,0,0,0.48)]">
            {/* Upper Display Bezel (snug exact aspect ratio — zero vertical black letterbox bars) */}
            <div className="pulsar-chassis-grain-deep flex w-full shrink-0 flex-col items-center rounded-[14px] border border-[#0e131b] p-2.5 shadow-[0_12px_28px_rgba(0,0,0,0.58),inset_0_1px_0_rgba(148,163,184,0.2)]">
              <div
                className="relative mx-auto w-full shrink-0 overflow-hidden rounded-[6px] border-[3px] border-[#090c12] bg-[#06080c] shadow-[inset_0_2px_8px_#05070a,0_0_0_1px_rgba(148,163,184,0.12)]"
                style={{
                  aspectRatio: stageAspectRatio,
                  maxHeight: 'calc(100dvh - 190px)',
                  maxWidth: `calc((100dvh - 190px) * ${stageWidth} / ${stageHeight})`,
                }}
              >
                {stageElement}
                {screenOverlays}
              </div>
              <div className="mt-1.5 flex w-full shrink-0 items-center justify-between px-1.5">
                <span className="h-2.5 w-10 shrink-0" aria-hidden="true" />
                <span className="shrink-0 font-pixel text-[8.5px] font-bold tracking-[0.22em] text-[#cbd5e1]">
                  PULSAR POCKET
                </span>
                <div className="flex w-10 shrink-0 items-center justify-end">
                  <CraftCubeLogo height={10} className="shrink-0 opacity-95" />
                </div>
              </div>
            </div>

            {/* Lower Molded Console Chassis with Large Stereo Speaker Grilles & Subtle Emblem Halo */}
            <div className="pulsar-chassis-grain-deep relative flex min-h-0 flex-1 w-full items-center justify-between gap-4 overflow-hidden rounded-[14px] border border-[#0e131b] px-6 py-4 shadow-[inset_0_1px_0_rgba(148,163,184,0.16),inset_0_-3px_10px_rgba(0,0,0,0.52),0_10px_24px_rgba(0,0,0,0.42)]">
              <div className="absolute top-2.5 left-2.5"><ChassisScrew rotate={33} /></div>
              <div className="absolute top-2.5 right-2.5"><ChassisScrew rotate={-19} /></div>
              <div className="absolute bottom-2.5 left-2.5"><ChassisScrew rotate={-52} /></div>
              <div className="absolute bottom-2.5 right-2.5"><ChassisScrew rotate={44} /></div>

              <VentGrille side="left" size="lg" />

              <div className="relative flex shrink-0 flex-col items-center gap-2 rounded-[10px] border border-[#0e131b] bg-[#131923] px-5 py-3 shadow-[inset_0_2px_10px_#080b10,0_1px_0_rgba(148,163,184,0.14)]">
                {isPlaying && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-2 rounded-[14px] bg-[radial-gradient(circle,rgba(56,189,248,0.16)_0%,transparent_70%)]"
                  />
                )}
                <PulsarLogo size={24} pulse="idle" />
                <span className="font-pixel text-[9px] font-bold tracking-[0.24em] text-[#e0f2fe]">
                  PULSAR
                </span>
              </div>

              <VentGrille side="right" size="lg" />
            </div>
          </main>

          {/* Right Molded Controller Grip (Action Buttons anchored low with outer palm knurling) */}
          <aside
            aria-label="Action controls"
            className="pulsar-chassis-grain relative flex w-[clamp(200px,23vw,260px)] shrink-0 flex-col items-center justify-between border-l border-[#0e131b] pl-4 pr-5 pt-4 pb-6 shadow-[inset_1px_0_0_rgba(148,163,184,0.12)]"
          >
            {/* Outer tactile palm-grip knurling rail */}
            <div aria-hidden="true" className="pulsar-grip-knurl pointer-events-none absolute inset-y-6 right-1 w-[5px] rounded-full opacity-80" />

            <div className="flex w-full items-center justify-between">
              <ChassisScrew rotate={-22} />
              <span className="font-mono-tech text-[9px] font-bold tracking-[0.18em] text-[#94a3b8]">
                CONTROLS
              </span>
            </div>

            <div className="mt-auto mb-[clamp(76px,14dvh,112px)] flex flex-col items-center justify-center gap-6">
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause game' : 'Resume game'}
                className={`inline-flex h-9 w-[158px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] border px-3 font-pixel text-[8px] font-bold tracking-widest shadow-[0_2px_0_#0d121a,inset_0_1px_0_rgba(148,163,184,0.2)] active:translate-y-[1px] cursor-pointer ${
                  isPlaying
                    ? 'border-[#0e131b] bg-[#1a2230] text-[#e0f2fe]'
                    : 'border-[#f59e0b]/55 bg-[#342612] text-[#fde68a]'
                }`}
              >
                {isPlaying ? (
                  <Pause size={12} className="shrink-0" />
                ) : (
                  <Play size={12} className="shrink-0" />
                )}
                <span>{isPlaying ? 'PAUSE' : 'PLAY'}</span>
              </button>
              <ActionButtonCluster
                preset="tablet-landscape"
                pressedActionCodes={pressedActionCodes}
                onPress={handleActionPress}
                onRelease={handleActionRelease}
              />
            </div>

            <div className="flex w-full items-center justify-between">
              <ChassisScrew rotate={12} />
              <span aria-hidden="true" className="h-[3px] w-10 rounded-full bg-[#11161e]/55 shadow-[0_1px_0_rgba(148,163,184,0.12)]" />
              <ChassisScrew rotate={-48} />
            </div>
          </aside>
        </div>
      ) : desktopFull ? (
        /* === LAYOUT B: Desktop Fullscreen — Bounded Retro Monitor Bezel over Ambient Studio === */
        <div className="relative z-10 flex h-full w-full items-center justify-center p-2.5 sm:p-3">
          {/* Sculpted Amiga / PVM-style Monitor Chassis with subtle CRT ambient backlight glow */}
          <div className="pulsar-chassis-grain relative flex max-h-full max-w-full flex-col overflow-hidden rounded-[20px] border border-[#0c1017] shadow-[0_28px_90px_rgba(0,0,0,0.92),0_0_65px_rgba(56,189,248,0.12),0_0_0_1px_rgba(148,163,184,0.16),inset_0_1px_0_rgba(186,202,224,0.28),inset_0_-2px_0_#0e131b]">
            {/* Ribbed Hardware Top Crown (matches monitor width so title & controls stay tight together) */}
            <header className="pulsar-handheld-ribs relative z-20 flex h-[42px] w-full shrink-0 items-center justify-between gap-4 border-b-2 border-[#0e131b] px-4 shadow-[inset_0_1px_0_rgba(148,163,184,0.18),0_3px_10px_rgba(0,0,0,0.45)]">
              <div className="flex min-w-0 items-baseline gap-2.5 rounded-[5px] border border-[#0e131b] bg-[#161c26]/95 px-3 py-1.5 shadow-[inset_0_1px_2px_rgba(0,0,0,0.55),0_1px_0_rgba(148,163,184,0.12)]">
                <span className="truncate font-pixel text-[9px] font-bold tracking-[0.12em] text-[#f8fafc] leading-none">
                  {cartridge.title}
                </span>
                {displayAuthor && (
                  <span className="hidden truncate font-mono-tech text-[9.5px] text-[#94a3b8] leading-none sm:inline">
                    {displayAuthor}
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  title={isPlaying ? 'Pause' : 'Play'}
                  className={`inline-flex h-7 w-[88px] shrink-0 items-center justify-center gap-1.5 rounded-[6px] border font-pixel text-[7.5px] font-bold tracking-wider shadow-[0_2px_0_#0d121a,inset_0_1px_0_rgba(148,163,184,0.2)] active:translate-y-[1px] cursor-pointer ${
                    isPlaying
                      ? 'border-[#0e131b] bg-gradient-to-b from-[#3f4d63] to-[#283140] text-[#e2e8f0] hover:from-[#4b5b73] hover:to-[#303a4b]'
                      : 'border-[#f59e0b]/55 bg-[#342612] text-[#fde68a] hover:bg-[#423017]'
                  }`}
                >
                  {isPlaying ? <Pause size={11} /> : <Play size={11} />}
                  <span>{isPlaying ? 'PAUSE' : 'PLAY'}</span>
                </button>
                <button
                  type="button"
                  onClick={onRestart}
                  aria-label="Restart game"
                  title="Restart"
                  className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[6px] border border-[#0e131b] bg-gradient-to-b from-[#3f4d63] to-[#283140] px-2.5 font-pixel text-[7.5px] font-bold tracking-wider text-[#e2e8f0] shadow-[0_2px_0_#0d121a,inset_0_1px_0_rgba(186,202,224,0.28)] hover:from-[#4b5b73] hover:to-[#303a4b] active:translate-y-[1px] cursor-pointer"
                >
                  <RotateCcw size={11} />
                  <span>RESET</span>
                </button>
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  aria-label="Exit fullscreen"
                  title="Exit fullscreen (Esc)"
                  className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-[6px] border border-[#0e131b] bg-[#1a2230] px-2.5 font-pixel text-[7.5px] font-bold tracking-wider text-[#e0f2fe] shadow-[0_2px_0_#0d121a,inset_0_1px_0_rgba(148,163,184,0.2)] hover:bg-[#222c3e] active:translate-y-[1px] cursor-pointer"
                >
                  <Minimize2 size={11} />
                  <span>EXIT</span>
                </button>
              </div>
            </header>

            {/* Monitor Face: Stereo Speaker Pillars + Recessed Exact-Ratio Display */}
            <div className="flex min-h-0 items-stretch justify-center gap-3 px-3 py-2.5 lg:gap-3.5 lg:px-3.5">
              {/* Left Stereo Speaker Pillar */}
              <div
                aria-hidden="true"
                className="hidden w-[64px] shrink-0 flex-col items-center justify-between py-1.5 lg:flex xl:w-[82px]"
              >
                <ChassisScrew rotate={18} />
                <div className="my-auto flex w-full flex-col justify-center gap-[8px] rounded-[10px] border border-[#11161f] bg-gradient-to-b from-[#171e29] to-[#1d2431] px-2 py-4 shadow-[inset_0_3px_10px_rgba(0,0,0,0.78),0_1px_0_rgba(148,163,184,0.16)]">
                  {Array.from({ length: 18 }).map((_, i) => (
                    <span
                      key={i}
                      className="h-[3.5px] w-full rounded-full bg-[#090c11] shadow-[inset_0_1px_1px_rgba(0,0,0,0.95),0_1px_0_rgba(255,255,255,0.06)]"
                    />
                  ))}
                </div>
                <ChassisScrew rotate={-36} />
              </div>

              {/* Recessed Exact-Ratio Display Housing */}
              <div className="flex shrink-0 items-center justify-center rounded-[10px] border-[3px] border-[#0a0d12] bg-[#06080c] p-[3px] shadow-[inset_0_4px_14px_rgba(0,0,0,0.95),0_0_0_1px_rgba(148,163,184,0.18)]">
                <div
                  className="relative overflow-hidden rounded-[6px] bg-black"
                  style={{
                    aspectRatio: stageAspectRatio,
                    height: `min(calc(100dvh - 138px), calc((100vw - 260px) * ${stageHeight} / ${stageWidth}))`,
                    width: `min(calc(100vw - 260px), calc((100dvh - 138px) * ${stageWidth} / ${stageHeight}))`,
                  }}
                >
                  {stageElement}
                  {screenOverlays}
                </div>
              </div>

              {/* Right Stereo Speaker Pillar */}
              <div
                aria-hidden="true"
                className="hidden w-[64px] shrink-0 flex-col items-center justify-between py-1.5 lg:flex xl:w-[82px]"
              >
                <ChassisScrew rotate={-15} />
                <div className="my-auto flex w-full flex-col justify-center gap-[8px] rounded-[10px] border border-[#11161f] bg-gradient-to-b from-[#171e29] to-[#1d2431] px-2 py-4 shadow-[inset_0_3px_10px_rgba(0,0,0,0.78),0_1px_0_rgba(148,163,184,0.16)]">
                  {Array.from({ length: 18 }).map((_, i) => (
                    <span
                      key={i}
                      className="h-[3.5px] w-full rounded-full bg-[#090c11] shadow-[inset_0_1px_1px_rgba(0,0,0,0.95),0_1px_0_rgba(255,255,255,0.06)]"
                    />
                  ))}
                </div>
                <ChassisScrew rotate={42} />
              </div>
            </div>

            {/* Lower Monitor Chin: Power LED + PULSAR Wordmark + CraftCube Stripes */}
            <div className="flex h-[36px] shrink-0 items-center justify-between border-t border-[#141a24] bg-gradient-to-b from-[#232b38] to-[#181e28] px-5 shadow-[inset_0_1px_0_rgba(148,163,184,0.14)]">
              <div className="flex flex-1 items-center justify-start gap-2">
                <PowerLed isPlaying={isPlaying} />
                <span className="font-mono-tech text-[9px] font-bold tracking-[0.18em] text-[#94a3b8]">
                  {isPlaying ? 'POWER' : 'PAUSED'}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <PulsarLogo size={18} pulse="idle" />
                <span className="font-pixel text-[9.5px] font-bold tracking-[0.24em] text-[#e0f2fe]">
                  PULSAR
                </span>
              </div>

              <div className="flex flex-1 items-center justify-end">
                <CraftCubeLogo height={11} className="opacity-95" />
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* === LAYOUT C: Phone/Tablet Portrait OR Desktop Windowed Console Player === */
        <>
          <div
            className={`relative z-10 flex w-full min-h-0 flex-col items-center ${
              showHandheldDeck
                ? isTabletPortrait
                  ? 'shrink-0 px-3 pt-1'
                  : 'shrink-0 px-3 pt-1'
                : 'flex-1 justify-center px-3 pb-4 max-w-[1040px]'
            }`}
          >
            <div
              className={`pulsar-chassis-grain border border-[#0e131b] shadow-[0_18px_42px_rgba(0,0,0,0.62),0_0_36px_rgba(56,189,248,0.08),inset_0_1px_0_rgba(186,202,224,0.22),inset_0_-1px_0_#11161e] ${
                showHandheldDeck
                  ? isTabletPortrait
                    ? 'w-full max-w-none rounded-[20px] p-2.5'
                    : 'w-full max-w-[560px] rounded-[16px] p-2.5'
                  : 'w-fit max-w-full rounded-[16px] p-2.5'
              }`}
            >
              {/* Inner Exact-Ratio Display Glass (never stretches coins or sprites!) */}
              <div
                className="relative mx-auto overflow-hidden rounded-[7px] border-[3px] border-[#0b0f16] bg-[#06080c] shadow-[inset_0_2px_8px_#05070a,0_0_0_1px_rgba(148,163,184,0.14)]"
                style={{
                  aspectRatio: stageAspectRatio,
                  width: showHandheldDeck
                    ? isTabletPortrait
                      ? `min(100%, calc(52dvh * ${stageWidth} / ${stageHeight}))`
                      : 'auto'
                    : `min(calc(100vw - 48px), calc(74dvh * ${stageWidth} / ${stageHeight}))`,
                  maxWidth: '100%',
                  maxHeight: showHandheldDeck
                    ? isTabletPortrait
                      ? '52dvh'
                      : '44dvh'
                    : '74dvh',
                }}
              >
                {stageElement}
                {screenOverlays}
              </div>

              {/* Lower Bezel Etching: Power LED + PULSAR POCKET + Retro Color Stripe Emblem */}
              <div
                className={`flex items-center justify-between gap-2 px-1.5 ${
                  isTabletPortrait ? 'mt-2' : 'mt-2'
                }`}
              >
                <div className="flex flex-1 items-center justify-start gap-1.5">
                  <PowerLed isPlaying={isPlaying} />
                  <span className="font-mono-tech text-[8.5px] font-bold tracking-[0.16em] text-[#94a3b8]">
                    {isPlaying ? 'POWER' : 'PAUSED'}
                  </span>
                </div>
                <span
                  className={`shrink-0 font-pixel font-bold tracking-[0.22em] text-[#b8c4d4] ${
                    isTabletPortrait ? 'text-[10px]' : 'text-[8.5px]'
                  }`}
                >
                  PULSAR POCKET
                </span>
                <div className="flex flex-1 items-center justify-end">
                  <CraftCubeLogo height={isTabletPortrait ? 11 : 9} className="opacity-95" />
                </div>
              </div>
            </div>

            {/* Desktop-only utility row beneath bezel */}
            {!showHandheldDeck && (
              <div className="mt-3.5 flex flex-nowrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onRestart}
                  className="inline-flex h-8 w-[166px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-[#0e1421] font-pixel text-[8px] font-bold tracking-widest text-[#cbd5e1] shadow-[0_3px_0_#06090f,inset_0_1px_0_rgba(255,255,255,0.12)] active:translate-y-[2px] cursor-pointer"
                >
                  <RotateCcw size={11} />
                  <span>RESET</span>
                </button>

                <button
                  type="button"
                  onClick={onTogglePlay}
                  className={`inline-flex h-8 w-[166px] shrink-0 items-center justify-center gap-1.5 rounded-full border font-pixel text-[8px] font-bold tracking-widest shadow-[0_3px_0_#06090f,inset_0_1px_0_rgba(255,255,255,0.15)] active:translate-y-[2px] cursor-pointer ${
                    isPlaying
                      ? 'border-[#38bdf8]/45 bg-[#122644] text-[#bae6fd]'
                      : 'border-amber-400/50 bg-amber-950/75 text-amber-200'
                  }`}
                >
                  {isPlaying ? <Pause size={11} /> : <Play size={11} />}
                  <span>{isPlaying ? 'PAUSE' : 'PLAY'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Bottom Molded Control Deck (Phone & Tablet Portrait) */}
          {showHandheldDeck && (
            <section
              aria-label="Handheld Controls"
              className={`pulsar-chassis-grain relative z-10 flex w-full flex-1 min-h-0 flex-col justify-between border-t border-[#0e131b] shadow-[inset_0_1px_0_rgba(186,202,224,0.18),0_-8px_24px_rgba(0,0,0,0.45)] pb-[max(1rem,env(safe-area-inset-bottom))] ${
                isTabletPortrait
                  ? 'mt-2 max-w-none rounded-t-[24px] px-4 sm:px-6 pt-4'
                  : 'mt-2.5 max-w-[560px] rounded-t-[18px] px-4 pt-6'
              }`}
            >
              {/* Matching outer tactile palm-grip knurling rails */}
              <div
                aria-hidden="true"
                className="pulsar-grip-knurl pointer-events-none absolute inset-y-8 left-1 w-[4px] rounded-full opacity-75"
              />
              <div
                aria-hidden="true"
                className="pulsar-grip-knurl pointer-events-none absolute inset-y-8 right-1 w-[4px] rounded-full opacity-75"
              />

              {/* Balanced corner chassis screws (kept strictly clear of RESET/PAUSE buttons) */}
              <div className="pointer-events-none absolute top-2 left-3"><ChassisScrew rotate={20} /></div>
              <div className="pointer-events-none absolute top-2 right-3"><ChassisScrew rotate={-35} /></div>
              <div className="pointer-events-none absolute bottom-2 left-3"><ChassisScrew rotate={-48} /></div>
              <div className="pointer-events-none absolute bottom-2 right-3"><ChassisScrew rotate={38} /></div>

              {/* Single-row equal-width RESET / PAUSE utility keys */}
              <div
                className={`mx-auto grid w-full grid-cols-2 gap-3 ${
                  isTabletPortrait ? 'max-w-[520px]' : 'max-w-[336px] px-1'
                }`}
              >
                <button
                  type="button"
                  onClick={onRestart}
                  className={`inline-flex w-full min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[#0e131b] bg-gradient-to-b from-[#3f4d63] to-[#283140] font-pixel font-bold tracking-widest text-[#e2e8f0] shadow-[0_2px_0_#0d121a,inset_0_1px_0_rgba(186,202,224,0.28)] hover:from-[#4b5b73] hover:to-[#303a4b] active:translate-y-[1px] cursor-pointer ${
                    isTabletPortrait ? 'h-9 px-3 text-[8.5px]' : 'h-7 px-2 text-[7px]'
                  }`}
                >
                  <RotateCcw size={isTabletPortrait ? 12 : 10} className="shrink-0" />
                  <span>RESET</span>
                </button>

                <button
                  type="button"
                  onClick={onTogglePlay}
                  className={`inline-flex w-full min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] border font-pixel font-bold tracking-widest shadow-[0_2px_0_#0d121a,inset_0_1px_0_rgba(148,163,184,0.2)] active:translate-y-[1px] cursor-pointer ${
                    isTabletPortrait ? 'h-9 px-3 text-[8.5px]' : 'h-7 px-2 text-[7px]'
                  } ${
                    isPlaying
                      ? 'border-[#0e131b] bg-[#1a2230] text-[#e0f2fe]'
                      : 'border-[#f59e0b]/55 bg-[#342612] text-[#fde68a]'
                  }`}
                >
                  {isPlaying ? (
                    <Pause size={isTabletPortrait ? 12 : 10} className="shrink-0" />
                  ) : (
                    <Play size={isTabletPortrait ? 12 : 10} className="shrink-0" />
                  )}
                  <span>{isPlaying ? 'PAUSE' : 'PLAY'}</span>
                </button>
              </div>

              {/* Main Thumb Control Row */}
              <div
                className={`flex w-full items-center justify-between ${
                  isTabletPortrait
                    ? 'mt-auto mb-[clamp(6px,2dvh,40px)] gap-3 px-1.5 py-2'
                    : 'my-auto gap-2 py-2'
                }`}
              >
                <div className="flex items-center justify-center">
                  <TactileDpad
                    size={isTabletPortrait ? 196 : 146}
                    activeDirs={dpadDirs}
                    onChangeDirs={handleDpadDirsChange}
                  />
                </div>

                <ActionButtonCluster
                  preset={isTabletPortrait ? 'tablet-portrait' : 'phone-portrait'}
                  pressedActionCodes={pressedActionCodes}
                  onPress={handleActionPress}
                  onRelease={handleActionRelease}
                />
              </div>

              {/* Bottom Hardware Strip: Twin Cooling/Speaker Vents + Embossed PULSAR Emblem */}
              <div
                className={`flex items-center justify-between gap-2 ${
                  isTabletPortrait ? 'px-5 pt-1.5 pb-1.5' : 'px-4 pt-2 pb-2'
                }`}
              >
                <VentGrille side="left" size={isTabletPortrait ? 'lg' : 'md'} />

                <div
                  className={`relative flex shrink-0 items-center rounded-[8px] border border-[#0e131b] bg-[#131923] shadow-[inset_0_2px_10px_#080b10,0_1px_0_rgba(148,163,184,0.14)] ${
                    isTabletPortrait ? 'gap-2.5 px-5 py-2.5' : 'gap-2 px-3 py-1.5'
                  }`}
                >
                  {isPlaying && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-2 rounded-[12px] bg-[radial-gradient(circle,rgba(56,189,248,0.16)_0%,transparent_72%)]"
                    />
                  )}
                  <PulsarLogo size={isTabletPortrait ? 24 : 18} pulse="idle" />
                  <div className="flex flex-col leading-none">
                    <span
                      className={`font-pixel font-bold tracking-[0.22em] text-[#e0f2fe] ${
                        isTabletPortrait ? 'text-[10.5px]' : 'text-[8.5px]'
                      }`}
                    >
                      PULSAR
                    </span>
                    <span
                      className={`font-mono-tech tracking-[0.2em] text-[#7dd3fc]/80 ${
                        isTabletPortrait ? 'mt-0.5 text-[7.5px]' : 'mt-0.5 text-[6px]'
                      }`}
                    >
                      POCKET
                    </span>
                  </div>
                </div>

                <VentGrille side="right" size={isTabletPortrait ? 'lg' : 'md'} />
              </div>
            </section>
          )}
        </>
      )}

      {/* Portrait Mode Lock Overlay (shown on Phone landscape ONLY; tablets get side-grip layout!) */}
      {isLandscapeLocked && (
        <RotateToPortraitOverlay
          brandLabel="PULSAR POCKET"
          message="Portrait mode is required for the full PULSAR POCKET experience. Your game is paused safely."
          onAction={handleExitClean}
          actionLabel="EXIT"
          actionAriaLabel="Exit game"
        />
      )}
    </div>
  );
}
