import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { deserializePaintLayers } from './layerCodec';
import {
  blitBufferToImageData,
  compositeLayersToBuffer,
} from '../components/apps/paint/paintEngine';
import type { ProjectAsset } from '../types/craft';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

// --- Blueprint-synced constraints (mirrors firebase-blueprint.json verbatim) ---
export const BBS_CONSTRAINTS = {
  idPattern: /^[a-zA-Z0-9_\-]+$/,
  idMaxLength: 128,
  nicknameMin: 2,
  nicknameMax: 28,
  bioMax: 180,
  avatarMaxLength: 8192,
  avatarPattern: /^(|data:image\/png;base64,[A-Za-z0-9+/=]+)$/,
  titleMin: 3,
  titleMax: 100,
  bodyMin: 5,
  bodyMax: 4000,
  replyMin: 1,
  replyMax: 2000,
  shoutMin: 1,
  shoutMax: 240,
  shoutCooldownMs: 3000,
  threadListLimit: 60,
  replyListLimit: 100,
  shoutListLimit: 50,
} as const;

export type BbsCategory =
  | 'news'
  | 'help'
  | 'show'
  | 'assets'
  | 'bugs'
  | 'hardware'
  | 'community'
  | 'misc';

export interface BbsCategoryMeta {
  id: BbsCategory;
  label: string;
  shortLabel: string;
  accent: string;
  description: string;
  adminOnly?: boolean;
}

export const BBS_CATEGORIES: BbsCategoryMeta[] = [
  {
    id: 'news',
    label: 'News',
    shortLabel: 'NEWS',
    accent: '#D97706',
    description: 'Announcements & updates from the SysOp',
    adminOnly: true,
  },
  {
    id: 'help',
    label: 'Help & Q&A',
    shortLabel: 'HELP',
    accent: '#0284C7',
    description: 'Blocks, sprites, music & tips',
  },
  {
    id: 'show',
    label: 'Show & Tell',
    shortLabel: 'SHOW',
    accent: '#059669',
    description: 'Share your games, demos & WIPs',
  },
  {
    id: 'assets',
    label: 'Assets & Music',
    shortLabel: 'ASSET',
    accent: '#7C3AED',
    description: 'Share sprites, tiles, MODs & SFX',
  },
  {
    id: 'bugs',
    label: 'Ideas / Bugs',
    shortLabel: 'BUGS',
    accent: '#DC2626',
    description: 'Feedback, requests & bug reports',
  },
  {
    id: 'hardware',
    label: 'Hardware',
    shortLabel: 'HW',
    accent: '#0F766E',
    description: 'Retro rigs, CRTs, controllers & setups',
  },
  {
    id: 'community',
    label: 'Community',
    shortLabel: 'COMM',
    accent: '#DB2777',
    description: 'Introductions, events, jams & off-topic chat',
  },
  {
    id: 'misc',
    label: 'Misc',
    shortLabel: 'MISC',
    accent: '#64748B',
    description: 'General retro talk & everything else',
  },
];

export const SYSOP_EMAIL = 'hj.wuethrich@gmail.com';

export interface BbsProfile {
  uid: string;
  nickname: string;
  bio: string;
  avatarDataUrl: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BbsThread {
  id: string;
  category: BbsCategory;
  title: string;
  body: string;
  authorUid: string;
  authorName: string;
  authorAvatar: string;
  pinned: boolean;
  locked: boolean;
  replyCount: number;
  lastReplyId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  lastActivityAt?: Timestamp | null;
}

export interface BbsReply {
  id: string;
  threadId: string;
  body: string;
  authorUid: string;
  authorName: string;
  authorAvatar: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BbsShoutMessage {
  id: string;
  text: string;
  authorUid: string;
  authorName: string;
  authorAvatar: string;
  createdAt?: Timestamp | null;
}

export function isBbsAdminUser(
  user: { uid: string; email?: string | null; emailVerified?: boolean } | null | undefined,
  extraAdminDocExists = false
): boolean {
  if (!user || !user.emailVerified) return false;
  return user.email === SYSOP_EMAIL || extraAdminDocExists;
}

export function generateBbsId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const raw = `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
  return raw.slice(0, BBS_CONSTRAINTS.idMaxLength);
}

export function sanitizeNickname(raw: string): string {
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, BBS_CONSTRAINTS.nicknameMax);
}

export function sanitizeBio(raw: string): string {
  return raw.replace(/\r\n/g, '\n').trim().slice(0, BBS_CONSTRAINTS.bioMax);
}

export function sanitizeAvatarDataUrl(raw: string | undefined | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (
    trimmed.length > BBS_CONSTRAINTS.avatarMaxLength ||
    !BBS_CONSTRAINTS.avatarPattern.test(trimmed)
  ) {
    return '';
  }
  return trimmed;
}

export function sanitizeThreadTitle(raw: string): string {
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, BBS_CONSTRAINTS.titleMax);
}

export function sanitizeThreadBody(raw: string): string {
  return raw.replace(/\r\n/g, '\n').trim().slice(0, BBS_CONSTRAINTS.bodyMax);
}

export function sanitizeReplyBody(raw: string): string {
  return raw.replace(/\r\n/g, '\n').trim().slice(0, BBS_CONSTRAINTS.replyMax);
}

export function sanitizeShoutText(raw: string): string {
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, BBS_CONSTRAINTS.shoutMax);
}

/**
 * Renders any PULSAR Paint sprite/tile asset into a crisp 32x32 PNG data URL
 * strictly capped below the Firestore blueprint avatar size limit (8192 chars).
 */
export function renderSpriteToAvatar32(asset: ProjectAsset): string {
  if (typeof document === 'undefined' || !asset.layers || asset.layers.length === 0) return '';
  const srcW = Math.max(4, asset.width ?? 16);
  const srcH = Math.max(4, asset.height ?? 16);

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) return '';

  const layers = deserializePaintLayers(asset.layers, srcW, srcH);
  const flat = compositeLayersToBuffer(layers, srcW, srcH);
  const img = srcCtx.createImageData(srcW, srcH);
  blitBufferToImageData(flat, img);
  srcCtx.putImageData(img, 0, 0);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = 32;
  outCanvas.height = 32;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return '';
  outCtx.imageSmoothingEnabled = false;

  const scale = Math.min(32 / srcW, 32 / srcH);
  const drawW = Math.max(1, Math.round(srcW * scale));
  const drawH = Math.max(1, Math.round(srcH * scale));
  const ox = Math.floor((32 - drawW) / 2);
  const oy = Math.floor((32 - drawH) / 2);
  outCtx.drawImage(srcCanvas, ox, oy, drawW, drawH);

  return sanitizeAvatarDataUrl(outCanvas.toDataURL('image/png'));
}

/**
 * Reads an uploaded PNG/image file and fits it onto a crisp 32x32 pixel PNG data URL.
 */
export async function convertImageFileToAvatar32(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a PNG image file.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not load image.'));
      el.src = objectUrl;
    });

    const outCanvas = document.createElement('canvas');
    outCanvas.width = 32;
    outCanvas.height = 32;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return '';
    outCtx.imageSmoothingEnabled = false;

    const scale = Math.min(32 / Math.max(1, img.width), 32 / Math.max(1, img.height));
    const drawW = Math.max(1, Math.round(img.width * scale));
    const drawH = Math.max(1, Math.round(img.height * scale));
    const ox = Math.floor((32 - drawW) / 2);
    const oy = Math.floor((32 - drawH) / 2);
    outCtx.drawImage(img, ox, oy, drawW, drawH);

    const dataUrl = outCanvas.toDataURL('image/png');
    const safe = sanitizeAvatarDataUrl(dataUrl);
    if (!safe) {
      throw new Error('The 32×32 PNG avatar is too large (max ~6 KB).');
    }
    return safe;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function formatBbsTimestamp(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'now';
  const date = ts.toDate();
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: '2-digit',
  });
}

export function wasBbsItemEdited(
  createdAt?: Timestamp | null,
  updatedAt?: Timestamp | null
): boolean {
  if (!createdAt || !updatedAt) return false;
  const c = typeof createdAt.toMillis === 'function' ? createdAt.toMillis() : 0;
  const u = typeof updatedAt.toMillis === 'function' ? updatedAt.toMillis() : 0;
  return c > 0 && u - c > 5000;
}

export type BbsBodySegment =
  | { type: 'text'; content: string }
  | { type: 'code'; content: string; lang: string };

/**
 * Splits a BBS message into safe plain-text and fenced ```code``` segments.
 * Never evaluates HTML; consumers render segments strictly as React text nodes.
 */
export function parseBbsRichSegments(input: string): BbsBodySegment[] {
  if (!input) return [];
  const regex = /```([a-zA-Z0-9_+#-]{0,20})[ \t]*\r?\n?([\s\S]*?)```/g;
  const segments: BbsBodySegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      const before = input.slice(lastIndex, match.index);
      if (before.length > 0) {
        segments.push({ type: 'text', content: before });
      }
    }
    const lang = (match[1] || '').trim().toLowerCase();
    const rawCode = (match[2] ?? '').replace(/^\r?\n/, '').replace(/\r?\n$/, '');
    segments.push({ type: 'code', content: rawCode, lang });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({ type: 'text', content: input.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ type: 'text', content: input }];
}

// --- Firestore Data Operations ---

export async function checkBbsAdminDoc(uid: string): Promise<boolean> {
  if (!uid || !BBS_CONSTRAINTS.idPattern.test(uid)) return false;
  try {
    const snap = await getDoc(doc(db, 'bbs_admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchBbsProfile(uid: string): Promise<BbsProfile | null> {
  if (!uid || !BBS_CONSTRAINTS.idPattern.test(uid)) return null;
  const path = `bbs_profiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'bbs_profiles', uid));
    if (!snap.exists()) return null;
    return snap.data() as BbsProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveBbsProfile(input: {
  nickname: string;
  bio: string;
  avatarDataUrl: string;
  existingProfile: BbsProfile | null;
}): Promise<BbsProfile> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in.');

  const nickname = sanitizeNickname(input.nickname);
  if (nickname.length < BBS_CONSTRAINTS.nicknameMin) {
    throw new Error(`Nickname must be at least ${BBS_CONSTRAINTS.nicknameMin} characters.`);
  }
  const bio = sanitizeBio(input.bio);
  const avatarDataUrl = sanitizeAvatarDataUrl(input.avatarDataUrl);

  const path = `bbs_profiles/${uid}`;
  const ref = doc(db, 'bbs_profiles', uid);
  try {
    if (input.existingProfile) {
      await updateDoc(ref, {
        nickname,
        bio,
        avatarDataUrl,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        nickname,
        bio,
        avatarDataUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const fresh = await getDoc(ref);
    return (fresh.data() as BbsProfile) ?? { uid, nickname, bio, avatarDataUrl };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchBbsThreads(): Promise<BbsThread[]> {
  const path = 'bbs_threads';
  try {
    const q = query(
      collection(db, path),
      orderBy('lastActivityAt', 'desc'),
      limit(BBS_CONSTRAINTS.threadListLimit)
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => d.data() as BbsThread);
    // Keep pinned threads on top without requiring a composite Firestore index
    return rows.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      const ta = a.lastActivityAt?.toMillis?.() ?? 0;
      const tb = b.lastActivityAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createBbsThread(input: {
  category: BbsCategory;
  title: string;
  body: string;
  authorName: string;
  authorAvatar: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first.');

  const title = sanitizeThreadTitle(input.title);
  const body = sanitizeThreadBody(input.body);
  const authorName = sanitizeNickname(input.authorName);
  const authorAvatar = sanitizeAvatarDataUrl(input.authorAvatar);

  if (title.length < BBS_CONSTRAINTS.titleMin) {
    throw new Error(`Title must be at least ${BBS_CONSTRAINTS.titleMin} characters.`);
  }
  if (body.length < BBS_CONSTRAINTS.bodyMin) {
    throw new Error(`Post must be at least ${BBS_CONSTRAINTS.bodyMin} characters.`);
  }
  if (authorName.length < BBS_CONSTRAINTS.nicknameMin) {
    throw new Error('Please set your nickname in your profile first.');
  }

  const id = generateBbsId('thr');
  const path = `bbs_threads/${id}`;
  try {
    await setDoc(doc(db, 'bbs_threads', id), {
      id,
      category: input.category,
      title,
      body,
      authorUid: uid,
      authorName,
      authorAvatar,
      pinned: false,
      locked: false,
      replyCount: 0,
      lastReplyId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastActivityAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createBbsReplyAtomic(input: {
  thread: BbsThread;
  body: string;
  authorName: string;
  authorAvatar: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first.');
  if (input.thread.locked) throw new Error('This thread is locked.');

  const body = sanitizeReplyBody(input.body);
  const authorName = sanitizeNickname(input.authorName);
  const authorAvatar = sanitizeAvatarDataUrl(input.authorAvatar);

  if (body.length < BBS_CONSTRAINTS.replyMin) {
    throw new Error('Reply cannot be empty.');
  }
  if (authorName.length < BBS_CONSTRAINTS.nicknameMin) {
    throw new Error('Please set your nickname in your profile first.');
  }

  const replyId = generateBbsId('rep');
  const threadRef = doc(db, 'bbs_threads', input.thread.id);
  const replyRef = doc(db, 'bbs_threads', input.thread.id, 'replies', replyId);
  const path = `bbs_threads/${input.thread.id}/replies/${replyId}`;

  try {
    const batch = writeBatch(db);
    batch.set(replyRef, {
      id: replyId,
      threadId: input.thread.id,
      body,
      authorUid: uid,
      authorName,
      authorAvatar,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(threadRef, {
      replyCount: (input.thread.replyCount ?? 0) + 1,
      lastReplyId: replyId,
      lastActivityAt: serverTimestamp(),
    });
    await batch.commit();
    return replyId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateBbsThreadContent(
  threadId: string,
  titleRaw: string,
  bodyRaw: string
): Promise<void> {
  const title = sanitizeThreadTitle(titleRaw);
  const body = sanitizeThreadBody(bodyRaw);
  if (title.length < BBS_CONSTRAINTS.titleMin || body.length < BBS_CONSTRAINTS.bodyMin) {
    throw new Error('Title or message is too short.');
  }
  const path = `bbs_threads/${threadId}`;
  try {
    await updateDoc(doc(db, 'bbs_threads', threadId), {
      title,
      body,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function moderateBbsThread(
  threadId: string,
  patch: Partial<Pick<BbsThread, 'pinned' | 'locked' | 'category'>>
): Promise<void> {
  const path = `bbs_threads/${threadId}`;
  try {
    await updateDoc(doc(db, 'bbs_threads', threadId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBbsThread(threadId: string): Promise<void> {
  const path = `bbs_threads/${threadId}`;
  try {
    await deleteDoc(doc(db, 'bbs_threads', threadId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateBbsReplyContent(
  threadId: string,
  replyId: string,
  bodyRaw: string
): Promise<void> {
  const body = sanitizeReplyBody(bodyRaw);
  if (body.length < BBS_CONSTRAINTS.replyMin) {
    throw new Error('Reply cannot be empty.');
  }
  const path = `bbs_threads/${threadId}/replies/${replyId}`;
  try {
    await updateDoc(doc(db, 'bbs_threads', threadId, 'replies', replyId), {
      body,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBbsReply(threadId: string, replyId: string): Promise<void> {
  const path = `bbs_threads/${threadId}/replies/${replyId}`;
  try {
    await deleteDoc(doc(db, 'bbs_threads', threadId, 'replies', replyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeThreadReplies(
  threadId: string,
  onData: (replies: BbsReply[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `bbs_threads/${threadId}/replies`;
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'asc'),
    limit(BBS_CONSTRAINTS.replyListLimit)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as BbsReply));
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Error already logged in structured JSON format
      }
    }
  );
}

export function subscribeShoutbox(
  onData: (messages: BbsShoutMessage[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'bbs_shoutbox';
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    limit(BBS_CONSTRAINTS.shoutListLimit)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as BbsShoutMessage).reverse();
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Error already logged in structured JSON format
      }
    }
  );
}

export async function postShoutMessage(input: {
  text: string;
  authorName: string;
  authorAvatar: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in first.');
  const text = sanitizeShoutText(input.text);
  const authorName = sanitizeNickname(input.authorName);
  const authorAvatar = sanitizeAvatarDataUrl(input.authorAvatar);

  if (text.length < BBS_CONSTRAINTS.shoutMin) {
    throw new Error('Message cannot be empty.');
  }
  if (authorName.length < BBS_CONSTRAINTS.nicknameMin) {
    throw new Error('Please set your nickname in your profile first.');
  }

  const id = generateBbsId('sht');
  const path = `bbs_shoutbox/${id}`;
  try {
    await setDoc(doc(db, 'bbs_shoutbox', id), {
      id,
      text,
      authorUid: uid,
      authorName,
      authorAvatar,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteShoutMessage(msgId: string): Promise<void> {
  const path = `bbs_shoutbox/${msgId}`;
  try {
    await deleteDoc(doc(db, 'bbs_shoutbox', msgId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
