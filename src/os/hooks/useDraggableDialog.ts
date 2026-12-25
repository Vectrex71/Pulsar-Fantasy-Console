import { useCallback, useEffect, useRef, useState } from 'react';

interface DragOffset {
  x: number;
  y: number;
}

const TOP_BAR_CLEARANCE = 28;
const BOTTOM_BAR_CLEARANCE = 44;
const MIN_VISIBLE_X = 120;

export function useDraggableDialog<T extends HTMLElement = HTMLDivElement>(
  resetKey: string | boolean | null | undefined,
  initialOffset?: DragOffset
) {
  const initX = initialOffset?.x ?? 0;
  const initY = initialOffset?.y ?? 0;
  const [offset, setOffset] = useState<DragOffset>({ x: initX, y: initY });
  const [isDragging, setIsDragging] = useState(false);
  const dialogRef = useRef<T | null>(null);
  const offsetRef = useRef<DragOffset>({ x: initX, y: initY });
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    cleanupRef.current?.();
    cleanupRef.current = null;
    offsetRef.current = { x: initX, y: initY };
    setOffset({ x: initX, y: initY });
    setIsDragging(false);
  }, [resetKey, initX, initY]);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  const handleTitlePointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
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
    };

    const cleanup = () => {
      setIsDragging(false);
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
  }, []);

  return {
    dialogRef,
    offset,
    isDragging,
    handleTitlePointerDown,
    dragStyle: {
      transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
    },
  };
}
