import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PulsarBlockSnippetPayload } from './components/apps/blocks/blockSnippetCodec';
import {
  ClipboardPaste,
  Copy,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Pencil,
  Plus,
  Scissors,
  Trash2,
} from 'lucide-react';
import {
  DESKTOP_ASSET_FOLDER_ID,
  getFolderColorPalette,
  isProtectedSystemApp,
  type AppId,
  type CraftTheme,
  type DesktopFolder,
  type DesktopShortcut,
  type ExplorerPath,
  type FolderColor,
  type LibraryAsset,
  type OsClipboardItem,
  type ParallaxStarDirection,
  type ProjectAsset,
  type ShortcutPosition,
  type StoreCartridgeSnapshot,
  type StoreCatalogItem,
  type WindowState,
} from './types/craft';
import {
  LIBRARY_ASSET_DRAG_MIME,
  MAX_WALLPAPER_IMAGE_DATA_URL_LEN,
  parseLibraryAssetDragData,
  sanitizeWallpaperImageUrl,
  type LibraryDragPayload,
} from './lib/projectAssets';
import {
  isSystemAssetFolderId,
  isWallpaperLibraryAsset,
  SYSTEM_ASSETS_WALLPAPER_ID,
} from './lib/systemAssets';
import type { AssetDraft } from './lib/libraryImport';
import {
  buildUniqueCopyName,
  findMatchingLibraryAsset,
  getSystemAssetFolderForKind,
} from './lib/librarySave';
import { AssetOverwriteModal } from './components/os/AssetOverwriteModal';
import {
  renderSpriteAssetCoverUrl,
  resolveProjectDiskCoverUrl,
} from './lib/diskCoverPreview';
import type { ExplorerDragPayload } from './components/apps/explorer/explorerUtils';
import { soundEngine } from './lib/soundEngine';
import { craftBlockRuntime } from './lib/blockRuntime';
import { resolveStageModeForAction, type StageViewMode } from './lib/stageMode';
import {
  MAX_PROJECT_SCREENSHOTS,
  extractProjectConfig,
  hydrateProjectPropertiesFromIdb,
  loadProjectProperties,
  mergeProjectConfigIntoProps,
  sanitizeProjectProperties,
  saveProjectProperties,
  type ProjectProperties,
} from './lib/projectProperties';
import { useToast } from './os/hooks/useToast';
import { useCartridge } from './os/hooks/useCartridge';
import { useCloudDesktop } from './os/hooks/useCloudDesktop';
import { useWindowManager } from './os/hooks/useWindowManager';
import { useRadioPlayer } from './os/hooks/useRadioPlayer';
import {
  DESKTOP_ICON_BOX_H,
  DESKTOP_ICON_BOX_W,
  snapPosToTileGrid,
  useDesktopDragDrop,
  type PendingFolderRequest,
} from './os/hooks/useDesktopDragDrop';
import { AppHost } from './os/AppHost';
import { OsTopBar } from './components/os/OsTopBar';
import { DesktopLeftDock } from './components/os/DesktopLeftDock';
import { DesktopIcon } from './components/os/DesktopIcon';
import { DesktopFolderIcon } from './components/os/DesktopFolderIcon';
import { DesktopAssetIcon } from './components/os/DesktopAssetIcon';
import {
  CreateFolderDialog,
  FolderViewerPopover,
} from './components/os/DesktopFolderModal';
import { WallpaperViewerModal } from './components/os/WallpaperViewerModal';
import { usePixelatedWallpaperUrl } from './components/os/usePixelatedWallpaper';
import { lazyWithRetry } from './os/appRegistry';
import { Taskbar } from './components/os/Taskbar';
import { ContextMenu, type ContextMenuState } from './components/os/ContextMenu';
import {
  buildDesktopContextMenu,
  buildFolderContextMenu,
  buildIconContextMenu,
  buildTrashContextMenu,
  buildWindowContextMenu,
} from './components/os/desktopContextMenus';
import { DesktopCursorGlow } from './components/os/DesktopCursorGlow';
import { PushToastStack } from './components/os/PushToastStack';
import { VicoBootSplash } from './components/os/VicoBootSplash';
import { OfflineIndicator } from './components/os/PWAInstallButton';
import type {
  ScreensaverMode,
  ScreensaverTimeoutSec,
} from './components/os/RetroScreensaver';

const LazyDesktopAnimatedWallpaper = lazyWithRetry(() =>
  import('./components/os/DesktopAnimatedWallpaper').then((m) => ({
    default: m.DesktopAnimatedWallpaper,
  }))
);
const LazyRetroScreensaver = lazyWithRetry(() =>
  import('./components/os/RetroScreensaver').then((m) => ({
    default: m.RetroScreensaver,
  }))
);
const LazySaveToLibraryModal = lazyWithRetry(() =>
  import('./components/os/SaveToLibraryModal').then((m) => ({
    default: m.SaveToLibraryModal,
  }))
);
const LazyNewProjectModal = lazyWithRetry(() =>
  import('./components/os/NewProjectModal').then((m) => ({
    default: m.NewProjectModal,
  }))
);
const LazySupportModal = lazyWithRetry(() =>
  import('./components/os/SupportModal').then((m) => ({
    default: m.SupportModal,
  }))
);

const STARFIELD_ENABLED_KEY = 'pulsar16_stars_enabled_v1';
const PARALLAX_DIR_KEY = 'pulsar16_parallax_dir_v1';
const AUDIO_REACTIVE_BG_KEY = 'pulsar16_audio_reactive_bg_v1';
const CRT_ENABLED_KEY = 'pulsar16_crt_enabled_v1';
const WOBBLY_WINDOWS_KEY = 'pulsar16_wobbly_windows_v1';
const WINDOW_DODGE_KEY = 'pulsar16_window_dodge_v1';
const SCREENSAVER_ENABLED_KEY = 'pulsar16_screensaver_enabled_v1';
const SCREENSAVER_TIMEOUT_KEY = 'pulsar16_screensaver_timeout_v1';
const SCREENSAVER_MODE_KEY = 'pulsar16_screensaver_mode_v1';
const MASTER_VOLUME_KEY = 'pulsar16_master_volume_v1';
const STAGE_MODE_KEY = 'pulsar16_stage_mode_v1';

export interface PulsarDesktopLaunchOptions {
  theme?: CraftTheme;
  startDemo?: boolean;
}

export interface PulsarDesktopAppProps {
  initialLaunchOptions?: PulsarDesktopLaunchOptions | null;
  onOpenLandingPage: () => void;
  onThemeSync?: (theme: CraftTheme) => void;
}

export default function PulsarDesktopApp({
  initialLaunchOptions,
  onOpenLandingPage,
  onThemeSync,
}: PulsarDesktopAppProps) {
  const [selectedIconIds, setSelectedIconIds] = useState<string[]>([]);
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [openFolderIds, setOpenFolderIds] = useState<string[]>([]);
  const folderWindowOffsetsRef = useRef<Record<string, { x: number; y: number }>>({});
  const [pendingFolder, setPendingFolder] = useState<PendingFolderRequest | null>(null);

  const openFolderWindow = useCallback((folderId: string) => {
    setOpenFolderIds((prev) => {
      if (prev.includes(folderId)) {
        return [...prev.filter((id) => id !== folderId), folderId];
      }
      if (!folderWindowOffsetsRef.current[folderId]) {
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
        const spread = vw >= 980 ? 190 : 32;
        const presets = [
          { x: -spread, y: -24 },
          { x: spread, y: 12 },
          { x: -Math.round(spread * 0.5), y: 40 },
          { x: Math.round(spread * 0.5), y: -48 },
        ];
        folderWindowOffsetsRef.current[folderId] = presets[prev.length % presets.length];
      }
      return [...prev, folderId];
    });
  }, []);

  const focusFolderWindow = useCallback((folderId: string) => {
    setOpenFolderIds((prev) => {
      if (prev[prev.length - 1] === folderId) return prev;
      if (!prev.includes(folderId)) return prev;
      return [...prev.filter((id) => id !== folderId), folderId];
    });
  }, []);

  const closeFolderWindow = useCallback((folderId: string) => {
    delete folderWindowOffsetsRef.current[folderId];
    setOpenFolderIds((prev) => prev.filter((id) => id !== folderId));
  }, []);

  const closeAllFolderWindows = useCallback(() => {
    folderWindowOffsetsRef.current = {};
    setOpenFolderIds([]);
  }, []);

  const openFolderId = openFolderIds[openFolderIds.length - 1] ?? null;

  const desktopRef = useRef<HTMLElement>(null);
  const [desktopBounds, setDesktopBounds] = useState<{ w: number; h: number } | null>(null);
  const [fps, setFps] = useState<number>(60);
  const [isStagePlaying, setIsStagePlaying] = useState<boolean>(true);
  const [stageResetNonce, setStageResetNonce] = useState<number>(0);
  const [stageBootNonce, setStageBootNonce] = useState<number>(0);
  const [showConsoleBoot, setShowConsoleBoot] = useState<boolean>(true);
  const [chromeIntroPhase, setChromeIntroPhase] = useState<'waiting' | 'entering' | 'done'>(
    'waiting'
  );
  const wasConsoleBootingRef = useRef<boolean>(true);
  const [starsEnabled, setStarsEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(STARFIELD_ENABLED_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [parallaxDirection, setParallaxDirection] = useState<ParallaxStarDirection>(() => {
    try {
      const saved = window.localStorage.getItem(PARALLAX_DIR_KEY);
      return saved === null ? 'warp' : saved === 'horizontal' ? 'horizontal' : 'warp';
    } catch {
      return 'warp';
    }
  });
  const [audioReactiveBg, setAudioReactiveBg] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(AUDIO_REACTIVE_BG_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [crtEnabled, setCrtEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(CRT_ENABLED_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [wobblyWindows, setWobblyWindows] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(WOBBLY_WINDOWS_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [windowDodge, setWindowDodge] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(WINDOW_DODGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [screensaverEnabled, setScreensaverEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(SCREENSAVER_ENABLED_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [screensaverTimeoutSec, setScreensaverTimeoutSec] = useState<ScreensaverTimeoutSec>(() => {
    try {
      const raw = Number(window.localStorage.getItem(SCREENSAVER_TIMEOUT_KEY));
      if (raw === 30 || raw === 60 || raw === 90 || raw === 120 || raw === 180) {
        return raw;
      }
    } catch {
      // ignore storage failure
    }
    return 180;
  });
  const [screensaverMode, setScreensaverMode] = useState<ScreensaverMode>(() => {
    try {
      const raw = window.localStorage.getItem(SCREENSAVER_MODE_KEY);
      if (raw === 'logo' || raw === 'starfield' || raw === 'copper') {
        return raw;
      }
    } catch {
      // ignore storage failure
    }
    return 'starfield';
  });
  const [screensaverActive, setScreensaverActive] = useState<boolean>(false);
  const [stageMode, setStageMode] = useState<StageViewMode>('dev');
  const [supportOpen, setSupportOpen] = useState(false);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [clipboard, setClipboard] = useState<OsClipboardItem | null>(null);
  const [renamingAssetId, setRenamingAssetId] = useState<string | null>(null);
  const [dockRevealTrigger, setDockRevealTrigger] = useState<number>(0);
  const [paintTargetRequest, setPaintTargetRequest] = useState<{
    target: 'sprite' | 'tile' | 'backdrop' | 'cover';
    nonce: number;
  } | null>(null);
  const [paintAssetRequest, setPaintAssetRequest] = useState<{
    asset: ProjectAsset;
    nonce: number;
  } | null>(null);
  const [stageTileSelectRequest, setStageTileSelectRequest] = useState<{
    assetId: string;
    nonce: number;
  } | null>(null);
  const [soundAssetRequest, setSoundAssetRequest] = useState<{
    asset: ProjectAsset;
    nonce: number;
  } | null>(null);
  const [sfxAssetRequest, setSfxAssetRequest] = useState<{
    asset: ProjectAsset;
    nonce: number;
  } | null>(null);
  const [waveEditorRequest, setWaveEditorRequest] = useState<{
    nonce: number;
    asset?: ProjectAsset;
    handoff?: {
      name: string;
      sfxKind: string;
      samples: Float32Array;
      sampleRate: number;
      params?: ProjectAsset['sfxParams'];
      assetId?: string;
    };
    openUpload?: boolean;
  } | null>(null);
  const [fontAssetRequest, setFontAssetRequest] = useState<{
    asset: ProjectAsset;
    nonce: number;
  } | null>(null);
  const [hitboxAssetRequest, setHitboxAssetRequest] = useState<{
    asset: ProjectAsset;
    nonce: number;
  } | null>(null);
  const [codeAssetRequest, setCodeAssetRequest] = useState<{
    asset: ProjectAsset;
    nonce: number;
  } | null>(null);
  const [snippetInsertRequest, setSnippetInsertRequest] = useState<{
    snippet: PulsarBlockSnippetPayload;
    nonce: number;
  } | null>(null);
  const [textAssetRequest, setTextAssetRequest] = useState<{
    asset: ProjectAsset;
    nonce: number;
  } | null>(null);
  const [explorerPathRequest, setExplorerPathRequest] = useState<{
    path: ExplorerPath;
    nonce: number;
  } | null>(null);
  const [storePublishRequestNonce, setStorePublishRequestNonce] = useState(0);
  const [saveToLibraryDraft, setSaveToLibraryDraft] = useState<AssetDraft | null>(null);
  const [pendingOverwriteSave, setPendingOverwriteSave] = useState<{
    draft: AssetDraft;
    existing: LibraryAsset;
    folderId: string;
    folderLabel: string;
  } | null>(null);
  const [previewWallpaperId, setPreviewWallpaperId] = useState<string | null>(null);
  const [desktopDropActive, setDesktopDropActive] = useState(false);

  const [masterVolume, setMasterVolume] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem(MASTER_VOLUME_KEY);
      if (raw !== null) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) return Math.max(0, Math.min(1, parsed));
      }
    } catch {
      // ignore storage failure
    }
    return 0.8;
  });

  const { toasts, showToast, dismissToast } = useToast();
  const cart = useCartridge(showToast);
  const [projectPropsState, setProjectPropsState] = useState<{
    cartridgeId: string;
    props: ProjectProperties;
  }>(() => {
    const localProps = loadProjectProperties(cart.cartridge.id);
    return {
      cartridgeId: cart.cartridge.id,
      props: cart.cartridge.projectConfig
        ? mergeProjectConfigIntoProps(localProps, cart.cartridge.projectConfig)
        : localProps,
    };
  });
  const projectProps = useMemo(() => {
    if (projectPropsState.cartridgeId === cart.cartridge.id) {
      return projectPropsState.props;
    }
    const localProps = loadProjectProperties(cart.cartridge.id);
    return cart.cartridge.projectConfig
      ? mergeProjectConfigIntoProps(localProps, cart.cartridge.projectConfig)
      : localProps;
  }, [projectPropsState, cart.cartridge.id, cart.cartridge.projectConfig]);
  const projectPropsRef = useRef<ProjectProperties>(projectProps);
  projectPropsRef.current = projectProps;

  const desktop = useCloudDesktop({
    cartridge: cart.cartridge,
    projects: cart.projects,
    setCartridge: cart.setCartridge,
    mergeCloudProjects: cart.mergeCloudProjects,
    showToast,
  });
  const displayWallpaperUrl = usePixelatedWallpaperUrl(
    desktop.profile.wallpaper === 'custom-image' ? desktop.profile.customWallpaperUrl : undefined,
    Boolean(desktop.profile.customWallpaperPixelated),
    desktop.profile.customWallpaperPixelWidth
  );
  const stageResolution = useMemo(
    () => ({ width: projectProps.stageWidth, height: projectProps.stageHeight }),
    [projectProps.stageWidth, projectProps.stageHeight]
  );
  const wm = useWindowManager(desktop.allStoreItems, stageResolution, windowDodge);
  const radio = useRadioPlayer(desktop.profile.soundEnabled, showToast, masterVolume);

  // Two-way sync between cartridge.projectConfig (Cloud + .pulsar.json) and local/IndexedDB ProjectProperties
  useEffect(() => {
    let active = true;
    const activeId = cart.cartridge.id;
    const localProps = loadProjectProperties(activeId);
    if (cart.cartridge.projectConfig) {
      const merged = mergeProjectConfigIntoProps(localProps, cart.cartridge.projectConfig);
      saveProjectProperties(activeId, merged);
      projectPropsRef.current = merged;
      setProjectPropsState((prev) =>
        prev.cartridgeId === activeId && JSON.stringify(prev.props) === JSON.stringify(merged)
          ? prev
          : { cartridgeId: activeId, props: merged }
      );
    } else {
      projectPropsRef.current = localProps;
      setProjectPropsState({ cartridgeId: activeId, props: localProps });
      cart.updateProjectConfig(extractProjectConfig(localProps));
    }

    void hydrateProjectPropertiesFromIdb(activeId).then((idbProps) => {
      if (!active || !idbProps) return;
      const base = cart.cartridge.projectConfig
        ? mergeProjectConfigIntoProps(idbProps, cart.cartridge.projectConfig)
        : idbProps;
      // Migrate legacy local-only custom cover into synced projectConfig if not yet set
      if (
        !cart.cartridge.projectConfig?.iconDataUrl &&
        !cart.cartridge.projectConfig?.iconSpriteAssetId &&
        idbProps.iconDataUrl
      ) {
        const withCover = sanitizeProjectProperties({ ...base, iconDataUrl: idbProps.iconDataUrl });
        projectPropsRef.current = withCover;
        setProjectPropsState({ cartridgeId: activeId, props: withCover });
        cart.updateProjectConfig(extractProjectConfig(withCover));
        return;
      }
      projectPropsRef.current = base;
      setProjectPropsState((prev) =>
        prev.cartridgeId === activeId && JSON.stringify(prev.props) === JSON.stringify(base)
          ? prev
          : { cartridgeId: activeId, props: base }
      );
    });
    return () => {
      active = false;
    };
  }, [cart.cartridge.id, cart.cartridge.projectConfig, cart.updateProjectConfig]);

  const handleUpdateProjectProps = useCallback(
    (patch: Partial<ProjectProperties>) => {
      const activeId = cart.cartridge.id;
      const prev = projectPropsRef.current;
      const next = sanitizeProjectProperties({ ...prev, ...patch });
      projectPropsRef.current = next;
      setProjectPropsState({ cartridgeId: activeId, props: next });
      saveProjectProperties(activeId, next);
      const prevCfg = extractProjectConfig(prev);
      const nextCfg = extractProjectConfig(next);
      if (JSON.stringify(prevCfg) !== JSON.stringify(nextCfg)) {
        cart.updateProjectConfig(nextCfg);
      }
    },
    [cart.cartridge.id, cart.updateProjectConfig]
  );

  const handleCaptureStageScreenshot = useCallback(() => {
    const dataUrl = craftBlockRuntime.captureStagePng();
    if (!dataUrl) {
      wm.openApp('craft-stage');
      showToast('Open Stage first to capture a live screenshot.');
      return;
    }
    const prev = projectPropsRef.current;
    if (prev.screenshots.length >= MAX_PROJECT_SCREENSHOTS) {
      showToast(`Maximum ${MAX_PROJECT_SCREENSHOTS} screenshots reached.`);
      return;
    }
    const next = sanitizeProjectProperties({
      ...prev,
      screenshots: [
        ...prev.screenshots,
        {
          id: `shot-${Date.now().toString(36)}`,
          dataUrl,
          label: `Stage ${prev.stageWidth}×${prev.stageHeight}`,
          capturedAtMs: Date.now(),
        },
      ],
    });
    projectPropsRef.current = next;
    setProjectPropsState({ cartridgeId: cart.cartridge.id, props: next });
    saveProjectProperties(cart.cartridge.id, next);
    showToast('Stage screenshot captured.');
  }, [cart.cartridge.id, showToast, wm]);

  const handleClearStage = useCallback(() => {
    craftBlockRuntime.clearStage();
  }, []);

  // Lock CRT & titlebar scanlines to exact 1-device-pixel thickness (no moiré double lines on zoom/DPR)
  useEffect(() => {
    let mq: MediaQueryList | null = null;
    const syncScanlines = () => {
      const dpr = Math.max(0.5, window.devicePixelRatio || 1);
      const root = document.documentElement.style;
      root.setProperty('--scanline-line', `${(1 / dpr).toFixed(6)}px`);
      root.setProperty('--scanline-gap', `${(2 / dpr).toFixed(6)}px`);
      root.setProperty('--scanline-step', `${(3 / dpr).toFixed(6)}px`);
    };
    const watchDpr = () => {
      if (mq) mq.removeEventListener('change', onDprChange);
      mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      mq.addEventListener('change', onDprChange);
    };
    const onDprChange = () => {
      syncScanlines();
      watchDpr();
    };
    syncScanlines();
    watchDpr();
    window.addEventListener('resize', syncScanlines);
    return () => {
      if (mq) mq.removeEventListener('change', onDprChange);
      window.removeEventListener('resize', syncScanlines);
    };
  }, []);

  // Keep master volume synced to soundEngine & localStorage
  useEffect(() => {
    soundEngine.setVolume(masterVolume);
    try {
      window.localStorage.setItem(MASTER_VOLUME_KEY, String(masterVolume));
    } catch {
      // ignore storage failure
    }
  }, [masterVolume]);

  // Keep custom SFX generator & uploaded WAV assets synced to live game playback
  useEffect(() => {
    const overrides: Record<string, { audioDataUrl?: string; sfxParams?: ProjectAsset['sfxParams'] }> = {};
    for (const asset of cart.cartridge.assets ?? []) {
      if (asset.kind === 'sfx' && asset.sfxKind && (asset.audioDataUrl || asset.sfxParams)) {
        overrides[asset.sfxKind] = {
          audioDataUrl: asset.audioDataUrl,
          sfxParams: asset.sfxParams,
        };
      }
    }
    soundEngine.setCustomSfxOverrides(overrides);
  }, [cart.cartridge.assets]);

  // Sync active theme back to lightweight root shell
  useEffect(() => {
    onThemeSync?.(desktop.profile.theme);
  }, [desktop.profile.theme, onThemeSync]);

  // Play crisp VICO 64 Console Boot Chime when entering OS mode (autoplay-safe)
  const hasPlayedInitialChimeRef = useRef(false);
  useEffect(() => {
    if (!hasPlayedInitialChimeRef.current) {
      hasPlayedInitialChimeRef.current = true;
      if (desktop.profile.soundEnabled) {
        soundEngine.playConsoleBootChime();
      }
    }
    // Only triggers on entering OS view
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Orchestrate juicy staggered entrance of Top Bar -> Taskbar -> Left Sidebar once boot splash ends
  useEffect(() => {
    if (showConsoleBoot) {
      wasConsoleBootingRef.current = true;
      setChromeIntroPhase('waiting');
      return;
    }
    if (wasConsoleBootingRef.current) {
      wasConsoleBootingRef.current = false;
      setChromeIntroPhase('entering');
      const settleTimer = window.setTimeout(() => {
        setChromeIntroPhase('done');
      }, 1840);
      return () => window.clearTimeout(settleTimer);
    }
  }, [showConsoleBoot]);

  const handleChangeMasterVolume = useCallback(
    (nextVol: number) => {
      const clamped = Math.max(0, Math.min(1, nextVol));
      setMasterVolume(clamped);
      if (clamped > 0 && !desktop.profile.soundEnabled) {
        desktop.toggleSound();
      }
    },
    [desktop]
  );

  // Sync active OS visual theme onto the document root synchronously before paint
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', desktop.profile.theme);
    root.setAttribute('data-ui-font', desktop.profile.uiFont ?? 'crisp');
    root.classList.toggle(
      'dark',
      desktop.profile.theme === 'dark-neumorph' ||
        desktop.profile.theme === 'hybrid-dark' ||
        desktop.profile.theme === 'graphite-dark' ||
        desktop.profile.theme === 'nord-frost'
    );
  }, [desktop.profile.theme, desktop.profile.uiFont]);

  const selectedIconSet = useMemo(() => new Set<string>(selectedIconIds), [selectedIconIds]);

  const pinnedDesktopSet = useMemo(
    () => new Set<string>(desktop.profile.pinnedDesktopIds),
    [desktop.profile.pinnedDesktopIds]
  );

  const desktopFolders = useMemo(
    () =>
      desktop.profile.folders.filter((f) =>
        isSystemAssetFolderId(f.id)
          ? pinnedDesktopSet.has(f.id)
          : (f.parentPath ?? '/desktop') === '/desktop'
      ),
    [desktop.profile.folders, pinnedDesktopSet]
  );

  const itemsInsideDesktopFolders = useMemo(
    () => new Set<string>(desktopFolders.flatMap((f) => f.itemIds)),
    [desktopFolders]
  );

  const allDesktopShortcuts = useMemo<DesktopShortcut[]>(() => {
    const projectShortcuts: DesktopShortcut[] = cart.projects.map((proj) => {
      const isActive = proj.id === cart.cartridge.id;
      return {
        id: proj.id as AppId,
        label: proj.title,
        subtitle: isActive
          ? `ACTIVE · ${proj.spriteSize}×${proj.spriteSize}`
          : `Project · ${proj.spriteSize}×${proj.spriteSize}`,
        iconKey: 'stage',
        isProjectDisk: true,
        cartridgeColor: proj.projectConfig?.cartridgeColor,
        coverDataUrl: resolveProjectDiskCoverUrl(
          proj,
          isActive ? projectProps.iconDataUrl : undefined,
          isActive ? projectProps.iconSpriteAssetId : undefined
        ),
      };
    });
    return [...desktop.desktopShortcuts, ...projectShortcuts];
  }, [
    desktop.desktopShortcuts,
    cart.projects,
    cart.cartridge.id,
    projectProps.iconDataUrl,
    projectProps.iconSpriteAssetId,
  ]);

  const visibleDesktopShortcuts = useMemo(
    () =>
      allDesktopShortcuts.filter(
        (sc) =>
          (sc.id === 'craft-system' || pinnedDesktopSet.has(sc.id)) &&
          !itemsInsideDesktopFolders.has(sc.id)
      ),
    [allDesktopShortcuts, pinnedDesktopSet, itemsInsideDesktopFolders]
  );

  const openFolders = useMemo(
    () =>
      openFolderIds
        .map((id) => desktop.profile.folders.find((f) => f.id === id))
        .filter((f): f is DesktopFolder => Boolean(f)),
    [desktop.profile.folders, openFolderIds]
  );

  const folderItemCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const f of desktop.profile.folders) {
      counts[f.id] = f.itemIds.length;
    }
    for (const f of desktop.profile.folders) {
      if (f.parentPath?.startsWith('/folders/')) {
        const pid = f.parentPath.slice('/folders/'.length);
        if (pid in counts) counts[pid] += 1;
      }
    }
    for (const asset of desktop.libraryAssets) {
      if (asset.folderId && asset.folderId in counts) {
        counts[asset.folderId] += 1;
      }
    }
    return counts;
  }, [desktop.profile.folders, desktop.libraryAssets]);

  useEffect(() => {
    const el = desktopRef.current;
    if (!el) return;
    const syncBounds = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setDesktopBounds({ w: rect.width, h: rect.height });
      }
    };
    syncBounds();
    const ro = new ResizeObserver(syncBounds);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const getDesktopItemPosition = useCallback(
    (id: string, fallbackIndex: number): ShortcutPosition => {
      const stored = desktop.profile.shortcutPositions[id] ?? { x: 16, y: 16 + fallbackIndex * 96 };
      if (desktopBounds && desktopBounds.w > 120 && desktopBounds.h > 120) {
        return {
          x: Math.max(16, Math.min(Math.round(desktopBounds.w - DESKTOP_ICON_BOX_W - 16), stored.x)),
          y: Math.max(16, Math.min(Math.round(desktopBounds.h - DESKTOP_ICON_BOX_H - 16), stored.y)),
        };
      }
      return stored;
    },
    [desktop.profile.shortcutPositions, desktopBounds]
  );

  const desktopLibraryAssets = useMemo(
    () => desktop.libraryAssets.filter((a) => a.folderId === DESKTOP_ASSET_FOLDER_ID),
    [desktop.libraryAssets]
  );

  const libraryAssetIdSet = useMemo(
    () => new Set(desktop.libraryAssets.map((a) => a.id)),
    [desktop.libraryAssets]
  );

  const visibleDesktopItemIds = useMemo(
    () => [
      ...visibleDesktopShortcuts.map((sc) => sc.id as string),
      ...desktopFolders.map((f) => f.id),
      ...desktopLibraryAssets.map((a) => a.id),
    ],
    [visibleDesktopShortcuts, desktopFolders, desktopLibraryAssets]
  );

  const { dockedShortcuts, freeShortcuts, dockedFolders, freeFolders } = useMemo(() => {
    const vh =
      desktopBounds?.h ??
      (typeof window !== 'undefined' ? Math.max(480, window.innerHeight - 80) : 820);
    const leftRowsPerCol = Math.max(4, Math.floor((vh - 32) / 88));

    const shortcutEntries = visibleDesktopShortcuts.map((shortcut, idx) => ({
      shortcut,
      position: getDesktopItemPosition(shortcut.id, idx),
    }));
    const folderEntries = desktopFolders.map((folder, idx) => ({
      folder,
      position: getDesktopItemPosition(folder.id, visibleDesktopShortcuts.length + idx),
    }));

    const allPositions = [
      ...shortcutEntries.map((e) => e.position),
      ...folderEntries.map((e) => e.position),
    ];

    // Determine how many canonical sidebar columns are filled (col 0 always docks; col N docks only if col N-1 is full)
    let dockedCols = 1;
    for (let col = 0; col < 3; col += 1) {
      const colX = 16 + col * 112;
      const countInCol = allPositions.filter((pos) =>
        col === 0 ? pos.x <= 64 : Math.abs(pos.x - colX) <= 16
      ).length;
      if (countInCol >= leftRowsPerCol) {
        dockedCols = col + 2;
      } else {
        break;
      }
    }

    const isDockedPos = (pos: ShortcutPosition): boolean => {
      if (pos.x <= 64) return true;
      for (let col = 1; col < dockedCols; col += 1) {
        const colX = 16 + col * 112;
        if (Math.abs(pos.x - colX) <= 16) return true;
      }
      return false;
    };

    const dShortcuts: Array<{ shortcut: DesktopShortcut; position: ShortcutPosition }> = [];
    const fShortcuts: Array<{ shortcut: DesktopShortcut; position: ShortcutPosition }> = [];
    for (const entry of shortcutEntries) {
      if (isDockedPos(entry.position)) dShortcuts.push(entry);
      else fShortcuts.push(entry);
    }

    const dFolders: Array<{ folder: DesktopFolder; position: ShortcutPosition }> = [];
    const fFolders: Array<{ folder: DesktopFolder; position: ShortcutPosition }> = [];
    for (const entry of folderEntries) {
      if (isDockedPos(entry.position)) dFolders.push(entry);
      else fFolders.push(entry);
    }

    return {
      dockedShortcuts: dShortcuts,
      freeShortcuts: fShortcuts,
      dockedFolders: dFolders,
      freeFolders: fFolders,
    };
  }, [visibleDesktopShortcuts, desktopFolders, getDesktopItemPosition, desktopBounds]);

  const dockedIdSet = useMemo(() => {
    const set = new Set<string>();
    for (const s of dockedShortcuts) set.add(s.shortcut.id);
    for (const f of dockedFolders) set.add(f.folder.id);
    return set;
  }, [dockedShortcuts, dockedFolders]);

  const isTrashOpen = wm.windows.some(
    (w) => w.id === 'craft-trash' && w.isOpen && !w.isMinimized
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedIconIds([]);
        setContextMenu(null);
        setRenamingFolderId(null);
        setRenamingAssetId(null);
        setOpenFolderIds([]);
        setPendingFolder(null);
        setSaveToLibraryDraft(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleResetLayout = useCallback(() => {
    desktop.resetShortcutPositions();
    wm.resetWindows();
    setSelectedIconIds([]);
    showToast('Desktop icons and windows arranged.');
  }, [desktop, wm, showToast]);

  const handleClearLocalCache = useCallback(() => {
    desktop.clearLocalProfile();
    cart.resetCartridge();
    wm.resetWindows();
    setStarsEnabled(true);
    setParallaxDirection('warp');
    setAudioReactiveBg(true);
    setCrtEnabled(true);
    setWobblyWindows(true);
    setScreensaverEnabled(true);
    setScreensaverTimeoutSec(180);
    setScreensaverMode('starfield');
    setStageMode('dev');
    try {
      window.localStorage.removeItem(STARFIELD_ENABLED_KEY);
      window.localStorage.removeItem(PARALLAX_DIR_KEY);
      window.localStorage.removeItem(AUDIO_REACTIVE_BG_KEY);
      window.localStorage.removeItem(CRT_ENABLED_KEY);
      window.localStorage.removeItem(WOBBLY_WINDOWS_KEY);
      window.localStorage.removeItem(SCREENSAVER_ENABLED_KEY);
      window.localStorage.removeItem(SCREENSAVER_TIMEOUT_KEY);
      window.localStorage.removeItem(SCREENSAVER_MODE_KEY);
      window.localStorage.removeItem(STAGE_MODE_KEY);
    } catch {
      // Ignore storage quota errors
    }
    setSelectedIconIds([]);
    closeAllFolderWindows();
    showToast('Local guest cache reset to defaults.');
  }, [desktop, cart, wm, closeAllFolderWindows, showToast]);

  const handleRemoveStoreTool = useCallback(
    (toolId: string) => {
      desktop.removeStoreTool(toolId, dockedIdSet.has(toolId) ? 'sidebar' : 'desktop');
      setSelectedIconIds((prev) => prev.filter((id) => id !== toolId));
    },
    [desktop, dockedIdSet]
  );

  const handleTogglePinDesktop = useCallback(
    (appId: AppId, sourceHint?: 'sidebar' | 'desktop') => {
      const wasPinned = desktop.profile.pinnedDesktopIds.includes(appId);
      const hint = sourceHint ?? (dockedIdSet.has(appId) ? 'sidebar' : 'desktop');
      desktop.togglePinDesktop(appId, wasPinned ? hint : 'sidebar');
      if (!wasPinned && appId !== 'craft-system') {
        setDockRevealTrigger((n) => n + 1);
      }
    },
    [desktop, dockedIdSet]
  );

  const handleMoveCartridgeToTrash = useCallback(
    (cartridgeId: string) => {
      if (isProtectedSystemApp(cartridgeId)) {
        showToast('System tools cannot be deleted.');
        return;
      }
      desktop.moveCartridgeToTrash(cartridgeId);
      wm.closeWindow(cartridgeId);
      setSelectedIconIds((prev) => prev.filter((id) => id !== cartridgeId));
    },
    [desktop, wm, showToast]
  );

  const closeContextMenu = useCallback(() => setContextMenu(null), []);

  const dnd = useDesktopDragDrop({
    desktopRef,
    visibleDesktopItemIds,
    visibleDesktopShortcutsCount: visibleDesktopShortcuts.length,
    desktopFolders,
    selectedIconIds,
    selectedIconSet,
    gridSnap: desktop.profile.gridSnap,
    openFolderId,
    getDesktopItemPosition,
    setSelectedIconIds,
    setOpenFolderId: (next) => {
      if (next === null) closeAllFolderWindows();
      else if (typeof next === 'string') openFolderWindow(next);
    },
    setRenamingFolderId,
    closeContextMenu,
    moveShortcuts: desktop.moveShortcuts,
    moveItemsToFolder: desktop.moveItemsToFolder,
    moveFolderToPath: desktop.moveFolderToPath,
    isDockedInSidebar: (id) => dockedIdSet.has(id),
    onArrangeSidebar: desktop.arrangeSidebarPositions,
    libraryAssetIdSet,
    onMoveLibraryAssetToFolder: desktop.moveLibraryAsset,
    onDeleteLibraryAsset: desktop.deleteLibraryAsset,
    onDropItemsOnExplorerPath: (targetPath, itemIds, sourceById) => {
      const folderIds = itemIds.filter((id) => id.startsWith('folder-'));
      const systemFolderIds = itemIds.filter((id) => isSystemAssetFolderId(id));
      const libIds = itemIds.filter((id) => libraryAssetIdSet.has(id));
      const nonFolderIds = itemIds.filter(
        (id) =>
          !id.startsWith('folder-') &&
          !isSystemAssetFolderId(id) &&
          !libraryAssetIdSet.has(id) &&
          id !== 'craft-system' &&
          id !== 'craft-trash'
      );

      if (targetPath !== '/desktop') {
        for (const sid of systemFolderIds) {
          if (desktop.profile.pinnedDesktopIds.includes(sid)) {
            desktop.togglePinDesktop(sid as AppId, 'desktop');
          }
        }
      }

      if (targetPath.startsWith('/folders/')) {
        const targetFolderId = targetPath.slice('/folders/'.length);
        if (nonFolderIds.length > 0) {
          desktop.moveItemsToFolder(targetFolderId, nonFolderIds);
        }
        for (const aid of libIds) {
          desktop.moveLibraryAsset(aid, targetFolderId);
        }
        for (const fid of folderIds) {
          if (fid !== targetFolderId) {
            desktop.moveFolderToPath(fid, targetPath);
          }
        }
        return;
      }

      for (const fid of folderIds) {
        desktop.moveFolderToPath(fid, targetPath);
      }
      if (targetPath === '/cartridges') {
        for (const aid of libIds) {
          desktop.moveLibraryAsset(aid, undefined);
        }
      } else if (targetPath === '/desktop') {
        for (const aid of libIds) {
          desktop.moveLibraryAsset(aid, DESKTOP_ASSET_FOLDER_ID);
        }
      }

      if (
        nonFolderIds.length > 0 &&
        (targetPath === '/cartridges' || targetPath === '/system' || targetPath === '/system/tools')
      ) {
        for (const id of nonFolderIds) {
          if (desktop.profile.pinnedDesktopIds.includes(id)) {
            desktop.togglePinDesktop(id as AppId, sourceById[id] ?? 'desktop');
          }
        }
      }
    },
    deleteFolder: desktop.deleteFolder,
    moveCartridgeToTrash: handleMoveCartridgeToTrash,
    isProtectedApp: isProtectedSystemApp,
    isSystemFolder: isSystemAssetFolderId,
    onUnpinFolderShortcut: (folderId) => {
      if (desktop.profile.pinnedDesktopIds.includes(folderId)) {
        desktop.togglePinDesktop(folderId as AppId, 'desktop');
      }
    },
    showToast,
  });

  const routeToolTarget = useCallback(
    (id: AppId) => {
      wm.openApp(id);
    },
    [wm]
  );

  const handlePublishProjectToStore = useCallback(() => {
    wm.openApp('craft-publish');
  }, [wm]);

  const handleChangeStageMode = useCallback((mode: StageViewMode) => {
    setStageMode(mode);
    if (mode === 'play') {
      setIsStagePlaying(true);
    }
  }, []);

  const handleLoadCartridgeSnapshot = useCallback(
    (
      snapshot: StoreCartridgeSnapshot,
      openInPaint = false,
      forcedStageMode?: StageViewMode
    ) => {
      cart.loadCartridgeSnapshot(snapshot);
      routeToolTarget('craft-stage');
      if (openInPaint) {
        handleChangeStageMode(resolveStageModeForAction('cartridge-remix'));
        const target: 'sprite' | 'backdrop' =
          snapshot.backdrop && snapshot.backdrop.layers.length > 0 ? 'backdrop' : 'sprite';
        setPaintTargetRequest({ target, nonce: Date.now() });
        routeToolTarget('craft-paint');
        const layerCount =
          target === 'backdrop'
            ? snapshot.backdrop?.layers.length ?? 1
            : snapshot.spriteLayers?.length ?? 1;
        showToast(
          `Remixing "${snapshot.title}" in Paint (${layerCount} editable ${layerCount === 1 ? 'layer' : 'layers'}).`
        );
      } else {
        const nextMode = forcedStageMode ?? resolveStageModeForAction('cartridge-play');
        handleChangeStageMode(nextMode);
        setIsStagePlaying(true);
        setStageBootNonce((n) => n + 1);
        showToast(
          nextMode === 'dev'
            ? `Loaded "${snapshot.title}" in DEV Mode.`
            : `Loaded "${snapshot.title}" into PULSAR Stage.`
        );
      }
    },
    [cart, handleChangeStageMode, routeToolTarget, showToast]
  );

  const handleEditStoreDiskInDevMode = useCallback(
    async (itemId: string) => {
      const item = desktop.allStoreItems.find((i) => i.id === itemId);
      if (!item) return;
      wm.triggerFddActivity();
      const resolved =
        item.cartridgeSnapshot || !item.diskUrl
          ? item
          : await desktop.resolveStoreItemSnapshot(item);
      const snapshot: StoreCartridgeSnapshot = resolved.cartridgeSnapshot ?? {
        title: item.title,
        spriteSize: 16,
        spritePixels: new Array<number>(256).fill(-1),
        stageConfig: {
          bgColorIndex: 0,
          copperEnabled: false,
          spriteSpeed: 4,
          bounceEnabled: false,
          ehbShadows: false,
        },
      };
      handleLoadCartridgeSnapshot(snapshot, false, resolveStageModeForAction('edit-disk'));
    },
    [desktop, wm, handleLoadCartridgeSnapshot]
  );

  const handleRemixStoreItem = useCallback(
    async (item: StoreCatalogItem) => {
      const resolved =
        item.cartridgeSnapshot || !item.diskUrl
          ? item
          : await desktop.resolveStoreItemSnapshot(item);
      if (!resolved.cartridgeSnapshot) {
        showToast(`Could not load "${item.title}" project data.`);
        return;
      }
      handleLoadCartridgeSnapshot(resolved.cartridgeSnapshot, true);
    },
    [desktop, handleLoadCartridgeSnapshot, showToast]
  );

  const handleApplyAssetToStage = useCallback(
    (asset: ProjectAsset) => {
      cart.applyAssetToStage(asset);
      if (asset.kind === 'tile') {
        handleChangeStageMode(resolveStageModeForAction('tile-edit'));
        setStageTileSelectRequest({ assetId: asset.id, nonce: Date.now() });
        setIsStagePlaying(false);
      }
      if (
        asset.kind === 'sprite' ||
        asset.kind === 'tile' ||
        asset.kind === 'backdrop' ||
        asset.kind === 'code' ||
        asset.kind === 'font'
      ) {
        routeToolTarget('craft-stage');
      }
    },
    [cart, handleChangeStageMode, routeToolTarget]
  );

  const handleDropAssetIdToStage = useCallback(
    (assetId: string) => {
      const found = (cart.cartridge.assets ?? []).find((a) => a.id === assetId);
      if (!found) return;
      cart.applyAssetToStage(found);
      if (found.kind === 'tile') {
        handleChangeStageMode(resolveStageModeForAction('tile-edit'));
        setIsStagePlaying(false);
      }
    },
    [cart, handleChangeStageMode]
  );

  const handleCreateAssetInPaint = useCallback(
    (kind: 'sprite' | 'tile' | 'backdrop' | 'cover') => {
      setPaintTargetRequest({ target: kind, nonce: Date.now() });
      routeToolTarget('craft-paint');
    },
    [routeToolTarget]
  );

  const handleSendTileToStage = useCallback(
    (assetId: string) => {
      setStageTileSelectRequest({ assetId, nonce: Date.now() });
      routeToolTarget('craft-map');
    },
    [routeToolTarget]
  );

  const handleEditAssetInTool = useCallback(
    (asset: ProjectAsset) => {
      const nonce = Date.now();
      if (asset.kind === 'sprite' || asset.kind === 'tile' || asset.kind === 'backdrop') {
        setPaintAssetRequest({ asset, nonce });
        routeToolTarget('craft-paint');
      } else if (asset.kind === 'music') {
        setSoundAssetRequest({ asset, nonce });
        routeToolTarget('craft-sound');
      } else if (asset.kind === 'sample') {
        setWaveEditorRequest({ asset, nonce });
        routeToolTarget('craft-wave');
      } else if (asset.kind === 'sfx') {
        if (asset.audioDataUrl && !asset.sfxParams) {
          setWaveEditorRequest({ asset, nonce });
          routeToolTarget('craft-wave');
        } else {
          setSfxAssetRequest({ asset, nonce });
          routeToolTarget('craft-sfx');
        }
      } else if (asset.kind === 'font') {
        setFontAssetRequest({ asset, nonce });
        routeToolTarget('craft-fonts');
      } else if (asset.kind === 'code') {
        if (asset.stageConfig) {
          cart.updateStageConfig(asset.stageConfig);
        }
        setCodeAssetRequest({ asset, nonce });
        routeToolTarget('craft-blocks');
      } else if (asset.kind === 'text') {
        setTextAssetRequest({ asset, nonce });
        routeToolTarget('craft-text');
      }
    },
    [cart, routeToolTarget]
  );

  const handleEditAssetHitbox = useCallback(
    (asset: ProjectAsset) => {
      if (asset.kind !== 'sprite' && asset.kind !== 'tile') return;
      setHitboxAssetRequest({ asset, nonce: Date.now() });
      routeToolTarget('craft-hitbox');
    },
    [routeToolTarget]
  );

  const handleDropLibraryPayloadToFolder = useCallback(
    (payload: LibraryDragPayload, folderId: string) => {
      if (payload.source === 'library') {
        desktop.moveLibraryAsset(payload.libraryAssetId || payload.asset.id, folderId);
        return;
      }
      const saved = desktop.upsertLibraryAsset({
        ...payload.asset,
        id: undefined,
        folderId,
      });
      if (saved) {
        const folderName =
          desktop.profile.folders.find((f) => f.id === folderId)?.name ?? 'Folder';
        showToast(`Saved "${saved.name}" into "${folderName}" (PULSAR Library).`);
      }
    },
    [desktop, showToast]
  );

  const handleImportExternalFilesToFolder = useCallback(
    async (files: FileList, folderId?: string) => {
      if (folderId === SYSTEM_ASSETS_WALLPAPER_ID) {
        let importedCount = 0;
        let lastUrl: string | undefined;
        let lastName = '';
        for (const file of Array.from(files)) {
          if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) continue;
          const rawUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
            reader.onerror = () => resolve('');
            reader.readAsDataURL(file);
          });
          const safeUrl = sanitizeWallpaperImageUrl(rawUrl);
          if (!safeUrl) {
            showToast(
              rawUrl.length > MAX_WALLPAPER_IMAGE_DATA_URL_LEN
                ? `"${file.name}" is too large for a wallpaper (max ~1.8 MB).`
                : `Could not read "${file.name}".`
            );
            continue;
          }
          const cleanName = file.name.replace(/\.[^.]+$/, '').trim().slice(0, 42) || 'Wallpaper';
          const saved = desktop.upsertLibraryAsset({
            kind: 'backdrop',
            name: cleanName,
            folderId: SYSTEM_ASSETS_WALLPAPER_ID,
            imageDataUrl: safeUrl,
          });
          if (saved) {
            importedCount += 1;
            lastUrl = safeUrl;
            lastName = saved.name;
          }
        }
        if (importedCount > 0) {
          showToast(
            importedCount === 1
              ? `Imported wallpaper "${lastName}". Right-click → Set as Wallpaper.`
              : `Imported ${importedCount} wallpapers into "Wallpaper".`
          );
          if (importedCount === 1 && lastUrl && desktop.profile.wallpaper === 'custom-image' && !desktop.profile.customWallpaperUrl) {
            desktop.updateCustomWallpaper({ url: lastUrl, activate: true });
          }
        } else {
          showToast('No supported PNG/JPG/WebP/GIF wallpaper files detected.');
        }
        return;
      }

      const { importExternalFilesToAssets } = await import('./lib/libraryImport');
      const drafts = await importExternalFilesToAssets(files);
      if (drafts.length === 0) {
        showToast('No supported PNG/JPG/TXT/JSON files detected.');
        return;
      }
      let importedCount = 0;
      for (const draft of drafts) {
        const saved = desktop.upsertLibraryAsset({ ...draft, folderId });
        if (saved) importedCount += 1;
      }
      const targetName = folderId
        ? desktop.profile.folders.find((f) => f.id === folderId)?.name ?? 'Folder'
        : 'DISKS';
      if (importedCount > 0) {
        showToast(
          `Imported ${importedCount} ${importedCount === 1 ? 'file' : 'files'} into "${targetName}".`
        );
      }
    },
    [desktop, showToast]
  );

  const wallpaperLibraryList = useMemo(
    () => desktop.libraryAssets.filter((a) => isWallpaperLibraryAsset(a)),
    [desktop.libraryAssets]
  );

  const previewWallpaperAsset = useMemo(
    () => (previewWallpaperId ? desktop.libraryAssets.find((a) => a.id === previewWallpaperId) ?? null : null),
    [previewWallpaperId, desktop.libraryAssets]
  );

  const handlePreviewLibraryWallpaper = useCallback((libAsset: LibraryAsset) => {
    setPreviewWallpaperId(libAsset.id);
  }, []);

  const handleSetLibraryAssetAsWallpaper = useCallback(
    (libAsset: LibraryAsset) => {
      const fullUrl = libAsset.imageDataUrl ?? renderSpriteAssetCoverUrl(libAsset, 0);
      if (!fullUrl) {
        showToast(`"${libAsset.name}" does not contain a usable wallpaper image.`);
        return;
      }
      desktop.updateCustomWallpaper({
        url: fullUrl,
        activate: true,
        pixelated: Boolean(libAsset.layers && !libAsset.imageDataUrl),
      });
      showToast(`Set "${libAsset.name}" as desktop wallpaper.`);
    },
    [desktop, showToast]
  );

  const handleUseLibraryAssetInProject = useCallback(
    (libAsset: LibraryAsset) => {
      if (isWallpaperLibraryAsset(libAsset)) {
        showToast('Wallpapers cannot be copied to project Assets (wrong resolution).');
        return;
      }
      const saved = cart.upsertAsset({ ...libAsset, id: undefined });
      if (saved) {
        showToast(`Added "${saved.name}" to "${cart.cartridge.title}" Assets.`);
      }
    },
    [cart, showToast]
  );

  const handleEditLibraryAssetInTool = useCallback(
    (libAsset: LibraryAsset) => {
      if (isWallpaperLibraryAsset(libAsset)) {
        showToast('Wallpapers cannot be opened in Paint.');
        return;
      }
      const saved = cart.upsertAsset({ ...libAsset, id: undefined });
      if (saved) {
        handleEditAssetInTool(saved);
      }
    },
    [cart, handleEditAssetInTool, showToast]
  );

  const handleImportAndApplyLibraryAssetToStage = useCallback(
    (draft: AssetDraft) => {
      if (draft.imageDataUrl) {
        showToast('Wallpapers cannot be added to Stage.');
        return;
      }
      const saved = cart.upsertAsset({ ...draft, id: undefined });
      if (saved) {
        handleApplyAssetToStage(saved);
      }
    },
    [cart, handleApplyAssetToStage, showToast]
  );

  const handleSaveToLibraryConfirm = useCallback(
    (name: string, folderId?: string) => {
      if (!saveToLibraryDraft) return;
      const saved = desktop.upsertLibraryAsset({
        ...saveToLibraryDraft,
        id: undefined,
        name,
        folderId,
      });
      setSaveToLibraryDraft(null);
      if (saved) {
        const folderName = folderId
          ? desktop.profile.folders.find((f) => f.id === folderId)?.name ?? 'Folder'
          : 'DISKS';
        showToast(`Saved "${saved.name}" to PULSAR (${folderName}).`);
      }
    },
    [saveToLibraryDraft, desktop, showToast]
  );

  const handleSaveAssetToExplorerLibrary = useCallback(
    (draft: AssetDraft, options?: { folderId?: string; forceCopy?: boolean }) => {
      const target = getSystemAssetFolderForKind(draft.kind);
      const folderId = options?.folderId ?? target.folderId;
      const folderLabel = target.label;
      if (options?.forceCopy) {
        const copyName = buildUniqueCopyName(desktop.libraryAssets, draft.kind, draft.name, folderId);
        const saved = desktop.upsertLibraryAsset({
          ...draft,
          id: undefined,
          name: copyName,
          folderId,
        });
        if (saved) {
          showToast(`Saved copy "${saved.name}" to Explorer (${folderLabel}).`);
        }
        return saved;
      }
      const existing = findMatchingLibraryAsset(
        desktop.libraryAssets,
        draft.kind,
        draft.name,
        folderId
      );
      if (existing) {
        if (desktop.profile.confirmAssetOverwrite !== false) {
          setPendingOverwriteSave({ draft, existing, folderId, folderLabel });
          return null;
        }
        const saved = desktop.upsertLibraryAsset({
          ...draft,
          id: existing.id,
          name: existing.name,
          folderId,
        });
        if (saved) {
          showToast(`Overwrote "${saved.name}" in Explorer (${folderLabel}).`);
        }
        return saved;
      }
      const saved = desktop.upsertLibraryAsset({
        ...draft,
        id: undefined,
        folderId,
      });
      if (saved) {
        showToast(`Saved "${saved.name}" to Explorer (${folderLabel}).`);
      }
      return saved;
    },
    [desktop, showToast]
  );

  const handleCreateInlineLibraryFolder = useCallback(
    (name: string, parentPath: ExplorerPath, color: FolderColor = 'yellow') => {
      const created = desktop.createFolder(name, { x: 144, y: 80 }, [], color, parentPath);
      if (created) {
        showToast(`Created folder "${created.name}".`);
      }
      return created;
    },
    [desktop, showToast]
  );

  const resolveFolderLocationLabel = useCallback(
    (targetPath: ExplorerPath): string => {
      if (targetPath === '/') return 'PULSAR';
      if (targetPath === '/system') return 'PULSAR / SYSTEM';
      if (targetPath === '/system/tools') return 'PULSAR / SYSTEM / TOOLS';
      if (targetPath === '/cartridges') return 'PULSAR / DISKS';
      if (targetPath === '/trash') return 'PULSAR / TRASH';
      if (targetPath === '/desktop') return 'Desktop';
      if (!targetPath.startsWith('/folders/')) return targetPath;

      const names: string[] = [];
      let cursor: string = targetPath;
      const visited = new Set<string>();
      while (cursor.startsWith('/folders/')) {
        const fid: string = cursor.slice('/folders/'.length);
        if (visited.has(fid)) break;
        visited.add(fid);
        const found: DesktopFolder | undefined = desktop.profile.folders.find((f) => f.id === fid);
        if (!found) return 'PULSAR / DISKS';
        names.unshift(found.name);
        cursor = found.parentPath ?? '/desktop';
      }
      const base =
        cursor === '/system'
          ? 'PULSAR / SYSTEM'
          : cursor === '/system/tools'
            ? 'PULSAR / SYSTEM / TOOLS'
            : cursor === '/cartridges'
              ? 'PULSAR / DISKS'
              : cursor === '/desktop'
                ? 'Desktop'
                : 'PULSAR';
      return `${base} / ${names.join(' / ')}`;
    },
    [desktop.profile.folders]
  );

  const requestCreateFolderAt = useCallback(
    (
      clientX: number,
      clientY: number,
      initialItemIds: string[] = [],
      parentPath: ExplorerPath = '/desktop'
    ) => {
      const rect = desktopRef.current?.getBoundingClientRect();
      const rawX = rect ? clientX - rect.left - DESKTOP_ICON_BOX_W / 2 : 128;
      const rawY = rect ? clientY - rect.top - DESKTOP_ICON_BOX_H / 2 : 16;
      const desktopW = rect ? rect.width : window.innerWidth;
      const desktopH = rect ? rect.height : window.innerHeight - 80;
      const maxX = Math.max(16, desktopW - DESKTOP_ICON_BOX_W - 16);
      const maxY = Math.max(16, desktopH - DESKTOP_ICON_BOX_H - 16);
      const clampedPos = {
        x: Math.max(16, Math.min(maxX, rawX)),
        y: Math.max(16, Math.min(maxY, rawY)),
      };
      setPendingFolder({
        pos:
          parentPath === '/desktop' && desktop.profile.gridSnap
            ? snapPosToTileGrid(clampedPos, desktopW, desktopH)
            : clampedPos,
        initialItemIds: initialItemIds.filter(
          (id) =>
            !id.startsWith('folder-') &&
            !isSystemAssetFolderId(id) &&
            id !== 'craft-system' &&
            id !== 'craft-trash'
        ),
        parentPath,
        locationLabel: resolveFolderLocationLabel(parentPath),
      });
    },
    [resolveFolderLocationLabel, desktop.profile.gridSnap]
  );

  const handleConfirmCreateFolder = useCallback(
    (
      folderName: string,
      color: FolderColor,
      subfolders?: Array<{ name: string; color?: FolderColor }>
    ) => {
      if (!pendingFolder) return;
      const created =
        subfolders && subfolders.length > 0
          ? desktop.createFolderTree(
              folderName,
              subfolders,
              pendingFolder.pos,
              pendingFolder.initialItemIds,
              color,
              pendingFolder.parentPath
            )
          : desktop.createFolder(
              folderName,
              pendingFolder.pos,
              pendingFolder.initialItemIds,
              color,
              pendingFolder.parentPath
            );
      const createdLocation = pendingFolder.locationLabel;
      const isDesktopTarget = pendingFolder.parentPath === '/desktop';
      setPendingFolder(null);
      if (created) {
        if (isDesktopTarget) {
          setSelectedIconIds([created.id]);
        }
        const suffix =
          subfolders && subfolders.length > 0 ? ` + ${subfolders.length} subfolders` : '';
        showToast(
          desktop.localDriveState.status === 'connected'
            ? `Folder "${created.name}"${suffix} created in ${createdLocation} (DH0: Sync).`
            : `Folder "${created.name}"${suffix} created in ${createdLocation}.`
        );
      }
    },
    [pendingFolder, desktop, showToast]
  );

  const isStageOpen = wm.windows.some(
    (w) => w.id === 'craft-stage' && w.isOpen && !w.isMinimized
  );

  const handlePlayStage = useCallback(() => {
    const shouldBoot = !isStageOpen || !isStagePlaying;
    routeToolTarget('craft-stage');
    wm.triggerFddActivity();
    setIsStagePlaying(true);
    if (shouldBoot) {
      setStageBootNonce((n) => n + 1);
    }
  }, [isStageOpen, isStagePlaying, routeToolTarget, wm]);

  const handleTogglePauseStage = useCallback(() => {
    setIsStagePlaying((prev) => !prev);
  }, []);

  const handleResetStage = useCallback(() => {
    routeToolTarget('craft-stage');
    wm.triggerFddActivity();
    setIsStagePlaying(true);
    setStageResetNonce((n) => n + 1);
  }, [routeToolTarget, wm]);

  const handleLoadStarterDemo = useCallback(() => {
    wm.triggerFddActivity();
    handleChangeStageMode(resolveStageModeForAction('starter-demo'));
    setIsStagePlaying(true);
    void import('./lib/starterDemo').then(({ createStarterPlatformerSnapshot }) => {
      handleLoadCartridgeSnapshot(createStarterPlatformerSnapshot(), false);
    });
  }, [handleChangeStageMode, handleLoadCartridgeSnapshot, wm]);

  const handleLaunchProjectFromExplorer = useCallback(
    (projectId?: string) => {
      wm.triggerFddActivity();
      const switched = Boolean(projectId && projectId !== cart.cartridge.id);
      if (switched && projectId) {
        cart.switchProject(projectId);
      }
      handleChangeStageMode(resolveStageModeForAction('explorer-launch'));
      setIsStagePlaying(true);
      routeToolTarget('craft-stage');
      if (!switched) {
        if (isStageOpen) {
          setStageResetNonce((n) => n + 1);
        } else {
          setStageBootNonce((n) => n + 1);
        }
      }
    },
    [wm, cart, handleChangeStageMode, routeToolTarget, isStageOpen]
  );

  const handleEditProjectInDevMode = useCallback(
    (projectId?: string) => {
      wm.triggerFddActivity();
      const switched = Boolean(projectId && projectId !== cart.cartridge.id);
      if (switched && projectId) {
        cart.switchProject(projectId);
      }
      handleChangeStageMode(resolveStageModeForAction('edit-disk'));
      setIsStagePlaying(true);
      routeToolTarget('craft-stage');
      if (!switched) {
        if (isStageOpen) {
          setStageResetNonce((n) => n + 1);
        } else {
          setStageBootNonce((n) => n + 1);
        }
      }
    },
    [wm, cart, handleChangeStageMode, routeToolTarget, isStageOpen]
  );

  const handleToggleStars = useCallback(() => {
    setStarsEnabled((prev) => {
      const next = !(prev || desktop.profile.wallpaper === 'parallax-stars');
      try {
        window.localStorage.setItem(STARFIELD_ENABLED_KEY, String(next));
      } catch {
        // Ignore storage quota errors
      }
      if (!next && desktop.profile.wallpaper === 'parallax-stars') {
        desktop.changeWallpaper('color-orbs');
      }
      return next;
    });
  }, [desktop]);

  const handleChangeParallaxDirection = useCallback((dir: ParallaxStarDirection) => {
    setParallaxDirection(dir);
    try {
      window.localStorage.setItem(PARALLAX_DIR_KEY, dir);
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const handleToggleAudioReactiveBg = useCallback(() => {
    setAudioReactiveBg((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(AUDIO_REACTIVE_BG_KEY, String(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const handleToggleCrt = useCallback(() => {
    setCrtEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(CRT_ENABLED_KEY, String(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const handleToggleWobblyWindows = useCallback(() => {
    setWobblyWindows((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(WOBBLY_WINDOWS_KEY, String(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const handleToggleWindowDodge = useCallback(() => {
    setWindowDodge((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(WINDOW_DODGE_KEY, String(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const handleToggleScreensaver = useCallback(() => {
    setScreensaverEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SCREENSAVER_ENABLED_KEY, String(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const handleChangeScreensaverTimeout = useCallback((sec: ScreensaverTimeoutSec) => {
    setScreensaverTimeoutSec(sec);
    try {
      window.localStorage.setItem(SCREENSAVER_TIMEOUT_KEY, String(sec));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const handleChangeScreensaverMode = useCallback((mode: ScreensaverMode) => {
    setScreensaverMode(mode);
    try {
      window.localStorage.setItem(SCREENSAVER_MODE_KEY, mode);
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const handlePreviewScreensaver = useCallback(() => {
    setScreensaverActive(true);
  }, []);

  // Idle timer for Retro Screensaver (60 s .. 5 min, active only inside OS mode)
  useEffect(() => {
    if (showConsoleBoot || !screensaverEnabled || screensaverActive) {
      return;
    }
    let timerId: number | null = null;
    const arm = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        setScreensaverActive(true);
      }, screensaverTimeoutSec * 1000);
    };
    const activityEvents = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    for (const ev of activityEvents) {
      window.addEventListener(ev, arm, { passive: true });
    }
    arm();
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      for (const ev of activityEvents) {
        window.removeEventListener(ev, arm);
      }
    };
  }, [showConsoleBoot, screensaverEnabled, screensaverTimeoutSec, screensaverActive]);

  const handleCutItem = useCallback(
    (item: Omit<OsClipboardItem, 'mode'>) => {
      setClipboard({ ...item, mode: 'cut' });
      showToast(`Cut "${item.label}".`);
    },
    [showToast]
  );

  const handleCopyItem = useCallback(
    (item: Omit<OsClipboardItem, 'mode'>) => {
      setClipboard({ ...item, mode: 'copy' });
      showToast(`Copied "${item.label}".`);
    },
    [showToast]
  );

  const handlePasteToPath = useCallback(
    (targetPath: ExplorerPath, dropPos?: ShortcutPosition) => {
      if (!clipboard) return;
      const targetFolderId = targetPath.startsWith('/folders/')
        ? targetPath.slice('/folders/'.length)
        : targetPath === '/desktop'
          ? DESKTOP_ASSET_FOLDER_ID
          : undefined;
      const fallbackPos: ShortcutPosition = dropPos ?? { x: 144, y: 32 };

      if (clipboard.kind === 'library-asset') {
        const src = desktop.libraryAssets.find((a) => a.id === clipboard.id);
        if (!src) {
          setClipboard(null);
          return;
        }
        if (clipboard.mode === 'cut') {
          desktop.moveLibraryAsset(
            src.id,
            targetFolderId,
            targetPath === '/desktop' ? fallbackPos : undefined
          );
          setClipboard(null);
        } else {
          const samePlace =
            (src.folderId ?? undefined) === targetFolderId;
          const copyName = samePlace ? `${src.name.slice(0, 42)} Copy` : src.name;
          const saved = desktop.upsertLibraryAsset({
            ...src,
            id: undefined,
            name: copyName,
            folderId: targetFolderId,
          });
          if (saved && targetPath === '/desktop') {
            desktop.moveLibraryAsset(saved.id, DESKTOP_ASSET_FOLDER_ID, fallbackPos);
          } else if (saved) {
            const destLabel = targetFolderId
              ? desktop.profile.folders.find((f) => f.id === targetFolderId)?.name ?? 'Folder'
              : 'DISKS';
            showToast(`Pasted "${saved.name}" into ${destLabel}.`);
          }
        }
        return;
      }

      if (clipboard.kind === 'folder') {
        if (clipboard.mode === 'cut') {
          if (targetPath === `/folders/${clipboard.id}`) return;
          if (targetPath === '/desktop') {
            desktop.placeExplorerItemOnDesktop('folder', clipboard.id, fallbackPos, clipboard.label);
          } else {
            desktop.moveFolderToPath(clipboard.id, targetPath);
          }
          setClipboard(null);
        } else {
          const srcFolder = desktop.profile.folders.find((f) => f.id === clipboard.id);
          if (!srcFolder) {
            setClipboard(null);
            return;
          }
          const copyFolder = desktop.createFolder(
            `${srcFolder.name.slice(0, 26)} Copy`,
            fallbackPos,
            [],
            srcFolder.color ?? 'blue',
            targetPath
          );
          if (copyFolder) {
            const folderAssets = desktop.libraryAssets.filter((a) => a.folderId === srcFolder.id);
            for (const asset of folderAssets) {
              desktop.upsertLibraryAsset({ ...asset, id: undefined, folderId: copyFolder.id });
            }
            showToast(`Pasted folder "${copyFolder.name}".`);
          }
        }
        return;
      }

      if (clipboard.kind === 'project') {
        if (clipboard.mode === 'cut') {
          if (targetPath === '/desktop') {
            desktop.placeExplorerItemOnDesktop('project', clipboard.id, fallbackPos, clipboard.label);
          } else if (targetFolderId) {
            desktop.moveItemsToFolder(targetFolderId, [clipboard.id]);
          } else if (clipboard.sourceFolderId) {
            desktop.removeItemFromFolder(clipboard.sourceFolderId, clipboard.id, undefined, false);
          }
          setClipboard(null);
        } else {
          const copyProj = cart.duplicateProject(clipboard.id);
          if (copyProj) {
            if (targetPath === '/desktop') {
              desktop.placeExplorerItemOnDesktop('project', copyProj.id, fallbackPos, copyProj.title);
            } else if (targetFolderId) {
              desktop.moveItemsToFolder(targetFolderId, [copyProj.id]);
            }
          }
        }
        return;
      }

      if (clipboard.kind === 'app' && clipboard.mode === 'cut') {
        if (targetPath === '/desktop') {
          desktop.placeExplorerItemOnDesktop('app', clipboard.id, fallbackPos, clipboard.label);
        } else if (targetFolderId) {
          desktop.moveItemsToFolder(targetFolderId, [clipboard.id]);
        } else if (clipboard.sourceFolderId) {
          desktop.removeItemFromFolder(clipboard.sourceFolderId, clipboard.id, undefined, false);
        }
        setClipboard(null);
      }
    },
    [clipboard, desktop, cart, showToast]
  );

  const openDesktopContextMenu = useCallback(
    (x: number, y: number) => {
      const rect = desktopRef.current?.getBoundingClientRect();
      const dropPos: ShortcutPosition = {
        x: Math.max(16, rect ? x - rect.left - DESKTOP_ICON_BOX_W / 2 : 144),
        y: Math.max(16, rect ? y - rect.top - DESKTOP_ICON_BOX_H / 2 : 32),
      };
      setContextMenu(
        buildDesktopContextMenu({
          x,
          y,
          selectedIconIds,
          onRequestCreateFolder: requestCreateFolderAt,
          onAlignIcons: dnd.alignSelectedIcons,
          onOpenPrefs: () => wm.openApp('desktop-prefs'),
          clipboard,
          onPaste: clipboard ? () => handlePasteToPath('/desktop', dropPos) : undefined,
        })
      );
    },
    [
      selectedIconIds,
      requestCreateFolderAt,
      dnd.alignSelectedIcons,
      wm,
      clipboard,
      handlePasteToPath,
    ]
  );

  const openIconContextMenu = useCallback(
    (shortcut: DesktopShortcut, e: React.MouseEvent<HTMLDivElement>) => {
      const isPartOfGroup = selectedIconSet.has(shortcut.id) && selectedIconIds.length > 1;
      const targetIds = isPartOfGroup ? selectedIconIds : [shortcut.id];
      if (!isPartOfGroup) {
        setSelectedIconIds([shortcut.id]);
      }
      setContextMenu(
        buildIconContextMenu({
          x: e.clientX,
          y: e.clientY,
          shortcut,
          targetIds,
          allShortcuts: allDesktopShortcuts,
          folders: desktop.profile.folders,
          openFolderId,
          cartridgeColor: shortcut.cartridgeColor ?? desktop.profile.cartridgeColors?.[shortcut.id],
          onRecolorCartridge: shortcut.isProjectDisk
            ? (color) => cart.recolorProjectById(shortcut.id, color)
            : shortcut.isStoreTool
              ? (color) => desktop.recolorCartridge(shortcut.id, color)
              : undefined,
          onRequestCreateFolder: requestCreateFolderAt,
          onMoveItemsToFolder: desktop.moveItemsToFolder,
          onSelectIds: setSelectedIconIds,
          onAlignIcons: dnd.alignSelectedIcons,
          onOpenApp: (id) =>
            shortcut.isProjectDisk ? handleLaunchProjectFromExplorer(id) : wm.openApp(id),
          onEditStoreDisk: (id) => void handleEditStoreDiskInDevMode(id),
          onCloseFolder: () => {
            if (openFolderId) closeFolderWindow(openFolderId);
          },
          onDeleteFolder: (fid) => {
            closeFolderWindow(fid);
            desktop.deleteFolder(fid);
          },
          onMoveCartridgeToTrash: handleMoveCartridgeToTrash,
          onRemoveStoreTool: handleRemoveStoreTool,
          onTogglePinDesktop: (id) => {
            handleTogglePinDesktop(id, dockedIdSet.has(id) ? 'sidebar' : 'desktop');
            setSelectedIconIds((prev) => prev.filter((item) => item !== id));
          },
          isDockedInSidebar: dockedIdSet.has(shortcut.id),
          onCut:
            shortcut.id !== 'craft-system'
              ? () =>
                  handleCutItem({
                    kind: shortcut.isProjectDisk ? 'project' : 'app',
                    id: shortcut.id,
                    label: shortcut.label,
                  })
              : undefined,
          onCopy: shortcut.isProjectDisk
            ? () =>
                handleCopyItem({
                  kind: 'project',
                  id: shortcut.id,
                  label: shortcut.label,
                })
            : undefined,
        })
      );
    },
    [
      selectedIconSet,
      selectedIconIds,
      allDesktopShortcuts,
      cart,
      desktop,
      dockedIdSet,
      openFolderId,
      closeFolderWindow,
      requestCreateFolderAt,
      dnd.alignSelectedIcons,
      handleLaunchProjectFromExplorer,
      wm.openApp,
      handleEditStoreDiskInDevMode,
      handleMoveCartridgeToTrash,
      handleRemoveStoreTool,
      handleTogglePinDesktop,
      handleCutItem,
      handleCopyItem,
    ]
  );

  const handleOpenDesktopShortcut = useCallback(
    (shortcut: DesktopShortcut) => {
      if (shortcut.isProjectDisk) {
        handleLaunchProjectFromExplorer(shortcut.id);
      } else {
        wm.openApp(shortcut.id);
      }
    },
    [handleLaunchProjectFromExplorer, wm]
  );

  const handleOpenDesktopShortcutById = useCallback(
    (id: AppId) => {
      const match = allDesktopShortcuts.find((sc) => sc.id === id);
      if (match?.isProjectDisk) {
        handleLaunchProjectFromExplorer(id);
      } else {
        wm.openApp(id);
      }
    },
    [allDesktopShortcuts, handleLaunchProjectFromExplorer, wm]
  );

  const handleRemoveDesktopShortcutById = useCallback(
    (id: AppId) => {
      const match = allDesktopShortcuts.find((sc) => sc.id === id);
      if (match?.isProjectDisk) {
        handleTogglePinDesktop(id);
        setSelectedIconIds((prev) => prev.filter((item) => item !== id));
      } else {
        handleRemoveStoreTool(id);
      }
    },
    [allDesktopShortcuts, handleTogglePinDesktop, handleRemoveStoreTool]
  );

  const canAcceptExplorerDrop = useCallback((e: React.DragEvent<HTMLElement>): boolean => {
    const types = Array.from(e.dataTransfer?.types ?? []);
    if (
      !types.includes('application/x-craft-explorer') &&
      !types.includes(LIBRARY_ASSET_DRAG_MIME) &&
      !types.includes('Files')
    ) {
      return false;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('.neu-window')) return false;
    return true;
  }, []);

  const handleDesktopDragOver = useCallback(
    (e: React.DragEvent<HTMLElement>) => {
      if (!canAcceptExplorerDrop(e)) {
        if (desktopDropActive) setDesktopDropActive(false);
        return;
      }
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (!desktopDropActive) setDesktopDropActive(true);
    },
    [canAcceptExplorerDrop, desktopDropActive]
  );

  const handleDesktopDragLeave = useCallback(
    (e: React.DragEvent<HTMLElement>) => {
      if (desktopDropActive && !e.currentTarget.contains(e.relatedTarget as Node | null)) {
        setDesktopDropActive(false);
      }
    },
    [desktopDropActive]
  );

  const handleDesktopDrop = useCallback(
    (e: React.DragEvent<HTMLElement>) => {
      if (!canAcceptExplorerDrop(e)) {
        setDesktopDropActive(false);
        return;
      }
      e.preventDefault();
      setDesktopDropActive(false);

      const rect = desktopRef.current?.getBoundingClientRect();
      const rawX = rect ? e.clientX - rect.left - DESKTOP_ICON_BOX_W / 2 : 128;
      const rawY = rect ? e.clientY - rect.top - DESKTOP_ICON_BOX_H / 2 : 16;
      const maxX = Math.max(16, (rect ? rect.width : window.innerWidth) - DESKTOP_ICON_BOX_W - 16);
      const maxY = Math.max(
        16,
        (rect ? rect.height : window.innerHeight - 80) - DESKTOP_ICON_BOX_H - 16
      );
      const pos: ShortcutPosition = {
        x: Math.max(16, Math.min(maxX, rawX)),
        y: Math.max(16, Math.min(maxY, rawY)),
      };

      const raw = e.dataTransfer.getData('application/x-craft-explorer');
      if (raw) {
        let payload: ExplorerDragPayload | null = null;
        try {
          payload = JSON.parse(raw) as ExplorerDragPayload;
        } catch {
          payload = null;
        }
        if (payload && payload.id) {
          if (payload.kind === 'library-asset') {
            const asset = desktop.libraryAssets.find((a) => a.id === payload!.id);
            desktop.placeExplorerItemOnDesktop('library-asset', payload.id, pos, asset?.name);
            setSelectedIconIds([payload.id]);
            return;
          }
          if (payload.kind === 'app' || payload.kind === 'project' || payload.kind === 'folder') {
            const label =
              payload.kind === 'folder'
                ? desktop.profile.folders.find((f) => f.id === payload!.id)?.name
                : allDesktopShortcuts.find((sc) => sc.id === payload!.id)?.label;

            desktop.placeExplorerItemOnDesktop(payload.kind, payload.id, pos, label);
            setSelectedIconIds([payload.id]);
            return;
          }
        }
      }

      const libPayload = parseLibraryAssetDragData(e.dataTransfer);
      if (libPayload) {
        if (libPayload.source === 'library' && libPayload.libraryAssetId) {
          desktop.placeExplorerItemOnDesktop(
            'library-asset',
            libPayload.libraryAssetId,
            pos,
            libPayload.asset.name
          );
          setSelectedIconIds([libPayload.libraryAssetId]);
        } else {
          const saved = desktop.upsertLibraryAsset({
            ...libPayload.asset,
            id: undefined,
            folderId: DESKTOP_ASSET_FOLDER_ID,
          });
          if (saved) {
            desktop.placeExplorerItemOnDesktop('library-asset', saved.id, pos, saved.name);
            setSelectedIconIds([saved.id]);
          }
        }
        return;
      }

      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        void handleImportExternalFilesToFolder(e.dataTransfer.files, DESKTOP_ASSET_FOLDER_ID);
      }
    },
    [canAcceptExplorerDrop, desktop, allDesktopShortcuts, handleImportExternalFilesToFolder]
  );

  const handleDropExplorerPayloadToFolder = useCallback(
    (payload: ExplorerDragPayload, targetFolderId: string) => {
      if (!payload || !payload.id) return;
      if (payload.kind === 'folder') {
        if (payload.id === targetFolderId) return;
        desktop.moveFolderToPath(payload.id, `/folders/${targetFolderId}`);
        return;
      }
      if (payload.kind === 'library-asset') {
        desktop.moveLibraryAsset(payload.id, targetFolderId);
        return;
      }
      desktop.moveItemsToFolder(targetFolderId, [payload.id]);
    },
    [desktop]
  );

  const openFolderContextMenu = useCallback(
    (folder: DesktopFolder, e: React.MouseEvent<HTMLDivElement>) => {
      setSelectedIconIds([folder.id]);
      setContextMenu(
        buildFolderContextMenu({
          x: e.clientX,
          y: e.clientY,
          folder,
          isSystemFolder: isSystemAssetFolderId(folder.id),
          onOpenFolder: () => openFolderWindow(folder.id),
          onRenameFolder: () => setRenamingFolderId(folder.id),
          onRecolorFolder: (color) => desktop.recolorFolder(folder.id, color),
          onDeleteFolder: () => {
            closeFolderWindow(folder.id);
            desktop.deleteFolder(folder.id);
            setSelectedIconIds([]);
          },
          onRemoveShortcut: () => {
            closeFolderWindow(folder.id);
            if (desktop.profile.pinnedDesktopIds.includes(folder.id)) {
              desktop.togglePinDesktop(folder.id as AppId, 'desktop');
            }
            setSelectedIconIds([]);
          },
          clipboard,
          onCutFolder: () => handleCutItem({ kind: 'folder', id: folder.id, label: folder.name }),
          onCopyFolder: () => handleCopyItem({ kind: 'folder', id: folder.id, label: folder.name }),
          onPasteIntoFolder:
            clipboard && clipboard.id !== folder.id
              ? () => handlePasteToPath(`/folders/${folder.id}`)
              : undefined,
        })
      );
    },
    [
      desktop,
      openFolderWindow,
      closeFolderWindow,
      clipboard,
      handleCutItem,
      handleCopyItem,
      handlePasteToPath,
    ]
  );

  const openAssetContextMenu = useCallback(
    (asset: LibraryAsset, e: React.MouseEvent<HTMLDivElement>) => {
      setSelectedIconIds([asset.id]);
      const isWp = isWallpaperLibraryAsset(asset);
      const moveTargets = isWp ? [] : desktop.profile.folders.slice(0, 8);
      setContextMenu({
        x: e.clientX,
        y: e.clientY,
        title: asset.name,
        items: [
          ...(isWp
            ? [
                {
                  id: `desk-preview-wp-${asset.id}`,
                  label: 'Preview Image',
                  icon: <Eye size={13} />,
                  accent: true,
                  onSelect: () => handlePreviewLibraryWallpaper(asset),
                },
                {
                  id: `desk-wp-lib-${asset.id}`,
                  label: 'Set as Wallpaper',
                  icon: <ImageIcon size={13} />,
                  onSelect: () => handleSetLibraryAssetAsWallpaper(asset),
                },
              ]
            : [
                {
                  id: `desk-use-lib-${asset.id}`,
                  label: 'Save to Project',
                  icon: <Plus size={13} />,
                  accent: true,
                  onSelect: () => handleUseLibraryAssetInProject(asset),
                },
                {
                  id: `desk-edit-lib-${asset.id}`,
                  label: 'Open / Edit in Tool',
                  icon: <ExternalLink size={13} />,
                  onSelect: () => handleEditLibraryAssetInTool(asset),
                },
              ]),
          {
            id: `desk-ren-lib-${asset.id}`,
            label: 'Rename',
            icon: <Pencil size={13} />,
            onSelect: () => setRenamingAssetId(asset.id),
          },
          { id: `desk-div-clip-${asset.id}`, divider: true },
          {
            id: `desk-cut-lib-${asset.id}`,
            label: 'Cut',
            icon: <Scissors size={13} />,
            onSelect: () =>
              handleCutItem({
                kind: 'library-asset',
                id: asset.id,
                sourceFolderId: asset.folderId,
                label: asset.name,
              }),
          },
          {
            id: `desk-copy-lib-${asset.id}`,
            label: 'Copy',
            icon: <Copy size={13} />,
            onSelect: () =>
              handleCopyItem({
                kind: 'library-asset',
                id: asset.id,
                sourceFolderId: asset.folderId,
                label: asset.name,
              }),
          },
          ...(moveTargets.length > 0
            ? [
                { id: `desk-div-move-${asset.id}`, divider: true },
                ...moveTargets.map((folder) => {
                  const pal = getFolderColorPalette(folder.color);
                  return {
                    id: `desk-move-lib-${asset.id}-${folder.id}`,
                    label: `Move to "${folder.name}"`,
                    icon: (
                      <span
                        style={{ backgroundColor: pal.strip }}
                        className="inline-block h-2.5 w-2.5 rounded-full"
                      />
                    ),
                    onSelect: () => desktop.moveLibraryAsset(asset.id, folder.id),
                  };
                }),
              ]
            : []),
          { id: `desk-div-del-${asset.id}`, divider: true },
          {
            id: `desk-del-lib-${asset.id}`,
            label: 'Delete from PULSAR Library',
            icon: <Trash2 size={13} />,
            danger: true,
            onSelect: () => {
              desktop.deleteLibraryAsset(asset.id);
              setSelectedIconIds((prev) => prev.filter((id) => id !== asset.id));
            },
          },
        ],
      });
    },
    [
      desktop,
      handlePreviewLibraryWallpaper,
      handleSetLibraryAssetAsWallpaper,
      handleUseLibraryAssetInProject,
      handleEditLibraryAssetInTool,
      handleCutItem,
      handleCopyItem,
    ]
  );

  const openTrashContextMenu = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      const count = desktop.profile.trashedItems.length;
      if (count === 0) {
        setContextMenu(null);
        return;
      }
      setContextMenu(
        buildTrashContextMenu({
          x: e.clientX,
          y: e.clientY,
          count,
          onRestoreAll: desktop.restoreAllTrash,
          onEmptyTrash: desktop.emptyTrash,
        })
      );
    },
    [desktop]
  );

  const openWindowContextMenu = useCallback(
    (win: WindowState, e: React.MouseEvent<HTMLDivElement>) => {
      setContextMenu(
        buildWindowContextMenu({
          x: e.clientX,
          y: e.clientY,
          win,
          stageWidth: projectProps.stageWidth,
          stageHeight: projectProps.stageHeight,
          onToggleMaximize: () => wm.toggleMaximizeWindow(win.id),
          onMinimize: () => wm.minimizeWindow(win.id),
          onClose: () => wm.closeWindow(win.id),
        })
      );
    },
    [wm, projectProps.stageWidth, projectProps.stageHeight]
  );

  // Suppress native browser right-click menu globally across PULSAR (except text inputs)
  const handleRootContextMenu = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      e.preventDefault();
      if (target?.closest('[data-craft-desktop="true"]') && !target.closest('.neu-window')) {
        openDesktopContextMenu(e.clientX, e.clientY);
      } else {
        setContextMenu(null);
      }
    },
    [openDesktopContextMenu]
  );

  const handleOpenDriveInExplorer = useCallback(() => {
    setExplorerPathRequest({ path: '/dh0', nonce: Date.now() });
    wm.openApp('craft-system');
  }, [wm]);

  const handleOpenAppUnified = useCallback(
    (id: AppId) => {
      if (id === 'craft-drive') {
        handleOpenDriveInExplorer();
        return;
      }
      wm.openApp(id);
    },
    [handleOpenDriveInExplorer, wm]
  );

  const appliedInitialLaunchRef = useRef(false);
  useEffect(() => {
    if (appliedInitialLaunchRef.current || !initialLaunchOptions) return;
    appliedInitialLaunchRef.current = true;
    if (initialLaunchOptions.theme && initialLaunchOptions.theme !== desktop.profile.theme) {
      desktop.changeTheme(initialLaunchOptions.theme);
    }
    if (initialLaunchOptions.startDemo) {
      handleLoadStarterDemo();
    }
  }, [initialLaunchOptions, desktop, handleLoadStarterDemo]);

  const handleOpenLandingPage = useCallback(() => {
    setShowConsoleBoot(false);
    onOpenLandingPage();
  }, [onOpenLandingPage]);

  return (
    <div
      data-theme={desktop.profile.theme}
      data-ui-font={desktop.profile.uiFont ?? 'crisp'}
      onContextMenu={handleRootContextMenu}
      className={`relative flex h-screen w-screen flex-col overflow-hidden ${
        chromeIntroPhase !== 'done' ? 'bg-black' : 'bg-[var(--craft-bg)]'
      }`}
    >
      {/* Full-bleed desktop wallpaper layer so bouncing chrome bars never reveal blank top/bottom strips */}
      <div
        aria-hidden="true"
        className={`wp-${desktop.profile.wallpaper} pointer-events-none absolute inset-0 z-0 overflow-hidden`}
      >
        {desktop.profile.wallpaper === 'custom-image' && displayWallpaperUrl && (
          desktop.profile.customWallpaperFit === 'tile' ? (
            <div
              className={`${desktop.profile.customWallpaperPixelated ? 'pixelated ' : ''}absolute inset-0 z-0 bg-repeat bg-top-left`}
              style={{
                backgroundImage: `url("${displayWallpaperUrl}")`,
                imageRendering: desktop.profile.customWallpaperPixelated ? 'pixelated' : 'auto',
              }}
            />
          ) : (
            <img
              src={displayWallpaperUrl}
              alt=""
              className={`${desktop.profile.customWallpaperPixelated ? 'pixelated ' : ''}pointer-events-none absolute inset-0 z-0 h-full w-full ${
                desktop.profile.customWallpaperFit === 'contain' ? 'object-contain' : 'object-cover'
              }`}
              style={{
                imageRendering: desktop.profile.customWallpaperPixelated ? 'pixelated' : 'auto',
              }}
            />
          )
        )}
        <Suspense fallback={null}>
          <LazyDesktopAnimatedWallpaper
            wallpaper={desktop.profile.wallpaper}
            theme={desktop.profile.theme}
            starsEnabled={starsEnabled}
            parallaxDirection={parallaxDirection}
            audioReactive={audioReactiveBg}
            getAudioTelemetry={radio.getAudioTelemetry}
          />
        </Suspense>
        <DesktopCursorGlow
          enabled={desktop.profile.wallpaper === 'color-orbs'}
          audioReactive={audioReactiveBg}
          getAudioTelemetry={radio.getAudioTelemetry}
        />
      </div>
      {chromeIntroPhase !== 'done' && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-[1] bg-black ${
            chromeIntroPhase === 'waiting'
              ? 'craft-boot-blackout-wait'
              : 'craft-boot-blackout-enter'
          }`}
        />
      )}

      <OsTopBar
        projects={cart.projects}
        activeProjectId={cart.cartridge.id}
        isStageOpen={isStageOpen}
        isStagePlaying={isStagePlaying}
        isSyncing={desktop.syncStatus === 'syncing'}
        onPlayStage={handlePlayStage}
        onTogglePauseStage={handleTogglePauseStage}
        onResetStage={handleResetStage}
        onOpenApp={handleOpenAppUnified}
        onResetLayout={handleResetLayout}
        onCascadeWindows={wm.resetWindows}
        onExportCartridge={() => cart.exportCartridgeJson(projectProps.coderName || undefined)}
        onExportCartridgeZip={() => void cart.exportCartridgeZip(projectProps.coderName || undefined)}
        onExportStandaloneHtml={() => cart.exportStandaloneHtml(projectProps.coderName || undefined)}
        onExportOfflinePwaZip={() => cart.exportOfflinePwaZip(projectProps.coderName || undefined)}
        onImportCartridgeFile={(file) => {
          wm.triggerFddActivity();
          return cart.importCartridgeFile(file);
        }}
        onOpenNewProject={() => setNewProjectOpen(true)}
        onSwitchProject={(id) => {
          wm.triggerFddActivity();
          cart.switchProject(id);
        }}
        onNewCartridge={() => {
          wm.triggerFddActivity();
          handleChangeStageMode(resolveStageModeForAction('new-project'));
          cart.resetCartridge();
        }}
        onLoadStarterDemo={handleLoadStarterDemo}
        onOpenSupport={() => setSupportOpen(true)}
        onOpenLandingPage={handleOpenLandingPage}
        bootIntroPhase={chromeIntroPhase}
      />

      <main
        ref={desktopRef}
        data-craft-desktop="true"
        onPointerDown={dnd.handleDesktopPointerDown}
        onDragOver={handleDesktopDragOver}
        onDragLeave={handleDesktopDragLeave}
        onDrop={handleDesktopDrop}
        className={`relative flex-1 overflow-hidden select-none transition-shadow ${
          desktopDropActive ? 'ring-2 ring-inset ring-[var(--craft-accent)]/70' : ''
        }`}
      >

        <DesktopLeftDock
          bootIntroPhase={chromeIntroPhase}
          dockedShortcuts={dockedShortcuts}
          dockedFolders={dockedFolders}
          folderItemCounts={folderItemCounts}
          cartridgeColors={desktop.profile.cartridgeColors}
          selectedIconSet={selectedIconSet}
          openFolderId={openFolderId}
          dropTargetFolderId={dnd.dropTargetFolderId}
          renamingFolderId={renamingFolderId}
          blockAutoHide={Boolean(contextMenu || renamingFolderId)}
          revealTrigger={dockRevealTrigger}
          fullscreenOverlayMode={
            !wm.fullscreenWindowId
              ? 'none'
              : wm.windows.find((w) => w.id === wm.fullscreenWindowId)?.windowMode === 'editor'
                ? 'tool'
                : 'console'
          }
          draggingDesktopItemRef={dnd.draggingDesktopItemRef}
          onItemPointerDown={dnd.handleDesktopItemPointerDown}
          onOpenApp={handleOpenDesktopShortcutById}
          onRemoveStoreTool={handleRemoveDesktopShortcutById}
          onIconContextMenu={openIconContextMenu}
          onOpenFolder={(fid) => {
            if (wm.fullscreenWindowId) wm.exitWindowFullscreen();
            openFolderWindow(fid);
          }}
          onStartRenameFolder={(fid) => setRenamingFolderId(fid)}
          onCommitRenameFolder={(fid, nextName) => {
            desktop.renameFolder(fid, nextName);
            setRenamingFolderId(null);
          }}
          onCancelRenameFolder={() => setRenamingFolderId(null)}
          onFolderContextMenu={openFolderContextMenu}
          onDropLibraryPayloadToFolder={handleDropLibraryPayloadToFolder}
          onDropExplorerPayloadToFolder={handleDropExplorerPayloadToFolder}
          onDropExternalFilesToFolder={(files, fid) =>
            void handleImportExternalFilesToFolder(files, fid)
          }
        />

        {/* Free Desktop Cartridges (dragged outside left dock column) */}
        {freeShortcuts.map(({ shortcut, position }) => (
          <DesktopIcon
            key={shortcut.id}
            shortcut={shortcut}
            position={position}
            selected={selectedIconSet.has(shortcut.id)}
            cartridgeColor={desktop.profile.cartridgeColors?.[shortcut.id]}
            onPointerDownIcon={(e) => dnd.handleDesktopItemPointerDown(shortcut.id, e)}
            onOpen={() => handleOpenDesktopShortcut(shortcut)}
            onRemoveTool={
              shortcut.isStoreTool || shortcut.isProjectDisk
                ? () => handleRemoveDesktopShortcutById(shortcut.id)
                : undefined
            }
            onContextMenu={(e) => openIconContextMenu(shortcut, e)}
          />
        ))}

        {/* Free Desktop Folders (dragged outside left dock column) */}
        {freeFolders.map(({ folder, position }) => (
          <DesktopFolderIcon
            key={folder.id}
            folder={folder}
            position={position}
            selected={selectedIconSet.has(folder.id)}
            isOpen={openFolderIds.includes(folder.id)}
            isDropTarget={dnd.dropTargetFolderId === folder.id}
            isRenaming={renamingFolderId === folder.id}
            itemCount={folderItemCounts[folder.id]}
            onPointerDownFolder={(e) => dnd.handleDesktopItemPointerDown(folder.id, e)}
            onOpen={() => openFolderWindow(folder.id)}
            onStartRename={() => {
              if (!isSystemAssetFolderId(folder.id)) setRenamingFolderId(folder.id);
            }}
            onCommitRename={(nextName) => {
              if (!isSystemAssetFolderId(folder.id)) {
                desktop.renameFolder(folder.id, nextName);
              }
              setRenamingFolderId(null);
            }}
            onCancelRename={() => setRenamingFolderId(null)}
            onContextMenu={(e) => openFolderContextMenu(folder, e)}
            onDropLibraryPayload={handleDropLibraryPayloadToFolder}
            onDropExplorerPayload={handleDropExplorerPayloadToFolder}
            onDropExternalFiles={(files, fid) =>
              void handleImportExternalFilesToFolder(files, fid)
            }
          />
        ))}

        {/* Desktop Library Assets (e.g. .MOD files, sprites, notes dragged onto Desktop) */}
        {desktopLibraryAssets.map((asset, idx) => {
          const fallbackIdx = visibleDesktopShortcuts.length + desktopFolders.length + idx;
          const stored = desktop.profile.shortcutPositions[asset.id];
          const position: ShortcutPosition = stored
            ? desktopBounds
              ? {
                  x: Math.max(
                    16,
                    Math.min(Math.round(desktopBounds.w - DESKTOP_ICON_BOX_W - 16), stored.x)
                  ),
                  y: Math.max(
                    16,
                    Math.min(Math.round(desktopBounds.h - DESKTOP_ICON_BOX_H - 16), stored.y)
                  ),
                }
              : stored
            : getDesktopItemPosition(asset.id, fallbackIdx);
          return (
            <DesktopAssetIcon
              key={asset.id}
              asset={asset}
              position={position}
              selected={selectedIconSet.has(asset.id)}
              isCut={clipboard?.mode === 'cut' && clipboard.id === asset.id}
              isRenaming={renamingAssetId === asset.id}
              onPointerDownAsset={(e) => dnd.handleDesktopItemPointerDown(asset.id, e)}
              onOpen={() => handleEditLibraryAssetInTool(asset)}
              onStartRename={() => setRenamingAssetId(asset.id)}
              onCommitRename={(nextName) => {
                desktop.renameLibraryAsset(asset.id, nextName);
                setRenamingAssetId(null);
              }}
              onCancelRename={() => setRenamingAssetId(null)}
              onContextMenu={(e) => openAssetContextMenu(asset, e)}
            />
          );
        })}

        {/* Rubber-band Pixel Marquee Selection Rectangle */}
        {dnd.marquee && (
          <div
            aria-hidden="true"
            style={{
              transform: `translate3d(${dnd.marquee.x}px, ${dnd.marquee.y}px, 0)`,
              width: dnd.marquee.width,
              height: dnd.marquee.height,
            }}
            className="pointer-events-none absolute left-0 top-0 z-[18] border-2 border-dashed border-[var(--craft-marquee-border)] bg-[var(--craft-marquee-bg)]"
          />
        )}

        <AppHost
          stageMode={stageMode}
          onChangeStageMode={handleChangeStageMode}
          windows={wm.windows}
          focusedWindowId={wm.focusedWindowId}
          fullscreenWindowId={wm.fullscreenWindowId}
          transitionIntents={wm.transitionIntents}
          dodgeStates={wm.dodgeStates}
          desktopShortcuts={desktop.desktopShortcuts}
          allStoreItems={desktop.allStoreItems}
          profile={desktop.profile}
          cartridge={cart.cartridge}
          projects={cart.projects}
          projectProps={projectProps}
          selectedPaintColor={cart.selectedPaintColor}
          copperStops={cart.copperStops}
          fps={fps}
          isStagePlaying={isStagePlaying}
          stageResetNonce={stageResetNonce}
          stageBootNonce={stageBootNonce}
          suppressStageInitialBoot={showConsoleBoot}
          localDriveState={desktop.localDriveState}
          syncStatus={desktop.syncStatus}
          storeCatalogStatus={desktop.storeCatalogStatus}
          explorerPathRequest={explorerPathRequest}
          onFocus={wm.focusWindow}
          onClose={wm.closeWindow}
          onMinimize={wm.minimizeWindow}
          onToggleMaximize={wm.toggleMaximizeWindow}
          onMove={wm.moveWindow}
          onResize={wm.resizeWindow}
          onEnterFullscreen={wm.enterWindowFullscreen}
          onExitFullscreen={wm.exitWindowFullscreen}
          onCycleFullscreen={wm.cycleFullscreenWindow}
          onOpenApp={handleOpenAppUnified}
          onOpenDriveInExplorer={handleOpenDriveInExplorer}
          onFpsUpdate={setFps}
          onChangeStageConfig={cart.updateStageConfig}
          onChangeTitle={cart.updateTitle}
          onUpdateProjectProps={handleUpdateProjectProps}
          onCaptureStageScreenshot={handleCaptureStageScreenshot}
          onClearStage={handleClearStage}
          onSelectPaintColor={cart.setSelectedPaintColor}
          onUpdatePixels={cart.updatePixels}
          onUpdateBackdrop={cart.updateBackdrop}
          onUpdateColorCycles={cart.updateColorCycles}
          onUpdateBlocklyWorkspaces={cart.updateBlocklyWorkspaces}
          onUpdateSceneTilemap={cart.updateSceneTilemap}
          onPauseStage={() => setIsStagePlaying(false)}
          onTogglePlayStage={handleTogglePauseStage}
          onResetStage={handleResetStage}
          onLoadStarterDemo={handleLoadStarterDemo}
          paintTargetRequest={paintTargetRequest}
          paintAssetRequest={paintAssetRequest}
          stageTileSelectRequest={stageTileSelectRequest}
          soundAssetRequest={soundAssetRequest}
          sfxAssetRequest={sfxAssetRequest}
          waveEditorRequest={waveEditorRequest}
          onSendToWaveEditor={(handoff) => {
            setWaveEditorRequest({ nonce: Date.now(), handoff });
            routeToolTarget('craft-wave');
          }}
          onOpenSfxTool={() => {
            setSfxAssetRequest(null);
            routeToolTarget('craft-sfx');
          }}
          onOpenWaveTool={(openUpload) => {
            setWaveEditorRequest(openUpload ? { nonce: Date.now(), openUpload: true } : null);
            routeToolTarget('craft-wave');
          }}
          fontAssetRequest={fontAssetRequest}
          hitboxAssetRequest={hitboxAssetRequest}
          codeAssetRequest={codeAssetRequest}
          snippetInsertRequest={snippetInsertRequest}
          onInsertBlockSnippet={(snippet) => {
            setSnippetInsertRequest({ snippet, nonce: Date.now() });
            routeToolTarget('craft-blocks');
          }}
          textAssetRequest={textAssetRequest}
          onUpsertAsset={cart.upsertAsset}
          onDeleteAsset={cart.deleteAsset}
          onRenameAsset={cart.renameAsset}
          onDuplicateAsset={cart.duplicateAsset}
          onApplyAssetToStage={handleApplyAssetToStage}
          onDropAssetIdToStage={handleDropAssetIdToStage}
          onEditAssetInTool={handleEditAssetInTool}
          onEditAssetHitbox={handleEditAssetHitbox}
          onCreateAssetInPaint={handleCreateAssetInPaint}
          onSendTileToStage={handleSendTileToStage}
          onInstallStoreTool={(item) => void desktop.installStoreTool(item)}
          onRemixStoreItem={(item) => void handleRemixStoreItem(item)}
          onRefreshStoreCatalog={() => void desktop.refreshStoreCatalog(true)}
          onTestLocalStoreItem={desktop.registerLocalTestStoreItem}
          onStoreItemPublished={desktop.registerPublishedStoreItem}
          onStoreItemDeleted={desktop.removePublishedStoreItem}
          onPublishProjectToStore={handlePublishProjectToStore}
          storePublishRequestNonce={storePublishRequestNonce}
          onChangeTheme={desktop.changeTheme}
          onChangeWallpaper={(wp) => {
            desktop.changeWallpaper(wp);
            if (wp === 'parallax-stars') {
              setStarsEnabled(true);
              try {
                window.localStorage.setItem(STARFIELD_ENABLED_KEY, 'true');
              } catch {
                // Ignore storage quota errors
              }
            }
          }}
          onUpdateCustomWallpaper={desktop.updateCustomWallpaper}
          onToggleGridSnap={desktop.toggleGridSnap}
          onToggleConfirmAssetOverwrite={desktop.toggleConfirmAssetOverwrite}
          onChangeUiFont={desktop.changeUiFont}
          starsEnabled={starsEnabled}
          onToggleStars={handleToggleStars}
          parallaxDirection={parallaxDirection}
          onChangeParallaxDirection={handleChangeParallaxDirection}
          audioReactiveBg={audioReactiveBg}
          onToggleAudioReactiveBg={handleToggleAudioReactiveBg}
          crtEnabled={crtEnabled}
          onToggleCrt={handleToggleCrt}
          wobblyWindows={wobblyWindows}
          onToggleWobblyWindows={handleToggleWobblyWindows}
          windowDodge={windowDodge}
          onToggleWindowDodge={handleToggleWindowDodge}
          screensaverEnabled={screensaverEnabled}
          onToggleScreensaver={handleToggleScreensaver}
          screensaverTimeoutSec={screensaverTimeoutSec}
          onChangeScreensaverTimeout={handleChangeScreensaverTimeout}
          screensaverMode={screensaverMode}
          onChangeScreensaverMode={handleChangeScreensaverMode}
          onPreviewScreensaver={handlePreviewScreensaver}
          isRadioPlaying={radio.status === 'playing'}
          onResetLayout={handleResetLayout}
          onClearLocalCache={handleClearLocalCache}
          onMountLocalDrive={desktop.mountLocalDrive}
          onReconnectLocalDrive={desktop.reconnectLocalDrive}
          onUnmountLocalDrive={desktop.unmountLocalDrive}
          onSyncToLocalDriveNow={() => desktop.syncToLocalDriveNow()}
          onImportFromLocalDrive={desktop.importFromLocalDrive}
          onExportWorkspaceZip={desktop.exportWorkspaceZip}
          onImportWorkspaceZip={desktop.importWorkspaceZip}
          onApplyCopperStops={cart.setCopperStops}
          onLoadCartridgePreset={(title, pixels, cfg) => {
            cart.loadPreset(title, pixels, cfg);
            handleChangeStageMode(resolveStageModeForAction('cartridge-play'));
            setIsStagePlaying(true);
            setStageBootNonce((n) => n + 1);
          }}
          onLoadCartridgeSnapshot={handleLoadCartridgeSnapshot}
          onExportCartridge={() => cart.exportCartridgeJson(projectProps.coderName || undefined)}
          onExportCartridgeZip={() => void cart.exportCartridgeZip(projectProps.coderName || undefined)}
          onExportOfflinePwaZip={() => cart.exportOfflinePwaZip(projectProps.coderName || undefined)}
          onNotify={showToast}
          onWindowContextMenu={openWindowContextMenu}
          onOpenContextMenu={setContextMenu}
          onOpenFolder={(folderId) => openFolderWindow(folderId)}
          onTogglePinDesktop={handleTogglePinDesktop}
          onRequestNewFolder={(targetPath, clientX, clientY) => {
            const rect = desktopRef.current?.getBoundingClientRect();
            const cx = clientX ?? (rect ? rect.left + Math.min(260, rect.width / 2) : 220);
            const cy = clientY ?? (rect ? rect.top + Math.min(220, rect.height / 2) : 200);
            requestCreateFolderAt(cx, cy, [], targetPath);
          }}
          onRenameFolder={desktop.renameFolder}
          onRecolorFolder={desktop.recolorFolder}
          onDeleteFolder={(folderId) => {
            closeFolderWindow(folderId);
            desktop.deleteFolder(folderId);
          }}
          onDeleteCartridge={handleMoveCartridgeToTrash}
          onRestoreTrashedItem={desktop.restoreTrashedItem}
          onRestoreAllTrash={desktop.restoreAllTrash}
          onDeleteTrashedItemPermanently={desktop.deleteTrashedItemPermanently}
          onEmptyTrash={desktop.emptyTrash}
          onMoveItemsToFolder={desktop.moveItemsToFolder}
          onRemoveItemFromFolder={(folderId, itemId, pinToDesktop = false) =>
            desktop.removeItemFromFolder(folderId, itemId, undefined, pinToDesktop)
          }
          onMoveFolderToPath={desktop.moveFolderToPath}
          onReorderFolders={desktop.reorderFolders}
          onRequestNewProject={() => setNewProjectOpen(true)}
          onSwitchProject={cart.switchProject}
          onLaunchProjectOnStage={handleLaunchProjectFromExplorer}
          onEditProjectInDevMode={handleEditProjectInDevMode}
          onEditStoreDiskInDevMode={(itemId) => void handleEditStoreDiskInDevMode(itemId)}
          onDuplicateProject={cart.duplicateProject}
          onDeleteProject={(pid) => cart.deleteProject(pid)}
          onRenameProject={cart.renameProjectById}
          onRecolorProject={cart.recolorProjectById}
          onRecolorCartridge={desktop.recolorCartridge}
          libraryAssets={desktop.libraryAssets}
          onSaveToLibraryFolder={setSaveToLibraryDraft}
          onSaveToExplorerLibrary={handleSaveAssetToExplorerLibrary}
          onMoveLibraryAsset={desktop.moveLibraryAsset}
          onSaveAssetToLibrary={desktop.upsertLibraryAsset}
          onDeleteLibraryAsset={desktop.deleteLibraryAsset}
          onRenameLibraryAsset={desktop.renameLibraryAsset}
          onDuplicateLibraryAsset={desktop.duplicateLibraryAsset}
          onUseLibraryAssetInProject={handleUseLibraryAssetInProject}
          onEditLibraryAssetInTool={handleEditLibraryAssetInTool}
          onPreviewLibraryWallpaper={handlePreviewLibraryWallpaper}
          onSetLibraryAssetAsWallpaper={handleSetLibraryAssetAsWallpaper}
          onImportFilesToFolder={(files, fid) => void handleImportExternalFilesToFolder(files, fid)}
          onImportAndApplyLibraryAssetToStage={handleImportAndApplyLibraryAssetToStage}
          clipboard={clipboard}
          onCutItem={handleCutItem}
          onCopyItem={handleCopyItem}
          onPasteToPath={handlePasteToPath}
        />

        <PushToastStack toasts={toasts} onDismiss={dismissToast} />

        <CreateFolderDialog
          open={Boolean(pendingFolder)}
          initialCount={pendingFolder?.initialItemIds.length ?? 0}
          locationLabel={pendingFolder?.locationLabel ?? '/desktop'}
          onConfirm={handleConfirmCreateFolder}
          onCancel={() => setPendingFolder(null)}
        />

        <WallpaperViewerModal
          open={Boolean(previewWallpaperAsset)}
          asset={previewWallpaperAsset}
          allWallpapers={wallpaperLibraryList}
          onSelectAsset={(next) => setPreviewWallpaperId(next.id)}
          onSetAsWallpaper={handleSetLibraryAssetAsWallpaper}
          onClose={() => setPreviewWallpaperId(null)}
        />

        {Boolean(saveToLibraryDraft) && (
          <Suspense fallback={null}>
            <LazySaveToLibraryModal
              open={Boolean(saveToLibraryDraft)}
              draft={saveToLibraryDraft}
              folders={desktop.profile.folders}
              libraryAssets={desktop.libraryAssets}
              onConfirm={handleSaveToLibraryConfirm}
              onCreateFolder={handleCreateInlineLibraryFolder}
              onCancel={() => setSaveToLibraryDraft(null)}
            />
          </Suspense>
        )}

        <AssetOverwriteModal
          open={Boolean(pendingOverwriteSave)}
          assetName={pendingOverwriteSave?.existing.name ?? ''}
          folderLabel={pendingOverwriteSave?.folderLabel ?? 'ASSETS'}
          confirmEnabled={desktop.profile.confirmAssetOverwrite !== false}
          onOverwrite={(dontAskAgain) => {
            if (!pendingOverwriteSave) return;
            if (dontAskAgain && desktop.profile.confirmAssetOverwrite !== false) {
              desktop.toggleConfirmAssetOverwrite();
            }
            const saved = desktop.upsertLibraryAsset({
              ...pendingOverwriteSave.draft,
              id: pendingOverwriteSave.existing.id,
              name: pendingOverwriteSave.existing.name,
              folderId: pendingOverwriteSave.folderId,
            });
            if (saved) {
              showToast(`Overwrote "${saved.name}" in Explorer (${pendingOverwriteSave.folderLabel}).`);
            }
            setPendingOverwriteSave(null);
          }}
          onSaveCopy={() => {
            if (!pendingOverwriteSave) return;
            const copyName = buildUniqueCopyName(
              desktop.libraryAssets,
              pendingOverwriteSave.draft.kind,
              pendingOverwriteSave.existing.name,
              pendingOverwriteSave.folderId
            );
            const saved = desktop.upsertLibraryAsset({
              ...pendingOverwriteSave.draft,
              id: undefined,
              name: copyName,
              folderId: pendingOverwriteSave.folderId,
            });
            if (saved) {
              showToast(`Saved copy "${saved.name}" to Explorer (${pendingOverwriteSave.folderLabel}).`);
            }
            setPendingOverwriteSave(null);
          }}
          onCancel={() => setPendingOverwriteSave(null)}
        />

        {openFolders.map((folder, stackIdx) => {
          const isTop = stackIdx === openFolders.length - 1;
          return (
            <FolderViewerPopover
              key={folder.id}
              folder={folder}
              allFolders={desktop.profile.folders}
              libraryAssets={desktop.libraryAssets}
              shortcuts={[
                ...allDesktopShortcuts,
                ...desktop.allStoreItems
                  .filter((item) => !allDesktopShortcuts.some((sc) => sc.id === item.id))
                  .map((item) => ({
                    id: item.id,
                    label: item.shortcutLabel,
                    subtitle: item.category === 'game' ? 'Store Game' : 'User Tool',
                    iconKey: item.iconKey,
                    isStoreTool: true,
                  })),
              ]}
              cartridgeColors={desktop.profile.cartridgeColors}
              zIndex={880 + stackIdx}
              focused={isTop}
              initialOffset={folderWindowOffsetsRef.current[folder.id]}
              onFocus={() => focusFolderWindow(folder.id)}
              onClose={() => closeFolderWindow(folder.id)}
              onNavigateFolder={(fid) => openFolderWindow(fid)}
              onOpenApp={(id) => handleOpenDesktopShortcutById(id as AppId)}
              onMoveOutToDesktop={(folderId, itemId) =>
                desktop.removeItemFromFolder(folderId, itemId, undefined, true)
              }
              onRenameFolder={desktop.renameFolder}
              onChangeColor={desktop.recolorFolder}
              onDeleteFolder={(folderId) => {
                desktop.deleteFolder(folderId);
                closeFolderWindow(folderId);
              }}
              onDropLibraryPayload={handleDropLibraryPayloadToFolder}
              onDropExplorerPayload={handleDropExplorerPayloadToFolder}
              onImportExternalFilesToFolder={(files, fid) =>
                void handleImportExternalFilesToFolder(files, fid)
              }
              onUseLibraryAsset={handleUseLibraryAssetInProject}
              onEditLibraryAsset={handleEditLibraryAssetInTool}
              onPreviewLibraryWallpaper={handlePreviewLibraryWallpaper}
              onSetLibraryAssetAsWallpaper={handleSetLibraryAssetAsWallpaper}
              onRenameLibraryAsset={desktop.renameLibraryAsset}
              onDeleteLibraryAsset={desktop.deleteLibraryAsset}
              clipboard={clipboard}
              onCutItem={handleCutItem}
              onCopyItem={handleCopyItem}
              onPasteToPath={handlePasteToPath}
              onOpenContextMenu={setContextMenu}
            />
          );
        })}

        {newProjectOpen && (
          <Suspense fallback={null}>
            <LazyNewProjectModal
              open={newProjectOpen}
              existingCount={cart.projects.length}
              onCancel={() => setNewProjectOpen(false)}
              onCreate={(opts) => {
                cart.createNewProject(opts);
                handleChangeStageMode(resolveStageModeForAction('new-project'));
                setStageResetNonce((n) => n + 1);
                setNewProjectOpen(false);
              }}
            />
          </Suspense>
        )}
        {supportOpen && (
          <Suspense fallback={null}>
            <LazySupportModal
              open={supportOpen}
              onClose={() => setSupportOpen(false)}
              wobblyWindows={wobblyWindows}
            />
          </Suspense>
        )}
        <ContextMenu menu={contextMenu} onClose={() => setContextMenu(null)} />
      </main>

      <Taskbar
        windows={wm.windows}
        focusedWindowId={wm.focusedWindowId}
        shortcuts={desktop.desktopShortcuts}
        soundEnabled={desktop.profile.soundEnabled}
        masterVolume={masterVolume}
        syncStatus={desktop.syncStatus}
        fps={fps}
        openWindowCount={wm.windows.filter((w) => w.isOpen && !w.isMinimized).length}
        isStageOpen={isStageOpen}
        isStagePlaying={isStagePlaying}
        activeDiskTitle={cart.cartridge.title || 'Untitled'}
        localDriveStatus={desktop.localDriveState.status}
        localDriveFolderName={desktop.localDriveState.folderName}
        radioStatus={radio.status}
        radioVolume={radio.volume}
        radioMuted={radio.muted}
        radioStations={radio.stations}
        activeRadioStationId={radio.activeStation.id}
        getAudioTelemetry={radio.getAudioTelemetry}
        trashCount={desktop.profile.trashedItems.length}
        isTrashOpen={isTrashOpen}
        dropTargetTrash={dnd.dropTargetTrash}
        onToggleSound={() => {
          if (!desktop.profile.soundEnabled && masterVolume <= 0) {
            setMasterVolume(0.75);
          }
          desktop.toggleSound();
        }}
        onChangeMasterVolume={handleChangeMasterVolume}
        onToggleRadio={radio.togglePlayPause}
        onSelectRadioStation={(stationId) => radio.selectStation(stationId, true)}
        onTaskClick={wm.handleTaskbarClick}
        onOpenApp={handleOpenAppUnified}
        onOpenDisks={() => {
          setExplorerPathRequest({ path: '/cartridges', nonce: Date.now() });
          wm.openApp('craft-system');
        }}
        onOpenHardDrive={handleOpenDriveInExplorer}
        onOpenSupport={() => setSupportOpen(true)}
        onOpenTrashContextMenu={openTrashContextMenu}
        bootSplashActive={showConsoleBoot}
        bootIntroPhase={chromeIntroPhase}
        fddActivityNonce={wm.fddActivityNonce}
      />

      {crtEnabled && (
        <div
          aria-hidden="true"
          className="pulsar-os-scanlines pointer-events-none fixed inset-0 z-[1500]"
        />
      )}

      {showConsoleBoot && (
        <VicoBootSplash
          mode="console"
          onDone={() => setShowConsoleBoot(false)}
        />
      )}
      {screensaverActive && (
        <Suspense fallback={null}>
          <LazyRetroScreensaver
            active={screensaverActive}
            mode={screensaverMode}
            getAudioTelemetry={radio.getAudioTelemetry}
            onDismiss={() => setScreensaverActive(false)}
          />
        </Suspense>
      )}
      <OfflineIndicator />
    </div>
  );
}
