import type { CraftCartridge, LibraryAsset } from '../types/craft';
import type { ProjectProperties } from './projectProperties';

const IDB_NAME = 'pulsar16_storage_v1';
const IDB_VERSION = 3;
const STORE_PROJECTS = 'projects';
const STORE_PROPS = 'projectProps';
const STORE_META = 'meta';
const STORE_LIBRARY_ASSETS = 'libraryAssets';
const STORE_HANDLES = 'handles';
const DH0_HANDLE_KEY = 'dh0_directory_handle';

interface StoredPropsRecord {
  id: string;
  props: ProjectProperties;
}

interface StoredMetaRecord {
  key: string;
  value: string;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function hasIndexedDb(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
  } catch {
    return false;
  }
}

function openPulsarDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_PROPS)) {
          db.createObjectStore(STORE_PROPS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_LIBRARY_ASSETS)) {
          db.createObjectStore(STORE_LIBRARY_ASSETS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_HANDLES)) {
          db.createObjectStore(STORE_HANDLES, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      req.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

export const pulsarIdbStore = {
  isAvailable(): boolean {
    return hasIndexedDb();
  },

  async saveDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<boolean> {
    const db = await openPulsarDb();
    if (!db) return false;
    try {
      const tx = db.transaction(STORE_HANDLES, 'readwrite');
      tx.objectStore(STORE_HANDLES).put({ key: DH0_HANDLE_KEY, handle, savedAtMs: Date.now() });
      await txDone(tx);
      return true;
    } catch {
      return false;
    }
  },

  async loadDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
    const db = await openPulsarDb();
    if (!db) return null;
    try {
      const tx = db.transaction(STORE_HANDLES, 'readonly');
      const rec = (await requestToPromise(tx.objectStore(STORE_HANDLES).get(DH0_HANDLE_KEY))) as
        | { key: string; handle?: FileSystemDirectoryHandle }
        | undefined;
      return rec?.handle ?? null;
    } catch {
      return null;
    }
  },

  async clearDirectoryHandle(): Promise<void> {
    const db = await openPulsarDb();
    if (!db) return;
    try {
      const tx = db.transaction(STORE_HANDLES, 'readwrite');
      tx.objectStore(STORE_HANDLES).delete(DH0_HANDLE_KEY);
      await txDone(tx);
    } catch {
      // Ignore cleanup errors
    }
  },

  async loadAllProjects(): Promise<CraftCartridge[]> {
    const db = await openPulsarDb();
    if (!db) return [];
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const items = await requestToPromise(store.getAll() as IDBRequest<CraftCartridge[]>);
      return Array.isArray(items) ? items : [];
    } catch {
      return [];
    }
  },

  async saveProjects(projects: CraftCartridge[]): Promise<boolean> {
    const db = await openPulsarDb();
    if (!db) return false;
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      const store = tx.objectStore(STORE_PROJECTS);
      const keepIds = new Set(projects.map((p) => p.id));
      const existingKeys = await requestToPromise(store.getAllKeys() as IDBRequest<IDBValidKey[]>);
      for (const key of existingKeys) {
        if (typeof key === 'string' && !keepIds.has(key)) {
          store.delete(key);
        }
      }
      for (const proj of projects) {
        store.put(proj);
      }
      await txDone(tx);
      return true;
    } catch {
      return false;
    }
  },

  async saveProject(project: CraftCartridge): Promise<boolean> {
    const db = await openPulsarDb();
    if (!db) return false;
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).put(project);
      await txDone(tx);
      return true;
    } catch {
      return false;
    }
  },

  async deleteProject(projectId: string): Promise<boolean> {
    const db = await openPulsarDb();
    if (!db) return false;
    try {
      const tx = db.transaction([STORE_PROJECTS, STORE_PROPS], 'readwrite');
      tx.objectStore(STORE_PROJECTS).delete(projectId);
      tx.objectStore(STORE_PROPS).delete(projectId);
      await txDone(tx);
      return true;
    } catch {
      return false;
    }
  },

  async loadProjectProps(projectId: string): Promise<ProjectProperties | null> {
    const db = await openPulsarDb();
    if (!db) return null;
    try {
      const tx = db.transaction(STORE_PROPS, 'readonly');
      const rec = await requestToPromise(
        tx.objectStore(STORE_PROPS).get(projectId) as IDBRequest<StoredPropsRecord | undefined>
      );
      return rec?.props ?? null;
    } catch {
      return null;
    }
  },

  async loadAllProjectProps(): Promise<Record<string, ProjectProperties>> {
    const db = await openPulsarDb();
    if (!db) return {};
    try {
      const tx = db.transaction(STORE_PROPS, 'readonly');
      const items = await requestToPromise(
        tx.objectStore(STORE_PROPS).getAll() as IDBRequest<StoredPropsRecord[]>
      );
      const out: Record<string, ProjectProperties> = {};
      if (Array.isArray(items)) {
        for (const rec of items) {
          if (rec && typeof rec.id === 'string' && rec.props) {
            out[rec.id] = rec.props;
          }
        }
      }
      return out;
    } catch {
      return {};
    }
  },

  async saveProjectProps(projectId: string, props: ProjectProperties): Promise<boolean> {
    const db = await openPulsarDb();
    if (!db) return false;
    try {
      const tx = db.transaction(STORE_PROPS, 'readwrite');
      const rec: StoredPropsRecord = { id: projectId, props };
      tx.objectStore(STORE_PROPS).put(rec);
      await txDone(tx);
      return true;
    } catch {
      return false;
    }
  },

  async saveActiveProjectId(projectId: string): Promise<void> {
    const db = await openPulsarDb();
    if (!db) return;
    try {
      const tx = db.transaction(STORE_META, 'readwrite');
      const rec: StoredMetaRecord = { key: 'activeProjectId', value: projectId };
      tx.objectStore(STORE_META).put(rec);
      await txDone(tx);
    } catch {
      // ignore meta error
    }
  },

  async loadActiveProjectId(): Promise<string | null> {
    const db = await openPulsarDb();
    if (!db) return null;
    try {
      const tx = db.transaction(STORE_META, 'readonly');
      const rec = await requestToPromise(
        tx.objectStore(STORE_META).get('activeProjectId') as IDBRequest<StoredMetaRecord | undefined>
      );
      return typeof rec?.value === 'string' ? rec.value : null;
    } catch {
      return null;
    }
  },

  async loadArcadeFavorites(): Promise<string[] | null> {
    const db = await openPulsarDb();
    if (!db) return null;
    try {
      const tx = db.transaction(STORE_META, 'readonly');
      const rec = await requestToPromise(
        tx.objectStore(STORE_META).get('arcadeFavorites') as IDBRequest<StoredMetaRecord | undefined>
      );
      if (!rec || typeof rec.value !== 'string') return [];
      const parsed = JSON.parse(rec.value) as unknown;
      if (!Array.isArray(parsed)) return [];
      return Array.from(
        new Set(parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))
      );
    } catch {
      return null;
    }
  },

  async saveArcadeFavorites(ids: string[]): Promise<boolean> {
    const db = await openPulsarDb();
    if (!db) return false;
    try {
      const clean = Array.from(
        new Set(ids.filter((id) => typeof id === 'string' && id.trim().length > 0))
      );
      const tx = db.transaction(STORE_META, 'readwrite');
      const rec: StoredMetaRecord = { key: 'arcadeFavorites', value: JSON.stringify(clean) };
      tx.objectStore(STORE_META).put(rec);
      await txDone(tx);
      return true;
    } catch {
      return false;
    }
  },

  async loadAllLibraryAssets(): Promise<LibraryAsset[]> {
    const db = await openPulsarDb();
    if (!db) return [];
    try {
      const tx = db.transaction(STORE_LIBRARY_ASSETS, 'readonly');
      const items = await requestToPromise(
        tx.objectStore(STORE_LIBRARY_ASSETS).getAll() as IDBRequest<LibraryAsset[]>
      );
      return Array.isArray(items) ? items : [];
    } catch {
      return [];
    }
  },

  async saveLibraryAssets(assets: LibraryAsset[]): Promise<boolean> {
    const db = await openPulsarDb();
    if (!db) return false;
    try {
      const tx = db.transaction(STORE_LIBRARY_ASSETS, 'readwrite');
      const store = tx.objectStore(STORE_LIBRARY_ASSETS);
      const keepIds = new Set(assets.map((a) => a.id));
      const existingKeys = await requestToPromise(store.getAllKeys() as IDBRequest<IDBValidKey[]>);
      for (const key of existingKeys) {
        if (typeof key === 'string' && !keepIds.has(key)) {
          store.delete(key);
        }
      }
      for (const asset of assets) {
        store.put(asset);
      }
      await txDone(tx);
      return true;
    } catch {
      return false;
    }
  },

  async saveLibraryAsset(asset: LibraryAsset): Promise<boolean> {
    const db = await openPulsarDb();
    if (!db) return false;
    try {
      const tx = db.transaction(STORE_LIBRARY_ASSETS, 'readwrite');
      tx.objectStore(STORE_LIBRARY_ASSETS).put(asset);
      await txDone(tx);
      return true;
    } catch {
      return false;
    }
  },

  async deleteLibraryAsset(assetId: string): Promise<boolean> {
    const db = await openPulsarDb();
    if (!db) return false;
    try {
      const tx = db.transaction(STORE_LIBRARY_ASSETS, 'readwrite');
      tx.objectStore(STORE_LIBRARY_ASSETS).delete(assetId);
      await txDone(tx);
      return true;
    } catch {
      return false;
    }
  },
};
