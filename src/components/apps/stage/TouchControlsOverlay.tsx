import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';

interface TouchControlsOverlayProps {
  visible: boolean;
}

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

function TriangleGlyph({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <polygon points="12 4 21 19 3 19" />
    </svg>
  );
}

function CircleGlyph({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="8" />
    </svg>
  );
}

function CrossGlyph({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.75}
      strokeLinecap="round"
      className={className}
      aria-hidden="true"
    >
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </svg>
  );
}

/**
 * Multi-touch friendly translucent white D-Pad and oversized action buttons
 * with colored geometric glyphs for comfortable phone & tablet play.
 * Tracks active pointer IDs per key so simultaneous Jump + Run + Fire never stick.
 */
export function TouchControlsOverlay({ visible }: TouchControlsOverlayProps) {
  const activePointersRef = useRef<Map<number, KeyBinding>>(new Map());
  const [pressedCodes, setPressedCodes] = useState<ReadonlySet<string>>(() => new Set());

  const syncPressed = useCallback(() => {
    const next = new Set<string>();
    for (const b of activePointersRef.current.values()) {
      next.add(b.code);
    }
    setPressedCodes(next);
  }, []);

  const releaseAll = useCallback(() => {
    const seen = new Set<string>();
    for (const binding of activePointersRef.current.values()) {
      if (!seen.has(binding.code)) {
        seen.add(binding.code);
        emitKey(binding, 'keyup');
      }
    }
    activePointersRef.current.clear();
    setPressedCodes(new Set());
  }, []);

  useEffect(() => {
    if (!visible) releaseAll();
    return () => releaseAll();
  }, [visible, releaseAll]);

  const handlePress = useCallback(
    (binding: KeyBinding) => (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unavailable
      }
      const prev = activePointersRef.current.get(e.pointerId);
      if (prev && prev.code === binding.code) return;
      if (prev) emitKey(prev, 'keyup');

      const alreadyHeld = Array.from(activePointersRef.current.values()).some(
        (b) => b.code === binding.code
      );
      activePointersRef.current.set(e.pointerId, binding);
      if (!alreadyHeld) emitKey(binding, 'keydown');
      syncPressed();
    },
    [syncPressed]
  );

  const handleRelease = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const binding = activePointersRef.current.get(e.pointerId);
      if (!binding) return;
      activePointersRef.current.delete(e.pointerId);
      const stillHeld = Array.from(activePointersRef.current.values()).some(
        (b) => b.code === binding.code
      );
      if (!stillHeld) emitKey(binding, 'keyup');
      syncPressed();
    },
    [syncPressed]
  );

  if (!visible) return null;

  const dpadBtnClass = (code: string) =>
    `pointer-events-auto flex h-12 w-12 sm:h-16 sm:w-16 items-center justify-center rounded-xl border-2 backdrop-blur-sm touch-none select-none transition-all ${
      pressedCodes.has(code)
        ? 'border-white bg-white/45 text-white scale-95 shadow-[0_0_16px_rgba(255,255,255,0.55)]'
        : 'border-white/55 bg-white/18 text-white/95 shadow-lg'
    }`;

  const actionBtnClass = (code: string, tint: 'triangle' | 'circle' | 'cross') => {
    const activeStyles =
      tint === 'triangle'
        ? 'border-white bg-white/45 scale-95 shadow-[0_0_20px_rgba(52,211,153,0.75)]'
        : tint === 'circle'
          ? 'border-white bg-white/45 scale-95 shadow-[0_0_20px_rgba(251,113,133,0.75)]'
          : 'border-white bg-white/45 scale-95 shadow-[0_0_20px_rgba(96,165,250,0.75)]';
    const idleStyles = 'border-white/60 bg-white/18 shadow-lg';
    return `pointer-events-auto flex flex-col items-center justify-center gap-0.5 rounded-full border-2 backdrop-blur-sm touch-none select-none transition-all ${
      pressedCodes.has(code) ? activeStyles : idleStyles
    }`;
  };

  return (
    <div
      aria-label="Touch Gamepad Controls"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6"
    >
      {/* Oversized Translucent White D-Pad */}
      <div className="grid grid-cols-3 grid-rows-3 gap-1.5">
        <div />
        <button
          type="button"
          aria-label="Move Up"
          onPointerDown={handlePress(DPAD_KEYS.up)}
          onPointerUp={handleRelease}
          onPointerCancel={handleRelease}
          onLostPointerCapture={handleRelease}
          className={dpadBtnClass(DPAD_KEYS.up.code)}
        >
          <ChevronUp size={26} strokeWidth={2.5} />
        </button>
        <div />

        <button
          type="button"
          aria-label="Move Left"
          onPointerDown={handlePress(DPAD_KEYS.left)}
          onPointerUp={handleRelease}
          onPointerCancel={handleRelease}
          onLostPointerCapture={handleRelease}
          className={dpadBtnClass(DPAD_KEYS.left.code)}
        >
          <ChevronLeft size={26} strokeWidth={2.5} />
        </button>
        <div className="flex h-12 w-12 sm:h-16 sm:w-16 items-center justify-center rounded-xl border border-white/25 bg-white/10 backdrop-blur-sm" />
        <button
          type="button"
          aria-label="Move Right"
          onPointerDown={handlePress(DPAD_KEYS.right)}
          onPointerUp={handleRelease}
          onPointerCancel={handleRelease}
          onLostPointerCapture={handleRelease}
          className={dpadBtnClass(DPAD_KEYS.right.code)}
        >
          <ChevronRight size={26} strokeWidth={2.5} />
        </button>

        <div />
        <button
          type="button"
          aria-label="Move Down"
          onPointerDown={handlePress(DPAD_KEYS.down)}
          onPointerUp={handleRelease}
          onPointerCancel={handleRelease}
          onLostPointerCapture={handleRelease}
          className={dpadBtnClass(DPAD_KEYS.down.code)}
        >
          <ChevronDown size={26} strokeWidth={2.5} />
        </button>
        <div />
      </div>

      {/* Diamond-Inspired Translucent White Action Buttons with Colored Geometric Glyphs */}
      <div className="grid grid-cols-2 grid-rows-2 items-center justify-items-center gap-2 sm:gap-3">
        <button
          type="button"
          aria-label="Beam Attack"
          onPointerDown={handlePress(ACTION_KEYS.beam)}
          onPointerUp={handleRelease}
          onPointerCancel={handleRelease}
          onLostPointerCapture={handleRelease}
          className={`${actionBtnClass(ACTION_KEYS.beam.code, 'triangle')} col-span-2 h-[60px] w-[60px] sm:h-[72px] sm:w-[72px]`}
        >
          <TriangleGlyph className="h-6 w-6 sm:h-8 sm:w-8 text-emerald-300 drop-shadow-[0_1px_4px_rgba(16,185,129,0.7)]" />
          <span className="font-pixel text-[6.5px] font-bold tracking-wider text-white/95 sm:text-[7px]">
            BEAM
          </span>
        </button>
        <button
          type="button"
          aria-label="Fire Weapon"
          onPointerDown={handlePress(ACTION_KEYS.fire)}
          onPointerUp={handleRelease}
          onPointerCancel={handleRelease}
          onLostPointerCapture={handleRelease}
          className={`${actionBtnClass(ACTION_KEYS.fire.code, 'circle')} h-16 w-16 sm:h-[76px] sm:w-[76px]`}
        >
          <CircleGlyph className="h-6 w-6 sm:h-8 sm:w-8 text-rose-300 drop-shadow-[0_1px_4px_rgba(244,63,94,0.7)]" />
          <span className="font-pixel text-[6.5px] font-bold tracking-wider text-white/95 sm:text-[7px]">
            FIRE
          </span>
        </button>
        <button
          type="button"
          aria-label="Jump"
          onPointerDown={handlePress(ACTION_KEYS.jump)}
          onPointerUp={handleRelease}
          onPointerCancel={handleRelease}
          onLostPointerCapture={handleRelease}
          className={`${actionBtnClass(ACTION_KEYS.jump.code, 'cross')} h-16 w-16 sm:h-[76px] sm:w-[76px]`}
        >
          <CrossGlyph className="h-6 w-6 sm:h-8 sm:w-8 text-sky-300 drop-shadow-[0_1px_4px_rgba(56,189,248,0.7)]" />
          <span className="font-pixel text-[6.5px] font-bold tracking-wider text-white/95 sm:text-[7px]">
            JUMP
          </span>
        </button>
      </div>
    </div>
  );
}
