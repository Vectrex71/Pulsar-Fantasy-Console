import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Loader2,
  Menu,
  Monitor,
  Play,
  Search,
  Share,
  Star,
  WifiOff,
  X,
} from 'lucide-react';
import {
  fetchGitHubArcadeCatalog,
  hydrateStoreItemSnapshot,
  type GitHubStoreFetchStatus,
} from '../../lib/githubStore';
import {
  GAME_GENRE_OPTIONS,
  getGameGenreLabel,
  resolveItemGameGenres,
  type GameGenreId,
} from '../../lib/gameGenres';
import { createStarterPlatformerSnapshot } from '../../lib/starterDemo';
import { getStarterDemoArtwork } from '../../lib/starterDemoArtwork';
import { soundEngine } from '../../lib/soundEngine';
import {
  CraftCartridgeIcon,
  resolveCartridgeVariant,
} from '../os/CraftCartridgeIcon';
import { PulsarLogo } from '../os/PulsarLogo';
import { HandheldArcadePlayer } from './HandheldArcadePlayer';
import { RotateToPortraitOverlay, usePortraitLock } from './RotateToPortraitOverlay';
import { getDiskStickerUrl } from '../apps/store/storePublishHelpers';
import { craftBlockRuntime, type CompiledBlockProgram } from '../../lib/blockRuntime';
import type {
  CraftCartridge,
  StageConfig,
  StoreCartridgeSnapshot,
  StoreCatalogItem,
} from '../../types/craft';

const BUILTIN_PIXEL_RUNNER_ID = 'builtin-pixel-runner';
const ARCADE_BG_WALLPAPER_SRC = '/ArcadeBack001.jpg';
const RATINGS_STORAGE_KEY = 'pulsar_store_ratings_v1';
const IOS_PWA_HINT_DISMISSED_KEY = 'pulsar_ios_pwa_hint_dismissed_v1';

function shouldShowIosPwaHint(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  try {
    if (localStorage.getItem(IOS_PWA_HINT_DISMISSED_KEY) === '1') return false;
  } catch {
    // Ignore storage read errors
  }
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIos) return false;
  const standaloneDisplay =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = Boolean(
    (navigator as Navigator & { standalone?: boolean }).standalone
  );
  return !standaloneDisplay && !iosStandalone;
}

function loadUserRatings(): Record<string, number> {
  try {
    const raw = localStorage.getItem(RATINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveUserRatings(ratings: Record<string, number>): void {
  try {
    localStorage.setItem(RATINGS_STORAGE_KEY, JSON.stringify(ratings));
  } catch {
    // Ignore storage quota errors
  }
}

function getEffectiveRating(
  item: StoreCatalogItem,
  userRating?: number
): { score: number; count: number } {
  const baseScore = typeof item.rating === 'number' && Number.isFinite(item.rating) ? item.rating : 0;
  const baseCount =
    typeof item.ratingCount === 'number' && Number.isFinite(item.ratingCount) && item.ratingCount > 0
      ? Math.trunc(item.ratingCount)
      : 0;
  if (!userRating) {
    return { score: baseScore, count: baseCount };
  }
  const totalCount = baseCount + 1;
  const weighted = (baseScore * baseCount + userRating) / totalCount;
  return { score: Math.round(weighted * 10) / 10, count: totalCount };
}

interface MobileArcadeViewProps {
  onOpenLandingPage: () => void;
  onLaunchWorkstation: () => void;
  autoPlayGameId?: string | null;
  onAutoPlayHandled?: () => void;
}

function snapshotToCartridge(
  id: string,
  snap: StoreCartridgeSnapshot
): CraftCartridge {
  return {
    id,
    title: snap.title,
    spriteSize: snap.spriteSize,
    spritePixels: snap.spritePixels,
    spriteLayers: snap.spriteLayers,
    backdrop: snap.backdrop,
    assets: snap.assets,
    projectConfig: snap.projectConfig,
    blocklyWorkspaces: snap.blocklyWorkspaces,
    tilemaps: snap.tilemaps,
    stageConfig: snap.stageConfig,
    updatedAtMs: Date.now(),
  };
}

export function MobileArcadeView({
  onOpenLandingPage,
  onLaunchWorkstation,
  autoPlayGameId,
  onAutoPlayHandled,
}: MobileArcadeViewProps) {
  const [communityGames, setCommunityGames] = useState<StoreCatalogItem[]>([]);
  const [catalogStatus, setCatalogStatus] = useState<GitHubStoreFetchStatus>('loading');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [genreFilter, setGenreFilter] = useState<'all' | GameGenreId>('all');
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [bgFailed, setBgFailed] = useState(false);
  const [mobileGenreMenuOpen, setMobileGenreMenuOpen] = useState(false);
  const [showIosPwaHint, setShowIosPwaHint] = useState<boolean>(shouldShowIosPwaHint);
  const [userRatings, setUserRatings] = useState<Record<string, number>>(() => loadUserRatings());
  const { isLandscapeLocked, isPhoneLandscape } = usePortraitLock({ unlockOnUnmount: true });

  const dismissIosPwaHint = () => {
    setShowIosPwaHint(false);
    try {
      localStorage.setItem(IOS_PWA_HINT_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage write errors
    }
  };

  const handleRateGame = (itemId: string, stars: number) => {
    setUserRatings((prev) => {
      const next = { ...prev, [itemId]: stars };
      saveUserRatings(next);
      return next;
    });
  };

  // Active playing game state
  const [activeCartridge, setActiveCartridge] = useState<CraftCartridge | null>(null);
  const [activeAuthorName, setActiveAuthorName] = useState<string | undefined>(undefined);
  const [activeSceneId, setActiveSceneId] = useState<string | undefined>(undefined);
  const [isPlaying, setIsPlaying] = useState(true);
  const [resetNonce, setResetNonce] = useState(0);
  const [fps, setFps] = useState(60);
  const compiledProgramRef = useRef<CompiledBlockProgram | null>(null);
  const playLoadGenRef = useRef(0);

  const releaseCompiledProgram = useCallback(() => {
    const prev = compiledProgramRef.current;
    compiledProgramRef.current = null;
    craftBlockRuntime.setProgram(null);
    if (prev) {
      void import('../apps/blocks/craftBlockly')
        .then(({ disposeCompiledProgramWorkspaces }) => {
          disposeCompiledProgramWorkspaces(prev);
        })
        .catch(() => {
          // ignore cleanup import errors
        });
    }
  }, []);

  useEffect(() => {
    return () => {
      playLoadGenRef.current += 1;
      releaseCompiledProgram();
    };
  }, [releaseCompiledProgram]);

  const builtInRunnerItem = useMemo<StoreCatalogItem>(() => {
    const snap = createStarterPlatformerSnapshot();
    const artwork = getStarterDemoArtwork(snap);
    return {
      id: BUILTIN_PIXEL_RUNNER_ID,
      title: snap.title,
      shortcutLabel: 'Pixel Run',
      authorName: 'PULSAR Built-in',
      description:
        snap.projectConfig?.description ||
        'Classic side-scrolling action platformer demo with touch controls and animated tiles.',
      category: 'game',
      iconKey: 'game',
      installs: 0,
      version: snap.projectConfig?.version || '1.0',
      cartridgeColor: 'amber',
      genres: ['platformer', 'action'],
      arcade: true,
      isCommunity: false,
      ...(artwork.coverDataUrl ? { coverDataUrl: artwork.coverDataUrl } : {}),
      ...(artwork.diskCoverUrl ? { diskCoverUrl: artwork.diskCoverUrl } : {}),
      cartridgeSnapshot: snap,
    };
  }, []);

  const loadArcadeCatalog = useCallback(async (forceRefresh = false) => {
    setCatalogStatus('loading');
    setLoadError('');
    const res = await fetchGitHubArcadeCatalog({ forceRefresh });
    setCommunityGames(res.items);
    setCatalogStatus(res.status);
  }, []);

  useEffect(() => {
    void loadArcadeCatalog(false);
  }, [loadArcadeCatalog]);

  const allGames = useMemo(() => {
    const isPixelRunnerEntry = (g: StoreCatalogItem) =>
      g.id === 'pixel-runner' || g.title.trim().toLowerCase() === 'pixel runner';
    const isCompleteRemoteEntry = (g: StoreCatalogItem) =>
      Boolean(g.coverDataUrl) || Boolean(g.cartridgeSnapshot);

    const dedup = new Map<string, StoreCatalogItem>();
    for (const g of communityGames) {
      if (isPixelRunnerEntry(g) && !isCompleteRemoteEntry(g)) continue;
      if (!dedup.has(g.id)) {
        dedup.set(g.id, g);
      }
    }
    const hasCompleteRemotePixelRunner = Array.from(dedup.values()).some(isPixelRunnerEntry);
    if (!hasCompleteRemotePixelRunner) {
      dedup.set(builtInRunnerItem.id, builtInRunnerItem);
    }
    return Array.from(dedup.values());
  }, [builtInRunnerItem, communityGames]);

  const genreCounts = useMemo(() => {
    const counts = new Map<GameGenreId, number>();
    for (const g of allGames) {
      for (const gid of resolveItemGameGenres(g)) {
        counts.set(gid, (counts.get(gid) ?? 0) + 1);
      }
    }
    return counts;
  }, [allGames]);

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allGames.filter((g) => {
      const genres = resolveItemGameGenres(g);
      if (genreFilter !== 'all' && !genres.includes(genreFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.authorName.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q) ||
        genres.some((gid) => getGameGenreLabel(gid).toLowerCase().includes(q)) ||
        (g.tags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [allGames, genreFilter, searchQuery]);

  const handlePlayGame = async (item: StoreCatalogItem, requestMobileFullscreen = false) => {
    if (
      requestMobileFullscreen &&
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches
    ) {
      try {
        const docEl = document.documentElement as HTMLElement & {
          webkitRequestFullscreen?: () => Promise<void>;
        };
        if (!document.fullscreenElement) {
          if (docEl.requestFullscreen) {
            void docEl.requestFullscreen().catch(() => undefined);
          } else if (docEl.webkitRequestFullscreen) {
            void docEl.webkitRequestFullscreen().catch(() => undefined);
          }
        }
      } catch {
        // Ignore on iOS Safari / restricted sandboxes
      }
    }
    const gen = ++playLoadGenRef.current;
    setLoadError('');
    setLoadingId(item.id);
    try {
      let snap = item.cartridgeSnapshot;
      if (!snap && item.diskUrl) {
        const hydrated = await hydrateStoreItemSnapshot(item);
        snap = hydrated.cartridgeSnapshot;
      }
      if (gen !== playLoadGenRef.current) return;
      if (!snap) {
        setLoadError(`Could not load "${item.title}" cartridge data.`);
        return;
      }
      const cart = snapshotToCartridge(item.id, snap);
      const sceneList = cart.projectConfig?.scenes ?? [
        { id: 'scene_1', name: 'Scene 1', bgColorIndex: cart.stageConfig.bgColorIndex },
      ];
      const startSceneId =
        cart.projectConfig?.startSceneId ??
        cart.projectConfig?.activeSceneId ??
        sceneList[0]?.id ??
        'scene_1';

      releaseCompiledProgram();
      craftBlockRuntime.clearStage();

      const workspacesMap: Record<string, string> = {
        ...(cart.blocklyWorkspaces ?? {}),
      };
      if (Object.keys(workspacesMap).length > 0) {
        const { compileHeadlessMultiSceneProgram, disposeCompiledProgramWorkspaces } =
          await import('../apps/blocks/craftBlockly');
        if (gen !== playLoadGenRef.current) return;
        const compiled = compileHeadlessMultiSceneProgram(
          sceneList.map((s) => s.id),
          startSceneId,
          workspacesMap,
          {
            assets: cart.assets,
            scenes: sceneList,
          }
        );
        if (gen !== playLoadGenRef.current) {
          disposeCompiledProgramWorkspaces(compiled);
          return;
        }
        compiledProgramRef.current = compiled;
        craftBlockRuntime.setProgram(compiled);
      }

      setActiveCartridge(cart);
      setActiveAuthorName(item.authorName);
      setActiveSceneId(startSceneId);
      setIsPlaying(true);
      setResetNonce((n) => n + 1);
      window.setTimeout(() => {
        if (gen === playLoadGenRef.current) {
          craftBlockRuntime.triggerStart(startSceneId);
        }
      }, 0);
      try {
        soundEngine.playSfx('powerup');
      } catch {
        // Ignore audio errors prior to gesture unlock
      }
    } catch {
      if (gen === playLoadGenRef.current) {
        setLoadError(`Failed to load "${item.title}".`);
      }
    } finally {
      if (gen === playLoadGenRef.current) {
        setLoadingId(null);
      }
    }
  };

  const autoPlayTriggeredRef = useRef<string | null>(null);
  useEffect(() => {
    if (!autoPlayGameId || autoPlayTriggeredRef.current === autoPlayGameId) return;
    const match = allGames.find(
      (g) =>
        g.id === autoPlayGameId ||
        (autoPlayGameId === BUILTIN_PIXEL_RUNNER_ID &&
          (g.id === 'pixel-runner' || g.title.trim().toLowerCase() === 'pixel runner'))
    );
    if (!match) return;
    autoPlayTriggeredRef.current = autoPlayGameId;
    onAutoPlayHandled?.();
    void handlePlayGame(match);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlayGameId, allGames, onAutoPlayHandled]);

  const handleExitGame = () => {
    playLoadGenRef.current += 1;
    releaseCompiledProgram();
    craftBlockRuntime.clearStage();
    setIsPlaying(false);
    setActiveCartridge(null);
    setActiveAuthorName(undefined);
    setActiveSceneId(undefined);
  };

  const handleChangeStageConfig = useCallback((patch: Partial<StageConfig>) => {
    setActiveCartridge((prev) =>
      prev ? { ...prev, stageConfig: { ...prev.stageConfig, ...patch } } : prev
    );
  }, []);

  // --- Full-screen Handheld Console Player Mode ---
  if (activeCartridge) {
    return (
      <HandheldArcadePlayer
        cartridge={activeCartridge}
        authorName={activeAuthorName}
        activeSceneId={activeSceneId}
        isPlaying={isPlaying}
        resetNonce={resetNonce}
        fps={fps}
        onExit={handleExitGame}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onPause={() => setIsPlaying(false)}
        onRestart={() => {
          setIsPlaying(true);
          setResetNonce((n) => n + 1);
        }}
        onActiveSceneChange={setActiveSceneId}
        onChangeStageConfig={handleChangeStageConfig}
        onFpsUpdate={setFps}
        unlockOrientationOnUnmount={false}
      />
    );
  }

  if (autoPlayGameId && !activeCartridge && !loadError) {
    return (
      <div className="fixed inset-0 z-50 flex h-[100dvh] w-screen items-center justify-center bg-[#06090f] text-[#f2f4f8]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 size={22} className="animate-spin text-[#38bdf8]" />
          <p className="font-pixel text-[10px] tracking-[0.14em] text-[#cbd5e1]">
            LOADING GAME...
          </p>
        </div>
        {isLandscapeLocked && (
          <RotateToPortraitOverlay
            brandLabel="PULSAR ARCADE"
            message="Portrait mode is required for the full PULSAR ARCADE experience."
            onAction={onOpenLandingPage}
            actionLabel="HOME"
            actionAriaLabel="Back to overview"
          />
        )}
      </div>
    );
  }

  // --- Mobile-First Arcade Browser ---
  return (
    <div
      className={`relative h-[100dvh] w-full overflow-x-hidden bg-[#0a0f1c] text-[#f2f4f8] ${
        isLandscapeLocked ? 'overflow-hidden' : 'overflow-y-auto overscroll-y-contain'
      }`}
    >
      {/* Desktop/Tablet fixed non-zooming backdrop matching LandingPage brightness & scrim values */}
      {!bgFailed && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 hidden overflow-hidden bg-[#0a0f1c] select-none sm:block"
        >
          <img
            src={ARCADE_BG_WALLPAPER_SRC}
            alt=""
            onError={() => setBgFailed(true)}
            className="h-full w-full object-cover object-center opacity-[0.72] brightness-[0.86] saturate-[1.05]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#070b14]/56 via-[#070b14]/64 to-[#070b14]/82" />
        </div>
      )}

      {/* Sticky Arcade Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0a101d]/82 backdrop-blur-md">
        <div
          className={`mx-auto flex max-w-6xl items-center justify-between gap-3 ${
            isPhoneLandscape
              ? 'h-11 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]'
              : 'h-14 px-4 sm:px-6'
          }`}
        >
          <button
            type="button"
            onClick={onOpenLandingPage}
            className="inline-flex shrink-0 items-center gap-2 cursor-pointer"
          >
            <PulsarLogo size={isPhoneLandscape ? 22 : 26} pulse="idle" />
            <div className="text-left leading-none">
              <div className="font-pixel text-[11px] font-bold tracking-[0.14em] text-[#f2f4f8]">
                PULSAR ARCADE
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenLandingPage}
              className={`hidden sm:inline-flex items-center rounded border border-white/15 bg-white/8 px-2.5 font-mono-tech text-[11px] font-medium text-[#e2e8f0] hover:bg-white/15 cursor-pointer ${
                isPhoneLandscape ? 'h-7' : 'h-8'
              }`}
            >
              Back
            </button>
            <button
              type="button"
              onClick={onLaunchWorkstation}
              className={`inline-flex items-center gap-1.5 rounded bg-[#2563eb] px-2.5 font-mono-tech text-[11px] font-semibold text-white shadow-[0_2px_12px_rgba(37,99,235,0.32)] hover:bg-[#1d4ed8] cursor-pointer ${
                isPhoneLandscape ? 'h-7' : 'h-8'
              }`}
              title="Open the full PULSAR desktop workstation (best on larger screens)"
            >
              <Monitor size={13} />
              <span className="hidden xs:inline">Desktop OS</span>
            </button>
          </div>
        </div>
      </header>

      <main
        className={`relative z-10 mx-auto max-w-6xl ${
          isPhoneLandscape
            ? 'space-y-2.5 py-2.5 pb-6 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]'
            : 'space-y-4 px-4 pt-0 pb-12 sm:px-6 sm:py-5'
        }`}
      >
        {/* Mobile-only top hero band behind ARCADE, Refresh, and Search */}
        <div
          className={`relative ${
            isPhoneLandscape
              ? 'mx-0 overflow-visible px-0 pt-0 pb-0'
              : '-mx-4 space-y-4 overflow-hidden px-4 pt-5 pb-3.5 sm:mx-0 sm:overflow-visible sm:px-0 sm:pt-0 sm:pb-0'
          }`}
        >
          {!bgFailed && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 bg-[#0a0f1c] select-none sm:hidden"
            >
              <img
                src={ARCADE_BG_WALLPAPER_SRC}
                alt=""
                onError={() => setBgFailed(true)}
                className="h-full w-full object-cover object-top opacity-[0.62] brightness-[0.88] saturate-[1.05]"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#070b14]/45 via-[#070b14]/58 to-[#0a0f1c]" />
            </div>
          )}

          {/* Search Bar + SEARCH Button + Mobile/Phone-Landscape Genre Hamburger Toggle */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSearchQuery(searchInput);
            }}
            className={`relative z-10 flex items-center gap-2 ${isPhoneLandscape ? '' : 'sm:pt-1'}`}
          >
            <div
              className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-white/14 bg-[#10182a]/82 px-3 shadow-[0_6px_20px_rgba(0,0,0,0.28)] backdrop-blur-sm focus-within:border-[#38bdf8]/60 sm:max-w-[340px] ${
                isPhoneLandscape ? 'h-[34px] py-0' : 'py-2'
              }`}
            >
              <Search size={14} className="shrink-0 text-[#7dd3fc]/80" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => {
                  const next = e.target.value;
                  setSearchInput(next);
                  if (next === '') setSearchQuery('');
                }}
                placeholder="Search games, genres, or authors..."
                className="w-full min-w-0 bg-transparent font-mono-tech text-[12px] text-[#f2f4f8] placeholder:text-[#7c8da5] outline-none"
              />
            </div>

            <button
              type="submit"
              className={`inline-flex shrink-0 items-center justify-center rounded-lg border border-[#38bdf8]/50 bg-[#2563eb] px-3.5 font-pixel text-[8px] font-bold tracking-wider text-white shadow-[0_6px_20px_rgba(0,0,0,0.28)] hover:bg-[#1d4ed8] active:translate-y-[1px] cursor-pointer ${
                isPhoneLandscape ? 'h-[34px]' : 'h-[38px]'
              }`}
            >
              SEARCH
            </button>

            <button
              type="button"
              onClick={() => setMobileGenreMenuOpen((open) => !open)}
              aria-expanded={mobileGenreMenuOpen}
              aria-controls="mobile-genre-menu"
              aria-label={mobileGenreMenuOpen ? 'Close genre filter menu' : 'Open genre filter menu'}
              className={`relative inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border shadow-[0_6px_20px_rgba(0,0,0,0.28)] backdrop-blur-sm transition-colors cursor-pointer ${
                isPhoneLandscape ? 'h-[34px] px-2.5' : 'h-[38px] w-[38px] sm:hidden'
              } ${
                mobileGenreMenuOpen || genreFilter !== 'all'
                  ? 'border-[#38bdf8] bg-[#2563eb] text-white'
                  : 'border-white/14 bg-[#10182a]/82 text-[#e2e8f0] hover:bg-[#16223a]'
              }`}
            >
              {mobileGenreMenuOpen ? <X size={15} /> : <Menu size={15} />}
              {isPhoneLandscape && (
                <span className="font-mono-tech text-[10.5px] font-semibold">
                  {genreFilter === 'all' ? 'Genres' : getGameGenreLabel(genreFilter)}
                </span>
              )}
              {genreFilter !== 'all' && !mobileGenreMenuOpen && !isPhoneLandscape && (
                <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border border-[#0a0f1c] bg-[#7dd3fc]" />
              )}
            </button>
          </form>
        </div>

        {/* Dismissible iOS-only Fullscreen / Add to Home Screen Tip */}
        {showIosPwaHint && (
          <div
            className={`flex items-center gap-2.5 rounded-xl border border-[#38bdf8]/35 bg-[#0e192d]/90 shadow-[0_8px_24px_rgba(0,0,0,0.38)] backdrop-blur-md ${
              isPhoneLandscape ? 'px-2.5 py-1.5' : 'items-start px-3.5 py-2.5'
            }`}
          >
            <span
              className={`flex shrink-0 items-center justify-center rounded-lg border border-[#38bdf8]/30 bg-[#162a4a] text-[#7dd3fc] ${
                isPhoneLandscape ? 'h-6 w-6' : 'mt-0.5 h-7 w-7'
              }`}
            >
              <Share size={isPhoneLandscape ? 12 : 14} />
            </span>
            <div className="min-w-0 flex-1 text-[11px] leading-snug text-[#cbd5e1]">
              {isPhoneLandscape ? (
                <p className="truncate font-mono-tech text-[10.5px] text-[#cbd5e1]">
                  <span className="font-pixel text-[7.5px] font-bold tracking-[0.1em] text-[#e0f2fe]">
                    FULLSCREEN:
                  </span>{' '}
                  Tap <span className="font-semibold text-[#f1f5f9]">Share</span> →{' '}
                  <span className="font-semibold text-[#f1f5f9]">Add to Home Screen</span>
                </p>
              ) : (
                <>
                  <p className="font-pixel text-[8px] font-bold tracking-[0.12em] text-[#e0f2fe]">
                    PLAY IN FULLSCREEN
                  </p>
                  <p className="mt-0.5 font-mono-tech text-[10.5px] text-[#94a3b8]">
                    On iOS, tap <span className="font-semibold text-[#f1f5f9]">Share</span> and{' '}
                    <span className="font-semibold text-[#f1f5f9]">Add to Home Screen</span> to launch
                    PULSAR Arcade without browser bars.
                  </p>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={dismissIosPwaHint}
              aria-label="Dismiss fullscreen tip"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-white/10 text-[#94a3b8] hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* Mobile Active Filter Indicator (shown only when a genre filter is selected & menu is closed) */}
        {!mobileGenreMenuOpen && genreFilter !== 'all' && !isPhoneLandscape && (
          <div className="flex items-center justify-between gap-2 sm:hidden">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#38bdf8]/45 bg-[#122644]/90 px-2.5 py-1 font-mono-tech text-[11px] font-semibold text-[#bae6fd]">
              <span>Genre: {getGameGenreLabel(genreFilter)}</span>
            </span>
            <button
              type="button"
              onClick={() => setGenreFilter('all')}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-white/14 bg-[#10182a]/80 px-2.5 font-mono-tech text-[11px] text-[#cbd5e1] hover:bg-[#16223a] cursor-pointer"
            >
              <X size={12} />
              <span>Clear</span>
            </button>
          </div>
        )}

        {/* Mobile / Phone-Landscape Collapsible Genre Hamburger Menu */}
        {mobileGenreMenuOpen && (
          <nav
            id="mobile-genre-menu"
            aria-label="Game genre filter"
            className={`rounded-xl border border-white/14 bg-[#0e1628]/95 p-3 shadow-[0_14px_30px_rgba(0,0,0,0.45)] backdrop-blur-md ${
              isPhoneLandscape ? '' : 'sm:hidden'
            }`}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="font-pixel text-[8.5px] font-bold tracking-[0.14em] text-[#94a3b8]">
                FILTER BY GENRE
              </span>
              <button
                type="button"
                onClick={() => setMobileGenreMenuOpen(false)}
                aria-label="Close genre filter menu"
                className="inline-flex h-6 w-6 items-center justify-center rounded border border-white/10 text-[#94a3b8] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X size={12} />
              </button>
            </div>
            <div className={`grid gap-1.5 ${isPhoneLandscape ? 'grid-cols-4' : 'grid-cols-2'}`}>
              <button
                type="button"
                onClick={() => {
                  setGenreFilter('all');
                  setMobileGenreMenuOpen(false);
                }}
                className={`inline-flex h-8 items-center justify-between gap-1.5 rounded-md border px-2.5 font-mono-tech text-[11px] font-semibold transition-colors cursor-pointer ${
                  genreFilter === 'all'
                    ? 'border-[#38bdf8] bg-[#2563eb] text-white shadow-xs'
                    : 'border-white/14 bg-[#10182a]/78 text-[#cbd5e1] hover:border-white/28 hover:bg-[#16223a]'
                }`}
              >
                <span className="truncate">All</span>
                <span
                  className={`rounded px-1 font-mono-tech text-[9.5px] ${
                    genreFilter === 'all' ? 'bg-white/22 text-white' : 'bg-white/10 text-[#94a3b8]'
                  }`}
                >
                  {allGames.length}
                </span>
              </button>

              {GAME_GENRE_OPTIONS.map((genre) => {
                const count = genreCounts.get(genre.id) ?? 0;
                const active = genreFilter === genre.id;
                return (
                  <button
                    key={genre.id}
                    type="button"
                    onClick={() => {
                      setGenreFilter(genre.id);
                      setMobileGenreMenuOpen(false);
                    }}
                    className={`inline-flex h-8 items-center justify-between gap-1.5 rounded-md border px-2.5 font-mono-tech text-[11px] transition-colors cursor-pointer ${
                      active
                        ? 'border-[#38bdf8] bg-[#2563eb] font-semibold text-white shadow-xs'
                        : count > 0
                          ? 'border-white/18 bg-[#10182a]/82 font-semibold text-[#f1f5f9] hover:border-[#38bdf8]/55 hover:bg-[#16223a]'
                          : 'border-white/10 bg-[#0d1424]/65 text-[#7e8fa6] hover:border-white/24 hover:bg-[#131e33]/80 hover:text-[#cbd5e1]'
                    }`}
                  >
                    <span className="truncate">{genre.label}</span>
                    {count > 0 && (
                      <span
                        className={`rounded px-1 font-mono-tech text-[9.5px] ${
                          active ? 'bg-white/22 text-white' : 'bg-[#38bdf8]/15 text-[#7dd3fc]'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>
        )}

        {/* Desktop / Tablet Wrapped Game Genre Filter Menu */}
        {!isPhoneLandscape && (
        <nav
          aria-label="Game genre filter"
          className="hidden sm:flex sm:flex-wrap sm:items-center sm:gap-1.5"
        >
          <button
            type="button"
            onClick={() => setGenreFilter('all')}
            className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2.5 font-mono-tech text-[11px] font-semibold transition-colors cursor-pointer ${
              genreFilter === 'all'
                ? 'border-[#38bdf8] bg-[#2563eb] text-white shadow-xs'
                : 'border-white/14 bg-[#10182a]/78 text-[#cbd5e1] hover:border-white/28 hover:bg-[#16223a]'
            }`}
          >
            <span>All</span>
            <span
              className={`rounded px-1 font-mono-tech text-[9.5px] ${
                genreFilter === 'all' ? 'bg-white/22 text-white' : 'bg-white/10 text-[#94a3b8]'
              }`}
            >
              {allGames.length}
            </span>
          </button>

          {GAME_GENRE_OPTIONS.map((genre) => {
            const count = genreCounts.get(genre.id) ?? 0;
            const active = genreFilter === genre.id;
            return (
              <button
                key={genre.id}
                type="button"
                onClick={() => setGenreFilter(genre.id)}
                className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2.5 font-mono-tech text-[11px] transition-colors cursor-pointer ${
                  active
                    ? 'border-[#38bdf8] bg-[#2563eb] font-semibold text-white shadow-xs'
                    : count > 0
                      ? 'border-white/18 bg-[#10182a]/82 font-semibold text-[#f1f5f9] hover:border-[#38bdf8]/55 hover:bg-[#16223a]'
                      : 'border-white/10 bg-[#0d1424]/65 text-[#7e8fa6] hover:border-white/24 hover:bg-[#131e33]/80 hover:text-[#cbd5e1]'
                }`}
              >
                <span>{genre.label}</span>
                {count > 0 && (
                  <span
                    className={`rounded px-1 font-mono-tech text-[9.5px] ${
                      active ? 'bg-white/22 text-white' : 'bg-[#38bdf8]/15 text-[#7dd3fc]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
        )}

        {loadError && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/12 px-3 py-2 font-mono-tech text-[11.5px] text-rose-200">
            {loadError}
          </div>
        )}

        {catalogStatus === 'offline' && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-500/35 bg-amber-500/12 px-3 py-2 font-mono-tech text-[11px] text-amber-200">
            <WifiOff size={14} className="shrink-0" />
            <span>Store offline — showing built-in demo.</span>
          </div>
        )}

        {/* Games Grid */}
        {filteredGames.length > 0 ? (
          <section
            className={
              isPhoneLandscape
                ? 'grid grid-cols-3 gap-2.5'
                : 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3'
            }
          >
            {filteredGames.map((game) => {
              const isBusy = loadingId === game.id;
              const isBuiltIn = game.id === BUILTIN_PIXEL_RUNNER_ID;
              const isDemo =
                isBuiltIn ||
                game.id === 'pixel-runner' ||
                game.authorName.trim().toLowerCase().startsWith('pulsar');
              const gameGenres = resolveItemGameGenres(game);
              const diskStickerUrl = getDiskStickerUrl(game);
              const ratingKey = isBuiltIn ? 'pixel-runner' : game.id;
              const myRating = userRatings[ratingKey] ?? userRatings[game.id];
              const { score, count } = getEffectiveRating(game, myRating);
              const filledCount = Math.round(score);
              return (
                <article
                  key={game.id}
                  className="flex flex-col justify-between overflow-hidden rounded-xl border border-white/14 bg-[#0e1628]/90 shadow-[0_12px_30px_rgba(0,0,0,0.38)] backdrop-blur-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-[#38bdf8]/60 hover:shadow-[0_14px_34px_rgba(37,99,235,0.22)]"
                >
                  {/* 4:3 Cover Screenshot Banner */}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handlePlayGame(game, true)}
                    className="group relative aspect-[4/3] w-full overflow-hidden border-b border-white/10 bg-[#090d16] cursor-pointer text-left"
                    aria-label={`Play ${game.title}`}
                  >
                    {game.coverDataUrl ? (
                      <img
                        src={game.coverDataUrl}
                        alt={`${game.title} screenshot`}
                        className="h-full w-full bg-[#090d16] object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                        style={{ imageRendering: 'pixelated' }}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#162038] via-[#10182b] to-[#0a0f1a]">
                        <CraftCartridgeIcon
                          iconKey={game.iconKey}
                          variant={resolveCartridgeVariant(
                            game.id,
                            false,
                            game.category,
                            game.cartridgeColor
                          )}
                          size="lg"
                          coverDataUrl={diskStickerUrl}
                        />
                      </div>
                    )}
                    {isDemo && (
                      <span className="absolute right-2 bottom-2 rounded border border-amber-400/50 bg-amber-950/90 px-1.5 py-0.5 font-pixel text-[6.5px] font-bold text-amber-300 shadow-sm">
                        DEMO
                      </span>
                    )}
                  </button>

                  <div
                    className={`flex flex-1 flex-col justify-between ${
                      isPhoneLandscape ? 'gap-1.5 p-2' : 'gap-2.5 p-3'
                    }`}
                  >
                    <div className={isPhoneLandscape ? 'space-y-1' : 'space-y-1.5'}>
                      <div className="flex items-start gap-2">
                        {game.coverDataUrl && !isPhoneLandscape && (
                          <div className="shrink-0 pt-0.5">
                            <CraftCartridgeIcon
                              iconKey={game.iconKey}
                              variant={resolveCartridgeVariant(
                                game.id,
                                false,
                                game.category,
                                game.cartridgeColor
                              )}
                              size="sm"
                              coverDataUrl={diskStickerUrl}
                            />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <h2
                            className={`truncate font-pixel font-bold text-[#f8fafc] ${
                              isPhoneLandscape ? 'text-[8.5px]' : 'text-[10px]'
                            }`}
                          >
                            {game.title}
                          </h2>
                          <p
                            className={`truncate font-mono-tech font-medium text-[#7dd3fc] ${
                              isPhoneLandscape ? 'text-[9px]' : 'text-[10px]'
                            }`}
                          >
                            by {game.authorName}
                            {!isPhoneLandscape && game.version ? ` · v${game.version}` : ''}
                          </p>
                          <div className="flex items-center gap-1.5 pt-0.5">
                            <div
                              className="flex items-center gap-0.5"
                              role="group"
                              aria-label={
                                count > 0
                                  ? `Rate ${game.title} (${score.toFixed(1)} out of 5 stars)`
                                  : `Rate ${game.title}`
                              }
                            >
                              {[1, 2, 3, 4, 5].map((star) => {
                                const filled = count > 0 ? star <= filledCount : false;
                                return (
                                  <button
                                    key={star}
                                    type="button"
                                    onClick={() => handleRateGame(ratingKey, star)}
                                    aria-label={`Rate ${star} out of 5 stars`}
                                    className="cursor-pointer transition-transform hover:scale-115"
                                  >
                                    <Star
                                      size={isPhoneLandscape ? 10 : 11}
                                      className={
                                        filled
                                          ? 'fill-amber-400 text-amber-400'
                                          : 'text-white/28 hover:fill-amber-300/60 hover:text-amber-300'
                                      }
                                    />
                                  </button>
                                );
                              })}
                            </div>
                            <span className="font-mono-tech text-[9.5px] tabular-nums text-[#94a3b8]">
                              {count > 0 ? `${score.toFixed(1)} (${count})` : 'Rate'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {!isPhoneLandscape && gameGenres.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {gameGenres.map((gid) => (
                            <span
                              key={gid}
                              className="rounded border border-[#38bdf8]/25 bg-[#122644]/85 px-1.5 py-0.5 font-mono-tech text-[9.5px] font-medium text-[#bae6fd]"
                            >
                              {getGameGenreLabel(gid)}
                            </span>
                          ))}
                        </div>
                      )}

                      {!isPhoneLandscape && (
                        <p className="line-clamp-2 font-mono-tech text-[10.5px] leading-snug text-[#94a3b8]">
                          {game.description}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePlayGame(game, true)}
                      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#2563eb] font-pixel font-bold tracking-wider text-white shadow-[0_3px_14px_rgba(37,99,235,0.34)] transition-colors hover:bg-[#1d4ed8] disabled:opacity-60 cursor-pointer ${
                        isPhoneLandscape ? 'h-7 text-[7.5px]' : 'h-9 gap-2 text-[9px]'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 size={isPhoneLandscape ? 11 : 13} className="animate-spin" />
                      ) : (
                        <Play size={isPhoneLandscape ? 11 : 13} />
                      )}
                      <span>{isBusy ? 'LOADING...' : 'PLAY NOW'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        ) : (
          <div className="rounded-xl border border-dashed border-white/18 bg-[#0e1628]/82 px-4 py-8 text-center backdrop-blur-sm">
            <p className="font-pixel text-[10px] text-[#f1f5f9]">
              NO GAMES MATCH THIS FILTER
            </p>
            <p className="mt-1.5 font-mono-tech text-[11px] text-[#94a3b8]">
              {genreFilter !== 'all'
                ? `No cartridges listed under ${getGameGenreLabel(genreFilter)} yet.`
                : 'Try a different search term.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setGenreFilter('all');
                setSearchInput('');
                setSearchQuery('');
              }}
              className="mt-3 inline-flex h-8 items-center rounded-md border border-white/20 bg-white/8 px-3 font-mono-tech text-[11px] font-semibold text-[#e2e8f0] hover:bg-white/15 cursor-pointer"
            >
              Show All Games
            </button>
          </div>
        )}

      </main>

      {isLandscapeLocked && (
        <RotateToPortraitOverlay
          brandLabel="PULSAR ARCADE"
          message="Portrait mode is required for the full PULSAR ARCADE experience."
          onAction={onOpenLandingPage}
          actionLabel="HOME"
          actionAriaLabel="Back to overview"
        />
      )}
    </div>
  );
}
