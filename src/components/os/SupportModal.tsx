import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Coffee, X } from 'lucide-react';
import { useDraggableDialog } from '../../os/hooks/useDraggableDialog';
import { PulsarLogo } from './PulsarLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface SupportModalProps {
  open: boolean;
  onClose: () => void;
  wobblyWindows?: boolean;
}

const SPRING_OPEN = { type: 'spring' as const, stiffness: 420, damping: 28, mass: 0.78 };

export function SupportModal({ open, onClose, wobblyWindows = true }: SupportModalProps) {
  const { dialogRef, handleTitlePointerDown, dragStyle, wobbleStyle } =
    useDraggableDialog<HTMLDivElement>(open, undefined, wobblyWindows);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="pointer-events-none fixed inset-0 z-[980] flex items-center justify-center p-4">
          <div ref={dialogRef} style={dragStyle} className="pointer-events-auto w-full max-w-[460px]">
            <motion.div
              role="dialog"
              aria-modal="false"
              aria-label="About PULSAR"
              style={wobbleStyle}
              initial={{ scale: 0.91, y: 18, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{
                scale: 0.88,
                y: 12,
                opacity: 0,
                transition: { duration: 0.18, ease: [0.4, 0, 0.6, 1] },
              }}
              transition={SPRING_OPEN}
              className="neu-window neu-window-focused overflow-hidden"
            >
              <div
                onPointerDown={handleTitlePointerDown}
                className="craft-titlebar-active flex h-9 items-center justify-between px-2.5 select-none cursor-grab active:cursor-grabbing"
              >
                <h2 className="font-pixel text-[11px] font-bold text-white">About PULSAR</h2>
                <button
                  type="button"
                  onClick={onClose}
                  className="craft-titlebar-btn flex h-[22px] w-[22px] items-center justify-center hover:bg-[var(--craft-danger)] hover:text-white cursor-pointer"
                  aria-label="Close About PULSAR"
                >
                  <X size={11} strokeWidth={2.8} />
                </button>
              </div>

              <div className="space-y-4 bg-[var(--craft-elevated)] p-4">
                {/* Official PULSAR Retro Computing Hero Logo Plaque */}
                <div className="flex flex-col items-center justify-center gap-3 overflow-hidden border-2 border-[var(--craft-ink-border)] bg-[var(--craft-inset-bg)] px-4 py-6 text-center shadow-[inset_2px_2px_0_var(--craft-bevel-lo),inset_-2px_-2px_0_var(--craft-bevel-hi)]">
                  <PulsarLogo size={116} pulse="idle" />
                  <div className="space-y-1">
                    <div className="font-pixel text-[26px] font-bold tracking-[0.24em] text-[var(--craft-text)] leading-none">
                      PULSAR
                    </div>
                    <div className="font-pixel text-[9px] tracking-[0.08em] text-[var(--craft-text-muted)]">
                      VIRTUAL HOME COMPUTER &amp; GAME OS
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 border-t border-[var(--craft-divider)] pt-2 font-pixel text-[8.5px] font-bold text-[var(--craft-text-muted)]">
                    <span>PULSAR 1.0</span>
                    <span aria-hidden="true">·</span>
                    <span>4 Video Modes (Max 512×384)</span>
                    <span aria-hidden="true">·</span>
                    <span>64 Colors</span>
                    <span aria-hidden="true">·</span>
                    <span>MIT Open Source</span>
                  </div>
                </div>

                <div className="space-y-2 px-1 text-center font-mono-tech text-[11px] leading-relaxed text-[var(--craft-text-muted)]">
                  <p>
                    A standalone virtual home computer &amp; creative workstation for building retro
                    arcade games, pixel art, 4-channel .MOD music, and demos across 4 video modes
                    (320×240, 256×192, 256×256, 512×384) or custom sizes up to 512×384.
                  </p>
                  <p className="text-[10px]">
                    Free &amp; open source under the MIT License: create offline with IndexedDB
                    storage, mountable DH0: hard-drive folder, and ZIP backups — sign in only to
                    post on the PULSAR BBS or publish to the Store.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--craft-divider)] pt-3">
                  <div className="flex items-center gap-2">
                    <a
                      href="https://buymeacoffee.com/hj_wuethrich"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="neu-btn flex items-center gap-1.5 px-3 py-1.5 font-mono-tech text-[11px] font-bold text-[var(--craft-warning)] cursor-pointer"
                    >
                      <Coffee size={13} />
                      <span>Buy Me a Coffee</span>
                    </a>
                    <PWAInstallButton variant="os" />
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="border-[1.5px] border-[var(--craft-ink-border)] bg-[var(--craft-accent)] px-4 py-1.5 font-pixel text-[10px] font-bold text-white hover:brightness-110 transition-all cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
}
