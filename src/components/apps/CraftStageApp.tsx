import { useEffect, useRef, useState } from 'react';
import {
  Bug,
  Grid2x2,
  Paintbrush,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { TouchControlsOverlay } from './stage/TouchControlsOverlay';
import { getEhbColor } from '../../lib/ehbPalette';
import {
  buildCycledIndexMap,
  fillCycledAbgrLut,
  getCycleFrameSignature,
  getCycledHexColor,
  hasActiveColorCycle,
  type ColorCycleRuntimeOverride,
} from '../../lib/ehbColorCycle';
import { spriteAnchorToWorldOffset } from '../../lib/hitboxUtils';
import {
  createIndexedBackdropSurface,
  getBaseEhbAbgrLut,
  refreshIndexedBackdropSurface,
  type IndexedBackdropSurface,
} from '../../lib/layerCodec';
import { soundEngine } from '../../lib/soundEngine';
import { isModMusicAsset, modDataUrlToArrayBuffer } from '../../lib/tracker/modAssetUtils';
import { parseMODFile } from '../../lib/tracker/modCodec';
import { proTrackerEngine } from '../../lib/tracker/proTrackerEngine';
import {
  shouldShowStageDevChrome,
  shouldShowStageTransportInBezel,
  type StageViewMode,
} from '../../lib/stageMode';
import { VicoBootSplash } from '../os/VicoBootSplash';
import { startCraftVBlankLoop } from '../../os/hardwareClock';
import {
  ASSET_DRAG_MIME,
  LIBRARY_ASSET_DRAG_MIME,
  decodeTrackerStepFreq,
  parseLibraryAssetDragData,
  patternRowsToCharGrid,
  resolveSpriteAnimClip,
} from '../../lib/projectAssets';
import { isWallpaperLibraryAsset } from '../../lib/systemAssets';
import {
  resolveTilePaletteHitbox,
  spriteHitboxToActorOffsets,
} from '../../lib/hitboxUtils';
import {
  DEFAULT_FONT_H,
  DEFAULT_FONT_W,
  renderBitmapTextToCanvas,
} from '../../lib/bitmapFont';
import type { AssetDraft } from '../../lib/libraryImport';
import {
  MAX_TILEMAP_PALETTE,
  TILE_SIZE,
  decodeSceneTilemap,
  tileZoneToCode,
  type DecodedSceneTilemap,
} from '../../lib/tilemapCodec';
import { parseTilePaletteKey } from './map/tilemapEditorUtils';
import {
  DEFAULT_SCENE_ID,
  DEFAULT_STAGE_H,
  DEFAULT_STAGE_W,
  clampStageResolution,
  createDefaultScene,
  type ProjectScene,
} from '../../lib/projectProperties';
import {
  craftBlockRuntime,
  type ActorPropKey,
  type GamepadButtonId,
  type ParticleStyleKind,
  type SceneTransitionKind,
  type StageRuntimeApi,
} from '../../lib/blockRuntime';
import {
  ALL_GAMEPAD_BUTTONS,
  MAX_AFTERIMAGES,
  MAX_LIGHTNING_BOLTS,
  MAX_LIGHTS,
  MAX_PARTICLES,
  SAFE_OPEN_APP_IDS,
  SAVE_STORAGE_PREFIX,
  buildLightningPoints,
  createStyledParticle,
  getActorHalfExtents,
  getActorHitboxCenter,
  hasActorCeilingAbove,
  hasActorGroundUnderFeet,
  isActorStandingOnPlatform,
  isPadButtonPressed,
  playSynthDrum,
  readGamepadSnapshot,
  MAX_STAGE_DRAWINGS,
  readPadAxis,
  renderDotSphere,
  renderLayersToCanvas,
  renderMiniRaycast,
  renderPseudo3dRoad,
  renderSpriteAssetFrames,
  resolveActorPlatformCollisions,
  resolveActorTileCollision,
  rotateOffsetDeg,
  setGamepadDeadzoneValue,
  stepPatrolActorsAndCarry,
  toActorSlug,
  triggerGamepadRumble,
  type CachedBackdropCanvas,
  type CachedSpriteFrames,
  type DrawCmd,
  type ScheduledTask,
  type StageActor,
  type StageAfterimage,
  type StageCameraState,
  type StageEmitter,
  type StageLight,
  type StageLightningBolt,
  type StageMusicPlayerState,
  type StageParticle,
  type StageTransition,
} from './stage/stageRuntimeUtils';
import {
  STANDARD_TOOL_IDS,
  type AppId,
  type CraftCartridge,
  type DesktopFolder,
  type DesktopShortcut,
  type ProjectAsset,
  type StageConfig,
  type StoreCatalogItem,
  type TrashedItem,
} from '../../types/craft';

interface CraftStageAppProps {
  cartridge: CraftCartridge;
  copperStops: number[];
  stageWidth?: number;
  stageHeight?: number;
  showGrid?: boolean;
  scenes?: ProjectScene[];
  activeSceneId?: string;
  startSceneId?: string;
  onActiveSceneChange?: (sceneId: string) => void;
  isPlaying: boolean;
  crtEnabled?: boolean;
  resetNonce: number;
  bootNonce?: number;
  suppressInitialBoot?: boolean;
  onChangeStageConfig: (patch: Partial<StageConfig>) => void;
  onFpsUpdate: (fps: number) => void;
  onDropAssetId?: (assetId: string) => void;
  onImportAndApplyLibraryAsset?: (draft: AssetDraft) => void;
  projects?: CraftCartridge[];
  folders?: DesktopFolder[];
  shortcuts?: DesktopShortcut[];
  allStoreItems?: StoreCatalogItem[];
  trashedItems?: TrashedItem[];
  onUpsertAsset?: (
    input: Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string }
  ) => ProjectAsset | null;
  onDeleteAsset?: (assetId: string) => void;
  onOpenApp?: (id: AppId) => void;
  onPauseStage?: () => void;
  onTogglePlayStage?: () => void;
  onResetStage?: () => void;
  onLoadStarterDemo?: () => void;
  stageMode?: StageViewMode;
  onRequestStageMode?: (mode: StageViewMode) => void;
  playFromSpawn?: { sceneId: string; x: number; y: number; nonce: number } | null;
  isFullscreen?: boolean;
  hideBuiltinTouchControls?: boolean;
}

export function CraftStageApp({
  cartridge,
  stageWidth: rawStageWidth = DEFAULT_STAGE_W,
  stageHeight: rawStageHeight = DEFAULT_STAGE_H,
  showGrid = false,
  scenes: propScenes,
  activeSceneId: propActiveSceneId,
  startSceneId: propStartSceneId,
  onActiveSceneChange,
  isPlaying,
  crtEnabled = false,
  resetNonce,
  bootNonce = 0,
  suppressInitialBoot = false,
  onChangeStageConfig,
  onFpsUpdate,
  onDropAssetId,
  onImportAndApplyLibraryAsset,
  projects,
  folders,
  shortcuts,
  allStoreItems,
  trashedItems,
  onUpsertAsset,
  onDeleteAsset,
  onOpenApp,
  onPauseStage,
  onTogglePlayStage,
  onResetStage,
  onLoadStarterDemo,
  stageMode = 'dev',
  onRequestStageMode,
  playFromSpawn = null,
  isFullscreen = false,
  hideBuiltinTouchControls = false,
}: CraftStageAppProps) {
  const { stageWidth, stageHeight } = clampStageResolution(rawStageWidth, rawStageHeight);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dragAssetActive, setDragAssetActive] = useState(false);
  const [stageEmpty, setStageEmpty] = useState(true);
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const coarse =
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    return coarse || window.innerWidth <= 1024;
  });
  useEffect(() => {
    const updateTouch = () => {
      const coarse =
        typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
      setIsTouchDevice(coarse || window.innerWidth <= 1024);
    };
    window.addEventListener('resize', updateTouch);
    window.addEventListener('orientationchange', updateTouch);
    return () => {
      window.removeEventListener('resize', updateTouch);
      window.removeEventListener('orientationchange', updateTouch);
    };
  }, []);
  const [showDebugger, setShowDebugger] = useState(false);
  const showDebuggerRef = useRef(false);
  showDebuggerRef.current = showDebugger;
  const [debugSnapshot, setDebugSnapshot] = useState<{
    camX: number;
    camY: number;
    triggersFired: number;
    actors: Array<{ name: string; tag: string; x: number; y: number; vx: number; vy: number; state: string }>;
    vars: Array<{ name: string; value: number | string | boolean }>;
  }>({ camX: 0, camY: 0, triggersFired: 0, actors: [], vars: [] });
  const firedTriggersRef = useRef<Set<string>>(new Set());
  const insideTriggersRef = useRef<Set<string>>(new Set());
  const lastCheckpointRef = useRef<{ x: number; y: number; name: string } | null>(null);
  const playFromSpawnRef = useRef(playFromSpawn);
  playFromSpawnRef.current = playFromSpawn;
  const lastPlayFromNonceRef = useRef<number>(0);
  const [, setEditorCam] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [viewportBox, setViewportBox] = useState<{ w: number; h: number }>({
    w: stageWidth,
    h: stageHeight,
  });
  const [crtRuntimeOverride, setCrtRuntimeOverride] = useState<boolean | null>(null);
  const suppressInitialBootRef = useRef(suppressInitialBoot);
  suppressInitialBootRef.current = suppressInitialBoot;

  const bootSeqRef = useRef<number>(suppressInitialBoot || !isPlaying ? 0 : 1);
  const lastBootTriggeredAtRef = useRef<number>(0);
  const [cartridgeBootKey, setCartridgeBootKey] = useState<number | null>(
    suppressInitialBoot || !isPlaying ? null : 1
  );

  const triggerCartridgeBoot = () => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - lastBootTriggeredAtRef.current < 160) return;
    lastBootTriggeredAtRef.current = now;
    bootSeqRef.current += 1;
    setCartridgeBootKey(bootSeqRef.current);
    soundEngine.playCartridgeBootChime();
  };

  useEffect(() => {
    if (!suppressInitialBoot && isPlaying) {
      lastBootTriggeredAtRef.current =
        typeof performance !== 'undefined' ? performance.now() : Date.now();
      soundEngine.playCartridgeBootChime();
    }
    // Mount-only check for initial cartridge launch sound
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resolvedScenes =
    propScenes && propScenes.length > 0 ? propScenes : [createDefaultScene()];
  const scenesRef = useRef<ProjectScene[]>(resolvedScenes);
  scenesRef.current = resolvedScenes;

  const startSceneIdRef = useRef<string>(
    propStartSceneId && resolvedScenes.some((s) => s.id === propStartSceneId)
      ? propStartSceneId
      : resolvedScenes[0].id
  );
  startSceneIdRef.current =
    propStartSceneId && resolvedScenes.some((s) => s.id === propStartSceneId)
      ? propStartSceneId
      : resolvedScenes[0].id;

  const currentSceneIdRef = useRef<string>(
    propActiveSceneId && resolvedScenes.some((s) => s.id === propActiveSceneId)
      ? propActiveSceneId
      : startSceneIdRef.current
  );

  const onActiveSceneChangeRef = useRef(onActiveSceneChange);
  onActiveSceneChangeRef.current = onActiveSceneChange;

  const dimsRef = useRef({ w: stageWidth, h: stageHeight });
  dimsRef.current = { w: stageWidth, h: stageHeight };

  const keysRef = useRef<Set<string>>(new Set());
  const lastKeyPressedRef = useRef<string>('');
  const screenMouseRef = useRef({ x: stageWidth / 2, y: stageHeight / 2 });
  const mouseRef = useRef({ x: stageWidth / 2, y: stageHeight / 2, down: false });
  const draggingActorRef = useRef<{
    name: string;
    offsetX: number;
    offsetY: number;
    moved: boolean;
  } | null>(null);
  const zoomScrollRef = useRef<HTMLDivElement>(null);
  const spacePanHeldRef = useRef(false);
  const editorPanDragRef = useRef<{
    startClientX: number;
    startClientY: number;
    startCamX: number;
    startCamY: number;
  } | null>(null);
  const prevGamepadButtonsRef = useRef<Map<number, Set<GamepadButtonId>>>(new Map());
  const musicStateRef = useRef<StageMusicPlayerState | null>(null);
  const lastOpenAppAtRef = useRef<number>(0);
  const saveCacheRef = useRef<{
    id: string;
    map: Record<string, string | number | boolean>;
  } | null>(null);

  const actorsRef = useRef<Map<string, StageActor>>(new Map());
  const emittersRef = useRef<Map<string, StageEmitter>>(new Map());
  const pendingEmitterAttachRef = useRef<
    Map<string, { actor: string; offsetX: number; offsetY: number; followRotation: boolean }>
  >(new Map());
  const drawingsRef = useRef<DrawCmd[]>([]);
  const particlesRef = useRef<StageParticle[]>([]);
  const tasksRef = useRef<ScheduledTask[]>([]);
  const cameraRef = useRef<StageCameraState>({
    x: 0,
    y: 0,
    followActor: '',
    followSmooth: 0.18,
    clampBounds: true,
  });
  const editorCamRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const shakeRef = useRef({ intensity: 0, timer: 0, maxTimer: 0.25 });
  const flashRef = useRef({ colorIdx: 2, timer: 0, maxTimer: 0.2 });
  const hitstopTimerRef = useRef(0);
  const timeScaleRef = useRef(1);
  const patrolTimeAccumRef = useRef(0);
  const afterimagesRef = useRef<StageAfterimage[]>([]);
  const boltsRef = useRef<StageLightningBolt[]>([]);
  const boltSeedRef = useRef(1);
  const ambientDarknessRef = useRef({ amount: 0, colorIdx: 0 });
  const lightsRef = useRef<StageLight[]>([]);
  const lightMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tintScratchRef = useRef<HTMLCanvasElement | null>(null);
  const transitionRef = useRef<StageTransition | null>(null);
  const worldGravityRef = useRef({ gx: 0, gy: 0 });
  const broadcastDepthRef = useRef(0);
  const sceneSwitchDepthRef = useRef(0);

  const bgColorOverrideRef = useRef<number | null>(null);
  const backdropOverrideRef = useRef<string | null>(null);
  const parallaxOverrideRef = useRef<{ x: number; y: number } | null>(null);
  const parallaxLayerOverridesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const collisionContextRef = useRef<{ a: string; b: string }>({ a: '', b: '' });
  const projectileSeqRef = useRef(0);
  const frameCountRef = useRef<number>(0);
  const timerRef = useRef<number>(0);

  const spriteCacheRef = useRef<Map<string, CachedSpriteFrames>>(new Map());
  const backdropCacheRef = useRef<Map<string, CachedBackdropCanvas>>(new Map());
  const cartridgeBackdropCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cartridgeBackdropSurfaceRef = useRef<IndexedBackdropSurface | null>(null);
  const cartridgeBackdropCycleSigRef = useRef<string>('off');
  const cycleGlobalEnabledRef = useRef<boolean>(true);
  const cycleOverridesRef = useRef<Map<string, ColorCycleRuntimeOverride>>(new Map());
  const cycleIndexMapRef = useRef<Uint8Array>(new Uint8Array(64));
  const cycleAbgrLutRef = useRef<Uint32Array>(new Uint32Array(getBaseEhbAbgrLut()));
  const cycleStartMsRef = useRef<number>(performance.now());

  const cartridgeRef = useRef(cartridge);
  cartridgeRef.current = cartridge;
  const projectsRef = useRef(projects);
  projectsRef.current = projects;
  const foldersRef = useRef(folders);
  foldersRef.current = folders;
  const shortcutsRef = useRef(shortcuts);
  shortcutsRef.current = shortcuts;
  const allStoreItemsRef = useRef(allStoreItems);
  allStoreItemsRef.current = allStoreItems;
  const trashedItemsRef = useRef(trashedItems);
  trashedItemsRef.current = trashedItems;
  const onUpsertAssetRef = useRef(onUpsertAsset);
  onUpsertAssetRef.current = onUpsertAsset;
  const onDeleteAssetRef = useRef(onDeleteAsset);
  onDeleteAssetRef.current = onDeleteAsset;
  const onOpenAppRef = useRef(onOpenApp);
  onOpenAppRef.current = onOpenApp;
  const onPauseStageRef = useRef(onPauseStage);
  onPauseStageRef.current = onPauseStage;

  const readSaveMap = (): Record<string, string | number | boolean> => {
    const cid = cartridgeRef.current.id;
    if (saveCacheRef.current && saveCacheRef.current.id === cid) {
      return saveCacheRef.current.map;
    }
    let parsed: Record<string, string | number | boolean> = {};
    try {
      const raw = window.localStorage.getItem(`${SAVE_STORAGE_PREFIX}${cid}`);
      if (raw) {
        const obj = JSON.parse(raw) as unknown;
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          const clean: Record<string, string | number | boolean> = {};
          for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
            if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
              clean[k] = v;
            }
          }
          parsed = clean;
        }
      }
    } catch {
      parsed = {};
    }
    saveCacheRef.current = { id: cid, map: parsed };
    return parsed;
  };

  const writeSaveMap = (next: Record<string, string | number | boolean>) => {
    const cid = cartridgeRef.current.id;
    saveCacheRef.current = { id: cid, map: next };
    try {
      const json = JSON.stringify(next);
      if (json.length <= 65536) {
        window.localStorage.setItem(`${SAVE_STORAGE_PREFIX}${cid}`, json);
      }
    } catch {
      // ignore storage quota errors
    }
  };

  const findDiskTextAsset = (name: string): ProjectAsset | undefined => {
    const clean = name.trim().toLowerCase();
    if (!clean) return undefined;
    return (cartridgeRef.current.assets ?? []).find(
      (a) => a.kind === 'text' && a.name.trim().toLowerCase() === clean
    );
  };

  const runtimeTilemapRef = useRef<DecodedSceneTilemap>(
    decodeSceneTilemap(
      cartridge.tilemaps?.[currentSceneIdRef.current],
      stageWidth,
      stageHeight
    )
  );

  const showGridRef = useRef(showGrid);
  showGridRef.current = showGrid;

  const stageModeRef = useRef(stageMode);
  stageModeRef.current = stageMode;

  const runningRef = useRef(isPlaying);
  runningRef.current = isPlaying;

  const prevIsPlayingRef = useRef(isPlaying);
  useEffect(() => {
    const wasPlaying = prevIsPlayingRef.current;
    prevIsPlayingRef.current = isPlaying;
    if (wasPlaying && !isPlaying) {
      proTrackerEngine.pause();
      // Keep the viewport anchored at the live camera position when pausing
      const clamped = clampCameraPos(
        Math.round(cameraRef.current.x),
        Math.round(cameraRef.current.y)
      );
      editorCamRef.current = clamped;
      setEditorCam(clamped);
    } else if (!wasPlaying && isPlaying) {
      proTrackerEngine.resume();
    }
  }, [isPlaying]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !runningRef.current) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          spacePanHeldRef.current = true;
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spacePanHeldRef.current = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const onChangeStageConfigRef = useRef(onChangeStageConfig);
  onChangeStageConfigRef.current = onChangeStageConfig;

  const getActiveSceneObj = (): ProjectScene => {
    const list = scenesRef.current;
    return (
      list.find((s) => s.id === currentSceneIdRef.current) ??
      list[0] ??
      createDefaultScene()
    );
  };

  const resolveSceneByIdOrName = (idOrName: string): ProjectScene | undefined => {
    const clean = idOrName.trim();
    if (!clean) return undefined;
    const list = scenesRef.current;
    return (
      list.find((s) => s.id === clean) ??
      list.find((s) => s.name.toLowerCase() === clean.toLowerCase())
    );
  };

  const stageEmptyRef = useRef(true);
  const syncEmptyState = () => {
    const activeScene = getActiveSceneObj();
    const hasBackdrop =
      backdropOverrideRef.current !== null
        ? backdropOverrideRef.current !== ''
        : Boolean(
            activeScene.backdropAssetId ||
              (cartridgeRef.current.backdrop && cartridgeRef.current.backdrop.layers.length > 0)
          );
    const tm = runtimeTilemapRef.current;
    const hasTiles = tm.tiles.some((v) => v > 0) || tm.solid.some((v) => v > 0);
    const hasObjects = tm.objects.length > 0;
    const nextEmpty =
      actorsRef.current.size === 0 &&
      emittersRef.current.size === 0 &&
      drawingsRef.current.length === 0 &&
      particlesRef.current.length === 0 &&
      !hasTiles &&
      !hasObjects &&
      !hasBackdrop;
    if (nextEmpty !== stageEmptyRef.current) {
      stageEmptyRef.current = nextEmpty;
      setStageEmpty(nextEmpty);
    }
  };

  const getWorldDims = () => {
    const { w, h } = dimsRef.current;
    const tm = runtimeTilemapRef.current;
    return {
      worldW: Math.max(w, tm.cols * TILE_SIZE),
      worldH: Math.max(h, tm.rows * TILE_SIZE),
    };
  };

  const getActiveViewCam = () =>
    runningRef.current || stageModeRef.current === 'play'
      ? cameraRef.current
      : editorCamRef.current;

  const getWorldMouse = () => {
    const cam = getActiveViewCam();
    return {
      x: Math.round(screenMouseRef.current.x + cam.x),
      y: Math.round(screenMouseRef.current.y + cam.y),
    };
  };

  const clampCameraPos = (x: number, y: number) => {
    const { w, h } = dimsRef.current;
    const { worldW, worldH } = getWorldDims();
    return {
      x: Math.max(0, Math.min(Math.max(0, worldW - w), x)),
      y: Math.max(0, Math.min(Math.max(0, worldH - h), y)),
    };
  };

  const syncEditorCam = (x: number, y: number) => {
    const clamped = clampCameraPos(Math.round(x), Math.round(y));
    editorCamRef.current = clamped;
    setEditorCam(clamped);
  };

  const syncTilemapMeta = () => {
    syncEditorCam(editorCamRef.current.x, editorCamRef.current.y);
  };

  const reloadTilemapForScene = (sceneId: string) => {
    const { w, h } = dimsRef.current;
    runtimeTilemapRef.current = decodeSceneTilemap(
      cartridgeRef.current.tilemaps?.[sceneId],
      w,
      h
    );
    syncTilemapMeta();
  };

  const lastHydratedRef = useRef<{ id: string; w: number; h: number }>({
    id: cartridge.id,
    w: stageWidth,
    h: stageHeight,
  });
  const stageClearedManuallyRef = useRef(false);

  // Hydrate runtime tilemap whenever saved cartridge tilemaps or stage resolution change
  useEffect(() => {
    if (draggingActorRef.current) return;
    const savedTm = cartridge.tilemaps?.[currentSceneIdRef.current];
    const contextChanged =
      lastHydratedRef.current.id !== cartridge.id ||
      lastHydratedRef.current.w !== stageWidth ||
      lastHydratedRef.current.h !== stageHeight;
    lastHydratedRef.current = { id: cartridge.id, w: stageWidth, h: stageHeight };
    if (savedTm || contextChanged) {
      const prevObjects = runtimeTilemapRef.current.objects;
      const nextTm = decodeSceneTilemap(savedTm, stageWidth, stageHeight);
      runtimeTilemapRef.current = nextTm;
      syncTilemapMeta();
      if (!stageClearedManuallyRef.current) {
        if (runningRef.current) {
          if (
            actorsRef.current.size === 0 &&
            (nextTm.objects.length > 0 || craftBlockRuntime.getProgram())
          ) {
            enterScene(currentSceneIdRef.current, 'none', true);
          } else if (!contextChanged) {
            // Diff scene objects so Map Editor add/remove/move edits sync live without interrupting gameplay
            const prevById = new Map(prevObjects.map((o) => [o.id, o]));
            const nextById = new Map(nextTm.objects.map((o) => [o.id, o]));
            for (const prevObj of prevObjects) {
              if (!nextById.has(prevObj.id)) {
                actorsRef.current.delete(prevObj.name.trim().toLowerCase());
              }
            }
            for (const nextObj of nextTm.objects) {
              const prevObj = prevById.get(nextObj.id);
              const nextKey = nextObj.name.trim().toLowerCase();
              const sprite = getSpriteAsset(nextObj.assetId);
              const sz = nextObj.size ?? sprite?.width ?? TILE_SIZE;
              if (!prevObj) {
                runtimeApiRef.current.spawnActor(
                  nextObj.name,
                  nextObj.assetId,
                  nextObj.x,
                  nextObj.y,
                  sz
                );
                if (nextObj.tag) runtimeApiRef.current.setActorTag(nextObj.name, nextObj.tag);
              } else {
                const prevKey = prevObj.name.trim().toLowerCase();
                const renamed = prevKey !== nextKey;
                const changed =
                  renamed ||
                  prevObj.assetId !== nextObj.assetId ||
                  prevObj.x !== nextObj.x ||
                  prevObj.y !== nextObj.y ||
                  prevObj.size !== nextObj.size ||
                  (prevObj.tag ?? '') !== (nextObj.tag ?? '');
                if (changed) {
                  if (renamed) {
                    actorsRef.current.delete(prevKey);
                  }
                  const existing = actorsRef.current.get(nextKey);
                  if (renamed || !existing || prevObj.assetId !== nextObj.assetId || prevObj.size !== nextObj.size) {
                    if (existing || renamed) {
                      runtimeApiRef.current.spawnActor(
                        nextObj.name,
                        nextObj.assetId,
                        nextObj.x,
                        nextObj.y,
                        sz
                      );
                      if (nextObj.tag) runtimeApiRef.current.setActorTag(nextObj.name, nextObj.tag);
                    }
                  } else {
                    existing.x = nextObj.x;
                    existing.y = nextObj.y;
                    existing.tag = nextObj.tag ?? '';
                  }
                }
              }
            }
          }
        } else {
          actorsRef.current.clear();
          spawnSceneObjects(nextTm);
        }
      }
    }
    syncEmptyState();
  }, [cartridge.id, cartridge.tilemaps, stageWidth, stageHeight]);

  // Keep active scene in sync when switched externally (e.g. Blocks scene tabs or Project Props)
  useEffect(() => {
    if (!propActiveSceneId) return;
    if (propActiveSceneId === currentSceneIdRef.current) return;
    if (!scenesRef.current.some((s) => s.id === propActiveSceneId)) return;
    if (runningRef.current) {
      stageClearedManuallyRef.current = false;
      enterScene(propActiveSceneId, 'none', true);
      return;
    }
    currentSceneIdRef.current = propActiveSceneId;
    bgColorOverrideRef.current = null;
    backdropOverrideRef.current = null;
    parallaxOverrideRef.current = null;
    parallaxLayerOverridesRef.current.clear();
    lastCheckpointRef.current = null;
    reloadTilemapForScene(propActiveSceneId);
    if (
      actorsRef.current.size === 0 &&
      !stageClearedManuallyRef.current &&
      runtimeTilemapRef.current.objects.length > 0
    ) {
      spawnSceneObjects(runtimeTilemapRef.current);
    }
    syncEmptyState();
  }, [propActiveSceneId]);

  useEffect(() => {
    const surface = createIndexedBackdropSurface(cartridge.backdrop);
    cartridgeBackdropSurfaceRef.current = surface;
    cartridgeBackdropCanvasRef.current = surface?.canvas ?? null;
    cartridgeBackdropCycleSigRef.current = 'off';
    syncEmptyState();
  }, [cartridge.backdrop]);

  useEffect(() => {
    craftBlockRuntime.registerStageCapture(() => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      return canvas.toDataURL('image/png');
    });
    return () => {
      craftBlockRuntime.registerStageCapture(null);
    };
  }, []);

  const getSpriteAsset = (assetId: string): ProjectAsset | undefined => {
    if (!assetId) return undefined;
    return (cartridgeRef.current.assets ?? []).find(
      (a) => a.id === assetId && a.kind === 'sprite'
    );
  };

  const getSpriteFramesForAsset = (assetId: string): HTMLCanvasElement[] | null => {
    const asset = getSpriteAsset(assetId);
    if (!asset) return null;
    const cached = spriteCacheRef.current.get(asset.id);
    if (cached && cached.stamp === asset.updatedAtMs) {
      return cached.frames;
    }
    const frames = renderSpriteAssetFrames(asset);
    spriteCacheRef.current.set(asset.id, { stamp: asset.updatedAtMs, frames });
    return frames;
  };

  const getTileFramesForAsset = (assetKey: string): HTMLCanvasElement[] | null => {
    if (!assetKey) return null;
    const { assetId, tileIndex } = parseTilePaletteKey(assetKey);
    const asset = (cartridgeRef.current.assets ?? []).find(
      (a) => a.id === assetId && (a.kind === 'tile' || a.kind === 'sprite')
    );
    if (!asset) return null;
    const cachedKey = spriteCacheRef.current.get(assetKey);
    if (cachedKey && cachedKey.stamp === asset.updatedAtMs) {
      return cachedKey.frames;
    }
    let baseCached = spriteCacheRef.current.get(asset.id);
    if (!baseCached || baseCached.stamp !== asset.updatedAtMs) {
      const baseFrames = renderSpriteAssetFrames(asset);
      baseCached = { stamp: asset.updatedAtMs, frames: baseFrames };
      spriteCacheRef.current.set(asset.id, baseCached);
    }
    const w = asset.width ?? TILE_SIZE;
    const h = asset.height ?? TILE_SIZE;
    if (tileIndex !== null || (asset.kind === 'tile' && (w > TILE_SIZE || h > TILE_SIZE))) {
      if (baseCached.frames.length === 0) return null;
      const cols = Math.max(1, Math.floor(w / TILE_SIZE));
      const idx = Math.max(0, tileIndex ?? 0);
      const sx = (idx % cols) * TILE_SIZE;
      const sy = Math.floor(idx / cols) * TILE_SIZE;
      const slicedFrames = baseCached.frames.map((sheet) => {
        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = TILE_SIZE;
        sliceCanvas.height = TILE_SIZE;
        const sctx = sliceCanvas.getContext('2d');
        if (sctx) {
          sctx.imageSmoothingEnabled = false;
          sctx.drawImage(sheet, sx, sy, TILE_SIZE, TILE_SIZE, 0, 0, TILE_SIZE, TILE_SIZE);
        }
        return sliceCanvas;
      });
      spriteCacheRef.current.set(assetKey, { stamp: asset.updatedAtMs, frames: slicedFrames });
      return slicedFrames;
    }
    return baseCached.frames;
  };

  const getTileAnimFps = (assetKey: string): number => {
    if (!assetKey) return 0;
    const { assetId } = parseTilePaletteKey(assetKey);
    const asset = (cartridgeRef.current.assets ?? []).find(
      (a) => a.id === assetId && (a.kind === 'tile' || a.kind === 'sprite')
    );
    return asset?.animFps ?? 6;
  };

  const getBackdropCanvasForAsset = (
    assetId: string,
    activeCycleSig?: string,
    lut?: Uint32Array
  ): HTMLCanvasElement | null => {
    if (!assetId) return null;
    const asset = (cartridgeRef.current.assets ?? []).find(
      (a) => a.id === assetId && a.kind === 'backdrop'
    );
    if (!asset || !asset.layers || asset.layers.length === 0) return null;
    let cached = backdropCacheRef.current.get(asset.id);
    if (!cached || cached.stamp !== asset.updatedAtMs) {
      const surface = createIndexedBackdropSurface({
        width: asset.width ?? dimsRef.current.w,
        height: asset.height ?? dimsRef.current.h,
        layers: asset.layers,
      });
      if (!surface) return null;
      cached = { stamp: asset.updatedAtMs, canvas: surface.canvas, surface, cycleSig: 'off' };
      backdropCacheRef.current.set(asset.id, cached);
    }
    if (
      cached.surface &&
      activeCycleSig !== undefined &&
      lut &&
      cached.cycleSig !== activeCycleSig
    ) {
      refreshIndexedBackdropSurface(cached.surface, lut);
      cached.cycleSig = activeCycleSig;
    }
    return cached.canvas;
  };

  const getActorByName = (rawName: string): StageActor | undefined => {
    return actorsRef.current.get(rawName.trim().toLowerCase());
  };

  const actorsOverlap = (a: StageActor, b: StageActor): boolean => {
    if (!a.visible || !b.visible) return false;
    const extA = getActorHalfExtents(a);
    const extB = getActorHalfExtents(b);
    const cA = getActorHitboxCenter(a);
    const cB = getActorHitboxCenter(b);
    return (
      Math.abs(cA.cx - cB.cx) < (extA.halfW + extB.halfW) * 0.9 &&
      Math.abs(cA.cy - cB.cy) < (extA.halfH + extB.halfH) * 0.9
    );
  };

  const buildCollisionTilemap = () => {
    const tm = runtimeTilemapRef.current;
    return {
      cols: tm.cols,
      rows: tm.rows,
      solid: tm.solid,
      getTileHitbox: (col: number, row: number) => {
        const idx = row * tm.cols + col;
        const tileVal = tm.tiles[idx];
        if (!tileVal || tileVal <= 0) return null;
        return resolveTilePaletteHitbox(tm.palette[tileVal - 1], cartridgeRef.current.assets);
      },
    };
  };

  const hasSolidTileUnderFeet = (a: StageActor): boolean =>
    hasActorGroundUnderFeet(a, buildCollisionTilemap(), TILE_SIZE);

  const checkSolidRect = (cx: number, cy: number, halfW: number, halfH: number) => {
    const tm = runtimeTilemapRef.current;
    const minCol = Math.max(0, Math.floor((cx - halfW + 0.5) / TILE_SIZE));
    const maxCol = Math.min(tm.cols - 1, Math.floor((cx + halfW - 0.5) / TILE_SIZE));
    const minRow = Math.max(0, Math.floor((cy - halfH + 0.5) / TILE_SIZE));
    const maxRow = Math.min(tm.rows - 1, Math.floor((cy + halfH - 0.5) / TILE_SIZE));
    let hit = false;
    let firstCol = maxCol;
    let lastCol = minCol;
    let firstRow = maxRow;
    let lastRow = minRow;
    for (let r = minRow; r <= maxRow; r += 1) {
      for (let c = minCol; c <= maxCol; c += 1) {
        if (tm.solid[r * tm.cols + c] === 1) {
          hit = true;
          if (c < firstCol) firstCol = c;
          if (c > lastCol) lastCol = c;
          if (r < firstRow) firstRow = r;
          if (r > lastRow) lastRow = r;
        }
      }
    }
    return { hit, firstCol, lastCol, firstRow, lastRow };
  };

  const checkZoneRect = (
    cx: number,
    cy: number,
    halfW: number,
    halfH: number,
    zoneCode: number
  ): boolean => {
    const tm = runtimeTilemapRef.current;
    const minCol = Math.max(0, Math.floor((cx - halfW + 0.5) / TILE_SIZE));
    const maxCol = Math.min(tm.cols - 1, Math.floor((cx + halfW - 0.5) / TILE_SIZE));
    const minRow = Math.max(0, Math.floor((cy - halfH + 0.5) / TILE_SIZE));
    const maxRow = Math.min(tm.rows - 1, Math.floor((cy + halfH - 0.5) / TILE_SIZE));
    for (let r = minRow; r <= maxRow; r += 1) {
      for (let c = minCol; c <= maxCol; c += 1) {
        if (tm.solid[r * tm.cols + c] === zoneCode) {
          return true;
        }
      }
    }
    return false;
  };

  const resolveParentedActors = () => {
    for (let pass = 0; pass < 4; pass += 1) {
      for (const actor of actorsRef.current.values()) {
        if (!actor.parentActor) continue;
        const parent = actorsRef.current.get(actor.parentActor);
        if (!parent || parent === actor) continue;
        const off = actor.attachFollowRotation
          ? rotateOffsetDeg(actor.attachOffsetX, actor.attachOffsetY, parent.angle)
          : { x: actor.attachOffsetX, y: actor.attachOffsetY };
        actor.x = parent.x + off.x;
        actor.y = parent.y + off.y;
        if (actor.attachFollowRotation) {
          actor.angle = parent.angle;
        }
      }
    }
  };

  const pushParticles = (
    x: number,
    y: number,
    count: number,
    colorIdx: number,
    style: ParticleStyleKind = 'sparks',
    exhaustAngleDeg?: number
  ) => {
    const n = Math.max(1, Math.min(64, Math.round(count || 12)));
    for (let i = 0; i < n; i += 1) {
      if (particlesRef.current.length >= MAX_PARTICLES) {
        particlesRef.current.shift();
      }
      const p = createStyledParticle(x, y, colorIdx, style);
      if (
        typeof exhaustAngleDeg === 'number' &&
        (style === 'fire' || style === 'smoke' || style === 'sparks')
      ) {
        const spread = style === 'smoke' ? 0.5 : style === 'fire' ? 0.36 : 0.6;
        const ang = (exhaustAngleDeg * Math.PI) / 180 + (Math.random() - 0.5) * spread;
        const speed =
          style === 'smoke'
            ? 0.7 + Math.random() * 1.1
            : style === 'fire'
              ? 1.5 + Math.random() * 2.2
              : 1.6 + Math.random() * 2.9;
        p.vx = Math.cos(ang) * speed;
        p.vy = Math.sin(ang) * speed;
        if (style === 'fire') p.gravity = 0;
      }
      particlesRef.current.push(p);
    }
    syncEmptyState();
  };

  const clearSceneEntities = () => {
    actorsRef.current.clear();
    emittersRef.current.clear();
    pendingEmitterAttachRef.current.clear();
    drawingsRef.current = [];
    particlesRef.current = [];
    tasksRef.current = [];
    cameraRef.current = {
      x: 0,
      y: 0,
      followActor: '',
      followSmooth: 0.18,
      clampBounds: true,
    };
    shakeRef.current.timer = 0;
    flashRef.current.timer = 0;
    hitstopTimerRef.current = 0;
    timeScaleRef.current = 1;
    patrolTimeAccumRef.current = 0;
    afterimagesRef.current = [];
    boltsRef.current = [];
    ambientDarknessRef.current = { amount: 0, colorIdx: 0 };
    lightsRef.current = [];
    worldGravityRef.current = { gx: 0, gy: 0 };
    bgColorOverrideRef.current = null;
    backdropOverrideRef.current = null;
    parallaxOverrideRef.current = null;
    parallaxLayerOverridesRef.current.clear();
    cycleGlobalEnabledRef.current = true;
    cycleOverridesRef.current.clear();
    cycleStartMsRef.current = performance.now();
    lastCheckpointRef.current = null;
    collisionContextRef.current = { a: '', b: '' };
    firedTriggersRef.current.clear();
    insideTriggersRef.current.clear();
  };

  const spawnSceneObjects = (tm: DecodedSceneTilemap) => {
    for (const obj of tm.objects) {
      const sprite = getSpriteAsset(obj.assetId);
      const sz = obj.size ?? sprite?.width ?? TILE_SIZE;
      runtimeApiRef.current.spawnActor(obj.name, obj.assetId, obj.x, obj.y, sz);
      if (obj.tag) {
        runtimeApiRef.current.setActorTag(obj.name, obj.tag);
      }
      if (
        typeof obj.patrolToX === 'number' &&
        typeof obj.patrolToY === 'number'
      ) {
        runtimeApiRef.current.patrolActor(
          obj.name,
          obj.x,
          obj.y,
          obj.patrolToX,
          obj.patrolToY,
          obj.patrolSpeed ?? 48
        );
      }
    }
  };

  const enterScene = (
    targetSceneId: string,
    transition: SceneTransitionKind,
    isFullRestart: boolean
  ) => {
    if (sceneSwitchDepthRef.current >= 4) return;
    const target =
      resolveSceneByIdOrName(targetSceneId) ?? scenesRef.current[0] ?? createDefaultScene();

    sceneSwitchDepthRef.current += 1;
    try {
      const prevSceneId = currentSceneIdRef.current;
      if (!isFullRestart && prevSceneId) {
        craftBlockRuntime.getProgram()?.onSceneExit(prevSceneId, runtimeApiRef.current);
      }

      clearSceneEntities();
      currentSceneIdRef.current = target.id;
      reloadTilemapForScene(target.id);
      spawnSceneObjects(runtimeTilemapRef.current);
      if (isFullRestart) {
        frameCountRef.current = 0;
        timerRef.current = 0;
        lastKeyPressedRef.current = '';
        musicStateRef.current = null;
        proTrackerEngine.stop();
        setCrtRuntimeOverride(null);
      }

      if (transition !== 'none') {
        transitionRef.current = {
          kind: transition,
          timer: 0.34,
          duration: 0.34,
        };
      } else {
        transitionRef.current = null;
      }

      onActiveSceneChangeRef.current?.(target.id);

      if (isFullRestart) {
        craftBlockRuntime.getProgram()?.onStart(runtimeApiRef.current, target.id);
      } else {
        craftBlockRuntime.getProgram()?.onSceneEnter(target.id, runtimeApiRef.current);
      }
      // Apply Play From Here override from Map Editor if active for this scene
      const pfs = playFromSpawnRef.current;
      if (pfs && pfs.sceneId === target.id && pfs.nonce !== lastPlayFromNonceRef.current) {
        lastPlayFromNonceRef.current = pfs.nonce;
        for (const actor of actorsRef.current.values()) {
          if (actor.tag === 'player' || actor.name.toLowerCase() === 'player') {
            actor.x = pfs.x;
            actor.y = pfs.y;
            actor.prevX = pfs.x;
            actor.prevY = pfs.y;
            actor.vx = 0;
            actor.vy = 0;
            cameraRef.current.x = Math.max(0, pfs.x - dimsRef.current.w / 2);
            cameraRef.current.y = Math.max(0, pfs.y - dimsRef.current.h / 2);
            break;
          }
        }
      }
      syncEmptyState();
    } finally {
      sceneSwitchDepthRef.current -= 1;
    }
  };

  const runtimeApiRef = useRef<StageRuntimeApi>({
    // ── Actors, Looks, Parenting & Sprite Animations ─────────────────────────
    spawnActor: (name, spriteAssetId, x, y, size) => {
      const cleanName = name.trim() || 'actor';
      const key = cleanName.toLowerCase();
      const spriteAsset = getSpriteAsset(spriteAssetId);
      const nativeSize = spriteAsset?.width ?? 16;
      const clampedSize = Math.max(4, Math.min(256, Math.round(size && size > 0 ? size : nativeSize)));
      const frameCount = spriteAsset?.frames?.length ?? 1;
      const defaultClip = resolveSpriteAnimClip(spriteAsset);
      const startFrame = defaultClip
        ? Math.max(0, Math.min(frameCount - 1, defaultClip.startFrame))
        : 0;
      const endFrame = defaultClip
        ? Math.max(startFrame, Math.min(frameCount - 1, defaultClip.endFrame))
        : Math.max(0, frameCount - 1);
      const spriteHb = spriteAsset?.hitbox
        ? spriteHitboxToActorOffsets(
            spriteAsset.hitbox,
            spriteAsset.width ?? 16,
            spriteAsset.height ?? 16,
            clampedSize
          )
        : null;
      actorsRef.current.set(key, {
        name: cleanName,
        assetId: spriteAssetId,
        tag: '',
        x: Number.isFinite(x) ? x : dimsRef.current.w / 2,
        y: Number.isFinite(y) ? y : dimsRef.current.h / 2,
        prevX: Number.isFinite(x) ? x : dimsRef.current.w / 2,
        prevY: Number.isFinite(y) ? y : dimsRef.current.h / 2,
        vx: 0,
        vy: 0,
        size: clampedSize,
        scaleX: 1,
        scaleY: 1,
        angle: 0,
        opacity: 100,
        flipX: false,
        flipY: false,
        friction: 0,
        gravity: 0,
        gravityX: 0,
        restitution: null,
        grounded: false,
        bounceWalls: false,
        wrapWalls: false,
        visible: true,
        attachOffsetX: 0,
        attachOffsetY: 0,
        attachFollowRotation: true,
        ...(spriteHb ?? {}),
        flashColorIdx: 2,
        flashTimer: 0,
        tintColorIdx: null,
        tintStrength: 0,
        sayTimer: 0,
        frameIndex: startFrame,
        animState: defaultClip ? defaultClip.name.toLowerCase() : '',
        animStartFrame: startFrame,
        animEndFrame: endFrame,
        animFinished: false,
        animPlaying: endFrame > startFrame,
        animFps: defaultClip?.fps ?? spriteAsset?.animFps ?? 8,
        animLoop: defaultClip ? defaultClip.loop : true,
        animAccum: 0,
      });
      syncEmptyState();
    },
    cloneActor: (sourceName, newName) => {
      const src = getActorByName(sourceName);
      if (!src) return;
      const cleanNew = newName.trim() || `${src.name}_${actorsRef.current.size + 1}`;
      const key = cleanNew.toLowerCase();
      actorsRef.current.set(key, {
        ...src,
        name: cleanNew,
        glide: undefined,
        ...(src.patrol ? { patrol: { ...src.patrol } } : {}),
        ...(src.data ? { data: { ...src.data } } : {}),
      });
      syncEmptyState();
    },
    removeActor: (name) => {
      actorsRef.current.delete(name.trim().toLowerCase());
      syncEmptyState();
    },
    clearActors: () => {
      actorsRef.current.clear();
      syncEmptyState();
    },
    setActorSprite: (name, spriteAssetId) => {
      const a = getActorByName(name);
      if (!a) return;
      a.assetId = spriteAssetId;
      const spriteAsset = getSpriteAsset(spriteAssetId);
      const frameCount = spriteAsset?.frames?.length ?? 1;
      const defaultClip = resolveSpriteAnimClip(spriteAsset);
      const startFrame = defaultClip
        ? Math.max(0, Math.min(frameCount - 1, defaultClip.startFrame))
        : 0;
      const endFrame = defaultClip
        ? Math.max(startFrame, Math.min(frameCount - 1, defaultClip.endFrame))
        : Math.max(0, frameCount - 1);
      a.frameIndex = startFrame;
      a.animState = defaultClip ? defaultClip.name.toLowerCase() : '';
      a.animStartFrame = startFrame;
      a.animEndFrame = endFrame;
      a.animFinished = false;
      a.animAccum = 0;
      a.animPlaying = endFrame > startFrame;
      a.animLoop = defaultClip ? defaultClip.loop : true;
      if (defaultClip?.fps) a.animFps = defaultClip.fps;
      else if (spriteAsset?.animFps) a.animFps = spriteAsset.animFps;
    },
    setActorVisible: (name, visible) => {
      const a = getActorByName(name);
      if (a) a.visible = visible;
    },
    setActorSize: (name, size) => {
      const a = getActorByName(name);
      if (a) a.size = Math.max(4, Math.min(256, Math.round(size || a.size || 16)));
    },
    changeActorSize: (name, delta) => {
      const a = getActorByName(name);
      if (a && Number.isFinite(delta)) {
        a.size = Math.max(4, Math.min(256, Math.round(a.size + delta)));
      }
    },
    setActorScaleXY: (name, sx, sy) => {
      const a = getActorByName(name);
      if (!a) return;
      if (Number.isFinite(sx)) a.scaleX = Math.max(-8, Math.min(8, sx));
      if (Number.isFinite(sy)) a.scaleY = Math.max(-8, Math.min(8, sy));
    },
    setActorOpacity: (name, opacityPct) => {
      const a = getActorByName(name);
      if (a && Number.isFinite(opacityPct)) {
        a.opacity = Math.max(0, Math.min(100, opacityPct));
      }
    },
    flashActor: (name, colorIdx, durationSec) => {
      const a = getActorByName(name);
      if (!a) return;
      a.flashColorIdx = Math.max(0, Math.min(63, Math.round(colorIdx)));
      a.flashTimer = Math.max(0.03, Math.min(5, Number.isFinite(durationSec) ? durationSec : 0.15));
    },
    setActorTint: (name, colorIdx, strengthPct) => {
      const a = getActorByName(name);
      if (!a) return;
      a.tintColorIdx = Math.max(0, Math.min(63, Math.round(colorIdx)));
      a.tintStrength = Math.max(0, Math.min(100, Number.isFinite(strengthPct) ? strengthPct : 65));
    },
    clearActorTint: (name) => {
      const a = getActorByName(name);
      if (!a) return;
      a.tintColorIdx = null;
      a.tintStrength = 0;
    },
    setActorAfterimage: (name, enabled, colorIdx = 14, fadeSec = 0.22) => {
      const a = getActorByName(name);
      if (!a) return;
      a.afterimageEnabled = Boolean(enabled);
      a.afterimageColorIdx = Math.max(0, Math.min(63, Math.round(colorIdx)));
      a.afterimageFadeSec = Math.max(
        0.05,
        Math.min(2, Number.isFinite(fadeSec) ? fadeSec : 0.22)
      );
      if (!enabled) a.afterimageAccum = 0;
    },
    setActorFlip: (name, axis, flipped) => {
      const a = getActorByName(name);
      if (!a) return;
      if (axis === 'x') a.flipX = flipped;
      else a.flipY = flipped;
    },
    setActorAngle: (name, angleDeg) => {
      const a = getActorByName(name);
      if (a && Number.isFinite(angleDeg)) a.angle = angleDeg;
    },
    turnActor: (name, deltaDeg) => {
      const a = getActorByName(name);
      if (a && Number.isFinite(deltaDeg)) a.angle = (a.angle + deltaDeg) % 360;
    },
    pointActorTowards: (name, target) => {
      const a = getActorByName(name);
      if (!a) return;
      const wm = getWorldMouse();
      let tx = wm.x;
      let ty = wm.y;
      const lower = target.trim().toLowerCase();
      if (lower !== 'mouse' && lower !== '_mouse_') {
        const other = getActorByName(target);
        if (!other) return;
        tx = other.x;
        ty = other.y;
      }
      a.angle = (Math.atan2(ty - a.y, tx - a.x) * 180) / Math.PI;
    },
    attachActor: (childName, parentName, offsetX, offsetY, followRotation) => {
      const childKey = childName.trim().toLowerCase();
      const parentKey = parentName.trim().toLowerCase();
      const child = actorsRef.current.get(childKey);
      const parent = actorsRef.current.get(parentKey);
      if (!child || !parent || childKey === parentKey) return;
      // Guard against parenting cycles
      let cursor: string | undefined = parent.parentActor;
      for (let i = 0; i < 8 && cursor; i += 1) {
        if (cursor === childKey) return;
        cursor = actorsRef.current.get(cursor)?.parentActor;
      }
      child.parentActor = parentKey;
      child.attachOffsetX = Number.isFinite(offsetX) ? offsetX : 0;
      child.attachOffsetY = Number.isFinite(offsetY) ? offsetY : 0;
      child.attachFollowRotation = followRotation;
      child.glide = undefined;
      resolveParentedActors();
    },
    detachActor: (childName) => {
      const child = getActorByName(childName);
      if (child) child.parentActor = undefined;
    },
    actorSay: (name, text, durationSec) => {
      const a = getActorByName(name);
      if (!a) return;
      a.sayText = String(text ?? '').slice(0, 64);
      a.sayTimer = durationSec > 0 ? durationSec : 9999;
    },
    clearActorSay: (name) => {
      const a = getActorByName(name);
      if (!a) return;
      a.sayText = undefined;
      a.sayTimer = 0;
    },
    setActorLayer: (name, order) => {
      const key = name.trim().toLowerCase();
      const actor = actorsRef.current.get(key);
      if (!actor) return;
      actorsRef.current.delete(key);
      if (order === 'front') {
        actorsRef.current.set(key, actor);
      } else {
        const next = new Map<string, StageActor>([[key, actor], ...actorsRef.current.entries()]);
        actorsRef.current = next;
      }
    },
    setActorTag: (name, tag) => {
      const a = getActorByName(name);
      if (a) a.tag = tag.trim().toLowerCase();
    },
    getActorTag: (name) => {
      const a = getActorByName(name);
      return a?.tag ?? '';
    },
    setActorData: (name, key, value) => {
      const a = getActorByName(name);
      const cleanKey = key.trim().toLowerCase().slice(0, 48);
      if (!a || !cleanKey) return;
      if (!a.data) a.data = {};
      a.data[cleanKey] =
        typeof value === 'number' || typeof value === 'boolean'
          ? value
          : String(value ?? '').slice(0, 256);
    },
    getActorData: (name, key) => {
      const a = getActorByName(name);
      const cleanKey = key.trim().toLowerCase().slice(0, 48);
      if (!a?.data || !cleanKey) return 0;
      return cleanKey in a.data ? a.data[cleanKey] : 0;
    },
    changeActorData: (name, key, delta) => {
      const a = getActorByName(name);
      const cleanKey = key.trim().toLowerCase().slice(0, 48);
      if (!a || !cleanKey || !Number.isFinite(delta)) return;
      if (!a.data) a.data = {};
      const prev = typeof a.data[cleanKey] === 'number' ? (a.data[cleanKey] as number) : Number(a.data[cleanKey] ?? 0) || 0;
      a.data[cleanKey] = prev + delta;
    },
    setActorHitbox: (name, width, height, offsetX, offsetY) => {
      const a = getActorByName(name);
      if (!a) return;
      a.hitboxW = Number.isFinite(width) ? Math.max(2, Math.min(256, width)) : undefined;
      a.hitboxH = Number.isFinite(height) ? Math.max(2, Math.min(256, height)) : undefined;
      a.hitboxOffX = Number.isFinite(offsetX) ? Math.max(-128, Math.min(128, offsetX)) : 0;
      a.hitboxOffY = Number.isFinite(offsetY) ? Math.max(-128, Math.min(128, offsetY)) : 0;
    },
    clearActorHitbox: (name) => {
      const a = getActorByName(name);
      if (!a) return;
      a.hitboxW = undefined;
      a.hitboxH = undefined;
      a.hitboxOffX = undefined;
      a.hitboxOffY = undefined;
    },
    listActorsByTag: (tag) => {
      const cleanTag = tag.trim().toLowerCase();
      const out: string[] = [];
      for (const a of actorsRef.current.values()) {
        if (!cleanTag || a.tag === cleanTag) {
          out.push(a.name);
        }
      }
      return out;
    },
    playActorAnimation: (name, fps, loop) => {
      const a = getActorByName(name);
      if (!a) return;
      const asset = getSpriteAsset(a.assetId);
      const total = asset?.frames?.length ?? 1;
      const targetFps = fps > 0 ? Math.max(1, Math.min(30, fps)) : (asset?.animFps ?? a.animFps ?? 8);
      a.animState = '';
      a.animStartFrame = 0;
      a.animEndFrame = Math.max(0, total - 1);
      a.animFinished = false;
      a.animFps = targetFps;
      a.animLoop = loop;
      a.animPlaying = true;
      a.animAccum = 0;
    },
    playActorAnimState: (name, stateName, restart = false) => {
      const a = getActorByName(name);
      if (!a) return;
      const asset = getSpriteAsset(a.assetId);
      const clip = resolveSpriteAnimClip(asset, stateName);
      if (!clip) return;
      const key = clip.name.toLowerCase();
      const frames = getSpriteFramesForAsset(a.assetId);
      const total = frames ? frames.length : 1;
      const startFrame = Math.max(0, Math.min(total - 1, clip.startFrame));
      const endFrame = Math.max(startFrame, Math.min(total - 1, clip.endFrame));
      if (
        !restart &&
        a.animState === key &&
        a.animStartFrame === startFrame &&
        a.animEndFrame === endFrame
      ) {
        return;
      }
      a.animState = key;
      a.animStartFrame = startFrame;
      a.animEndFrame = endFrame;
      a.frameIndex = startFrame;
      a.animFps = Math.max(1, Math.min(30, clip.fps));
      a.animLoop = clip.loop;
      a.animAccum = 0;
      a.animFinished = endFrame <= startFrame && !clip.loop;
      a.animPlaying = endFrame > startFrame;
    },
    stopActorAnimation: (name) => {
      const a = getActorByName(name);
      if (a) a.animPlaying = false;
    },
    isActorAnimating: (name) => {
      const a = getActorByName(name);
      return Boolean(a && a.animPlaying);
    },
    isActorAnimFinished: (name) => {
      const a = getActorByName(name);
      return Boolean(a && a.animFinished);
    },
    getActorAnimState: (name) => {
      const a = getActorByName(name);
      return a?.animState ?? '';
    },
    setActorFrame: (name, frameOneBased) => {
      const a = getActorByName(name);
      if (!a) return;
      const frames = getSpriteFramesForAsset(a.assetId);
      const total = frames ? frames.length : 1;
      const idx = Math.max(0, Math.min(total - 1, Math.round(frameOneBased) - 1));
      a.frameIndex = idx;
      a.animAccum = 0;
    },
    nextActorFrame: (name) => {
      const a = getActorByName(name);
      if (!a) return;
      const frames = getSpriteFramesForAsset(a.assetId);
      const total = frames ? frames.length : 1;
      const start = Math.max(0, Math.min(total - 1, a.animStartFrame));
      const end = Math.max(start, Math.min(total - 1, a.animEndFrame));
      const span = end - start + 1;
      const rel = Math.max(0, a.frameIndex - start);
      a.frameIndex = start + ((rel + 1) % Math.max(1, span));
      a.animAccum = 0;
    },
    getActorFrame: (name) => {
      const a = getActorByName(name);
      if (!a) return 1;
      return a.frameIndex + 1;
    },
    getActorFrameCount: (name) => {
      const a = getActorByName(name);
      if (!a) return 0;
      const frames = getSpriteFramesForAsset(a.assetId);
      return frames ? frames.length : 1;
    },

    // ── Motion, Gravity & Tilemap Physics ────────────────────────────────────
    setActorPos: (name, x, y) => {
      const a = getActorByName(name);
      if (!a) return;
      a.glide = undefined;
      if (Number.isFinite(x)) {
        a.x = x;
        a.prevX = x;
      }
      if (Number.isFinite(y)) {
        a.y = y;
        a.prevY = y;
      }
    },
    setActorAxisPos: (name, axis, value) => {
      const a = getActorByName(name);
      if (!a || !Number.isFinite(value)) return;
      a.glide = undefined;
      if (axis === 'x') {
        a.x = value;
        a.prevX = value;
      } else {
        a.y = value;
        a.prevY = value;
      }
    },
    moveActor: (name, dx, dy) => {
      const a = getActorByName(name);
      if (!a) return;
      a.prevX = a.x;
      a.prevY = a.y;
      if (Number.isFinite(dx)) a.x += dx;
      if (Number.isFinite(dy)) a.y += dy;
    },
    moveActorSteps: (name, steps) => {
      const a = getActorByName(name);
      if (!a || !Number.isFinite(steps)) return;
      const rad = (a.angle * Math.PI) / 180;
      a.x += Math.cos(rad) * steps;
      a.y += Math.sin(rad) * steps;
    },
    glideActorTo: (name, x, y, durationSec) => {
      const a = getActorByName(name);
      if (!a) return;
      const dur = Math.max(0.02, Number.isFinite(durationSec) ? durationSec : 0.5);
      a.glide = {
        startX: a.x,
        startY: a.y,
        targetX: Number.isFinite(x) ? x : a.x,
        targetY: Number.isFinite(y) ? y : a.y,
        elapsed: 0,
        duration: dur,
      };
    },
    goActorToTarget: (name, target) => {
      const a = getActorByName(name);
      if (!a) return;
      a.glide = undefined;
      const { w, h } = dimsRef.current;
      const { worldW, worldH } = getWorldDims();
      if (target === 'random') {
        const margin = Math.min(a.size / 2, Math.min(worldW, worldH) / 4);
        a.x = Math.round(margin + Math.random() * Math.max(1, worldW - margin * 2));
        a.y = Math.round(margin + Math.random() * Math.max(1, worldH - margin * 2));
      } else if (target === 'center') {
        const cam = getActiveViewCam();
        a.x = Math.round(cam.x + w / 2);
        a.y = Math.round(cam.y + h / 2);
      } else {
        const wm = getWorldMouse();
        a.x = wm.x;
        a.y = wm.y;
      }
    },
    setActorVelocity: (name, vx, vy) => {
      const a = getActorByName(name);
      if (!a) return;
      if (Number.isFinite(vx)) a.vx = vx;
      if (Number.isFinite(vy)) a.vy = vy;
    },
    changeActorVelocity: (name, dvx, dvy) => {
      const a = getActorByName(name);
      if (!a) return;
      if (Number.isFinite(dvx)) a.vx += dvx;
      if (Number.isFinite(dvy)) a.vy += dvy;
    },
    thrustActor: (name, speed) => {
      const a = getActorByName(name);
      if (!a || !Number.isFinite(speed)) return;
      const rad = (a.angle * Math.PI) / 180;
      a.vx += Math.cos(rad) * speed;
      a.vy += Math.sin(rad) * speed;
    },
    setActorFriction: (name, friction) => {
      const a = getActorByName(name);
      if (a && Number.isFinite(friction)) {
        a.friction = Math.max(0, Math.min(1, friction));
      }
    },
    setActorGravity: (name, gravity) => {
      const a = getActorByName(name);
      if (a && Number.isFinite(gravity)) a.gravity = gravity;
    },
    setActorGravityXY: (name, gx, gy) => {
      const a = getActorByName(name);
      if (!a) return;
      if (Number.isFinite(gx)) a.gravityX = gx;
      if (Number.isFinite(gy)) a.gravity = gy;
    },
    setWorldGravity: (gx, gy) => {
      if (Number.isFinite(gx)) worldGravityRef.current.gx = gx;
      if (Number.isFinite(gy)) worldGravityRef.current.gy = gy;
    },
    setActorRestitution: (name, restitution) => {
      const a = getActorByName(name);
      if (a && Number.isFinite(restitution)) {
        a.restitution = Math.max(0, Math.min(1, restitution));
      }
    },
    setActorBounce: (name, enabled) => {
      const a = getActorByName(name);
      if (a) a.bounceWalls = enabled;
    },
    setActorWrap: (name, enabled) => {
      const a = getActorByName(name);
      if (a) a.wrapWalls = enabled;
    },
    keepActorInBounds: (name) => {
      const a = getActorByName(name);
      if (!a) return;
      const { halfW, halfH } = getActorHalfExtents(a);
      const { worldW, worldH } = getWorldDims();
      a.x = Math.max(halfW, Math.min(worldW - halfW, a.x));
      a.y = Math.max(halfH, Math.min(worldH - halfH, a.y));
    },
    collideActorWithTiles: (name) => {
      const a = getActorByName(name);
      if (!a) return false;
      const prevYBeforeTiles = a.prevY;
      const tileHit = resolveActorTileCollision(a, buildCollisionTilemap(), TILE_SIZE);
      const platHit = resolveActorPlatformCollisions(
        a,
        actorsRef.current.values(),
        a.grounded ? undefined : prevYBeforeTiles
      );
      if (platHit) {
        a.prevY = a.y;
      }
      return tileHit || platHit;
    },
    isActorGrounded: (name) => {
      const a = getActorByName(name);
      if (!a) return false;
      return (
        a.grounded ||
        hasSolidTileUnderFeet(a) ||
        isActorStandingOnPlatform(a, actorsRef.current.values())
      );
    },
    setActorPlatform: (name, enabled, mode = 'oneway') => {
      const a = getActorByName(name);
      if (!a) return;
      a.isPlatform = enabled;
      a.platformMode = mode === 'solid' ? 'solid' : 'oneway';
    },
    patrolActor: (name, x1, y1, x2, y2, speed) => {
      const a = getActorByName(name);
      if (!a) return;
      const safeSpeed = Math.max(0, Math.min(24, Number.isFinite(speed) ? speed : 1.5));
      a.glide = undefined;
      a.patrol = {
        x1: Number.isFinite(x1) ? x1 : a.x,
        y1: Number.isFinite(y1) ? y1 : a.y,
        x2: Number.isFinite(x2) ? x2 : a.x,
        y2: Number.isFinite(y2) ? y2 : a.y,
        speed: safeSpeed,
        t: 0,
        dir: 1,
      };
      a.x = a.patrol.x1;
      a.y = a.patrol.y1;
      a.prevX = a.x;
      a.prevY = a.y;
    },
    stopActorPatrol: (name) => {
      const a = getActorByName(name);
      if (!a) return;
      a.patrol = undefined;
      a.vx = 0;
      a.vy = 0;
    },
    pushActorTowards: (name, x, y, speed) => {
      const a = getActorByName(name);
      if (!a || !Number.isFinite(speed)) return;
      const dx = x - a.x;
      const dy = y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 0.001) return;
      a.vx = (dx / len) * speed;
      a.vy = (dy / len) * speed;
    },
    getActorProp: (name, prop: ActorPropKey) => {
      const a = getActorByName(name);
      if (!a) return 0;
      if (prop === 'muzzleX' || prop === 'muzzleY') {
        const asset = getSpriteAsset(a.assetId);
        const off = spriteAnchorToWorldOffset(
          asset?.anchor,
          asset?.width ?? a.size,
          asset?.height ?? a.size,
          a.size,
          a.flipX,
          a.flipY,
          a.scaleX,
          a.scaleY
        );
        return Math.round((prop === 'muzzleX' ? a.x + off.dx : a.y + off.dy) * 100) / 100;
      }
      if (prop === 'restitution') {
        const r = a.restitution ?? (a.bounceWalls ? 1 : 0);
        return Math.round(r * 100) / 100;
      }
      const val = a[prop];
      return typeof val === 'number' && Number.isFinite(val) ? Math.round(val * 100) / 100 : 0;
    },
    actorExists: (name) => actorsRef.current.has(name.trim().toLowerCase()),
    getStageWidth: () => dimsRef.current.w,
    getStageHeight: () => dimsRef.current.h,
    getWorldWidth: () => getWorldDims().worldW,
    getWorldHeight: () => getWorldDims().worldH,

    // ── 2D Camera & Parallax Scrolling ─────────────────────────────────────────
    setCameraPos: (x, y) => {
      const cam = cameraRef.current;
      cam.followActor = '';
      const nx = Number.isFinite(x) ? x : cam.x;
      const ny = Number.isFinite(y) ? y : cam.y;
      const pos = cam.clampBounds ? clampCameraPos(nx, ny) : { x: nx, y: ny };
      cam.x = pos.x;
      cam.y = pos.y;
    },
    moveCamera: (dx, dy) => {
      const cam = cameraRef.current;
      const nx = cam.x + (Number.isFinite(dx) ? dx : 0);
      const ny = cam.y + (Number.isFinite(dy) ? dy : 0);
      const pos = cam.clampBounds ? clampCameraPos(nx, ny) : { x: nx, y: ny };
      cam.x = pos.x;
      cam.y = pos.y;
    },
    followCameraActor: (actorName, smooth, clampBounds, lookAheadX) => {
      const cam = cameraRef.current;
      cam.followActor = actorName.trim().toLowerCase();
      cam.followSmooth = Math.max(0.05, Math.min(1, Number.isFinite(smooth) ? smooth : 0.18));
      cam.clampBounds = clampBounds;
      if (typeof lookAheadX === 'number' && Number.isFinite(lookAheadX)) {
        cam.lookAheadX = Math.max(-240, Math.min(240, lookAheadX));
      }
      const target = actorsRef.current.get(cam.followActor);
      if (target) {
        const { w, h } = dimsRef.current;
        const tx = target.x - w / 2;
        const ty = target.y - h / 2;
        const pos = clampBounds ? clampCameraPos(tx, ty) : { x: tx, y: ty };
        cam.x = pos.x;
        cam.y = pos.y;
      }
    },
    setCameraLookAhead: (lookAheadX) => {
      const cam = cameraRef.current;
      cam.lookAheadX = Math.max(-240, Math.min(240, Number.isFinite(lookAheadX) ? lookAheadX : 0));
    },
    stopCameraFollow: () => {
      cameraRef.current.followActor = '';
    },
    getCameraProp: (axis) =>
      Math.round(axis === 'y' ? cameraRef.current.y : cameraRef.current.x),
    setBackdropParallax: (pxPct, pyPct, layerIndex) => {
      const px = Math.max(0, Math.min(200, Math.round(Number.isFinite(pxPct) ? pxPct : 0)));
      const py = Math.max(0, Math.min(200, Math.round(Number.isFinite(pyPct) ? pyPct : 0)));
      if (typeof layerIndex === 'number' && Number.isFinite(layerIndex) && layerIndex >= 0) {
        parallaxLayerOverridesRef.current.set(Math.trunc(layerIndex), { x: px, y: py });
      } else {
        parallaxOverrideRef.current = { x: px, y: py };
      }
    },

    // ── Collisions, Tiles, Joypad & Sensing ──────────────────────────────────
    isTouchingActor: (aName, bName) => {
      const a = getActorByName(aName);
      const b = getActorByName(bName);
      if (!a || !b) return false;
      return actorsOverlap(a, b);
    },
    isTouchingTag: (name, tag) => {
      const a = getActorByName(name);
      const cleanTag = tag.trim().toLowerCase();
      if (!a || !cleanTag) return false;
      for (const other of actorsRef.current.values()) {
        if (other === a || other.tag !== cleanTag) continue;
        if (actorsOverlap(a, other)) return true;
      }
      return false;
    },
    getTouchedActorByTag: (name, tag) => {
      const a = getActorByName(name);
      const cleanTag = tag.trim().toLowerCase();
      if (!a || !cleanTag) return '';
      for (const other of actorsRef.current.values()) {
        if (other === a || other.tag !== cleanTag) continue;
        if (actorsOverlap(a, other)) return other.name;
      }
      return '';
    },
    isTouchingEdge: (name) => {
      const a = getActorByName(name);
      if (!a) return false;
      const { halfW, halfH } = getActorHalfExtents(a);
      const { worldW, worldH } = getWorldDims();
      return (
        a.x - halfW <= 0 ||
        a.x + halfW >= worldW ||
        a.y - halfH <= 0 ||
        a.y + halfH >= worldH
      );
    },
    isTouchingMouse: (name) => {
      const a = getActorByName(name);
      if (!a || !a.visible) return false;
      const { halfW, halfH } = getActorHalfExtents(a);
      const { cx, cy } = getActorHitboxCenter(a);
      const wm = getWorldMouse();
      return Math.abs(wm.x - cx) <= halfW && Math.abs(wm.y - cy) <= halfH;
    },
    isTouchingSolidTile: (name) => {
      const a = getActorByName(name);
      if (!a || !a.visible) return false;
      const { halfW, halfH } = getActorHalfExtents(a);
      const { cx, cy } = getActorHitboxCenter(a);
      return checkSolidRect(cx, cy, halfW * 0.85, halfH * 0.85).hit;
    },
    isSolidTileAt: (x, y) => {
      const tm = runtimeTilemapRef.current;
      const col = Math.floor(x / TILE_SIZE);
      const row = Math.floor(y / TILE_SIZE);
      if (col < 0 || col >= tm.cols || row < 0 || row >= tm.rows) return false;
      return tm.solid[row * tm.cols + col] === 1;
    },
    isTileSolidAtCell: (col, row) => {
      const tm = runtimeTilemapRef.current;
      const c = Math.trunc(col);
      const r = Math.trunc(row);
      if (c < 0 || c >= tm.cols || r < 0 || r >= tm.rows) return false;
      return tm.solid[r * tm.cols + c] === 1;
    },
    isTouchingTileZone: (name, zone) => {
      const a = getActorByName(name);
      if (!a || !a.visible) return false;
      const { halfW, halfH } = getActorHalfExtents(a);
      const { cx, cy } = getActorHitboxCenter(a);
      return checkZoneRect(cx, cy, halfW * 0.85, halfH * 0.85, tileZoneToCode(zone));
    },
    isTileZoneAt: (x, y, zone) => {
      const tm = runtimeTilemapRef.current;
      const col = Math.floor(x / TILE_SIZE);
      const row = Math.floor(y / TILE_SIZE);
      if (col < 0 || col >= tm.cols || row < 0 || row >= tm.rows) return false;
      return tm.solid[row * tm.cols + col] === tileZoneToCode(zone);
    },
    setTileAt: (col, row, spriteAssetId, solid) => {
      const tm = runtimeTilemapRef.current;
      const c = Math.trunc(col);
      const r = Math.trunc(row);
      if (c < 0 || c >= tm.cols || r < 0 || r >= tm.rows) return;
      let paletteIdx = 0;
      if (spriteAssetId) {
        const existingIdx = tm.palette.indexOf(spriteAssetId);
        if (existingIdx >= 0) {
          paletteIdx = existingIdx + 1;
        } else if (tm.palette.length < MAX_TILEMAP_PALETTE) {
          tm.palette.push(spriteAssetId);
          paletteIdx = tm.palette.length;
        }
      }
      const idx = r * tm.cols + c;
      tm.tiles[idx] = paletteIdx;
      tm.solid[idx] = solid ? 1 : 0;
      syncEmptyState();
    },
    setTileSolidAt: (col, row, solid) => {
      const tm = runtimeTilemapRef.current;
      const c = Math.trunc(col);
      const r = Math.trunc(row);
      if (c < 0 || c >= tm.cols || r < 0 || r >= tm.rows) return;
      tm.solid[r * tm.cols + c] = solid ? 1 : 0;
      syncEmptyState();
    },
    setTileZoneAt: (col, row, zone) => {
      const tm = runtimeTilemapRef.current;
      const c = Math.trunc(col);
      const r = Math.trunc(row);
      if (c < 0 || c >= tm.cols || r < 0 || r >= tm.rows) return;
      tm.solid[r * tm.cols + c] = tileZoneToCode(zone);
      syncEmptyState();
    },
    clearTileAt: (col, row) => {
      const tm = runtimeTilemapRef.current;
      const c = Math.trunc(col);
      const r = Math.trunc(row);
      if (c < 0 || c >= tm.cols || r < 0 || r >= tm.rows) return;
      const idx = r * tm.cols + c;
      tm.tiles[idx] = 0;
      tm.solid[idx] = 0;
      syncEmptyState();
    },
    worldToTile: (pixelVal) => Math.floor((Number.isFinite(pixelVal) ? pixelVal : 0) / TILE_SIZE),
    getTilemapSize: (dim) =>
      dim === 'rows' ? runtimeTilemapRef.current.rows : runtimeTilemapRef.current.cols,
    countActors: (tag) => {
      const cleanTag = (tag ?? '').trim().toLowerCase();
      if (!cleanTag) return actorsRef.current.size;
      let count = 0;
      for (const a of actorsRef.current.values()) {
        if (a.tag === cleanTag) count += 1;
      }
      return count;
    },
    distanceBetween: (aName, bName) => {
      const a = getActorByName(aName);
      const b = getActorByName(bName);
      if (!a || !b) return 9999;
      return Math.round(Math.hypot(a.x - b.x, a.y - b.y));
    },
    distanceToPoint: (name, x, y) => {
      const a = getActorByName(name);
      if (!a) return 9999;
      return Math.round(Math.hypot(a.x - x, a.y - y));
    },
    isKeyDown: (key) => keysRef.current.has(key.toLowerCase()),
    isAnyKeyDown: () => keysRef.current.size > 0,
    getLastKeyPressed: () => lastKeyPressedRef.current,
    getInputAxis: (axis) => {
      const keys = keysRef.current;
      let val = 0;
      if (axis === 'horizontal') {
        if (keys.has('arrowleft') || keys.has('a')) val -= 1;
        if (keys.has('arrowright') || keys.has('d')) val += 1;
      } else {
        if (keys.has('arrowup') || keys.has('w')) val -= 1;
        if (keys.has('arrowdown') || keys.has('s')) val += 1;
      }
      const pad = readGamepadSnapshot(0);
      if (pad) {
        if (axis === 'horizontal') {
          if (isPadButtonPressed(pad, 'left')) val -= 1;
          if (isPadButtonPressed(pad, 'right')) val += 1;
          val += readPadAxis(pad, 'lx');
        } else {
          if (isPadButtonPressed(pad, 'up')) val -= 1;
          if (isPadButtonPressed(pad, 'down')) val += 1;
          val += readPadAxis(pad, 'ly');
        }
      }
      return Math.round(Math.max(-1, Math.min(1, val)) * 100) / 100;
    },
    isGamepadConnected: (padIndex) => Boolean(readGamepadSnapshot(Math.trunc(padIndex))),
    isGamepadButtonDown: (padIndex, button) => {
      const pad = readGamepadSnapshot(Math.trunc(padIndex));
      return Boolean(pad && isPadButtonPressed(pad, button));
    },
    getGamepadAxis: (padIndex, axis) => {
      const pad = readGamepadSnapshot(Math.trunc(padIndex));
      return pad ? readPadAxis(pad, axis) : 0;
    },
    setGamepadDeadzone: (deadzone) => {
      setGamepadDeadzoneValue(deadzone);
    },
    rumbleGamepad: (padIndex, strength, durationMs) => {
      triggerGamepadRumble(Math.trunc(padIndex), strength, durationMs);
    },
    raycastTileDistance: (x, y, angleDeg, maxDist) => {
      const tm = runtimeTilemapRef.current;
      const limit = Math.max(1, Math.min(1600, Number.isFinite(maxDist) ? maxDist : 320));
      const rad = (angleDeg * Math.PI) / 180;
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      const step = 4;
      for (let d = 0; d <= limit; d += step) {
        const px = x + dx * d;
        const py = y + dy * d;
        const col = Math.floor(px / TILE_SIZE);
        const row = Math.floor(py / TILE_SIZE);
        if (col < 0 || row < 0 || col >= tm.cols || row >= tm.rows) return Math.round(d);
        if (tm.solid[row * tm.cols + col] === 1) return Math.round(d);
      }
      return Math.round(limit);
    },
    raycastActorHit: (x, y, angleDeg, maxDist, tag) => {
      const tm = runtimeTilemapRef.current;
      const limit = Math.max(1, Math.min(1600, Number.isFinite(maxDist) ? maxDist : 320));
      const cleanTag = tag.trim().toLowerCase();
      const rad = (angleDeg * Math.PI) / 180;
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      const step = 4;
      for (let d = 4; d <= limit; d += step) {
        const px = x + dx * d;
        const py = y + dy * d;
        const col = Math.floor(px / TILE_SIZE);
        const row = Math.floor(py / TILE_SIZE);
        if (col < 0 || row < 0 || col >= tm.cols || row >= tm.rows) return '';
        if (tm.solid[row * tm.cols + col] === 1) return '';
        for (const a of actorsRef.current.values()) {
          if (!a.visible) continue;
          if (cleanTag && a.tag !== cleanTag) continue;
          const { halfW, halfH } = getActorHalfExtents(a);
          const { cx, cy } = getActorHitboxCenter(a);
          if (Math.abs(px - cx) <= halfW && Math.abs(py - cy) <= halfH) {
            return a.name;
          }
        }
      }
      return '';
    },
    getMouseX: () => getWorldMouse().x,
    getMouseY: () => getWorldMouse().y,
    isMouseDown: () => mouseRef.current.down,
    getTimer: () => Math.round(timerRef.current * 100) / 100,
    resetTimer: () => {
      timerRef.current = 0;
    },
    getFrameCount: () => frameCountRef.current,

    // ── Multi-Scene Navigation & Inspection ──────────────────────────────────
    switchScene: (sceneIdOrName, transition = 'fade') => {
      const target = resolveSceneByIdOrName(sceneIdOrName);
      if (!target) return;
      enterScene(target.id, transition, false);
    },
    stepScene: (direction, transition = 'fade') => {
      const list = scenesRef.current;
      if (list.length === 0) return;
      const curIdx = Math.max(
        0,
        list.findIndex((s) => s.id === currentSceneIdRef.current)
      );
      let nextIdx = 0;
      if (direction === 'next') nextIdx = (curIdx + 1) % list.length;
      else if (direction === 'prev') nextIdx = (curIdx - 1 + list.length) % list.length;
      else nextIdx = 0;
      enterScene(list[nextIdx].id, transition, false);
    },
    restartScene: (transition = 'fade') => {
      enterScene(currentSceneIdRef.current || DEFAULT_SCENE_ID, transition, false);
    },
    getCurrentSceneId: () => currentSceneIdRef.current || DEFAULT_SCENE_ID,
    getCurrentSceneName: () => getActiveSceneObj().name,
    getCurrentSceneIndex: () => {
      const idx = scenesRef.current.findIndex((s) => s.id === currentSceneIdRef.current);
      return idx >= 0 ? idx + 1 : 1;
    },
    getSceneCount: () => scenesRef.current.length,
    isSceneActive: (sceneIdOrName) => {
      const target = resolveSceneByIdOrName(sceneIdOrName);
      return Boolean(target && target.id === currentSceneIdRef.current);
    },

    // ── Events & Scheduling ──────────────────────────────────────────────────
    broadcast: (message) => {
      if (broadcastDepthRef.current >= 8) return;
      broadcastDepthRef.current += 1;
      try {
        craftBlockRuntime
          .getProgram()
          ?.onBroadcast(message, runtimeApiRef.current, currentSceneIdRef.current);
      } finally {
        broadcastDepthRef.current -= 1;
      }
    },
    scheduleAfter: (delaySec, fn) => {
      if (tasksRef.current.length >= 64) tasksRef.current.shift();
      tasksRef.current.push({
        remainingSec: Math.max(0.01, Number.isFinite(delaySec) ? delaySec : 0.5),
        fn,
      });
    },

    // ── Checkpoints, Projectiles & Action-Platformer Helpers ─────────────────
    setCheckpoint: (x, y, name) => {
      lastCheckpointRef.current = {
        x: Math.round(Number.isFinite(x) ? x : 0),
        y: Math.round(Number.isFinite(y) ? y : 0),
        name: String(name || 'cp').trim() || 'cp',
      };
    },
    getCheckpointProp: (prop) => {
      const cp = lastCheckpointRef.current;
      if (prop === 'active') return Boolean(cp);
      if (prop === 'name') return cp ? cp.name : '';
      if (prop === 'y') return cp ? cp.y : 0;
      return cp ? cp.x : 0;
    },
    respawnAtCheckpoint: (actorName) => {
      const cp = lastCheckpointRef.current;
      const a = getActorByName(actorName);
      if (!cp || !a) return false;
      a.x = cp.x;
      a.y = cp.y;
      a.prevX = cp.x;
      a.prevY = cp.y;
      a.vx = 0;
      a.vy = 0;
      a.glide = undefined;
      if (cameraRef.current.followActor === a.name.toLowerCase()) {
        const { w, h } = dimsRef.current;
        const pos = cameraRef.current.clampBounds
          ? clampCameraPos(cp.x - w / 2, cp.y - h / 2)
          : { x: cp.x - w / 2, y: cp.y - h / 2 };
        cameraRef.current.x = pos.x;
        cameraRef.current.y = pos.y;
      }
      return true;
    },
    fireProjectile: (sourceActor, templateOrSpriteId, tag, angleDeg, speed, lifeSec, destroyOnWall) => {
      const src = getActorByName(sourceActor);
      projectileSeqRef.current += 1;
      const name = `proj_${projectileSeqRef.current}`;
      const startX = src ? runtimeApiRef.current.getActorProp(src.name, 'muzzleX') : dimsRef.current.w / 2;
      const startY = src ? runtimeApiRef.current.getActorProp(src.name, 'muzzleY') : dimsRef.current.h / 2;
      const template = getActorByName(templateOrSpriteId);
      if (template) {
        runtimeApiRef.current.cloneActor(template.name, name);
      } else {
        const asset = getSpriteAsset(templateOrSpriteId);
        const sz = asset?.width ? Math.min(48, Math.max(4, asset.width)) : 12;
        runtimeApiRef.current.spawnActor(name, templateOrSpriteId, startX, startY, sz);
      }
      const proj = getActorByName(name);
      if (!proj) return '';
      const rad = (angleDeg * Math.PI) / 180;
      const spd = Number.isFinite(speed) ? speed : 8;
      proj.x = startX;
      proj.y = startY;
      proj.prevX = startX;
      proj.prevY = startY;
      proj.angle = angleDeg;
      proj.vx = Math.cos(rad) * spd;
      proj.vy = Math.sin(rad) * spd;
      proj.visible = true;
      proj.tag = String(tag || 'bullet').trim().toLowerCase() || 'bullet';
      proj.ttl = lifeSec > 0 && Number.isFinite(lifeSec) ? lifeSec : 1.6;
      proj.destroyOnOffscreen = true;
      proj.destroyOnWall = Boolean(destroyOnWall);
      return proj.name;
    },
    setActorLifetime: (name, lifeSec, destroyOffscreen, destroyOnWall) => {
      const a = getActorByName(name);
      if (!a) return;
      a.ttl = lifeSec > 0 && Number.isFinite(lifeSec) ? lifeSec : undefined;
      a.destroyOnOffscreen = Boolean(destroyOffscreen);
      a.destroyOnWall = Boolean(destroyOnWall);
    },
    isActorOffscreen: (name, marginPx = 24) => {
      const a = getActorByName(name);
      if (!a) return true;
      const margin = Number.isFinite(marginPx) ? marginPx : 24;
      const cam = cameraRef.current;
      const { w, h } = dimsRef.current;
      const { halfW, halfH } = getActorHalfExtents(a);
      return (
        a.x + halfW < cam.x - margin ||
        a.x - halfW > cam.x + w + margin ||
        a.y + halfH < cam.y - margin ||
        a.y - halfH > cam.y + h + margin
      );
    },
    setActorInvulnerable: (name, durationSec) => {
      const a = getActorByName(name);
      if (!a) return;
      a.invulnTimer = Math.max(0, Math.min(30, Number.isFinite(durationSec) ? durationSec : 0));
    },
    isActorInvulnerable: (name) => {
      const a = getActorByName(name);
      return Boolean(a && (a.invulnTimer ?? 0) > 0);
    },
    hasActorCeilingAbove: (name, clearancePx) => {
      const a = getActorByName(name);
      if (!a) return false;
      const tm = runtimeTilemapRef.current;
      return hasActorCeilingAbove(a, clearancePx, TILE_SIZE, (c, r) => {
        if (c < 0 || c >= tm.cols || r < 0 || r >= tm.rows) return false;
        return tm.solid[r * tm.cols + c] === 1;
      });
    },
    getCollisionActor: (slot) =>
      slot === 'b' ? collisionContextRef.current.b : collisionContextRef.current.a,

    // ── Scene, Drawing & Particles ───────────────────────────────────────────
    setBgColor: (c) => {
      const clamped = Math.max(0, Math.min(63, Math.round(c)));
      bgColorOverrideRef.current = clamped;
      if (scenesRef.current.length <= 1) {
        onChangeStageConfigRef.current({ bgColorIndex: clamped, copperEnabled: false });
      }
    },
    setBackdrop: (assetId) => {
      backdropOverrideRef.current = assetId || '';
      syncEmptyState();
    },
    cameraShake: (intensityPx, durationSec) => {
      const dur = Math.max(0.05, Math.min(5, Number.isFinite(durationSec) ? durationSec : 0.25));
      shakeRef.current = {
        intensity: Math.max(1, Math.min(28, Number.isFinite(intensityPx) ? intensityPx : 6)),
        timer: dur,
        maxTimer: dur,
      };
    },
    screenFlash: (colorIdx, durationSec) => {
      const dur = Math.max(0.05, Math.min(3, Number.isFinite(durationSec) ? durationSec : 0.2));
      flashRef.current = {
        colorIdx: Math.max(0, Math.min(63, Math.round(colorIdx))),
        timer: dur,
        maxTimer: dur,
      };
    },
    hitstop: (durationSec) => {
      const dur = Math.max(0, Math.min(2, Number.isFinite(durationSec) ? durationSec : 0.06));
      hitstopTimerRef.current = Math.max(hitstopTimerRef.current, dur);
    },
    setTimeScale: (scalePct) => {
      const pct = Number.isFinite(scalePct) ? scalePct : 100;
      timeScaleRef.current = Math.max(0.1, Math.min(3, pct / 100));
    },
    setAmbientDarkness: (darknessPct, colorIdx = 0) => {
      const pct = Number.isFinite(darknessPct) ? darknessPct : 0;
      ambientDarknessRef.current = {
        amount: Math.max(0, Math.min(0.98, pct / 100)),
        colorIdx: Math.max(0, Math.min(63, Math.round(colorIdx))),
      };
    },
    drawLight: (x, y, radius, strengthPct = 100) => {
      if (lightsRef.current.length >= MAX_LIGHTS) return;
      const r = Math.max(4, Math.min(480, Number.isFinite(radius) ? radius : 80));
      const str = Math.max(
        0,
        Math.min(1, (Number.isFinite(strengthPct) ? strengthPct : 100) / 100)
      );
      lightsRef.current.push({ x, y, radius: r, strength: str });
    },
    setCrtEnabled: (enabled) => {
      setCrtRuntimeOverride(Boolean(enabled));
    },
    setColorCycleEnabled: (nameOrId, enabled) => {
      const q = String(nameOrId ?? '').trim().toLowerCase();
      if (!q) return;
      const list = cartridgeRef.current.colorCycles ?? [];
      const match = list.find(
        (c) => c.id.toLowerCase() === q || c.name.trim().toLowerCase() === q
      );
      if (!match) return;
      const cur = cycleOverridesRef.current.get(match.id) ?? {};
      cycleOverridesRef.current.set(match.id, { ...cur, enabled: Boolean(enabled) });
    },
    setColorCycleSpeed: (nameOrId, speed) => {
      const q = String(nameOrId ?? '').trim().toLowerCase();
      if (!q) return;
      const list = cartridgeRef.current.colorCycles ?? [];
      const match = list.find(
        (c) => c.id.toLowerCase() === q || c.name.trim().toLowerCase() === q
      );
      if (!match) return;
      const clamped = Math.max(1, Math.min(30, Number.isFinite(speed) ? Math.round(speed) : match.speed));
      const cur = cycleOverridesRef.current.get(match.id) ?? {};
      cycleOverridesRef.current.set(match.id, { ...cur, speed: clamped });
    },
    setAllColorCyclesEnabled: (enabled) => {
      cycleGlobalEnabledRef.current = Boolean(enabled);
    },
    spawnParticles: (x, y, count, colorIdx, style = 'sparks') => {
      pushParticles(x, y, count, colorIdx, style);
    },
    burstParticlesOnActor: (actorName, style, count, offsetX, offsetY, colorIdx) => {
      const a = getActorByName(actorName);
      if (!a) return;
      const ox = Number.isFinite(offsetX) ? offsetX : 0;
      const oy = Number.isFinite(offsetY) ? offsetY : 0;
      const off = rotateOffsetDeg(ox, oy, a.angle);
      pushParticles(
        a.x + off.x,
        a.y + off.y,
        count,
        colorIdx,
        style,
        a.angle !== 0 ? a.angle + 180 : undefined
      );
    },
    startEmitter: (name, style, x, y, ratePerFrame, colorIdx) => {
      const cleanName = name.trim() || 'fx1';
      const key = cleanName.toLowerCase();
      const existing = emittersRef.current.get(key);
      const pending = pendingEmitterAttachRef.current.get(key);
      emittersRef.current.set(key, {
        name: cleanName,
        style,
        x: Number.isFinite(x) ? x : dimsRef.current.w / 2,
        y: Number.isFinite(y) ? y : dimsRef.current.h / 2,
        ratePerFrame: Math.max(0.05, Math.min(8, Number.isFinite(ratePerFrame) ? ratePerFrame : 1)),
        colorIdx: Math.max(0, Math.min(63, Math.round(colorIdx))),
        accum: 0,
        attachActor: existing?.attachActor ?? pending?.actor,
        offsetX: existing?.offsetX ?? pending?.offsetX ?? 0,
        offsetY: existing?.offsetY ?? pending?.offsetY ?? 0,
        followRotation: existing?.followRotation ?? pending?.followRotation ?? true,
      });
      syncEmptyState();
    },
    attachEmitterToActor: (name, actorName, offsetX, offsetY, followRotation = true) => {
      const key = name.trim().toLowerCase();
      const actorKey = actorName.trim().toLowerCase();
      const ox = Number.isFinite(offsetX) ? offsetX : 0;
      const oy = Number.isFinite(offsetY) ? offsetY : 0;
      if (actorKey) {
        pendingEmitterAttachRef.current.set(key, {
          actor: actorKey,
          offsetX: ox,
          offsetY: oy,
          followRotation,
        });
      }
      const em = emittersRef.current.get(key);
      if (!em) return;
      em.attachActor = actorKey || undefined;
      em.offsetX = ox;
      em.offsetY = oy;
      em.followRotation = followRotation;
    },
    setEmitterRate: (name, ratePerFrame) => {
      const em = emittersRef.current.get(name.trim().toLowerCase());
      if (em && Number.isFinite(ratePerFrame)) {
        em.ratePerFrame = Math.max(0, Math.min(8, ratePerFrame));
      }
    },
    moveEmitter: (name, x, y) => {
      const key = name.trim().toLowerCase();
      pendingEmitterAttachRef.current.delete(key);
      const em = emittersRef.current.get(key);
      if (!em) return;
      em.attachActor = undefined;
      if (Number.isFinite(x)) em.x = x;
      if (Number.isFinite(y)) em.y = y;
    },
    stopEmitter: (name) => {
      const key = name.trim().toLowerCase();
      pendingEmitterAttachRef.current.delete(key);
      emittersRef.current.delete(key);
      syncEmptyState();
    },
    clearParticles: () => {
      emittersRef.current.clear();
      pendingEmitterAttachRef.current.clear();
      particlesRef.current = [];
      syncEmptyState();
    },
    clearDrawings: () => {
      drawingsRef.current = [];
      syncEmptyState();
    },
    drawRect: (x, y, w, h, colorIdx) => {
      const arr = drawingsRef.current;
      if (arr.length >= MAX_STAGE_DRAWINGS + 200) arr.splice(0, 200);
      arr.push({ kind: 'rect', x, y, w, h, colorIdx });
      if (arr.length === 1) syncEmptyState();
    },
    drawRectOutline: (x, y, w, h, colorIdx) => {
      const arr = drawingsRef.current;
      if (arr.length >= MAX_STAGE_DRAWINGS + 200) arr.splice(0, 200);
      arr.push({ kind: 'rect-outline', x, y, w, h, colorIdx });
      if (arr.length === 1) syncEmptyState();
    },
    drawCircle: (x, y, r, colorIdx) => {
      const arr = drawingsRef.current;
      if (arr.length >= MAX_STAGE_DRAWINGS + 200) arr.splice(0, 200);
      arr.push({ kind: 'circle', x, y, r: Math.max(1, r), colorIdx });
      if (arr.length === 1) syncEmptyState();
    },
    drawCircleOutline: (x, y, r, colorIdx, lineWidth) => {
      const arr = drawingsRef.current;
      if (arr.length >= MAX_STAGE_DRAWINGS + 200) arr.splice(0, 200);
      arr.push({
        kind: 'circle-outline',
        x,
        y,
        r: Math.max(1, r),
        colorIdx,
        width: Math.max(1, Math.min(12, Math.round(lineWidth || 1))),
      });
      if (arr.length === 1) syncEmptyState();
    },
    drawLine: (x1, y1, x2, y2, colorIdx, width) => {
      const arr = drawingsRef.current;
      if (arr.length >= MAX_STAGE_DRAWINGS + 200) arr.splice(0, 200);
      arr.push({
        kind: 'line',
        x1,
        y1,
        x2,
        y2,
        colorIdx,
        width: Math.max(1, Math.min(16, Math.round(width || 2))),
      });
      if (arr.length === 1) syncEmptyState();
    },
    drawLightning: (x1, y1, x2, y2, colorIdx, width, jitterPx, durationSec) => {
      if (boltsRef.current.length >= MAX_LIGHTNING_BOLTS) boltsRef.current.shift();
      const maxLife = Math.max(
        1 / 60,
        Math.min(2, Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0.1)
      );
      boltSeedRef.current += 1;
      boltsRef.current.push({
        x1,
        y1,
        x2,
        y2,
        colorIdx: Math.max(0, Math.min(63, Math.round(colorIdx))),
        width: Math.max(1, Math.min(12, Number.isFinite(width) && width > 0 ? width : 2)),
        jitterPx: Math.max(0, Math.min(48, Number.isFinite(jitterPx) ? jitterPx : 10)),
        life: maxLife,
        maxLife,
        seed: boltSeedRef.current,
      });
    },
    drawPixel: (x, y, colorIdx, size) => {
      const arr = drawingsRef.current;
      if (arr.length >= MAX_STAGE_DRAWINGS + 200) arr.splice(0, 200);
      const pxSize =
        size !== undefined && Number.isFinite(size) ? Math.max(1, Math.min(8, Math.round(size))) : 1;
      arr.push({ kind: 'pixel', x, y, colorIdx, size: pxSize });
      if (arr.length === 1) syncEmptyState();
    },
    drawDotSphere: (x, y, r, colorIdx, accentColorIdx = 14, label = 'PULSAR', speed = 0.9) => {
      const arr = drawingsRef.current;
      if (arr.length >= MAX_STAGE_DRAWINGS + 200) arr.splice(0, 200);
      arr.push({
        kind: 'dot-sphere',
        x,
        y,
        r: Math.max(12, Math.min(240, Number.isFinite(r) ? r : 80)),
        colorIdx: Math.max(0, Math.min(63, Math.round(colorIdx))),
        accentColorIdx: Math.max(0, Math.min(63, Math.round(accentColorIdx))),
        label: String(label ?? '').slice(0, 12),
        speed: Number.isFinite(speed) ? speed : 0.9,
      });
      if (arr.length === 1) syncEmptyState();
    },
    drawPseudo3dRoad: (
      horizonY,
      scroll,
      curve,
      offset,
      roadColorIdx = 0,
      grassColorIdx = 4,
      curbColorIdx = 3
    ) => {
      const arr = drawingsRef.current;
      if (arr.length >= MAX_STAGE_DRAWINGS + 200) arr.splice(0, 200);
      arr.push({
        kind: 'pseudo3d-road',
        horizonY: Number.isFinite(horizonY) ? horizonY : 150,
        scroll: Number.isFinite(scroll) ? scroll : 0,
        curve: Number.isFinite(curve) ? curve : 0,
        offset: Number.isFinite(offset) ? offset : 0,
        colorIdx: Math.max(0, Math.min(63, Math.round(roadColorIdx))),
        grassColorIdx: Math.max(0, Math.min(63, Math.round(grassColorIdx))),
        curbColorIdx: Math.max(0, Math.min(63, Math.round(curbColorIdx))),
      });
      if (arr.length === 1) syncEmptyState();
    },
    drawMiniRaycast: (
      x,
      y,
      angleDeg,
      fovDeg = 60,
      wallColorIdx = 9,
      floorColorIdx = 0,
      ceilColorIdx = 11
    ) => {
      const arr = drawingsRef.current;
      if (arr.length >= MAX_STAGE_DRAWINGS + 200) arr.splice(0, 200);
      arr.push({
        kind: 'mini-raycast',
        x: Number.isFinite(x) ? x : 48,
        y: Number.isFinite(y) ? y : 144,
        angleDeg: Number.isFinite(angleDeg) ? angleDeg : 0,
        fovDeg: Number.isFinite(fovDeg) ? fovDeg : 60,
        colorIdx: Math.max(0, Math.min(63, Math.round(wallColorIdx))),
        floorColorIdx: Math.max(0, Math.min(63, Math.round(floorColorIdx))),
        ceilColorIdx: Math.max(0, Math.min(63, Math.round(ceilColorIdx))),
      });
      if (arr.length === 1) syncEmptyState();
    },
    drawBar: (x, y, w, h, value, max, colorIdx, hud = false) => {
      const arr = drawingsRef.current;
      if (arr.length >= MAX_STAGE_DRAWINGS + 200) arr.splice(0, 200);
      arr.push({ kind: 'bar', x, y, w, h, value, max, colorIdx, hud });
      if (arr.length === 1) syncEmptyState();
    },
    drawText: (text, x, y, colorIdx, fontSize, hud = false) => {
      const arr = drawingsRef.current;
      if (arr.length >= MAX_STAGE_DRAWINGS + 200) arr.splice(0, 200);
      arr.push({
        kind: 'text',
        text,
        x,
        y,
        colorIdx,
        fontSize: Math.max(8, Math.min(48, Math.round(fontSize || 14))),
        hud,
      });
      if (arr.length === 1) syncEmptyState();
    },

    // ── Audio & Tracker Music ────────────────────────────────────────────────
    playAssetSound: (assetId) => {
      if (!assetId) return;
      const asset = (cartridgeRef.current.assets ?? []).find((a) => a.id === assetId);
      if (!asset) return;
      if (asset.kind === 'sfx') {
        if (asset.audioDataUrl && soundEngine.playAudioDataUrl(asset.audioDataUrl, asset.name)) {
          // played custom WAV
        } else if (asset.sfxParams) {
          soundEngine.playSfxParams(asset.sfxParams, asset.name);
        } else if (asset.sfxKind) {
          soundEngine.playGameSfx(asset.sfxKind);
        }
      } else if (asset.kind === 'sample') {
        if (asset.audioDataUrl && soundEngine.playAudioDataUrl(asset.audioDataUrl, asset.name)) {
          // played custom WAV sample
        } else if (asset.sampleWaveform) {
          soundEngine.playSample(
            asset.sampleWaveform,
            asset.sampleFreq ?? 440,
            asset.sampleDurationMs ?? 180
          );
        }
      } else if (asset.kind === 'music') {
        runtimeApiRef.current.playMusicAsset(asset.id, true);
      }
    },
    playMusicAsset: (assetId, loop) => {
      if (!assetId) return;
      const asset = (cartridgeRef.current.assets ?? []).find(
        (a) => a.id === assetId && a.kind === 'music'
      );
      if (!asset) return;
      if (isModMusicAsset(asset) && asset.audioDataUrl) {
        const buf = modDataUrlToArrayBuffer(asset.audioDataUrl);
        if (buf) {
          try {
            musicStateRef.current = null;
            const ctx = proTrackerEngine.ensureContext();
            const parsedSong = parseMODFile(ctx, buf);
            proTrackerEngine.setSongLoop(loop);
            proTrackerEngine.start(parsedSong, 0, 0);
            return;
          } catch {
            // Fall through to 16-step pattern fallback if MOD parsing fails
          }
        }
      }
      proTrackerEngine.stop();
      const charGrid = patternRowsToCharGrid(asset.patternRows);
      const bpm = Math.max(40, Math.min(260, asset.bpm ?? 124));
      musicStateRef.current = {
        assetId: asset.id,
        loop,
        step: 0,
        accumMs: 0,
        bpm,
        charGrid,
      };
      // Trigger step 0 immediately so music starts with zero latency
      for (let chIdx = 0; chIdx < 4; chIdx += 1) {
        const chChar = charGrid[chIdx]?.[0] ?? '0';
        if (chChar !== '0') {
          soundEngine.playTrackerNote(chIdx, decodeTrackerStepFreq(chChar, chIdx, 0), 0.12);
        }
      }
    },
    stopMusic: () => {
      musicStateRef.current = null;
      proTrackerEngine.stop();
    },
    isMusicPlaying: () => Boolean(musicStateRef.current) || proTrackerEngine.isPlaying(),
    playSfx: (kind) => soundEngine.playGameSfx(kind),
    playTone: (waveform, freq, durationMs) =>
      soundEngine.playSample(waveform, freq, durationMs),
    playDrum: (kind) => playSynthDrum(kind),
    setVolume: (volumePct) => {
      const clamped = Math.max(0, Math.min(100, Number.isFinite(volumePct) ? volumePct : 80));
      soundEngine.setVolume(clamped / 100);
      proTrackerEngine.setMasterVolume(clamped / 100);
    },

    // ── PULSAR Filesystem, Disk Text Files & Persistent Save Data ───────────
    writeDiskFile: (name, content) => {
      const cleanName = name.trim().slice(0, 48) || 'data.txt';
      const cleanBody = String(content ?? '').slice(0, 4000);
      const existing = findDiskTextAsset(cleanName);
      if (existing && (existing.textBody ?? '') === cleanBody) return;
      const upsert = onUpsertAssetRef.current;
      if (!upsert) return;
      const saved = upsert({
        id: existing?.id,
        kind: 'text',
        name: existing ? existing.name : cleanName,
        textBody: cleanBody,
      });
      if (saved) {
        const list = [...(cartridgeRef.current.assets ?? [])];
        const idx = list.findIndex((a) => a.id === saved.id);
        if (idx >= 0) list[idx] = saved;
        else list.push(saved);
        cartridgeRef.current = { ...cartridgeRef.current, assets: list };
      }
    },
    appendDiskFile: (name, line) => {
      const cleanName = name.trim().slice(0, 48) || 'log.txt';
      const lineStr = String(line ?? '');
      const existing = findDiskTextAsset(cleanName);
      const prevBody = existing?.textBody ?? '';
      const combined = prevBody ? `${prevBody}\n${lineStr}` : lineStr;
      const nextBody =
        combined.length > 4000 ? combined.slice(combined.length - 4000) : combined;
      if (existing && prevBody === nextBody) return;
      runtimeApiRef.current.writeDiskFile(cleanName, nextBody);
    },
    readDiskFile: (name) => {
      const existing = findDiskTextAsset(name);
      return existing?.textBody ?? '';
    },
    diskFileExists: (name) => Boolean(findDiskTextAsset(name)),
    deleteDiskFile: (name) => {
      const existing = findDiskTextAsset(name);
      if (!existing) return;
      onDeleteAssetRef.current?.(existing.id);
      cartridgeRef.current = {
        ...cartridgeRef.current,
        assets: (cartridgeRef.current.assets ?? []).filter((a) => a.id !== existing.id),
      };
    },
    listDiskFiles: () =>
      (cartridgeRef.current.assets ?? [])
        .filter((a) => a.kind === 'text')
        .map((a) => a.name),
    saveData: (key, value) => {
      const cleanKey = key.trim().slice(0, 48);
      if (!cleanKey) return;
      const map = { ...readSaveMap() };
      const normalized =
        typeof value === 'number' || typeof value === 'boolean' ? value : String(value ?? '').slice(0, 2000);
      if (map[cleanKey] === normalized) return;
      if (!(cleanKey in map) && Object.keys(map).length >= 128) return;
      map[cleanKey] = normalized;
      writeSaveMap(map);
    },
    loadData: (key, fallback) => {
      const cleanKey = key.trim().slice(0, 48);
      if (!cleanKey) return fallback;
      const map = readSaveMap();
      return cleanKey in map ? map[cleanKey] : fallback;
    },
    hasSavedData: (key) => {
      const cleanKey = key.trim().slice(0, 48);
      if (!cleanKey) return false;
      return cleanKey in readSaveMap();
    },
    deleteSavedData: (key) => {
      const cleanKey = key.trim().slice(0, 48);
      if (!cleanKey) return;
      const map = readSaveMap();
      if (!(cleanKey in map)) return;
      const next = { ...map };
      delete next[cleanKey];
      writeSaveMap(next);
    },
    clearSavedData: () => {
      saveCacheRef.current = { id: cartridgeRef.current.id, map: {} };
      try {
        window.localStorage.removeItem(`${SAVE_STORAGE_PREFIX}${cartridgeRef.current.id}`);
      } catch {
        // ignore storage errors
      }
    },
    listPulsarFolder: (folderPath) => {
      const p = folderPath.trim().toLowerCase() || '/';
      const fList = foldersRef.current ?? [];
      if (p === '/' || p === 'root') {
        const rootFolders = fList
          .filter((f) => f.parentPath === '/')
          .map((f) => f.name);
        return ['system', 'cartridges', 'trash', ...rootFolders];
      }
      if (p === '/system' || p === 'system') {
        const sysFolders = fList
          .filter((f) => f.parentPath === '/system')
          .map((f) => f.name);
        return ['tools', ...sysFolders];
      }
      if (p === '/system/tools' || p === 'tools') {
        const standardSet = new Set<string>(STANDARD_TOOL_IDS);
        const toolLabels = (shortcutsRef.current ?? [])
          .filter((s) => standardSet.has(s.id))
          .map((s) => s.label);
        const storeLabels = (allStoreItemsRef.current ?? [])
          .filter((s) => s.category === 'tool')
          .map((s) => s.title);
        return Array.from(new Set([...toolLabels, ...storeLabels]));
      }
      if (p === '/cartridges' || p === '/disks' || p === 'disks' || p === 'cartridges') {
        const projs = projectsRef.current;
        return projs && projs.length > 0
          ? projs.map((pr) => pr.title)
          : [cartridgeRef.current.title || 'Untitled Project'];
      }
      if (p === '/trash' || p === 'trash') {
        return (trashedItemsRef.current ?? []).map((t) => t.label);
      }
      if (p === '/desktop' || p === 'desktop') {
        const desktopFolders = fList
          .filter((f) => !f.parentPath || f.parentPath === '/desktop')
          .map((f) => f.name);
        const desktopApps = (shortcutsRef.current ?? []).map((s) => s.label);
        return [...desktopApps, ...desktopFolders];
      }
      const matchedFolder = fList.find(
        (f) =>
          `/folders/${f.id}`.toLowerCase() === p ||
          f.name.toLowerCase() === p.replace(/^\/+/, '')
      );
      if (matchedFolder) {
        return [...matchedFolder.itemIds];
      }
      return [];
    },
    getCurrentDiskName: () => cartridgeRef.current.title || 'Untitled Project',
    pulsarDiskExists: (diskName) => {
      const clean = diskName.trim().toLowerCase();
      if (!clean) return false;
      const projs = projectsRef.current ?? [cartridgeRef.current];
      return projs.some((p) => p.title.trim().toLowerCase() === clean);
    },
    listDiskAssets: (kind) => {
      const k = kind.trim().toLowerCase();
      const assets = cartridgeRef.current.assets ?? [];
      return (k === 'all' || !k ? assets : assets.filter((a) => a.kind === k)).map(
        (a) => a.name
      );
    },
    diskAssetExists: (name, kind) => {
      const clean = name.trim().toLowerCase();
      const k = kind.trim().toLowerCase();
      if (!clean) return false;
      return (cartridgeRef.current.assets ?? []).some(
        (a) => (k === 'all' || !k || a.kind === k) && a.name.trim().toLowerCase() === clean
      );
    },
    openPulsarApp: (appId) => {
      if (!SAFE_OPEN_APP_IDS.has(appId)) return;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - lastOpenAppAtRef.current < 350) return;
      lastOpenAppAtRef.current = now;
      onOpenAppRef.current?.(appId as AppId);
    },
  });

  // Subscribe to Blocks Run/Start, Switch Scene, Clear Stage, and Paint/Assets → Stage Sprite spawn
  useEffect(() => {
    return craftBlockRuntime.subscribe((cmd) => {
      if (cmd.type === 'run-start') {
        stageClearedManuallyRef.current = false;
        const targetScene = cmd.sceneId || startSceneIdRef.current;
        enterScene(targetScene, 'none', true);
        if (!suppressInitialBootRef.current) {
          triggerCartridgeBoot();
          window.requestAnimationFrame(() => {
            canvasRef.current?.focus({ preventScroll: true });
          });
        }
      } else if (cmd.type === 'switch-scene') {
        stageClearedManuallyRef.current = false;
        enterScene(cmd.sceneId, cmd.transition ?? 'none', false);
      } else if (cmd.type === 'clear-stage') {
        stageClearedManuallyRef.current = true;
        musicStateRef.current = null;
        proTrackerEngine.stop();
        clearSceneEntities();
        backdropOverrideRef.current = '';
        syncEmptyState();
      } else if (cmd.type === 'spawn-asset-sprite') {
        stageClearedManuallyRef.current = false;
        const actorKey = toActorSlug(cmd.name);
        const existing = actorsRef.current.get(actorKey);
        const spriteAsset = getSpriteAsset(cmd.assetId);
        const nativeSize = Math.max(4, Math.min(256, Math.round(cmd.size ?? spriteAsset?.width ?? 16)));
        const half = Math.round(nativeSize / 2);
        const defaultX = Math.floor(dimsRef.current.w / 2 / 16) * 16 + half;
        const defaultY = Math.floor(dimsRef.current.h / 2 / 16) * 16 + half;
        runtimeApiRef.current.spawnActor(
          actorKey,
          cmd.assetId,
          cmd.x ?? existing?.x ?? defaultX,
          cmd.y ?? existing?.y ?? defaultY,
          nativeSize
        );
      }
    });
  }, []);

  const lastResetRef = useRef(resetNonce);
  useEffect(() => {
    if (resetNonce !== lastResetRef.current) {
      lastResetRef.current = resetNonce;
      stageClearedManuallyRef.current = false;
      enterScene(startSceneIdRef.current, 'none', true);
      triggerCartridgeBoot();
    }
  }, [resetNonce]);

  const lastBootNonceRef = useRef(bootNonce);
  useEffect(() => {
    if (bootNonce !== lastBootNonceRef.current) {
      lastBootNonceRef.current = bootNonce;
      triggerCartridgeBoot();
    }
  }, [bootNonce]);

  // Keyboard listener for Stage input (key down + key up + prevent button focus hijack)
  useEffect(() => {
    const GAME_PREVENT_KEYS = new Set([
      ' ',
      'arrowup',
      'arrowdown',
      'arrowleft',
      'arrowright',
    ]);
    const isEditableTarget = (el: EventTarget | null) =>
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement ||
      (el instanceof HTMLElement && el.isContentEditable);

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(document.activeElement) || isEditableTarget(e.target)) {
        return;
      }
      const lower = e.key.toLowerCase();
      if (runningRef.current && GAME_PREVENT_KEYS.has(lower)) {
        e.preventDefault();
      }
      const wasDown = keysRef.current.has(lower);
      keysRef.current.add(lower);
      lastKeyPressedRef.current = e.key;
      if (runningRef.current && !wasDown) {
        craftBlockRuntime
          .getProgram()
          ?.onKey(e.key, runtimeApiRef.current, currentSceneIdRef.current);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const lower = e.key.toLowerCase();
      if (keysRef.current.has(lower)) {
        keysRef.current.delete(lower);
        if (runningRef.current) {
          craftBlockRuntime
            .getProgram()
            ?.onKeyUp(e.key, runtimeApiRef.current, currentSceneIdRef.current);
        }
      }
    };
    const clearKeys = () => {
      keysRef.current.clear();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
    };
  }, []);

  // Fixed 60 Hz simulation + render loop
  useEffect(() => {
    const dt = 1 / 60;

    const stepSimulation = () => {
      // Advance scene transition overlay even if paused
      if (transitionRef.current) {
        transitionRef.current.timer = Math.max(0, transitionRef.current.timer - dt);
        if (transitionRef.current.timer <= 0) {
          transitionRef.current = null;
        }
      }

      if (!runningRef.current) return;

      const { w: stageW, h: stageH } = dimsRef.current;
      const { worldW, worldH } = getWorldDims();
      frameCountRef.current += 1;
      timerRef.current += dt;

      // Advance 4-channel tracker music loop if playing
      const music = musicStateRef.current;
      if (music) {
        const msPerStep = (60 / music.bpm / 4) * 1000;
        music.accumMs += dt * 1000;
        if (music.accumMs >= msPerStep) {
          music.accumMs -= msPerStep;
          const nextStep = music.step + 1;
          if (nextStep >= 16 && !music.loop) {
            musicStateRef.current = null;
          } else {
            music.step = nextStep % 16;
            const s = music.step;
            for (let chIdx = 0; chIdx < 4; chIdx += 1) {
              const chChar = music.charGrid[chIdx]?.[s] ?? '0';
              if (chChar !== '0') {
                soundEngine.playTrackerNote(chIdx, decodeTrackerStepFreq(chChar, chIdx, s), 0.12);
              }
            }
          }
        }
      }

      // Update camera shake, flash, lightning & hitstop FX timers in real time
      if (shakeRef.current.timer > 0) {
        shakeRef.current.timer = Math.max(0, shakeRef.current.timer - dt);
      }
      if (flashRef.current.timer > 0) {
        flashRef.current.timer = Math.max(0, flashRef.current.timer - dt);
      }
      if (boltsRef.current.length > 0) {
        boltsRef.current = boltsRef.current.filter((b) => {
          b.life -= dt;
          if (b.life > 0 && frameCountRef.current % 2 === 0) {
            b.seed += 1;
          }
          return b.life > 0;
        });
      }
      if (hitstopTimerRef.current > 0) {
        hitstopTimerRef.current = Math.max(0, hitstopTimerRef.current - dt);
        return;
      }

      const simScale = timeScaleRef.current;
      const simDt = dt * simScale;

      // Poll Gamepads & fire button-down events
      const program = craftBlockRuntime.getProgram();
      for (let padIdx = 0; padIdx < 4; padIdx += 1) {
        const pad = readGamepadSnapshot(padIdx);
        const prevSet = prevGamepadButtonsRef.current.get(padIdx) ?? new Set<GamepadButtonId>();
        const nextSet = new Set<GamepadButtonId>();
        if (pad) {
          for (const btn of ALL_GAMEPAD_BUTTONS) {
            if (isPadButtonPressed(pad, btn)) {
              nextSet.add(btn);
              if (!prevSet.has(btn)) {
                program?.onGamepadButton(
                  padIdx,
                  btn,
                  runtimeApiRef.current,
                  currentSceneIdRef.current
                );
              }
            }
          }
        }
        prevGamepadButtonsRef.current.set(padIdx, nextSet);
      }

      // Fire scheduled "after N seconds" timers
      if (tasksRef.current.length > 0) {
        const due: (() => void)[] = [];
        const remaining: ScheduledTask[] = [];
        for (const task of tasksRef.current) {
          task.remainingSec -= simDt;
          if (task.remainingSec <= 0) due.push(task.fn);
          else remaining.push(task);
        }
        tasksRef.current = remaining;
        for (const fn of due) {
          try {
            fn();
          } catch {
            // isolate script errors
          }
        }
      }

      // Fade existing afterimage trails
      if (afterimagesRef.current.length > 0) {
        afterimagesRef.current = afterimagesRef.current.filter((g) => {
          g.life -= simDt;
          return g.life > 0;
        });
      }

      // Step patrolling actors & carry riders standing on moving platforms first
      if (simScale === 1) {
        stepPatrolActorsAndCarry(actorsRef.current.values());
      } else {
        patrolTimeAccumRef.current += simScale;
        while (patrolTimeAccumRef.current >= 1) {
          patrolTimeAccumRef.current -= 1;
          stepPatrolActorsAndCarry(actorsRef.current.values());
        }
      }

      // Step all active actors (animations, flash, glide, gravity/physics, walls, speech bubbles)
      const { gx: worldGx, gy: worldGy } = worldGravityRef.current;
      const autoRemoveActors: string[] = [];
      for (const actor of actorsRef.current.values()) {
        actor.grounded = false;
        if (actor.flashTimer > 0) {
          actor.flashTimer = Math.max(0, actor.flashTimer - simDt);
        }
        if (actor.invulnTimer && actor.invulnTimer > 0) {
          actor.invulnTimer = Math.max(0, actor.invulnTimer - simDt);
        }
        if (actor.ttl !== undefined) {
          actor.ttl -= simDt;
          if (actor.ttl <= 0) {
            autoRemoveActors.push(actor.name.toLowerCase());
            continue;
          }
        }
        if (actor.sayTimer > 0 && actor.sayTimer < 9000) {
          actor.sayTimer = Math.max(0, actor.sayTimer - simDt);
          if (actor.sayTimer <= 0) actor.sayText = undefined;
        }

        // Advance multi-frame sprite animation within active clip bounds
        if (actor.animPlaying) {
          const frames = getSpriteFramesForAsset(actor.assetId);
          const total = frames ? frames.length : 1;
          const clipStart = Math.max(0, Math.min(total - 1, actor.animStartFrame));
          const clipEnd = Math.max(clipStart, Math.min(total - 1, actor.animEndFrame));
          if (clipEnd > clipStart) {
            actor.animAccum += simDt;
            const frameDur = 1 / Math.max(1, actor.animFps);
            while (actor.animAccum >= frameDur) {
              actor.animAccum -= frameDur;
              if (actor.frameIndex + 1 <= clipEnd) {
                actor.frameIndex += 1;
              } else if (actor.animLoop) {
                actor.frameIndex = clipStart;
              } else {
                actor.frameIndex = clipEnd;
                actor.animPlaying = false;
                actor.animFinished = true;
                break;
              }
            }
          } else {
            actor.frameIndex = clipStart;
            actor.animPlaying = false;
            if (!actor.animLoop) actor.animFinished = true;
          }
        }

        if (draggingActorRef.current?.name === actor.name.toLowerCase()) continue;
        if (actor.parentActor || actor.patrol) continue;

        actor.prevX = actor.x;
        actor.prevY = actor.y;

        if (actor.glide) {
          actor.glide.elapsed += simDt;
          const t = Math.min(1, actor.glide.elapsed / actor.glide.duration);
          actor.x = actor.glide.startX + (actor.glide.targetX - actor.glide.startX) * t;
          actor.y = actor.glide.startY + (actor.glide.targetY - actor.glide.startY) * t;
          if (t >= 1) actor.glide = undefined;
        } else {
          actor.vx += (worldGx + actor.gravityX) * simScale;
          actor.vy += (worldGy + actor.gravity) * simScale;
          if (actor.friction > 0) {
            const damp = Math.pow(Math.max(0, 1 - actor.friction), simScale);
            actor.vx *= damp;
            actor.vy *= damp;
          }
          actor.x += actor.vx * simScale;
          actor.y += actor.vy * simScale;
        }

        if (actor.afterimageEnabled && actor.visible) {
          actor.afterimageAccum = (actor.afterimageAccum ?? 0) + simDt;
          const moved = Math.hypot(actor.x - (actor.prevX ?? actor.x), actor.y - (actor.prevY ?? actor.y));
          if (actor.afterimageAccum >= 0.045 && moved > 0.25) {
            actor.afterimageAccum = 0;
            if (afterimagesRef.current.length >= MAX_AFTERIMAGES) afterimagesRef.current.shift();
            const fadeSec = actor.afterimageFadeSec ?? 0.22;
            afterimagesRef.current.push({
              x: actor.x,
              y: actor.y,
              assetId: actor.assetId,
              frameIndex: actor.frameIndex,
              size: actor.size,
              scaleX: actor.scaleX ?? 1,
              scaleY: actor.scaleY ?? 1,
              angle: actor.angle,
              flipX: actor.flipX,
              flipY: actor.flipY,
              colorIdx: actor.afterimageColorIdx ?? 14,
              life: fadeSec,
              maxLife: fadeSec,
            });
          }
        }

        const { halfW, halfH } = getActorHalfExtents(actor);
        if (actor.bounceWalls) {
          const bounceFactor = actor.restitution ?? 1;
          if (actor.x < halfW) {
            actor.x = halfW;
            actor.vx = Math.abs(actor.vx) * bounceFactor;
          } else if (actor.x > worldW - halfW) {
            actor.x = worldW - halfW;
            actor.vx = -Math.abs(actor.vx) * bounceFactor;
          }
          if (actor.y < halfH) {
            actor.y = halfH;
            actor.vy = Math.abs(actor.vy) * bounceFactor;
          } else if (actor.y > worldH - halfH) {
            actor.y = worldH - halfH;
            actor.vy = -Math.abs(actor.vy) * bounceFactor;
          }
        } else if (actor.wrapWalls) {
          if (actor.x < -halfW) actor.x = worldW + halfW;
          else if (actor.x > worldW + halfW) actor.x = -halfW;
          if (actor.y < -halfH) actor.y = worldH + halfH;
          else if (actor.y > worldH + halfH) actor.y = -halfH;
        }

        // Self-cleaning projectiles / actors (offscreen & solid wall impact)
        if (actor.destroyOnOffscreen) {
          const camNow = cameraRef.current;
          const margin = 32;
          if (
            actor.x + halfW < camNow.x - margin ||
            actor.x - halfW > camNow.x + stageW + margin ||
            actor.y + halfH < camNow.y - margin ||
            actor.y - halfH > camNow.y + stageH + margin
          ) {
            autoRemoveActors.push(actor.name.toLowerCase());
            continue;
          }
        }
        if (actor.destroyOnWall) {
          const { cx, cy } = getActorHitboxCenter(actor);
          if (checkSolidRect(cx, cy, Math.max(1, halfW * 0.7), Math.max(1, halfH * 0.7)).hit) {
            pushParticles(actor.x, actor.y, 4, 2, 'sparks');
            autoRemoveActors.push(actor.name.toLowerCase());
            continue;
          }
        }
      }
      if (autoRemoveActors.length > 0) {
        for (const deadKey of autoRemoveActors) {
          actorsRef.current.delete(deadKey);
        }
      }

      // Snap child actors attached to parent actors
      resolveParentedActors();

      // Step continuous particle emitters (after actors & children moved)
      if (emittersRef.current.size > 0) {
        for (const em of emittersRef.current.values()) {
          let exhaustAngle: number | undefined;
          if (em.attachActor) {
            const host = actorsRef.current.get(em.attachActor);
            if (!host || !host.visible) continue;
            const off = em.followRotation
              ? rotateOffsetDeg(em.offsetX, em.offsetY, host.angle)
              : { x: em.offsetX, y: em.offsetY };
            em.x = host.x + off.x;
            em.y = host.y + off.y;
            if (em.followRotation && host.angle !== 0) {
              exhaustAngle = host.angle + 180;
            }
          }
          em.accum += em.ratePerFrame * simScale;
          const emitCount = Math.floor(em.accum);
          if (emitCount > 0) {
            em.accum -= emitCount;
            pushParticles(
              em.x,
              em.y,
              Math.min(8, emitCount),
              em.colorIdx,
              em.style,
              exhaustAngle
            );
          }
        }
      }

      // Step particles with style-specific physics
      if (particlesRef.current.length > 0) {
        const nextParticles: StageParticle[] = [];
        for (const p of particlesRef.current) {
          p.life -= simDt;
          if (p.life <= 0) continue;
          p.vy += p.gravity * simScale;
          if (p.drag > 0) {
            const damp = Math.pow(1 - p.drag, simScale);
            p.vx *= damp;
            p.vy *= damp;
          }
          if (p.style === 'snow' || p.style === 'bubbles') {
            p.x += (p.vx + Math.sin(timerRef.current * 4 + p.phase) * 0.45) * simScale;
          } else {
            p.x += p.vx * simScale;
          }
          p.y += p.vy * simScale;
          nextParticles.push(p);
        }
        particlesRef.current = nextParticles;
        if (nextParticles.length === 0) syncEmptyState();
      }

      // Clear per-frame dynamic light cutouts before running tick blocks
      lightsRef.current = [];
      program?.onTick(runtimeApiRef.current, currentSceneIdRef.current);

      // Dispatch declarative "when tag [A] touches tag [B]" collision hats (only if used)
      if (program?.getCollisionPairs && program.onCollision) {
        const pairs = program.getCollisionPairs(currentSceneIdRef.current);
        if (pairs.length > 0) {
          let fired = 0;
          const MAX_COLLISIONS_PER_TICK = 64;
          const prevCtx = collisionContextRef.current;
          for (const pair of pairs) {
            if (fired >= MAX_COLLISIONS_PER_TICK) break;
            const listA: StageActor[] = [];
            const listB: StageActor[] = [];
            for (const act of actorsRef.current.values()) {
              if (!act.visible) continue;
              const t = act.tag.toLowerCase();
              if (t === pair.tagA) listA.push(act);
              if (t === pair.tagB) listB.push(act);
            }
            for (const a of listA) {
              if (fired >= MAX_COLLISIONS_PER_TICK) break;
              if (!actorsRef.current.has(a.name.toLowerCase())) continue;
              for (const b of listB) {
                if (fired >= MAX_COLLISIONS_PER_TICK) break;
                if (a === b) continue;
                if (!actorsRef.current.has(a.name.toLowerCase())) break;
                if (!actorsRef.current.has(b.name.toLowerCase())) continue;
                if (!actorsOverlap(a, b)) continue;
                collisionContextRef.current = { a: a.name, b: b.name };
                program.onCollision(
                  pair.tagA,
                  a.name,
                  pair.tagB,
                  b.name,
                  runtimeApiRef.current,
                  currentSceneIdRef.current
                );
                fired += 1;
              }
            }
          }
          collisionContextRef.current = prevCtx;
        }
      }

      resolveParentedActors();

      // Evaluate Scene Trigger Zones (broadcast / checkpoint / camera_lock)
      let activeCamLock: { x: number; y: number; w: number; h: number } | null = null;
      const triggers = runtimeTilemapRef.current.triggers ?? [];
      if (triggers.length > 0) {
        let playerActor: StageActor | null = null;
        for (const a of actorsRef.current.values()) {
          if (a.tag === 'player' || a.name.toLowerCase() === 'player') {
            playerActor = a;
            break;
          }
        }
        if (playerActor) {
          for (const trg of triggers) {
            const inside =
              playerActor.x >= trg.x &&
              playerActor.x <= trg.x + trg.w &&
              playerActor.y >= trg.y &&
              playerActor.y <= trg.y + trg.h;
            const wasInside = insideTriggersRef.current.has(trg.id);
            if (inside) {
              if (trg.kind === 'camera_lock') {
                activeCamLock = { x: trg.x, y: trg.y, w: trg.w, h: trg.h };
              }
              if (!wasInside) {
                insideTriggersRef.current.add(trg.id);
                const alreadyFired = firedTriggersRef.current.has(trg.id);
                if (!trg.once || !alreadyFired) {
                  firedTriggersRef.current.add(trg.id);
                  if (trg.kind === 'checkpoint') {
                    lastCheckpointRef.current = {
                      x: trg.x + trg.w / 2,
                      y: trg.y + trg.h / 2,
                      name: trg.name,
                    };
                    soundEngine.playSfx('coin');
                    program?.onBroadcast(trg.message || trg.name, runtimeApiRef.current, currentSceneIdRef.current);
                  } else if (trg.kind === 'broadcast') {
                    program?.onBroadcast(trg.message || trg.name, runtimeApiRef.current, currentSceneIdRef.current);
                  }
                }
              }
            } else if (wasInside) {
              insideTriggersRef.current.delete(trg.id);
            }
          }
        }
      }

      // Update 2D camera follow target smoothly after tick & parenting
      const cam = cameraRef.current;
      if (cam.followActor) {
        const target = actorsRef.current.get(cam.followActor);
        if (target) {
          const desiredLook =
            cam.lookAheadX && cam.lookAheadX !== 0
              ? Math.abs(target.vx) > 0.2
                ? Math.sign(target.vx) * cam.lookAheadX
                : target.flipX
                  ? -cam.lookAheadX
                  : cam.lookAheadX
              : 0;
          cam.currentLookAheadX =
            (cam.currentLookAheadX ?? 0) + (desiredLook - (cam.currentLookAheadX ?? 0)) * 0.08;
          let tx = target.x + (cam.currentLookAheadX ?? 0) - stageW / 2;
          let ty = target.y - stageH / 2;
          if (activeCamLock) {
            const minX = activeCamLock.x;
            const maxX = Math.max(minX, activeCamLock.x + activeCamLock.w - stageW);
            const minY = activeCamLock.y;
            const maxY = Math.max(minY, activeCamLock.y + activeCamLock.h - stageH);
            tx = Math.max(minX, Math.min(maxX, tx));
            ty = Math.max(minY, Math.min(maxY, ty));
          } else if (cam.clampBounds) {
            const maxX = Math.max(0, worldW - stageW);
            const maxY = Math.max(0, worldH - stageH);
            tx = Math.max(0, Math.min(maxX, tx));
            ty = Math.max(0, Math.min(maxY, ty));
          }
          const s = Math.max(0.05, Math.min(1, cam.followSmooth));
          cam.x += (tx - cam.x) * s;
          cam.y += (ty - cam.y) * s;
          if (Math.abs(tx - cam.x) < 0.2) cam.x = tx;
          if (Math.abs(ty - cam.y) < 0.2) cam.y = ty;
        }
      }

      // Sample lightweight debug snapshot ~6 times/sec when DBG overlay is visible
      if (showDebuggerRef.current && frameCountRef.current % 10 === 0) {
        const list: Array<{ name: string; tag: string; x: number; y: number; vx: number; vy: number; state: string }> = [];
        let count = 0;
        for (const a of actorsRef.current.values()) {
          if (count >= 12) break;
          list.push({
            name: a.name,
            tag: a.tag,
            x: Math.round(a.x),
            y: Math.round(a.y),
            vx: Math.round(a.vx * 10) / 10,
            vy: Math.round(a.vy * 10) / 10,
            state: a.animState || '-',
          });
          count += 1;
        }
        const liveVars = craftBlockRuntime.getProgram()?.getVariablesSnapshot?.() ?? [];
        setDebugSnapshot({
          camX: Math.round(cam.x),
          camY: Math.round(cam.y),
          triggersFired: firedTriggersRef.current.size,
          actors: list,
          vars: liveVars.slice(0, 24),
        });
      }
    };

    const drawCmdList = (
      ctx: CanvasRenderingContext2D,
      cmds: DrawCmd[],
      hudOnly: boolean
    ) => {
      let lastColorIdx = -1;
      let lastCol = '';
      for (const cmd of cmds) {
        if (Boolean(cmd.hud) !== hudOnly) continue;
        if (cmd.colorIdx !== lastColorIdx) {
          lastColorIdx = cmd.colorIdx;
          lastCol = getEhbColor(cmd.colorIdx).hex;
          ctx.fillStyle = lastCol;
          ctx.strokeStyle = lastCol;
        }
        if (cmd.kind === 'pixel') {
          const s = cmd.size ?? 1;
          ctx.fillRect(Math.round(cmd.x), Math.round(cmd.y), s, s);
        } else if (cmd.kind === 'rect') {
          ctx.fillRect(Math.round(cmd.x), Math.round(cmd.y), Math.round(cmd.w), Math.round(cmd.h));
        } else if (cmd.kind === 'rect-outline') {
          ctx.lineWidth = 2;
          ctx.strokeRect(
            Math.round(cmd.x) + 1,
            Math.round(cmd.y) + 1,
            Math.max(0, Math.round(cmd.w) - 2),
            Math.max(0, Math.round(cmd.h) - 2)
          );
        } else if (cmd.kind === 'circle') {
          ctx.beginPath();
          ctx.arc(cmd.x, cmd.y, cmd.r, 0, Math.PI * 2);
          ctx.fill();
        } else if (cmd.kind === 'circle-outline') {
          ctx.lineWidth = cmd.width;
          ctx.beginPath();
          ctx.arc(cmd.x, cmd.y, cmd.r, 0, Math.PI * 2);
          ctx.stroke();
        } else if (cmd.kind === 'line') {
          ctx.lineWidth = cmd.width;
          ctx.beginPath();
          ctx.moveTo(cmd.x1, cmd.y1);
          ctx.lineTo(cmd.x2, cmd.y2);
          ctx.stroke();
        } else if (cmd.kind === 'dot-sphere') {
          renderDotSphere(
            ctx,
            cmd.x,
            cmd.y,
            cmd.r,
            lastCol,
            getEhbColor(cmd.accentColorIdx).hex,
            cmd.label,
            timerRef.current,
            cmd.speed
          );
          lastColorIdx = -1;
        } else if (cmd.kind === 'pseudo3d-road') {
          renderPseudo3dRoad(
            ctx,
            ctx.canvas.width,
            ctx.canvas.height,
            cmd.horizonY,
            cmd.scroll,
            cmd.curve,
            cmd.offset,
            lastCol,
            getEhbColor(cmd.grassColorIdx).hex,
            getEhbColor(cmd.curbColorIdx).hex
          );
          lastColorIdx = -1;
        } else if (cmd.kind === 'mini-raycast') {
          renderMiniRaycast(
            ctx,
            ctx.canvas.width,
            ctx.canvas.height,
            cmd.x,
            cmd.y,
            cmd.angleDeg,
            cmd.fovDeg,
            lastCol,
            getEhbColor(cmd.floorColorIdx).hex,
            getEhbColor(cmd.ceilColorIdx).hex,
            {
              cols: runtimeTilemapRef.current.cols,
              rows: runtimeTilemapRef.current.rows,
              solid: runtimeTilemapRef.current.solid,
              tileSize: TILE_SIZE,
            }
          );
          lastColorIdx = -1;
        } else if (cmd.kind === 'bar') {
          const ratio = Math.max(0, Math.min(1, cmd.max > 0 ? cmd.value / cmd.max : 0));
          const rx = Math.round(cmd.x);
          const ry = Math.round(cmd.y);
          const rw = Math.max(4, Math.round(cmd.w));
          const rh = Math.max(4, Math.round(cmd.h));
          ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.fillRect(rx, ry, rw, rh);
          ctx.fillStyle = lastCol;
          ctx.fillRect(rx + 1, ry + 1, Math.round((rw - 2) * ratio), rh - 2);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
          ctx.lineWidth = 1;
          ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
          lastColorIdx = -1;
        } else if (cmd.kind === 'text') {
          const customFont = (cartridgeRef.current.assets ?? []).find(
            (a) => a.kind === 'font' && a.fontGlyphs
          );
          if (customFont && customFont.fontGlyphs) {
            const gw = customFont.fontGlyphW ?? DEFAULT_FONT_W;
            const gh = customFont.fontGlyphH ?? DEFAULT_FONT_H;
            const scale = Math.max(1, Math.round(cmd.fontSize / Math.max(6, gh)));
            renderBitmapTextToCanvas(
              ctx,
              cmd.text,
              Math.round(cmd.x),
              Math.round(cmd.y - gh * scale),
              {
                glyphs: customFont.fontGlyphs,
                glyphW: gw,
                glyphH: gh,
                scale,
                letterSpacing: 1,
                colorIndex: cmd.colorIdx,
                shadow: customFont.fontShadow ?? true,
              }
            );
          } else {
            ctx.font = `bold ${cmd.fontSize}px "JetBrains Mono", monospace`;
            ctx.fillText(cmd.text, Math.round(cmd.x), Math.round(cmd.y));
          }
        }
      }
    };

    const renderFrame = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { w: stageW, h: stageH } = dimsRef.current;
      const { worldW, worldH } = getWorldDims();
      const cart = cartridgeRef.current;
      const activeScene = getActiveSceneObj();
      const viewCam = getActiveViewCam();
      const viewCamX = Math.round(viewCam.x);
      const viewCamY = Math.round(viewCam.y);

      ctx.save();

      // Apply Camera Shake if active
      if (shakeRef.current.timer > 0) {
        const decay = shakeRef.current.timer / Math.max(0.01, shakeRef.current.maxTimer);
        const mag = shakeRef.current.intensity * decay;
        const ox = Math.round((Math.random() * 2 - 1) * mag);
        const oy = Math.round((Math.random() * 2 - 1) * mag);
        ctx.translate(ox, oy);
      }

      // Update EHB-64 Color Cycling LUT once per discrete step change (zero overhead when idle)
      const colorCycles = cart.colorCycles;
      const cycleElapsed = (performance.now() - cycleStartMsRef.current) / 1000;
      const cycleActive = hasActiveColorCycle(
        colorCycles,
        cycleOverridesRef.current,
        cycleGlobalEnabledRef.current
      );
      const activeCycleSig = cycleActive
        ? getCycleFrameSignature(
            colorCycles,
            cycleElapsed,
            cycleOverridesRef.current,
            cycleGlobalEnabledRef.current
          )
        : 'off';
      if (cycleActive) {
        buildCycledIndexMap(
          colorCycles,
          cycleElapsed,
          cycleIndexMapRef.current,
          cycleOverridesRef.current,
          cycleGlobalEnabledRef.current
        );
        fillCycledAbgrLut(getBaseEhbAbgrLut(), cycleIndexMapRef.current, cycleAbgrLutRef.current);
      } else {
        cycleAbgrLutRef.current.set(getBaseEhbAbgrLut());
      }
      const activeLut = cycleActive ? cycleAbgrLutRef.current : getBaseEhbAbgrLut();

      // 1. Clean Background Color (runtime override -> scene bgColor -> cartridge default)
      const bgIdx =
        bgColorOverrideRef.current !== null
          ? bgColorOverrideRef.current
          : scenesRef.current.length > 1
            ? activeScene.bgColorIndex
            : cart.stageConfig.bgColorIndex;
      ctx.fillStyle = cycleActive
        ? getCycledHexColor(bgIdx, cycleIndexMapRef.current)
        : getEhbColor(bgIdx).hex;
      ctx.fillRect(-32, -32, stageW + 64, stageH + 64);

      // 2. Multi-Layer Parallax Backdrops (up to 4 layers back-to-front, backward-compatible with single backdrop)
      const drawParallaxLayer = (
        canvas: HTMLCanvasElement,
        pxPct: number,
        pyPct: number,
        driftX = 0
      ) => {
        ctx.imageSmoothingEnabled = false;
        const px = Math.max(0, Math.min(2, pxPct / 100));
        const py = Math.max(0, Math.min(2, pyPct / 100));
        const driftOffset = driftX !== 0 ? timerRef.current * driftX : 0;
        if (px === 0 && py === 0 && driftOffset === 0) {
          ctx.drawImage(canvas, 0, 0, stageW, stageH);
          return;
        }
        const rawOx = (viewCam.x * px + driftOffset) % stageW;
        const rawOy = (viewCam.y * py) % stageH;
        const ox = -((rawOx + stageW) % stageW);
        const oy = -((rawOy + stageH) % stageH);
        ctx.drawImage(canvas, Math.round(ox), Math.round(oy), stageW, stageH);
        if (ox !== 0) {
          ctx.drawImage(canvas, Math.round(ox + stageW), Math.round(oy), stageW, stageH);
        }
        if (oy !== 0) {
          ctx.drawImage(canvas, Math.round(ox), Math.round(oy + stageH), stageW, stageH);
        }
        if (ox !== 0 && oy !== 0) {
          ctx.drawImage(
            canvas,
            Math.round(ox + stageW),
            Math.round(oy + stageH),
            stageW,
            stageH
          );
        }
      };

      const multiLayers = activeScene.parallaxLayers;
      if (backdropOverrideRef.current === null && Array.isArray(multiLayers) && multiLayers.length > 0) {
        for (let li = 0; li < multiLayers.length; li += 1) {
          const layer = multiLayers[li];
          const layerCanvas = getBackdropCanvasForAsset(layer.assetId, activeCycleSig, activeLut);
          if (!layerCanvas) continue;
          const layerOv = parallaxLayerOverridesRef.current.get(li);
          const pxPct = layerOv
            ? layerOv.x
            : parallaxOverrideRef.current
              ? parallaxOverrideRef.current.x
              : layer.parallaxX;
          const pyPct = layerOv
            ? layerOv.y
            : parallaxOverrideRef.current
              ? parallaxOverrideRef.current.y
              : layer.parallaxY;
          drawParallaxLayer(layerCanvas, pxPct, pyPct, layer.driftX ?? 0);
        }
      } else {
        let backdropCanvas: HTMLCanvasElement | null = null;
        if (backdropOverrideRef.current !== null) {
          backdropCanvas = getBackdropCanvasForAsset(
            backdropOverrideRef.current,
            activeCycleSig,
            activeLut
          );
        } else if (activeScene.backdropAssetId) {
          backdropCanvas = getBackdropCanvasForAsset(
            activeScene.backdropAssetId,
            activeCycleSig,
            activeLut
          );
        } else {
          if (
            cartridgeBackdropSurfaceRef.current &&
            cartridgeBackdropCycleSigRef.current !== activeCycleSig
          ) {
            refreshIndexedBackdropSurface(cartridgeBackdropSurfaceRef.current, activeLut);
            cartridgeBackdropCycleSigRef.current = activeCycleSig;
          }
          backdropCanvas = cartridgeBackdropCanvasRef.current;
        }
        if (backdropCanvas) {
          const pxPct = parallaxOverrideRef.current
            ? parallaxOverrideRef.current.x
            : (activeScene.parallaxX ?? 0);
          const pyPct = parallaxOverrideRef.current
            ? parallaxOverrideRef.current.y
            : (activeScene.parallaxY ?? 0);
          drawParallaxLayer(backdropCanvas, pxPct, pyPct);
        }
      }

      // Enter 2D World Camera Transform
      ctx.save();
      ctx.translate(-viewCamX, -viewCamY);

      // 3. Optional Subtle 16px Tile Grid (viewport-culled across large worlds)
      const tm = runtimeTilemapRef.current;
      if (showGridRef.current) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        const gridStartX = Math.max(16, Math.floor(viewCamX / TILE_SIZE) * TILE_SIZE);
        const gridEndX = Math.min(worldW, viewCamX + stageW);
        for (let x = gridStartX; x < gridEndX; x += TILE_SIZE) {
          ctx.moveTo(x + 0.5, viewCamY);
          ctx.lineTo(x + 0.5, Math.min(worldH, viewCamY + stageH));
        }
        const gridStartY = Math.max(16, Math.floor(viewCamY / TILE_SIZE) * TILE_SIZE);
        const gridEndY = Math.min(worldH, viewCamY + stageH);
        for (let y = gridStartY; y < gridEndY; y += TILE_SIZE) {
          ctx.moveTo(viewCamX, y + 0.5);
          ctx.lineTo(Math.min(worldW, viewCamX + stageW), y + 0.5);
        }
        ctx.stroke();
      }

      // 3b. Viewport-culled 16×16 Scene Tilemap Layer (supports animated multi-frame tiles!)
      ctx.imageSmoothingEnabled = false;
      const startCol = Math.max(0, Math.floor(viewCamX / TILE_SIZE));
      const endCol = Math.min(tm.cols - 1, Math.floor((viewCamX + stageW) / TILE_SIZE));
      const startRow = Math.max(0, Math.floor(viewCamY / TILE_SIZE));
      const endRow = Math.min(tm.rows - 1, Math.floor((viewCamY + stageH) / TILE_SIZE));
      const tileTimeSec = runningRef.current ? timerRef.current : performance.now() / 1000;
      const drawTileCell = (assetId: string, tx: number, ty: number) => {
        const frames = getTileFramesForAsset(assetId);
        if (!frames || frames.length === 0) return;
        const frame =
          frames.length > 1
            ? frames[Math.floor(tileTimeSec * Math.max(1, getTileAnimFps(assetId))) % frames.length]
            : frames[0];
        if (frame) ctx.drawImage(frame, tx, ty, TILE_SIZE, TILE_SIZE);
      };
      for (let r = startRow; r <= endRow; r += 1) {
        for (let c = startCol; c <= endCol; c += 1) {
          const idx = r * tm.cols + c;
          const tileVal = tm.tiles[idx];
          if (tileVal > 0) {
            const assetId = tm.palette[tileVal - 1];
            if (assetId) drawTileCell(assetId, c * TILE_SIZE, r * TILE_SIZE);
          }
        }
      }

      // 4. User Blockly World Drawings
      drawCmdList(ctx, drawingsRef.current, false);

      // 4b. Actor Afterimage Ghost Trails (Gyro Wheel / Dash / Speed Boost)
      if (afterimagesRef.current.length > 0) {
        ctx.imageSmoothingEnabled = false;
        for (const g of afterimagesRef.current) {
          const frames = getSpriteFramesForAsset(g.assetId);
          const safeIdx = frames && frames.length > 0 ? g.frameIndex % frames.length : 0;
          const sc = frames ? frames[safeIdx] : null;
          if (!sc) continue;
          const ratio = Math.max(0, Math.min(1, g.life / Math.max(0.01, g.maxLife)));
          const drawW = g.size;
          const drawH = Math.max(1, Math.round(g.size * (sc.height / Math.max(1, sc.width))));
          let scratch = tintScratchRef.current;
          if (!scratch) {
            scratch = document.createElement('canvas');
            tintScratchRef.current = scratch;
          }
          const sw = Math.max(1, sc.width);
          const sh = Math.max(1, sc.height);
          if (scratch.width !== sw) scratch.width = sw;
          if (scratch.height !== sh) scratch.height = sh;
          const sctx = scratch.getContext('2d');
          if (!sctx) continue;
          sctx.clearRect(0, 0, sw, sh);
          sctx.globalCompositeOperation = 'source-over';
          sctx.imageSmoothingEnabled = false;
          sctx.drawImage(sc, 0, 0, sw, sh);
          sctx.globalCompositeOperation = 'source-in';
          sctx.fillStyle = getEhbColor(g.colorIdx).hex;
          sctx.fillRect(0, 0, sw, sh);
          sctx.globalCompositeOperation = 'source-over';
          ctx.save();
          ctx.globalAlpha = ratio * 0.55;
          ctx.translate(Math.round(g.x), Math.round(g.y));
          if (g.angle !== 0) ctx.rotate((g.angle * Math.PI) / 180);
          const gsx = g.scaleX * (g.flipX ? -1 : 1);
          const gsy = g.scaleY * (g.flipY ? -1 : 1);
          if (gsx !== 1 || gsy !== 1) ctx.scale(gsx, gsy);
          ctx.drawImage(scratch, -Math.round(drawW / 2), -Math.round(drawH / 2), drawW, drawH);
          ctx.restore();
        }
      }

      // 5. Active Stage Actors
      ctx.imageSmoothingEnabled = false;
      {
        for (const actor of actorsRef.current.values()) {
          if (!actor.visible || actor.opacity <= 0) continue;
          if (actor.invulnTimer && actor.invulnTimer > 0 && Math.floor(actor.invulnTimer * 16) % 2 === 1) {
            continue;
          }
          const frames = getSpriteFramesForAsset(actor.assetId);
          const safeIdx = frames && frames.length > 0 ? actor.frameIndex % frames.length : 0;
          const spriteCanvas = frames ? frames[safeIdx] : null;

          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, actor.opacity / 100));
          ctx.translate(Math.round(actor.x), Math.round(actor.y));
          if (actor.angle !== 0) {
            ctx.rotate((actor.angle * Math.PI) / 180);
          }
          const sx = (actor.scaleX ?? 1) * (actor.flipX ? -1 : 1);
          const sy = (actor.scaleY ?? 1) * (actor.flipY ? -1 : 1);
          if (sx !== 1 || sy !== 1) {
            ctx.scale(sx, sy);
          }
          const drawW = actor.size;
          const drawH = spriteCanvas
            ? Math.max(1, Math.round(actor.size * (spriteCanvas.height / Math.max(1, spriteCanvas.width))))
            : actor.size;
          const halfW = Math.round(drawW / 2);
          const halfH = Math.round(drawH / 2);
          if (spriteCanvas) {
            ctx.drawImage(spriteCanvas, -halfW, -halfH, drawW, drawH);
          } else {
            ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
            ctx.fillRect(-halfW, -halfH, drawW, drawH);
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(-halfW + 0.5, -halfH + 0.5, drawW - 1, drawH - 1);
            ctx.fillStyle = '#E0F2FE';
            ctx.font = 'bold 10px "JetBrains Mono", monospace';
            ctx.fillText(actor.name.slice(0, 8), -halfW + 4, -halfH + Math.min(drawH - 4, 14));
          }
          const drawMaskedTint = (colorHex: string, alpha: number) => {
            if (!spriteCanvas) {
              ctx.save();
              ctx.globalAlpha = ctx.globalAlpha * alpha;
              ctx.fillStyle = colorHex;
              ctx.fillRect(-halfW, -halfH, drawW, drawH);
              ctx.restore();
              return;
            }
            let scratch = tintScratchRef.current;
            if (!scratch) {
              scratch = document.createElement('canvas');
              tintScratchRef.current = scratch;
            }
            const sw = Math.max(1, spriteCanvas.width);
            const sh = Math.max(1, spriteCanvas.height);
            if (scratch.width !== sw) scratch.width = sw;
            if (scratch.height !== sh) scratch.height = sh;
            const sctx = scratch.getContext('2d');
            if (!sctx) return;
            sctx.clearRect(0, 0, sw, sh);
            sctx.globalCompositeOperation = 'source-over';
            sctx.imageSmoothingEnabled = false;
            sctx.drawImage(spriteCanvas, 0, 0, sw, sh);
            sctx.globalCompositeOperation = 'source-in';
            sctx.fillStyle = colorHex;
            sctx.fillRect(0, 0, sw, sh);
            sctx.globalCompositeOperation = 'source-over';
            ctx.save();
            ctx.globalAlpha = ctx.globalAlpha * Math.max(0, Math.min(1, alpha));
            ctx.drawImage(scratch, -halfW, -halfH, drawW, drawH);
            ctx.restore();
          };
          if (actor.tintColorIdx != null && (actor.tintStrength ?? 0) > 0) {
            drawMaskedTint(getEhbColor(actor.tintColorIdx).hex, (actor.tintStrength ?? 0) / 100);
          }
          if (actor.flashTimer > 0) {
            drawMaskedTint(getEhbColor(actor.flashColorIdx).hex, 0.85);
          }
          ctx.restore();

          // Crisp 16-bit pixel Speech Bubble above actor (clamped to viewport)
          if (actor.sayText) {
            ctx.save();
            ctx.font = 'bold 10px "Silkscreen", "JetBrains Mono", monospace';
            const padX = 7;
            const textW = ctx.measureText(actor.sayText).width;
            const bw = Math.max(28, Math.round(textW + padX * 2));
            const bh = 20;
            const bx = Math.max(
              viewCamX + 4,
              Math.min(viewCamX + stageW - bw - 4, Math.round(actor.x - bw / 2))
            );
            const by = Math.max(viewCamY + 4, Math.round(actor.y - actor.size / 2 - bh - 6));
            ctx.fillStyle = '#070A0F';
            ctx.fillRect(bx + 2, by + 2, bw, bh);
            ctx.fillStyle = '#F8FAFC';
            ctx.fillRect(bx, by, bw, bh);
            ctx.strokeStyle = '#070A0F';
            ctx.lineWidth = 2;
            ctx.strokeRect(bx, by, bw, bh);
            ctx.fillStyle = '#0F172A';
            ctx.fillText(actor.sayText, bx + padX, by + 13);
            ctx.restore();
          }
        }
      }

      // 7. Styled Particle Bursts & Emitters
      for (const p of particlesRef.current) {
        const lifeRatio = Math.max(0, Math.min(1, p.life / p.maxLife));
        const col = getEhbColor(p.colorIdx).hex;
        ctx.save();
        ctx.globalAlpha = p.style === 'smoke' ? lifeRatio * 0.55 : lifeRatio;
        ctx.fillStyle = col;
        ctx.strokeStyle = col;
        const px = Math.round(p.x);
        const py = Math.round(p.y);

        if (p.style === 'rain') {
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + 2, py - 8);
          ctx.stroke();
        } else if (p.style === 'bubbles') {
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(1.5, p.size * 0.7), 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.style === 'stars') {
          const r = Math.max(2, Math.round(p.size * (0.6 + 0.5 * lifeRatio)));
          ctx.fillRect(px - r, py, r * 2 + 1, 1);
          ctx.fillRect(px, py - r, 1, r * 2 + 1);
        } else if (p.style === 'smoke') {
          const r = p.size * (1.5 - lifeRatio * 0.6);
          ctx.beginPath();
          ctx.arc(px, py, Math.max(2, r), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(px, py, p.size, p.size);
        }
        ctx.restore();
      }

      // 7a. Crackling Jagged Lightning / Laser Beams
      if (boltsRef.current.length > 0) {
        for (const bolt of boltsRef.current) {
          const ratio = Math.max(0, Math.min(1, bolt.life / Math.max(0.01, bolt.maxLife)));
          const pts = buildLightningPoints(
            bolt.x1,
            bolt.y1,
            bolt.x2,
            bolt.y2,
            bolt.jitterPx,
            bolt.seed
          );
          if (pts.length < 2) continue;
          const trace = () => {
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length; i += 1) {
              ctx.lineTo(pts[i].x, pts[i].y);
            }
          };
          const col = getEhbColor(bolt.colorIdx).hex;
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.strokeStyle = col;
          ctx.globalAlpha = ratio * 0.35;
          ctx.lineWidth = bolt.width * 2.6;
          trace();
          ctx.stroke();
          ctx.globalAlpha = ratio;
          ctx.lineWidth = bolt.width;
          trace();
          ctx.stroke();
          ctx.strokeStyle = '#FFFFFF';
          ctx.globalAlpha = ratio * 0.92;
          ctx.lineWidth = Math.max(1, bolt.width * 0.45);
          trace();
          ctx.stroke();
          ctx.restore();
        }
      }

      // 7b. Optional Foreground Tile Layer (drawn above actors & particles: pipes, pillars, grass!)
      if (tm.fgTiles && tm.fgTiles.length > 0) {
        ctx.imageSmoothingEnabled = false;
        for (let r = startRow; r <= endRow; r += 1) {
          for (let c = startCol; c <= endCol; c += 1) {
            const fgVal = tm.fgTiles[r * tm.cols + c];
            if (fgVal > 0) {
              const assetId = tm.palette[fgVal - 1];
              if (assetId) drawTileCell(assetId, c * TILE_SIZE, r * TILE_SIZE);
            }
          }
        }
      }

      // 7c. Live Hitbox, Muzzle & Trigger Zone Debug Overlay (DEV mode DBG toggle)
      if (showDebuggerRef.current) {
        ctx.save();
        for (const trg of tm.triggers ?? []) {
          const stroke =
            trg.kind === 'camera_lock'
              ? '#F43F5E'
              : trg.kind === 'checkpoint'
                ? '#10B981'
                : '#F59E0B';
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 2]);
          ctx.strokeRect(trg.x + 0.5, trg.y + 0.5, Math.max(1, trg.w - 1), Math.max(1, trg.h - 1));
          ctx.setLineDash([]);
          ctx.fillStyle = stroke;
          ctx.font = 'bold 6px "JetBrains Mono", monospace';
          ctx.fillText(trg.name, trg.x + 2, trg.y + 7);
        }
        for (const actor of actorsRef.current.values()) {
          const hb = getActorHalfExtents(actor);
          const center = getActorHitboxCenter(actor);
          ctx.strokeStyle = '#22D3EE';
          ctx.lineWidth = 1;
          ctx.strokeRect(
            Math.round(center.cx - hb.halfW) + 0.5,
            Math.round(center.cy - hb.halfH) + 0.5,
            Math.max(1, Math.round(hb.halfW * 2) - 1),
            Math.max(1, Math.round(hb.halfH * 2) - 1)
          );
          const asset = getSpriteAsset(actor.assetId);
          if (asset?.anchor) {
            const off = spriteAnchorToWorldOffset(
              asset.anchor,
              asset.width ?? actor.size,
              asset.height ?? actor.size,
              actor.size,
              actor.flipX,
              actor.flipY,
              actor.scaleX,
              actor.scaleY
            );
            const mx = Math.round(actor.x + off.dx);
            const my = Math.round(actor.y + off.dy);
            ctx.strokeStyle = '#FACC15';
            ctx.beginPath();
            ctx.moveTo(mx - 3, my + 0.5);
            ctx.lineTo(mx + 3, my + 0.5);
            ctx.moveTo(mx + 0.5, my - 3);
            ctx.lineTo(mx + 0.5, my + 3);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Restore World Camera Transform -> Screen-pinned HUD Drawings
      ctx.restore();

      // 7d. Dynamic Ambient Darkness Mask with Radial Light Cutouts
      if (ambientDarknessRef.current.amount > 0.005) {
        let maskCanvas = lightMaskCanvasRef.current;
        if (!maskCanvas) {
          maskCanvas = document.createElement('canvas');
          lightMaskCanvasRef.current = maskCanvas;
        }
        if (maskCanvas.width !== stageW) maskCanvas.width = stageW;
        if (maskCanvas.height !== stageH) maskCanvas.height = stageH;
        const mctx = maskCanvas.getContext('2d');
        if (mctx) {
          mctx.globalCompositeOperation = 'source-over';
          mctx.clearRect(0, 0, stageW, stageH);
          const tintHex = getEhbColor(ambientDarknessRef.current.colorIdx).hex;
          mctx.globalAlpha = ambientDarknessRef.current.amount;
          mctx.fillStyle = tintHex;
          mctx.fillRect(0, 0, stageW, stageH);
          mctx.globalCompositeOperation = 'destination-out';
          for (const light of lightsRef.current) {
            const lx = light.x - viewCamX;
            const ly = light.y - viewCamY;
            const lr = light.radius;
            const grad = mctx.createRadialGradient(lx, ly, lr * 0.12, lx, ly, lr);
            grad.addColorStop(0, `rgba(0,0,0,${light.strength})`);
            grad.addColorStop(0.55, `rgba(0,0,0,${(light.strength * 0.65).toFixed(3)})`);
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            mctx.globalAlpha = 1;
            mctx.fillStyle = grad;
            mctx.beginPath();
            mctx.arc(lx, ly, lr, 0, Math.PI * 2);
            mctx.fill();
          }
          mctx.globalCompositeOperation = 'source-over';
          ctx.drawImage(maskCanvas, 0, 0);
        }
      }

      drawCmdList(ctx, drawingsRef.current, true);

      ctx.restore();

      // 8. Screen Flash Overlay
      if (flashRef.current.timer > 0) {
        const alpha = (flashRef.current.timer / Math.max(0.01, flashRef.current.maxTimer)) * 0.65;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = getEhbColor(flashRef.current.colorIdx).hex;
        ctx.fillRect(0, 0, stageW, stageH);
        ctx.restore();
      }

      // 9. Scene Transition Overlay (Fade / Flash / Wipe)
      if (transitionRef.current && transitionRef.current.timer > 0) {
        const t = transitionRef.current.timer / Math.max(0.01, transitionRef.current.duration);
        ctx.save();
        if (transitionRef.current.kind === 'fade') {
          ctx.globalAlpha = Math.min(1, t);
          ctx.fillStyle = '#090D16';
          ctx.fillRect(0, 0, stageW, stageH);
        } else if (transitionRef.current.kind === 'flash') {
          ctx.globalAlpha = Math.min(1, t * 0.85);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, stageW, stageH);
        } else if (transitionRef.current.kind === 'wipe') {
          const curtainW = Math.ceil(stageW * t);
          ctx.fillStyle = '#090D16';
          ctx.fillRect(stageW - curtainW, 0, curtainW, stageH);
        }
        ctx.restore();
      }
    };

    const handle = startCraftVBlankLoop({
      onTick: stepSimulation,
      onRender: renderFrame,
      onFps: onFpsUpdate,
    });

    return () => {
      musicStateRef.current = null;
      proTrackerEngine.stop();
      handle.stop();
    };
  }, [onFpsUpdate]);

  const toStageCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const { w: stageW, h: stageH } = dimsRef.current;
    if (!canvas) {
      return {
        sx: stageW / 2,
        sy: stageH / 2,
        x: Math.round(stageW / 2 + getActiveViewCam().x),
        y: Math.round(stageH / 2 + getActiveViewCam().y),
      };
    }
    const rect = canvas.getBoundingClientRect();
    const sx = Math.max(0, Math.min(stageW, Math.round(((clientX - rect.left) / Math.max(1, rect.width)) * stageW)));
    const sy = Math.max(0, Math.min(stageH, Math.round(((clientY - rect.top) / Math.max(1, rect.height)) * stageH)));
    const cam = getActiveViewCam();
    return {
      sx,
      sy,
      x: Math.round(sx + cam.x),
      y: Math.round(sy + cam.y),
    };
  };

  useEffect(() => {
    const el = zoomScrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const w = Math.max(120, Math.floor(el.clientWidth));
      const h = Math.max(90, Math.floor(el.clientHeight));
      setViewportBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isPlayView = stageMode === 'play';
  const fitScale = Math.max(
    0.25,
    Math.min(viewportBox.w / stageWidth, viewportBox.h / stageHeight)
  );
  const canvasDisplayW = Math.max(1, Math.floor(stageWidth * fitScale));
  const canvasDisplayH = Math.max(1, Math.floor(stageHeight * fitScale));

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    canvasRef.current?.focus({ preventScroll: true });
    const { sx, sy, x, y } = toStageCoords(e.clientX, e.clientY);
    screenMouseRef.current = { x: sx, y: sy };
    mouseRef.current = { x, y, down: true };

    // Middle mouse, Alt+Drag, or (when paused) Space+Drag pans multi-screen editor cam
    if (
      e.button === 1 ||
      e.altKey ||
      (!runningRef.current && spacePanHeldRef.current)
    ) {
      e.preventDefault();
      if (!runningRef.current) {
        editorPanDragRef.current = {
          startClientX: e.clientX,
          startClientY: e.clientY,
          startCamX: editorCamRef.current.x,
          startCamY: editorCamRef.current.y,
        };
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    const list = Array.from(actorsRef.current.values()).reverse();
    const hit = list.find((a) => {
      if (!a.visible) return false;
      const { halfW, halfH } = getActorHalfExtents(a);
      return Math.abs(x - a.x) <= halfW && Math.abs(y - a.y) <= halfH;
    });
    if (hit && !runningRef.current) {
      draggingActorRef.current = {
        name: hit.name.toLowerCase(),
        offsetX: hit.x - x,
        offsetY: hit.y - y,
        moved: false,
      };
      e.currentTarget.style.cursor = 'grabbing';
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (runningRef.current) {
      if (hit) {
        craftBlockRuntime
          .getProgram()
          ?.onActorClick(hit.name, runtimeApiRef.current, currentSceneIdRef.current);
      }
      craftBlockRuntime
        .getProgram()
        ?.onClick(x, y, runtimeApiRef.current, currentSceneIdRef.current);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {

    if (editorPanDragRef.current) {
      const canvas = canvasRef.current;
      const rect = canvas?.getBoundingClientRect();
      const scaleX = dimsRef.current.w / Math.max(1, rect?.width ?? dimsRef.current.w);
      const scaleY = dimsRef.current.h / Math.max(1, rect?.height ?? dimsRef.current.h);
      const dx = (e.clientX - editorPanDragRef.current.startClientX) * scaleX;
      const dy = (e.clientY - editorPanDragRef.current.startClientY) * scaleY;
      syncEditorCam(editorPanDragRef.current.startCamX - dx, editorPanDragRef.current.startCamY - dy);
      return;
    }

    const { sx, sy, x, y } = toStageCoords(e.clientX, e.clientY);
    screenMouseRef.current = { x: sx, y: sy };
    mouseRef.current.x = x;
    mouseRef.current.y = y;

    if (draggingActorRef.current) {
      const actor = actorsRef.current.get(draggingActorRef.current.name);
      if (actor) {
        const rawX = x + draggingActorRef.current.offsetX;
        const rawY = y + draggingActorRef.current.offsetY;
        const { worldW, worldH } = getWorldDims();
        const half = Math.round((actor.size ?? TILE_SIZE) / 2);
        const useSnap = e.shiftKey ? !showGridRef.current : showGridRef.current;
        const nextX = useSnap
          ? Math.round((rawX - half) / TILE_SIZE) * TILE_SIZE + half
          : Math.round(rawX);
        const nextY = useSnap
          ? Math.round((rawY - half) / TILE_SIZE) * TILE_SIZE + half
          : Math.round(rawY);
        const clampedX = Math.max(half, Math.min(Math.max(half, worldW - half), nextX));
        const clampedY = Math.max(half, Math.min(Math.max(half, worldH - half), nextY));
        if (clampedX !== actor.x || clampedY !== actor.y) {
          actor.x = clampedX;
          actor.y = clampedY;
          draggingActorRef.current.moved = true;
        }
      }
      return;
    }

    // Update hover cursor so actors look draggable while paused
    const canvasEl = e.currentTarget;
    if (!runningRef.current) {
      const overActor = Array.from(actorsRef.current.values()).some((a) => {
        if (!a.visible) return false;
        const { halfW, halfH } = getActorHalfExtents(a);
        return Math.abs(x - a.x) <= halfW && Math.abs(y - a.y) <= halfH;
      });
      canvasEl.style.cursor = overActor ? 'grab' : isPlayView ? 'default' : 'crosshair';
    } else if (canvasEl.style.cursor) {
      canvasEl.style.cursor = '';
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    mouseRef.current.down = false;
    editorPanDragRef.current = null;
    if (draggingActorRef.current) {
      draggingActorRef.current = null;
    }
    if (e.currentTarget.style.cursor === 'grabbing') {
      e.currentTarget.style.cursor = 'grab';
    }
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (runningRef.current) return;
    const { worldW, worldH } = getWorldDims();
    if (worldW <= stageWidth && worldH <= stageHeight) return;
    const dx = e.shiftKey ? e.deltaY : e.deltaX;
    const dy = e.shiftKey ? 0 : e.deltaY;
    if (dx === 0 && dy === 0) return;
    syncEditorCam(editorCamRef.current.x + dx * 0.5, editorCamRef.current.y + dy * 0.5);
  };

  const activeSceneLabel = getActiveSceneObj().name;
  const crtActive = crtRuntimeOverride !== null ? crtRuntimeOverride : crtEnabled;

  const openMapEditor = () => {
    onOpenApp?.('craft-map');
  };

  const showDevChrome = shouldShowStageDevChrome(stageMode, false);
  const showBezelTransport = shouldShowStageTransportInBezel(stageMode, isFullscreen);

  return (
    <div
      onDragOver={(e) => {
        if (
          e.dataTransfer.types.includes(ASSET_DRAG_MIME) ||
          e.dataTransfer.types.includes(LIBRARY_ASSET_DRAG_MIME)
        ) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          if (!dragAssetActive) setDragAssetActive(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setDragAssetActive(false);
        }
      }}
      onDrop={(e) => {
        setDragAssetActive(false);
        const libPayload = parseLibraryAssetDragData(e.dataTransfer);
        if (libPayload) {
          e.preventDefault();
          if (isWallpaperLibraryAsset(libPayload.asset)) {
            return;
          }
          if (libPayload.source === 'library') {
            const { id: _ignoreId, updatedAtMs: _ignoreTs, ...draft } = libPayload.asset;
            onImportAndApplyLibraryAsset?.(draft);
            soundEngine.playSfx('powerup');
            return;
          }
        }
        const raw = e.dataTransfer.getData(ASSET_DRAG_MIME);
        if (!raw) return;
        e.preventDefault();
        try {
          const parsed = JSON.parse(raw) as { assetId?: string; kind?: string };
          if (!parsed.assetId) return;
          const droppedAsset = (cartridgeRef.current.assets ?? []).find(
            (a) => a.id === parsed.assetId
          );
          if (droppedAsset?.kind === 'sprite') {
            const { x, y } = toStageCoords(e.clientX, e.clientY);
            const nativeSize = Math.max(4, Math.min(256, droppedAsset.width ?? 16));
            const actorKey = toActorSlug(droppedAsset.name);
            const half = Math.round(nativeSize / 2);
            const spawnX = showGridRef.current ? Math.round((x - half) / 16) * 16 + half : Math.round(x);
            const spawnY = showGridRef.current ? Math.round((y - half) / 16) * 16 + half : Math.round(y);
            runtimeApiRef.current.spawnActor(actorKey, droppedAsset.id, spawnX, spawnY, nativeSize);
            soundEngine.playSfx('powerup');
          } else if (droppedAsset?.kind === 'tile') {
            openMapEditor();
            soundEngine.playSfx('coin');
          } else if (droppedAsset?.kind === 'backdrop') {
            backdropOverrideRef.current = droppedAsset.id;
          }
          onDropAssetId?.(parsed.assetId);
        } catch {
          // ignore malformed drag payload
        }
      }}
      className="flex h-full w-full flex-col overflow-hidden bg-[var(--craft-surface)] select-none"
    >
      {/* Fullscreen-only transport strip (OsTopBar owns Play/Pause/Reset in windowed & Studio views) */}
      {showDevChrome && showBezelTransport && (onTogglePlayStage || onResetStage) && (
        <div className="neu-bar flex h-[30px] shrink-0 items-center gap-1.5 border-b-2 px-2">
          {onTogglePlayStage && (
            <button
              type="button"
              onClick={onTogglePlayStage}
              title={isPlaying ? 'Pause Stage' : 'Play Stage'}
              className={`flex h-[22px] items-center gap-1 px-2 font-pixel text-[9px] font-bold cursor-pointer ${
                isPlaying ? 'a64-btn-mint' : 'neu-btn text-[var(--craft-text)]'
              }`}
            >
              {isPlaying ? <Pause size={9} /> : <Play size={9} />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
          )}
          {onResetStage && (
            <button
              type="button"
              onClick={onResetStage}
              title="Reset & Reboot Cartridge"
              aria-label="Reset Stage"
              className="neu-btn flex h-[22px] w-[22px] items-center justify-center text-[var(--craft-text)] cursor-pointer"
            >
              <RotateCcw size={10} />
            </button>
          )}
        </div>
      )}

      {/* Pure Unobstructed Canvas Monitor Area */}
      <div className="relative min-h-0 flex-1 overflow-hidden bg-[#090D16]">
        <div
          ref={zoomScrollRef}
          className="craft-scroll flex h-full w-full items-center justify-center overflow-hidden"
        >
          <div
            style={{ width: canvasDisplayW, height: canvasDisplayH }}
            className="relative shrink-0"
          >
            <canvas
              ref={canvasRef}
              data-craft-stage-canvas="true"
              tabIndex={0}
              width={stageWidth}
              height={stageHeight}
              style={{ width: canvasDisplayW, height: canvasDisplayH }}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              onWheel={handleCanvasWheel}
              className={`pixelated block outline-none ${
                isPlayView ? 'cursor-default' : 'cursor-crosshair'
              } ${crtActive ? 'pulsar-crt-canvas' : ''}`}
            />
          </div>
        </div>

        {crtActive && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[5]">
            <div className="pulsar-crt-aperture absolute inset-0" />
            <div className="pulsar-crt-scanlines absolute inset-0" />
            <div className="pulsar-crt-vignette absolute inset-0" />
          </div>
        )}

        {showDevChrome && (
          <div className="pointer-events-auto absolute top-2 right-2 z-20 flex flex-col items-end gap-1">
            <div className="flex items-center gap-1">
              {showDevChrome && (
                <button
                  type="button"
                  onClick={() => setShowDebugger((v) => !v)}
                  title="Toggle live Hitbox, Muzzle, Trigger & Actor Debugger"
                  className={`flex h-6 items-center gap-1 rounded-[4px] border px-1.5 font-pixel text-[8px] font-bold shadow cursor-pointer ${
                    showDebugger
                      ? 'border-cyan-400 bg-cyan-700/90 text-white'
                      : 'border-white/25 bg-[#090D16]/75 text-white/80 hover:border-cyan-400/70'
                  }`}
                >
                  <Bug size={10} />
                  <span>DBG</span>
                </button>
              )}
            </div>
            {showDevChrome && showDebugger && (
              <div className="w-[208px] max-h-[260px] overflow-y-auto rounded-[5px] border border-cyan-500/45 bg-[#090D16]/92 p-1.5 font-mono-tech text-[9px] text-slate-200 shadow-xl">
                <div className="mb-1 flex justify-between border-b border-white/10 pb-0.5 text-[8px] text-cyan-300">
                  <span>CAM {debugSnapshot.camX},{debugSnapshot.camY}</span>
                  <span>TRG {debugSnapshot.triggersFired}</span>
                </div>
                {debugSnapshot.actors.length === 0 ? (
                  <div className="text-white/45">No active actors</div>
                ) : (
                  <div className="space-y-0.5">
                    {debugSnapshot.actors.map((a) => (
                      <div key={a.name} className="flex items-center justify-between gap-1 text-[8.5px]">
                        <span className="truncate font-bold text-cyan-200">{a.name}</span>
                        <span className="shrink-0 tabular-nums text-white/75">
                          {a.x},{a.y}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="mt-1.5 border-t border-white/10 pt-1">
                  <div className="mb-0.5 text-[8px] font-bold text-amber-300">VARS ({debugSnapshot.vars.length})</div>
                  {debugSnapshot.vars.length === 0 ? (
                    <div className="text-[8px] text-white/40">No variables yet</div>
                  ) : (
                    <div className="space-y-0.5">
                      {debugSnapshot.vars.map((v) => (
                        <div key={v.name} className="flex items-center justify-between gap-1 text-[8.5px]">
                          <span className="truncate text-amber-100">{v.name}</span>
                          <div className="flex shrink-0 items-center gap-0.5">
                            {typeof v.value === 'number' && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = v.value as number - 1;
                                  craftBlockRuntime.getProgram()?.setVariableValue?.(v.name, next);
                                  setDebugSnapshot((prev) => ({
                                    ...prev,
                                    vars: prev.vars.map((item) =>
                                      item.name === v.name ? { ...item, value: next } : item
                                    ),
                                  }));
                                }}
                                className="flex h-3.5 w-3.5 items-center justify-center rounded bg-white/10 text-[8px] hover:bg-amber-500/40 cursor-pointer"
                              >
                                -
                              </button>
                            )}
                            {typeof v.value === 'boolean' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = !v.value;
                                  craftBlockRuntime.getProgram()?.setVariableValue?.(v.name, next);
                                  setDebugSnapshot((prev) => ({
                                    ...prev,
                                    vars: prev.vars.map((item) =>
                                      item.name === v.name ? { ...item, value: next } : item
                                    ),
                                  }));
                                }}
                                className="rounded bg-white/10 px-1 text-[8px] font-bold text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                              >
                                {String(v.value)}
                              </button>
                            ) : (
                              <span className="min-w-[22px] text-center tabular-nums text-white/90">
                                {String(v.value)}
                              </span>
                            )}
                            {typeof v.value === 'number' && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = (v.value as number) + 1;
                                  craftBlockRuntime.getProgram()?.setVariableValue?.(v.name, next);
                                  setDebugSnapshot((prev) => ({
                                    ...prev,
                                    vars: prev.vars.map((item) =>
                                      item.name === v.name ? { ...item, value: next } : item
                                    ),
                                  }));
                                }}
                                className="flex h-3.5 w-3.5 items-center justify-center rounded bg-white/10 text-[8px] hover:bg-amber-500/40 cursor-pointer"
                              >
                                +
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <TouchControlsOverlay visible={!hideBuiltinTouchControls && isTouchDevice && isPlaying && !stageEmpty} />

        {stageEmpty && !dragAssetActive && (
          <div className="absolute inset-0 z-10 flex items-center justify-center p-4">
            <div className="neu-window flex max-w-md flex-col items-center gap-2.5 px-4 py-3.5 text-center">
              <span className="font-pixel text-[11px] font-bold tracking-wider whitespace-nowrap text-[var(--craft-accent-ink)]">
                {resolvedScenes.length > 1
                  ? `${activeSceneLabel.toUpperCase()} · ${stageWidth}×${stageHeight}`
                  : `STAGE READY · ${stageWidth}×${stageHeight}`}
              </span>
              <span className="font-mono-tech text-[10.5px] leading-snug text-[var(--craft-text-muted)]">
                {isPlayView
                  ? 'Blank disk loaded. Load the demo or switch to DEV mode.'
                  : 'Blank disk loaded. Load the demo or start building.'}
              </span>
              <div className="flex flex-nowrap items-center justify-center gap-1.5 pt-0.5">
                {onLoadStarterDemo && (
                  <button
                    type="button"
                    onClick={onLoadStarterDemo}
                    className="a64-btn-cobalt flex h-7 shrink-0 items-center gap-1.5 px-2.5 font-pixel text-[9px] font-bold whitespace-nowrap"
                  >
                    <Sparkles size={11} className="shrink-0" />
                    <span>Load Demo</span>
                  </button>
                )}
                {isPlayView ? (
                  onRequestStageMode && (
                    <button
                      type="button"
                      onClick={() => onRequestStageMode('dev')}
                      className="neu-btn flex h-7 shrink-0 items-center gap-1 px-2.5 font-pixel text-[9px] font-bold whitespace-nowrap text-[var(--craft-text)] cursor-pointer"
                    >
                      <Grid2x2 size={10} className="shrink-0" />
                      <span>DEV Mode</span>
                    </button>
                  )
                ) : (
                  onOpenApp && (
                    <button
                      type="button"
                      onClick={() => onOpenApp('craft-paint')}
                      className="neu-btn flex h-7 shrink-0 items-center gap-1 px-2.5 font-pixel text-[9px] font-bold whitespace-nowrap text-[var(--craft-text)] cursor-pointer"
                    >
                      <Paintbrush size={10} className="shrink-0" />
                      <span>Paint</span>
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        )}

        {dragAssetActive && (
          <div className="pointer-events-none absolute inset-2 z-20 flex items-center justify-center border-2 border-dashed border-[#66AAEE] bg-[#181324]/80">
            <div className="neu-window px-4 py-2 font-pixel text-[11px] font-bold text-[var(--craft-text)]">
              DROP ASSET ONTO STAGE
            </div>
          </div>
        )}

        {cartridgeBootKey !== null && (
          <VicoBootSplash
            key={cartridgeBootKey}
            mode="cartridge"
            title={cartridge.title}
            subtitle={`${stageWidth}×${stageHeight} · 60HZ · 64 COLORS`}
            onDone={() => setCartridgeBootKey(null)}
          />
        )}
      </div>
    </div>
  );
}

