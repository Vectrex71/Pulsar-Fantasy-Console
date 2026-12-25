import { useCallback, useEffect, useRef, useState } from 'react';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
  durationMs: number;
}

const MAX_VISIBLE_TOASTS = 3;

function inferToastVariant(msg: string): ToastVariant {
  const lower = msg.toLowerCase();
  if (
    lower.includes('failed') ||
    lower.includes('invalid') ||
    lower.includes('could not') ||
    lower.includes('error')
  ) {
    return 'error';
  }
  if (
    lower.includes('cannot') ||
    lower.includes('maximum') ||
    lower.includes('cancelled') ||
    lower.includes('first to capture')
  ) {
    return 'warning';
  }
  if (
    lower.includes('saved') ||
    lower.includes('synced') ||
    lower.includes('exported') ||
    lower.includes('imported') ||
    lower.includes('created') ||
    lower.includes('captured') ||
    lower.includes('placed') ||
    lower.includes('applied') ||
    lower.includes('restored') ||
    lower.includes('published') ||
    lower.includes('added')
  ) {
    return 'success';
  }
  return 'info';
}

export function useToast(durationMs = 3600) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<Map<number, number>>(new Map());

  const dismissToast = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (msg: string) => {
      const id = nextIdRef.current;
      nextIdRef.current += 1;
      const entry: ToastItem = {
        id,
        message: msg,
        variant: inferToastVariant(msg),
        durationMs,
      };

      setToasts((prev) => {
        const next = [...prev, entry];
        if (next.length > MAX_VISIBLE_TOASTS) {
          const evicted = next.slice(0, next.length - MAX_VISIBLE_TOASTS);
          evicted.forEach((old) => {
            const oldTimer = timersRef.current.get(old.id);
            if (oldTimer !== undefined) {
              window.clearTimeout(oldTimer);
              timersRef.current.delete(old.id);
            }
          });
          return next.slice(-MAX_VISIBLE_TOASTS);
        }
        return next;
      });

      const timer = window.setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, durationMs);
      timersRef.current.set(id, timer);
    },
    [durationMs]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const toast = toasts.length > 0 ? toasts[toasts.length - 1].message : null;

  return { toast, toasts, showToast, dismissToast };
}
