import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchGitHubStoreCatalog,
  hydrateStoreItemSnapshot,
  type GitHubStoreFetchStatus,
} from '../../lib/githubStore';
import { pulsarIdbStore } from '../../lib/indexedDbStore';
import {
  exportWorkspaceBackupZip,
  getLocalDriveCapability,
  importWorkspaceBackupZip,
  loadLastDriveSyncMs,
  mergeDesktopFolders,
  mergeWorkspaceProjectsAndLibrary,
  mountLocalDriveFolder,
  pullWorkspaceFromLocalDrive,
  reconnectDriveHandle,
  restoreSavedDriveHandle,
  syncWorkspaceToLocalDrive,
  unmountLocalDriveFolder,
  type ImportedWorkspaceBundle,
  type LocalDriveState,
} from '../../lib/localDriveSync';
import {
  mergeCartridgeWithLocalBlockly,
  writeBlocklyWorkspacesToLocalStorage,
} from '../cartridgeBlocklyMerge';
import {
  generateAssetId,
  sanitizeLibraryAsset,
  sanitizeLibraryAssets,
} from '../../lib/projectAssets';
import {
  getDefaultProfile,
  sanitizeCartridge,
  sanitizeProfile,
  storageAdapter,
} from '../../lib/storageAdapter';
import { soundEngine } from '../../lib/soundEngine';
import {
  SYSTEM_ASSET_FOLDER_SPECS,
  isSystemAssetFolderId,
  seedBundledRunnerBlocksAsset,
  seedBundledSpaceDebrisMod,
  seedBundledWallpapers,
} from '../../lib/systemAssets';
import {
  CORE_SHORTCUTS,
  CURATED_STORE_ITEMS,
  DESKTOP_ASSET_FOLDER_ID,
  MAX_LIBRARY_ASSETS,
  MAX_USER_FOLDERS,
  isProtectedSystemApp,
  type AppId,
  type CartridgeShellColor,
  type CraftCartridge,
  type CraftTheme,
  type DesktopFolder,
  type DesktopProfileState,
  type DesktopShortcut,
  type ExplorerPath,
  type FolderColor,
  type LibraryAsset,
  type ProjectAsset,
  type ShortcutPosition,
  type StoreCatalogItem,
  type TrashedItem,
  type WallpaperId,
} from '../../types/craft';

interface UseCloudDesktopOptions {
  cartridge: CraftCartridge;
  projects: CraftCartridge[];
  setCartridge: (cart: CraftCartridge) => void;
  mergeCloudProjects?: (importedProjects: CraftCartridge[]) => void;
  showToast: (msg: string) => void;
}

function getWorkspaceFingerprint(
  p: DesktopProfileState,
  projects: CraftCartridge[],
  libraryAssets: LibraryAsset[]
): string {
  return JSON.stringify({
    profile: p,
    projects: projects.map((c) => {
      const wsLen = Object.values(c.blocklyWorkspaces ?? {}).reduce(
        (sum, v) => sum + (typeof v === 'string' ? v.length : 0),
        0
      );
      const tmKeys = Object.keys(c.tilemaps ?? {}).sort().join(',');
      return {
        id: c.id,
        updatedAtMs: c.updatedAtMs,
        title: c.title,
        len: c.assets?.length ?? 0,
        scenes: c.projectConfig?.scenes?.length ?? 0,
        tmKeys,
        wsLen,
      };
    }),
    libraryAssets: libraryAssets.map((a) => ({ id: a.id, updatedAtMs: a.updatedAtMs, folderId: a.folderId ?? '' })),
  });
}

function prepareProjectsForDiskSync(projects: CraftCartridge[]): CraftCartridge[] {
  return projects.map((p) => mergeCartridgeWithLocalBlockly(p));
}

function getDesktopViewportSize(): { vw: number; vh: number } {
  const desktopEl = document.querySelector<HTMLElement>('[data-craft-desktop="true"]');
  const vw = desktopEl
    ? desktopEl.clientWidth
    : typeof window !== 'undefined'
      ? window.innerWidth
      : 1440;
  const vh = desktopEl
    ? desktopEl.clientHeight
    : typeof window !== 'undefined'
      ? Math.max(480, window.innerHeight - 80)
      : 820;
  return { vw, vh };
}

function isInsideLeftSidebar(pos: ShortcutPosition | undefined, rowsPerCol: number): boolean {
  if (!pos) return true;
  if (pos.x <= 64) return true;
  // Treat overflow dock columns only if they match canonical sidebar step offsets
  const maxCols = 4;
  for (let col = 1; col < maxCols; col += 1) {
    const colX = 16 + col * 112;
    if (Math.abs(pos.x - colX) <= 16 && pos.y <= 16 + rowsPerCol * 88) {
      return true;
    }
  }
  return false;
}

function arrangeLeftSidebarPositions(
  prev: DesktopProfileState,
  nextPinnedDesktopIds: string[],
  nextFolders: DesktopFolder[],
  forcedDockId?: string,
  extraItemIds: string[] = []
): Record<string, ShortcutPosition> {
  const { vh } = getDesktopViewportSize();
  const stepX = 112;
  const stepY = 88;
  const leftRowsPerCol = Math.max(4, Math.floor((vh - 32) / stepY));
  const nextPositions: Record<string, ShortcutPosition> = { ...prev.shortcutPositions };

  const desktopFolders = nextFolders.filter((f) => (f.parentPath ?? '/desktop') === '/desktop');
  const insideDesktopFolder = new Set<string>(desktopFolders.flatMap((f) => f.itemIds));
  const pinnedSet = new Set<string>(nextPinnedDesktopIds);

  // Determine how many items are already sitting in col 0 so we only pull col 1+ overflow items
  const allVisibleIds = [
    ...CORE_SHORTCUTS.filter(
      (sc) =>
        sc.id !== 'craft-drive' &&
        (sc.id === 'craft-system' || pinnedSet.has(sc.id)) &&
        !insideDesktopFolder.has(sc.id)
    ).map((sc) => sc.id),
    ...desktopFolders.map((f) => f.id),
    ...prev.installedToolIds.filter((id) => pinnedSet.has(id) && !insideDesktopFolder.has(id)),
    ...extraItemIds.filter((id) => pinnedSet.has(id) && !insideDesktopFolder.has(id)),
  ];
  const col0Count = allVisibleIds.filter((id) => {
    const pos = prev.shortcutPositions[id];
    return !pos || pos.x <= 64;
  }).length;
  const allowOverflowCols = col0Count >= leftRowsPerCol;

  const isSidebarMember = (id: string): boolean => {
    if (id === 'craft-system' || id === forcedDockId) return true;
    const pos = prev.shortcutPositions[id];
    if (!pos || pos.x <= 64) return true;
    return allowOverflowCols && isInsideLeftSidebar(pos, leftRowsPerCol);
  };

  const sidebarIds: string[] = [];
  for (const sc of CORE_SHORTCUTS) {
    if (sc.id === 'craft-drive') continue;
    if (sc.id !== 'craft-system' && !pinnedSet.has(sc.id)) continue;
    if (insideDesktopFolder.has(sc.id)) continue;
    if (isSidebarMember(sc.id)) sidebarIds.push(sc.id);
  }
  for (const folder of desktopFolders) {
    if (isSidebarMember(folder.id)) sidebarIds.push(folder.id);
  }
  for (const toolId of prev.installedToolIds) {
    if (!pinnedSet.has(toolId) || insideDesktopFolder.has(toolId)) continue;
    if (isSidebarMember(toolId)) sidebarIds.push(toolId);
  }
  for (const extraId of extraItemIds) {
    if (!pinnedSet.has(extraId) || insideDesktopFolder.has(extraId)) continue;
    if (isSidebarMember(extraId)) sidebarIds.push(extraId);
  }

  // Keep unique IDs while ensuring canonical order
  const uniqueSidebarIds = Array.from(new Set(sidebarIds));
  uniqueSidebarIds.forEach((id, idx) => {
    const col = Math.floor(idx / leftRowsPerCol);
    const row = idx % leftRowsPerCol;
    nextPositions[id] = { x: 16 + col * stepX, y: 16 + row * stepY };
  });

  return nextPositions;
}

export function useCloudDesktop({
  cartridge,
  projects,
  setCartridge,
  mergeCloudProjects,
  showToast,
}: UseCloudDesktopOptions) {
  const [profile, setProfile] = useState<DesktopProfileState>(() =>
    storageAdapter.loadLocalProfile()
  );
  const [libraryAssets, setLibraryAssets] = useState<LibraryAsset[]>(() =>
    storageAdapter.loadLocalLibraryAssets()
  );
  const [syncStatus, setSyncStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>('local');
  const [communityItems, setCommunityItems] = useState<StoreCatalogItem[]>([]);
  const [localTestItems, setLocalTestItems] = useState<StoreCatalogItem[]>([]);
  const [storeCatalogStatus, setStoreCatalogStatus] = useState<GitHubStoreFetchStatus>('loading');

  const [driveHandle, setDriveHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [localDriveState, setLocalDriveState] = useState<LocalDriveState>(() => {
    const cap = getLocalDriveCapability();
    return {
      capability: cap,
      status:
        cap === 'iframe-blocked'
          ? 'iframe-blocked'
          : cap === 'unsupported'
            ? 'unsupported'
            : 'unmounted',
      folderName: null,
      lastSyncedAtMs: loadLastDriveSyncMs(),
      syncedFilesCount: 0,
    };
  });

  const driveSyncTimerRef = useRef<number | null>(null);
  const lastSyncedWorkspaceFpRef = useRef<string | null>(null);
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const libraryAssetsRef = useRef(libraryAssets);
  libraryAssetsRef.current = libraryAssets;
  const cartridgeRef = useRef(cartridge);
  cartridgeRef.current = cartridge;
  const projectsRef = useRef(projects);
  projectsRef.current = projects;

  const effectiveProjects = useMemo(() => {
    const map = new Map<string, CraftCartridge>();
    for (const p of projects) map.set(p.id, p);
    map.set(cartridge.id, cartridge);
    return Array.from(map.values());
  }, [projects, cartridge]);
  const effectiveProjectsRef = useRef(effectiveProjects);
  effectiveProjectsRef.current = effectiveProjects;

  // Persist profile locally on every change (IndexedDB + localStorage)
  useEffect(() => {
    storageAdapter.saveLocalProfile(profile);
  }, [profile]);

  // Hydrate full libraryAssets from IndexedDB on mount and seed bundled system assets
  const libraryHydratedRef = useRef(false);
  useEffect(() => {
    let active = true;
    void storageAdapter.hydrateLocalLibraryAssetsFromIdb().then(async (hydrated) => {
      if (!active) return;
      const mergedMap = new Map<string, LibraryAsset>();
      for (const a of libraryAssetsRef.current) mergedMap.set(a.id, a);
      for (const a of hydrated) {
        const existing = mergedMap.get(a.id);
        if (!existing || a.updatedAtMs >= existing.updatedAtMs) {
          mergedMap.set(a.id, a);
        }
      }
      const existingList = Array.from(mergedMap.values());
      const [seededMod, seededBlocks] = await Promise.all([
        seedBundledSpaceDebrisMod(existingList),
        seedBundledRunnerBlocksAsset(existingList),
      ]);
      if (!active) return;
      if (seededMod) {
        mergedMap.set(seededMod.id, seededMod);
      }
      if (seededBlocks) {
        mergedMap.set(seededBlocks.id, seededBlocks);
      }
      for (const wp of seedBundledWallpapers(existingList)) {
        mergedMap.set(wp.id, wp);
      }
      const merged = Array.from(mergedMap.values())
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
        .slice(0, MAX_LIBRARY_ASSETS);
      libraryHydratedRef.current = true;
      setLibraryAssets(merged);
    });
    return () => {
      active = false;
    };
  }, []);

  // Keep local IndexedDB + localStorage library assets synced after hydration
  useEffect(() => {
    if (!libraryHydratedRef.current) return;
    storageAdapter.saveLocalLibraryAssets(libraryAssets);
  }, [libraryAssets]);

  // Keep WebAudio engine in sync with profile audio toggle
  useEffect(() => {
    soundEngine.setEnabled(profile.soundEnabled);
  }, [profile.soundEnabled]);

  // Load community catalog exclusively from GitHub (Vectrex71/Pulsar-Store)
  const enrichCatalogItems = useCallback(async (items: StoreCatalogItem[]) => {
    const needsRunnerFallback = items.some(
      (it) =>
        (it.id === 'pixel-runner' || it.title.trim().toLowerCase() === 'pixel runner') &&
        (!it.coverDataUrl || !it.diskCoverUrl || !it.cartridgeSnapshot)
    );
    if (!needsRunnerFallback) return items;
    try {
      const [{ createStarterPlatformerSnapshot }, { getStarterDemoArtwork }] =
        await Promise.all([
          import('../../lib/starterDemo'),
          import('../../lib/starterDemoArtwork'),
        ]);
      const snap = createStarterPlatformerSnapshot();
      const artwork = getStarterDemoArtwork(snap);
      return items.map((it) => {
        if (it.id !== 'pixel-runner' && it.title.trim().toLowerCase() !== 'pixel runner') {
          return it;
        }
        return {
          ...it,
          coverDataUrl: it.coverDataUrl ?? artwork.coverDataUrl,
          diskCoverUrl: it.diskCoverUrl ?? artwork.diskCoverUrl,
          cartridgeSnapshot: it.cartridgeSnapshot ?? snap,
          tags: (it.tags ?? []).filter((t) => t.toUpperCase() !== 'EHB-64'),
        };
      });
    } catch {
      return items;
    }
  }, []);

  const refreshStoreCatalog = useCallback(
    async (forceRefresh = false) => {
      setStoreCatalogStatus('loading');
      const githubRes = await fetchGitHubStoreCatalog({ forceRefresh });
      const enriched = await enrichCatalogItems(githubRes.items);
      setCommunityItems(enriched);
      if (forceRefresh) {
        setLocalTestItems([]);
      }
      const nextStatus: GitHubStoreFetchStatus = githubRes.status;
      setStoreCatalogStatus(nextStatus);
      if (forceRefresh) {
        if (nextStatus === 'ready') {
          showToast(
            `Store refreshed (${enriched.length} ${enriched.length === 1 ? 'item' : 'items'}).`
          );
        } else if (nextStatus === 'empty') {
          showToast('Store is connected (no items published yet).');
        } else {
          showToast('Store temporarily unreachable.');
        }
      }
    },
    [enrichCatalogItems, showToast]
  );

  useEffect(() => {
    let active = true;
    setStoreCatalogStatus('loading');
    void fetchGitHubStoreCatalog().then(async (githubRes) => {
      const enriched = await enrichCatalogItems(githubRes.items);
      if (!active) return;
      setCommunityItems(enriched);
      setStoreCatalogStatus(githubRes.status);
    });
    return () => {
      active = false;
    };
  }, [enrichCatalogItems]);

  // Restore saved DH0: directory handle from IndexedDB on startup
  useEffect(() => {
    let active = true;
    void restoreSavedDriveHandle().then(({ handle, status }) => {
      if (!active) return;
      setDriveHandle(handle);
      setLocalDriveState((prev) => ({
        ...prev,
        status,
        folderName: handle?.name ?? null,
      }));
      if (handle && status === 'connected') {
        setSyncStatus('synced');
      } else {
        setSyncStatus('local');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Debounced auto-mirror to mounted DH0: folder whenever workspace changes
  useEffect(() => {
    if (!driveHandle || localDriveState.status !== 'connected') return;
    if (!libraryHydratedRef.current) return;

    const preparedProjects = prepareProjectsForDiskSync(effectiveProjects);
    const nextFp = getWorkspaceFingerprint(profile, preparedProjects, libraryAssets);
    if (nextFp === lastSyncedWorkspaceFpRef.current) {
      return;
    }

    if (driveSyncTimerRef.current) {
      window.clearTimeout(driveSyncTimerRef.current);
    }

    setSyncStatus('syncing');
    driveSyncTimerRef.current = window.setTimeout(async () => {
      driveSyncTimerRef.current = null;
      const latestProfile = profileRef.current;
      const latestProjects = prepareProjectsForDiskSync(effectiveProjectsRef.current);
      const latestLibrary = libraryAssetsRef.current;
      try {
        const res = await syncWorkspaceToLocalDrive(
          driveHandle,
          {
            profile: latestProfile,
            projects: latestProjects,
            libraryAssets: latestLibrary,
          },
          { allowPrune: false }
        );
        lastSyncedWorkspaceFpRef.current = getWorkspaceFingerprint(
          latestProfile,
          latestProjects,
          latestLibrary
        );
        setSyncStatus('synced');
        setLocalDriveState((prev) => ({
          ...prev,
          status: 'connected',
          lastSyncedAtMs: res.syncedAtMs,
          syncedFilesCount: res.fileCount,
          errorMessage: undefined,
        }));
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'DH0_PERMISSION_REQUIRED') {
          setSyncStatus('local');
          setLocalDriveState((prev) => ({
            ...prev,
            status: 'needs-permission',
          }));
        } else {
          setSyncStatus('error');
          setLocalDriveState((prev) => ({
            ...prev,
            status: 'error',
            errorMessage: 'Failed writing to DH0: folder.',
          }));
        }
      }
    }, 1500);

    return () => {
      if (driveSyncTimerRef.current) {
        window.clearTimeout(driveSyncTimerRef.current);
        driveSyncTimerRef.current = null;
      }
    };
  }, [driveHandle, localDriveState.status, profile, effectiveProjects, libraryAssets]);

  const applyImportedBundle = useCallback(
    (
      bundle: ImportedWorkspaceBundle,
      sourceLabel: string,
      options?: { silent?: boolean; applyProfile?: boolean }
    ) => {
      const shouldApplyProfile = options?.applyProfile !== false;
      const currentProfile = profileRef.current;
      let nextProfile = currentProfile;
      let pulledFoldersCount = 0;

      if (bundle.profile) {
        const cleanRemoteProfile = sanitizeProfile(bundle.profile);
        const mergedFolders = mergeDesktopFolders(
          currentProfile.folders,
          cleanRemoteProfile.folders,
          { preferRemoteMeta: shouldApplyProfile }
        );
        pulledFoldersCount = mergedFolders.pulledFoldersCount;

        if (shouldApplyProfile) {
          nextProfile = {
            ...cleanRemoteProfile,
            folders: mergedFolders.folders,
          };
          setProfile(nextProfile);
        } else if (pulledFoldersCount > 0) {
          nextProfile = {
            ...currentProfile,
            folders: mergedFolders.folders,
          };
          setProfile(nextProfile);
        }
      }

      const cleanRemoteProjects = bundle.projects
        .filter((p) => p && typeof p === 'object')
        .map((p) => sanitizeCartridge(p));

      const cleanRemoteAssets = sanitizeLibraryAssets(bundle.libraryAssets, MAX_LIBRARY_ASSETS);

      const merged = mergeWorkspaceProjectsAndLibrary(
        prepareProjectsForDiskSync(effectiveProjectsRef.current),
        cleanRemoteProjects,
        libraryAssetsRef.current,
        cleanRemoteAssets
      );

      if (merged.pulledProjectsCount > 0) {
        for (const p of merged.projects) {
          const wasPulled = cleanRemoteProjects.some((rp) => rp.id === p.id && rp.updatedAtMs === p.updatedAtMs);
          if (wasPulled) {
            writeBlocklyWorkspacesToLocalStorage(p);
          }
        }
        mergeCloudProjects?.(merged.projects);
        const matchActive = merged.projects.find((p) => p.id === cartridgeRef.current.id);
        const remoteUpdatedActive = cleanRemoteProjects.find(
          (rp) => rp.id === cartridgeRef.current.id
        );
        if (
          remoteUpdatedActive &&
          matchActive &&
          (remoteUpdatedActive.updatedAtMs ?? 0) > (cartridgeRef.current.updatedAtMs ?? 0)
        ) {
          setCartridge(matchActive);
        } else if (!matchActive && merged.projects[0]) {
          setCartridge(merged.projects[0]);
        }
      }

      if (merged.pulledAssetsCount > 0) {
        setLibraryAssets(merged.libraryAssets.slice(0, MAX_LIBRARY_ASSETS));
      }

      lastSyncedWorkspaceFpRef.current = getWorkspaceFingerprint(
        nextProfile,
        merged.projects,
        merged.libraryAssets
      );

      if (!options?.silent) {
        soundEngine.playSfx('powerup');
        showToast(
          `${sourceLabel}: loaded ${merged.pulledProjectsCount} newer projects, ${merged.pulledAssetsCount} newer assets & ${pulledFoldersCount} folders.`
        );
      }

      return {
        profile: nextProfile,
        projects: merged.projects,
        libraryAssets: merged.libraryAssets,
        pulledProjectsCount: merged.pulledProjectsCount,
        pulledAssetsCount: merged.pulledAssetsCount,
        pulledFoldersCount,
      };
    },
    [mergeCloudProjects, setCartridge, showToast]
  );

  const syncToLocalDriveNow = useCallback(
    async (
      overrideHandle?: FileSystemDirectoryHandle,
      overridePayload?: {
        profile: DesktopProfileState;
        projects: CraftCartridge[];
        libraryAssets: LibraryAsset[];
      },
      options?: { allowPrune?: boolean; silent?: boolean }
    ) => {
      const targetHandle = overrideHandle ?? driveHandle;
      if (!targetHandle) return;
      if (driveSyncTimerRef.current) {
        window.clearTimeout(driveSyncTimerRef.current);
        driveSyncTimerRef.current = null;
      }
      const nextProfile = overridePayload?.profile ?? profileRef.current;
      const nextProjects = overridePayload?.projects ?? prepareProjectsForDiskSync(effectiveProjectsRef.current);
      const nextLibrary = overridePayload?.libraryAssets ?? libraryAssetsRef.current;
      setSyncStatus('syncing');
      try {
        const res = await syncWorkspaceToLocalDrive(
          targetHandle,
          {
            profile: nextProfile,
            projects: nextProjects,
            libraryAssets: nextLibrary,
          },
          { allowPrune: Boolean(options?.allowPrune) }
        );
        lastSyncedWorkspaceFpRef.current = getWorkspaceFingerprint(
          nextProfile,
          nextProjects,
          nextLibrary
        );
        setSyncStatus('synced');
        setLocalDriveState((prev) => ({
          ...prev,
          status: 'connected',
          folderName: targetHandle.name,
          lastSyncedAtMs: res.syncedAtMs,
          syncedFilesCount: res.fileCount,
          errorMessage: undefined,
        }));
        if (!options?.silent) {
          soundEngine.playSfx('coin');
          showToast(`Synced DH0: (${targetHandle.name}) with ${res.fileCount} files.`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setSyncStatus(msg === 'DH0_PERMISSION_REQUIRED' ? 'local' : 'error');
        setLocalDriveState((prev) => ({
          ...prev,
          status: msg === 'DH0_PERMISSION_REQUIRED' ? 'needs-permission' : 'error',
          errorMessage:
            msg === 'DH0_PERMISSION_REQUIRED'
              ? 'Please grant write permission for DH0:.'
              : 'DH0: sync failed.',
        }));
      }
    },
    [driveHandle, showToast]
  );

  const mergeAndSyncDriveHandle = useCallback(
    async (handle: FileSystemDirectoryHandle) => {
      let mergedPayload: {
        profile: DesktopProfileState;
        projects: CraftCartridge[];
        libraryAssets: LibraryAsset[];
        pulledProjectsCount: number;
        pulledAssetsCount: number;
        pulledFoldersCount: number;
      } | null = null;
      try {
        const existing = await pullWorkspaceFromLocalDrive(handle);
        if (existing.importedFilesCount > 0) {
          const isLocalFresh =
            effectiveProjectsRef.current.length <= 1 && libraryAssetsRef.current.length <= 2;
          mergedPayload = applyImportedBundle(existing, `DH0: "${handle.name}"`, {
            silent: true,
            applyProfile: isLocalFresh,
          });
        }
      } catch {
        // Fresh or empty folder — mirror current workspace right away
      }

      if (mergedPayload) {
        await syncToLocalDriveNow(
          handle,
          {
            profile: mergedPayload.profile,
            projects: mergedPayload.projects,
            libraryAssets: mergedPayload.libraryAssets,
          },
          { allowPrune: false, silent: true }
        );
        soundEngine.playSfx(
          mergedPayload.pulledProjectsCount > 0 ||
            mergedPayload.pulledAssetsCount > 0 ||
            mergedPayload.pulledFoldersCount > 0
            ? 'powerup'
            : 'coin'
        );
        showToast(
          `DH0: "${handle.name}" synced (${mergedPayload.pulledProjectsCount} proj / ${mergedPayload.pulledAssetsCount} assets / ${mergedPayload.pulledFoldersCount} folders pulled).`
        );
      } else {
        await syncToLocalDriveNow(handle, undefined, { allowPrune: false });
      }
    },
    [applyImportedBundle, showToast, syncToLocalDriveNow]
  );

  const mountLocalDrive = useCallback(async () => {
    const res = await mountLocalDriveFolder();
    if (!res.handle) {
      if (res.error) {
        setLocalDriveState((prev) => ({
          ...prev,
          capability: res.capability,
          status: res.capability === 'iframe-blocked' ? 'iframe-blocked' : prev.status,
          errorMessage: res.error,
        }));
        showToast(res.error);
      }
      return;
    }

    setDriveHandle(res.handle);
    setLocalDriveState((prev) => ({
      ...prev,
      capability: 'available',
      status: 'connected',
      folderName: res.handle!.name,
      errorMessage: undefined,
    }));

    await mergeAndSyncDriveHandle(res.handle);
  }, [mergeAndSyncDriveHandle, showToast]);

  const reconnectLocalDrive = useCallback(async () => {
    const res = await reconnectDriveHandle(driveHandle);
    setDriveHandle(res.handle);
    setLocalDriveState((prev) => ({
      ...prev,
      status: res.status,
      folderName: res.handle?.name ?? null,
      errorMessage: res.error,
    }));
    if (res.handle && res.status === 'connected') {
      await mergeAndSyncDriveHandle(res.handle);
    } else if (res.error) {
      showToast(res.error);
    }
  }, [driveHandle, mergeAndSyncDriveHandle, showToast]);

  const unmountLocalDrive = useCallback(() => {
    if (driveSyncTimerRef.current) {
      window.clearTimeout(driveSyncTimerRef.current);
      driveSyncTimerRef.current = null;
    }
    void unmountLocalDriveFolder();
    setDriveHandle(null);
    setSyncStatus('local');
    const cap = getLocalDriveCapability();
    setLocalDriveState({
      capability: cap,
      status:
        cap === 'iframe-blocked'
          ? 'iframe-blocked'
          : cap === 'unsupported'
            ? 'unsupported'
            : 'unmounted',
      folderName: null,
      lastSyncedAtMs: loadLastDriveSyncMs(),
      syncedFilesCount: 0,
    });
    showToast('DH0: unmounted (browser IndexedDB storage remains active).');
  }, [showToast]);

  const importFromLocalDrive = useCallback(async () => {
    if (!driveHandle) {
      showToast('Please mount a local folder as DH0: first.');
      return;
    }
    try {
      const bundle = await pullWorkspaceFromLocalDrive(driveHandle);
      if (bundle.importedFilesCount === 0) {
        showToast('No PULSAR files found in DH0: folder yet.');
        return;
      }
      applyImportedBundle(bundle, `DH0: "${driveHandle.name}"`, { applyProfile: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed loading from DH0:.');
    }
  }, [driveHandle, applyImportedBundle, showToast]);

  const exportWorkspaceZip = useCallback(() => {
    const res = exportWorkspaceBackupZip({
      profile: profileRef.current,
      projects: prepareProjectsForDiskSync(effectiveProjectsRef.current),
      libraryAssets: libraryAssetsRef.current,
    });
    soundEngine.playSfx('coin');
    showToast(`Backup saved: ${res.filename} (${res.fileCount} files).`);
  }, [showToast]);

  const importWorkspaceZip = useCallback(
    async (file: File) => {
      try {
        const bundle = await importWorkspaceBackupZip(file);
        if (bundle.importedFilesCount === 0) {
          showToast('No valid PULSAR data found in backup archive.');
          return;
        }
        applyImportedBundle(bundle, 'Backup restored');
      } catch {
        showToast('Could not read ZIP backup.');
      }
    },
    [applyImportedBundle, showToast]
  );

  const allStoreItems = useMemo(() => {
    const map = new Map<string, StoreCatalogItem>();
    for (const item of CURATED_STORE_ITEMS) map.set(item.id, item);
    for (const item of communityItems) map.set(item.id, item);
    for (const item of localTestItems) map.set(item.id, item);
    return Array.from(map.values());
  }, [communityItems, localTestItems]);

  const resolveStoreItemSnapshot = useCallback(
    async (item: StoreCatalogItem): Promise<StoreCatalogItem> => {
      if (item.itemKind === 'asset' && item.assetPayload) return item;
      if (item.itemKind !== 'asset' && item.cartridgeSnapshot) return item;
      const hydrated = await hydrateStoreItemSnapshot(item);
      if (hydrated.cartridgeSnapshot || hydrated.assetPayload) {
        setCommunityItems((prev) =>
          prev.map((entry) => (entry.id === hydrated.id ? hydrated : entry))
        );
      }
      return hydrated;
    },
    []
  );

  const registerLocalTestStoreItem = useCallback(
    (item: StoreCatalogItem) => {
      setLocalTestItems((prev) => [item, ...prev.filter((x) => x.id !== item.id)]);
    },
    []
  );

  const registerPublishedStoreItem = useCallback((item: StoreCatalogItem) => {
    setCommunityItems((prev) => [item, ...prev.filter((x) => x.id !== item.id)]);
    setLocalTestItems((prev) => prev.filter((x) => x.id !== item.id));
    setStoreCatalogStatus('ready');
  }, []);

  const removePublishedStoreItem = useCallback((diskId: string) => {
    setCommunityItems((prev) => prev.filter((x) => x.id !== diskId));
    setLocalTestItems((prev) => prev.filter((x) => x.id !== diskId));
    setProfile((prev) => {
      const hadInstalled = prev.installedToolIds.includes(diskId);
      const hadPinned = prev.pinnedDesktopIds.includes(diskId);
      const hadInFolder = prev.folders.some((f) => f.itemIds.includes(diskId));
      if (!hadInstalled && !hadPinned && !hadInFolder) return prev;
      return {
        ...prev,
        installedToolIds: prev.installedToolIds.filter((id) => id !== diskId),
        pinnedDesktopIds: prev.pinnedDesktopIds.filter((id) => id !== diskId),
        folders: prev.folders.map((f) => ({
          ...f,
          itemIds: f.itemIds.filter((id) => id !== diskId),
        })),
      };
    });
  }, []);

  const desktopShortcuts: DesktopShortcut[] = useMemo(() => {
    const installedShortcuts: DesktopShortcut[] = profile.installedToolIds
      .map((id) => allStoreItems.find((item) => item.id === id))
      .filter((item): item is StoreCatalogItem => Boolean(item) && item?.itemKind !== 'asset')
      .map((item) => ({
        id: item.id,
        label: item.shortcutLabel,
        subtitle: item.category === 'game' ? 'Store Game' : 'User Tool',
        iconKey: item.iconKey,
        isStoreTool: true,
      }));
    return [...CORE_SHORTCUTS, ...installedShortcuts];
  }, [profile.installedToolIds, allStoreItems]);

  const changeTheme = useCallback((theme: CraftTheme) => {
    setProfile((prev) => ({ ...prev, theme }));
  }, []);

  const changeWallpaper = useCallback((wallpaper: WallpaperId) => {
    setProfile((prev) => ({ ...prev, wallpaper }));
  }, []);

  const updateCustomWallpaper = useCallback(
    (patch: {
      url?: string | null;
      fit?: 'cover' | 'contain' | 'tile';
      pixelated?: boolean;
      pixelWidth?: number;
      activate?: boolean;
    }) => {
      setProfile((prev) => {
        const next: DesktopProfileState = { ...prev };
        if (patch.url === null) {
          delete next.customWallpaperUrl;
        } else if (typeof patch.url === 'string') {
          next.customWallpaperUrl = patch.url;
          if (patch.activate !== false) {
            next.wallpaper = 'custom-image';
          }
        }
        if (patch.fit) {
          next.customWallpaperFit = patch.fit;
        }
        if (typeof patch.pixelated === 'boolean') {
          next.customWallpaperPixelated = patch.pixelated;
        }
        if (typeof patch.pixelWidth === 'number' && Number.isFinite(patch.pixelWidth)) {
          next.customWallpaperPixelWidth = Math.max(160, Math.min(960, Math.round(patch.pixelWidth)));
        }
        return next;
      });
    },
    []
  );

  const toggleGridSnap = useCallback(() => {
    setProfile((prev) => ({ ...prev, gridSnap: !prev.gridSnap }));
  }, []);

  const toggleSound = useCallback(() => {
    setProfile((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  const toggleConfirmAssetOverwrite = useCallback(() => {
    setProfile((prev) => ({
      ...prev,
      confirmAssetOverwrite: prev.confirmAssetOverwrite === false ? true : false,
    }));
  }, []);

  const changeUiFont = useCallback((uiFont: 'crisp' | 'tech' | 'pixel') => {
    setProfile((prev) => ({ ...prev, uiFont }));
  }, []);

  const moveShortcut = useCallback((id: AppId, pos: ShortcutPosition) => {
    setProfile((prev) => ({
      ...prev,
      shortcutPositions: {
        ...prev.shortcutPositions,
        [id]: pos,
      },
    }));
  }, []);

  const moveShortcuts = useCallback((updates: Record<string, ShortcutPosition>) => {
    setProfile((prev) => ({
      ...prev,
      shortcutPositions: {
        ...prev.shortcutPositions,
        ...updates,
      },
    }));
  }, []);

  const installStoreTool = useCallback(
    async (item: StoreCatalogItem) => {
      if (item.itemKind === 'asset') return;
      if (item.diskUrl && !item.cartridgeSnapshot) {
        void resolveStoreItemSnapshot(item);
      }

      const alreadyInstalled = profileRef.current.installedToolIds.includes(item.id);
      setProfile((prev) => {
        if (prev.installedToolIds.includes(item.id)) {
          if (item.cartridgeColor && prev.cartridgeColors?.[item.id] !== item.cartridgeColor) {
            return {
              ...prev,
              cartridgeColors: {
                ...(prev.cartridgeColors ?? {}),
                [item.id]: item.cartridgeColor,
              },
            };
          }
          return prev;
        }
        const idx = prev.installedToolIds.length;
        const desktopEl = document.querySelector<HTMLElement>('[data-craft-desktop="true"]');
        const vw = desktopEl ? desktopEl.clientWidth : typeof window !== 'undefined' ? window.innerWidth : 1440;
        const vh = desktopEl ? desktopEl.clientHeight : typeof window !== 'undefined' ? Math.max(480, window.innerHeight - 80) : 820;
        const stepX = 112;
        const stepY = 96;
        const rowsPerCol = Math.max(2, Math.floor((vh - 16) / stepY));
        const slotIdx = idx + 1; // Row 0 col 0 from right reserved for DH0:
        const colFromRight = Math.floor(slotIdx / rowsPerCol);
        const row = slotIdx % rowsPerCol;
        const baseRightX = Math.max(16, Math.floor((vw - 112) / 16) * 16);
        const colX = Math.max(16, baseRightX - colFromRight * stepX);
        const posY = 16 + row * stepY;
        return {
          ...prev,
          installedToolIds: [...prev.installedToolIds, item.id].slice(0, 48),
          pinnedDesktopIds: Array.from(new Set([...prev.pinnedDesktopIds, item.id])).slice(0, 48),
          deletedCartridgeIds: prev.deletedCartridgeIds.filter((id) => id !== item.id),
          trashedItems: prev.trashedItems.filter(
            (t) => !(t.kind === 'cartridge' && t.itemId === item.id)
          ),
          shortcutPositions: {
            ...prev.shortcutPositions,
            [item.id]: { x: colX, y: posY },
          },
          ...(item.cartridgeColor
            ? {
                cartridgeColors: {
                  ...(prev.cartridgeColors ?? {}),
                  [item.id]: item.cartridgeColor,
                },
              }
            : {}),
        };
      });

      if (!alreadyInstalled) {
        soundEngine.playSfx('coin');
        showToast(`Added "${item.shortcutLabel}" to your PULSAR Desktop.`);
      }
    },
    [resolveStoreItemSnapshot, showToast]
  );

  const removeStoreTool = useCallback(
    (toolId: string, sourceHint?: 'sidebar' | 'desktop') => {
      const wasPos = profileRef.current.shortcutPositions[toolId];
      const fromSidebar = sourceHint ? sourceHint === 'sidebar' : !wasPos || wasPos.x <= 64;
      setProfile((prev) => {
        const nextPinnedIds = prev.pinnedDesktopIds.filter((id) => id !== toolId);
        const nextPositions = fromSidebar
          ? arrangeLeftSidebarPositions(prev, nextPinnedIds, prev.folders)
          : prev.shortcutPositions;
        return {
          ...prev,
          pinnedDesktopIds: nextPinnedIds,
          shortcutPositions: nextPositions,
        };
      });
      showToast(
        fromSidebar
          ? 'Unpinned from Sidebar (still available in DISKS).'
          : 'Removed from Desktop (still available in DISKS).'
      );
    },
    [showToast]
  );

  const moveCartridgeToTrash = useCallback(
    (cartridgeId: string) => {
      if (isProtectedSystemApp(cartridgeId)) {
        showToast('System tools cannot be deleted.');
        return;
      }

      const current = profileRef.current;
      if (current.trashedItems.some((t) => t.kind === 'cartridge' && t.itemId === cartridgeId)) {
        return;
      }

      const storeMatch = allStoreItems.find((item) => item.id === cartridgeId);
      const label = (storeMatch?.shortcutLabel || storeMatch?.title || cartridgeId).slice(0, 64);
      const iconKey = storeMatch?.iconKey || 'tool';

      setProfile((prev) => {
        if (prev.trashedItems.some((t) => t.kind === 'cartridge' && t.itemId === cartridgeId)) {
          return prev;
        }
        const containingFolder = prev.folders.find((f) => f.itemIds.includes(cartridgeId));
        const originalParentPath: ExplorerPath = containingFolder
          ? `/folders/${containingFolder.id}`
          : '/cartridges';
        const wasInstalled = prev.installedToolIds.includes(cartridgeId);
        const wasPinned = prev.pinnedDesktopIds.includes(cartridgeId);

        const trashEntry: TrashedItem = {
          id: `trash-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          kind: 'cartridge',
          itemId: cartridgeId,
          label,
          iconKey,
          originalParentPath,
          wasInstalled,
          wasPinned,
          deletedAtMs: Date.now(),
        };

        return {
          ...prev,
          installedToolIds: prev.installedToolIds.filter((id) => id !== cartridgeId),
          pinnedDesktopIds: prev.pinnedDesktopIds.filter((id) => id !== cartridgeId),
          folders: prev.folders.map((f) => ({
            ...f,
            itemIds: f.itemIds.filter((id) => id !== cartridgeId),
          })),
          trashedItems: [trashEntry, ...prev.trashedItems].slice(0, 32),
        };
      });

      soundEngine.playSfx('bounce');
      showToast(`Moved "${label}" to Trash.`);
    },
    [allStoreItems, showToast]
  );

  const togglePinDesktop = useCallback(
    (appId: AppId, sourceHint?: 'sidebar' | 'desktop') => {
      if (appId === 'craft-system') return;
      const isCurrentlyPinned = profileRef.current.pinnedDesktopIds.includes(appId);
      const wasPos = profileRef.current.shortcutPositions[appId];
      const fromSidebar = sourceHint ? sourceHint === 'sidebar' : !wasPos || wasPos.x <= 64;
      setProfile((prev) => {
        const currentlyPinned = prev.pinnedDesktopIds.includes(appId);
        if (currentlyPinned) {
          const nextPinnedIds = prev.pinnedDesktopIds.filter((id) => id !== appId);
          return {
            ...prev,
            pinnedDesktopIds: nextPinnedIds,
            shortcutPositions: fromSidebar
              ? arrangeLeftSidebarPositions(prev, nextPinnedIds, prev.folders)
              : prev.shortcutPositions,
          };
        }
        const nextPinnedIds = Array.from(new Set([...prev.pinnedDesktopIds, appId])).slice(0, 48);
        const nextFolders = prev.folders.map((f) => ({
          ...f,
          itemIds: f.itemIds.filter((id) => id !== appId),
        }));
        return {
          ...prev,
          pinnedDesktopIds: nextPinnedIds,
          folders: nextFolders,
          shortcutPositions: arrangeLeftSidebarPositions(prev, nextPinnedIds, nextFolders, appId),
        };
      });
      soundEngine.playSfx('coin');
      if (isCurrentlyPinned) {
        showToast(fromSidebar ? 'Removed from Sidebar.' : 'Removed from Desktop.');
      } else {
        showToast('Pinned to Sidebar.');
      }
    },
    [showToast]
  );

  const placeExplorerItemOnDesktop = useCallback(
    (
      kind: 'app' | 'project' | 'folder' | 'library-asset',
      id: string,
      pos: ShortcutPosition,
      label?: string
    ) => {
      if (!id) return;
      let feedback = '';

      if (kind === 'library-asset') {
        const asset = libraryAssetsRef.current.find((a) => a.id === id);
        if (!asset) return;
        setLibraryAssets((prev) =>
          prev.map((a) =>
            a.id === id
              ? { ...a, folderId: DESKTOP_ASSET_FOLDER_ID, updatedAtMs: Date.now() }
              : a
          )
        );
        setProfile((prev) => {
          const snap = (v: number) => (prev.gridSnap ? Math.round(v / 16) * 16 : Math.round(v));
          const clampedPos: ShortcutPosition = {
            x: Math.max(16, snap(pos.x)),
            y: Math.max(16, snap(pos.y)),
          };
          return {
            ...prev,
            shortcutPositions: {
              ...prev.shortcutPositions,
              [id]: clampedPos,
            },
          };
        });
        soundEngine.playSfx('coin');
        showToast(`Placed "${label || asset.name}" on Desktop.`);
        return;
      }

      setProfile((prev) => {
        const snap = (v: number) => (prev.gridSnap ? Math.round(v / 16) * 16 : Math.round(v));
        const clampedPos: ShortcutPosition = {
          x: Math.max(16, snap(pos.x)),
          y: Math.max(16, snap(pos.y)),
        };

        if (kind === 'folder') {
          const folder = prev.folders.find((f) => f.id === id);
          if (!folder) return prev;
          if (isSystemAssetFolderId(id)) {
            const nextPinnedIds = Array.from(new Set([...prev.pinnedDesktopIds, id])).slice(0, 48);
            feedback = `Pinned "${folder.name}" shortcut to Desktop.`;
            return {
              ...prev,
              pinnedDesktopIds: nextPinnedIds,
              shortcutPositions: {
                ...prev.shortcutPositions,
                [id]: clampedPos,
              },
            };
          }
          feedback = `Placed "${folder.name}" on Desktop.`;
          return {
            ...prev,
            folders: prev.folders.map((f) =>
              f.id === id ? { ...f, parentPath: '/desktop' } : f
            ),
            shortcutPositions: {
              ...prev.shortcutPositions,
              [id]: clampedPos,
            },
          };
        }

        const nextPinnedIds =
          id === 'craft-system'
            ? prev.pinnedDesktopIds
            : Array.from(new Set([...prev.pinnedDesktopIds, id])).slice(0, 48);
        const nextFolders = prev.folders.map((f) =>
          f.itemIds.includes(id)
            ? { ...f, itemIds: f.itemIds.filter((itemId) => itemId !== id) }
            : f
        );
        feedback = label ? `Placed "${label}" on Desktop.` : 'Placed item on Desktop.';
        return {
          ...prev,
          pinnedDesktopIds: nextPinnedIds,
          folders: nextFolders,
          shortcutPositions: {
            ...prev.shortcutPositions,
            [id]: clampedPos,
          },
        };
      });

      if (feedback) {
        soundEngine.playSfx('coin');
        showToast(feedback);
      }
    },
    [showToast]
  );

  const createFolder = useCallback(
    (
      name: string,
      pos: ShortcutPosition,
      initialItemIds: string[] = [],
      color: FolderColor = 'blue',
      parentPath: ExplorerPath = '/desktop'
    ): DesktopFolder | null => {
      const cleanName = name.trim().slice(0, 32) || 'New Folder';
      const id = `folder-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      let created: DesktopFolder | null = null;

      setProfile((prev) => {
        if (prev.folders.length >= MAX_USER_FOLDERS) {
          showToast(`Maximum of ${MAX_USER_FOLDERS} folders reached.`);
          return prev;
        }
        const cleanItems = Array.from(
          new Set(
            initialItemIds.filter(
              (item) => !item.startsWith('folder-') && !isSystemAssetFolderId(item)
            )
          )
        ).slice(0, 24);
        const itemSet = new Set(cleanItems);
        const nextFolder: DesktopFolder = {
          id,
          name: cleanName,
          itemIds: cleanItems,
          color,
          parentPath,
        };
        created = nextFolder;

        const snap = (v: number) => (prev.gridSnap ? Math.round(v / 16) * 16 : Math.round(v));
        const nextPositions =
          parentPath === '/desktop'
            ? {
                ...prev.shortcutPositions,
                [id]: { x: Math.max(16, snap(pos.x)), y: Math.max(16, snap(pos.y)) },
              }
            : prev.shortcutPositions;

        return {
          ...prev,
          folders: [
            ...prev.folders.map((f) => ({
              ...f,
              itemIds: f.itemIds.filter((item) => !itemSet.has(item)),
            })),
            nextFolder,
          ],
          shortcutPositions: nextPositions,
        };
      });

      if (created) {
        soundEngine.playSfx('coin');
      }
      return created;
    },
    [showToast]
  );

  const createFolderTree = useCallback(
    (
      name: string,
      subfolderSpecs: Array<{ name: string; color?: FolderColor }>,
      pos: ShortcutPosition,
      initialItemIds: string[] = [],
      color: FolderColor = 'blue',
      parentPath: ExplorerPath = '/desktop'
    ): DesktopFolder | null => {
      const cleanName = name.trim().slice(0, 32) || 'New Folder';
      const rootId = `folder-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      let createdRoot: DesktopFolder | null = null;

      setProfile((prev) => {
        if (prev.folders.length >= MAX_USER_FOLDERS) {
          showToast(`Maximum of ${MAX_USER_FOLDERS} folders reached.`);
          return prev;
        }
        const cleanItems = Array.from(
          new Set(
            initialItemIds.filter(
              (item) => !item.startsWith('folder-') && !isSystemAssetFolderId(item)
            )
          )
        ).slice(0, 24);
        const itemSet = new Set(cleanItems);
        const rootFolder: DesktopFolder = {
          id: rootId,
          name: cleanName,
          itemIds: cleanItems,
          color,
          parentPath,
        };
        createdRoot = rootFolder;

        const remainingSlots = Math.max(0, MAX_USER_FOLDERS - prev.folders.length - 1);
        const subFolders: DesktopFolder[] = subfolderSpecs
          .slice(0, remainingSlots)
          .map((spec, idx) => ({
            id: `folder-${Date.now().toString(36)}-${idx.toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
            name: spec.name.trim().slice(0, 32) || `Folder ${idx + 1}`,
            itemIds: [],
            color: spec.color ?? color,
            parentPath: `/folders/${rootId}` as ExplorerPath,
          }));

        const snap = (v: number) => (prev.gridSnap ? Math.round(v / 16) * 16 : Math.round(v));
        const nextPositions =
          parentPath === '/desktop'
            ? {
                ...prev.shortcutPositions,
                [rootId]: { x: Math.max(16, snap(pos.x)), y: Math.max(16, snap(pos.y)) },
              }
            : prev.shortcutPositions;

        return {
          ...prev,
          folders: [
            ...prev.folders.map((f) => ({
              ...f,
              itemIds: f.itemIds.filter((item) => !itemSet.has(item)),
            })),
            rootFolder,
            ...subFolders,
          ],
          shortcutPositions: nextPositions,
        };
      });

      if (createdRoot) {
        soundEngine.playSfx('coin');
      }
      return createdRoot;
    },
    [showToast]
  );

  const renameFolder = useCallback(
    (folderId: string, nextName: string) => {
      if (isSystemAssetFolderId(folderId)) {
        showToast('System folders cannot be renamed.');
        return;
      }
      const cleanName = nextName.trim().slice(0, 32);
      if (!cleanName) return;
      setProfile((prev) => ({
        ...prev,
        folders: prev.folders.map((f) => (f.id === folderId ? { ...f, name: cleanName } : f)),
      }));
    },
    [showToast]
  );

  const recolorFolder = useCallback((folderId: string, color: FolderColor) => {
    setProfile((prev) => ({
      ...prev,
      folders: prev.folders.map((f) => (f.id === folderId ? { ...f, color } : f)),
    }));
  }, []);

  const recolorCartridge = useCallback((cartridgeId: string, color: CartridgeShellColor) => {
    const cleanId = cartridgeId.trim().slice(0, 64);
    if (!cleanId) return;
    setProfile((prev) => {
      const nextMap: Record<string, CartridgeShellColor> = { ...(prev.cartridgeColors ?? {}) };
      if (!(cleanId in nextMap) && Object.keys(nextMap).length >= 48) {
        const oldestKey = Object.keys(nextMap)[0];
        if (oldestKey) delete nextMap[oldestKey];
      }
      nextMap[cleanId] = color;
      return { ...prev, cartridgeColors: nextMap };
    });
  }, []);

  const reorderFolders = useCallback((sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    setProfile((prev) => {
      const fromIdx = prev.folders.findIndex((f) => f.id === sourceId);
      const toIdx = prev.folders.findIndex((f) => f.id === targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...prev.folders];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { ...prev, folders: next };
    });
  }, []);

  const moveFolderToPath = useCallback(
    (folderId: string, targetPath: ExplorerPath) => {
      let movedName = '';
      let targetLabel: string = targetPath;

      if (isSystemAssetFolderId(folderId)) {
        const spec = SYSTEM_ASSET_FOLDER_SPECS.find((s) => s.id === folderId);
        if (!spec || targetPath !== spec.parentPath) {
          showToast('System folders stay inside SYSTEM.');
          return;
        }
      }

      setProfile((prev) => {
        const folder = prev.folders.find((f) => f.id === folderId);
        if (!folder) return prev;
        const currentParent = folder.parentPath ?? '/desktop';
        if (currentParent === targetPath) return prev;

        if (targetPath === `/folders/${folderId}`) return prev;
        if (targetPath.startsWith('/folders/')) {
          let cursorId: string | null = targetPath.slice('/folders/'.length);
          const visited = new Set<string>([folderId]);
          while (cursorId) {
            if (visited.has(cursorId)) return prev;
            visited.add(cursorId);
            const cur = prev.folders.find((f) => f.id === cursorId);
            if (!cur || !cur.parentPath?.startsWith('/folders/')) break;
            cursorId = cur.parentPath.slice('/folders/'.length);
          }
          const targetFolder = prev.folders.find(
            (f) => f.id === targetPath.slice('/folders/'.length)
          );
          if (targetFolder) targetLabel = targetFolder.name;
        }

        movedName = folder.name;
        const nextPositions = { ...prev.shortcutPositions };
        if (targetPath === '/desktop' && !nextPositions[folderId]) {
          const desktopFoldersCount = prev.folders.filter(
            (f) => (f.parentPath ?? '/desktop') === '/desktop'
          ).length;
          const slotIdx = prev.pinnedDesktopIds.length + desktopFoldersCount;
          const desktopEl = document.querySelector<HTMLElement>('[data-craft-desktop="true"]');
          const vh = desktopEl
            ? desktopEl.clientHeight
            : typeof window !== 'undefined'
              ? Math.max(480, window.innerHeight - 80)
              : 820;
          const rowsPerCol = Math.max(1, Math.floor((vh - 16) / 96));
          nextPositions[folderId] = {
            x: 16 + Math.floor(slotIdx / rowsPerCol) * 112,
            y: 16 + (slotIdx % rowsPerCol) * 96,
          };
        }

        return {
          ...prev,
          folders: prev.folders.map((f) =>
            f.id === folderId ? { ...f, parentPath: targetPath } : f
          ),
          shortcutPositions: nextPositions,
        };
      });

      if (movedName) {
        soundEngine.playSfx('coin');
        showToast(`Moved "${movedName}" to ${targetLabel}.`);
      }
    },
    [showToast]
  );

  const deleteFolder = useCallback(
    (folderId: string) => {
      if (isSystemAssetFolderId(folderId)) {
        showToast('System folders cannot be deleted.');
        return;
      }
      const currentTarget = profileRef.current.folders.find((f) => f.id === folderId);
      if (!currentTarget) return;
      const folderName = currentTarget.name;
      const wasDesktopFolder = (currentTarget.parentPath ?? '/desktop') === '/desktop';

      setProfile((prev) => {
        const target = prev.folders.find((f) => f.id === folderId);
        if (!target) return prev;
        const parentPath: ExplorerPath = target.parentPath ?? '/desktop';
        const isDesktop = parentPath === '/desktop';
        const folderPos = prev.shortcutPositions[folderId] ?? { x: 128, y: 16 };
        const nextPositions = { ...prev.shortcutPositions };
        delete nextPositions[folderId];

        if (isDesktop) {
          target.itemIds.forEach((itemId, idx) => {
            nextPositions[itemId] = {
              x: Math.max(16, folderPos.x + (idx % 3) * 112),
              y: Math.max(16, folderPos.y + Math.floor(idx / 3) * 96),
            };
          });
        }

        const nextFolders = prev.folders
          .filter((f) => f.id !== folderId)
          .map((f) =>
            f.parentPath === `/folders/${folderId}` ? { ...f, parentPath } : f
          );

        const trashEntry: TrashedItem = {
          id: `trash-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          kind: 'folder',
          itemId: target.id,
          label: target.name,
          folderColor: target.color ?? 'blue',
          folderItemIds: target.itemIds.slice(0, 24),
          originalParentPath: parentPath,
          deletedAtMs: Date.now(),
        };

        return {
          ...prev,
          pinnedDesktopIds: isDesktop
            ? Array.from(new Set([...prev.pinnedDesktopIds, ...target.itemIds])).slice(0, 48)
            : prev.pinnedDesktopIds,
          folders: nextFolders,
          shortcutPositions: nextPositions,
          trashedItems: [
            trashEntry,
            ...prev.trashedItems.filter((t) => !(t.kind === 'folder' && t.itemId === folderId)),
          ].slice(0, 32),
        };
      });

      soundEngine.playSfx('bounce');
      showToast(
        wasDesktopFolder
          ? `Moved folder "${folderName}" to Trash. Contained items returned to Desktop.`
          : `Moved folder "${folderName}" to Trash.`
      );
    },
    [showToast]
  );

  const restoreTrashedItem = useCallback(
    (trashId: string) => {
      const current = profileRef.current;
      const currentEntry = current.trashedItems.find((t) => t.id === trashId);
      if (!currentEntry) return;
      if (currentEntry.kind === 'folder' && current.folders.length >= MAX_USER_FOLDERS) {
        showToast(`Maximum of ${MAX_USER_FOLDERS} folders reached.`);
        return;
      }

      setProfile((prev) => {
        const entry = prev.trashedItems.find((t) => t.id === trashId);
        if (!entry) return prev;
        const remainingTrash = prev.trashedItems.filter((t) => t.id !== trashId);

        if (entry.kind === 'cartridge') {
          const cid = entry.itemId;
          const nextInstalled = entry.wasInstalled
            ? Array.from(new Set([...prev.installedToolIds, cid])).slice(0, 48)
            : prev.installedToolIds;
          const nextPinned = entry.wasPinned
            ? Array.from(new Set([...prev.pinnedDesktopIds, cid])).slice(0, 48)
            : prev.pinnedDesktopIds;
          let nextFolders = prev.folders;
          if (entry.originalParentPath?.startsWith('/folders/')) {
            const targetFolderId = entry.originalParentPath.slice('/folders/'.length);
            if (prev.folders.some((f) => f.id === targetFolderId)) {
              nextFolders = prev.folders.map((f) =>
                f.id === targetFolderId
                  ? { ...f, itemIds: Array.from(new Set([...f.itemIds, cid])).slice(0, 24) }
                  : f
              );
            }
          }
          return {
            ...prev,
            installedToolIds: nextInstalled,
            pinnedDesktopIds: nextPinned,
            folders: nextFolders,
            trashedItems: remainingTrash,
            deletedCartridgeIds: prev.deletedCartridgeIds.filter((id) => id !== cid),
          };
        }

        if (prev.folders.length >= MAX_USER_FOLDERS) {
          return prev;
        }
        let targetParent: ExplorerPath = entry.originalParentPath ?? '/desktop';
        if (targetParent.startsWith('/folders/')) {
          const pid = targetParent.slice('/folders/'.length);
          if (!prev.folders.some((f) => f.id === pid)) {
            targetParent = '/cartridges';
          }
        }
        const restoredId = prev.folders.some((f) => f.id === entry.itemId)
          ? `folder-${Date.now().toString(36)}`
          : entry.itemId;
        const trashedCartSet = new Set(
          remainingTrash.filter((t) => t.kind === 'cartridge').map((t) => t.itemId)
        );
        const deletedCartSet = new Set(prev.deletedCartridgeIds);
        const restoredItems = (entry.folderItemIds ?? []).filter(
          (id) => !trashedCartSet.has(id) && !deletedCartSet.has(id)
        );
        const restoredFolder: DesktopFolder = {
          id: restoredId,
          name: entry.label.slice(0, 32) || 'Restored Folder',
          itemIds: restoredItems,
          color: entry.folderColor ?? 'blue',
          parentPath: targetParent,
        };

        const nextPositions = { ...prev.shortcutPositions };
        if (targetParent === '/desktop' && !nextPositions[restoredId]) {
          nextPositions[restoredId] = { x: 128, y: 16 + prev.folders.length * 96 };
        }

        return {
          ...prev,
          folders: [...prev.folders, restoredFolder],
          shortcutPositions: nextPositions,
          trashedItems: remainingTrash,
        };
      });

      soundEngine.playSfx('coin');
      showToast(`Restored "${currentEntry.label}".`);
    },
    [showToast]
  );

  const restoreAllTrash = useCallback(() => {
    const count = profileRef.current.trashedItems.length;
    if (count === 0) return;

    setProfile((prev) => {
      if (prev.trashedItems.length === 0) return prev;
      let nextInstalled = [...prev.installedToolIds];
      let nextPinned = [...prev.pinnedDesktopIds];
      let nextFolders = [...prev.folders];
      const nextPositions = { ...prev.shortcutPositions };
      const nextDeletedSet = new Set(prev.deletedCartridgeIds);

      for (const entry of prev.trashedItems) {
        if (entry.kind !== 'folder') continue;
        if (nextFolders.length >= MAX_USER_FOLDERS) continue;
        let targetParent: ExplorerPath = entry.originalParentPath ?? '/desktop';
        if (targetParent.startsWith('/folders/')) {
          const pid = targetParent.slice('/folders/'.length);
          if (!nextFolders.some((f) => f.id === pid)) targetParent = '/cartridges';
        }
        const restoredId = nextFolders.some((f) => f.id === entry.itemId)
          ? `folder-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 4)}`
          : entry.itemId;
        nextFolders.push({
          id: restoredId,
          name: entry.label.slice(0, 32) || 'Restored Folder',
          itemIds: (entry.folderItemIds ?? []).slice(0, 24),
          color: entry.folderColor ?? 'blue',
          parentPath: targetParent,
        });
        if (targetParent === '/desktop' && !nextPositions[restoredId]) {
          nextPositions[restoredId] = { x: 128, y: 16 + nextFolders.length * 88 };
        }
      }

      for (const entry of prev.trashedItems) {
        if (entry.kind !== 'cartridge') continue;
        const cid = entry.itemId;
        nextDeletedSet.delete(cid);
        if (entry.wasInstalled) nextInstalled = Array.from(new Set([...nextInstalled, cid])).slice(0, 48);
        if (entry.wasPinned) nextPinned = Array.from(new Set([...nextPinned, cid])).slice(0, 48);
        if (entry.originalParentPath?.startsWith('/folders/')) {
          const fid = entry.originalParentPath.slice('/folders/'.length);
          nextFolders = nextFolders.map((f) =>
            f.id === fid ? { ...f, itemIds: Array.from(new Set([...f.itemIds, cid])).slice(0, 24) } : f
          );
        }
      }

      return {
        ...prev,
        installedToolIds: nextInstalled,
        pinnedDesktopIds: nextPinned,
        folders: nextFolders,
        shortcutPositions: nextPositions,
        trashedItems: [],
        deletedCartridgeIds: Array.from(nextDeletedSet),
      };
    });

    soundEngine.playSfx('coin');
    showToast(`Restored ${count} ${count === 1 ? 'item' : 'items'} from Trash.`);
  }, [showToast]);

  const deleteTrashedItemPermanently = useCallback(
    (trashId: string) => {
      const currentEntry = profileRef.current.trashedItems.find((t) => t.id === trashId);
      if (!currentEntry) return;

      setProfile((prev) => {
        const entry = prev.trashedItems.find((t) => t.id === trashId);
        if (!entry) return prev;
        const nextDeletedIds =
          entry.kind === 'cartridge'
            ? Array.from(new Set([...prev.deletedCartridgeIds, entry.itemId])).slice(0, 40)
            : prev.deletedCartridgeIds;
        return {
          ...prev,
          trashedItems: prev.trashedItems.filter((t) => t.id !== trashId),
          deletedCartridgeIds: nextDeletedIds,
        };
      });

      if (currentEntry.kind === 'folder') {
        const deletedFolderId = currentEntry.itemId;
        setLibraryAssets((prevLibs) =>
          prevLibs.map((a) =>
            a.folderId === deletedFolderId ? { ...a, folderId: undefined, updatedAtMs: Date.now() } : a
          )
        );
      }

      soundEngine.playSfx('bounce');
      showToast(`Permanently deleted "${currentEntry.label}".`);
    },
    [showToast]
  );

  const emptyTrash = useCallback(() => {
    const clearedCount = profileRef.current.trashedItems.length;
    if (clearedCount === 0) return;

    const deletedFolderIds = new Set(
      profileRef.current.trashedItems
        .filter((t) => t.kind === 'folder')
        .map((t) => t.itemId)
    );

    setProfile((prev) => {
      if (prev.trashedItems.length === 0) return prev;
      const cartridgeIdsToDelete = prev.trashedItems
        .filter((t) => t.kind === 'cartridge')
        .map((t) => t.itemId);
      return {
        ...prev,
        trashedItems: [],
        deletedCartridgeIds: Array.from(
          new Set([...prev.deletedCartridgeIds, ...cartridgeIdsToDelete])
        ).slice(0, 40),
      };
    });

    if (deletedFolderIds.size > 0) {
      setLibraryAssets((prevLibs) =>
        prevLibs.map((a) =>
          a.folderId && deletedFolderIds.has(a.folderId)
            ? { ...a, folderId: undefined, updatedAtMs: Date.now() }
            : a
        )
      );
    }

    soundEngine.playSfx('bounce');
    showToast(`Trash emptied (${clearedCount} ${clearedCount === 1 ? 'item' : 'items'} deleted).`);
  }, [showToast]);

  const moveItemsToFolder = useCallback(
    (folderId: string, itemIds: string[]) => {
      const validIds = Array.from(
        new Set(
          itemIds.filter(
            (id) =>
              id !== folderId &&
              !id.startsWith('folder-') &&
              !isSystemAssetFolderId(id) &&
              id !== 'craft-system'
          )
        )
      );
      if (validIds.length === 0) return;

      const movingSet = new Set(validIds);
      let targetFolderName = 'Folder';

      setProfile((prev) => ({
        ...prev,
        folders: prev.folders.map((f) => {
          if (f.id === folderId) {
            targetFolderName = f.name;
            return {
              ...f,
              itemIds: Array.from(new Set([...f.itemIds, ...validIds])).slice(0, 24),
            };
          }
          return {
            ...f,
            itemIds: f.itemIds.filter((id) => !movingSet.has(id)),
          };
        }),
      }));

      soundEngine.playSfx('coin');
      showToast(
        validIds.length === 1
          ? `Moved disk into "${targetFolderName}".`
          : `Moved ${validIds.length} disks into "${targetFolderName}".`
      );
    },
    [showToast]
  );

  const removeItemFromFolder = useCallback(
    (folderId: string, itemId: string, dropPos?: ShortcutPosition, pinToDesktop = true) => {
      setProfile((prev) => {
        const folderPos = prev.shortcutPositions[folderId] ?? { x: 128, y: 16 };
        const nextPos = dropPos ?? { x: folderPos.x + 112, y: folderPos.y };
        const snap = (v: number) => (prev.gridSnap ? Math.round(v / 16) * 16 : Math.round(v));
        return {
          ...prev,
          pinnedDesktopIds: pinToDesktop
            ? Array.from(new Set([...prev.pinnedDesktopIds, itemId])).slice(0, 48)
            : prev.pinnedDesktopIds,
          folders: prev.folders.map((f) =>
            f.id === folderId
              ? { ...f, itemIds: f.itemIds.filter((id) => id !== itemId) }
              : f
          ),
          shortcutPositions: pinToDesktop
            ? {
                ...prev.shortcutPositions,
                [itemId]: { x: Math.max(16, snap(nextPos.x)), y: Math.max(16, snap(nextPos.y)) },
              }
            : prev.shortcutPositions,
        };
      });
      showToast(pinToDesktop ? 'Moved item back to Desktop.' : 'Removed item from folder.');
    },
    [showToast]
  );

  const resetShortcutPositions = useCallback(() => {
    const { vw, vh } = getDesktopViewportSize();
    const stepX = 112;
    const stepY = 88;
    const trashY = Math.max(16, Math.floor((vh - 104) / 16) * 16);
    const leftRowsPerCol = Math.max(4, Math.floor((vh - 32) / stepY));
    const rightRowsPerCol = Math.max(3, Math.floor((trashY - 16) / stepY));

    setProfile((prev) => {
      const desktopFolders = prev.folders.filter((f) => (f.parentPath ?? '/desktop') === '/desktop');
      const insideDesktopFolder = new Set<string>(desktopFolders.flatMap((f) => f.itemIds));
      const pinnedSet = new Set<string>(prev.pinnedDesktopIds);
      const nextPositions: Record<string, ShortcutPosition> = { ...prev.shortcutPositions };

      const visibleCore = CORE_SHORTCUTS.filter(
        (sc) =>
          sc.id !== 'craft-drive' &&
          (sc.id === 'craft-system' || pinnedSet.has(sc.id)) &&
          !insideDesktopFolder.has(sc.id)
      );
      const leftItems = [...visibleCore.map((s) => s.id), ...desktopFolders.map((f) => f.id)];
      leftItems.forEach((id, idx) => {
        const col = Math.floor(idx / leftRowsPerCol);
        const row = idx % leftRowsPerCol;
        nextPositions[id] = { x: 16 + col * stepX, y: 16 + row * stepY };
      });

      const baseRightX = Math.max(16, Math.floor((vw - 112) / 16) * 16);

      const visibleStoreTools = prev.installedToolIds.filter(
        (id) => pinnedSet.has(id) && !insideDesktopFolder.has(id)
      );
      visibleStoreTools.forEach((id, idx) => {
        const colFromRight = Math.floor(idx / rightRowsPerCol);
        const row = idx % rightRowsPerCol;
        nextPositions[id] = {
          x: Math.max(16, baseRightX - colFromRight * stepX),
          y: 16 + row * stepY,
        };
      });
      nextPositions['craft-trash'] = {
        x: baseRightX,
        y: trashY,
      };
      return { ...prev, shortcutPositions: nextPositions };
    });
  }, []);

  const arrangeSidebarPositions = useCallback(() => {
    const projectIds = projects.map((p) => p.id);
    setProfile((prev) => ({
      ...prev,
      shortcutPositions: arrangeLeftSidebarPositions(
        prev,
        prev.pinnedDesktopIds,
        prev.folders,
        undefined,
        projectIds
      ),
    }));
  }, [projects]);

  const upsertLibraryAsset = useCallback(
    (
      input: Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string; folderId?: string }
    ): LibraryAsset | null => {
      const id =
        input.id && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id)
          ? input.id
          : generateAssetId(input.kind);
      const clean = sanitizeLibraryAsset({
        ...input,
        id,
        updatedAtMs: Date.now(),
      });
      if (!clean) return null;

      setLibraryAssets((prev) => {
        const exists = prev.some((a) => a.id === clean.id);
        const next = exists
          ? prev.map((a) => (a.id === clean.id ? clean : a))
          : [clean, ...prev];
        return sanitizeLibraryAssets(next, MAX_LIBRARY_ASSETS);
      });

      soundEngine.playSfx('coin');
      return clean;
    },
    []
  );

  const moveLibraryAsset = useCallback(
    (assetId: string, targetFolderId?: string, pos?: ShortcutPosition) => {
      let updatedDoc: LibraryAsset | null = null;
      const cleanFolderId =
        targetFolderId && /^[a-zA-Z0-9_-]{1,64}$/.test(targetFolderId)
          ? targetFolderId
          : undefined;
      setLibraryAssets((prev) =>
        prev.map((a) => {
          if (a.id !== assetId) return a;
          const next: LibraryAsset = {
            ...a,
            updatedAtMs: Date.now(),
          };
          if (cleanFolderId) {
            next.folderId = cleanFolderId;
          } else {
            delete next.folderId;
          }
          updatedDoc = next;
          return next;
        })
      );
      if (pos && cleanFolderId === DESKTOP_ASSET_FOLDER_ID) {
        setProfile((prev) => {
          const snap = (v: number) => (prev.gridSnap ? Math.round(v / 16) * 16 : Math.round(v));
          return {
            ...prev,
            shortcutPositions: {
              ...prev.shortcutPositions,
              [assetId]: { x: Math.max(16, snap(pos.x)), y: Math.max(16, snap(pos.y)) },
            },
          };
        });
      }
      if (updatedDoc) {
        const folderName =
          cleanFolderId === DESKTOP_ASSET_FOLDER_ID
            ? 'Desktop'
            : cleanFolderId
              ? profileRef.current.folders.find((f) => f.id === cleanFolderId)?.name ?? 'Folder'
              : 'DISKS';
        soundEngine.playSfx('coin');
        showToast(`Moved "${(updatedDoc as LibraryAsset).name}" to ${folderName}.`);
      }
    },
    [showToast]
  );

  const renameLibraryAsset = useCallback((assetId: string, nextName: string) => {
    const cleanName = nextName.trim().slice(0, 48);
    if (!cleanName) return;
    setLibraryAssets((prev) =>
      prev.map((a) =>
        a.id === assetId ? { ...a, name: cleanName, updatedAtMs: Date.now() } : a
      )
    );
  }, []);

  const duplicateLibraryAsset = useCallback(
    (assetId: string): LibraryAsset | null => {
      const src = libraryAssetsRef.current.find((a) => a.id === assetId);
      if (!src) return null;
      const copy = upsertLibraryAsset({
        ...src,
        id: generateAssetId(src.kind),
        name: `${src.name.slice(0, 42)} Copy`,
      });
      if (copy) {
        showToast(`Duplicated "${copy.name}".`);
      }
      return copy;
    },
    [upsertLibraryAsset, showToast]
  );

  const deleteLibraryAsset = useCallback(
    (assetId: string) => {
      const target = libraryAssetsRef.current.find((a) => a.id === assetId);
      setLibraryAssets((prev) => prev.filter((a) => a.id !== assetId));
      setProfile((prev) => {
        if (!(assetId in prev.shortcutPositions)) return prev;
        const nextPos = { ...prev.shortcutPositions };
        delete nextPos[assetId];
        return { ...prev, shortcutPositions: nextPos };
      });
      void pulsarIdbStore.deleteLibraryAsset(assetId);
      if (target) {
        soundEngine.playSfx('bounce');
        showToast(`Deleted "${target.name}" from Library.`);
      }
    },
    [showToast]
  );

  const clearLocalProfile = useCallback(() => {
    storageAdapter.clearLocalCache();
    setProfile(getDefaultProfile());
    setLibraryAssets([]);
  }, []);

  return {
    profile,
    libraryAssets,
    syncStatus,
    localDriveState,
    storeCatalogStatus,
    allStoreItems,
    desktopShortcuts,
    refreshStoreCatalog,
    resolveStoreItemSnapshot,
    registerLocalTestStoreItem,
    registerPublishedStoreItem,
    removePublishedStoreItem,
    mountLocalDrive,
    reconnectLocalDrive,
    unmountLocalDrive,
    syncToLocalDriveNow,
    importFromLocalDrive,
    exportWorkspaceZip,
    importWorkspaceZip,
    changeTheme,
    changeWallpaper,
    updateCustomWallpaper,
    toggleGridSnap,
    toggleSound,
    toggleConfirmAssetOverwrite,
    changeUiFont,
    moveShortcut,
    moveShortcuts,
    installStoreTool,
    removeStoreTool,
    moveCartridgeToTrash,
    togglePinDesktop,
    placeExplorerItemOnDesktop,
    createFolder,
    createFolderTree,
    renameFolder,
    recolorFolder,
    recolorCartridge,
    reorderFolders,
    moveFolderToPath,
    deleteFolder,
    restoreTrashedItem,
    restoreAllTrash,
    deleteTrashedItemPermanently,
    emptyTrash,
    moveItemsToFolder,
    removeItemFromFolder,
    upsertLibraryAsset,
    moveLibraryAsset,
    renameLibraryAsset,
    duplicateLibraryAsset,
    deleteLibraryAsset,
    arrangeSidebarPositions,
    resetShortcutPositions,
    clearLocalProfile,
  };
}
