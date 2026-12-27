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

/**
 * Multi-touch friendly retro D-Pad and action buttons for phones & tablets.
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
    `pointer-events-auto flex h-11 w-11 items-center justify-center rounded-md border touch-none select-none transition-colors ${
      pressedCodes.has(code)
        ? 'border-cyan-300 bg-cyan-500/55 text-white'
        : 'border-white/25 bg-[#090D16]/65 text-white/85 active:bg-cyan-500/50'
    }`;

  const actionBtnClass = (code: string, tint: 'amber' | 'rose' | 'cyan') => {
    const activeStyles =
      tint === 'amber'
        ? 'border-amber-300 bg-amber-500/70 text-white'
        : tint === 'rose'
          ? 'border-rose-300 bg-rose-500/70 text-white'
          : 'border-cyan-300 bg-cyan-500/70 text-white';
    const idleStyles =
      tint === 'amber'
        ? 'border-amber-300/45 bg-[#090D16]/70 text-amber-200'
        : tint === 'rose'
          ? 'border-rose-300/45 bg-[#090D16]/70 text-rose-200'
          : 'border-cyan-300/45 bg-[#090D16]/70 text-cyan-200';
    return `pointer-events-auto flex items-center justify-center rounded-full border-2 font-pixel text-[9px] font-bold tracking-wider touch-none select-none shadow-lg transition-colors ${
      pressedCodes.has(code) ? activeStyles : idleStyles
    }`;
  };

  return (
    <div
      aria-label="Touch Gamepad Controls"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between p-3 sm:p-4"
    >
      {/* D-Pad */}
      <div className="grid grid-cols-3 grid-rows-3 gap-1">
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
          <ChevronUp size={18} />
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
          <ChevronLeft size={18} />
        </button>
        <div className="flex h-11 w-11 items-center justify-center rounded-md border border-white/10 bg-[#090D16]/35" />
        <button
          type="button"
          aria-label="Move Right"
          onPointerDown={handlePress(DPAD_KEYS.right)}
          onPointerUp={handleRelease}
          onPointerCancel={handleRelease}
          onLostPointerCapture={handleRelease}
          className={dpadBtnClass(DPAD_KEYS.right.code)}
        >
          <ChevronRight size={18} />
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
          <ChevronDown size={18} />
        </button>
        <div />
      </div>

      {/* Action Buttons: BEAM (E), FIRE (F), JUMP (Space) */}
      <div className="flex items-end gap-2">
        <button
          type="button"
          aria-label="Beam Attack"
          onPointerDown={handlePress(ACTION_KEYS.beam)}
          onPointerUp={handleRelease}
          onPointerCancel={handleRelease}
          onLostPointerCapture={handleRelease}
          className={`${actionBtnClass(ACTION_KEYS.beam.code, 'cyan')} h-12 w-12 mb-7`}
        >
          BEAM
        </button>
        <button
          type="button"
          aria-label="Fire Weapon"
          onPointerDown={handlePress(ACTION_KEYS.fire)}
          onPointerUp={handleRelease}
          onPointerCancel={handleRelease}
          onLostPointerCapture={handleRelease}
          className={`${actionBtnClass(ACTION_KEYS.fire.code, 'rose')} h-14 w-14 mb-2`}
        >
          FIRE
        </button>
        <button
          type="button"
          aria-label="Jump"
          onPointerDown={handlePress(ACTION_KEYS.jump)}
          onPointerUp={handleRelease}
          onPointerCancel={handleRelease}
          onLostPointerCapture={handleRelease}
          className={`${actionBtnClass(ACTION_KEYS.jump.code, 'amber')} h-14 w-14`}
        >
          JUMP
        </button>
      </div>
    </div>
  );
}
