import { useCallback, useEffect, useMemo, useRef, useState, type SetStateAction } from 'react';
import {
  DEFAULT_CARTRIDGE_ID,
  createNewBlankCartridge,
  getDefaultCartridge,
  storageAdapter,
} from '../../lib/storageAdapter';
import {
  clampStageResolution,
  extractProjectConfig,
  getDefaultProjectProperties,
  loadProjectProperties,
  mergeProjectConfigIntoProps,
  saveProjectProperties,
} from '../../lib/projectProperties';
import {
  MAX_PROJECT_ASSETS,
  extractSpriteFromAsset,
  generateAssetId,
  sanitizeProjectAsset,
} from '../../lib/projectAssets';
import {
  sanitizeBlocklyWorkspaces,
  sanitizeProjectConfig,
  sanitizeSceneTilemap,
} from '../../lib/tilemapCodec';
import { sanitizeColorCycles } from '../../lib/ehbColorCycle';
import { craftBlockRuntime } from '../../lib/blockRuntime';
import { soundEngine } from '../../lib/soundEngine';
import { parseCartridgeImport } from '../cartridgeFormat';
import { mergeCartridgeWithLocalBlockly } from '../cartridgeBlocklyMerge';
import {
  normalizeSpriteSize,
  type CartridgeBackdrop,
  type CartridgeProjectConfig,
  type CartridgeShellColor,
  type ColorCycleRange,
  type CraftCartridge,
  type ProjectAsset,
  type SavedPaintLayer,
  type SceneTilemap,
  type SpriteSize,
  type StageConfig,
  type StoreCartridgeSnapshot,
} from '../../types/craft';

const PROPS_STORAGE_PREFIX = 'pulsar_project_props_v1_';
const BLOCKLY_STORAGE_PREFIX = 'pulsar_blockly_v2_';
const SAVE_STORAGE_PREFIX = 'pulsar_save_v1_';
const PERSIST_DEBOUNCE_MS = 350;

function hasZipMagicBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07)
  );
}

function shallowStringRecordEqual(
  a: Record<string, string> | undefined,
  b: Record<string, string> | undefined
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  for (let i = 0; i < aKeys.length; i += 1) {
    const k = aKeys[i];
    if (a[k] !== b[k]) return false;
  }
  return true;
}

function sceneTilemapEqual(a: SceneTilemap | undefined, b: SceneTilemap | null): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  if (
    a.cols !== b.cols ||
    a.rows !== b.rows ||
    a.tileSize !== b.tileSize ||
    a.tilesRle !== b.tilesRle ||
    (a.fgTilesRle ?? '') !== (b.fgTilesRle ?? '') ||
    a.solidRle !== b.solidRle ||
    a.palette.length !== b.palette.length
  ) {
    return false;
  }
  for (let i = 0; i < a.palette.length; i += 1) {
    if (a.palette[i] !== b.palette[i]) return false;
  }
  const aObjs = a.objects ?? [];
  const bObjs = b.objects ?? [];
  if (aObjs.length !== bObjs.length) return false;
  if (aObjs.length > 0 && JSON.stringify(aObjs) !== JSON.stringify(bObjs)) {
    return false;
  }
  const aTriggers = a.triggers ?? [];
  const bTriggers = b.triggers ?? [];
  if (aTriggers.length !== bTriggers.length) return false;
  if (aTriggers.length > 0 && JSON.stringify(aTriggers) !== JSON.stringify(bTriggers)) {
    return false;
  }
  return true;
}

function clearProjectLocalSidecars(projectId: string): void {
  try {
    window.localStorage.removeItem(`${PROPS_STORAGE_PREFIX}${projectId}`);
    window.localStorage.removeItem(`${SAVE_STORAGE_PREFIX}${projectId}`);
    const prefix = `${BLOCKLY_STORAGE_PREFIX}${projectId}__`;
    const legacyKey = `${BLOCKLY_STORAGE_PREFIX}${projectId}`;
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && (k === legacyKey || k.startsWith(prefix))) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore storage errors
  }
}

function cloneProjectLocalSidecars(sourceId: string, targetId: string): void {
  try {
    const propsRaw = window.localStorage.getItem(`${PROPS_STORAGE_PREFIX}${sourceId}`);
    if (propsRaw) {
      window.localStorage.setItem(`${PROPS_STORAGE_PREFIX}${targetId}`, propsRaw);
    }
    const saveRaw = window.localStorage.getItem(`${SAVE_STORAGE_PREFIX}${sourceId}`);
    if (saveRaw) {
      window.localStorage.setItem(`${SAVE_STORAGE_PREFIX}${targetId}`, saveRaw);
    }
    const sourcePrefix = `${BLOCKLY_STORAGE_PREFIX}${sourceId}__`;
    const targetPrefix = `${BLOCKLY_STORAGE_PREFIX}${targetId}__`;
    const entries: Array<[string, string]> = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(sourcePrefix)) {
        const val = window.localStorage.getItem(k);
        if (val !== null) {
          entries.push([`${targetPrefix}${k.slice(sourcePrefix.length)}`, val]);
        }
      }
    }
    entries.forEach(([k, v]) => window.localStorage.setItem(k, v));
  } catch {
    // ignore storage errors
  }
}

export interface CreateProjectOptions {
  title: string;
  spriteSize?: SpriteSize;
  stageWidth?: number;
  stageHeight?: number;
}

export function useCartridge(onNotify?: (msg: string) => void) {
  const [initialBoot] = useState<{ projects: CraftCartridge[]; activeId: string }>(() => {
    const loaded = storageAdapter.loadLocalProjects();
    const savedId = storageAdapter.loadActiveProjectId();
    const activeId =
      savedId && loaded.some((p) => p.id === savedId)
        ? savedId
        : loaded[0]?.id ?? DEFAULT_CARTRIDGE_ID;
    return { projects: loaded, activeId };
  });
  const [projects, setProjects] = useState<CraftCartridge[]>(initialBoot.projects);
  const [activeProjectId, setActiveProjectId] = useState<string>(initialBoot.activeId);

  const [selectedPaintColor, setSelectedPaintColor] = useState<number>(3);
  const [copperStops, setCopperStops] = useState<number[]>([1, 10, 9, 27, 1 + 32]);

  const cartridge = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? getDefaultCartridge(),
    [projects, activeProjectId]
  );

  const activeProjectIdRef = useRef(cartridge.id);
  activeProjectIdRef.current = cartridge.id;
  const hydratedRuntimeSigRef = useRef<string>('');
  const latestProjectsRef = useRef<CraftCartridge[]>(projects);
  latestProjectsRef.current = projects;
  const latestCartridgeRef = useRef<CraftCartridge>(cartridge);
  latestCartridgeRef.current = cartridge;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const hasMountedPersistRef = useRef(false);
  const hasPendingPersistRef = useRef(false);
  const persistTimerRef = useRef<number | null>(null);

  const flushPersistence = useCallback(() => {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    if (!hasPendingPersistRef.current) return;
    hasPendingPersistRef.current = false;
    storageAdapter.saveLocalProjects(latestProjectsRef.current, (warnMsg) => {
      onNotifyRef.current?.(warnMsg);
    });
    storageAdapter.saveLocalCartridge(latestCartridgeRef.current, { skipIdb: true });
  }, []);

  const buildRuntimeHydrationSig = useCallback((target: CraftCartridge): string => {
    const startSid =
      target.projectConfig?.startSceneId ||
      target.projectConfig?.scenes?.[0]?.id ||
      'scene_1';
    const wsEntries = Object.entries(target.blocklyWorkspaces ?? {}).sort(([a], [b]) =>
      a.localeCompare(b)
    );
    return JSON.stringify([target.id, startSid, wsEntries]);
  }, []);

  const idbHydratedRef = useRef(false);
  useEffect(() => {
    let active = true;
    void storageAdapter.hydrateLocalProjectsFromIdb().then((idbProjects) => {
      if (!active || idbProjects.length === 0) return;
      idbHydratedRef.current = true;
      setProjects((prev) => {
        const byId = new Map<string, CraftCartridge>();
        for (const p of prev) byId.set(p.id, p);
        let changed = false;
        for (const remote of idbProjects) {
          const existing = byId.get(remote.id);
          if (!existing || remote.updatedAtMs > existing.updatedAtMs) {
            byId.set(remote.id, remote);
            changed = true;
          }
        }
        if (!changed && prev.length === idbProjects.length) return prev;
        return Array.from(byId.values())
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
          .slice(0, 32);
      });
    });
    return () => {
      active = false;
    };
  }, []);

  // Debounce heavy IndexedDB + localStorage persistence during rapid paint/tile/block edits
  useEffect(() => {
    if (!hasMountedPersistRef.current) {
      hasMountedPersistRef.current = true;
      return;
    }
    hasPendingPersistRef.current = true;
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
    }
    persistTimerRef.current = window.setTimeout(() => {
      flushPersistence();
    }, PERSIST_DEBOUNCE_MS);
  }, [projects, cartridge, flushPersistence]);

  // Keep active project pointer synced immediately (tiny single string)
  useEffect(() => {
    storageAdapter.saveActiveProjectId(cartridge.id);
  }, [cartridge.id]);

  // Guarantee pending edits flush synchronously if the user closes/hides the tab
  useEffect(() => {
    const onPageHide = () => flushPersistence();
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPersistence();
      }
    };
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flushPersistence();
    };
  }, [flushPersistence]);

  const setCartridge = useCallback((action: SetStateAction<CraftCartridge>) => {
    setProjects((prevProjects) => {
      const current =
        prevProjects.find((p) => p.id === activeProjectIdRef.current) ??
        prevProjects[0] ??
        getDefaultCartridge();
      const next = typeof action === 'function' ? action(current) : action;
      const idx = prevProjects.findIndex((p) => p.id === next.id);
      if (next.id !== activeProjectIdRef.current) {
        setActiveProjectId(next.id);
      }
      if (idx >= 0) {
        return prevProjects.map((p, i) => (i === idx ? next : p));
      }
      return [next, ...prevProjects].slice(0, 32);
    });
  }, []);

  const mergeCloudProjects = useCallback((cloudList: CraftCartridge[]) => {
    if (!cloudList || cloudList.length === 0) return;
    setProjects((prev) => {
      const byId = new Map<string, CraftCartridge>();
      for (const local of prev) {
        byId.set(local.id, local);
      }
      for (const remote of cloudList) {
        const existing = byId.get(remote.id);
        if (!existing || remote.updatedAtMs >= existing.updatedAtMs) {
          byId.set(remote.id, remote);
        }
      }
      return Array.from(byId.values())
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
        .slice(0, 32);
    });
  }, []);

  const createNewProject = useCallback(
    (options: CreateProjectOptions): CraftCartridge => {
      const nextCart = createNewBlankCartridge(
        options.title,
        normalizeSpriteSize(options.spriteSize, 16)
      );
      const baseProps = getDefaultProjectProperties();
      const dims = clampStageResolution(
        options.stageWidth ?? baseProps.stageWidth,
        options.stageHeight ?? baseProps.stageHeight
      );
      saveProjectProperties(nextCart.id, {
        ...baseProps,
        stageWidth: dims.stageWidth,
        stageHeight: dims.stageHeight,
      });

      craftBlockRuntime.setProgram(null);
      craftBlockRuntime.clearStage();

      setProjects((prev) => [nextCart, ...prev].slice(0, 32));
      setActiveProjectId(nextCart.id);
      soundEngine.playSfx('coin');
      onNotify?.(`Created new project "${nextCart.title}".`);
      return nextCart;
    },
    [onNotify]
  );

  const hydrateBlocklyRuntimeForCartridge = useCallback(
    (target: CraftCartridge) => {
      const merged = mergeCartridgeWithLocalBlockly(target);
      hydratedRuntimeSigRef.current = buildRuntimeHydrationSig(merged);

      craftBlockRuntime.setProgram(null);
      craftBlockRuntime.clearStage();

      const sceneList = merged.projectConfig?.scenes ?? [
        { id: 'scene_1', name: 'Scene 1', bgColorIndex: merged.stageConfig.bgColorIndex },
      ];
      const startSid = merged.projectConfig?.startSceneId || sceneList[0]?.id || 'scene_1';
      const targetId = merged.id;
      const workspacesMap: Record<string, string> = {
        ...(merged.blocklyWorkspaces ?? {}),
      };
      if (Object.keys(workspacesMap).length === 0) {
        window.setTimeout(() => {
          if (activeProjectIdRef.current === targetId) {
            craftBlockRuntime.triggerStart(startSid);
          }
        }, 0);
        return;
      }
      void import('../../components/apps/blocks/craftBlockly')
        .then(({ compileHeadlessMultiSceneProgram }) => {
          if (activeProjectIdRef.current !== targetId) return;
          const compiled = compileHeadlessMultiSceneProgram(
            sceneList.map((s) => s.id),
            startSid,
            workspacesMap,
            {
              assets: merged.assets,
              scenes: sceneList,
            }
          );
          if (activeProjectIdRef.current === targetId && compiled) {
            craftBlockRuntime.setProgram(compiled);
            window.setTimeout(() => {
              if (activeProjectIdRef.current === targetId) {
                craftBlockRuntime.triggerStart(startSid);
              }
            }, 0);
          }
        })
        .catch(() => {
          // Non-fatal if lazy compiler chunk fails
        });
    },
    [buildRuntimeHydrationSig]
  );

  // Ensure initial boot, IDB hydration, and Cloud hydration automatically compile saved Blockly workspaces
  useEffect(() => {
    const merged = mergeCartridgeWithLocalBlockly(cartridge);
    const sig = buildRuntimeHydrationSig(merged);
    if (hydratedRuntimeSigRef.current === sig) return;
    hydrateBlocklyRuntimeForCartridge(merged);
  }, [cartridge, buildRuntimeHydrationSig, hydrateBlocklyRuntimeForCartridge]);

  const switchProject = useCallback(
    (projectId: string) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      if (target.id === activeProjectIdRef.current) return;
      activeProjectIdRef.current = target.id;
      setActiveProjectId(target.id);
      hydrateBlocklyRuntimeForCartridge(target);
      soundEngine.playCartridgeBootChime();
      onNotify?.(`Opened project "${target.title}".`);
    },
    [projects, hydrateBlocklyRuntimeForCartridge, onNotify]
  );

  const duplicateProject = useCallback(
    (projectId: string): CraftCartridge | null => {
      const source = projects.find((p) => p.id === projectId);
      if (!source) return null;
      const copyId = `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const copyTitle = `${source.title.slice(0, 56)} Copy`;
      const copy: CraftCartridge = {
        ...source,
        id: copyId,
        title: copyTitle,
        spritePixels: [...source.spritePixels],
        ...(source.spriteLayers
          ? { spriteLayers: source.spriteLayers.map((l) => ({ ...l })) }
          : {}),
        ...(source.backdrop
          ? {
              backdrop: {
                ...source.backdrop,
                layers: source.backdrop.layers.map((l) => ({ ...l })),
              },
            }
          : {}),
        assets: (source.assets ?? []).map((a) => ({ ...a })),
        stageConfig: { ...source.stageConfig },
        ...(source.projectConfig
          ? {
              projectConfig: {
                ...source.projectConfig,
                scenes: source.projectConfig.scenes.map((s) => ({ ...s })),
              },
            }
          : {}),
        ...(source.blocklyWorkspaces
          ? { blocklyWorkspaces: { ...source.blocklyWorkspaces } }
          : {}),
        ...(source.tilemaps
          ? {
              tilemaps: Object.fromEntries(
                Object.entries(source.tilemaps).map(([sid, tm]) => [
                  sid,
                  { ...tm, palette: [...tm.palette] },
                ])
              ),
            }
          : {}),
        updatedAtMs: Date.now(),
      };
      cloneProjectLocalSidecars(source.id, copy.id);
      craftBlockRuntime.setProgram(null);
      craftBlockRuntime.clearStage();
      setProjects((prev) => [copy, ...prev].slice(0, 32));
      setActiveProjectId(copy.id);
      soundEngine.playCartridgeBootChime();
      onNotify?.(`Duplicated project as "${copy.title}".`);
      return copy;
    },
    [projects, onNotify]
  );

  const renameProjectById = useCallback(
    (projectId: string, nextTitle: string) => {
      const clean = nextTitle.trim().slice(0, 64);
      if (!clean) return;
      setProjects((prev) => {
        const target = prev.find((p) => p.id === projectId);
        if (!target || target.title === clean) return prev;
        return prev.map((p) =>
          p.id === projectId ? { ...p, title: clean, updatedAtMs: Date.now() } : p
        );
      });
    },
    []
  );

  const recolorProjectById = useCallback(
    (projectId: string, color: CartridgeShellColor) => {
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== projectId) return p;
          const baseProps = mergeProjectConfigIntoProps(
            loadProjectProperties(projectId),
            p.projectConfig
          );
          const nextProps = { ...baseProps, cartridgeColor: color };
          saveProjectProperties(projectId, nextProps);
          const nextConfig = sanitizeProjectConfig(extractProjectConfig(nextProps));
          return {
            ...p,
            ...(nextConfig ? { projectConfig: nextConfig } : {}),
            updatedAtMs: Date.now(),
          };
        })
      );
    },
    []
  );

  const deleteProject = useCallback(
    (projectId: string, onCloudDelete?: (id: string) => void): boolean => {
      if (projects.length <= 1) {
        onNotify?.('Cannot delete the only project. Create a new one first.');
        return false;
      }
      const target = projects.find((p) => p.id === projectId);
      if (!target) return false;
      const remaining = projects.filter((p) => p.id !== projectId);
      if (activeProjectIdRef.current === projectId && remaining[0]) {
        craftBlockRuntime.setProgram(null);
        craftBlockRuntime.clearStage();
        setActiveProjectId(remaining[0].id);
      }
      setProjects(remaining);
      clearProjectLocalSidecars(projectId);
      void storageAdapter.deleteLocalProjectFromIdb(projectId);
      onCloudDelete?.(projectId);
      soundEngine.playSfx('bounce');
      onNotify?.(`Deleted project "${target.title}".`);
      return true;
    },
    [projects, onNotify]
  );

  const updateStageConfig = useCallback(
    (patch: Partial<StageConfig>) => {
      setCartridge((prev) => ({
        ...prev,
        stageConfig: { ...prev.stageConfig, ...patch },
        updatedAtMs: Date.now(),
      }));
    },
    [setCartridge]
  );

  const updatePixels = useCallback(
    (pixels: number[], size?: SpriteSize, spriteLayers?: SavedPaintLayer[]) => {
      setCartridge((prev) => ({
        ...prev,
        spriteSize: size ?? prev.spriteSize,
        spritePixels: pixels,
        ...(spriteLayers !== undefined ? { spriteLayers } : {}),
        updatedAtMs: Date.now(),
      }));
    },
    [setCartridge]
  );

  const updateBackdrop = useCallback(
    (backdrop: CartridgeBackdrop | undefined) => {
      setCartridge((prev) => {
        const next: CraftCartridge = {
          ...prev,
          updatedAtMs: Date.now(),
        };
        if (backdrop && backdrop.layers.length > 0) {
          next.backdrop = backdrop;
        } else {
          delete next.backdrop;
        }
        return next;
      });
    },
    [setCartridge]
  );

  const updateColorCycles = useCallback(
    (cycles: ColorCycleRange[]) => {
      const clean = sanitizeColorCycles(cycles) ?? [];
      setCartridge((prev) => {
        const next: CraftCartridge = {
          ...prev,
          updatedAtMs: Date.now(),
        };
        if (clean.length > 0) {
          next.colorCycles = clean;
        } else {
          delete next.colorCycles;
        }
        return next;
      });
    },
    [setCartridge]
  );

  const updateTitle = useCallback(
    (title: string) => {
      const clean = title.trim().slice(0, 64) || 'Untitled Project';
      setCartridge((prev) =>
        prev.title === clean ? prev : { ...prev, title: clean, updatedAtMs: Date.now() }
      );
    },
    [setCartridge]
  );

  const updateProjectConfig = useCallback(
    (config: CartridgeProjectConfig) => {
      const clean = sanitizeProjectConfig(config);
      if (!clean) return;
      setCartridge((prev) => {
        if (JSON.stringify(prev.projectConfig) === JSON.stringify(clean)) {
          return prev;
        }
        return {
          ...prev,
          projectConfig: clean,
          updatedAtMs: Date.now(),
        };
      });
    },
    [setCartridge]
  );

  const updateBlocklyWorkspaces = useCallback(
    (workspaces: Record<string, string>) => {
      const clean = sanitizeBlocklyWorkspaces(workspaces);
      setCartridge((prev) => {
        if (shallowStringRecordEqual(prev.blocklyWorkspaces, clean)) {
          return prev;
        }
        const next: CraftCartridge = {
          ...prev,
          updatedAtMs: Date.now(),
        };
        if (clean) {
          next.blocklyWorkspaces = clean;
        } else {
          delete next.blocklyWorkspaces;
        }
        // Prevent redundant headless recompilation when CraftBlocksApp already compiled live
        hydratedRuntimeSigRef.current = buildRuntimeHydrationSig(next);
        return next;
      });
    },
    [setCartridge, buildRuntimeHydrationSig]
  );

  const updateSceneTilemap = useCallback(
    (sceneId: string, tilemap: SceneTilemap | null) => {
      const clean = tilemap ? sanitizeSceneTilemap(tilemap) : null;
      setCartridge((prev) => {
        if (sceneTilemapEqual(prev.tilemaps?.[sceneId], clean)) {
          return prev;
        }
        const nextMap: Record<string, SceneTilemap> = { ...(prev.tilemaps ?? {}) };
        if (clean) {
          nextMap[sceneId] = clean;
        } else {
          delete nextMap[sceneId];
        }
        const hasEntries = Object.keys(nextMap).length > 0;
        const next: CraftCartridge = {
          ...prev,
          updatedAtMs: Date.now(),
        };
        if (hasEntries) {
          next.tilemaps = nextMap;
        } else {
          delete next.tilemaps;
        }
        return next;
      });
    },
    [setCartridge]
  );

  // Project Asset Container Operations
  const upsertAsset = useCallback(
    (input: Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string }): ProjectAsset | null => {
      const id =
        input.id && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id)
          ? input.id
          : generateAssetId(input.kind);
      const clean = sanitizeProjectAsset({
        ...input,
        id,
        updatedAtMs: Date.now(),
      });
      if (!clean) return null;

      setCartridge((prev) => {
        const list = prev.assets ?? [];
        const existsIdx = list.findIndex((a) => a.id === clean.id);
        let nextAssets: ProjectAsset[];
        if (existsIdx >= 0) {
          nextAssets = list.map((a, idx) => (idx === existsIdx ? clean : a));
        } else {
          nextAssets = [clean, ...list].slice(0, MAX_PROJECT_ASSETS);
        }
        return {
          ...prev,
          assets: nextAssets,
          updatedAtMs: Date.now(),
        };
      });
      return clean;
    },
    [setCartridge]
  );

  const deleteAsset = useCallback(
    (assetId: string) => {
      setCartridge((prev) => ({
        ...prev,
        assets: (prev.assets ?? []).filter((a) => a.id !== assetId),
        updatedAtMs: Date.now(),
      }));
      onNotify?.('Asset removed from Project Bin.');
    },
    [onNotify, setCartridge]
  );

  const renameAsset = useCallback(
    (assetId: string, nextName: string) => {
      const cleanName = nextName.trim().slice(0, 48);
      if (!cleanName) return;
      setCartridge((prev) => ({
        ...prev,
        assets: (prev.assets ?? []).map((a) =>
          a.id === assetId ? { ...a, name: cleanName, updatedAtMs: Date.now() } : a
        ),
        updatedAtMs: Date.now(),
      }));
    },
    [setCartridge]
  );

  const duplicateAsset = useCallback(
    (assetId: string) => {
      setCartridge((prev) => {
        const list = prev.assets ?? [];
        const found = list.find((a) => a.id === assetId);
        if (!found || list.length >= 48) return prev;
        const copy: ProjectAsset = {
          ...found,
          id: generateAssetId(found.kind),
          name: `${found.name.slice(0, 42)} Copy`,
          layers: found.layers ? found.layers.map((l) => ({ ...l })) : undefined,
          frames: found.frames
            ? found.frames.map((fr) => fr.map((l) => ({ ...l })))
            : undefined,
          animStates: found.animStates
            ? found.animStates.map((st) => ({ ...st }))
            : undefined,
          patternRows: found.patternRows ? [...found.patternRows] : undefined,
          stageConfig: found.stageConfig ? { ...found.stageConfig } : undefined,
          updatedAtMs: Date.now(),
        };
        return {
          ...prev,
          assets: [copy, ...list].slice(0, 48),
          updatedAtMs: Date.now(),
        };
      });
      onNotify?.('Asset duplicated in Project Bin.');
    },
    [onNotify, setCartridge]
  );

  const applyAssetToStage = useCallback(
    (asset: ProjectAsset): boolean => {
      if (asset.kind === 'sprite') {
        const { size, pixels, layers } = extractSpriteFromAsset(asset);
        setCartridge((prev) => ({
          ...prev,
          spriteSize: size,
          spritePixels: pixels,
          spriteLayers: layers,
          updatedAtMs: Date.now(),
        }));
        craftBlockRuntime.spawnSpriteAsset(asset.id, asset.name, undefined, undefined, size);
        soundEngine.playSfx('powerup');
        onNotify?.(`Placed Sprite "${asset.name}" on Stage.`);
        return true;
      }

      if (asset.kind === 'tile') {
        soundEngine.playSfx('coin');
        onNotify?.(`Selected Tile "${asset.name}" for Stage Tilemap Brush.`);
        return true;
      }

      if (asset.kind === 'backdrop' && asset.layers && asset.layers.length > 0) {
        const bw = asset.width ?? 640;
        const bh = asset.height ?? 360;
        setCartridge((prev) => ({
          ...prev,
          backdrop: {
            width: bw,
            height: bh,
            layers: asset.layers!.map((l) => ({ ...l })),
          },
          updatedAtMs: Date.now(),
        }));
        soundEngine.playSfx('powerup');
        onNotify?.(`Applied Backdrop "${asset.name}" to Stage.`);
        return true;
      }

      if (asset.kind === 'code' && asset.stageConfig) {
        setCartridge((prev) => ({
          ...prev,
          stageConfig: { ...asset.stageConfig! },
          updatedAtMs: Date.now(),
        }));
        soundEngine.playSfx('powerup');
        onNotify?.(`Applied Script "${asset.name}" to Stage.`);
        return true;
      }

      if (asset.kind === 'font' && asset.fontText) {
        setCartridge((prev) => ({
          ...prev,
          title: asset.fontText!.slice(0, 32),
          updatedAtMs: Date.now(),
        }));
        soundEngine.playSfx('coin');
        onNotify?.(`Applied HUD Title "${asset.fontText}" to Stage.`);
        return true;
      }

      if (asset.kind === 'sfx') {
        if (asset.audioDataUrl && soundEngine.playAudioDataUrl(asset.audioDataUrl, asset.name)) {
          // played custom WAV
        } else if (asset.sfxParams) {
          soundEngine.playSfxParams(asset.sfxParams, asset.name);
        } else if (asset.sfxKind) {
          soundEngine.playGameSfx(asset.sfxKind);
        }
        onNotify?.(`Triggered SFX "${asset.name}" on Stage.`);
        return true;
      }

      if (asset.kind === 'sample') {
        if (asset.audioDataUrl && soundEngine.playAudioDataUrl(asset.audioDataUrl, asset.name)) {
          // played custom WAV
        } else if (asset.sampleWaveform) {
          soundEngine.playSample(
            asset.sampleWaveform,
            asset.sampleFreq ?? 440,
            asset.sampleDurationMs ?? 180
          );
        }
        onNotify?.(`Triggered Sample "${asset.name}" on Stage.`);
        return true;
      }

      if (asset.kind === 'music') {
        soundEngine.playSfx('powerup');
        onNotify?.(`Music loop "${asset.name}" linked to Stage.`);
        return true;
      }

      return false;
    },
    [onNotify, setCartridge]
  );

  const loadPreset = useCallback(
    (title: string, pixels: number[], cfg: Partial<StageConfig>) => {
      setCartridge((prev) => ({
        ...prev,
        title,
        spriteSize: 16,
        spritePixels: pixels,
        spriteLayers: undefined,
        backdrop: undefined,
        stageConfig: { ...prev.stageConfig, ...cfg },
        updatedAtMs: Date.now(),
      }));
    },
    [setCartridge]
  );

  const loadCartridgeSnapshot = useCallback(
    (snapshot: StoreCartridgeSnapshot) => {
      const curId = activeProjectIdRef.current;
      clearProjectLocalSidecars(curId);

      const clonedAssets = snapshot.assets
        ? snapshot.assets.map((a) => ({
            ...a,
            ...(a.layers ? { layers: a.layers.map((l) => ({ ...l })) } : {}),
            ...(a.frames ? { frames: a.frames.map((f) => f.map((l) => ({ ...l }))) } : {}),
            ...(a.animStates ? { animStates: a.animStates.map((s) => ({ ...s })) } : {}),
          }))
        : [];
      const clonedConfig = snapshot.projectConfig
        ? {
            ...snapshot.projectConfig,
            scenes: snapshot.projectConfig.scenes.map((s) => ({ ...s })),
          }
        : undefined;
      const clonedWorkspaces = snapshot.blocklyWorkspaces
        ? { ...snapshot.blocklyWorkspaces }
        : undefined;
      const clonedTilemaps = snapshot.tilemaps
        ? Object.fromEntries(
            Object.entries(snapshot.tilemaps).map(([sid, tm]) => [
              sid,
              { ...tm, palette: [...tm.palette] },
            ])
          )
        : undefined;

      saveProjectProperties(
        curId,
        mergeProjectConfigIntoProps(getDefaultProjectProperties(), clonedConfig)
      );
      if (clonedWorkspaces) {
        try {
          for (const [sid, wsJson] of Object.entries(clonedWorkspaces)) {
            window.localStorage.setItem(`${BLOCKLY_STORAGE_PREFIX}${curId}__${sid}`, wsJson);
          }
        } catch {
          // ignore storage errors
        }
      }

      const updatedAtMs = Date.now();
      let hydratedTarget: CraftCartridge = {
        id: curId,
        title: snapshot.title,
        spriteSize: snapshot.spriteSize,
        spritePixels: [...snapshot.spritePixels],
        ...(snapshot.spriteLayers && snapshot.spriteLayers.length > 0
          ? { spriteLayers: snapshot.spriteLayers.map((l) => ({ ...l })) }
          : {}),
        ...(snapshot.backdrop && snapshot.backdrop.layers.length > 0
          ? {
              backdrop: {
                width: snapshot.backdrop.width,
                height: snapshot.backdrop.height,
                layers: snapshot.backdrop.layers.map((l) => ({ ...l })),
              },
            }
          : {}),
        assets: clonedAssets,
        ...(clonedConfig ? { projectConfig: clonedConfig } : {}),
        ...(clonedWorkspaces ? { blocklyWorkspaces: clonedWorkspaces } : {}),
        ...(clonedTilemaps ? { tilemaps: clonedTilemaps } : {}),
        stageConfig: { ...snapshot.stageConfig },
        updatedAtMs,
      };
      setCartridge((prev) => {
        const next: CraftCartridge = {
          ...prev,
          title: snapshot.title,
          spriteSize: snapshot.spriteSize,
          spritePixels: [...snapshot.spritePixels],
          ...(snapshot.spriteLayers && snapshot.spriteLayers.length > 0
            ? { spriteLayers: snapshot.spriteLayers.map((l) => ({ ...l })) }
            : { spriteLayers: undefined }),
          ...(snapshot.backdrop && snapshot.backdrop.layers.length > 0
            ? {
                backdrop: {
                  width: snapshot.backdrop.width,
                  height: snapshot.backdrop.height,
                  layers: snapshot.backdrop.layers.map((l) => ({ ...l })),
                },
              }
            : { backdrop: undefined }),
          assets: clonedAssets,
          ...(clonedConfig ? { projectConfig: clonedConfig } : { projectConfig: undefined }),
          ...(clonedWorkspaces ? { blocklyWorkspaces: clonedWorkspaces } : { blocklyWorkspaces: undefined }),
          ...(clonedTilemaps ? { tilemaps: clonedTilemaps } : { tilemaps: undefined }),
          stageConfig: { ...snapshot.stageConfig },
          updatedAtMs,
        };
        hydratedTarget = next;
        return next;
      });

      hydrateBlocklyRuntimeForCartridge(hydratedTarget);
    },
    [setCartridge, hydrateBlocklyRuntimeForCartridge]
  );

  const resetCartridge = useCallback(() => {
    const curId = activeProjectIdRef.current;
    const fresh = getDefaultCartridge();
    const resetTarget: CraftCartridge = {
      ...fresh,
      id: curId,
      title: curId === DEFAULT_CARTRIDGE_ID ? 'Untitled Project' : cartridge.title,
    };
    clearProjectLocalSidecars(curId);
    saveProjectProperties(curId, getDefaultProjectProperties());
    craftBlockRuntime.setProgram(null);
    craftBlockRuntime.clearStage();
    setCartridge(resetTarget);
    onNotify?.('Current disk cleared to starter state.');
  }, [cartridge.title, onNotify, setCartridge]);

  const exportCartridgeJson = useCallback(
    async (authorName?: string) => {
      try {
        const prepared = mergeCartridgeWithLocalBlockly(cartridge);
        const { downloadCartridgeV1File } = await import('../pwaExporter');
        const file = downloadCartridgeV1File(prepared, copperStops, authorName);
        onNotify?.(`Exported ${file} (PULSAR 16 v1 RLE).`);
      } catch {
        onNotify?.('Could not export disk file.');
      }
    },
    [cartridge, copperStops, onNotify]
  );

  const exportCartridgeZip = useCallback(
    async (authorName?: string) => {
      try {
        const prepared = mergeCartridgeWithLocalBlockly(cartridge);
        const { exportProjectAsStructuredZip } = await import('../pulsarZip');
        const { filename, fileCount } = await exportProjectAsStructuredZip(
          prepared,
          copperStops,
          authorName
        );
        onNotify?.(`Exported ${filename} (${fileCount} files in structured Assets/ folders).`);
      } catch {
        onNotify?.('Could not build .zip disk archive.');
      }
    },
    [cartridge, copperStops, onNotify]
  );

  const exportStandaloneHtml = useCallback(
    async (authorName?: string) => {
      try {
        const prepared = mergeCartridgeWithLocalBlockly(cartridge);
        const { downloadStandaloneWebApp } = await import('../pwaExporter');
        const file = downloadStandaloneWebApp(prepared, copperStops, authorName);
        onNotify?.(`Exported offline WebApp: ${file}`);
      } catch {
        onNotify?.('Could not export offline WebApp.');
      }
    },
    [cartridge, copperStops, onNotify]
  );

  const exportOfflinePwaZip = useCallback(
    async (authorName?: string) => {
      try {
        const prepared = mergeCartridgeWithLocalBlockly(cartridge);
        const { downloadOfflinePwaZip } = await import('../pwaExporter');
        const file = downloadOfflinePwaZip(prepared, copperStops, authorName);
        onNotify?.(`Exported Offline PWA Bundle: ${file}`);
      } catch {
        onNotify?.('Could not export Offline PWA bundle.');
      }
    },
    [cartridge, copperStops, onNotify]
  );

  const importCartridgeFile = useCallback(
    async (file: File) => {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const looksLikeZip =
          file.name.toLowerCase().endsWith('.zip') || hasZipMagicBytes(bytes);

        let parsed: {
          cartridge: CraftCartridge;
          copperStops?: number[];
          summary?: string;
        } | null = null;

        if (looksLikeZip) {
          const { importProjectFromStructuredZip } = await import('../pulsarZip');
          parsed = await importProjectFromStructuredZip(bytes, file.name);
        } else {
          const text = new TextDecoder('utf-8').decode(bytes);
          parsed = parseCartridgeImport(JSON.parse(text));
        }

        if (!parsed) {
          onNotify?.('Invalid .zip or .json disk file.');
          return;
        }
        const rawId = parsed.cartridge.id;
        const collides = projects.some((p) => p.id === rawId);
        const importedId =
          !rawId || rawId === DEFAULT_CARTRIDGE_ID || collides
            ? `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
            : rawId;
        const imported: CraftCartridge = {
          ...parsed.cartridge,
          id: importedId,
          updatedAtMs: Date.now(),
        };
        const importedProps = mergeProjectConfigIntoProps(
          getDefaultProjectProperties(),
          imported.projectConfig
        );
        saveProjectProperties(imported.id, importedProps);
        if (imported.blocklyWorkspaces) {
          try {
            for (const [sid, wsJson] of Object.entries(imported.blocklyWorkspaces)) {
              window.localStorage.setItem(`${BLOCKLY_STORAGE_PREFIX}${imported.id}__${sid}`, wsJson);
            }
          } catch {
            // ignore storage errors
          }
        }
        activeProjectIdRef.current = imported.id;
        setProjects((prev) => [imported, ...prev].slice(0, 32));
        setActiveProjectId(imported.id);
        hydrateBlocklyRuntimeForCartridge(imported);
        if (parsed.copperStops) {
          setCopperStops(parsed.copperStops);
        }
        onNotify?.(parsed.summary ?? `Imported project "${imported.title}".`);
      } catch (err) {
        const msg = err instanceof Error && err.message ? err.message : 'Could not read disk file.';
        onNotify?.(msg);
      }
    },
    [onNotify, projects, hydrateBlocklyRuntimeForCartridge]
  );

  return {
    projects,
    cartridge,
    setCartridge,
    mergeCloudProjects,
    createNewProject,
    switchProject,
    duplicateProject,
    renameProjectById,
    recolorProjectById,
    deleteProject,
    selectedPaintColor,
    setSelectedPaintColor,
    copperStops,
    setCopperStops,
    updateStageConfig,
    updatePixels,
    updateBackdrop,
    updateColorCycles,
    updateTitle,
    updateProjectConfig,
    updateBlocklyWorkspaces,
    updateSceneTilemap,
    upsertAsset,
    deleteAsset,
    renameAsset,
    duplicateAsset,
    applyAssetToStage,
    loadPreset,
    loadCartridgeSnapshot,
    resetCartridge,
    exportCartridgeJson,
    exportCartridgeZip,
    exportStandaloneHtml,
    exportOfflinePwaZip,
    importCartridgeFile,
  };
}
