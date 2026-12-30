import { useCallback, useEffect, useRef, useState } from 'react';
import { useMotionValue, useSpring } from 'motion/react';

interface DragOffset {
  x: number;
  y: number;
}

const TOP_BAR_CLEARANCE = 28;
const BOTTOM_BAR_CLEARANCE = 44;
const MIN_VISIBLE_X = 120;
const WOBBLE_SPRING_CFG = { stiffness: 320, damping: 16, mass: 0.55 };

export function useDraggableDialog<T extends HTMLElement = HTMLDivElement>(
  resetKey: string | boolean | null | undefined,
  initialOffset?: DragOffset,
  wobblyWindows = true
) {
  const initX = initialOffset?.x ?? 0;
  const initY = initialOffset?.y ?? 0;
  const [offset, setOffset] = useState<DragOffset>({ x: initX, y: initY });
  const [isDragging, setIsDragging] = useState(false);
  const [wobbleOrigin, setWobbleOrigin] = useState<string>('50% 18px');
  const dialogRef = useRef<T | null>(null);
  const offsetRef = useRef<DragOffset>({ x: initX, y: initY });
  const cleanupRef = useRef<(() => void) | null>(null);
  const wobbleIdleTimerRef = useRef<number | null>(null);
  const wobblyEnabledRef = useRef(wobblyWindows);
  wobblyEnabledRef.current = wobblyWindows;

  const wobbleSkewXTarget = useMotionValue(0);
  const wobbleSkewYTarget = useMotionValue(0);
  const wobbleRotateTarget = useMotionValue(0);
  const wobbleSkewX = useSpring(wobbleSkewXTarget, WOBBLE_SPRING_CFG);
  const wobbleSkewY = useSpring(wobbleSkewYTarget, WOBBLE_SPRING_CFG);
  const wobbleRotate = useSpring(wobbleRotateTarget, WOBBLE_SPRING_CFG);

  const resetWobble = useCallback(() => {
    if (wobbleIdleTimerRef.current !== null) {
      window.clearTimeout(wobbleIdleTimerRef.current);
      wobbleIdleTimerRef.current = null;
    }
    wobbleSkewXTarget.set(0);
    wobbleSkewYTarget.set(0);
    wobbleRotateTarget.set(0);
  }, [wobbleSkewXTarget, wobbleSkewYTarget, wobbleRotateTarget]);

  useEffect(() => {
    cleanupRef.current?.();
    cleanupRef.current = null;
    offsetRef.current = { x: initX, y: initY };
    setOffset({ x: initX, y: initY });
    setIsDragging(false);
    resetWobble();
  }, [resetKey, initX, initY, resetWobble]);

  useEffect(() => {
    if (!wobblyWindows) {
      resetWobble();
    }
  }, [wobblyWindows, resetWobble]);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      resetWobble();
    };
  }, [resetWobble]);

  const handleTitlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      if ((e.target as HTMLElement).closest('button, input, a, textarea, select')) return;

      e.preventDefault();
      e.stopPropagation();

      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const origX = offsetRef.current.x;
      const origY = offsetRef.current.y;
      const rect = dialogRef.current?.getBoundingClientRect();

      // Base (untranslated) bounding box for accurate viewport clamping
      const baseLeft = rect ? rect.left - origX : 0;
      const baseTop = rect ? rect.top - origY : 0;
      const width = rect?.width ?? 360;

      const grabFracX = rect
        ? Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, width)))
        : 0.5;
      const grabPxY = rect ? Math.max(0, Math.min(36, e.clientY - rect.top)) : 18;
      setWobbleOrigin(`${Math.round(grabFracX * 100)}% ${Math.round(grabPxY)}px`);

      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let lastX = e.clientX;
      let lastY = e.clientY;
      let lastT = performance.now();

      setIsDragging(true);

      const handleMove = (moveEvent: PointerEvent) => {
        const dx = moveEvent.clientX - startClientX;
        const dy = moveEvent.clientY - startClientY;

        let nextX = origX + dx;
        let nextY = origY + dy;

        if (rect) {
          const minX = MIN_VISIBLE_X - width - baseLeft;
          const maxX = window.innerWidth - MIN_VISIBLE_X - baseLeft;
          const minY = TOP_BAR_CLEARANCE - baseTop;
          const maxY = window.innerHeight - BOTTOM_BAR_CLEARANCE - 36 - baseTop;

          nextX = Math.max(minX, Math.min(maxX, nextX));
          nextY = Math.max(minY, Math.min(maxY, nextY));
        }

        const clamped = { x: Math.round(nextX), y: Math.round(nextY) };
        offsetRef.current = clamped;
        setOffset(clamped);

        if (wobblyEnabledRef.current && !reducedMotion) {
          const t = performance.now();
          const dt = Math.max(8, t - lastT);
          const vx = ((moveEvent.clientX - lastX) / dt) * 16.6;
          const vy = ((moveEvent.clientY - lastY) / dt) * 16.6;
          lastX = moveEvent.clientX;
          lastY = moveEvent.clientY;
          lastT = t;

          const clampVal = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
          const lever = grabFracX - 0.5;
          wobbleSkewXTarget.set(clampVal(-vx * 0.16, -8.5, 8.5));
          wobbleSkewYTarget.set(clampVal(lever * vy * 0.055, -2.0, 2.0));
          wobbleRotateTarget.set(clampVal(vx * 0.042 + lever * vy * 0.095, -3.2, 3.2));

          if (wobbleIdleTimerRef.current !== null) {
            window.clearTimeout(wobbleIdleTimerRef.current);
          }
          wobbleIdleTimerRef.current = window.setTimeout(() => {
            wobbleIdleTimerRef.current = null;
            wobbleSkewXTarget.set(0);
            wobbleSkewYTarget.set(0);
            wobbleRotateTarget.set(0);
          }, 55);
        }
      };

      const cleanup = () => {
        setIsDragging(false);
        resetWobble();
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', cleanup);
        window.removeEventListener('pointercancel', cleanup);
        cleanupRef.current = null;
      };

      cleanupRef.current?.();
      cleanupRef.current = cleanup;
      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', cleanup);
      window.addEventListener('pointercancel', cleanup);
    },
    [resetWobble, wobbleRotateTarget, wobbleSkewXTarget, wobbleSkewYTarget]
  );

  return {
    dialogRef,
    offset,
    isDragging,
    handleTitlePointerDown,
    dragStyle: {
      transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
    },
    wobbleStyle: {
      transformOrigin: wobbleOrigin,
      skewX: wobbleSkewX,
      skewY: wobbleSkewY,
      rotate: wobbleRotate,
    },
  };
}
