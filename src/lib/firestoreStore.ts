import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  extractStoreAssetMeta,
  sanitizeCoverDataUrl,
  type StoreSubmissionPackage,
} from './githubStore';
import { sanitizeGameGenres } from './gameGenres';
import { sanitizeProjectAsset } from './projectAssets';
import { getDefaultStageConfig, sanitizeFullStoreSnapshot } from './storageAdapter';
import type {
  CartridgeShellColor,
  ProjectAssetKind,
  StoreCatalogItem,
  StoreItemCategory,
} from '../types/craft';

export const STORE_DISKS_COLLECTION = 'store_disks';
export const STORE_PAYLOADS_COLLECTION = 'store_disk_payloads';
export const FIRESTORE_DISK_URL_PREFIX = 'firestore:';
export const STORE_ADMIN_EMAIL = 'hj.wuethrich@gmail.com';
const MAX_PAYLOAD_BYTES = 900_000;
const MAX_COVER_LEN = 180_000;
const MAX_DISK_COVER_LEN = 120_000;

const VALID_CATEGORIES = new Set<string>([
  'game',
  'tool',
  'shader',
  'sprite',
  'tile',
  'backdrop',
  'music',
  'sfx',
  'code',
  'font',
  'audio',
]);

export function makeFirestoreDiskUrl(diskId: string): string {
  return `${FIRESTORE_DISK_URL_PREFIX}${diskId}`;
}

export function isFirestoreDiskUrl(diskUrl?: string): boolean {
  return Boolean(diskUrl && diskUrl.startsWith(FIRESTORE_DISK_URL_PREFIX));
}

export function isStoreAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase() === STORE_ADMIN_EMAIL.toLowerCase());
}

function sanitizeSafeId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || `disk-${Date.now().toString(36)}`;
}

function sanitizeStoreImage(raw: unknown, maxLen: number): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = sanitizeCoverDataUrl(raw);
  if (!cleaned) return undefined;
  if (cleaned.length > maxLen) return undefined;
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(cleaned)) return undefined;
  return cleaned;
}

function formatTimestampDate(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function stripUndefinedFields<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k as keyof T] = v as T[keyof T];
    }
  }
  return out;
}

function mapDocToStoreItem(data: Record<string, unknown>): StoreCatalogItem | null {
  const id = typeof data.id === 'string' ? data.id.trim() : '';
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  if (!id || !title) return null;

  const rawCategory = typeof data.category === 'string' ? data.category.toLowerCase() : 'game';
  const category = (VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'game') as StoreItemCategory;
  const itemKind = data.itemKind === 'asset' ? 'asset' : 'cartridge';

  const tags = Array.isArray(data.tags)
    ? data.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 8)
    : [];
  const genres = category === 'game' ? sanitizeGameGenres(data.genres) : [];

  return {
    id,
    title,
    shortcutLabel:
      typeof data.shortcutLabel === 'string' && data.shortcutLabel.trim()
        ? data.shortcutLabel.trim().slice(0, 24)
        : title.slice(0, 12),
    authorName:
      typeof data.authorName === 'string' && data.authorName.trim()
        ? data.authorName.trim().slice(0, 64)
        : 'PULSAR Creator',
    authorUid: typeof data.authorUid === 'string' ? data.authorUid : undefined,
    description: typeof data.description === 'string' ? data.description.slice(0, 400) : '',
    category,
    itemKind,
    ...(itemKind === 'asset' && typeof data.assetKind === 'string'
      ? { assetKind: data.assetKind as ProjectAssetKind }
      : {}),
    ...(itemKind === 'asset' && data.assetMeta && typeof data.assetMeta === 'object'
      ? { assetMeta: data.assetMeta as StoreCatalogItem['assetMeta'] }
      : {}),
    iconKey:
      typeof data.iconKey === 'string' && data.iconKey.trim()
        ? data.iconKey.trim().slice(0, 32)
        : itemKind === 'asset'
          ? 'sprite'
          : 'arcade',
    installs: typeof data.installs === 'number' && Number.isFinite(data.installs) ? data.installs : 0,
    tags,
    ...(genres.length > 0 ? { genres } : {}),
    ...(category === 'game' && typeof data.arcade === 'boolean' ? { arcade: data.arcade } : {}),
    version: typeof data.version === 'string' && data.version.trim() ? data.version.trim() : '1.0',
    updatedAt: formatTimestampDate(data.updatedAt),
    coverDataUrl: sanitizeStoreImage(data.coverDataUrl, MAX_COVER_LEN),
    diskCoverUrl: sanitizeStoreImage(data.diskCoverUrl, MAX_DISK_COVER_LEN),
    cartridgeColor:
      typeof data.cartridgeColor === 'string'
        ? (data.cartridgeColor as CartridgeShellColor)
        : undefined,
    diskUrl: makeFirestoreDiskUrl(id),
    isCommunity: true,
    source: 'cloud',
  };
}

export async function ensureSignedInStoreUser() {
  if (auth.currentUser && auth.currentUser.emailVerified) {
    return auth.currentUser;
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  if (!cred.user.emailVerified) {
    throw new Error('Please sign in with a verified Google account to publish.');
  }
  return cred.user;
}

export async function fetchFirestoreStoreCatalog(): Promise<StoreCatalogItem[]> {
  try {
    const q = query(
      collection(db, STORE_DISKS_COLLECTION),
      orderBy('updatedAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    const items: StoreCatalogItem[] = [];
    for (const d of snap.docs) {
      const mapped = mapDocToStoreItem(d.data() as Record<string, unknown>);
      if (mapped) items.push(mapped);
    }
    return items;
  } catch (err) {
    console.warn('Could not load cloud Store catalog:', err);
    return [];
  }
}

export async function fetchFirestoreStorePayload(
  item: StoreCatalogItem
): Promise<StoreCatalogItem> {
  const diskId = sanitizeSafeId(
    isFirestoreDiskUrl(item.diskUrl)
      ? item.diskUrl!.slice(FIRESTORE_DISK_URL_PREFIX.length)
      : item.id
  );
  const path = `${STORE_PAYLOADS_COLLECTION}/${diskId}`;
  try {
    const snap = await getDoc(doc(db, STORE_PAYLOADS_COLLECTION, diskId));
    if (!snap.exists()) return item;
    const raw = snap.data() as Record<string, unknown>;
    if (typeof raw.payloadJson !== 'string' || !raw.payloadJson.trim()) return item;
    const json = JSON.parse(raw.payloadJson) as Record<string, unknown>;
    if (item.itemKind === 'asset' || json?.assetPayload) {
      const asset = sanitizeProjectAsset(json?.assetPayload ?? json);
      if (asset) {
        return {
          ...item,
          itemKind: 'asset',
          assetKind: asset.kind,
          assetMeta: item.assetMeta ?? extractStoreAssetMeta(asset),
          assetPayload: asset,
        };
      }
      return item;
    }
    const rawSnap = json?.cartridgeSnapshot ?? json;
    const snapshot = sanitizeFullStoreSnapshot(rawSnap, getDefaultStageConfig());
    if (snapshot) {
      return {
        ...item,
        cartridgeSnapshot: snapshot,
      };
    }
    return item;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function publishDiskToFirestoreStore(
  pkg: StoreSubmissionPackage
): Promise<StoreCatalogItem> {
  const user = await ensureSignedInStoreUser();
  const meta = pkg.metadataItem;
  const diskId = sanitizeSafeId(pkg.id || meta.id || meta.title);
  const isAsset = meta.itemKind === 'asset' && Boolean(meta.assetPayload);

  const payloadObject = isAsset
    ? { assetPayload: meta.assetPayload }
    : { cartridgeSnapshot: meta.cartridgeSnapshot };
  const payloadJson = JSON.stringify(payloadObject);
  const payloadBytes = new TextEncoder().encode(payloadJson).byteLength;
  if (payloadBytes > MAX_PAYLOAD_BYTES) {
    const mb = (payloadBytes / 1_000_000).toFixed(2);
    throw new Error(
      `This disk is too large to publish directly (${mb} MB). Max supported size is 0.90 MB.`
    );
  }
  if (!isAsset && !meta.cartridgeSnapshot) {
    throw new Error('Project data is missing — please open a valid project before publishing.');
  }

  const diskRef = doc(db, STORE_DISKS_COLLECTION, diskId);
  const payloadRef = doc(db, STORE_PAYLOADS_COLLECTION, diskId);
  const path = `${STORE_DISKS_COLLECTION}/${diskId}`;

  try {
    const existingSnap = await getDoc(diskRef);
    const exists = existingSnap.exists();
    const existingData = exists ? (existingSnap.data() as Record<string, unknown>) : null;
    const existingOwnerUid =
      existingData && typeof existingData.authorUid === 'string'
        ? existingData.authorUid
        : undefined;

    if (
      exists &&
      existingOwnerUid &&
      existingOwnerUid !== user.uid &&
      !isStoreAdminEmail(user.email)
    ) {
      throw new Error(
        `A disk with ID "${diskId}" already exists under another creator. Change the Disk ID to publish your own version.`
      );
    }

    const coverDataUrl = sanitizeStoreImage(meta.coverDataUrl, MAX_COVER_LEN);
    const diskCoverUrl = sanitizeStoreImage(meta.diskCoverUrl, MAX_DISK_COVER_LEN);
    const cleanTitle = meta.title.trim().slice(0, 64) || 'Untitled Disk';
    const cleanShortcut = (meta.shortcutLabel || cleanTitle).trim().slice(0, 24) || 'Disk';
    const cleanAuthor =
      (meta.authorName || user.displayName || 'PULSAR Creator').trim().slice(0, 64);
    const cleanVersion = (meta.version || '1.0').trim().slice(0, 20);
    const cleanTags = (meta.tags ?? []).map((t) => t.trim().slice(0, 24)).filter(Boolean).slice(0, 8);
    const cleanGenres =
      !isAsset && meta.category === 'game' ? sanitizeGameGenres(meta.genres) : undefined;

    const diskDocData = stripUndefinedFields({
      id: diskId,
      title: cleanTitle,
      shortcutLabel: cleanShortcut,
      description: (meta.description || '').trim().slice(0, 400),
      category: VALID_CATEGORIES.has(meta.category) ? meta.category : isAsset ? 'sprite' : 'game',
      itemKind: isAsset ? 'asset' : 'cartridge',
      assetKind: isAsset ? meta.assetKind : undefined,
      assetMeta:
        isAsset && meta.assetMeta
          ? (JSON.parse(JSON.stringify(meta.assetMeta)) as StoreCatalogItem['assetMeta'])
          : undefined,
      iconKey: (meta.iconKey || (isAsset ? 'sprite' : 'arcade')).slice(0, 32),
      tags: cleanTags,
      genres: cleanGenres && cleanGenres.length > 0 ? cleanGenres : undefined,
      arcade: !isAsset && meta.category === 'game' ? meta.arcade !== false : undefined,
      version: cleanVersion,
      authorUid: exists && existingOwnerUid ? existingOwnerUid : user.uid,
      authorName: cleanAuthor,
      coverDataUrl,
      diskCoverUrl,
      cartridgeColor: meta.cartridgeColor,
      installs:
        exists && typeof existingData?.installs === 'number' ? existingData.installs : 0,
      createdAt: exists && existingData?.createdAt ? existingData.createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const payloadDocData = {
      id: diskId,
      authorUid: exists && existingOwnerUid ? existingOwnerUid : user.uid,
      payloadJson,
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(diskRef, diskDocData);
    batch.set(payloadRef, payloadDocData);
    await batch.commit();

    return {
      ...meta,
      id: diskId,
      title: cleanTitle,
      shortcutLabel: cleanShortcut,
      authorName: cleanAuthor,
      authorUid: exists && existingOwnerUid ? existingOwnerUid : user.uid,
      version: cleanVersion,
      tags: cleanTags,
      ...(cleanGenres ? { genres: cleanGenres } : {}),
      coverDataUrl,
      diskCoverUrl,
      diskUrl: makeFirestoreDiskUrl(diskId),
      updatedAt: new Date().toISOString().slice(0, 10),
      isCommunity: true,
      source: 'cloud',
    };
  } catch (err) {
    if (err instanceof Error && (
      err.message.includes('already exists under another creator') ||
      err.message.includes('too large') ||
      err.message.includes('verified Google account')
    )) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteFirestoreStoreDisk(diskId: string): Promise<void> {
  const safeId = sanitizeSafeId(diskId);
  const path = `${STORE_DISKS_COLLECTION}/${safeId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, STORE_DISKS_COLLECTION, safeId));
    batch.delete(doc(db, STORE_PAYLOADS_COLLECTION, safeId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
