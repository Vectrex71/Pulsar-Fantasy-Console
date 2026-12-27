import { buildBinaryZipBlob } from '../os/pulsarZip';
import {
  GAME_GENRE_OPTIONS,
  getGameGenreLabel,
  resolveItemGameGenres,
  sanitizeGameGenres,
  type GameGenreId,
} from './gameGenres';
import { resolveProjectDiskCoverUrl } from './diskCoverPreview';
import { sanitizeProjectAsset } from './projectAssets';
import { buildStoreCartridgeSnapshot, getDefaultStageConfig, sanitizeFullStoreSnapshot } from './storageAdapter';
import { clampUtf8Bytes } from './utf8Bytes';
import {
  VALID_CARTRIDGE_COLORS,
  type CartridgeShellColor,
  type CraftCartridge,
  type ProjectAsset,
  type ProjectAssetKind,
  type StoreAssetMeta,
  type StoreCartridgeSnapshot,
  type StoreCatalogItem,
} from '../types/craft';

export const GITHUB_STORE_OWNER = 'Vectrex71';
export const GITHUB_STORE_REPO = 'Pulsar-Store';
export const GITHUB_STORE_BRANCH = 'main';
export const GITHUB_STORE_REPO_URL = `https://github.com/${GITHUB_STORE_OWNER}/${GITHUB_STORE_REPO}`;
export const GITHUB_STORE_NEW_ISSUE_URL = `${GITHUB_STORE_REPO_URL}/issues/new`;
export const GITHUB_STORE_CATALOG_RAW_URL = `https://raw.githubusercontent.com/${GITHUB_STORE_OWNER}/${GITHUB_STORE_REPO}/${GITHUB_STORE_BRANCH}/catalog.json`;
export const GITHUB_STORE_CATALOG_CDN_URL = `https://cdn.jsdelivr.net/gh/${GITHUB_STORE_OWNER}/${GITHUB_STORE_REPO}@${GITHUB_STORE_BRANCH}/catalog.json`;
export const GITHUB_ARCADE_CATALOG_RAW_URL = `https://raw.githubusercontent.com/${GITHUB_STORE_OWNER}/${GITHUB_STORE_REPO}/${GITHUB_STORE_BRANCH}/arcade/catalog.json`;
export const GITHUB_ARCADE_CATALOG_CDN_URL = `https://cdn.jsdelivr.net/gh/${GITHUB_STORE_OWNER}/${GITHUB_STORE_REPO}@${GITHUB_STORE_BRANCH}/arcade/catalog.json`;

export type GitHubStoreFetchStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'offline';

export interface GitHubStoreCatalogResult {
  items: StoreCatalogItem[];
  status: GitHubStoreFetchStatus;
  fetchedAtMs: number;
  sourceUrl?: string;
}

export interface StoreSubmissionFormInput {
  id?: string;
  submissionMode?: 'cartridge' | 'asset';
  sourceAsset?: ProjectAsset;
  title: string;
  category: StoreCatalogItem['category'];
  description: string;
  authorName: string;
  iconKey: string;
  tags: string[];
  genres?: GameGenreId[];
  arcade?: boolean;
  cartridgeColor?: CartridgeShellColor;
  version?: string;
  coverDataUrl?: string;
}

export interface StoreSubmissionPackage {
  id: string;
  slug: string;
  filename: string;
  itemKind: 'cartridge' | 'asset';
  metadataItem: StoreCatalogItem;
  fullDiskPayload: {
    schema: 'pulsar-store-disk-v1' | 'pulsar-store-asset-v1';
    itemKind?: 'cartridge' | 'asset';
    assetKind?: ProjectAssetKind;
    assetMeta?: StoreAssetMeta;
    assetPayload?: ProjectAsset;
    id: string;
    title: string;
    shortcutLabel: string;
    authorName: string;
    description: string;
    category: StoreCatalogItem['category'];
    iconKey: string;
    tags: string[];
    genres?: GameGenreId[];
    arcade?: boolean;
    version: string;
    updatedAt: string;
    coverDataUrl?: string;
    diskCoverUrl?: string;
    cartridgeColor?: CartridgeShellColor;
    cartridgeSnapshot?: StoreCartridgeSnapshot;
  };
  prettyJson: string;
  compactJson: string;
  issueTitle: string;
  issueBody: string;
  issueUrl: string;
  embedsFullJsonInUrl: boolean;
}

const VALID_CATEGORIES = new Set<StoreCatalogItem['category']>([
  'tool',
  'game',
  'shader',
  'audio',
  'sprite',
  'tile',
  'backdrop',
  'music',
  'sfx',
  'code',
  'font',
]);
const VALID_ASSET_KINDS_SET = new Set<ProjectAssetKind>([
  'sprite',
  'tile',
  'backdrop',
  'sfx',
  'music',
  'font',
  'code',
  'text',
  'sample',
]);
const MAX_GITHUB_ISSUE_URL_LEN = 5500;

export function mapAssetKindToStoreCategory(kind: ProjectAssetKind): StoreCatalogItem['category'] {
  switch (kind) {
    case 'sprite':
      return 'sprite';
    case 'tile':
      return 'tile';
    case 'backdrop':
      return 'backdrop';
    case 'music':
      return 'music';
    case 'sfx':
    case 'sample':
      return 'sfx';
    case 'font':
      return 'font';
    case 'code':
    case 'text':
      return 'code';
    default:
      return 'tool';
  }
}

export function extractStoreAssetMeta(asset: ProjectAsset): StoreAssetMeta {
  const frameCount =
    asset.frames && asset.frames.length > 0 ? asset.frames.length : asset.kind === 'sprite' ? 1 : undefined;
  const layerCount = asset.layers && asset.layers.length > 0 ? asset.layers.length : undefined;
  return {
    ...(typeof asset.width === 'number' ? { width: asset.width } : {}),
    ...(typeof asset.height === 'number' ? { height: asset.height } : {}),
    ...(typeof frameCount === 'number' ? { frameCount } : {}),
    ...(typeof layerCount === 'number' ? { layerCount } : {}),
    ...(typeof asset.bpm === 'number' ? { bpm: asset.bpm } : {}),
    ...(asset.sfxKind ? { sfxKind: asset.sfxKind } : {}),
    ...(asset.animStates && asset.animStates.length > 0 ? { hasAnimStates: true } : {}),
    ...(asset.audioDataUrl && asset.kind === 'music' ? { isMod: true } : {}),
  };
}

export function formatStoreAssetMetaSummary(item: Pick<StoreCatalogItem, 'assetKind' | 'assetMeta'>): string {
  const meta = item.assetMeta;
  const parts: string[] = [];
  if (meta?.width && meta?.height) parts.push(`${meta.width}×${meta.height}`);
  if (meta?.frameCount && meta.frameCount > 1) parts.push(`${meta.frameCount} frames`);
  if (meta?.hasAnimStates) parts.push('Animated');
  if (meta?.layerCount && meta.layerCount > 1) parts.push(`${meta.layerCount} layers`);
  if (meta?.bpm) parts.push(`${meta.bpm} BPM`);
  if (meta?.isMod) parts.push('MOD');
  if (meta?.sfxKind && item.assetKind === 'sfx') parts.push(meta.sfxKind);
  if (item.assetKind === 'code' && parts.length === 0) parts.push('Blockly Snippet');
  if (item.assetKind === 'font' && parts.length === 0) parts.push('Bitmap Font');
  return parts.join(' · ');
}
export const MAX_COVER_DATA_URL_LEN = 100_000;
const SAFE_COVER_DATA_URL_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export function sanitizeCoverDataUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_COVER_DATA_URL_LEN) return undefined;
  return SAFE_COVER_DATA_URL_RE.test(trimmed) ? trimmed : undefined;
}

function sanitizeOwnerLogin(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return /^[a-zA-Z0-9-]{1,39}$/.test(trimmed) ? trimmed : undefined;
}

function sanitizeSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned || 'pulsar-disk';
}

function normalizeRemoteDiskUrl(rawUrl: unknown, id: string): string {
  if (typeof rawUrl === 'string' && /^https:\/\/(raw\.githubusercontent\.com|cdn\.jsdelivr\.net)\//i.test(rawUrl.trim())) {
    return rawUrl.trim();
  }
  if (typeof rawUrl === 'string' && rawUrl.trim().length > 0 && !rawUrl.startsWith('http')) {
    const rel = rawUrl.trim().replace(/^\.?\//, '');
    return `https://raw.githubusercontent.com/${GITHUB_STORE_OWNER}/${GITHUB_STORE_REPO}/${GITHUB_STORE_BRANCH}/${rel}`;
  }
  return `https://raw.githubusercontent.com/${GITHUB_STORE_OWNER}/${GITHUB_STORE_REPO}/${GITHUB_STORE_BRANCH}/disks/${encodeURIComponent(id)}.pulsar.json`;
}

export function sanitizeGitHubCatalogEntries(rawJson: unknown): StoreCatalogItem[] {
  const listRaw: unknown[] = Array.isArray(rawJson)
    ? rawJson
    : rawJson && typeof rawJson === 'object' && Array.isArray((rawJson as { disks?: unknown[] }).disks)
      ? (rawJson as { disks: unknown[] }).disks
      : rawJson && typeof rawJson === 'object' && Array.isArray((rawJson as { games?: unknown[] }).games)
        ? (rawJson as { games: unknown[] }).games
        : rawJson && typeof rawJson === 'object' && Array.isArray((rawJson as { items?: unknown[] }).items)
          ? (rawJson as { items: unknown[] }).items
          : [];

  const defaultStage = getDefaultStageConfig();
  const seen = new Set<string>();
  const out: StoreCatalogItem[] = [];

  for (const raw of listRaw) {
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Record<string, unknown>;
    const rawId = typeof obj.id === 'string' ? obj.id.trim() : '';
    const title = clampUtf8Bytes(typeof obj.title === 'string' ? obj.title.trim() : '', 64);
    const id = rawId && /^[a-zA-Z0-9_-]{1,64}$/.test(rawId) ? rawId : sanitizeSlug(title || 'disk');
    if (!title || seen.has(id)) continue;
    seen.add(id);

    const catRaw = typeof obj.category === 'string' ? obj.category.toLowerCase() : 'game';
    const category: StoreCatalogItem['category'] = VALID_CATEGORIES.has(catRaw as StoreCatalogItem['category'])
      ? (catRaw as StoreCatalogItem['category'])
      : 'game';

    const shortcutLabel =
      clampUtf8Bytes(
        typeof obj.shortcutLabel === 'string' && obj.shortcutLabel.trim()
          ? obj.shortcutLabel.trim()
          : title,
        12
      ) || title.slice(0, 12);

    const authorName =
      clampUtf8Bytes(
        typeof obj.authorName === 'string' && obj.authorName.trim()
          ? obj.authorName.trim()
          : 'PULSAR Creator',
        64
      ) || 'PULSAR Creator';

    const description =
      clampUtf8Bytes(
        typeof obj.description === 'string' ? obj.description.trim() : '',
        280
      ) || 'Community PULSAR Disk';

    const iconKey =
      clampUtf8Bytes(typeof obj.iconKey === 'string' && obj.iconKey.trim() ? obj.iconKey.trim() : 'game', 32) ||
      'game';

    const tags = Array.isArray(obj.tags)
      ? Array.from(
          new Set(
            obj.tags
              .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
              .map((t) => clampUtf8Bytes(t.trim(), 24))
              .filter(Boolean)
              .slice(0, 8)
          )
        )
      : [];

    const cartridgeColor =
      typeof obj.cartridgeColor === 'string' &&
      VALID_CARTRIDGE_COLORS.includes(obj.cartridgeColor as CartridgeShellColor)
        ? (obj.cartridgeColor as CartridgeShellColor)
        : undefined;

    const coverDataUrl = sanitizeCoverDataUrl(obj.coverDataUrl);
    const diskCoverUrl = sanitizeCoverDataUrl(obj.diskCoverUrl);
    const ownerLogin = sanitizeOwnerLogin(obj.ownerLogin);
    const itemKind: StoreCatalogItem['itemKind'] = obj.itemKind === 'asset' ? 'asset' : 'cartridge';
    const rawAssetKind = typeof obj.assetKind === 'string' ? obj.assetKind.toLowerCase() : '';
    const assetKind = VALID_ASSET_KINDS_SET.has(rawAssetKind as ProjectAssetKind)
      ? (rawAssetKind as ProjectAssetKind)
      : undefined;
    const rawMeta =
      obj.assetMeta && typeof obj.assetMeta === 'object' ? (obj.assetMeta as Record<string, unknown>) : null;
    const assetMeta: StoreAssetMeta | undefined = rawMeta
      ? {
          ...(typeof rawMeta.width === 'number' && Number.isFinite(rawMeta.width)
            ? { width: Math.max(1, Math.min(1024, Math.trunc(rawMeta.width))) }
            : {}),
          ...(typeof rawMeta.height === 'number' && Number.isFinite(rawMeta.height)
            ? { height: Math.max(1, Math.min(1024, Math.trunc(rawMeta.height))) }
            : {}),
          ...(typeof rawMeta.frameCount === 'number' && Number.isFinite(rawMeta.frameCount)
            ? { frameCount: Math.max(1, Math.min(128, Math.trunc(rawMeta.frameCount))) }
            : {}),
          ...(typeof rawMeta.layerCount === 'number' && Number.isFinite(rawMeta.layerCount)
            ? { layerCount: Math.max(1, Math.min(64, Math.trunc(rawMeta.layerCount))) }
            : {}),
          ...(typeof rawMeta.bpm === 'number' && Number.isFinite(rawMeta.bpm)
            ? { bpm: Math.max(40, Math.min(300, Math.trunc(rawMeta.bpm))) }
            : {}),
          ...(typeof rawMeta.sfxKind === 'string' ? { sfxKind: rawMeta.sfxKind.trim().slice(0, 24) } : {}),
          ...(rawMeta.hasAnimStates === true ? { hasAnimStates: true } : {}),
          ...(rawMeta.isMod === true ? { isMod: true } : {}),
        }
      : undefined;

    const inlineAsset = obj.assetPayload ? sanitizeProjectAsset(obj.assetPayload) ?? undefined : undefined;
    const inlineSnapshot =
      itemKind === 'cartridge' && obj.cartridgeSnapshot
        ? sanitizeFullStoreSnapshot(obj.cartridgeSnapshot, defaultStage)
        : undefined;

    const genres = resolveItemGameGenres({
      category,
      genres: Array.isArray(obj.genres) ? (obj.genres as string[]) : undefined,
      tags,
    });

    out.push({
      id,
      title,
      shortcutLabel,
      authorName,
      description,
      category,
      ...(itemKind === 'asset' ? { itemKind: 'asset' } : {}),
      ...(assetKind ? { assetKind } : {}),
      ...(assetMeta && Object.keys(assetMeta).length > 0 ? { assetMeta } : {}),
      iconKey,
      installs: typeof obj.installs === 'number' && Number.isFinite(obj.installs) ? Math.max(0, Math.trunc(obj.installs)) : 0,
      ...(obj.arcade === true ? { arcade: true } : {}),
      ...(category === 'game' && genres.length > 0 ? { genres } : {}),
      isCommunity: true,
      source: 'github',
      tags,
      version: typeof obj.version === 'string' ? obj.version.trim().slice(0, 20) : undefined,
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt.trim().slice(0, 32) : undefined,
      ...(coverDataUrl ? { coverDataUrl } : {}),
      ...(diskCoverUrl ? { diskCoverUrl } : {}),
      ...(ownerLogin ? { ownerLogin } : {}),
      cartridgeColor,
      diskUrl: normalizeRemoteDiskUrl(obj.diskUrl, id),
      ...(inlineAsset ? { assetPayload: inlineAsset } : {}),
      ...(inlineSnapshot ? { cartridgeSnapshot: inlineSnapshot } : {}),
    });
  }

  return out;
}

export async function fetchGitHubStoreCatalog(options?: {
  forceRefresh?: boolean;
}): Promise<GitHubStoreCatalogResult> {
  const bust = options?.forceRefresh ? `?t=${Date.now()}` : '';
  const urls = [
    `${GITHUB_STORE_CATALOG_RAW_URL}${bust}`,
    `${GITHUB_STORE_CATALOG_CDN_URL}${bust}`,
  ];

  let saw404 = false;
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        cache: options?.forceRefresh ? 'no-store' : 'default',
      });
      if (res.status === 404) {
        saw404 = true;
        continue;
      }
      if (!res.ok) continue;
      const json = (await res.json()) as unknown;
      const items = sanitizeGitHubCatalogEntries(json);
      return {
        items,
        status: items.length > 0 ? 'ready' : 'empty',
        fetchedAtMs: Date.now(),
        sourceUrl: url,
      };
    } catch {
      // Try next CDN/raw mirror
    }
  }

  return {
    items: [],
    status: saw404 ? 'empty' : 'offline',
    fetchedAtMs: Date.now(),
  };
}

/**
 * Loads playable Arcade games from `Vectrex71/Pulsar-Store/arcade/catalog.json`
 * and merges any store disks marked `"arcade": true` in the main `catalog.json`.
 */
export async function fetchGitHubArcadeCatalog(options?: {
  forceRefresh?: boolean;
}): Promise<GitHubStoreCatalogResult> {
  const bust = options?.forceRefresh ? `?t=${Date.now()}` : '';
  const arcadeUrls = [
    `${GITHUB_ARCADE_CATALOG_RAW_URL}${bust}`,
    `${GITHUB_ARCADE_CATALOG_CDN_URL}${bust}`,
  ];

  let arcadeItems: StoreCatalogItem[] = [];
  let sourceUrl: string | undefined;
  let arcadeSaw404 = false;
  let arcadeOnline = false;

  for (const url of arcadeUrls) {
    try {
      const res = await fetch(url, {
        cache: options?.forceRefresh ? 'no-store' : 'default',
      });
      if (res.status === 404) {
        arcadeSaw404 = true;
        continue;
      }
      if (!res.ok) continue;
      const json = (await res.json()) as unknown;
      arcadeItems = sanitizeGitHubCatalogEntries(json).filter(
        (item) => item.itemKind !== 'asset'
      );
      sourceUrl = url;
      arcadeOnline = true;
      break;
    } catch {
      // Try next mirror
    }
  }

  const storeRes = await fetchGitHubStoreCatalog(options);
  const flaggedStoreGames = storeRes.items.filter(
    (item) => item.itemKind !== 'asset' && item.category === 'game' && item.arcade === true
  );

  const byId = new Map<string, StoreCatalogItem>();
  for (const item of arcadeItems) {
    byId.set(item.id, { ...item, arcade: true });
  }
  for (const item of flaggedStoreGames) {
    if (!byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }

  const merged = Array.from(byId.values());
  const status: GitHubStoreFetchStatus =
    merged.length > 0
      ? 'ready'
      : arcadeOnline || storeRes.status === 'ready' || storeRes.status === 'empty' || arcadeSaw404
        ? 'empty'
        : 'offline';

  return {
    items: merged,
    status,
    fetchedAtMs: Date.now(),
    sourceUrl: sourceUrl ?? storeRes.sourceUrl,
  };
}

export async function hydrateStoreItemSnapshot(
  item: StoreCatalogItem
): Promise<StoreCatalogItem> {
  if (item.itemKind === 'asset' && item.assetPayload) return item;
  if (item.itemKind !== 'asset' && item.cartridgeSnapshot) return item;
  if (!item.diskUrl) return item;

  if (item.diskUrl.startsWith('firestore:')) {
    try {
      const { fetchFirestoreStorePayload } = await import('./firestoreStore');
      return await fetchFirestoreStorePayload(item);
    } catch {
      return item;
    }
  }

  const candidateUrls = [item.diskUrl];
  if (item.diskUrl.startsWith('https://raw.githubusercontent.com/')) {
    const rel = item.diskUrl.replace(
      `https://raw.githubusercontent.com/${GITHUB_STORE_OWNER}/${GITHUB_STORE_REPO}/${GITHUB_STORE_BRANCH}/`,
      ''
    );
    candidateUrls.push(
      `https://cdn.jsdelivr.net/gh/${GITHUB_STORE_OWNER}/${GITHUB_STORE_REPO}@${GITHUB_STORE_BRANCH}/${rel}`
    );
  }

  const defaultStage = getDefaultStageConfig();
  for (const url of candidateUrls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const json = (await res.json()) as Record<string, unknown>;
      if (item.itemKind === 'asset' || json?.schema === 'pulsar-store-asset-v1' || json?.assetPayload) {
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
        continue;
      }
      const rawSnap =
        json && typeof json === 'object' && json.cartridgeSnapshot
          ? json.cartridgeSnapshot
          : json;
      const snapshot = sanitizeFullStoreSnapshot(rawSnap, defaultStage);
      if (snapshot) {
        return {
          ...item,
          cartridgeSnapshot: snapshot,
        };
      }
    } catch {
      // Try fallback mirror
    }
  }

  return item;
}

export function buildStoreSubmissionPackage(
  input: StoreSubmissionFormInput,
  sourceCartridge?: CraftCartridge
): StoreSubmissionPackage {
  const cleanTitle = clampUtf8Bytes(input.title.trim(), 64) || 'Untitled Disk';
  const slug = sanitizeSlug(cleanTitle);
  const rawId = input.id?.trim() ?? '';
  const id = rawId && /^[a-z0-9_-]{3,48}$/i.test(rawId)
    ? rawId.toLowerCase()
    : slug;
  const authorName = clampUtf8Bytes(input.authorName.trim(), 64) || 'PULSAR Creator';
  const description =
    clampUtf8Bytes(input.description.trim(), 280) || 'PULSAR Community Disk';
  const version = (input.version?.trim() || sourceCartridge?.projectConfig?.version || '1.0').slice(0, 20);
  const updatedAt = new Date().toISOString().slice(0, 10);
  const tags = Array.from(
    new Set(input.tags.map((t) => clampUtf8Bytes(t.trim(), 24)).filter(Boolean))
  ).slice(0, 8);
  const isGameDisk = input.submissionMode !== 'asset' && input.category === 'game';
  const genres = isGameDisk ? sanitizeGameGenres(input.genres) : [];
  const arcade = isGameDisk ? input.arcade !== false : undefined;
  const cartridgeColor =
    input.cartridgeColor ?? sourceCartridge?.projectConfig?.cartridgeColor;
  const coverDataUrl = sanitizeCoverDataUrl(input.coverDataUrl);
  const diskCoverUrl =
    input.submissionMode !== 'asset' && sourceCartridge
      ? sanitizeCoverDataUrl(
          resolveProjectDiskCoverUrl(sourceCartridge, sourceCartridge.projectConfig?.iconDataUrl)
        )
      : undefined;

  const isAssetMode = input.submissionMode === 'asset' && Boolean(input.sourceAsset);
  const sanitizedAsset = isAssetMode ? sanitizeProjectAsset(input.sourceAsset) ?? undefined : undefined;
  const assetMeta = sanitizedAsset ? extractStoreAssetMeta(sanitizedAsset) : undefined;

  const cartridgeSnapshot = !isAssetMode && sourceCartridge
    ? buildStoreCartridgeSnapshot(sourceCartridge, cleanTitle)
    : undefined;

  if (cartridgeSnapshot && cartridgeColor) {
    cartridgeSnapshot.projectConfig = {
      ...(cartridgeSnapshot.projectConfig ?? {
        stageWidth: 320,
        stageHeight: 200,
        stageGrid: false,
        coderName: authorName,
        version,
        credits: '',
        description,
        scenes: [
          {
            id: 'scene_1',
            name: 'Stage 1',
            bgColorIndex: cartridgeSnapshot.stageConfig.bgColorIndex,
          },
        ],
        activeSceneId: 'scene_1',
        startSceneId: 'scene_1',
      }),
      cartridgeColor,
      coderName: authorName,
      description,
      version,
    };
  }

  const itemKind: 'cartridge' | 'asset' = sanitizedAsset ? 'asset' : 'cartridge';

  const fullDiskPayload: StoreSubmissionPackage['fullDiskPayload'] = {
    schema: sanitizedAsset ? 'pulsar-store-asset-v1' : 'pulsar-store-disk-v1',
    itemKind,
    ...(sanitizedAsset ? { assetKind: sanitizedAsset.kind } : {}),
    ...(assetMeta ? { assetMeta } : {}),
    id,
    title: cleanTitle,
    shortcutLabel: cleanTitle.slice(0, 12),
    authorName,
    description,
    category: input.category,
    iconKey: input.iconKey || (sanitizedAsset ? sanitizedAsset.kind : 'game'),
    tags,
    ...(genres.length > 0 ? { genres } : {}),
    ...(arcade !== undefined ? { arcade } : {}),
    version,
    updatedAt,
    ...(coverDataUrl ? { coverDataUrl } : {}),
    ...(diskCoverUrl ? { diskCoverUrl } : {}),
    ...(cartridgeColor ? { cartridgeColor } : {}),
    ...(sanitizedAsset ? { assetPayload: sanitizedAsset } : {}),
    ...(cartridgeSnapshot ? { cartridgeSnapshot } : {}),
  };

  const prettyJson = JSON.stringify(fullDiskPayload, null, 2);
  const compactJson = JSON.stringify(fullDiskPayload);
  const filename = sanitizedAsset ? `${id}.asset.json` : `${id}.pulsar.json`;
  const issueTitle = sanitizedAsset ? `[Asset] ${cleanTitle}` : `[Disk] ${cleanTitle}`;
  const issueLabels = sanitizedAsset ? 'disk-submission,asset-submission' : 'disk-submission';

  const fullIssueBody = [
    sanitizedAsset ? `### PULSAR Asset Submission` : `### PULSAR Disk Submission`,
    ``,
    `- **Name:** ${cleanTitle}`,
    `- **Type:** ${sanitizedAsset ? `Asset (${sanitizedAsset.kind})` : 'Full Disk / Game'}`,
    `- **Category:** ${input.category}`,
    ...(genres.length > 0 ? [`- **Genres:** ${genres.map(getGameGenreLabel).join(', ')}`] : []),
    ...(arcade ? [`- **Mobile Arcade:** Yes`] : []),
    `- **Author:** ${authorName}`,
    `- **Version:** ${version}`,
    ...(tags.length > 0 ? [`- **Tags:** ${tags.join(', ')}`] : []),
    ``,
    `> GitHub Action will validate this JSON, publish \`disks/${filename}\`, and add it to \`catalog.json\`.`,
    ``,
    '```json',
    compactJson,
    '```',
  ].join('\n');

  const fullCandidateUrl = `${GITHUB_STORE_NEW_ISSUE_URL}?title=${encodeURIComponent(issueTitle)}&labels=${encodeURIComponent(issueLabels)}&body=${encodeURIComponent(fullIssueBody)}`;

  let embedsFullJsonInUrl = true;
  let issueBody = fullIssueBody;
  let issueUrl = fullCandidateUrl;

  if (fullCandidateUrl.length > MAX_GITHUB_ISSUE_URL_LEN) {
    embedsFullJsonInUrl = false;
    // Do NOT embed a stripped metadata-only JSON block: it omits the game snapshot, screenshot,
    // and disk sticker, and would cause the GitHub Action to publish an empty shell if submitted early.
    const shortHeaderLines = [
      sanitizedAsset ? `### PULSAR Asset Submission (Attachment)` : `### PULSAR Disk Submission (Attachment)`,
      ``,
      `- **Name:** ${cleanTitle}`,
      `- **Type:** ${sanitizedAsset ? `Asset (${sanitizedAsset.kind})` : 'Full Disk / Game'}`,
      `- **Category:** ${input.category}`,
      ...(genres.length > 0 ? [`- **Genres:** ${genres.map(getGameGenreLabel).join(', ')}`] : []),
      ...(arcade ? [`- **Mobile Arcade:** Yes`] : []),
      `- **Author:** ${authorName}`,
      `- **Version:** ${version}`,
      `- **File to attach:** \`${filename}\``,
      ``,
      `1. In PULSAR, click **Download .json** (\`${filename}\`).`,
      `2. Drag & drop the downloaded \`${filename}\` file into this issue description box and submit.`,
    ];
    issueBody = shortHeaderLines.join('\n');
    issueUrl = `${GITHUB_STORE_NEW_ISSUE_URL}?title=${encodeURIComponent(issueTitle)}&labels=${encodeURIComponent(issueLabels)}&body=${encodeURIComponent(issueBody)}`;
  }

  const metadataItem: StoreCatalogItem = {
    id,
    title: cleanTitle,
    shortcutLabel: cleanTitle.slice(0, 12),
    authorName,
    description,
    category: input.category,
    itemKind,
    ...(sanitizedAsset ? { assetKind: sanitizedAsset.kind } : {}),
    ...(assetMeta ? { assetMeta } : {}),
    iconKey: input.iconKey || (sanitizedAsset ? sanitizedAsset.kind : 'game'),
    installs: 0,
    ...(genres.length > 0 ? { genres } : {}),
    ...(arcade !== undefined ? { arcade } : {}),
    isCommunity: true,
    tags,
    version,
    updatedAt,
    ...(coverDataUrl ? { coverDataUrl } : {}),
    ...(diskCoverUrl ? { diskCoverUrl } : {}),
    cartridgeColor,
    diskUrl: `disks/${filename}`,
    ...(sanitizedAsset ? { assetPayload: sanitizedAsset } : {}),
    ...(cartridgeSnapshot ? { cartridgeSnapshot } : {}),
  };

  return {
    id,
    slug,
    filename,
    itemKind,
    metadataItem,
    fullDiskPayload,
    prettyJson,
    compactJson,
    issueTitle,
    issueBody,
    issueUrl,
    embedsFullJsonInUrl,
  };
}

export const STORE_TEMPLATE_PUBLISH_YML = `name: Publish PULSAR Disk

on:
  issues:
    types: [opened, edited, labeled]
  workflow_dispatch:

permissions:
  contents: write
  issues: write

jobs:
  publish-disk:
    if: github.event_name == 'workflow_dispatch' || contains(github.event.issue.title, '[Disk]') || contains(github.event.issue.title, '[Asset]') || contains(join(github.event.issue.labels.*.name, ','), 'disk-submission') || contains(join(github.event.issue.labels.*.name, ','), 'asset-submission')
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Pulsar-Store
        uses: actions/checkout@v4

      - name: Parse & Publish Disk from Issue
        id: publish-disk
        uses: actions/github-script@v7
        env:
          REQUIRE_APPROVAL: \${{ vars.REQUIRE_MANUAL_APPROVAL }}
        with:
          script: |
            const fs = require('fs');
            const path = require('path');

            const MAX_PAYLOAD_BYTES = 5_000_000;
            const MAX_COVER_LEN = 100_000;
            const SAFE_COVER_RE = /^data:image\\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
            const VALID_SCHEMAS = ['pulsar-store-disk-v1', 'pulsar-store-asset-v1'];
            const VALID_CATS = ['tool', 'game', 'shader', 'audio', 'sprite', 'tile', 'backdrop', 'music', 'sfx', 'code', 'font'];
            const VALID_GENRES = ${JSON.stringify(GAME_GENRE_OPTIONS.map((g) => g.id))};

            if (!context.payload.issue) {
              core.info('No issue payload (manual dispatch). Exiting.');
              return;
            }

            const issue = context.payload.issue;
            const body = issue.body || '';
            const authorLogin = String(issue.user?.login || '').trim().replace(/[^a-zA-Z0-9-]/g, '').slice(0, 39);
            const issueLabels = Array.isArray(issue.labels)
              ? issue.labels.map((l) => (typeof l === 'string' ? l : l.name))
              : [];
            let rawPayload = null;

            const markNeedsReview = async (reason) => {
              await github.rest.issues.createComment({
                owner: context.repo.owner,
                repo: context.repo.repo,
                issue_number: issue.number,
                body: reason,
              });
              await github.rest.issues.addLabels({
                owner: context.repo.owner,
                repo: context.repo.repo,
                issue_number: issue.number,
                labels: ['needs-review'],
              });
            };

            const hasContentPayload = (p) => Boolean(p && (p.cartridgeSnapshot || p.assetPayload));

            // 1. Check for an uploaded .json / .pulsar.json / .asset.json attachment URL inside the issue body
            const attachmentMatch = body.match(
              /https:\\/\\/github\\.com\\/(?:user-attachments\\/files|[^\\s/]+\\/[^\\s/]+\\/files)\\/[^\\s)"'>]+\\.json/i
            );
            if (attachmentMatch) {
              try {
                const res = await fetch(attachmentMatch[0], {
                  headers: { 'User-Agent': 'pulsar-store-action' },
                  redirect: 'follow',
                });
                if (res.ok) {
                  const text = await res.text();
                  if (Buffer.byteLength(text, 'utf8') > MAX_PAYLOAD_BYTES) {
                    await markNeedsReview('Submission rejected: attached JSON exceeds the 5 MB limit.');
                    return;
                  }
                  rawPayload = JSON.parse(text);
                } else {
                  core.warning('Attachment download returned HTTP ' + res.status);
                }
              } catch (err) {
                core.warning('Failed to parse attached JSON URL: ' + err.message);
              }
            }

            // 2. Fallback or override from \`\`\`json ... \`\`\` fenced block
            if (!hasContentPayload(rawPayload)) {
              const fenceMatch = body.match(/\`\`\`json\\s*([\\s\\S]*?)\\s*\`\`\`/i);
              if (fenceMatch) {
                if (Buffer.byteLength(fenceMatch[1], 'utf8') > MAX_PAYLOAD_BYTES) {
                  await markNeedsReview('Submission rejected: inline JSON exceeds the 5 MB limit.');
                  return;
                }
                try {
                  const fenced = JSON.parse(fenceMatch[1]);
                  if (fenced && (!rawPayload || hasContentPayload(fenced))) {
                    rawPayload = fenced;
                  }
                } catch (err) {
                  await markNeedsReview('Invalid JSON in issue body: \`' + String(err.message).slice(0, 120) + '\`.');
                  return;
                }
              }
            }

            if (!rawPayload || typeof rawPayload !== 'object' || typeof rawPayload.title !== 'string' || !rawPayload.title.trim()) {
              core.info('No valid PULSAR submission JSON found yet. Skipping auto-publish.');
              await github.rest.issues.createComment({
                owner: context.repo.owner,
                repo: context.repo.repo,
                issue_number: issue.number,
                body: 'Waiting for your downloaded \`.pulsar.json\` (or \`.asset.json\`) file. Edit this issue and drag & drop the JSON file into the description box to publish automatically.',
              });
              return;
            }

            if (!hasContentPayload(rawPayload)) {
              await markNeedsReview(
                'This submission only contains metadata (missing \`cartridgeSnapshot\` / \`assetPayload\`). ' +
                'Please edit the issue and drag & drop the full downloaded \`.pulsar.json\` file so game data, screenshot, and disk cover are included.'
              );
              return;
            }

            if (rawPayload.schema && !VALID_SCHEMAS.includes(rawPayload.schema)) {
              await markNeedsReview('Unsupported schema. Expected \`pulsar-store-disk-v1\` or \`pulsar-store-asset-v1\`.');
              return;
            }

            if (rawPayload.category && !VALID_CATS.includes(String(rawPayload.category).toLowerCase())) {
              await markNeedsReview('Invalid category. Expected one of: ' + VALID_CATS.join(', ') + '.');
              return;
            }

            const isAsset = rawPayload.schema === 'pulsar-store-asset-v1' || rawPayload.itemKind === 'asset' || Boolean(rawPayload.assetPayload);
            const safeId = String(rawPayload.id || rawPayload.title)
              .toLowerCase()
              .replace(/[^a-z0-9_-]+/g, '-')
              .replace(/^-+|-+$/g, '')
              .slice(0, 48) || ((isAsset ? 'asset-' : 'disk-') + issue.number);

            const catalogPath = path.join(process.cwd(), 'catalog.json');
            const updatedAt = new Date().toISOString().slice(0, 10);
            let catalog = { version: 1, updatedAt, disks: [] };
            if (fs.existsSync(catalogPath)) {
              try {
                const parsed = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
                if (Array.isArray(parsed)) {
                  catalog = { version: 1, updatedAt, disks: parsed };
                } else if (parsed && Array.isArray(parsed.disks)) {
                  catalog = parsed;
                }
              } catch {
                // rebuild catalog cleanly
              }
            }

            const existingIdx = catalog.disks.findIndex((d) => d.id === safeId);
            const existing = existingIdx >= 0 ? catalog.disks[existingIdx] : null;
            const existingOwner = existing && typeof existing.ownerLogin === 'string' ? existing.ownerLogin : '';
            const isApproved = issueLabels.includes('approved');

            // 3. Protect existing items from being overwritten by another GitHub account
            if (existingOwner && authorLogin && existingOwner.toLowerCase() !== authorLogin.toLowerCase() && !isApproved) {
              await markNeedsReview(
                'Item **' + safeId + '** is already owned by @' + existingOwner +
                '. A maintainer must add the \`approved\` label before updating it.'
              );
              return;
            }

            // 4. Optional manual approval gate (set repository variable REQUIRE_MANUAL_APPROVAL=true)
            if (process.env.REQUIRE_APPROVAL === 'true' && !isApproved) {
              await markNeedsReview(
                'Thanks for submitting **' + safeId + '**! Manual approval is enabled for this store. ' +
                'A maintainer will review and add the \`approved\` label to publish it.'
              );
              return;
            }

            const rawCover = typeof rawPayload.coverDataUrl === 'string' ? rawPayload.coverDataUrl.trim() : '';
            const coverDataUrl =
              rawCover.length > 0 && rawCover.length <= MAX_COVER_LEN && SAFE_COVER_RE.test(rawCover)
                ? rawCover
                : undefined;
            const rawDiskCover = typeof rawPayload.diskCoverUrl === 'string' ? rawPayload.diskCoverUrl.trim() : '';
            const diskCoverUrl =
              rawDiskCover.length > 0 && rawDiskCover.length <= MAX_COVER_LEN && SAFE_COVER_RE.test(rawDiskCover)
                ? rawDiskCover
                : undefined;

            const disksDir = path.join(process.cwd(), 'disks');
            fs.mkdirSync(disksDir, { recursive: true });

            const diskFilename = safeId + (isAsset ? '.asset.json' : '.pulsar.json');
            const diskFilePath = path.join(disksDir, diskFilename);
            const category = VALID_CATS.includes(String(rawPayload.category || '').toLowerCase())
              ? String(rawPayload.category).toLowerCase()
              : isAsset ? 'sprite' : 'game';

            const diskRecord = {
              schema: isAsset ? 'pulsar-store-asset-v1' : 'pulsar-store-disk-v1',
              itemKind: isAsset ? 'asset' : 'cartridge',
              ...(isAsset && typeof rawPayload.assetKind === 'string' ? { assetKind: rawPayload.assetKind.slice(0, 24) } : {}),
              ...(isAsset && rawPayload.assetMeta && typeof rawPayload.assetMeta === 'object' ? { assetMeta: rawPayload.assetMeta } : {}),
              id: safeId,
              title: String(rawPayload.title).trim().slice(0, 64),
              shortcutLabel: String(rawPayload.shortcutLabel || rawPayload.title).trim().slice(0, 12),
              authorName: String(rawPayload.authorName || authorLogin || 'PULSAR Creator').trim().slice(0, 64),
              ownerLogin: existingOwner || authorLogin || undefined,
              description: String(rawPayload.description || (isAsset ? 'PULSAR Community Asset' : 'PULSAR Community Disk')).trim().slice(0, 280),
              category,
              iconKey: String(rawPayload.iconKey || (isAsset ? 'sprite' : 'game')).trim().slice(0, 32),
              tags: Array.isArray(rawPayload.tags)
                ? rawPayload.tags.filter((t) => typeof t === 'string').map((t) => t.trim().slice(0, 24)).filter(Boolean).slice(0, 8)
                : [],
              ...(category === 'game' && Array.isArray(rawPayload.genres)
                ? {
                    genres: Array.from(
                      new Set(
                        rawPayload.genres
                          .filter((g) => typeof g === 'string')
                          .map((g) => g.trim().toLowerCase())
                          .filter((g) => VALID_GENRES.includes(g))
                      )
                    ).slice(0, 3),
                  }
                : {}),
              ...(category === 'game' && typeof rawPayload.arcade === 'boolean'
                ? { arcade: rawPayload.arcade }
                : {}),
              version: String(rawPayload.version || '1.0').trim().slice(0, 20),
              updatedAt,
              ...(coverDataUrl ? { coverDataUrl } : {}),
              ...(diskCoverUrl ? { diskCoverUrl } : {}),
              ...(rawPayload.cartridgeColor ? { cartridgeColor: rawPayload.cartridgeColor } : {}),
              ...(isAsset && rawPayload.assetPayload ? { assetPayload: rawPayload.assetPayload } : {}),
              ...(!isAsset && rawPayload.cartridgeSnapshot ? { cartridgeSnapshot: rawPayload.cartridgeSnapshot } : {}),
            };

            const serializedDisk = JSON.stringify(diskRecord, null, 2) + '\\n';
            if (Buffer.byteLength(serializedDisk, 'utf8') > MAX_PAYLOAD_BYTES) {
              await markNeedsReview('Submission rejected: final payload exceeds the 5 MB limit.');
              return;
            }
            fs.writeFileSync(diskFilePath, serializedDisk, 'utf8');

            const { cartridgeSnapshot: _snap, assetPayload: _asset, schema: _s, ...catalogMeta } = diskRecord;
            const entry = {
              ...catalogMeta,
              diskUrl: 'disks/' + diskFilename,
              installs: existing ? existing.installs || 0 : 0,
            };

            if (existingIdx >= 0) {
              catalog.disks[existingIdx] = entry;
            } else {
              catalog.disks.unshift(entry);
            }
            catalog.updatedAt = updatedAt;

            fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + '\\n', 'utf8');
            core.setOutput('published_id', safeId);
            core.setOutput('disk_file', 'disks/' + diskFilename);

      - name: Commit & Push Updated Catalog
        if: steps.publish-disk.outputs.published_id != ''
        env:
          PUBLISHED_ID: \${{ steps.publish-disk.outputs.published_id }}
        run: |
          git config user.name "pulsar-store-bot"
          git config user.email "actions@users.noreply.github.com"
          git add catalog.json disks/
          if ! git diff --staged --quiet; then
            git commit -m "chore(store): publish $PUBLISHED_ID [skip ci]"
            git push
          fi

      - name: Confirm & Close Issue
        if: steps.publish-disk.outputs.published_id != ''
        uses: actions/github-script@v7
        env:
          PUBLISHED_ID: \${{ steps.publish-disk.outputs.published_id }}
          DISK_FILE: \${{ steps.publish-disk.outputs.disk_file }}
        with:
          script: |
            const id = process.env.PUBLISHED_ID;
            const diskFile = process.env.DISK_FILE;
            await github.rest.issues.createComment({
              owner: context.repo.owner,
              repo: context.repo.repo,
              issue_number: context.issue.number,
              body: 'Disk **' + id + '** was published at \`' + diskFile + '\` and added to \`catalog.json\`! It is now live in the PULSAR Store.'
            });
            await github.rest.issues.update({
              owner: context.repo.owner,
              repo: context.repo.repo,
              issue_number: context.issue.number,
              state: 'closed',
              labels: ['published']
            });
`;

export const STORE_TEMPLATE_CATALOG_JSON = JSON.stringify(
  {
    version: 1,
    updatedAt: new Date().toISOString().slice(0, 10),
    disks: [],
  },
  null,
  2
);

export const STORE_TEMPLATE_ARCADE_CATALOG_JSON = JSON.stringify(
  {
    version: 1,
    updatedAt: new Date().toISOString().slice(0, 10),
    disks: [],
  },
  null,
  2
);

export const STORE_TEMPLATE_README_MD = `# PULSAR Store & Arcade

Community disk & arcade catalog for **PULSAR** — zero-cost, powered by GitHub + GitHub Actions.

## How It Works

1. Published disks live as JSON files inside \`disks/*.pulsar.json\`.
2. \`catalog.json\` holds the storefront index loaded automatically by PULSAR via GitHub Raw / jsDelivr.
3. Arcade games live either inside \`arcade/games/*.pulsar.json\` listed in \`arcade/catalog.json\`, **or** inside \`disks/\` with \`"arcade": true\` in \`catalog.json\` (no duplication needed).
4. Clicking **Submit a Disk -> Submit via GitHub Issue** inside PULSAR opens a pre-filled issue in this repository.
5. The GitHub Action (\`.github/workflows/publish-disk.yml\`) validates payload size, schema, cover image, and author ownership, commits \`disks/<id>.pulsar.json\`, updates \`catalog.json\`, and closes the issue.

## One-Time GitHub Setup

- In **Settings -> Actions -> General -> Workflow permissions**, select **Read and write permissions** and click **Save**.
- *(Optional)* Set repository variable \`REQUIRE_MANUAL_APPROVAL=true\` in **Settings -> Secrets and variables -> Actions -> Variables** if you want to review submissions and apply the \`approved\` label before they go live.
- Large disks (> 5.5 KB URL limit) can be uploaded by dragging the downloaded \`.pulsar.json\` file into the GitHub Issue description box (supported on public repos).
`;

export function downloadStoreRepoStarterZip(): void {
  const encoder = new TextEncoder();
  const blob = buildBinaryZipBlob([
    {
      name: '.github/workflows/publish-disk.yml',
      data: encoder.encode(STORE_TEMPLATE_PUBLISH_YML),
    },
    {
      name: 'catalog.json',
      data: encoder.encode(STORE_TEMPLATE_CATALOG_JSON + '\n'),
    },
    {
      name: 'disks/.gitkeep',
      data: encoder.encode('# PULSAR community disks (*.pulsar.json) are stored here.\n'),
    },
    {
      name: 'arcade/catalog.json',
      data: encoder.encode(STORE_TEMPLATE_ARCADE_CATALOG_JSON + '\n'),
    },
    {
      name: 'arcade/games/.gitkeep',
      data: encoder.encode('# PULSAR Arcade games (*.pulsar.json) are stored here.\n'),
    },
    {
      name: 'README.md',
      data: encoder.encode(STORE_TEMPLATE_README_MD),
    },
  ]);

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Pulsar-Store-starter.zip';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
