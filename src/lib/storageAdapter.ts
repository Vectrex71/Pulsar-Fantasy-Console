import { pulsarIdbStore } from './indexedDbStore';
import { sanitizeColorCycles } from './ehbColorCycle';
import {
  DEFAULT_BUNDLED_WALLPAPER_URL,
  ensureSystemAssetFolders,
  upgradeBundledWallpaperUrl,
} from './systemAssets';
import { clampUtf8Bytes } from './utf8Bytes';
import {
  sanitizeBackdrop,
  sanitizeCartridgeSnapshot,
  sanitizeSavedLayers,
} from './layerCodec';
import {
  deserializeProjectAssets,
  sanitizeLibraryAsset,
  sanitizeLibraryAssets,
  sanitizeProjectAssets,
  sanitizeWallpaperImageUrl,
} from './projectAssets';
import {
  sanitizeBlocklyWorkspaces,
  sanitizeProjectConfig,
  sanitizeTilemaps,
} from './tilemapCodec';
import {
  DEFAULT_PINNED_DESKTOP_IDS,
  MAX_LIBRARY_ASSETS,
  MAX_SHORTCUT_POSITIONS,
  MAX_USER_FOLDERS,
  VALID_CARTRIDGE_COLORS,
  normalizeSpriteSize,
  type CartridgeShellColor,
  type CraftCartridge,
  type CraftTheme,
  type DesktopFolder,
  type DesktopProfileState,
  type ExplorerPath,
  type FolderColor,
  type LibraryAsset,
  type ShortcutPosition,
  type SpriteSize,
  type StageConfig,
  type StoreCartridgeSnapshot,
  type TrashedItem,
  type WallpaperId,
} from '../types/craft';

const LOCAL_PROFILE_KEY = 'pulsar_desktop_profile_v1';
const LOCAL_PROFILE_SCHEMA_KEY = 'pulsar_profile_schema_v2';
const LOCAL_CARTRIDGE_KEY = 'pulsar_cartridge_v1';
const LOCAL_PROJECTS_KEY = 'pulsar_projects_v1';
const LOCAL_ACTIVE_PROJECT_KEY = 'pulsar_active_project_v1';
const LOCAL_LIBRARY_ASSETS_KEY = 'pulsar16_library_assets_v1';
export const DEFAULT_CARTRIDGE_ID = 'default-cartridge';

const LEGACY_DEMO_STORE_IDS = new Set<string>([
  'game-boing-arena',
  'game-starfield-runner',
  'tool-copper-lab',
  'tool-palette-mixer',
  'game-knight-quest',
  'audio-chip-arp',
  'game-slime-lab',
  'shader-raster-grid',
]);

const VALID_THEMES: CraftTheme[] = [
  'light-neumorph',
  'retro-beige',
  'dark-neumorph',
  'hybrid-dark',
  'hybrid-cream',
  'hybrid-sage',
  'graphite-dark',
  'windows-bright',
  'nord-frost',
];
const VALID_WALLPAPERS: WallpaperId[] = [
  'dots-soft',
  'copper-bars',
  'pixel-grid',
  'workbench-blue',
  'retroarch-waves',
  'parallax-stars',
  'pulsar-horizon',
  'synthwave-horizon',
  'color-orbs',
  'hex-circuit',
  'warp-cubes',
  'dither-clouds',
  'matrix-rain',
  'orbit-rings',
  'radar-sweep',
  'custom-image',
];
const VALID_FOLDER_COLORS: FolderColor[] = ['blue', 'red', 'green', 'yellow', 'violet'];

export function getDefaultTrashPosition(): ShortcutPosition {
  const desktopW =
    typeof window !== 'undefined' ? Math.max(640, window.innerWidth) : 1440;
  const desktopH =
    typeof window !== 'undefined' ? Math.max(480, window.innerHeight - 84) : 820;
  const x = Math.max(16, Math.floor((desktopW - 112) / 16) * 16);
  const y = Math.max(16, Math.floor((desktopH - 104) / 16) * 16);
  return { x, y };
}

export function getDefaultShortcutPositions(): Record<string, ShortcutPosition> {
  const trashPos = getDefaultTrashPosition();
  const desktopH =
    typeof window !== 'undefined' ? Math.max(480, window.innerHeight - 84) : 820;
  const stepY = 88;
  const stepX = 112;
  const rowsPerCol = Math.max(4, Math.floor((desktopH - 32) / stepY));
  const positions: Record<string, ShortcutPosition> = {};
  DEFAULT_PINNED_DESKTOP_IDS.forEach((id, idx) => {
    const col = Math.floor(idx / rowsPerCol);
    const row = idx % rowsPerCol;
    positions[id] = { x: 16 + col * stepX, y: 16 + row * stepY };
  });
  positions['craft-trash'] = trashPos;
  return positions;
}

export function getDefaultProfile(): DesktopProfileState {
  return {
    theme: 'graphite-dark',
    uiFont: 'crisp',
    wallpaper: 'custom-image',
    customWallpaperUrl: DEFAULT_BUNDLED_WALLPAPER_URL,
    customWallpaperFit: 'cover',
    customWallpaperPixelated: false,
    gridSnap: true,
    soundEnabled: true,
    confirmAssetOverwrite: true,
    installedToolIds: [],
    pinnedDesktopIds: [...DEFAULT_PINNED_DESKTOP_IDS],
    shortcutPositions: getDefaultShortcutPositions(),
    folders: ensureSystemAssetFolders([]),
    trashedItems: [],
    deletedCartridgeIds: [],
  };
}

export function getDefaultStageConfig(): StageConfig {
  return {
    bgColorIndex: 0,
    copperEnabled: false,
    spriteSpeed: 4,
    bounceEnabled: false,
    ehbShadows: false,
  };
}

export function getDefaultCartridge(): CraftCartridge {
  return {
    id: DEFAULT_CARTRIDGE_ID,
    title: 'Untitled Project',
    spriteSize: 16,
    spritePixels: new Array<number>(256).fill(-1),
    assets: [],
    stageConfig: getDefaultStageConfig(),
    updatedAtMs: Date.now(),
  };
}

export function createNewBlankCartridge(
  title: string,
  spriteSize: SpriteSize = 16
): CraftCartridge {
  const safeSize = normalizeSpriteSize(spriteSize, 16);
  const id = `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    title: clampUtf8Bytes(title.trim(), 64) || 'Untitled Project',
    spriteSize: safeSize,
    spritePixels: new Array<number>(safeSize * safeSize).fill(-1),
    assets: [],
    stageConfig: getDefaultStageConfig(),
    updatedAtMs: Date.now(),
  };
}

export function sanitizeProfile(raw: Partial<DesktopProfileState>): DesktopProfileState {
  const defaults = getDefaultProfile();
  const theme = raw.theme && VALID_THEMES.includes(raw.theme) ? raw.theme : defaults.theme;
  const rawWallpaper = raw.wallpaper as string | undefined;
  const migratedWallpaper =
    rawWallpaper === 'ehb-horizon'
      ? 'retroarch-waves'
      : rawWallpaper === 'a64-sphere'
        ? 'parallax-stars'
        : rawWallpaper === 'plasma-aurora'
          ? 'color-orbs'
          : rawWallpaper;
  const wallpaper =
    migratedWallpaper && VALID_WALLPAPERS.includes(migratedWallpaper as WallpaperId)
      ? (migratedWallpaper as WallpaperId)
      : defaults.wallpaper;

  const installedToolIds = Array.isArray(raw.installedToolIds)
    ? Array.from(
        new Set(
          raw.installedToolIds
            .filter(
              (id): id is string =>
                typeof id === 'string' &&
                id.length > 0 &&
                id.length <= 64 &&
                !LEGACY_DEMO_STORE_IDS.has(id)
            )
            .slice(0, 48)
        )
      )
    : [];

  const shortcutPositions: Record<string, ShortcutPosition> = { ...defaults.shortcutPositions };
  if (raw.shortcutPositions && typeof raw.shortcutPositions === 'object') {
    const entries = Object.entries(raw.shortcutPositions).slice(0, MAX_SHORTCUT_POSITIONS);
    for (const [key, pos] of entries) {
      if (
        typeof key === 'string' &&
        key.length <= 64 &&
        key !== 'craft-drive' &&
        pos &&
        typeof pos.x === 'number' &&
        typeof pos.y === 'number' &&
        Number.isFinite(pos.x) &&
        Number.isFinite(pos.y)
      ) {
        shortcutPositions[key] = {
          x: Math.max(8, Math.min(2000, Math.round(pos.x))),
          y: Math.max(8, Math.min(1200, Math.round(pos.y))),
        };
      }
    }
  }

  const seenFolderIds = new Set<string>();
  const folders: DesktopFolder[] = [];
  if (Array.isArray(raw.folders)) {
    for (const f of raw.folders) {
      if (folders.length >= MAX_USER_FOLDERS) break;
      if (!f || typeof f !== 'object') continue;
      const id =
        typeof f.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(f.id) ? f.id : '';
      const name = typeof f.name === 'string' ? clampUtf8Bytes(f.name.trim(), 32) : '';
      if (!id || !name || seenFolderIds.has(id)) continue;
      seenFolderIds.add(id);
      const itemIds = Array.isArray(f.itemIds)
        ? Array.from(
            new Set(
              f.itemIds
                .filter(
                  (item): item is string =>
                    typeof item === 'string' && item.length > 0 && item.length <= 64 && item !== id
                )
                .slice(0, 24)
            )
          )
        : [];
      const color: FolderColor =
        typeof f.color === 'string' && VALID_FOLDER_COLORS.includes(f.color as FolderColor)
          ? (f.color as FolderColor)
          : 'blue';
      const rawParent = typeof f.parentPath === 'string' ? f.parentPath.trim() : '';
      const validStaticParents = new Set([
        '/',
        '/system',
        '/system/tools',
        '/cartridges',
        '/desktop',
      ]);
      let parentPath: ExplorerPath = '/desktop';
      if (rawParent === '/system/create' || rawParent === '/system/utilities') {
        parentPath = '/system/tools';
      } else if (rawParent === '/folders') {
        parentPath = '/cartridges';
      } else if (
        validStaticParents.has(rawParent) ||
        (/^\/folders\/[a-zA-Z0-9_-]{1,64}$/.test(rawParent) && rawParent !== `/folders/${id}`)
      ) {
        parentPath = rawParent as ExplorerPath;
      }
      folders.push({ id, name, itemIds, color, parentPath });
    }
  }

  const validFolderIdSet = new Set(folders.map((f) => f.id));
  for (const folder of folders) {
    if (folder.parentPath?.startsWith('/folders/')) {
      const parentId = folder.parentPath.slice('/folders/'.length);
      if (!validFolderIdSet.has(parentId) || parentId === folder.id) {
        folder.parentPath = '/cartridges';
      }
    }
  }

  const ensuredFolders = ensureSystemAssetFolders(folders);
  folders.length = 0;
  folders.push(...ensuredFolders);

  const pinnedDesktopIds = Array.isArray(raw.pinnedDesktopIds)
    ? Array.from(
        new Set([
          'craft-system',
          ...raw.pinnedDesktopIds
            .filter(
              (id): id is string =>
                typeof id === 'string' &&
                id.length > 0 &&
                id.length <= 64 &&
                id !== 'craft-drive' &&
                !LEGACY_DEMO_STORE_IDS.has(id)
            )
            .slice(0, 48),
        ])
      )
    : Array.from(new Set([...DEFAULT_PINNED_DESKTOP_IDS, ...installedToolIds])).slice(0, 48);

  const hadExplicitSystemPos =
    Boolean(raw.shortcutPositions) &&
    typeof raw.shortcutPositions === 'object' &&
    'craft-system' in raw.shortcutPositions;

  if (!hadExplicitSystemPos) {
    shortcutPositions['craft-system'] = { x: 16, y: 16 };
  }

  if (!shortcutPositions['craft-trash']) {
    shortcutPositions['craft-trash'] = getDefaultTrashPosition();
  }

  const sysPos = shortcutPositions['craft-system'] ?? { x: 16, y: 16 };
  const trashPos = shortcutPositions['craft-trash'];
  const overlapsTrash = (pos: ShortcutPosition) =>
    Math.abs(pos.x - trashPos.x) < 76 && Math.abs(pos.y - trashPos.y) < 76;
  const occupied = new Set<string>([`${sysPos.x},${sysPos.y}`, `${trashPos.x},${trashPos.y}`]);
  const desktopFolders = folders.filter((f) => (f.parentPath ?? '/desktop') === '/desktop');
  const desktopFolderItemSet = new Set<string>(desktopFolders.flatMap((f) => f.itemIds));
  const visibleIds = [
    ...pinnedDesktopIds.filter((id) => id !== 'craft-system' && !desktopFolderItemSet.has(id)),
    ...desktopFolders.map((f) => f.id),
  ];

  const desktopH =
    typeof window !== 'undefined' ? Math.max(480, window.innerHeight - 84) : 820;
  const maxLeftRows = Math.max(4, Math.floor((desktopH - 16) / 88));
  const findNextFreeLeftSlot = (): ShortcutPosition => {
    for (let col = 0; col < 6; col += 1) {
      const rowLimit = col === 0 ? maxLeftRows : 8;
      for (let row = 0; row < rowLimit; row += 1) {
        const x = 16 + col * 112;
        const y = 16 + row * 88;
        const key = `${x},${y}`;
        if (!occupied.has(key) && !overlapsTrash({ x, y })) {
          occupied.add(key);
          return { x, y };
        }
      }
    }
    return { x: 128, y: 16 };
  };

  for (const id of visibleIds) {
    const pos = shortcutPositions[id];
    if (!pos) {
      shortcutPositions[id] = findNextFreeLeftSlot();
      continue;
    }
    const key = `${pos.x},${pos.y}`;
    if (occupied.has(key) || overlapsTrash(pos)) {
      shortcutPositions[id] = findNextFreeLeftSlot();
    } else {
      occupied.add(key);
    }
  }

  const seenTrashIds = new Set<string>();
  const trashedItems: TrashedItem[] = [];
  if (Array.isArray(raw.trashedItems)) {
    for (const item of raw.trashedItems) {
      if (trashedItems.length >= 32) break;
      if (!item || typeof item !== 'object') continue;
      const id =
        typeof item.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(item.id) ? item.id : '';
      const kind = item.kind === 'cartridge' || item.kind === 'folder' ? item.kind : null;
      const itemId =
        typeof item.itemId === 'string' && item.itemId.length >= 1 && item.itemId.length <= 64
          ? item.itemId
          : '';
      const label = typeof item.label === 'string' ? clampUtf8Bytes(item.label.trim(), 64) : '';
      if (!id || !kind || !itemId || !label || seenTrashIds.has(id)) continue;
      seenTrashIds.add(id);

      const cleanEntry: TrashedItem = {
        id,
        kind,
        itemId,
        label,
        deletedAtMs:
          typeof item.deletedAtMs === 'number' && Number.isFinite(item.deletedAtMs) && item.deletedAtMs >= 0
            ? Math.trunc(item.deletedAtMs)
            : Date.now(),
      };

      if (typeof item.iconKey === 'string' && item.iconKey.trim().length > 0) {
        const safeIcon = clampUtf8Bytes(item.iconKey.trim(), 32);
        if (safeIcon) cleanEntry.iconKey = safeIcon;
      }
      if (
        typeof item.folderColor === 'string' &&
        VALID_FOLDER_COLORS.includes(item.folderColor as FolderColor)
      ) {
        cleanEntry.folderColor = item.folderColor as FolderColor;
      }
      if (Array.isArray(item.folderItemIds)) {
        cleanEntry.folderItemIds = Array.from(
          new Set(
            item.folderItemIds
              .filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 64)
              .slice(0, 24)
          )
        );
      }
      if (
        typeof item.originalParentPath === 'string' &&
        item.originalParentPath.length >= 1 &&
        item.originalParentPath.length <= 80 &&
        /^\/[a-zA-Z0-9_/-]*$/.test(item.originalParentPath)
      ) {
        cleanEntry.originalParentPath = item.originalParentPath as ExplorerPath;
      }
      if (typeof item.wasInstalled === 'boolean') {
        cleanEntry.wasInstalled = item.wasInstalled;
      }
      if (typeof item.wasPinned === 'boolean') {
        cleanEntry.wasPinned = item.wasPinned;
      }

      trashedItems.push(cleanEntry);
    }
  }

  const deletedCartridgeIds = Array.isArray(raw.deletedCartridgeIds)
    ? Array.from(
        new Set(
          raw.deletedCartridgeIds
            .filter((id): id is string => typeof id === 'string' && id.length >= 1 && id.length <= 64)
            .slice(0, 40)
        )
      )
    : [];

  if (!shortcutPositions['craft-trash']) {
    shortcutPositions['craft-trash'] = getDefaultTrashPosition();
  }

  const posKeys = Object.keys(shortcutPositions);
  let boundedPositions = shortcutPositions;
  if (posKeys.length > MAX_SHORTCUT_POSITIONS) {
    const priorityOrder = [
      'craft-system',
      'craft-trash',
      ...pinnedDesktopIds,
      ...folders.map((f) => f.id),
      ...installedToolIds,
      ...posKeys,
    ];
    const capped: Record<string, ShortcutPosition> = {};
    for (const k of priorityOrder) {
      if (Object.keys(capped).length >= MAX_SHORTCUT_POSITIONS) break;
      if (k in shortcutPositions && !(k in capped)) {
        capped[k] = shortcutPositions[k];
      }
    }
    boundedPositions = capped;
  }

  const cartridgeColors: Record<string, CartridgeShellColor> = {};
  if (raw.cartridgeColors && typeof raw.cartridgeColors === 'object' && !Array.isArray(raw.cartridgeColors)) {
    for (const [k, v] of Object.entries(raw.cartridgeColors)) {
      if (Object.keys(cartridgeColors).length >= 48) break;
      if (
        typeof k === 'string' &&
        k.length >= 1 &&
        k.length <= 64 &&
        typeof v === 'string' &&
        VALID_CARTRIDGE_COLORS.includes(v as CartridgeShellColor)
      ) {
        cartridgeColors[k] = v as CartridgeShellColor;
      }
    }
  }

  const customWallpaperUrl = upgradeBundledWallpaperUrl(
    sanitizeWallpaperImageUrl(raw.customWallpaperUrl)
  );
  const customWallpaperFit =
    raw.customWallpaperFit === 'contain' || raw.customWallpaperFit === 'tile'
      ? raw.customWallpaperFit
      : raw.customWallpaperFit === 'cover'
        ? 'cover'
        : undefined;
  const customWallpaperPixelated =
    typeof raw.customWallpaperPixelated === 'boolean' ? raw.customWallpaperPixelated : undefined;
  const customWallpaperPixelWidth =
    typeof raw.customWallpaperPixelWidth === 'number' && Number.isFinite(raw.customWallpaperPixelWidth)
      ? Math.max(160, Math.min(960, Math.round(raw.customWallpaperPixelWidth)))
      : undefined;

  return {
    theme,
    uiFont:
      raw.uiFont === 'crisp' || raw.uiFont === 'tech' || raw.uiFont === 'pixel'
        ? raw.uiFont
        : (defaults.uiFont ?? 'crisp'),
    wallpaper,
    ...(customWallpaperUrl ? { customWallpaperUrl } : {}),
    ...(customWallpaperFit ? { customWallpaperFit } : {}),
    ...(customWallpaperPixelated !== undefined ? { customWallpaperPixelated } : {}),
    ...(customWallpaperPixelWidth !== undefined ? { customWallpaperPixelWidth } : {}),
    gridSnap: typeof raw.gridSnap === 'boolean' ? raw.gridSnap : defaults.gridSnap,
    soundEnabled: typeof raw.soundEnabled === 'boolean' ? raw.soundEnabled : defaults.soundEnabled,
    confirmAssetOverwrite:
      typeof raw.confirmAssetOverwrite === 'boolean'
        ? raw.confirmAssetOverwrite
        : (defaults.confirmAssetOverwrite ?? true),
    installedToolIds,
    pinnedDesktopIds,
    shortcutPositions: boundedPositions,
    folders,
    ...(Object.keys(cartridgeColors).length > 0 ? { cartridgeColors } : {}),
    trashedItems,
    deletedCartridgeIds,
  };
}

export function sanitizeCartridge(raw: Partial<CraftCartridge>): CraftCartridge {
  const defaults = getDefaultCartridge();
  const spriteSize = normalizeSpriteSize(raw.spriteSize, 16);
  const expectedLen = spriteSize * spriteSize;

  let spritePixels = spriteSize === 16 ? defaults.spritePixels : new Array<number>(expectedLen).fill(-1);
  if (Array.isArray(raw.spritePixels) && raw.spritePixels.length === expectedLen) {
    spritePixels = raw.spritePixels.map((v) => {
      const n = typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : -1;
      const normalized = n === 0 ? 0 : n;
      return normalized >= -1 && normalized <= 63 ? normalized : -1;
    });
  }

  const sc = raw.stageConfig;
  const stageConfig: StageConfig = {
    bgColorIndex:
      typeof sc?.bgColorIndex === 'number' && Number.isFinite(sc.bgColorIndex)
        ? Math.max(0, Math.min(63, Math.trunc(sc.bgColorIndex))) || 0
        : defaults.stageConfig.bgColorIndex,
    copperEnabled:
      typeof sc?.copperEnabled === 'boolean'
        ? sc.copperEnabled
        : defaults.stageConfig.copperEnabled,
    spriteSpeed:
      typeof sc?.spriteSpeed === 'number' && Number.isFinite(sc.spriteSpeed)
        ? Math.max(1, Math.min(10, Math.trunc(sc.spriteSpeed)))
        : defaults.stageConfig.spriteSpeed,
    bounceEnabled:
      typeof sc?.bounceEnabled === 'boolean'
        ? sc.bounceEnabled
        : defaults.stageConfig.bounceEnabled,
    ehbShadows:
      typeof sc?.ehbShadows === 'boolean' ? sc.ehbShadows : defaults.stageConfig.ehbShadows,
  };

  const trimmedTitle = typeof raw.title === 'string' ? clampUtf8Bytes(raw.title.trim(), 64) : '';
  const title = trimmedTitle.length > 0 ? trimmedTitle : defaults.title;

  const spriteLayers = sanitizeSavedLayers(raw.spriteLayers);
  const backdrop = sanitizeBackdrop(raw.backdrop);
  const sanitizedAssets = sanitizeProjectAssets(raw.assets);
  const assets = sanitizedAssets !== undefined ? sanitizedAssets : [];
  const projectConfig = sanitizeProjectConfig(raw.projectConfig);
  const blocklyWorkspaces = sanitizeBlocklyWorkspaces(raw.blocklyWorkspaces);
  const tilemaps = sanitizeTilemaps(raw.tilemaps);
  const colorCycles = sanitizeColorCycles(raw.colorCycles);

  const id =
    typeof raw.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(raw.id)
      ? raw.id
      : DEFAULT_CARTRIDGE_ID;

  return {
    id,
    title,
    spriteSize,
    spritePixels,
    ...(spriteLayers ? { spriteLayers } : {}),
    ...(backdrop ? { backdrop } : {}),
    assets,
    stageConfig,
    ...(projectConfig ? { projectConfig } : {}),
    ...(blocklyWorkspaces ? { blocklyWorkspaces } : {}),
    ...(tilemaps ? { tilemaps } : {}),
    ...(colorCycles && colorCycles.length > 0 ? { colorCycles } : {}),
    updatedAtMs: typeof raw.updatedAtMs === 'number' ? raw.updatedAtMs : Date.now(),
  };
}

export function sanitizeFullStoreSnapshot(
  raw: unknown,
  defaultStageConfig: StageConfig
): StoreCartridgeSnapshot | undefined {
  const base = sanitizeCartridgeSnapshot(raw, defaultStageConfig);
  if (!base || !raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const assets = deserializeProjectAssets(obj.assets);
  const projectConfig = sanitizeProjectConfig(obj.projectConfig);
  const blocklyWorkspaces = sanitizeBlocklyWorkspaces(obj.blocklyWorkspaces);
  const tilemaps = sanitizeTilemaps(obj.tilemaps);
  const colorCycles = sanitizeColorCycles(obj.colorCycles);
  const offloadedAssets =
    typeof obj.offloadedAssets === 'boolean' ? obj.offloadedAssets : undefined;

  return {
    ...base,
    ...(assets && assets.length > 0 ? { assets } : {}),
    ...(projectConfig ? { projectConfig } : {}),
    ...(blocklyWorkspaces ? { blocklyWorkspaces } : {}),
    ...(tilemaps ? { tilemaps } : {}),
    ...(colorCycles && colorCycles.length > 0 ? { colorCycles } : {}),
    ...(offloadedAssets !== undefined ? { offloadedAssets } : {}),
  };
}

export function buildStoreCartridgeSnapshot(
  cartridge: CraftCartridge,
  titleOverride?: string
): StoreCartridgeSnapshot {
  const cleanTitle = clampUtf8Bytes((titleOverride ?? cartridge.title).trim(), 64) || 'Community Disk';
  const cleanCart = sanitizeCartridge({ ...cartridge, title: cleanTitle });
  return {
    title: cleanTitle,
    spriteSize: cleanCart.spriteSize,
    spritePixels: cleanCart.spritePixels,
    stageConfig: cleanCart.stageConfig,
    ...(cleanCart.spriteLayers ? { spriteLayers: cleanCart.spriteLayers } : {}),
    ...(cleanCart.backdrop ? { backdrop: cleanCart.backdrop } : {}),
    ...(cleanCart.assets && cleanCart.assets.length > 0 ? { assets: cleanCart.assets } : {}),
    ...(cleanCart.projectConfig ? { projectConfig: cleanCart.projectConfig } : {}),
    ...(cleanCart.blocklyWorkspaces ? { blocklyWorkspaces: cleanCart.blocklyWorkspaces } : {}),
    ...(cleanCart.tilemaps ? { tilemaps: cleanCart.tilemaps } : {}),
    ...(cleanCart.colorCycles && cleanCart.colorCycles.length > 0
      ? { colorCycles: cleanCart.colorCycles }
      : {}),
  };
}

export class CraftStorageAdapter {
  loadLocalProfile(): DesktopProfileState {
    try {
      const raw = window.localStorage.getItem(LOCAL_PROFILE_KEY);
      if (!raw) {
        window.localStorage.setItem(LOCAL_PROFILE_SCHEMA_KEY, '2');
        return getDefaultProfile();
      }
      let parsed = sanitizeProfile(JSON.parse(raw) as Partial<DesktopProfileState>);
      const schemaVer = window.localStorage.getItem(LOCAL_PROFILE_SCHEMA_KEY);
      if (schemaVer !== '2') {
        const requiredCorePins = DEFAULT_PINNED_DESKTOP_IDS;
        const missingPins = requiredCorePins.filter(
          (id) => !parsed.pinnedDesktopIds.includes(id)
        );
        if (missingPins.length > 0) {
          parsed = sanitizeProfile({
            ...parsed,
            pinnedDesktopIds: [...parsed.pinnedDesktopIds, ...missingPins].slice(0, 48),
          });
          window.localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(parsed));
        }
        window.localStorage.setItem(LOCAL_PROFILE_SCHEMA_KEY, '2');
      }
      return parsed;
    } catch {
      return getDefaultProfile();
    }
  }

  saveLocalProfile(profile: DesktopProfileState): void {
    try {
      const clean = sanitizeProfile(profile);
      window.localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(clean));
    } catch (error) {
      console.warn('PULSAR localStorage profile save skipped:', error);
    }
  }

  loadLocalCartridge(): CraftCartridge {
    try {
      const raw = window.localStorage.getItem(LOCAL_CARTRIDGE_KEY);
      if (!raw) return getDefaultCartridge();
      return sanitizeCartridge(JSON.parse(raw) as Partial<CraftCartridge>);
    } catch {
      return getDefaultCartridge();
    }
  }

  saveLocalCartridge(cartridge: CraftCartridge, options?: { skipIdb?: boolean }): void {
    const clean = sanitizeCartridge(cartridge);
    if (!options?.skipIdb) {
      void pulsarIdbStore.saveProject(clean);
    }
    try {
      window.localStorage.setItem(LOCAL_CARTRIDGE_KEY, JSON.stringify(clean));
    } catch {
      // Active cartridge stays safely persisted inside IndexedDB even if 5MB localStorage is full.
    }
  }

  loadLocalProjects(): CraftCartridge[] {
    try {
      const raw = window.localStorage.getItem(LOCAL_PROJECTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const seen = new Set<string>();
          const list: CraftCartridge[] = [];
          for (const item of parsed) {
            if (!item || typeof item !== 'object') continue;
            const clean = sanitizeCartridge(item as Partial<CraftCartridge>);
            if (seen.has(clean.id)) continue;
            seen.add(clean.id);
            list.push(clean);
            if (list.length >= 32) break;
          }
          if (list.length > 0) return list;
        }
      }
      const fallback = this.loadLocalCartridge();
      try {
        window.localStorage.setItem(LOCAL_PROJECTS_KEY, JSON.stringify([fallback]));
        window.localStorage.setItem(LOCAL_ACTIVE_PROJECT_KEY, fallback.id);
      } catch {
        // ignore storage mirror error
      }
      return [fallback];
    } catch {
      return [this.loadLocalCartridge()];
    }
  }

  async hydrateLocalProjectsFromIdb(): Promise<CraftCartridge[]> {
    const lsProjects = this.loadLocalProjects();
    const idbRaw = await pulsarIdbStore.loadAllProjects();
    if (idbRaw.length === 0) {
      await pulsarIdbStore.saveProjects(lsProjects);
      return lsProjects;
    }

    const byId = new Map<string, CraftCartridge>();
    for (const p of lsProjects) {
      byId.set(p.id, p);
    }
    let hasNewerFromIdb = false;
    for (const rawItem of idbRaw) {
      const clean = sanitizeCartridge(rawItem);
      const existing = byId.get(clean.id);
      if (!existing || clean.updatedAtMs > existing.updatedAtMs) {
        byId.set(clean.id, clean);
        hasNewerFromIdb = true;
      }
    }
    const merged = Array.from(byId.values())
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      .slice(0, 32);

    if (!hasNewerFromIdb || merged.length > idbRaw.length) {
      await pulsarIdbStore.saveProjects(merged);
    }
    return merged;
  }

  saveLocalProjects(
    projects: CraftCartridge[],
    onStorageWarning?: (message: string) => void
  ): void {
    const seen = new Set<string>();
    const cleanList: CraftCartridge[] = [];
    for (const p of projects) {
      const clean = sanitizeCartridge(p);
      if (seen.has(clean.id)) continue;
      seen.add(clean.id);
      cleanList.push(clean);
      if (cleanList.length >= 32) break;
    }

    let localMirrorOk = false;
    try {
      window.localStorage.setItem(LOCAL_PROJECTS_KEY, JSON.stringify(cleanList));
      localMirrorOk = true;
    } catch {
      // localStorage >5MB quota reached — IndexedDB handles full multi-project persistence cleanly.
      try {
        window.localStorage.removeItem(LOCAL_PROJECTS_KEY);
      } catch {
        // ignore cleanup error
      }
    }

    void pulsarIdbStore.saveProjects(cleanList).then((idbOk) => {
      if (!idbOk && !localMirrorOk) {
        onStorageWarning?.(
          'Browser storage full: please export a .pulsar-backup.zip or remove unused projects.'
        );
      }
    });
  }

  async deleteLocalProjectFromIdb(projectId: string): Promise<void> {
    await pulsarIdbStore.deleteProject(projectId);
  }

  loadActiveProjectId(): string | null {
    try {
      const id = window.localStorage.getItem(LOCAL_ACTIVE_PROJECT_KEY);
      return id && /^[a-zA-Z0-9_-]{1,128}$/.test(id) ? id : null;
    } catch {
      return null;
    }
  }

  saveActiveProjectId(projectId: string): void {
    void pulsarIdbStore.saveActiveProjectId(projectId);
    try {
      window.localStorage.setItem(LOCAL_ACTIVE_PROJECT_KEY, projectId);
    } catch {
      // ignore storage errors
    }
  }

  loadLocalLibraryAssets(): LibraryAsset[] {
    try {
      const raw = window.localStorage.getItem(LOCAL_LIBRARY_ASSETS_KEY);
      if (!raw) return [];
      return sanitizeLibraryAssets(JSON.parse(raw), MAX_LIBRARY_ASSETS);
    } catch {
      return [];
    }
  }

  saveLocalLibraryAssets(assets: LibraryAsset[]): void {
    const clean = sanitizeLibraryAssets(assets, MAX_LIBRARY_ASSETS);
    void pulsarIdbStore.saveLibraryAssets(clean);
    try {
      window.localStorage.setItem(LOCAL_LIBRARY_ASSETS_KEY, JSON.stringify(clean));
    } catch {
      // IndexedDB preserves full library assets even if 5MB localStorage quota is exceeded.
      try {
        window.localStorage.removeItem(LOCAL_LIBRARY_ASSETS_KEY);
      } catch {
        // ignore cleanup error
      }
    }
  }

  async hydrateLocalLibraryAssetsFromIdb(): Promise<LibraryAsset[]> {
    const lsAssets = this.loadLocalLibraryAssets();
    const idbRaw = await pulsarIdbStore.loadAllLibraryAssets();
    if (idbRaw.length === 0) {
      if (lsAssets.length > 0) {
        await pulsarIdbStore.saveLibraryAssets(lsAssets);
      }
      return lsAssets;
    }
    const byId = new Map<string, LibraryAsset>();
    for (const a of lsAssets) {
      byId.set(a.id, a);
    }
    let hasDiff = false;
    for (const rawItem of idbRaw) {
      const clean = sanitizeLibraryAsset(rawItem);
      if (!clean) continue;
      const existing = byId.get(clean.id);
      if (!existing || clean.updatedAtMs > existing.updatedAtMs) {
        byId.set(clean.id, clean);
        hasDiff = true;
      }
    }
    const merged = Array.from(byId.values())
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      .slice(0, MAX_LIBRARY_ASSETS);
    if (!hasDiff || merged.length > idbRaw.length) {
      await pulsarIdbStore.saveLibraryAssets(merged);
    }
    return merged;
  }

  clearLocalCache(): void {
    try {
      window.localStorage.removeItem(LOCAL_PROFILE_KEY);
      window.localStorage.removeItem(LOCAL_CARTRIDGE_KEY);
      window.localStorage.removeItem(LOCAL_PROJECTS_KEY);
      window.localStorage.removeItem(LOCAL_ACTIVE_PROJECT_KEY);
      window.localStorage.removeItem(LOCAL_LIBRARY_ASSETS_KEY);
    } catch {
      // ignore storage errors
    }
    void pulsarIdbStore.saveLibraryAssets([]);
  }
}

export const storageAdapter = new CraftStorageAdapter();
