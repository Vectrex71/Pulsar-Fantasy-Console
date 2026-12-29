import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { CraftCubeLogo } from '../os/CraftCubeLogo';
import { PulsarLogo } from '../os/PulsarLogo';

export interface PortraitLockState {
  isMobileOrTablet: boolean;
  isLandscapeLocked: boolean;
  isTabletPortrait: boolean;
  tryLockPortrait: () => void;
}

/**
 * Detects phone/tablet viewports, enforces best-effort OS portrait orientation lock,
 * and signals when the device is rotated into landscape so the Rotate-to-Portrait
 * overlay should block the view. Desktop browsers remain unaffected.
 */
export function usePortraitLock({
  unlockOnUnmount = true,
}: {
  unlockOnUnmount?: boolean;
} = {}): PortraitLockState {
  const [isMobileOrTablet, setIsMobileOrTablet] = useState(false);
  const [isLandscapeLocked, setIsLandscapeLocked] = useState(false);
  const [isTabletPortrait, setIsTabletPortrait] = useState(false);

  const tryLockPortrait = useCallback(() => {
    try {
      const orientation = screen?.orientation as
        | (ScreenOrientation & { lock?: (mode: string) => Promise<void> })
        | undefined;
      if (orientation && typeof orientation.lock === 'function') {
        void orientation.lock('portrait-primary').catch(() => {
          // Browsers outside fullscreen/PWA may reject orientation lock; fallback overlay handles it.
        });
      }
    } catch {
      // Ignore unsupported orientation lock errors
    }
  }, []);

  useEffect(() => {
    const updateViewport = () => {
      const coarse =
        typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const isLandscape = w > h;
      // Treat all touch devices as well as responsive phone/tablet viewports (<= 1024px wide)
      // so mobile & tablet ALWAYS stay in Portrait mode across Arcade & Pulsar Pocket.
      const mobileOrTablet = coarse || w <= 1024 || (isLandscape && h <= 620);
      const landscapeLocked = isLandscape && (h <= 620 || (mobileOrTablet && w <= 1366));
      const tabletPortrait = !landscapeLocked && mobileOrTablet && w >= 640;

      setIsMobileOrTablet(mobileOrTablet);
      setIsLandscapeLocked(landscapeLocked);
      setIsTabletPortrait(tabletPortrait);
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
    };
  }, []);

  useEffect(() => {
    if (isMobileOrTablet) {
      tryLockPortrait();
    }
    return () => {
      if (!unlockOnUnmount) return;
      try {
        const orientation = screen?.orientation as
          | (ScreenOrientation & { unlock?: () => void })
          | undefined;
        if (orientation && typeof orientation.unlock === 'function') {
          orientation.unlock();
        }
      } catch {
        // Ignore unlock errors
      }
    };
  }, [isMobileOrTablet, tryLockPortrait, unlockOnUnmount]);

  return {
    isMobileOrTablet,
    isLandscapeLocked,
    isTabletPortrait,
    tryLockPortrait,
  };
}

interface RotateToPortraitOverlayProps {
  brandLabel?: string;
  message?: string;
  onAction?: () => void;
  actionLabel?: string;
  actionAriaLabel?: string;
}

/**
 * Full-screen Rotate-to-Portrait prompt styled with the Pulsar hardware palette.
 * Keeps underlying game/menu mounted so state is preserved when rotating back.
 */
export function RotateToPortraitOverlay({
  brandLabel = 'PULSAR POCKET',
  message = 'Portrait mode is required for the full PULSAR POCKET experience. Your game is paused safely.',
  onAction,
  actionLabel = 'EXIT',
  actionAriaLabel = 'Exit',
}: RotateToPortraitOverlayProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Please rotate your device to portrait mode"
      className="fixed inset-0 z-[90] flex h-[100dvh] w-screen flex-col items-center justify-center bg-gradient-to-b from-[#1e2736] via-[#141c28] to-[#0e141e] px-6 py-6 text-center text-[#f1f5f9] select-none touch-none overflow-hidden"
    >
      {onAction && (
        <button
          type="button"
          onClick={onAction}
          aria-label={actionAriaLabel}
          className="fixed top-[max(0.85rem,env(safe-area-inset-top))] left-[max(0.95rem,env(safe-area-inset-left))] inline-flex h-10 items-center gap-1.5 rounded-[6px] border-2 border-[#11161e] bg-gradient-to-b from-[#455268] to-[#2b3443] px-4 font-pixel text-[10px] font-bold text-[#f1f5f9] shadow-[0_2px_0_#11161e,inset_0_1px_0_#677b96] hover:from-[#52627b] hover:to-[#323c4d] active:translate-y-[1px] cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>{actionLabel}</span>
        </button>
      )}

      <div className="flex w-full max-w-[820px] flex-col items-center justify-center gap-[clamp(0.75rem,3dvh,1.75rem)]">
        {/* Large frameless animated handheld silhouette rotating from Landscape to Portrait */}
        <div className="flex items-center justify-center">
          <svg
            viewBox="0 0 64 88"
            className="pulsar-rotate-hint h-[clamp(6.25rem,32dvh,15rem)] w-[clamp(4.6rem,24dvh,11rem)] text-[#7dd3fc] drop-shadow-[0_0_24px_rgba(56,189,248,0.55)]"
            fill="none"
            aria-hidden="true"
          >
            <rect
              x="6"
              y="4"
              width="52"
              height="80"
              rx="8"
              fill="#202733"
              stroke="currentColor"
              strokeWidth="3.5"
            />
            <rect
              x="13"
              y="13"
              width="38"
              height="26"
              rx="3"
              fill="#0f131a"
              stroke="#38bdf8"
              strokeWidth="2.2"
            />
            <path
              d="M21 56h10M26 51v10"
              stroke="#e0f2fe"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <circle cx="44" cy="54" r="3.8" fill="#38bdf8" />
            <circle cx="38" cy="61" r="3.8" fill="#f43f5e" />
            <rect x="24" y="72" width="16" height="3.2" rx="1.6" fill="#677b96" />
          </svg>
        </div>

        <div className="flex items-center gap-3">
          <PulsarLogo size={32} pulse="idle" />
          <span className="font-pixel text-[clamp(14px,3.2dvh,22px)] font-bold tracking-[0.22em] text-[#e0f2fe]">
            {brandLabel}
          </span>
        </div>

        <h2 className="font-pixel text-[clamp(20px,5.4dvh,38px)] font-bold tracking-[0.1em] leading-snug text-[#7dd3fc] drop-shadow-[0_0_18px_rgba(56,189,248,0.35)]">
          PLEASE ROTATE YOUR DEVICE
        </h2>
        <p className="max-w-[600px] font-mono-tech text-[clamp(13px,3dvh,20px)] leading-relaxed text-[#b8c4d4]">
          {message}
        </p>

        <div className="pt-1">
          <CraftCubeLogo height={18} className="opacity-95" />
        </div>
      </div>
    </div>
  );
}
