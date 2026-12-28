import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Gamepad2,
  Loader2,
  Monitor,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Tv,
  WifiOff,
} from 'lucide-react';
import {
  fetchGitHubArcadeCatalog,
  hydrateStoreItemSnapshot,
  type GitHubStoreFetchStatus,
} from '../../lib/githubStore';
import { fetchFirestoreStoreCatalog } from '../../lib/firestoreStore';
import {
  GAME_GENRE_OPTIONS,
  getGameGenreLabel,
  resolveItemGameGenres,
  type GameGenreId,
} from '../../lib/gameGenres';
import { createStarterPlatformerSnapshot } from '../../lib/starterDemo';
import { soundEngine } from '../../lib/soundEngine';
import {
  CraftCartridgeIcon,
  resolveCartridgeVariant,
} from '../os/CraftCartridgeIcon';
import { PulsarLogo } from '../os/PulsarLogo';
import { CraftStageApp } from '../apps/CraftStageApp';
import { getDiskStickerUrl } from '../apps/store/storePublishHelpers';
import { craftBlockRuntime, type CompiledBlockProgram } from '../../lib/blockRuntime';
import type {
  CraftCartridge,
  StageConfig,
  StoreCartridgeSnapshot,
  StoreCatalogItem,
} from '../../types/craft';

const DEFAULT_COPPER_STOPS = [1, 10, 9, 27, 33];
const BUILTIN_PIXEL_RUNNER_ID = 'builtin-pixel-runner';

interface MobileArcadeViewProps {
  onOpenLandingPage: () => void;
  onLaunchWorkstation: () => void;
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
}: MobileArcadeViewProps) {
  const [communityGames, setCommunityGames] = useState<StoreCatalogItem[]>([]);
  const [catalogStatus, setCatalogStatus] = useState<GitHubStoreFetchStatus>('loading');
  const [searchQuery, setSearchQuery] = useState('');
  const [genreFilter, setGenreFilter] = useState<'all' | GameGenreId>('all');
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');

  // Active playing game state
  const [activeCartridge, setActiveCartridge] = useState<CraftCartridge | null>(null);
  const [activeSceneId, setActiveSceneId] = useState<string | undefined>(undefined);
  const [isPlaying, setIsPlaying] = useState(true);
  const [crtEnabled, setCrtEnabled] = useState(false);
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
      cartridgeSnapshot: snap,
    };
  }, []);

  const loadArcadeCatalog = useCallback(async (forceRefresh = false) => {
    setCatalogStatus('loading');
    setLoadError('');
    const [res, cloudItems] = await Promise.all([
      fetchGitHubArcadeCatalog({ forceRefresh }),
      fetchFirestoreStoreCatalog(),
    ]);
    const cloudArcadeGames = cloudItems.filter(
      (item) => item.itemKind !== 'asset' && item.category === 'game' && item.arcade !== false
    );
    const mergedMap = new Map<string, StoreCatalogItem>();
    for (const item of res.items) mergedMap.set(item.id, item);
    for (const item of cloudArcadeGames) mergedMap.set(item.id, item);
    const merged = Array.from(mergedMap.values());
    setCommunityGames(merged);
    setCatalogStatus(merged.length > 0 ? 'ready' : res.status);
  }, []);

  useEffect(() => {
    void loadArcadeCatalog(false);
  }, [loadArcadeCatalog]);

  const allGames = useMemo(() => {
    const isPixelRunnerEntry = (g: StoreCatalogItem) =>
      g.id === 'pixel-runner' || g.title.trim().toLowerCase() === 'pixel runner';
    const isCompleteRemoteEntry = (g: StoreCatalogItem) =>
      g.source === 'cloud' || Boolean(g.coverDataUrl) || Boolean(g.cartridgeSnapshot);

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

  const handlePlayGame = async (item: StoreCatalogItem) => {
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

  const handleExitGame = () => {
    playLoadGenRef.current += 1;
    releaseCompiledProgram();
    craftBlockRuntime.clearStage();
    setIsPlaying(false);
    setActiveCartridge(null);
    setActiveSceneId(undefined);
  };

  const handleChangeStageConfig = useCallback((patch: Partial<StageConfig>) => {
    setActiveCartridge((prev) =>
      prev ? { ...prev, stageConfig: { ...prev.stageConfig, ...patch } } : prev
    );
  }, []);

  // --- Full-screen Console Player Mode ---
  if (activeCartridge) {
    const stageWidth = activeCartridge.projectConfig?.stageWidth ?? 320;
    const stageHeight = activeCartridge.projectConfig?.stageHeight ?? 180;
    const scenes = activeCartridge.projectConfig?.scenes;
    const startSceneId = activeCartridge.projectConfig?.startSceneId;

    return (
      <div className="fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col bg-[#06090f] text-[#f2f4f8] overflow-hidden select-none">
        {/* Minimal Console Top Bar */}
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-white/15 bg-[#0c111b] px-3">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={handleExitGame}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded border border-white/20 bg-white/5 px-2.5 font-pixel text-[8.5px] font-bold text-white hover:bg-white/15 cursor-pointer"
            >
              <ArrowLeft size={12} />
              <span>BACK</span>
            </button>
            <div className="min-w-0">
              <p className="truncate font-pixel text-[9.5px] font-bold tracking-wide text-[#f2f4f8]">
                {activeCartridge.title}
              </p>
              <p className="font-mono-tech text-[9.5px] text-[#94a3b8]">
                {stageWidth}×{stageHeight} · {fps} FPS
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-white/20 bg-white/5 text-white hover:bg-white/15 cursor-pointer"
            >
              {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(true);
                setResetNonce((n) => n + 1);
              }}
              aria-label="Restart game"
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-white/20 bg-white/5 text-white hover:bg-white/15 cursor-pointer"
            >
              <RotateCcw size={13} />
            </button>
            <button
              type="button"
              onClick={() => setCrtEnabled((v) => !v)}
              aria-label="Toggle CRT filter"
              className={`inline-flex h-8 w-8 items-center justify-center rounded border cursor-pointer ${
                crtEnabled
                  ? 'border-[#38bdf8] bg-[#0284c7]/40 text-[#7dd3fc]'
                  : 'border-white/20 bg-white/5 text-white/80 hover:bg-white/15'
              }`}
            >
              <Tv size={13} />
            </button>
          </div>
        </header>

        {/* Full-bleed Stage Runner */}
        <main className="relative min-h-0 flex-1 bg-black">
          <CraftStageApp
            cartridge={activeCartridge}
            copperStops={DEFAULT_COPPER_STOPS}
            stageWidth={stageWidth}
            stageHeight={stageHeight}
            scenes={scenes}
            activeSceneId={activeSceneId}
            startSceneId={startSceneId}
            onActiveSceneChange={setActiveSceneId}
            isPlaying={isPlaying}
            crtEnabled={crtEnabled}
            resetNonce={resetNonce}
            onChangeStageConfig={handleChangeStageConfig}
            onFpsUpdate={setFps}
            onPauseStage={() => setIsPlaying(false)}
            onTogglePlayStage={() => setIsPlaying((p) => !p)}
            onResetStage={() => {
              setIsPlaying(true);
              setResetNonce((n) => n + 1);
            }}
            stageMode="play"
            isFullscreen={true}
          />
        </main>
      </div>
    );
  }

  // --- Mobile-First Arcade Browser ---
  return (
    <div className="min-h-[100dvh] w-full bg-[#0b0f17] text-[#f2f4f8]">
      {/* Sticky Arcade Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b0f17]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4">
          <button
            type="button"
            onClick={onOpenLandingPage}
            className="inline-flex shrink-0 items-center gap-2 cursor-pointer"
          >
            <PulsarLogo size={26} pulse="idle" />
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
              className="hidden sm:inline-flex h-8 items-center rounded border border-white/15 bg-white/5 px-2.5 font-mono-tech text-[11px] text-[#cbd5e1] hover:bg-white/10 cursor-pointer"
            >
              Overview
            </button>
            <button
              type="button"
              onClick={onLaunchWorkstation}
              className="inline-flex h-8 items-center gap-1.5 rounded bg-[#2563eb] px-2.5 font-mono-tech text-[11px] font-semibold text-white hover:bg-[#1d4ed8] cursor-pointer"
              title="Open the full PULSAR desktop workstation (best on larger screens)"
            >
              <Monitor size={13} />
              <span className="hidden xs:inline">Desktop OS</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-5 pb-12">
        {/* Compact Header Row */}
        <div className="flex items-center justify-between gap-3">
          <h1 className="inline-flex items-center gap-2 font-pixel text-[13px] font-bold text-[#f8fafc] sm:text-[15px]">
            <Gamepad2 size={18} className="text-[#38bdf8]" />
            <span>ARCADE</span>
          </h1>
          <button
            type="button"
            onClick={() => void loadArcadeCatalog(true)}
            disabled={catalogStatus === 'loading'}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 font-mono-tech text-[11px] font-semibold text-[#e2e8f0] hover:bg-white/10 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              size={12}
              className={catalogStatus === 'loading' ? 'animate-spin' : ''}
            />
            <span>Refresh</span>
          </button>
        </div>

        {/* Search */}
        <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-[#121826] px-3 py-2">
          <Search size={14} className="text-[#64748b]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search games, genres, or authors..."
            className="w-full bg-transparent font-mono-tech text-[12px] text-[#f2f4f8] placeholder:text-[#64748b] outline-none"
          />
        </div>

        {/* Fixed Game Genre Filter Menu */}
        <nav
          aria-label="Game genre filter"
          className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
        >
          <button
            type="button"
            onClick={() => setGenreFilter('all')}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 font-mono-tech text-[11px] font-semibold transition-colors cursor-pointer ${
              genreFilter === 'all'
                ? 'border-[#38bdf8] bg-[#2563eb] text-white'
                : 'border-white/12 bg-[#121826] text-[#cbd5e1] hover:border-white/25 hover:bg-white/5'
            }`}
          >
            <span>All</span>
            <span
              className={`rounded px-1 font-mono-tech text-[9.5px] ${
                genreFilter === 'all' ? 'bg-white/20 text-white' : 'bg-white/8 text-[#94a3b8]'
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
                className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 font-mono-tech text-[11px] transition-colors cursor-pointer ${
                  active
                    ? 'border-[#38bdf8] bg-[#2563eb] font-semibold text-white'
                    : count > 0
                      ? 'border-white/15 bg-[#121826] font-medium text-[#e2e8f0] hover:border-[#38bdf8]/50 hover:bg-white/5'
                      : 'border-white/8 bg-[#0f1420] text-[#64748b] hover:border-white/20 hover:text-[#94a3b8]'
                }`}
              >
                <span>{genre.label}</span>
                {count > 0 && (
                  <span
                    className={`rounded px-1 font-mono-tech text-[9.5px] ${
                      active ? 'bg-white/20 text-white' : 'bg-white/10 text-[#7dd3fc]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {loadError && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 font-mono-tech text-[11.5px] text-rose-200">
            {loadError}
          </div>
        )}

        {catalogStatus === 'offline' && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 font-mono-tech text-[11px] text-amber-200">
            <WifiOff size={14} className="shrink-0" />
            <span>Store offline — showing built-in demo.</span>
          </div>
        )}

        {/* Games Grid */}
        {filteredGames.length > 0 ? (
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredGames.map((game) => {
              const isBusy = loadingId === game.id;
              const isBuiltIn = game.id === BUILTIN_PIXEL_RUNNER_ID;
              const isDemo =
                isBuiltIn ||
                game.id === 'pixel-runner' ||
                game.authorName.trim().toLowerCase().startsWith('pulsar');
              const gameGenres = resolveItemGameGenres(game);
              const diskStickerUrl = getDiskStickerUrl(game);
              return (
                <article
                  key={game.id}
                  className="flex flex-col justify-between overflow-hidden rounded-xl border border-white/12 bg-[#121826] transition-colors hover:border-[#38bdf8]/50"
                >
                  {/* 16:9 Cover Screenshot Banner */}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handlePlayGame(game)}
                    className="group relative aspect-[16/9] w-full overflow-hidden border-b border-white/10 bg-[#0b101c] cursor-pointer text-left"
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
                      <span className="absolute top-2 right-2 rounded border border-amber-400/40 bg-amber-950/80 px-1.5 py-0.5 font-pixel text-[6.5px] font-bold text-amber-300 shadow-sm backdrop-blur-xs">
                        DEMO
                      </span>
                    )}
                  </button>

                  <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                    <div className="space-y-2">
                      <div className="flex items-start gap-2.5">
                        {game.coverDataUrl && (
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
                        <div className="min-w-0 flex-1 space-y-1">
                          <h2 className="truncate font-pixel text-[10.5px] font-bold text-[#f8fafc]">
                            {game.title}
                          </h2>
                          <p className="font-mono-tech text-[10.5px] text-[#7dd3fc]">
                            by {game.authorName}
                            {game.version ? ` · v${game.version}` : ''}
                          </p>
                        </div>
                      </div>

                      {gameGenres.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {gameGenres.map((gid) => (
                            <span
                              key={gid}
                              className="rounded border border-[#38bdf8]/25 bg-[#0f1f36] px-1.5 py-0.5 font-mono-tech text-[9.5px] font-medium text-[#bae6fd]"
                            >
                              {getGameGenreLabel(gid)}
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="line-clamp-2 font-mono-tech text-[11px] leading-snug text-[#94a3b8]">
                        {game.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePlayGame(game)}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#2563eb] font-pixel text-[9.5px] font-bold tracking-wider text-white transition-colors hover:bg-[#1d4ed8] disabled:opacity-60 cursor-pointer"
                    >
                      {isBusy ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
                      <span>{isBusy ? 'LOADING...' : 'PLAY NOW'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        ) : (
          <div className="rounded-xl border border-dashed border-white/15 bg-[#101622] px-4 py-8 text-center">
            <p className="font-pixel text-[10px] text-[#e2e8f0]">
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
                setSearchQuery('');
              }}
              className="mt-3 inline-flex h-8 items-center rounded-md border border-white/20 bg-white/5 px-3 font-mono-tech text-[11px] font-semibold text-[#e2e8f0] hover:bg-white/10 cursor-pointer"
            >
              Show All Games
            </button>
          </div>
        )}

      </main>
    </div>
  );
}
