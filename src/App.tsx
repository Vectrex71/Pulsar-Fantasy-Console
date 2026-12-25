import { Suspense, useCallback, useState } from 'react';
import { lazyWithRetry } from './os/appRegistry';
import type { CraftTheme } from './types/craft';
import type { PulsarDesktopLaunchOptions } from './PulsarDesktopApp';

const LazyLandingPage = lazyWithRetry(() =>
  import('./components/landing/LandingPage').then((m) => ({
    default: m.LandingPage,
  }))
);

const LazyPulsarDesktopApp = lazyWithRetry(() => import('./PulsarDesktopApp'));

const PROFILE_STORAGE_KEY = 'pulsar_desktop_profile_v1';
const VALID_THEMES: ReadonlySet<CraftTheme> = new Set<CraftTheme>([
  'light-neumorph',
  'retro-beige',
  'dark-neumorph',
  'hybrid-dark',
  'hybrid-cream',
  'hybrid-sage',
]);

function readInitialTheme(): CraftTheme {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return 'retro-beige';
    const parsed = JSON.parse(raw) as { theme?: unknown } | null;
    if (parsed && typeof parsed.theme === 'string' && VALID_THEMES.has(parsed.theme as CraftTheme)) {
      return parsed.theme as CraftTheme;
    }
  } catch {
    // ignore storage read errors
  }
  return 'retro-beige';
}

function readInitialViewMode(): 'landing' | 'os' {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'os' || window.location.hash === '#os') {
      return 'os';
    }
  } catch {
    // ignore URL parsing failure
  }
  return 'landing';
}

export default function App() {
  const [viewMode, setViewMode] = useState<'landing' | 'os'>(readInitialViewMode);
  const [currentTheme, setCurrentTheme] = useState<CraftTheme>(readInitialTheme);
  const [launchOptions, setLaunchOptions] = useState<PulsarDesktopLaunchOptions | null>(null);

  const handleLaunchOs = useCallback((options?: PulsarDesktopLaunchOptions) => {
    if (options?.theme) {
      setCurrentTheme(options.theme);
    }
    setLaunchOptions(options ?? null);
    setViewMode('os');
    try {
      window.history.replaceState(null, '', '#os');
    } catch {
      // ignore history error
    }
  }, []);

  const handleOpenLandingPage = useCallback(() => {
    setLaunchOptions(null);
    setViewMode('landing');
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch {
      // ignore history error
    }
  }, []);

  return (
    <Suspense fallback={<div className="h-screen w-screen bg-[#0c0e14]" />}>
      {viewMode === 'landing' ? (
        <LazyLandingPage currentTheme={currentTheme} onLaunchOs={handleLaunchOs} />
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
