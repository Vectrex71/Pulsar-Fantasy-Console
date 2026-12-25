import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../../os/hooks/usePWAInstall';
import { useOnlineStatus } from '../../os/hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  variant?: 'landing' | 'os';
  className?: string;
}

export function PWAInstallButton({
  variant = 'landing',
  className = '',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || (!isInstallable && !isIOS)) {
    return null;
  }

  const label = isIOS ? 'Install on iOS' : 'Install App';
  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  const buttonClass =
    variant === 'os'
      ? `neu-btn inline-flex items-center gap-1.5 px-3 py-1.5 font-mono-tech text-[11px] font-bold text-[var(--craft-text)] cursor-pointer whitespace-nowrap shrink-0 ${className}`
      : `landing-transition inline-flex h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-white/18 bg-transparent px-5 text-sm font-semibold text-[#f2f4f8] transition-colors duration-150 hover:border-white/40 hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60a5fa] ${className}`;

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClass}>
        {isIOS ? <Share size={14} aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
        <span>{label}</span>
      </button>

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install PULSAR on iPhone or iPad"
          className="fixed inset-0 z-[1600] flex items-center justify-center bg-black/70 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-white/15 bg-[#171c26] p-6 text-[#f2f4f8]">
            <div className="flex items-start justify-between gap-4">
              <h3 className="landing-display text-lg font-bold text-[#f2f4f8]">
                Install PULSAR
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install instructions"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-white/12 text-[#a0acb8] hover:text-white"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            <ol className="mt-4 space-y-2 text-sm leading-relaxed text-[#a0acb8]">
              <li>
                1. Tap the <strong className="text-[#f2f4f8]">Share</strong> button in Safari.
              </li>
              <li>
                2. Scroll down and select{' '}
                <strong className="text-[#f2f4f8]">Add to Home Screen</strong>.
              </li>
              <li>
                3. Confirm with <strong className="text-[#f2f4f8]">Add</strong> to launch PULSAR
                standalone.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-6 h-10 w-full cursor-pointer rounded-md bg-[#2563eb] text-sm font-semibold text-white hover:bg-[#1d4ed8]"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-12 left-4 z-[1550] rounded-md border border-amber-500/60 bg-[#1c160c] px-3 py-1.5 text-xs font-medium text-amber-200"
    >
      Offline mode — using cached workstation files.
    </div>
  );
}
