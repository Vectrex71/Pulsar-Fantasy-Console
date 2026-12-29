import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Gamepad2,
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
const PLAYER_BG_WALLPAPER_SRC = '/assets/aistudio/PulsarArcadeBackground3_d42ba66e.jpg';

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
  fire: { key: 'f', code: 'KeyF' },
  beam: { key: 'e', code: 'KeyE' },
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
      className="relative flex shrink-0 items-center justify-center rounded-full border-2 border-[#11161e] bg-gradient-to-b from-[#181e28] via-[#202733] to-[#27303e] shadow-[inset_0_5px_14px_#0c1017,0_1px_0_#4c5d75] touch-none select-none cursor-pointer"
    >
      {/* Subtle cross mold */}
      <div
        className="relative h-[80%] w-[80%] transition-transform duration-75"
        style={{
          transform: `perspective(240px) rotateX(${-tiltY * 2.2}deg) rotateY(${tiltX * 2.2}deg)`,
        }}
      >
        {/* Vertical arm */}
        <div className="absolute inset-y-0 left-1/2 w-[34%] -translate-x-1/2 rounded-[8px] border-2 border-[#11161e] bg-gradient-to-b from-[#455268] via-[#323c4d] to-[#252e3c] shadow-[0_5px_10px_#0c1017,inset_0_1px_0_#677b96]" />
        {/* Horizontal arm */}
        <div className="absolute inset-x-0 top-1/2 h-[34%] -translate-y-1/2 rounded-[8px] border-2 border-[#11161e] bg-gradient-to-b from-[#455268] via-[#323c4d] to-[#252e3c] shadow-[0_5px_10px_#0c1017,inset_0_1px_0_#677b96]" />
        {/* Center seam fill so the cross feels 1 solid molded piece */}
        <div className="absolute left-1/2 top-1/2 h-[32%] w-[32%] -translate-x-1/2 -translate-y-1/2 bg-[#323c4d]" />

        {/* Center thumb dish */}
        <div className="absolute left-1/2 top-1/2 h-[22%] w-[22%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#11161e] bg-gradient-to-br from-[#181e28] to-[#3c485b] shadow-[inset_0_2px_5px_#0c1017]" />

        {/* Directional ridge arrows lighting up cyan on press */}
        <span
          className={`pointer-events-none absolute left-1/2 top-[11%] h-0 w-0 -translate-x-1/2 border-x-[6px] border-b-[9px] border-x-transparent transition-colors ${
            activeDirs.up ? 'border-b-[#7dd3fc] drop-shadow-[0_0_6px_#38bdf8]' : 'border-b-[#677b96]'
          }`}
        />
        <span
          className={`pointer-events-none absolute left-1/2 bottom-[11%] h-0 w-0 -translate-x-1/2 border-x-[6px] border-t-[9px] border-x-transparent transition-colors ${
            activeDirs.down ? 'border-t-[#7dd3fc] drop-shadow-[0_0_6px_#38bdf8]' : 'border-t-[#677b96]'
          }`}
        />
        <span
          className={`pointer-events-none absolute top-1/2 left-[11%] h-0 w-0 -translate-y-1/2 border-y-[6px] border-r-[9px] border-y-transparent transition-colors ${
            activeDirs.left ? 'border-r-[#7dd3fc] drop-shadow-[0_0_6px_#38bdf8]' : 'border-r-[#677b96]'
          }`}
        />
        <span
          className={`pointer-events-none absolute top-1/2 right-[11%] h-0 w-0 -translate-y-1/2 border-y-[6px] border-l-[9px] border-y-transparent transition-colors ${
            activeDirs.right ? 'border-l-[#7dd3fc] drop-shadow-[0_0_6px_#38bdf8]' : 'border-l-[#677b96]'
          }`}
        />
      </div>
    </div>
  );
}

function ActionButton({
  label,
  sublabel,
  color,
  sizeClass,
  large = false,
  active,
  onPress,
  onRelease,
}: {
  label: string;
  sublabel: string;
  color: 'blue' | 'rose' | 'emerald';
  sizeClass: string;
  large?: boolean;
  active: boolean;
  onPress: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onRelease: (e: React.PointerEvent<HTMLButtonElement>) => void;
}) {
  const palette =
    color === 'blue'
      ? active
        ? 'from-[#38bdf8] to-[#2563eb] border-[#bae6fd] shadow-[0_0_20px_rgba(56,189,248,0.65),inset_0_2px_4px_rgba(255,255,255,0.3)]'
        : 'from-[#3b82f6] to-[#1d4ed8] border-[#60a5fa]/50 shadow-[0_6px_0_#0f276b,0_10px_18px_rgba(0,0,0,0.45),inset_0_2px_1px_rgba(255,255,255,0.28)]'
      : color === 'rose'
        ? active
          ? 'from-[#fb7185] to-[#e11d48] border-[#fecdd3] shadow-[0_0_20px_rgba(244,63,94,0.65),inset_0_2px_4px_rgba(255,255,255,0.3)]'
          : 'from-[#f43f5e] to-[#be123c] border-[#fda4af]/45 shadow-[0_6px_0_#650821,0_10px_18px_rgba(0,0,0,0.45),inset_0_2px_1px_rgba(255,255,255,0.28)]'
        : active
          ? 'from-[#34d399] to-[#059669] border-[#a7f3d0] shadow-[0_0_18px_rgba(16,185,129,0.65),inset_0_2px_4px_rgba(255,255,255,0.3)]'
          : 'from-[#10b981] to-[#047857] border-[#6ee7b7]/45 shadow-[0_5px_0_#034431,0_8px_14px_rgba(0,0,0,0.45),inset_0_2px_1px_rgba(255,255,255,0.25)]';

  return (
    <button
      type="button"
      aria-label={sublabel}
      onPointerDown={onPress}
      onPointerUp={onRelease}
      onPointerCancel={onRelease}
      onLostPointerCapture={onRelease}
      className={`flex flex-col items-center justify-center rounded-full border-2 bg-gradient-to-b text-white touch-none select-none cursor-pointer transition-transform duration-75 ${sizeClass} ${palette} ${
        active ? 'translate-y-[4px] scale-[0.97]' : ''
      }`}
    >
      <span
        className={`font-pixel font-bold leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)] ${
          large ? 'text-[14px]' : 'text-[11px]'
        }`}
      >
        {label}
      </span>
      <span
        className={`font-mono-tech font-bold tracking-wider text-white/90 ${
          large ? 'mt-1 text-[10px]' : 'mt-0.5 text-[8.5px]'
        }`}
      >
        {sublabel}
      </span>
    </button>
  );
}

function VentGrille({
  side,
  large = false,
}: {
  side: 'left' | 'right';
  large?: boolean;
}) {
  // Bold graduated molded vent slots styled like the FDD/HDD louver vents
  const heights = large
    ? side === 'left'
      ? [38, 46, 54, 62, 66, 66, 62, 54, 46]
      : [46, 54, 62, 66, 66, 62, 54, 46, 38]
    : side === 'left'
      ? [24, 30, 36, 40, 38, 32]
      : [32, 38, 40, 36, 30, 24];

  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center ${large ? 'gap-2.5' : 'gap-1.5'} ${
        side === 'left' ? '-rotate-[20deg]' : 'rotate-[20deg]'
      }`}
    >
      {heights.map((h, idx) => (
        <span
          key={idx}
          style={{ height: h }}
          className={`rounded-full border border-[#11161e] bg-[#0f131a] shadow-[inset_0_2px_4px_#0c1017,0_1px_0_#4c5d75] ${
            large ? 'w-[10px]' : 'w-[7px]'
          }`}
        />
      ))}
    </div>
  );
}

interface HandheldArcadePlayerProps {
  cartridge: CraftCartridge;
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
  activeSceneId,
  isPlaying,
  resetNonce,
  fps,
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
  const { isMobileOrTablet, isLandscapeLocked, isTabletPortrait, tryLockPortrait } =
    usePortraitLock({ unlockOnUnmount: unlockOrientationOnUnmount });
  const [forceShowDeck, setForceShowDeck] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);

  // Separate tracked states for continuous D-Pad and multi-touch action buttons
  const [dpadDirs, setDpadDirs] = useState<DpadDirs>(EMPTY_DIRS);
  const prevDpadDirsRef = useRef<DpadDirs>(EMPTY_DIRS);
  const activeActionPointersRef = useRef<Map<number, KeyBinding>>(new Map());
  const [pressedActionCodes, setPressedActionCodes] = useState<ReadonlySet<string>>(() => new Set());

  const stageWidth = cartridge.projectConfig?.stageWidth ?? 320;
  const stageHeight = cartridge.projectConfig?.stageHeight ?? 180;
  const scenes = cartridge.projectConfig?.scenes;
  const startSceneId = cartridge.projectConfig?.startSceneId;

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
      if (fs && isMobileOrTablet) {
        tryLockPortrait();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, [isMobileOrTablet, tryLockPortrait]);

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
      if (isMobileOrTablet) {
        tryLockPortrait();
      }
    } catch {
      // Ignore fullscreen denial (e.g. iOS Safari or iframe sandbox)
    }
  }, [isMobileOrTablet, tryLockPortrait]);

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

  const showHandheldDeck = isMobileOrTablet || forceShowDeck;

  // Automatically release keys and pause gameplay whenever a phone/tablet is turned to landscape
  useEffect(() => {
    if (isLandscapeLocked) {
      releaseAllKeys();
      if (isPlaying) {
        onPause();
      }
    }
  }, [isLandscapeLocked, isPlaying, onPause, releaseAllKeys]);

  const handleExitClean = () => {
    releaseAllKeys();
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      void toggleFullscreen();
    }
    onExit();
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

  // --- Portrait "Pulsar Pocket" Handheld Shell OR Desktop Console Player ---
  const desktopFull = isFullscreen && !showHandheldDeck;

  return (
    <div
      ref={rootRef}
      className={`fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col items-center overflow-hidden text-[#f1f5f9] select-none ${
        desktopFull
          ? 'justify-center bg-black'
          : showHandheldDeck
            ? 'justify-between bg-gradient-to-b from-[#2b3443] via-[#202733] to-[#181e28]'
            : 'justify-between bg-[#0a0f1c]'
      }`}
    >
      {/* Background artwork on Desktop player matching the Arcade browser & Landing Page values */}
      {!showHandheldDeck && !desktopFull && !bgFailed && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0a0f1c] select-none"
        >
          <img
            src={PLAYER_BG_WALLPAPER_SRC}
            alt=""
            onError={() => setBgFailed(true)}
            className="h-full w-full object-cover object-right-bottom opacity-[0.62] brightness-[0.95] saturate-[1.05]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0b0f18]/30 via-[#0d121d]/40 to-[#0b0f18]/58" />
        </div>
      )}

      {/* Subtle corner transport pill in Desktop Fullscreen */}
      {desktopFull && (
        <div className="fixed top-3 right-3 z-30 flex items-center gap-1.5 rounded-full border border-white/15 bg-[#0a0f1c]/70 p-1 opacity-45 backdrop-blur-md transition-opacity duration-150 hover:opacity-100">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            title={isPlaying ? 'Pause' : 'Play'}
            className="flex h-8 w-8 items-center justify-center rounded-full text-white hover:bg-white/15 cursor-pointer"
          >
            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
          </button>
          <button
            type="button"
            onClick={onRestart}
            aria-label="Restart game"
            title="Restart"
            className="flex h-8 w-8 items-center justify-center rounded-full text-white hover:bg-white/15 cursor-pointer"
          >
            <RotateCcw size={13} />
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label="Exit fullscreen"
            title="Exit fullscreen (Esc)"
            className="flex h-8 items-center gap-1 rounded-full bg-white/12 px-2.5 font-pixel text-[7.5px] font-bold text-white hover:bg-white/22 cursor-pointer"
          >
            <Minimize2 size={12} />
            <span>EXIT</span>
          </button>
        </div>
      )}

      {/* Top Pocket Header Strip */}
      {!desktopFull && (
        <header
          className={`relative z-10 flex w-full shrink-0 items-center justify-between gap-2 px-3 pt-[max(0.6rem,env(safe-area-inset-top))] pb-1.5 ${
            isTabletPortrait ? 'max-w-[760px] px-5 pt-3 pb-2' : 'max-w-[580px] lg:max-w-[1020px]'
          }`}
        >
          <button
            type="button"
            onClick={handleExitClean}
            className={
              showHandheldDeck
                ? 'inline-flex h-8 shrink-0 items-center gap-1 rounded-[6px] border-2 border-[#11161e] bg-gradient-to-b from-[#455268] to-[#2b3443] px-3 font-pixel text-[8px] font-bold text-[#f1f5f9] shadow-[0_2px_0_#11161e,inset_0_1px_0_#677b96] hover:from-[#52627b] hover:to-[#323c4d] active:translate-y-[1px] cursor-pointer'
                : 'inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-white/15 bg-[#0b101b]/75 px-3 font-pixel text-[8px] font-bold text-[#f2f4f8] shadow-sm hover:bg-white/15 cursor-pointer'
            }
          >
            <ArrowLeft size={12} />
            <span>BACK</span>
          </button>

          <div className="min-w-0 text-center">
            <p className="truncate font-pixel text-[10px] font-bold tracking-wider text-[#f8fafc]">
              {cartridge.title}
            </p>
            <p className={`font-mono-tech text-[9.5px] ${showHandheldDeck ? 'text-[#94a3b8]' : 'text-[#94a3b8]'}`}>
              {stageWidth}×{stageHeight} · {fps} FPS
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {!isMobileOrTablet && (
              <button
                type="button"
                onClick={() => setForceShowDeck((v) => !v)}
                aria-label="Toggle handheld controls"
                title="Toggle handheld controls"
                className={`inline-flex h-8 w-8 items-center justify-center rounded-full border cursor-pointer ${
                  forceShowDeck
                    ? 'border-[#38bdf8] bg-[#0284c7]/40 text-[#bae6fd]'
                    : 'border-white/15 bg-[#0b101b]/75 text-[#cbd5e1] hover:bg-white/15'
                }`}
              >
                <Gamepad2 size={13} />
              </button>
            )}
            {fullscreenSupported && (
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                className={
                  showHandheldDeck
                    ? 'inline-flex h-8 w-8 items-center justify-center rounded-[6px] border-2 border-[#11161e] bg-gradient-to-b from-[#455268] to-[#2b3443] text-[#f1f5f9] shadow-[0_2px_0_#11161e,inset_0_1px_0_#677b96] hover:from-[#52627b] hover:to-[#323c4d] active:translate-y-[1px] cursor-pointer'
                    : 'inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#0b101b]/75 text-[#e2e8f0] hover:bg-white/15 cursor-pointer'
                }
              >
                {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              </button>
            )}
          </div>
        </header>
      )}

      {/* Main Molded Screen Bezel (fills top cleanly with zero black void, expands edge-to-edge in desktop fullscreen) */}
      <div
        className={`relative z-10 flex w-full min-h-0 flex-col items-center ${
          desktopFull
            ? 'h-full justify-center'
            : showHandheldDeck
              ? isTabletPortrait
                ? 'shrink-0 px-5 pt-1'
                : 'shrink-0 px-3 pt-1'
              : 'flex-1 justify-center px-3 pb-4 max-w-[1040px]'
        }`}
      >
        <div
          className={
            desktopFull
              ? 'flex h-full w-full items-center justify-center'
              : `w-full border-2 border-[#11161e] bg-gradient-to-b from-[#323c4d] via-[#27303e] to-[#1e2530] shadow-[0_14px_30px_rgba(0,0,0,0.52),inset_0_1px_0_#4c5d75,inset_0_-1px_0_#11161e] ${
                  showHandheldDeck
                    ? isTabletPortrait
                      ? 'max-w-[740px] rounded-[20px] p-3.5'
                      : 'max-w-[560px] rounded-[16px] p-2.5'
                    : 'max-w-[1020px] rounded-[16px] p-2.5'
                }`
          }
        >
          {/* Inner 16:9 Display Glass */}
          <div
            className={
              desktopFull
                ? 'relative aspect-[16/9] max-h-[100dvh] w-full max-w-[calc(100dvh*16/9)] overflow-hidden bg-black'
                : 'relative aspect-[16/9] w-full overflow-hidden rounded-[6px] border-2 border-[#11161e] bg-[#0f131a] shadow-[inset_0_2px_6px_#0c1017]'
            }
          >
            {stageElement}
          </div>

          {/* Lower Bezel Etching: Power LED + PULSAR POCKET + Retro Color Stripe Emblem */}
          {!desktopFull && (
            <div className={`flex items-center justify-between gap-2 px-1.5 ${isTabletPortrait ? 'mt-2.5' : 'mt-2'}`}>
              <div className="flex flex-1 items-center justify-start gap-1.5">
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full border border-[#0f131a] ${
                    isPlaying
                      ? 'bg-gradient-to-br from-[#86efac] via-[#22c55e] to-[#15803d] shadow-[0_0_8px_rgba(34,197,94,0.75),inset_0_1px_1px_rgba(255,255,255,0.65)]'
                      : 'bg-[#56282e] shadow-[inset_0_1px_2px_rgba(0,0,0,0.75)]'
                  }`}
                />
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
          )}
        </div>

        {/* Desktop-only utility row beneath bezel (on Handheld Deck these live inside the top of the molded deck) */}
        {!desktopFull && !showHandheldDeck && (
          <div className="mt-3.5 flex flex-nowrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/15 bg-[#0e1421] px-4 font-pixel text-[8px] font-bold tracking-widest text-[#cbd5e1] shadow-[0_3px_0_#06090f,inset_0_1px_0_rgba(255,255,255,0.12)] active:translate-y-[2px] cursor-pointer"
            >
              <RotateCcw size={11} />
              <span>SELECT · RESET</span>
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-4 font-pixel text-[8px] font-bold tracking-widest shadow-[0_3px_0_#06090f,inset_0_1px_0_rgba(255,255,255,0.15)] active:translate-y-[2px] cursor-pointer ${
                isPlaying
                  ? 'border-[#38bdf8]/45 bg-[#122644] text-[#bae6fd]'
                  : 'border-amber-400/50 bg-amber-950/75 text-amber-200'
              }`}
            >
              {isPlaying ? <Pause size={11} /> : <Play size={11} />}
              <span>{isPlaying ? 'START · PAUSE' : 'START · PLAY'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Bottom Molded Control Deck (Phone & Tablet Portrait — always unified with screen, zero dead black gap) */}
      {showHandheldDeck && (
        <section
          aria-label="Handheld Controls"
          className={`relative z-10 flex w-full flex-1 min-h-0 flex-col justify-between bg-gradient-to-b from-[#323c4d] via-[#27303e] to-[#1e2530] border-t-2 border-[#11161e] shadow-[inset_0_1px_0_#4c5d75,0_-8px_24px_rgba(0,0,0,0.42)] pb-[max(1rem,env(safe-area-inset-bottom))] ${
            isTabletPortrait
              ? 'mt-4 max-w-[740px] rounded-t-[24px] border-x-2 px-9 pt-6'
              : 'mt-3 max-w-[560px] rounded-t-[18px] px-4 pt-3.5'
          }`}
        >
          {/* Single-row angled SELECT / START utility keys styled like hardware bezel buttons */}
          <div className="flex flex-nowrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onRestart}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[6px] border-2 border-[#11161e] bg-gradient-to-b from-[#455268] to-[#2b3443] font-pixel font-bold tracking-widest text-[#e2e8f0] shadow-[0_3px_0_#11161e,inset_0_1px_0_#677b96] hover:from-[#52627b] hover:to-[#323c4d] active:translate-y-[2px] cursor-pointer ${
                isTabletPortrait ? 'h-9 px-5 text-[8.5px]' : 'h-7 px-3.5 text-[7.5px]'
              }`}
            >
              <RotateCcw size={isTabletPortrait ? 12 : 10} />
              <span>SELECT · RESET</span>
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[6px] border-2 font-pixel font-bold tracking-widest shadow-[0_3px_0_#11161e,inset_0_1px_0_rgba(125,211,252,0.3)] active:translate-y-[2px] cursor-pointer ${
                isTabletPortrait ? 'h-9 px-5 text-[8.5px]' : 'h-7 px-3.5 text-[7.5px]'
              } ${
                isPlaying
                  ? 'border-[#11161e] bg-[#16202e] text-[#e0f2fe]'
                  : 'border-[#f59e0b]/60 bg-[#3a2a14] text-[#fde68a]'
              }`}
            >
              {isPlaying ? (
                <Pause size={isTabletPortrait ? 12 : 10} />
              ) : (
                <Play size={isTabletPortrait ? 12 : 10} />
              )}
              <span>{isPlaying ? 'START · PAUSE' : 'START · PLAY'}</span>
            </button>
          </div>

          {/* Main Thumb Control Row */}
          <div
            className={`my-auto flex w-full items-center justify-between gap-3 ${
              isTabletPortrait ? 'px-2 py-4 max-h-[380px]' : 'py-2'
            }`}
          >
            {/* Continuous 1-Piece Tactile D-Pad in subtle FDD-style recessed well */}
            <div
              className={
                isTabletPortrait
                  ? 'flex items-center justify-center rounded-full border-2 border-[#11161e] bg-gradient-to-b from-[#181e28] to-[#252e3c] p-3 shadow-[inset_0_4px_10px_#0c1017,0_1px_0_#4c5d75]'
                  : ''
              }
            >
              <TactileDpad
                size={isTabletPortrait ? 196 : 146}
                activeDirs={dpadDirs}
                onChangeDirs={handleDpadDirsChange}
              />
            </div>

            {/* Ergonomic Angled Action Buttons (Thumb Arc) */}
            <div
              className={
                isTabletPortrait
                  ? 'relative h-[220px] w-[224px] shrink-0 rounded-[32px] border-2 border-[#11161e] bg-gradient-to-b from-[#181e28] to-[#252e3c] p-2 shadow-[inset_0_4px_10px_#0c1017,0_1px_0_#4c5d75]'
                  : 'relative h-[162px] w-[156px] shrink-0'
              }
            >
              <div className={isTabletPortrait ? 'absolute top-2.5 left-9' : 'absolute top-0 left-5'}>
                <ActionButton
                  label="Y"
                  sublabel="BEAM"
                  color="emerald"
                  sizeClass={isTabletPortrait ? 'h-[66px] w-[66px]' : 'h-[54px] w-[54px]'}
                  large={isTabletPortrait}
                  active={pressedActionCodes.has(ACTION_KEYS.beam.code)}
                  onPress={handleActionPress(ACTION_KEYS.beam)}
                  onRelease={handleActionRelease}
                />
              </div>
              <div className={isTabletPortrait ? 'absolute bottom-3 left-3' : 'absolute bottom-2 left-0'}>
                <ActionButton
                  label="B"
                  sublabel="FIRE"
                  color="rose"
                  sizeClass={isTabletPortrait ? 'h-[84px] w-[84px]' : 'h-[68px] w-[68px]'}
                  large={isTabletPortrait}
                  active={pressedActionCodes.has(ACTION_KEYS.fire.code)}
                  onPress={handleActionPress(ACTION_KEYS.fire)}
                  onRelease={handleActionRelease}
                />
              </div>
              <div className={isTabletPortrait ? 'absolute right-3 bottom-14' : 'absolute right-0 bottom-10'}>
                <ActionButton
                  label="A"
                  sublabel="JUMP"
                  color="blue"
                  sizeClass={isTabletPortrait ? 'h-[90px] w-[90px]' : 'h-[72px] w-[72px]'}
                  large={isTabletPortrait}
                  active={pressedActionCodes.has(ACTION_KEYS.jump.code)}
                  onPress={handleActionPress(ACTION_KEYS.jump)}
                  onRelease={handleActionRelease}
                />
              </div>
            </div>
          </div>

          {/* Bottom Hardware Strip: Bold Twin Molded Cooling/Speaker Vents + Embossed PULSAR Emblem */}
          <div
            className={`flex items-center justify-between gap-2 ${
              isTabletPortrait ? 'px-3 pt-4 pb-3' : 'px-1.5 pt-3 pb-2'
            }`}
          >
            <VentGrille side="left" large={isTabletPortrait} />

            <div
              className={`flex shrink-0 items-center rounded-[6px] border-2 border-[#11161e] bg-[#16202e] shadow-[inset_0_2px_6px_#0c1017,0_1px_0_#4c5d75] ${
                isTabletPortrait ? 'gap-2.5 px-5 py-2' : 'gap-2 px-3 py-1.5'
              }`}
            >
              <PulsarLogo size={isTabletPortrait ? 28 : 20} pulse="idle" />
              <div className="flex flex-col leading-none">
                <span
                  className={`font-pixel font-bold tracking-[0.22em] text-[#e0f2fe] ${
                    isTabletPortrait ? 'text-[12px]' : 'text-[9px]'
                  }`}
                >
                  PULSAR
                </span>
                <span
                  className={`font-mono-tech tracking-[0.2em] text-[#7dd3fc]/80 ${
                    isTabletPortrait ? 'mt-0.5 text-[8px]' : 'mt-0.5 text-[6.5px]'
                  }`}
                >
                  EHB-64 · 320×180
                </span>
              </div>
            </div>

            <VentGrille side="right" large={isTabletPortrait} />
          </div>
        </section>
      )}

      {/* Portrait Mode Lock Overlay (shown on Phone & Tablet when rotated to Landscape; game stays mounted & paused) */}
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
