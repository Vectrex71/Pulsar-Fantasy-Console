import { pulsarIdbStore } from './indexedDbStore';
import { buildBinaryZipBlob, readZipEntries } from '../os/pulsarZip';
import type {
  CraftCartridge,
  DesktopFolder,
  DesktopProfileState,
  LibraryAsset,
} from '../types/craft';
import { ensureSystemAssetFolders } from './systemAssets';

export type LocalDriveCapability = 'available' | 'iframe-blocked' | 'unsupported';

export type LocalDriveStatus =
  | 'unmounted'
  | 'needs-permission'
  | 'connected'
  | 'syncing'
  | 'iframe-blocked'
  | 'unsupported'
  | 'error';

export interface LocalDriveState {
  capability: LocalDriveCapability;
  status: LocalDriveStatus;
  folderName: string | null;
  lastSyncedAtMs: number | null;
  syncedFilesCount: number;
  errorMessage?: string;
}

export interface WorkspaceMirrorPayload {
  profile: DesktopProfileState;
  projects: CraftCartridge[];
  libraryAssets: LibraryAsset[];
}

export interface ImportedWorkspaceBundle {
  profile?: Partial<DesktopProfileState>;
  projects: Partial<CraftCartridge>[];
  libraryAssets: unknown[];
  importedFilesCount: number;
}

interface DirHandleWithPerms extends FileSystemDirectoryHandle {
  queryPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
}

interface WindowWithPicker extends Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
  }) => Promise<FileSystemDirectoryHandle>;
}

const DRIVE_LAST_SYNC_KEY = 'pulsar16_dh0_last_sync_v1';

export function getLocalDriveCapability(): LocalDriveCapability {
  if (typeof window === 'undefined') return 'unsupported';
  const picker = (window as WindowWithPicker).showDirectoryPicker;
  if (typeof picker !== 'function') return 'unsupported';
  try {
    if (window.self !== window.top) {
      return 'iframe-blocked';
    }
  } catch {
    return 'iframe-blocked';
  }
  return 'available';
}

export function loadLastDriveSyncMs(): number | null {
  try {
    const raw = window.localStorage.getItem(DRIVE_LAST_SYNC_KEY);
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

function saveLastDriveSyncMs(ts: number): void {
  try {
    window.localStorage.setItem(DRIVE_LAST_SYNC_KEY, String(ts));
  } catch {
    // ignore storage errors
  }
}

async function queryReadWritePermission(handle: FileSystemDirectoryHandle): Promise<PermissionState> {
  const h = handle as DirHandleWithPerms;
  if (typeof h.queryPermission === 'function') {
    try {
      return await h.queryPermission({ mode: 'readwrite' });
    } catch {
      return 'prompt';
    }
  }
  return 'granted';
}

async function requestReadWritePermission(handle: FileSystemDirectoryHandle): Promise<PermissionState> {
  const h = handle as DirHandleWithPerms;
  if (typeof h.requestPermission === 'function') {
    try {
      return await h.requestPermission({ mode: 'readwrite' });
    } catch {
      return 'denied';
    }
  }
  return 'granted';
}

export async function mountLocalDriveFolder(): Promise<{
  handle: FileSystemDirectoryHandle | null;
  capability: LocalDriveCapability;
  error?: string;
}> {
  const cap = getLocalDriveCapability();
  const picker = typeof window !== 'undefined' ? (window as WindowWithPicker).showDirectoryPicker : undefined;
  if (typeof picker !== 'function') {
    return {
      handle: null,
      capability: cap,
      error: 'Your browser does not support direct local folder mounting. Use .pulsar-backup.zip export/import instead.',
    };
  }

  try {
    const handle = await picker({
      id: 'pulsar16-dh0',
      mode: 'readwrite',
      startIn: 'documents',
    });
    const perm = await queryReadWritePermission(handle);
    if (perm !== 'granted') {
      const requested = await requestReadWritePermission(handle);
      if (requested !== 'granted') {
        return {
          handle: null,
          capability: cap,
          error: 'Write permission for the selected folder was not granted.',
        };
      }
    }
    await pulsarIdbStore.saveDirectoryHandle(handle);
    return { handle, capability: 'available' };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'AbortError') {
      return { handle: null, capability: cap };
    }
    if (name === 'SecurityError') {
      return {
        handle: null,
        capability: 'iframe-blocked',
        error:
          'Inside the embedded preview iFrame, browsers block direct folder access. Open PULSAR in a standalone tab or use .pulsar-backup.zip export.',
      };
    }
    return {
      handle: null,
      capability: cap,
      error: err instanceof Error ? err.message : 'Failed to mount local folder.',
    };
  }
}

export async function restoreSavedDriveHandle(): Promise<{
  handle: FileSystemDirectoryHandle | null;
  status: LocalDriveStatus;
}> {
  const cap = getLocalDriveCapability();
  const handle = await pulsarIdbStore.loadDirectoryHandle();
  if (!handle) {
    return {
      handle: null,
      status:
        cap === 'iframe-blocked'
          ? 'iframe-blocked'
          : cap === 'unsupported'
            ? 'unsupported'
            : 'unmounted',
    };
  }
  const perm = await queryReadWritePermission(handle);
  if (perm === 'granted') {
    return { handle, status: 'connected' };
  }
  return { handle, status: 'needs-permission' };
}

export async function reconnectDriveHandle(
  existingHandle: FileSystemDirectoryHandle | null
): Promise<{
  handle: FileSystemDirectoryHandle | null;
  status: LocalDriveStatus;
  error?: string;
}> {
  if (!existingHandle) {
    const res = await mountLocalDriveFolder();
    return {
      handle: res.handle,
      status: res.handle
        ? 'connected'
        : res.capability === 'iframe-blocked'
          ? 'iframe-blocked'
          : 'unmounted',
      error: res.error,
    };
  }
  const perm = await requestReadWritePermission(existingHandle);
  if (perm === 'granted') {
    await pulsarIdbStore.saveDirectoryHandle(existingHandle);
    return { handle: existingHandle, status: 'connected' };
  }
  return {
    handle: existingHandle,
    status: 'needs-permission',
    error: 'Permission to access DH0: was denied.',
  };
}

export async function unmountLocalDriveFolder(): Promise<void> {
  await pulsarIdbStore.clearDirectoryHandle();
}

async function writeTextFile(
  dirHandle: FileSystemDirectoryHandle,
  fileName: string,
  content: string
): Promise<void> {
  const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

async function ensureSubdir(
  root: FileSystemDirectoryHandle,
  name: string
): Promise<FileSystemDirectoryHandle> {
  return root.getDirectoryHandle(name, { create: true });
}

function safeFileSlug(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96) || 'item';
}

async function pruneStaleJsonFiles(
  dirHandle: FileSystemDirectoryHandle,
  keepFilenames: Set<string>
): Promise<void> {
  try {
    const iter = (dirHandle as unknown as { entries?: () => AsyncIterable<[string, FileSystemHandle]> }).entries?.();
    if (!iter) return;
    for await (const [name, entry] of iter) {
      if (entry.kind === 'file' && name.endsWith('.json') && !keepFilenames.has(name)) {
        await dirHandle.removeEntry(name).catch(() => undefined);
      }
    }
  } catch {
    // Ignore pruning errors on restricted filesystems
  }
}

export interface MergedWorkspaceResult {
  projects: CraftCartridge[];
  libraryAssets: LibraryAsset[];
  pulledProjectsCount: number;
  pulledAssetsCount: number;
}

/**
 * Safely merge local and DH0: workspace items by ID, keeping whichever copy has the newer
 * `updatedAtMs` and never dropping items that only exist on one side.
 */
export function mergeWorkspaceProjectsAndLibrary(
  localProjects: CraftCartridge[],
  remoteProjects: CraftCartridge[],
  localAssets: LibraryAsset[],
  remoteAssets: LibraryAsset[]
): MergedWorkspaceResult {
  const projMap = new Map<string, CraftCartridge>();
  for (const p of localProjects) projMap.set(p.id, p);
  let pulledProjectsCount = 0;
  for (const rp of remoteProjects) {
    const existing = projMap.get(rp.id);
    if (!existing || (rp.updatedAtMs ?? 0) > (existing.updatedAtMs ?? 0)) {
      projMap.set(rp.id, rp);
      pulledProjectsCount += 1;
    }
  }

  const assetMap = new Map<string, LibraryAsset>();
  for (const a of localAssets) assetMap.set(a.id, a);
  let pulledAssetsCount = 0;
  for (const ra of remoteAssets) {
    const existing = assetMap.get(ra.id);
    if (!existing || (ra.updatedAtMs ?? 0) > (existing.updatedAtMs ?? 0)) {
      assetMap.set(ra.id, ra);
      pulledAssetsCount += 1;
    }
  }

  return {
    projects: Array.from(projMap.values()).sort(
      (a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0)
    ),
    libraryAssets: Array.from(assetMap.values()).sort(
      (a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0)
    ),
    pulledProjectsCount,
    pulledAssetsCount,
  };
}

export interface MergedFoldersResult {
  folders: DesktopFolder[];
  pulledFoldersCount: number;
}

/**
 * Safely merge local and DH0: folders (including SYSTEM/ASSETS and all subfolders) by ID,
 * preserving folders unique to either side and unioning itemIds without duplicates.
 */
export function mergeDesktopFolders(
  localFolders: DesktopFolder[],
  remoteFolders: DesktopFolder[],
  options?: { preferRemoteMeta?: boolean }
): MergedFoldersResult {
  const preferRemoteMeta = Boolean(options?.preferRemoteMeta);
  const byId = new Map<string, DesktopFolder>();
  for (const lf of localFolders) {
    byId.set(lf.id, { ...lf, itemIds: [...lf.itemIds] });
  }

  let pulledFoldersCount = 0;
  for (const rf of remoteFolders) {
    if (!rf || typeof rf.id !== 'string' || !rf.id) continue;
    const existing = byId.get(rf.id);
    if (!existing) {
      byId.set(rf.id, { ...rf, itemIds: Array.from(new Set(rf.itemIds ?? [])) });
      pulledFoldersCount += 1;
      continue;
    }

    const mergedItemIds = Array.from(new Set([...(existing.itemIds ?? []), ...(rf.itemIds ?? [])]));
    const addedItemIds = mergedItemIds.length > (existing.itemIds?.length ?? 0);
    const metaChanged =
      preferRemoteMeta &&
      (rf.name !== existing.name ||
        rf.color !== existing.color ||
        rf.parentPath !== existing.parentPath);

    if (preferRemoteMeta) {
      byId.set(rf.id, {
        ...existing,
        ...rf,
        itemIds: mergedItemIds,
      });
    } else if (addedItemIds) {
      byId.set(rf.id, {
        ...existing,
        itemIds: mergedItemIds,
      });
    }

    if (addedItemIds || metaChanged) {
      pulledFoldersCount += 1;
    }
  }

  return {
    folders: ensureSystemAssetFolders(Array.from(byId.values())),
    pulledFoldersCount,
  };
}

export async function syncWorkspaceToLocalDrive(
  rootHandle: FileSystemDirectoryHandle,
  payload: WorkspaceMirrorPayload,
  options?: { allowPrune?: boolean }
): Promise<{ syncedAtMs: number; fileCount: number }> {
  const allowPrune = Boolean(options?.allowPrune);
  const perm = await queryReadWritePermission(rootHandle);
  if (perm !== 'granted') {
    throw new Error('DH0_PERMISSION_REQUIRED');
  }

  let fileCount = 0;

  // 1. Desktop Profile & Workspace Manifest
  await writeTextFile(
    rootHandle,
    'desktop-profile.json',
    JSON.stringify(payload.profile, null, 2)
  );
  fileCount += 1;

  // 2. Projects (/projects/<id>.pulsar.json)
  const projectsDir = await ensureSubdir(rootHandle, 'projects');
  const keepProjectFiles = new Set<string>();
  for (const project of payload.projects) {
    const filename = `${safeFileSlug(project.id)}.pulsar.json`;
    keepProjectFiles.add(filename);
    await writeTextFile(
      projectsDir,
      filename,
      JSON.stringify(
        {
          format: 'pulsar16-disk-v1',
          exportedAt: new Date().toISOString(),
          ...project,
        },
        null,
        2
      )
    );
    fileCount += 1;
  }
  if (allowPrune) {
    await pruneStaleJsonFiles(projectsDir, keepProjectFiles);
  }

  // 3. Shared Library Assets (/library/<id>.json)
  const libraryDir = await ensureSubdir(rootHandle, 'library');
  const keepLibraryFiles = new Set<string>();
  for (const asset of payload.libraryAssets) {
    const filename = `${safeFileSlug(asset.id)}.json`;
    keepLibraryFiles.add(filename);
    await writeTextFile(libraryDir, filename, JSON.stringify(asset, null, 2));
    fileCount += 1;
  }
  if (allowPrune) {
    await pruneStaleJsonFiles(libraryDir, keepLibraryFiles);
  }

  // 4. Human-readable README / manifest
  const readmeText = [
    'PULSAR — Local Hard Disk (DH0:)',
    `Last synced: ${new Date().toISOString()}`,
    `Projects: ${payload.projects.length}`,
    `Library Assets: ${payload.libraryAssets.length}`,
    '',
    'Files:',
    '  - desktop-profile.json     Desktop icons, theme, folders & wallpaper prefs',
    '  - projects/*.pulsar.json   Your editable PULSAR project cartridges',
    '  - library/*.json           Shared sprites, fonts, sounds & scripts',
  ].join('\n');
  await writeTextFile(rootHandle, 'README-DH0.txt', readmeText);

  const syncedAtMs = Date.now();
  saveLastDriveSyncMs(syncedAtMs);
  return { syncedAtMs, fileCount };
}

export async function pullWorkspaceFromLocalDrive(
  rootHandle: FileSystemDirectoryHandle
): Promise<ImportedWorkspaceBundle> {
  const perm = await queryReadWritePermission(rootHandle);
  if (perm !== 'granted') {
    const req = await requestReadWritePermission(rootHandle);
    if (req !== 'granted') {
      throw new Error('Read permission for DH0: folder was denied.');
    }
  }

  let profile: Partial<DesktopProfileState> | undefined;
  const projects: Partial<CraftCartridge>[] = [];
  const libraryAssets: unknown[] = [];
  let importedFilesCount = 0;

  try {
    const profHandle = await rootHandle.getFileHandle('desktop-profile.json');
    const file = await profHandle.getFile();
    const parsed = JSON.parse(await file.text()) as Partial<DesktopProfileState>;
    if (parsed && typeof parsed === 'object') {
      profile = parsed;
      importedFilesCount += 1;
    }
  } catch {
    // desktop-profile.json is optional if folder was empty or partial
  }

  try {
    const projectsDir = await rootHandle.getDirectoryHandle('projects');
    const iter = (projectsDir as unknown as { entries?: () => AsyncIterable<[string, FileSystemHandle]> }).entries?.();
    if (iter) {
      for await (const [name, entry] of iter) {
        if (entry.kind === 'file' && (name.endsWith('.json') || name.endsWith('.pulsar.json'))) {
          try {
            const file = await (entry as FileSystemFileHandle).getFile();
            const parsed = JSON.parse(await file.text()) as Partial<CraftCartridge>;
            if (parsed && typeof parsed === 'object') {
              projects.push(parsed);
              importedFilesCount += 1;
            }
          } catch {
            // Skip malformed file
          }
        }
      }
    }
  } catch {
    // projects/ directory missing
  }

  try {
    const libraryDir = await rootHandle.getDirectoryHandle('library');
    const iter = (libraryDir as unknown as { entries?: () => AsyncIterable<[string, FileSystemHandle]> }).entries?.();
    if (iter) {
      for await (const [name, entry] of iter) {
        if (entry.kind === 'file' && name.endsWith('.json')) {
          try {
            const file = await (entry as FileSystemFileHandle).getFile();
            const parsed = JSON.parse(await file.text());
            if (parsed && typeof parsed === 'object') {
              libraryAssets.push(parsed);
              importedFilesCount += 1;
            }
          } catch {
            // Skip malformed file
          }
        }
      }
    }
  } catch {
    // library/ directory missing
  }

  return {
    profile,
    projects,
    libraryAssets,
    importedFilesCount,
  };
}

export function exportWorkspaceBackupZip(payload: WorkspaceMirrorPayload): {
  filename: string;
  fileCount: number;
} {
  const encoder = new TextEncoder();
  const entries: Array<{ name: string; data: Uint8Array }> = [];

  entries.push({
    name: 'desktop-profile.json',
    data: encoder.encode(JSON.stringify(payload.profile, null, 2)),
  });

  for (const project of payload.projects) {
    const filename = `projects/${safeFileSlug(project.id)}.pulsar.json`;
    entries.push({
      name: filename,
      data: encoder.encode(
        JSON.stringify(
          {
            format: 'pulsar16-disk-v1',
            exportedAt: new Date().toISOString(),
            ...project,
          },
          null,
          2
        )
      ),
    });
  }

  for (const asset of payload.libraryAssets) {
    const filename = `library/${safeFileSlug(asset.id)}.json`;
    entries.push({
      name: filename,
      data: encoder.encode(JSON.stringify(asset, null, 2)),
    });
  }

  entries.push({
    name: 'README-DH0.txt',
    data: encoder.encode(
      [
        'PULSAR — Full Workspace Backup (.pulsar-backup.zip)',
        `Created: ${new Date().toISOString()}`,
        `Projects: ${payload.projects.length}`,
        `Library Assets: ${payload.libraryAssets.length}`,
        '',
        'You can restore this archive anytime inside DH0: Local Hard Disk -> Import Backup (.zip),',
        'or unzip it directly into your mounted DH0: folder.',
      ].join('\n')
    ),
  });

  const blob = buildBinaryZipBlob(entries);
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `pulsar16-workspace-${stamp}.pulsar-backup.zip`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { filename, fileCount: entries.length };
}

export async function importWorkspaceBackupZip(file: File): Promise<ImportedWorkspaceBundle> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const zipEntries = await readZipEntries(bytes);
  const decoder = new TextDecoder();

  let profile: Partial<DesktopProfileState> | undefined;
  const projects: Partial<CraftCartridge>[] = [];
  const libraryAssets: unknown[] = [];
  let importedFilesCount = 0;

  for (const [entryName, entryData] of zipEntries) {
    const normalized = entryName.replace(/^\/+/, '');
    if (normalized === 'desktop-profile.json') {
      try {
        const parsed = JSON.parse(decoder.decode(entryData)) as Partial<DesktopProfileState>;
        if (parsed && typeof parsed === 'object') {
          profile = parsed;
          importedFilesCount += 1;
        }
      } catch {
        // skip invalid JSON
      }
    } else if (
      normalized.startsWith('projects/') &&
      (normalized.endsWith('.json') || normalized.endsWith('.pulsar.json'))
    ) {
      try {
        const parsed = JSON.parse(decoder.decode(entryData)) as Partial<CraftCartridge>;
        if (parsed && typeof parsed === 'object') {
          projects.push(parsed);
          importedFilesCount += 1;
        }
      } catch {
        // skip invalid JSON
      }
    } else if (normalized.startsWith('library/') && normalized.endsWith('.json')) {
      try {
        const parsed = JSON.parse(decoder.decode(entryData));
        if (parsed && typeof parsed === 'object') {
          libraryAssets.push(parsed);
          importedFilesCount += 1;
        }
      } catch {
        // skip invalid JSON
      }
    }
  }

  return {
    profile,
    projects,
    libraryAssets,
    importedFilesCount,
  };
}
