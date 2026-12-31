import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Gamepad2, Monitor, X } from 'lucide-react';
import { lazyWithRetry } from './os/appRegistry';
import { PulsarLogo } from './components/os/PulsarLogo';
import type { CraftTheme } from './types/craft';
import type { PulsarDesktopLaunchOptions } from './PulsarDesktopApp';

const LazyLandingPage = lazyWithRetry(() =>
  import('./components/landing/LandingPage').then((m) => ({
    default: m.LandingPage,
  }))
);

const LazyPulsarDesktopApp = lazyWithRetry(() => import('./PulsarDesktopApp'));

const LazyMobileArcadeView = lazyWithRetry(() =>
  import('./components/arcade/MobileArcadeView').then((m) => ({
    default: m.MobileArcadeView,
  }))
);

const PROFILE_STORAGE_KEY = 'pulsar_desktop_profile_v1';
const WORKSTATION_LAUNCH_SOUND_SRC = '/assets/aistudio/Loading_c83eba78.ogg';
const VALID_THEMES: ReadonlySet<CraftTheme> = new Set<CraftTheme>([
  'light-neumorph',
  'retro-beige',
  'dark-neumorph',
  'hybrid-dark',
  'hybrid-cream',
  'hybrid-sage',
  'graphite-dark',
  'windows-bright',
  'nord-frost',
]);

type RootViewMode = 'landing' | 'os' | 'arcade';

function readInitialTheme(): CraftTheme {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return 'graphite-dark';
    const parsed = JSON.parse(raw) as { theme?: unknown } | null;
    if (parsed && typeof parsed.theme === 'string' && VALID_THEMES.has(parsed.theme as CraftTheme)) {
      return parsed.theme as CraftTheme;
    }
  } catch {
    // ignore storage read errors
  }
  return 'graphite-dark';
}

function isMobileOrTabletDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const isShortLandscape = w > h && h <= 620;
  return coarse || w <= 1024 || isShortLandscape;
}

function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const standaloneDisplay =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone
  );
  return standaloneDisplay || iosStandalone;
}

function readInitialViewMode(): RootViewMode {
  try {
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view');
    const hash = window.location.hash;
    if (viewParam === 'arcade' || hash === '#arcade') {
      return 'arcade';
    }
    if (viewParam === 'os' || hash === '#os') {
      return 'os';
    }
    if (viewParam === 'landing' || hash === '#landing') {
      return 'landing';
    }
  } catch {
    // ignore URL parsing failure
  }
  if (isStandalonePwa() && isMobileOrTabletDevice()) {
    return 'arcade';
  }
  return 'landing';
}

export default function App() {
  const [viewMode, setViewMode] = useState<RootViewMode>(readInitialViewMode);
  const [currentTheme, setCurrentTheme] = useState<CraftTheme>(readInitialTheme);
  const [launchOptions, setLaunchOptions] = useState<PulsarDesktopLaunchOptions | null>(null);
  const [arcadeAutoPlayId, setArcadeAutoPlayId] = useState<string | null>(null);
  const [showMobileNotice, setShowMobileNotice] = useState(false);

  const launchAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!showMobileNotice) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowMobileNotice(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showMobileNotice]);

  const playLaunchSound = useCallback(() => {
    try {
      let audio = launchAudioRef.current;
      if (!audio) {
        audio = new Audio(WORKSTATION_LAUNCH_SOUND_SRC);
        audio.preload = 'auto';
        launchAudioRef.current = audio;
      }
      audio.pause();
      audio.currentTime = 0;
      audio.volume = 0.85;
      void audio.play().catch(() => {
        // Ignore playback errors (e.g., unsupported codec or autoplay restriction).
      });
    } catch {
      // Ignore audio initialization errors.
    }
  }, []);

  const handleLaunchOs = useCallback(
    (options?: PulsarDesktopLaunchOptions) => {
      if (isMobileOrTabletDevice()) {
        setShowMobileNotice(true);
        return;
      }
      playLaunchSound();
      if (options?.theme) {
        setCurrentTheme(options.theme);
      }
      setArcadeAutoPlayId(null);
      setLaunchOptions(options ?? null);
      setViewMode('os');
      try {
        window.history.replaceState(null, '', '#os');
      } catch {
        // ignore history error
      }
    },
    [playLaunchSound]
  );

  const handleOpenArcade = useCallback((autoPlayId?: string) => {
    setShowMobileNotice(false);
    setLaunchOptions(null);
    setArcadeAutoPlayId(autoPlayId ?? null);
    setViewMode('arcade');
    try {
      window.history.replaceState(null, '', '#arcade');
    } catch {
      // ignore history error
    }
  }, []);

  const handlePlayStarterDemo = useCallback(() => {
    handleOpenArcade('builtin-pixel-runner');
  }, [handleOpenArcade]);

  const handleOpenLandingPage = useCallback(() => {
    setShowMobileNotice(false);
    setLaunchOptions(null);
    setArcadeAutoPlayId(null);
    setViewMode('landing');
    try {
      window.history.replaceState(null, '', '#landing');
    } catch {
      // ignore history error
    }
  }, []);

  return (
    <Suspense fallback={<div className="h-screen w-screen bg-[#0c0e14]" />}>
      {viewMode === 'arcade' ? (
        <LazyMobileArcadeView
          onOpenLandingPage={handleOpenLandingPage}
          onLaunchWorkstation={() => handleLaunchOs({ theme: currentTheme })}
          autoPlayGameId={arcadeAutoPlayId}
          onAutoPlayHandled={() => setArcadeAutoPlayId(null)}
        />
      ) : viewMode === 'landing' ? (
        <LazyLandingPage
          currentTheme={currentTheme}
          onLaunchOs={handleLaunchOs}
          onOpenArcade={() => handleOpenArcade()}
          onPlayStarterDemo={handlePlayStarterDemo}
        />
      ) : (
        <LazyPulsarDesktopApp
          initialLaunchOptions={launchOptions}
          onOpenLandingPage={handleOpenLandingPage}
          onThemeSync={setCurrentTheme}
        />
      )}

      {showMobileNotice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-workstation-notice-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#06090f]/75 p-4 backdrop-blur-sm"
          onClick={() => setShowMobileNotice(false)}
        >
          <div
            className="relative w-full max-w-[440px] rounded-xl border border-white/15 bg-gradient-to-b from-[#1e2736] to-[#121824] p-6 text-[#f1f5f9] shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.08)]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowMobileNotice(false)}
              aria-label="Close"
              className="absolute top-3.5 right-3.5 flex h-8 w-8 items-center justify-center rounded-md border border-white/10 bg-white/5 text-[#94a3b8] transition-colors hover:bg-white/12 hover:text-white cursor-pointer"
            >
              <X size={16} />
            </button>

            <div className="flex items-center gap-3 pr-8">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#38bdf8]/30 bg-[#0e2038] text-[#7dd3fc]">
                <Monitor size={22} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <PulsarLogo size={16} pulse="idle" />
                  <span className="font-mono-tech text-[10px] font-bold tracking-[0.18em] text-[#7dd3fc]">
                    MOBILE &amp; TABLET NOTICE
                  </span>
                </div>
                <h2
                  id="mobile-workstation-notice-title"
                  className="mt-0.5 text-base font-bold text-white"
                >
                  Desktop Required to Create Games
                </h2>
              </div>
            </div>

            <div className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#cbd5e1]">
              <p>
                You cannot build or edit games on a smartphone or tablet — the PULSAR Workstation
                is designed for desktop screens with a mouse and keyboard.
              </p>
              <p className="rounded-lg border border-[#38bdf8]/20 bg-[#0e1a2c] px-3.5 py-2.5 text-[#bae6fd]">
                You can still play all community-created games right here on your device inside{' '}
                <strong className="font-semibold text-white">PULSAR Arcade</strong>!
              </p>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowMobileNotice(false)}
                className="inline-flex h-10 items-center justify-center rounded-md border border-white/15 bg-white/5 px-4 text-sm font-semibold text-[#cbd5e1] transition-colors hover:bg-white/12 hover:text-white cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => handleOpenArcade()}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#2563eb] px-5 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(37,99,235,0.35)] transition-colors hover:bg-[#1d4ed8] cursor-pointer"
              >
                <Gamepad2 size={16} />
                <span>Go to Arcade</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </Suspense>
  );
}
