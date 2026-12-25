import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  mergeDesktopFolders,
  mergeWorkspaceProjectsAndLibrary,
  syncWorkspaceToLocalDrive,
} from '../localDriveSync';
import {
  mergeCartridgeWithLocalBlockly,
  writeBlocklyWorkspacesToLocalStorage,
} from '../../os/cartridgeBlocklyMerge';
import type {
  CraftCartridge,
  DesktopFolder,
  DesktopProfileState,
  LibraryAsset,
} from '../../types/craft';

function makeCartridge(
  id: string,
  title: string,
  updatedAtMs: number,
  extra?: Partial<CraftCartridge>
): CraftCartridge {
  return {
    id,
    title,
    updatedAtMs,
    stageConfig: {
      width: 320,
      height: 200,
      bgColorIndex: 0,
    },
    assets: [],
    ...extra,
  } as CraftCartridge;
}

function makeAsset(id: string, name: string, updatedAtMs: number): LibraryAsset {
  return {
    id,
    name,
    updatedAtMs,
  } as LibraryAsset;
}

interface MockDirHandle {
  handle: FileSystemDirectoryHandle;
  files: Map<string, string>;
  subdirs: Map<string, MockDirHandle>;
  removed: string[];
}

function makeMockDirHandle(initialFiles: Record<string, string> = {}): MockDirHandle {
  const files = new Map<string, string>(Object.entries(initialFiles));
  const subdirs = new Map<string, MockDirHandle>();
  const removed: string[] = [];

  const handle = {
    kind: 'directory' as const,
    name: 'DH0',
    queryPermission: async () => 'granted' as PermissionState,
    requestPermission: async () => 'granted' as PermissionState,
    getDirectoryHandle: async (name: string, options?: { create?: boolean }) => {
      let sub = subdirs.get(name);
      if (!sub) {
        if (!options?.create) throw new Error(`Missing dir: ${name}`);
        sub = makeMockDirHandle();
        subdirs.set(name, sub);
      }
      return sub.handle;
    },
    getFileHandle: async (name: string, options?: { create?: boolean }) => {
      if (!files.has(name) && !options?.create) throw new Error(`Missing file: ${name}`);
      return {
        kind: 'file' as const,
        name,
        getFile: async () => ({
          text: async () => files.get(name) ?? '',
        }),
        createWritable: async () => {
          let buf = '';
          return {
            write: async (chunk: string) => {
              buf += chunk;
            },
            close: async () => {
              files.set(name, buf);
            },
          };
        },
      };
    },
    removeEntry: async (name: string) => {
      removed.push(name);
      files.delete(name);
    },
    entries: async function* () {
      for (const [name] of files.entries()) {
        yield [name, { kind: 'file' as const, name }] as [string, FileSystemHandle];
      }
    },
  };

  return {
    handle: handle as unknown as FileSystemDirectoryHandle,
    files,
    subdirs,
    removed,
  };
}

function createLocalStorageStub(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    store,
    api: {
      get length() {
        return store.size;
      },
      key(index: number) {
        return Array.from(store.keys())[index] ?? null;
      },
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null;
      },
      setItem(key: string, value: string) {
        store.set(key, String(value));
      },
      removeItem(key: string) {
        store.delete(key);
      },
      clear() {
        store.clear();
      },
    } as Storage,
  };
}

describe('DH0: safe two-way sync', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('merges projects and library assets by ID keeping newer timestamps and never dropping unique items', () => {
    const localProjects = [
      makeCartridge('p_local_only', 'Local Only', 100),
      makeCartridge('p_shared_local_newer', 'Local Newer', 500),
      makeCartridge('p_shared_remote_newer', 'Local Stale', 200),
      makeCartridge('p_tie', 'Local Tie', 300),
    ];
    const remoteProjects = [
      makeCartridge('p_remote_only', 'Remote Only', 150),
      makeCartridge('p_shared_local_newer', 'Remote Stale', 400),
      makeCartridge('p_shared_remote_newer', 'Remote Newer', 900),
      makeCartridge('p_tie', 'Remote Tie', 300),
    ];

    const localAssets = [
      makeAsset('a_local_only', 'Hero Local', 100),
      makeAsset('a_shared', 'Old Sprite', 250),
    ];
    const remoteAssets = [
      makeAsset('a_remote_only', 'Boss Remote', 600),
      makeAsset('a_shared', 'New Sprite', 800),
    ];

    const result = mergeWorkspaceProjectsAndLibrary(
      localProjects,
      remoteProjects,
      localAssets,
      remoteAssets
    );

    expect(result.projects.map((p) => p.id)).toEqual([
      'p_shared_remote_newer',
      'p_shared_local_newer',
      'p_tie',
      'p_remote_only',
      'p_local_only',
    ]);
    expect(result.projects.find((p) => p.id === 'p_shared_local_newer')?.title).toBe('Local Newer');
    expect(result.projects.find((p) => p.id === 'p_shared_remote_newer')?.title).toBe('Remote Newer');
    expect(result.projects.find((p) => p.id === 'p_tie')?.title).toBe('Local Tie');
    expect(result.pulledProjectsCount).toBe(2);

    expect(result.libraryAssets.map((a) => a.id)).toEqual([
      'a_shared',
      'a_remote_only',
      'a_local_only',
    ]);
    expect(result.libraryAssets.find((a) => a.id === 'a_shared')?.name).toBe('New Sprite');
    expect(result.pulledAssetsCount).toBe(2);
  });

  it('preserves unrelated DH0: files by default and only prunes when allowPrune is true', async () => {
    const root = makeMockDirHandle();
    const projectsDir = makeMockDirHandle({ 'keep_me.pulsar.json': '{"id":"keep_me"}' });
    const libraryDir = makeMockDirHandle({ 'extra_asset.json': '{"id":"extra_asset"}' });
    root.subdirs.set('projects', projectsDir);
    root.subdirs.set('library', libraryDir);

    const payload = {
      profile: {} as DesktopProfileState,
      projects: [makeCartridge('proj_1', 'Turrican IV', 1000)],
      libraryAssets: [makeAsset('asset_1', 'Beam', 1000)],
    };

    // Default behavior: allowPrune is false -> must NOT delete extra JSON files
    await syncWorkspaceToLocalDrive(root.handle, payload);
    expect(projectsDir.files.has('proj_1.pulsar.json')).toBe(true);
    expect(projectsDir.files.has('keep_me.pulsar.json')).toBe(true);
    expect(libraryDir.files.has('asset_1.json')).toBe(true);
    expect(libraryDir.files.has('extra_asset.json')).toBe(true);
    expect(projectsDir.removed).toEqual([]);
    expect(libraryDir.removed).toEqual([]);

    // Explicit opt-in prune removes stale JSON files
    await syncWorkspaceToLocalDrive(root.handle, payload, { allowPrune: true });
    expect(projectsDir.files.has('keep_me.pulsar.json')).toBe(false);
    expect(libraryDir.files.has('extra_asset.json')).toBe(false);
    expect(projectsDir.removed).toEqual(['keep_me.pulsar.json']);
    expect(libraryDir.removed).toEqual(['extra_asset.json']);
  });

  it('syncs live Blockly workspaces including mod:* script tabs and restores them back to localStorage', () => {
    const storage = createLocalStorageStub({
      'craft_os_blockly_v2_turrican__scene_1': '{"blocks":{"scene":1}}',
      'craft_os_blockly_v2_turrican__mod:weapons': '{"blocks":{"weapons":1}}',
      'craft_os_blockly_v2_turrican____global__': '{"blocks":{"global":1}}',
      'craft_os_blockly_v2_other_project__scene_1': '{"blocks":{"ignore":1}}',
    });
    vi.stubGlobal('window', { localStorage: storage.api });

    const base = makeCartridge('turrican', 'Turrican IV', 1000);
    const merged = mergeCartridgeWithLocalBlockly(base);

    expect(merged.blocklyWorkspaces).toEqual({
      scene_1: '{"blocks":{"scene":1}}',
      'mod:weapons': '{"blocks":{"weapons":1}}',
      __global__: '{"blocks":{"global":1}}',
    });

    // Clear storage to simulate fresh browser / second machine restoring from DH0:
    storage.store.clear();
    writeBlocklyWorkspacesToLocalStorage(merged);

    expect(storage.store.get('craft_os_blockly_v2_turrican__scene_1')).toBe('{"blocks":{"scene":1}}');
    expect(storage.store.get('craft_os_blockly_v2_turrican__mod:weapons')).toBe('{"blocks":{"weapons":1}}');
    expect(storage.store.get('craft_os_blockly_v2_turrican____global__')).toBe('{"blocks":{"global":1}}');
    expect(storage.store.has('craft_os_blockly_v2_other_project__scene_1')).toBe(false);
  });

  it('merges ASSETS and custom subfolders by ID without dropping local or remote folders', () => {
    const localFolders: DesktopFolder[] = [
      {
        id: 'sys-assets-sprites',
        name: 'Sprites',
        color: 'green',
        parentPath: '/folders/sys-assets',
        itemIds: ['local_item'],
      },
      {
        id: 'fld_local_only',
        name: 'Local FX',
        color: 'blue',
        parentPath: '/folders/sys-assets-soundfx',
        itemIds: ['sfx_local'],
      },
    ];
    const remoteFolders: DesktopFolder[] = [
      {
        id: 'sys-assets-sprites',
        name: 'Sprites Custom',
        color: 'yellow',
        parentPath: '/folders/sys-assets',
        itemIds: ['local_item', 'remote_item'],
      },
      {
        id: 'fld_remote_only',
        name: 'Turrican Bosses',
        color: 'red',
        parentPath: '/folders/sys-assets-sprites',
        itemIds: ['boss_1'],
      },
    ];

    const mergedKeepLocalMeta = mergeDesktopFolders(localFolders, remoteFolders, {
      preferRemoteMeta: false,
    });
    expect(mergedKeepLocalMeta.pulledFoldersCount).toBe(2);
    expect(mergedKeepLocalMeta.folders.some((f) => f.id === 'fld_local_only')).toBe(true);
    expect(mergedKeepLocalMeta.folders.some((f) => f.id === 'fld_remote_only')).toBe(true);
    expect(mergedKeepLocalMeta.folders.some((f) => f.id === 'sys-assets')).toBe(true);
    expect(mergedKeepLocalMeta.folders.some((f) => f.id === 'sys-assets-samples')).toBe(true);
    const sprites = mergedKeepLocalMeta.folders.find((f) => f.id === 'sys-assets-sprites');
    expect(sprites?.name).toBe('Sprites');
    expect(sprites?.itemIds).toEqual(['local_item', 'remote_item']);

    const mergedRemoteMeta = mergeDesktopFolders(localFolders, remoteFolders, {
      preferRemoteMeta: true,
    });
    const spritesRemote = mergedRemoteMeta.folders.find((f) => f.id === 'sys-assets-sprites');
    expect(spritesRemote?.name).toBe('Sprites Custom');
    expect(spritesRemote?.itemIds).toEqual(['local_item', 'remote_item']);
  });
});
