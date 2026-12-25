import { decodeAudioBufferSafe, type DecodedSampleResult } from './audioDecoder';
import type { StDiskEntry } from './types';

const MANIFEST_URLS = [
  'https://cdn.jsdelivr.net/gh/Vectrex71/Syn-Tracker@main/public/amiga_st/samples/manifest.json',
  'https://raw.githubusercontent.com/Vectrex71/Syn-Tracker/main/public/amiga_st/samples/manifest.json',
];

const FALLBACK_COMMIT = '8ed6437f119f8660b6ef065cbf383e94468dc1eb';

function getSampleUrls(diskId: string, fileName: string): string[] {
  const encodedFile = encodeURIComponent(fileName);
  return [
    `https://cdn.jsdelivr.net/gh/Vectrex71/Syn-Tracker@main/public/amiga_st/samples/${diskId}/${encodedFile}`,
    `https://cdn.jsdelivr.net/gh/Vectrex71/Syn-Tracker@${FALLBACK_COMMIT}/public/amiga_st/samples/${diskId}/${encodedFile}`,
    `https://raw.githubusercontent.com/Vectrex71/Syn-Tracker/main/public/amiga_st/samples/${diskId}/${encodedFile}`,
  ];
}

const IDB_NAME = 'BrowserMusicTrackerDB';
const IDB_STORE = 'samples';
const IDB_VERSION = 1;

function openSamplesDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'filename' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readCachedSample(key: string): Promise<ArrayBuffer | null> {
  const db = await openSamplesDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => {
        const rec = req.result as { filename: string; data?: ArrayBuffer } | undefined;
        resolve(rec?.data instanceof ArrayBuffer ? rec.data : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeCachedSample(key: string, data: ArrayBuffer): Promise<void> {
  const db = await openSamplesDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put({ filename: key, data });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

const ramBufferCache = new Map<string, DecodedSampleResult>();
let cachedManifest: StDiskEntry[] | null = null;

export async function fetchStDiskManifest(forceRefresh = false): Promise<StDiskEntry[]> {
  if (cachedManifest && !forceRefresh) {
    return cachedManifest;
  }

  let lastErr: unknown = null;
  for (const url of MANIFEST_URLS) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) continue;
      const json: unknown = await res.json();
      if (!Array.isArray(json)) continue;
      const disks: StDiskEntry[] = json
        .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
        .map((d) => ({
          id: String(d.id ?? ''),
          name: String(d.name ?? d.id ?? ''),
          count: Number(d.count ?? (Array.isArray(d.samples) ? d.samples.length : 0)),
          samples: Array.isArray(d.samples) ? d.samples.map((s) => String(s)) : [],
        }))
        .filter((d) => d.id.length > 0 && d.samples.length > 0);
      if (disks.length > 0) {
        cachedManifest = disks;
        return disks;
      }
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error('Unable to load ST-XX disk manifest from GitHub CDN.');
}

export async function loadStDiskSample(
  ctx: BaseAudioContext,
  diskId: string,
  fileName: string,
  persistToIdb = true
): Promise<DecodedSampleResult> {
  const key = `${diskId}/${fileName}`;
  const inRam = ramBufferCache.get(key);
  if (inRam) return inRam;

  const fromIdb = await readCachedSample(key);
  if (fromIdb) {
    const decoded = await decodeAudioBufferSafe(ctx, fromIdb);
    ramBufferCache.set(key, decoded);
    return decoded;
  }

  const urls = getSampleUrls(diskId, fileName);
  let lastErr: unknown = null;
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      if (buf.byteLength === 0) continue;
      const decoded = await decodeAudioBufferSafe(ctx, buf);
      ramBufferCache.set(key, decoded);
      if (persistToIdb) {
        void writeCachedSample(key, buf);
      }
      return decoded;
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error(`Failed to fetch sample "${fileName}" from ${diskId}.`);
}
