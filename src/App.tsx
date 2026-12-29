import { Suspense, useCallback, useRef, useState } from 'react';
import { lazyWithRetry } from './os/appRegistry';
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

function isSmartphoneViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 768;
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
    if (isSmartphoneViewport()) {
      return 'arcade';
    }
  } catch {
    // ignore URL parsing failure
  }
  return 'landing';
}

export default function App() {
  const [viewMode, setViewMode] = useState<RootViewMode>(readInitialViewMode);
  const [currentTheme, setCurrentTheme] = useState<CraftTheme>(readInitialTheme);
  const [launchOptions, setLaunchOptions] = useState<PulsarDesktopLaunchOptions | null>(null);
  const [arcadeAutoPlayId, setArcadeAutoPlayId] = useState<string | null>(null);

  const launchAudioRef = useRef<HTMLAudioElement | null>(null);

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
    </Suspense>
  );
}
