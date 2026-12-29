import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppId, StoreCatalogItem, WindowState } from '../../types/craft';
import {
  CRAFT_SCREEN_H,
  CRAFT_SCREEN_W,
  getCraftAppWindowPreset,
  OS_DESKTOP_EDGE_GAP,
  paintStudioWindowSize,
  STORE_DESKTOP_EDGE_GAP,
  storeWindowSizeForMode,
  windowSizeForScale,
  windowSizeForStage,
} from '../hardwareDisplay';

const CORE_WINDOW_IDS = new Set<string>([
  'craft-system',
  'craft-drive',
  'craft-project',
  'craft-stage',
  'craft-map',
  'craft-paint',
  'craft-hitbox',
  'craft-assets',
  'craft-store',
  'craft-publish',
  'craft-bbs',
  'desktop-prefs',
  'craft-blocks',
  'craft-sound',
  'craft-sfx',
  'craft-wave',
  'craft-fonts',
  'craft-text',
  'craft-monitor',
  'craft-help',
  'craft-trash',
]);

export const FULLSCREEN_DISABLED_WINDOW_IDS = new Set<string>([
  'craft-monitor',
  'craft-drive',
  'craft-project',
  'craft-assets',
  'craft-system',
  'craft-trash',
  'desktop-prefs',
]);

export function isWindowFullscreenAllowed(id: AppId): boolean {
  return !FULLSCREEN_DISABLED_WINDOW_IDS.has(id);
}

function measureDesktopArea(): { vw: number; vh: number } {
  if (typeof window === 'undefined') {
    return { vw: 1440, vh: 820 };
  }
  const desktopEl = document.querySelector<HTMLElement>('[data-craft-desktop="true"]');
  return {
    vw: desktopEl ? desktopEl.clientWidth : window.innerWidth,
    vh: desktopEl ? desktopEl.clientHeight : Math.max(460, window.innerHeight - 80),
  };
}

function computeStageWindowFrames(
  stageW: number,
  stageH: number,
  vw: number,
  vh: number
): {
  minSize: { width: number; height: number };
  normalSize: { width: number; height: number };
  maxSize: { width: number; height: number };
} {
  const raw1x = windowSizeForStage(stageW, stageH, 1);
  const minSize = {
    width: Math.max(460, raw1x.width),
    height: Math.max(300, raw1x.height),
  };
  const availW = Math.max(minSize.width, vw - 24);
  const availH = Math.max(minSize.height, vh - 24);

  let normalScale = 1;
  let normalSize = minSize;
  for (const s of [2, 1]) {
    const candidate = windowSizeForStage(stageW, stageH, s);
    if (
      candidate.width <= Math.min(720, availW) &&
      candidate.height <= availH
    ) {
      normalScale = s;
      normalSize = {
        width: Math.max(minSize.width, candidate.width),
        height: Math.max(minSize.height, candidate.height),
      };
      break;
    }
  }

  const targetDoubleScale = normalScale * 2;
  const doubleCandidate = windowSizeForStage(stageW, stageH, targetDoubleScale);
  const chromeW = doubleCandidate.width - stageW * targetDoubleScale;
  const chromeH = doubleCandidate.height - stageH * targetDoubleScale;
  let maxSize = doubleCandidate;
  if (doubleCandidate.width > availW || doubleCandidate.height > availH) {
    const maxCanvasScale = Math.min(
      (availW - chromeW) / Math.max(1, stageW),
      (availH - chromeH) / Math.max(1, stageH)
    );
    maxSize = {
      width: Math.max(minSize.width, Math.floor(stageW * maxCanvasScale) + chromeW),
      height: Math.max(minSize.height, Math.floor(stageH * maxCanvasScale) + chromeH),
    };
  }

  return { minSize, normalSize, maxSize };
}

export function buildDefaultWindows(
  stageRes: { width: number; height: number } = { width: CRAFT_SCREEN_W, height: CRAFT_SCREEN_H }
): WindowState[] {
  const { vw, vh } = measureDesktopArea();

  // Tier 1: Virtual Console Windows (Stage + User Cartridges)
  const stageFrames = computeStageWindowFrames(stageRes.width, stageRes.height, vw, vh);
  const consoleMin = stageFrames.minSize;
  const consoleSize = stageFrames.normalSize;
  const stageIs2x = false;

  // Tier 2: PULSAR & Studio Apps — tailored fluid resizable OS windows
  const systemSize = getCraftAppWindowPreset('craft-system', vw, vh);
  const driveSize = getCraftAppWindowPreset('craft-drive', vw, vh);
  const projectSize = getCraftAppWindowPreset('craft-project', vw, vh);
  const mapSize = getCraftAppWindowPreset('craft-map', vw, vh);
  const paintFixed = paintStudioWindowSize(vw, vh);
  const paintSize = {
    width: paintFixed.width,
    height: paintFixed.height,
    minWidth: 620,
    minHeight: 540,
  };
  const prefsSize = getCraftAppWindowPreset('desktop-prefs', vw, vh);
  const assetsSize = getCraftAppWindowPreset('craft-assets', vw, vh);
  const blocksSize = getCraftAppWindowPreset('craft-blocks', vw, vh);
  const soundSize = getCraftAppWindowPreset('craft-sound', vw, vh);
  const sfxSize = getCraftAppWindowPreset('craft-sfx', vw, vh);
  const waveSize = getCraftAppWindowPreset('craft-wave', vw, vh);
  const hitboxSize = getCraftAppWindowPreset('craft-hitbox', vw, vh);
  const fontsSize = getCraftAppWindowPreset('craft-fonts', vw, vh);
  const textSize = getCraftAppWindowPreset('craft-text', vw, vh);
  const monitorSize = getCraftAppWindowPreset('craft-monitor', vw, vh);
  const trashSize = getCraftAppWindowPreset('craft-trash', vw, vh);
  const bbsSize = getCraftAppWindowPreset('craft-bbs', vw, vh);
  const publishSize = getCraftAppWindowPreset('craft-publish', vw, vh);
  const helpSize = getCraftAppWindowPreset('craft-help', vw, vh);
  const storeSize = storeWindowSizeForMode(false, vw, vh);

  const stageX = Math.max(12, Math.min(126, vw - consoleSize.width - 12));
  const stageY = Math.max(12, Math.min(18, vh - consoleSize.height - 12));

  const fitsSideBySide = stageX + consoleSize.width + 20 + paintSize.width + 16 <= vw;
  const paintX = fitsSideBySide
    ? stageX + consoleSize.width + 20
    : Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vw - paintSize.width) / 2));
  const paintY = fitsSideBySide
    ? stageY
    : Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vh - paintSize.height) / 2));

  // Center the Store cleanly inside the viewport without clipping below taskbar
  const storeX = Math.max(
    STORE_DESKTOP_EDGE_GAP,
    Math.min(vw - storeSize.width - STORE_DESKTOP_EDGE_GAP, Math.round((vw - storeSize.width) / 2))
  );
  const storeY = Math.max(
    STORE_DESKTOP_EDGE_GAP,
    Math.min(vh - storeSize.height - STORE_DESKTOP_EDGE_GAP, Math.round((vh - storeSize.height) / 2))
  );

  return [
    {
      id: 'craft-system',
      title: 'Explorer',
      windowMode: 'editor',
      x: Math.max(132, Math.round((vw - systemSize.width) / 2) - 40),
      y: 40,
      width: systemSize.width,
      height: systemSize.height,
      minWidth: systemSize.minWidth,
      minHeight: systemSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 23,
    },
    {
      id: 'craft-drive',
      title: 'DH0: Local Hard Disk',
      windowMode: 'editor',
      x: Math.max(132, Math.round((vw - driveSize.width) / 2) + 20),
      y: Math.max(28, Math.round((vh - driveSize.height) / 2)),
      width: driveSize.width,
      height: driveSize.height,
      minWidth: driveSize.minWidth,
      minHeight: driveSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 23,
    },
    {
      id: 'craft-project',
      title: 'Project Properties',
      windowMode: 'editor',
      x: Math.max(132, Math.round((vw - projectSize.width) / 2)),
      y: Math.max(24, Math.round((vh - projectSize.height) / 2)),
      width: projectSize.width,
      height: projectSize.height,
      minWidth: projectSize.minWidth,
      minHeight: projectSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 23,
    },
    {
      id: 'craft-stage',
      title: 'Stage',
      windowMode: 'console',
      x: stageX,
      y: stageY,
      width: consoleSize.width,
      height: consoleSize.height,
      minWidth: consoleMin.width,
      minHeight: consoleMin.height,
      isOpen: false,
      isMinimized: false,
      isMaximized: stageIs2x,
      zIndex: 20,
    },
    {
      id: 'craft-map',
      title: 'Map Editor',
      windowMode: 'editor',
      x: Math.max(132, Math.round((vw - mapSize.width) / 2)),
      y: Math.max(24, Math.round((vh - mapSize.height) / 2)),
      width: mapSize.width,
      height: mapSize.height,
      minWidth: mapSize.minWidth,
      minHeight: mapSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 21,
    },
    {
      id: 'craft-paint',
      title: 'Paint',
      windowMode: 'editor',
      x: paintX,
      y: paintY,
      width: paintSize.width,
      height: paintSize.height,
      minWidth: paintSize.minWidth,
      minHeight: paintSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 21,
    },
    {
      id: 'craft-assets',
      title: 'Assets',
      windowMode: 'editor',
      x: Math.max(132, stageX + 24),
      y: Math.max(24, Math.min(vh - assetsSize.height - 16, stageY + consoleSize.height + 16)),
      width: assetsSize.width,
      height: assetsSize.height,
      minWidth: assetsSize.minWidth,
      minHeight: assetsSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 22,
    },
    {
      id: 'craft-store',
      title: 'Store',
      windowMode: 'editor',
      x: storeX,
      y: storeY,
      width: storeSize.width,
      height: storeSize.height,
      minWidth: 560,
      minHeight: 420,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 22,
    },
    {
      id: 'craft-publish',
      title: 'Publish',
      windowMode: 'editor',
      x: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vw - publishSize.width) / 2)),
      y: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vh - publishSize.height) / 2)),
      width: publishSize.width,
      height: publishSize.height,
      minWidth: publishSize.minWidth,
      minHeight: publishSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 23,
    },
    {
      id: 'craft-bbs',
      title: 'PULSAR BBS',
      windowMode: 'editor',
      x: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vw - bbsSize.width) / 2) + 24),
      y: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vh - bbsSize.height) / 2)),
      width: bbsSize.width,
      height: bbsSize.height,
      minWidth: bbsSize.minWidth,
      minHeight: bbsSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 22,
    },
    {
      id: 'craft-help',
      title: 'PULSAR Help',
      windowMode: 'editor',
      x: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vw - helpSize.width) / 2)),
      y: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vh - helpSize.height) / 2)),
      width: helpSize.width,
      height: helpSize.height,
      minWidth: helpSize.minWidth,
      minHeight: helpSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 25,
    },
    {
      id: 'desktop-prefs',
      title: 'Preferences',
      windowMode: 'editor',
      x: Math.max(132, Math.round((vw - prefsSize.width) / 2)),
      y: 62,
      width: prefsSize.width,
      height: prefsSize.height,
      minWidth: prefsSize.minWidth,
      minHeight: prefsSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 15,
    },
    {
      id: 'craft-blocks',
      title: 'Blocks',
      windowMode: 'editor',
      x: 170,
      y: 48,
      width: blocksSize.width,
      height: blocksSize.height,
      minWidth: blocksSize.minWidth,
      minHeight: blocksSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 14,
    },
    {
      id: 'craft-sound',
      title: 'Music',
      windowMode: 'editor',
      x: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vw - soundSize.width) / 2)),
      y: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vh - soundSize.height) / 2)),
      width: soundSize.width,
      height: soundSize.height,
      minWidth: soundSize.minWidth,
      minHeight: soundSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 13,
    },
    {
      id: 'craft-sfx',
      title: 'SFX Generator',
      windowMode: 'editor',
      x: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vw - sfxSize.width) / 2) - 24),
      y: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vh - sfxSize.height) / 2) - 12),
      width: sfxSize.width,
      height: sfxSize.height,
      minWidth: sfxSize.minWidth,
      minHeight: sfxSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 13,
    },
    {
      id: 'craft-wave',
      title: 'Wave Editor',
      windowMode: 'editor',
      x: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vw - waveSize.width) / 2) + 28),
      y: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vh - waveSize.height) / 2) + 18),
      width: waveSize.width,
      height: waveSize.height,
      minWidth: waveSize.minWidth,
      minHeight: waveSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 13,
    },
    {
      id: 'craft-hitbox',
      title: 'Hitbox Editor',
      windowMode: 'editor',
      x: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vw - hitboxSize.width) / 2) + 16),
      y: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vh - hitboxSize.height) / 2) + 10),
      width: hitboxSize.width,
      height: hitboxSize.height,
      minWidth: hitboxSize.minWidth,
      minHeight: hitboxSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 13,
    },
    {
      id: 'craft-fonts',
      title: 'Bitmap Fonts',
      windowMode: 'editor',
      x: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vw - fontsSize.width) / 2) - 10),
      y: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vh - fontsSize.height) / 2)),
      width: fontsSize.width,
      height: fontsSize.height,
      minWidth: fontsSize.minWidth,
      minHeight: fontsSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 12,
    },
    {
      id: 'craft-text',
      title: 'Notes',
      windowMode: 'editor',
      x: 210,
      y: 68,
      width: textSize.width,
      height: textSize.height,
      minWidth: textSize.minWidth,
      minHeight: textSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 13,
    },
    {
      id: 'craft-monitor',
      title: 'Monitor',
      windowMode: 'editor',
      x: 256,
      y: 84,
      width: monitorSize.width,
      height: monitorSize.height,
      minWidth: monitorSize.minWidth,
      minHeight: monitorSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 12,
    },
    {
      id: 'craft-trash',
      title: 'Trash',
      windowMode: 'editor',
      x: Math.max(132, Math.round((vw - trashSize.width) / 2) + 32),
      y: Math.max(48, Math.round((vh - trashSize.height) / 2)),
      width: trashSize.width,
      height: trashSize.height,
      minWidth: trashSize.minWidth,
      minHeight: trashSize.minHeight,
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 24,
    },
  ];
}

export interface WindowDodgeState {
  x: number;
  y: number;
  scale: number;
  phase: 'part' | 'settle';
}

const DODGE_PART_MS = 170;
const DODGE_TOTAL_MS = 540;

function windowsOverlap(a: WindowState, b: WindowState): boolean {
  const overlapX = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const overlapY = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return overlapX > 8 && overlapY > 8;
}

function computeCompizDodgeMap(
  target: WindowState,
  covering: WindowState[]
): Record<string, WindowDodgeState> {
  const next: Record<string, WindowDodgeState> = {};
  let sumDirX = 0;
  let sumDirY = 0;

  for (const c of covering) {
    const distLeft = c.x + c.width - target.x;
    const distRight = target.x + target.width - c.x;
    const distUp = c.y + c.height - target.y;
    const distDown = target.y + target.height - c.y;

    const candidates = [
      { dir: 'left' as const, dist: distLeft },
      { dir: 'right' as const, dist: distRight },
      { dir: 'up' as const, dist: distUp },
      { dir: 'down' as const, dist: distDown },
    ];
    candidates.sort((a, b) => a.dist - b.dist);
    const best = candidates[0];
    const travel = Math.max(76, Math.min(220, Math.round(best.dist + 22)));

    let dx = 0;
    let dy = 0;
    if (best.dir === 'left') {
      dx = -travel;
      sumDirX -= 1;
    } else if (best.dir === 'right') {
      dx = travel;
      sumDirX += 1;
    } else if (best.dir === 'up') {
      dy = -travel;
      sumDirY -= 1;
    } else {
      dy = travel;
      sumDirY += 1;
    }

    next[c.id] = { x: dx, y: dy, scale: 0.976, phase: 'part' };
  }

  // Target steps subtly in the opposing direction as foreground windows part
  const counterX = sumDirX === 0 ? 0 : Math.sign(-sumDirX) * 26;
  const counterY = sumDirY === 0 ? 0 : Math.sign(-sumDirY) * 22;
  next[target.id] = { x: counterX, y: counterY, scale: 1.022, phase: 'part' };

  return next;
}

export function useWindowManager(
  allStoreItems: StoreCatalogItem[],
  stageResolution: { width: number; height: number } = {
    width: CRAFT_SCREEN_W,
    height: CRAFT_SCREEN_H,
  },
  compizDodgeEnabled = true
) {
  const stageResRef = useRef(stageResolution);
  stageResRef.current = stageResolution;
  const compizDodgeRef = useRef(compizDodgeEnabled);
  compizDodgeRef.current = compizDodgeEnabled;
  const activeDodgeTargetRef = useRef<AppId | null>(null);

  const [windows, setWindows] = useState<WindowState[]>(() =>
    buildDefaultWindows(stageResolution)
  );
  const windowsRef = useRef(windows);
  windowsRef.current = windows;

  const [focusedWindowId, setFocusedWindowId] = useState<AppId | null>('craft-stage');
  const focusedWindowIdRef = useRef<AppId | null>(focusedWindowId);
  focusedWindowIdRef.current = focusedWindowId;
  const [fullscreenWindowId, setFullscreenWindowId] = useState<AppId | null>(null);
  const [fddActivityNonce, setFddActivityNonce] = useState<number>(0);
  const fullscreenWindowIdRef = useRef<AppId | null>(fullscreenWindowId);
  fullscreenWindowIdRef.current = fullscreenWindowId;

  const triggerFddActivity = useCallback(() => {
    setFddActivityNonce((n) => n + 1);
  }, []);
  const wasNativeFsRef = useRef(false);
  const [transitionIntents, setTransitionIntents] = useState<Record<string, 'open' | 'restore' | 'minimize' | 'close'>>({});
  const [dodgeStates, setDodgeStates] = useState<Record<string, WindowDodgeState>>({});
  const zCounterRef = useRef(30);
  const dodgeTimersRef = useRef<number[]>([]);
  const userCustomizedLayoutRef = useRef(false);
  const initialVwRef = useRef(typeof window !== 'undefined' ? window.innerWidth : 1440);

  const clearDodgeTimers = useCallback(() => {
    for (const timerId of dodgeTimersRef.current) {
      window.clearTimeout(timerId);
    }
    dodgeTimersRef.current = [];
    activeDodgeTargetRef.current = null;
  }, []);

  useEffect(() => {
    if (!compizDodgeEnabled) {
      clearDodgeTimers();
      setDodgeStates({});
    }
  }, [compizDodgeEnabled, clearDodgeTimers]);

  const exitWindowFullscreen = useCallback(() => {
    wasNativeFsRef.current = false;
    setFullscreenWindowId(null);
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const enterWindowFullscreen = useCallback(
    (id: AppId, useNativeBrowserFs = false) => {
      if (!isWindowFullscreenAllowed(id)) return;
      clearDodgeTimers();
      setDodgeStates({});
      zCounterRef.current += 1;
      const nextZ = zCounterRef.current;
      setFocusedWindowId(id);
      setWindows((prev) =>
        prev.map((w) => (w.id === id ? { ...w, zIndex: nextZ, isMinimized: false } : w))
      );
      setFullscreenWindowId(id);

      if (useNativeBrowserFs) {
        const rootEl = typeof document !== 'undefined' ? document.documentElement : null;
        if (rootEl && typeof rootEl.requestFullscreen === 'function' && !document.fullscreenElement) {
          wasNativeFsRef.current = true;
          rootEl.requestFullscreen().catch(() => {
            wasNativeFsRef.current = false;
          });
        }
      }
    },
    [clearDodgeTimers]
  );

  const cycleFullscreenWindow = useCallback(
    (direction: -1 | 1) => {
      const candidates = windowsRef.current.filter(
        (w) => w.isOpen && !w.isMinimized && isWindowFullscreenAllowed(w.id)
      );
      if (candidates.length <= 1) return;
      const currentId = fullscreenWindowIdRef.current ?? focusedWindowIdRef.current;
      const curIdx = candidates.findIndex((w) => w.id === currentId);
      const nextIdx =
        curIdx === -1
          ? 0
          : (curIdx + direction + candidates.length) % candidates.length;
      const nextWin = candidates[nextIdx];
      if (!nextWin || nextWin.id === currentId) return;

      clearDodgeTimers();
      setDodgeStates({});
      zCounterRef.current += 1;
      const nextZ = zCounterRef.current;
      setFocusedWindowId(nextWin.id);
      setWindows((prev) =>
        prev.map((w) => (w.id === nextWin.id ? { ...w, zIndex: nextZ, isMinimized: false } : w))
      );
      setFullscreenWindowId(nextWin.id);
    },
    [clearDodgeTimers]
  );

  useEffect(() => {
    const onFullscreenChange = () => {
      if (document.fullscreenElement) {
        if (fullscreenWindowIdRef.current) {
          wasNativeFsRef.current = true;
        }
      } else if (wasNativeFsRef.current) {
        wasNativeFsRef.current = false;
        setFullscreenWindowId(null);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      clearDodgeTimers();
      if (typeof document !== 'undefined' && wasNativeFsRef.current && document.fullscreenElement) {
        wasNativeFsRef.current = false;
        document.exitFullscreen?.().catch(() => {});
      }
    };
  }, [clearDodgeTimers]);

  // Sync Stage window frame smoothly whenever Project Properties changes Stage resolution
  useEffect(() => {
    const { width: stageW, height: stageH } = stageResolution;
    const { vw, vh } = measureDesktopArea();
    const { minSize, normalSize, maxSize } = computeStageWindowFrames(stageW, stageH, vw, vh);
    setWindows((prev) =>
      prev.map((w) => {
        if (w.id !== 'craft-stage') return w;
        const target = w.isMaximized ? maxSize : normalSize;
        const nextW = Math.min(target.width, Math.max(minSize.width, vw - 24));
        const nextH = Math.min(target.height, Math.max(minSize.height, vh - 24));
        return {
          ...w,
          width: nextW,
          height: nextH,
          minWidth: minSize.width,
          minHeight: minSize.height,
          x: Math.max(12, Math.min(w.x, Math.max(12, vw - nextW - 12))),
          y: Math.max(12, Math.min(w.y, Math.max(12, vh - nextH - 12))),
        };
      })
    );
  }, [stageResolution.width, stageResolution.height]);

  // If preview boots in a narrow split pane and then expands to wide/4K fullscreen,
  // re-fit default rects without ever closing user-opened windows (Assets, Project, Blocks, etc.),
  // and keep all open windows cleanly inside the desktop bounds.
  useEffect(() => {
    const handleViewportResize = () => {
      const { vw, vh } = measureDesktopArea();
      const inDocFullscreen =
        typeof document !== 'undefined' && Boolean(document.fullscreenElement);

      if (
        !inDocFullscreen &&
        !userCustomizedLayoutRef.current &&
        Math.abs(vw - initialVwRef.current) >= 280
      ) {
        initialVwRef.current = vw;
        const freshDefaults = buildDefaultWindows(stageResRef.current);
        const byId = new Map(freshDefaults.map((d) => [d.id, d]));
        setWindows((prev) =>
          prev.map((w) => {
            const def = byId.get(w.id);
            if (!def) return w;
            return {
              ...def,
              isOpen: w.isOpen,
              isMinimized: w.isMinimized,
              isMaximized: w.id === 'craft-stage' ? def.isMaximized : w.isMaximized,
              zIndex: w.zIndex,
              lastAction: w.lastAction,
            };
          })
        );
        return;
      }

      setWindows((prev) =>
        prev.map((w) => {
          if (w.id === 'craft-store') {
            const nextSize = storeWindowSizeForMode(w.isMaximized, vw, vh);
            if (w.isMaximized) {
              return {
                ...w,
                x: Math.max(12, Math.round((vw - nextSize.width) / 2)),
                y: STORE_DESKTOP_EDGE_GAP,
                width: nextSize.width,
                height: nextSize.height,
              };
            }
            const clampedH = nextSize.height;
            const maxY = Math.max(STORE_DESKTOP_EDGE_GAP, vh - clampedH - STORE_DESKTOP_EDGE_GAP);
            return {
              ...w,
              height: clampedH,
              y: Math.max(STORE_DESKTOP_EDGE_GAP, Math.min(w.y, maxY)),
            };
          }
          if (!w.isOpen || w.isMinimized) return w;
          const clampedW = Math.min(w.width, Math.max(w.minWidth, vw - OS_DESKTOP_EDGE_GAP * 2));
          const clampedH = Math.min(w.height, Math.max(w.minHeight, vh - OS_DESKTOP_EDGE_GAP * 2));
          const maxX = Math.max(OS_DESKTOP_EDGE_GAP, vw - clampedW - OS_DESKTOP_EDGE_GAP);
          const maxY = Math.max(OS_DESKTOP_EDGE_GAP, vh - clampedH - OS_DESKTOP_EDGE_GAP);
          const nextX = Math.max(OS_DESKTOP_EDGE_GAP, Math.min(w.x, maxX));
          const nextY = Math.max(OS_DESKTOP_EDGE_GAP, Math.min(w.y, maxY));
          if (nextX === w.x && nextY === w.y && clampedW === w.width && clampedH === w.height) {
            return w;
          }
          return {
            ...w,
            x: nextX,
            y: nextY,
            width: clampedW,
            height: clampedH,
          };
        })
      );
    };
    window.addEventListener('resize', handleViewportResize);
    return () => window.removeEventListener('resize', handleViewportResize);
  }, []);

  const focusWindow = useCallback(
    (id: AppId) => {
      if (fullscreenWindowIdRef.current && fullscreenWindowIdRef.current !== id) {
        exitWindowFullscreen();
      }
      const current = windowsRef.current;
      const target = current.find((w) => w.id === id);
      if (
        target &&
        target.isOpen &&
        !target.isMinimized &&
        focusedWindowIdRef.current === id &&
        (activeDodgeTargetRef.current === id ||
          !current.some(
            (w) => w.id !== id && w.isOpen && !w.isMinimized && w.zIndex > target.zIndex
          ))
      ) {
        return;
      }

      const covering =
        target && target.isOpen && !target.isMinimized
          ? current.filter(
              (w) =>
                w.id !== id &&
                w.isOpen &&
                !w.isMinimized &&
                w.zIndex > target.zIndex &&
                windowsOverlap(target, w)
            )
          : [];

      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (
        compizDodgeRef.current &&
        !reducedMotion &&
        !fullscreenWindowIdRef.current &&
        target &&
        covering.length > 0
      ) {
        clearDodgeTimers();
        activeDodgeTargetRef.current = id;
        const partMap = computeCompizDodgeMap(target, covering);
        setFocusedWindowId(id);
        setDodgeStates(partMap);

        const swapTimer = window.setTimeout(() => {
          zCounterRef.current += 1;
          const nextZ = zCounterRef.current;
          setWindows((prev) =>
            prev.map((w) => (w.id === id ? { ...w, zIndex: nextZ, isMinimized: false } : w))
          );
          setDodgeStates((prev) => {
            const settle: Record<string, WindowDodgeState> = {};
            for (const key of Object.keys(prev)) {
              settle[key] = { x: 0, y: 0, scale: 1, phase: 'settle' };
            }
            return settle;
          });
        }, DODGE_PART_MS);

        const cleanupTimer = window.setTimeout(() => {
          setDodgeStates({});
          activeDodgeTargetRef.current = null;
          dodgeTimersRef.current = [];
        }, DODGE_TOTAL_MS);

        dodgeTimersRef.current = [swapTimer, cleanupTimer];
        return;
      }

      clearDodgeTimers();
      setDodgeStates({});
      zCounterRef.current += 1;
      const nextZ = zCounterRef.current;
      setFocusedWindowId(id);
      setWindows((prev) =>
        prev.map((w) => {
          if (w.id !== id) return w;
          const wasMinimized = w.isMinimized;
          if (wasMinimized) {
            setTransitionIntents((intents) => ({ ...intents, [id]: 'restore' }));
          }
          return {
            ...w,
            zIndex: nextZ,
            isMinimized: false,
            lastAction: wasMinimized ? 'restore' : w.lastAction,
          };
        })
      );
    },
    [clearDodgeTimers, exitWindowFullscreen]
  );

  const openApp = useCallback(
    (id: AppId) => {
      const prevFsId = fullscreenWindowIdRef.current;
      const prevFsWin = prevFsId ? windowsRef.current.find((w) => w.id === prevFsId) : undefined;
      const existingWin = windowsRef.current.find((w) => w.id === id);
      const isExplorerOrFreshLoad =
        id === 'craft-system' ||
        !existingWin ||
        !existingWin.isOpen ||
        existingWin.isMinimized;
      if (isExplorerOrFreshLoad) {
        triggerFddActivity();
      }
      const keepToolFullscreen = Boolean(
        prevFsId &&
        prevFsId !== id &&
        prevFsWin?.windowMode === 'editor' &&
        existingWin?.windowMode === 'editor' &&
        isWindowFullscreenAllowed(id)
      );

      if (prevFsId && prevFsId !== id && !keepToolFullscreen) {
        exitWindowFullscreen();
      }
      if (existingWin && existingWin.isOpen && !existingWin.isMinimized) {
        if (keepToolFullscreen) {
          clearDodgeTimers();
          setDodgeStates({});
          zCounterRef.current += 1;
          const nextZ = zCounterRef.current;
          setFocusedWindowId(id);
          setWindows((prev) =>
            prev.map((w) => (w.id === id ? { ...w, zIndex: nextZ, isMinimized: false } : w))
          );
          setFullscreenWindowId(id);
          return;
        }
        focusWindow(id);
        return;
      }
      clearDodgeTimers();
      setDodgeStates({});
      zCounterRef.current += 1;
      const nextZ = zCounterRef.current;
      setFocusedWindowId(id);
      if (keepToolFullscreen) {
        setFullscreenWindowId(id);
      }

      setWindows((prev) => {
        const exists = prev.find((w) => w.id === id);
        if (exists) {
          const action = exists.isMinimized ? 'restore' : 'open';
          setTransitionIntents((intents) => ({ ...intents, [id]: action }));
          if (id === 'craft-store') {
            const { vw, vh } = measureDesktopArea();
            const fit = storeWindowSizeForMode(exists.isMaximized, vw, vh);
            const safeY = exists.isMaximized
              ? STORE_DESKTOP_EDGE_GAP
              : Math.max(
                  STORE_DESKTOP_EDGE_GAP,
                  Math.min(exists.y, vh - fit.height - STORE_DESKTOP_EDGE_GAP)
                );
            const safeX = exists.isMaximized
              ? Math.max(12, Math.round((vw - fit.width) / 2))
              : Math.max(12, Math.min(exists.x, Math.max(12, vw - fit.width - 12)));
            return prev.map((w) =>
              w.id === id
                ? {
                    ...w,
                    x: safeX,
                    y: safeY,
                    width: fit.width,
                    height: fit.height,
                    isOpen: true,
                    isMinimized: false,
                    zIndex: nextZ,
                    lastAction: action,
                  }
                : w
            );
          }
          if (id === 'desktop-prefs' || id === 'craft-monitor') {
            const { vw, vh } = measureDesktopArea();
            const fixedPreset = getCraftAppWindowPreset(id, vw, vh);
            const maxX = Math.max(OS_DESKTOP_EDGE_GAP, vw - fixedPreset.width - OS_DESKTOP_EDGE_GAP);
            const maxY = Math.max(OS_DESKTOP_EDGE_GAP, vh - fixedPreset.height - OS_DESKTOP_EDGE_GAP);
            return prev.map((w) =>
              w.id === id
                ? {
                    ...w,
                    x: Math.max(OS_DESKTOP_EDGE_GAP, Math.min(exists.x, maxX)),
                    y: Math.max(OS_DESKTOP_EDGE_GAP, Math.min(exists.y, maxY)),
                    width: fixedPreset.width,
                    height: fixedPreset.height,
                    minWidth: fixedPreset.minWidth,
                    minHeight: fixedPreset.minHeight,
                    isOpen: true,
                    isMinimized: false,
                    isMaximized: false,
                    zIndex: nextZ,
                    lastAction: action,
                  }
                : w
            );
          }
          return prev.map((w) =>
            w.id === id
              ? { ...w, isOpen: true, isMinimized: false, zIndex: nextZ, lastAction: action }
              : w
          );
        }

        // Every user-created Store tool or game runs strictly in 640x360 Fantasy Console mode
        setTransitionIntents((intents) => ({ ...intents, [id]: 'open' }));
        const storeItem = allStoreItems.find((item) => item.id === id);
        const offset = (prev.length % 5) * 26;
        const toolSize = windowSizeForScale(1);
        const newWin: WindowState = {
          id,
          title: storeItem ? storeItem.title : String(id),
          windowMode: 'console',
          x: 200 + offset,
          y: 72 + offset,
          width: toolSize.width,
          height: toolSize.height,
          minWidth: toolSize.width,
          minHeight: toolSize.height,
          isOpen: true,
          isMinimized: false,
          isMaximized: false,
          zIndex: nextZ,
          lastAction: 'open',
        };
        return [...prev, newWin];
      });
    },
    [allStoreItems, clearDodgeTimers, exitWindowFullscreen, focusWindow, triggerFddActivity]
  );

  // Closing a dynamic plugin window removes it from state completely to free memory
  const closeWindow = useCallback(
    (id: AppId) => {
      if (fullscreenWindowIdRef.current === id) {
        exitWindowFullscreen();
      }
      clearDodgeTimers();
      setDodgeStates({});
      setTransitionIntents((intents) => ({ ...intents, [id]: 'close' }));
      setWindows((prev) => {
        if (!CORE_WINDOW_IDS.has(id)) {
          return prev.filter((w) => w.id !== id);
        }
        return prev.map((w) =>
          w.id === id ? { ...w, isOpen: false, lastAction: 'close' } : w
        );
      });
      setFocusedWindowId((cur) => (cur === id ? null : cur));
    },
    [clearDodgeTimers, exitWindowFullscreen]
  );

  const minimizeWindow = useCallback(
    (id: AppId) => {
      if (fullscreenWindowIdRef.current === id) {
        exitWindowFullscreen();
      }
      clearDodgeTimers();
      setDodgeStates({});
      setTransitionIntents((intents) => ({ ...intents, [id]: 'minimize' }));
      setWindows((prev) =>
        prev.map((w) =>
          w.id === id ? { ...w, isMinimized: true, lastAction: 'minimize' } : w
        )
      );
      setFocusedWindowId((cur) => (cur === id ? null : cur));
    },
    [clearDodgeTimers, exitWindowFullscreen]
  );

  const toggleMaximizeWindow = useCallback((id: AppId) => {
    userCustomizedLayoutRef.current = true;
    const { vw, vh } = measureDesktopArea();

    setWindows((prev) =>
      prev.map((w) => {
        if (w.id !== id) return w;
        if (id === 'desktop-prefs' || id === 'craft-monitor') return w;

        // PULSAR Store explicit exception: 1× tall (640×~720) <-> 2× wide (1280px) × full desktop height minus top/bottom gaps
        if (id === 'craft-store') {
          if (w.isMaximized) {
            const tall1x = storeWindowSizeForMode(false, vw, vh);
            const restored = w.restoreRect ?? {
              x: Math.max(126, Math.round((vw - tall1x.width) / 2)),
              y: STORE_DESKTOP_EDGE_GAP,
              width: tall1x.width,
              height: tall1x.height,
            };
            const maxY = Math.max(STORE_DESKTOP_EDGE_GAP, vh - tall1x.height - STORE_DESKTOP_EDGE_GAP);
            return {
              ...w,
              x: Math.max(12, Math.min(restored.x, Math.max(12, vw - tall1x.width - 12))),
              y: Math.max(STORE_DESKTOP_EDGE_GAP, Math.min(restored.y, maxY)),
              width: tall1x.width,
              height: tall1x.height,
              isMaximized: false,
              restoreRect: undefined,
            };
          }

          const zoomedStore = storeWindowSizeForMode(true, vw, vh);
          return {
            ...w,
            restoreRect: { x: w.x, y: w.y, width: w.width, height: w.height },
            x: Math.max(12, Math.round((vw - zoomedStore.width) / 2)),
            y: STORE_DESKTOP_EDGE_GAP,
            width: zoomedStore.width,
            height: zoomedStore.height,
            isMaximized: true,
          };
        }

        // PULSAR & Studio Editor Apps: real workspace maximize (expands usable space instead of 2× zoom)
        if (w.windowMode === 'editor') {
          if (w.isMaximized) {
            const preset = getCraftAppWindowPreset(w.id, vw, vh);
            const restored = w.restoreRect ?? {
              x: Math.max(126, Math.round((vw - preset.width) / 2)),
              y: 44,
              width: preset.width,
              height: preset.height,
            };
            const clampedW = Math.min(restored.width, Math.max(w.minWidth, vw - OS_DESKTOP_EDGE_GAP * 2));
            const clampedH = Math.min(restored.height, Math.max(w.minHeight, vh - OS_DESKTOP_EDGE_GAP * 2));
            return {
              ...w,
              x: Math.max(OS_DESKTOP_EDGE_GAP, Math.min(restored.x, Math.max(OS_DESKTOP_EDGE_GAP, vw - clampedW - OS_DESKTOP_EDGE_GAP))),
              y: Math.max(OS_DESKTOP_EDGE_GAP, Math.min(restored.y, Math.max(OS_DESKTOP_EDGE_GAP, vh - clampedH - OS_DESKTOP_EDGE_GAP))),
              width: clampedW,
              height: clampedH,
              isMaximized: false,
              restoreRect: undefined,
            };
          }

          const preset = getCraftAppWindowPreset(w.id, vw, vh);
          const availW = Math.max(w.minWidth, vw - OS_DESKTOP_EDGE_GAP * 2);
          const availH = Math.max(w.minHeight, vh - OS_DESKTOP_EDGE_GAP * 2);
          const targetW = preset.maxMaximizeWidth
            ? Math.min(availW, preset.maxMaximizeWidth)
            : availW;
          const targetH = preset.maxMaximizeHeight
            ? Math.min(availH, preset.maxMaximizeHeight)
            : availH;
          return {
            ...w,
            restoreRect: { x: w.x, y: w.y, width: w.width, height: w.height },
            x: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vw - targetW) / 2)),
            y: Math.max(OS_DESKTOP_EDGE_GAP, Math.round((vh - targetH) / 2)),
            width: targetW,
            height: targetH,
            isMaximized: true,
          };
        }

        // Virtual Console Apps (Stage uses crisp integer multi-scale frames; User Cartridges keep 1× <-> 2×)
        if (w.id === 'craft-stage') {
          const { minSize, normalSize, maxSize } = computeStageWindowFrames(
            stageResRef.current.width,
            stageResRef.current.height,
            vw,
            vh
          );

          if (w.isMaximized) {
            const restored = w.restoreRect ?? {
              x: w.x,
              y: w.y,
              width: normalSize.width,
              height: normalSize.height,
            };
            const restoredW = Math.min(
              Math.max(minSize.width, restored.width),
              Math.max(minSize.width, vw - 24)
            );
            const restoredH = Math.min(
              Math.max(minSize.height, restored.height),
              Math.max(minSize.height, vh - 24)
            );
            return {
              ...w,
              x: Math.max(12, Math.min(restored.x, Math.max(12, vw - restoredW - 12))),
              y: Math.max(12, Math.min(restored.y, Math.max(12, vh - restoredH - 12))),
              width: restoredW,
              height: restoredH,
              minWidth: minSize.width,
              minHeight: minSize.height,
              isMaximized: false,
              restoreRect: undefined,
            };
          }

          const clampedMaxW = Math.min(maxSize.width, Math.max(minSize.width, vw - 24));
          const clampedMaxH = Math.min(maxSize.height, Math.max(minSize.height, vh - 24));
          return {
            ...w,
            restoreRect: { x: w.x, y: w.y, width: w.width, height: w.height },
            x: Math.max(12, Math.round((vw - clampedMaxW) / 2)),
            y: Math.max(12, Math.round((vh - clampedMaxH) / 2)),
            width: clampedMaxW,
            height: clampedMaxH,
            minWidth: minSize.width,
            minHeight: minSize.height,
            isMaximized: true,
          };
        }

        const console1x = windowSizeForScale(1);
        const console2x = windowSizeForScale(2);

        if (w.isMaximized) {
          const restored = w.restoreRect ?? {
            x: w.x,
            y: w.y,
            width: console1x.width,
            height: console1x.height,
          };
          return {
            ...w,
            x: restored.x,
            y: restored.y,
            width: console1x.width,
            height: console1x.height,
            isMaximized: false,
            restoreRect: undefined,
          };
        }

        const clamped2xW = Math.min(console2x.width, Math.max(console1x.width, vw - 24));
        const clamped2xH = Math.min(console2x.height, Math.max(console1x.height, vh - 24));
        return {
          ...w,
          restoreRect: { x: w.x, y: w.y, width: w.width, height: w.height },
          x: Math.max(12, Math.round((vw - clamped2xW) / 2)),
          y: Math.max(12, Math.round((vh - clamped2xH) / 2)),
          width: clamped2xW,
          height: clamped2xH,
          isMaximized: true,
        };
      })
    );
  }, []);

  const moveWindow = useCallback((id: AppId, x: number, y: number) => {
    userCustomizedLayoutRef.current = true;
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, x, y } : w)));
  }, []);

  const resizeWindow = useCallback((id: AppId, width: number, height: number) => {
    if (id === 'desktop-prefs' || id === 'craft-monitor') return;
    userCustomizedLayoutRef.current = true;
    setWindows((prev) =>
      prev.map((w) =>
        w.id === id ? { ...w, width, height, isMaximized: false, restoreRect: undefined } : w
      )
    );
  }, []);

  const handleTaskbarClick = useCallback(
    (id: AppId) => {
      const target = windows.find((w) => w.id === id);
      if (!target) return;
      if (target.isMinimized || focusedWindowId !== id) {
        focusWindow(id);
      } else {
        minimizeWindow(id);
      }
    },
    [windows, focusedWindowId, focusWindow, minimizeWindow]
  );

  const resetWindows = useCallback(() => {
    exitWindowFullscreen();
    clearDodgeTimers();
    setDodgeStates({});
    userCustomizedLayoutRef.current = false;
    initialVwRef.current = typeof window !== 'undefined' ? window.innerWidth : 1440;
    setTransitionIntents({});
    setWindows(buildDefaultWindows(stageResRef.current));
    setFocusedWindowId('craft-stage');
  }, [clearDodgeTimers, exitWindowFullscreen]);

  return {
    windows,
    focusedWindowId,
    fullscreenWindowId,
    fddActivityNonce,
    triggerFddActivity,
    transitionIntents,
    dodgeStates,
    focusWindow,
    openApp,
    closeWindow,
    minimizeWindow,
    toggleMaximizeWindow,
    moveWindow,
    resizeWindow,
    handleTaskbarClick,
    enterWindowFullscreen,
    exitWindowFullscreen,
    cycleFullscreenWindow,
    resetWindows,
  };
}
