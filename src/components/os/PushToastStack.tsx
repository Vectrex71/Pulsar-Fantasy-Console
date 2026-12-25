import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Bell, Check, AlertTriangle, X } from 'lucide-react';
import type { ToastItem, ToastVariant } from '../../os/hooks/useToast';

interface PushToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}

const VARIANT_META: Record<
  ToastVariant,
  { title: string; badgeBg: string; barColor: string }
> = {
  info: {
    title: 'SYSTEM NOTICE',
    badgeBg: 'var(--craft-accent)',
    barColor: 'var(--craft-accent)',
  },
  success: {
    title: 'PULSAR OK',
    badgeBg: 'var(--craft-success)',
    barColor: 'var(--craft-success)',
  },
  warning: {
    title: 'HEADS UP',
    badgeBg: 'var(--craft-warning)',
    barColor: 'var(--craft-warning)',
  },
  error: {
    title: 'SYSTEM ALERT',
    badgeBg: 'var(--craft-danger)',
    barColor: 'var(--craft-danger)',
  },
};

function VariantIcon({ variant }: { variant: ToastVariant }) {
  if (variant === 'success') {
    return <Check size={11} strokeWidth={3} className="text-white" />;
  }
  if (variant === 'warning' || variant === 'error') {
    return <AlertTriangle size={11} strokeWidth={2.5} className="text-white" />;
  }
  return <Bell size={11} strokeWidth={2.5} className="text-white" />;
}

export function PushToastStack({ toasts, onDismiss }: PushToastStackProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed bottom-[104px] right-3 z-[1250] flex w-[320px] max-w-[calc(100vw-24px)] flex-col items-end gap-2"
    >
      <AnimatePresence initial={false}>
        {toasts.map((item) => {
          const meta = VARIANT_META[item.variant];
          return (
            <motion.div
              key={item.id}
              layout="position"
              role="status"
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, x: 380, scale: 0.94 }
              }
              animate={
                prefersReducedMotion
                  ? { opacity: 1, transition: { duration: 0.12 } }
                  : {
                      opacity: 1,
                      x: 0,
                      scale: 1,
                      transition: {
                        x: {
                          type: 'spring',
                          stiffness: 440,
                          damping: 18,
                          mass: 0.85,
                        },
                        scale: {
                          type: 'spring',
                          stiffness: 460,
                          damping: 20,
                        },
                        opacity: { duration: 0.16, ease: 'easeOut' },
                        layout: {
                          type: 'spring',
                          stiffness: 420,
                          damping: 28,
                        },
                      },
                    }
              }
              exit={
                prefersReducedMotion
                  ? { opacity: 0, transition: { duration: 0.12 } }
                  : {
                      opacity: [1, 1, 0],
                      x: [0, -14, 380],
                      scale: [1, 1.02, 0.94],
                      transition: {
                        duration: 0.34,
                        times: [0, 0.26, 1],
                        ease: ['easeOut', [0.55, 0.05, 0.88, 0.2]],
                      },
                    }
              }
              className="neu-window pointer-events-auto relative w-full overflow-hidden select-none"
            >
              {/* Compact 16-bit PULSAR Title Strip */}
              <div className="craft-titlebar-active flex h-5 items-center justify-between px-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    style={{ backgroundColor: meta.badgeBg }}
                    className="flex h-3.5 w-3.5 shrink-0 items-center justify-center border border-[var(--craft-ink-border)]"
                  >
                    <VariantIcon variant={item.variant} />
                  </span>
                  <span className="font-pixel text-[8px] font-bold tracking-wider text-[var(--craft-titlebar-text)] truncate">
                    {meta.title}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onDismiss(item.id)}
                  aria-label="Dismiss notification"
                  title="Dismiss"
                  className="craft-titlebar-btn flex h-3.5 w-3.5 shrink-0 items-center justify-center cursor-pointer"
                >
                  <X size={9} strokeWidth={3} />
                </button>
              </div>

              {/* Message Body */}
              <div className="flex items-start gap-2 bg-[var(--craft-elevated)] px-2.5 py-2 font-mono-tech text-[11px] font-semibold leading-snug text-[var(--craft-text)]">
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: meta.badgeBg }}
                  className="mt-1 h-2 w-2 shrink-0 border border-[var(--craft-ink-border)]"
                />
                <span className="min-w-0 break-words">{item.message}</span>
              </div>

              {/* GPU-composited lifetime drain bar */}
              <div className="h-[3px] w-full border-t border-[var(--craft-ink-border)] bg-[var(--craft-surface)]">
                <motion.div
                  aria-hidden="true"
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.01 }
                      : { duration: item.durationMs / 1000, ease: 'linear' }
                  }
                  style={{ backgroundColor: meta.barColor, transformOrigin: 'left center' }}
                  className="h-full w-full"
                />
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
