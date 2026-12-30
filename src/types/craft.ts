import type { SfxSynthParams } from '../lib/sfxSynth';
import type { GameGenreId } from '../lib/gameGenres';
import type { ColorCycleDirection, ColorCycleRange } from '../lib/ehbColorCycle';

export type { ColorCycleDirection, ColorCycleRange };

export type CraftTheme =
  | 'light-neumorph'
  | 'retro-beige'
  | 'dark-neumorph'
  | 'hybrid-dark'
  | 'hybrid-cream'
  | 'hybrid-sage'
  | 'graphite-dark'
  | 'windows-bright'
  | 'nord-frost';

export type WallpaperId =
  | 'dots-soft'
  | 'copper-bars'
  | 'pixel-grid'
  | 'workbench-blue'
  | 'retroarch-waves'
  | 'parallax-stars'
  | 'pulsar-horizon'
  | 'synthwave-horizon'
  | 'color-orbs'
  | 'hex-circuit'
  | 'warp-cubes'
  | 'dither-clouds'
  | 'matrix-rain'
  | 'orbit-rings'
  | 'radar-sweep'
  | 'custom-image';

export type ParallaxStarDirection = 'horizontal' | 'warp';

export type CoreAppId =
  | 'craft-system'
  | 'craft-drive'
  | 'craft-project'
  | 'craft-stage'
  | 'craft-map'
  | 'craft-paint'
  | 'craft-hitbox'
  | 'craft-assets'
  | 'craft-store'
  | 'craft-publish'
  | 'craft-bbs'
  | 'craft-blocks'
  | 'craft-sound'
  | 'craft-sfx'
  | 'craft-wave'
  | 'craft-fonts'
  | 'craft-text'
  | 'craft-monitor'
  | 'craft-help'
  | 'desktop-prefs'
  | 'craft-trash';

export type StoreToolId = string;

export type AppId = CoreAppId | StoreToolId;

export interface ShortcutPosition {
  x: number;
  y: number;
}

export interface DesktopShortcut {
  id: AppId;
  label: string;
  subtitle: string;
  iconKey: string;
  isStoreTool?: boolean;
  isProjectDisk?: boolean;
  cartridgeColor?: CartridgeShellColor;
  coverDataUrl?: string;
}

export type WindowTransitionKind = 'open' | 'restore' | 'minimize' | 'close';
export type WindowDisplayMode = 'editor' | 'console';

export interface WindowState {
  id: AppId;
  title: string;
  windowMode: WindowDisplayMode;
  x: number;
  y: number;
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  isOpen: boolean;
  isMinimized: boolean;
  isMaximized: boolean;
  restoreRect?: { x: number; y: number; width: number; height: number };
  zIndex: number;
  lastAction?: WindowTransitionKind;
}

export interface StageConfig {
  bgColorIndex: number;
  copperEnabled: boolean;
  spriteSpeed: number;
  bounceEnabled: boolean;
  ehbShadows: boolean;
}

export interface SavedPaintLayer {
  id: string;
  name: string;
  visible: boolean;
  /** Compact Run-Length Encoded EHB-64 pixel stream ("value:count,...") */
  pixelsRle: string;
}

export interface CartridgeBackdrop {
  width: number;
  height: number;
  layers: SavedPaintLayer[];
}

export const VICO_MAX_DISPLAY_W = 640;
export const VICO_MAX_DISPLAY_H = 360;
export const VICO_MAX_COLORS = 64;
export const VICO_CHIP_RAM_BYTES = 512 * 1024;
export const VICO_AUDIO_CHANNELS = 4;

export const VALID_SPRITE_SIZES = [4, 8, 16, 32, 64, 128] as const;
export type SpriteSize = (typeof VALID_SPRITE_SIZES)[number];

export function isValidSpriteSize(val: unknown): val is SpriteSize {
  return typeof val === 'number' && (VALID_SPRITE_SIZES as readonly number[]).includes(val);
}

export function normalizeSpriteSize(val: unknown, fallback: SpriteSize = 16): SpriteSize {
  if (isValidSpriteSize(val)) return val;
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    if (val <= 4) return 4;
    if (val <= 8) return 8;
    if (val <= 16) return 16;
    if (val <= 32) return 32;
    if (val <= 64) return 64;
    return 128;
  }
  return fallback;
}

export interface StoreCartridgeSnapshot {
  title: string;
  spriteSize: SpriteSize;
  spritePixels: number[];
  spriteLayers?: SavedPaintLayer[];
  backdrop?: CartridgeBackdrop;
  assets?: ProjectAsset[];
  projectConfig?: CartridgeProjectConfig;
  blocklyWorkspaces?: Record<string, string>;
  tilemaps?: Record<string, SceneTilemap>;
  colorCycles?: ColorCycleRange[];
  stageConfig: StageConfig;
  offloadedAssets?: boolean;
}

export type ProjectAssetKind =
  | 'sprite'
  | 'tile'
  | 'backdrop'
  | 'sfx'
  | 'music'
  | 'font'
  | 'code'
  | 'text'
  | 'sample';

export type ProjectAssetSfxKind =
  | 'jump'
  | 'coin'
  | 'laser'
  | 'explosion'
  | 'powerup'
  | 'bounce';

export type ProjectAssetWaveform = 'square' | 'triangle' | 'sawtooth' | 'noise';

export const MAX_SPRITE_FRAMES = 48;
export const MAX_SPRITE_ANIM_STATES = 16;

export interface SpriteAnimClip {
  /** Stable identifier/slug (e.g. 'idle', 'walk', 'attack', 'hit', 'death') */
  id: string;
  /** Display name shown in Paint & Blocks (e.g. 'Idle', 'Walk', 'Attack', 'Hit', 'Death') */
  name: string;
  /** Inclusive 0-based start index in `ProjectAsset.frames` */
  startFrame: number;
  /** Inclusive 0-based end index in `ProjectAsset.frames` */
  endFrame: number;
  /** Playback speed in FPS for this state (1..30) */
  fps: number;
  /** Whether playback loops (true for Idle/Walk, false for Attack/Hit/Death) */
  loop: boolean;
}

export interface PixelHitbox {
  /** Top-left X offset in pixels relative to the sprite or 16x16 tile */
  x: number;
  /** Top-left Y offset in pixels relative to the sprite or 16x16 tile */
  y: number;
  /** Hitbox width in pixels */
  w: number;
  /** Hitbox height in pixels */
  h: number;
}

export interface PixelPoint {
  /** X coordinate in pixels relative to sprite top-left (e.g. weapon muzzle / spawn anchor) */
  x: number;
  /** Y coordinate in pixels relative to sprite top-left */
  y: number;
}

export interface ProjectAsset {
  id: string;
  kind: ProjectAssetKind;
  name: string;
  updatedAtMs: number;
  width?: number;
  height?: number;
  layers?: SavedPaintLayer[];
  /** Multi-frame sprite animation (each entry is a layer stack for one frame). */
  frames?: SavedPaintLayer[][];
  /** Default playback speed in frames per second for animated sprites. */
  animFps?: number;
  /** Named animation states/clips referencing slices of `frames` (e.g. Idle, Walk, Attack, Hit, Death). */
  animStates?: SpriteAnimClip[];
  /** Optional custom pixel collision hitbox for a sprite or single 16x16 tile. */
  hitbox?: PixelHitbox;
  /** Optional per-tile custom 16x16 hitboxes for a multi-tile tile sheet, keyed by tile index. */
  tileHitboxes?: Record<number, PixelHitbox>;
  /** Optional muzzle/spawn anchor point in sprite pixels (used for lasers, bullets & particle bursts). */
  anchor?: PixelPoint;
  /** Built-in slot ('jump' | 'coin' | ...) or any custom slot slug (e.g. 'whistle', 'kick'). */
  sfxKind?: string;
  sfxParams?: SfxSynthParams;
  audioDataUrl?: string;
  imageDataUrl?: string;
  bpm?: number;
  patternRows?: string[];
  fontText?: string;
  fontColorIndex?: number;
  /** Bitmap font cell width (default 8, 4..16). */
  fontGlyphW?: number;
  /** Bitmap font cell height (default 8, 4..16). */
  fontGlyphH?: number;
  /** Custom bitmap font glyph bitstrings ('0'/'1' of length fontGlyphW * fontGlyphH) keyed by single char. */
  fontGlyphs?: Record<string, string>;
  /** Whether to render EHB 50% Halfbrite drop shadow on this bitmap font. */
  fontShadow?: boolean;
  textBody?: string;
  /** Serialized Blockly workspace JSON for reusable code snippets */
  blocklyJson?: string;
  stageConfig?: StageConfig;
  sampleWaveform?: ProjectAssetWaveform;
  sampleFreq?: number;
  sampleDurationMs?: number;
}

export const MAX_USER_FOLDERS = 64;
export const MAX_SHORTCUT_POSITIONS = 96;
export const MAX_LIBRARY_ASSETS = 200;

export interface LibraryAsset extends ProjectAsset {
  /** Target DesktopFolder ID (omit or empty string for unfiled global library root) */
  folderId?: string;
}

export interface SceneParallaxLayer {
  /** Backdrop ProjectAsset ID */
  assetId: string;
  /** Horizontal parallax scroll factor in percent (0 = fixed, 50 = half speed, 100 = world speed) */
  parallaxX: number;
  /** Vertical parallax scroll factor in percent (0 = fixed, 50 = half speed, 100 = world speed) */
  parallaxY: number;
  /** Optional continuous horizontal auto-drift speed in pixels per second (e.g. drifting clouds) */
  driftX?: number;
}

export interface CartridgeSceneEntry {
  id: string;
  name: string;
  bgColorIndex: number;
  backdropAssetId?: string;
  /** Horizontal backdrop parallax scroll factor in percent (0 = fixed, 50 = half speed, 100 = world speed) */
  parallaxX?: number;
  /** Vertical backdrop parallax scroll factor in percent (0 = fixed, 50 = half speed, 100 = world speed) */
  parallaxY?: number;
  /** Optional multi-layer parallax stack drawn back-to-front (up to 4 layers) */
  parallaxLayers?: SceneParallaxLayer[];
}

export type CartridgeShellColor = 'amber' | 'ruby' | 'cobalt' | 'teal' | 'emerald' | 'violet';

export interface CartridgeColorOption {
  id: CartridgeShellColor;
  label: string;
  swatch: string;
  border: string;
}

export const CARTRIDGE_COLOR_OPTIONS: CartridgeColorOption[] = [
  { id: 'amber', label: 'Amber', swatch: '#D97724', border: '#75380A' },
  { id: 'ruby', label: 'Ruby', swatch: '#C8374B', border: '#691321' },
  { id: 'cobalt', label: 'Cobalt', swatch: '#2362B8', border: '#14386E' },
  { id: 'teal', label: 'Teal', swatch: '#1B8AA0', border: '#0B4350' },
  { id: 'emerald', label: 'Emerald', swatch: '#19946B', border: '#0B4B36' },
  { id: 'violet', label: 'Violet', swatch: '#7C4CD6', border: '#3B1E75' },
];

export const VALID_CARTRIDGE_COLORS: readonly CartridgeShellColor[] = [
  'amber',
  'ruby',
  'cobalt',
  'teal',
  'emerald',
  'violet',
];

export interface CartridgeProjectConfig {
  stageWidth: number;
  stageHeight: number;
  stageGrid: boolean;
  coderName: string;
  version: string;
  credits: string;
  description: string;
  cartridgeColor?: CartridgeShellColor;
  iconDataUrl?: string;
  iconSpriteAssetId?: string;
  scenes: CartridgeSceneEntry[];
  activeSceneId: string;
  startSceneId: string;
}

export interface SceneObjectPlacement {
  id: string;
  /** Runtime actor name (unique per scene, e.g. "player", "coin1", "goal") */
  name: string;
  /** Sprite ProjectAsset ID */
  assetId: string;
  /** World X center coordinate in pixels */
  x: number;
  /** World Y center coordinate in pixels */
  y: number;
  /** Optional collision/group tag (e.g. "coin", "enemy", "goal") */
  tag?: string;
  /** Optional actor render size override in pixels */
  size?: number;
  /** Optional automatic patrol destination X coordinate in pixels */
  patrolToX?: number;
  /** Optional automatic patrol destination Y coordinate in pixels */
  patrolToY?: number;
  /** Optional automatic patrol speed in pixels/second */
  patrolSpeed?: number;
}

export type SceneTriggerZoneKind = 'broadcast' | 'checkpoint' | 'camera_lock';

export interface SceneTriggerZone {
  id: string;
  /** Unique human label (e.g. "boss_arena", "checkpoint_1", "secret_room") */
  name: string;
  /** Trigger behavior when player enters the zone */
  kind: SceneTriggerZoneKind;
  /** Top-left world X in pixels */
  x: number;
  /** Top-left world Y in pixels */
  y: number;
  /** Zone width in pixels */
  w: number;
  /** Zone height in pixels */
  h: number;
  /** Optional broadcast message sent on player enter (defaults to `name` for broadcast zones) */
  message?: string;
  /** Fire only once per run (resets on Stage restart) */
  once?: boolean;
}

export interface SceneTilemap {
  tileSize: 16;
  cols: number;
  rows: number;
  /** Ordered ProjectAsset sprite/tile IDs referenced by 1-based tilesRle/fgTilesRle indices (<= 128) */
  palette: string[];
  /** Compact RLE stream ("val:count,...") where 0 = empty, 1..palette.length = background tile */
  tilesRle: string;
  /** Optional foreground tile layer drawn above actors (e.g. pipes, pillars, foliage) */
  fgTilesRle?: string;
  /** Compact RLE stream ("val:count,...") where 0 = walkable, 1 = solid wall, 2 = water, 3 = hazard, 4 = one-way platform */
  solidRle: string;
  /** Visually placed scene objects/spawns auto-instantiated on scene start/enter */
  objects?: SceneObjectPlacement[];
  /** Invisible trigger zones for broadcasts, checkpoints, and camera lock bounds */
  triggers?: SceneTriggerZone[];
}

export interface CraftCartridge {
  id: string;
  title: string;
  spriteSize: SpriteSize;
  spritePixels: number[];
  spriteLayers?: SavedPaintLayer[];
  backdrop?: CartridgeBackdrop;
  assets?: ProjectAsset[];
  projectConfig?: CartridgeProjectConfig;
  blocklyWorkspaces?: Record<string, string>;
  tilemaps?: Record<string, SceneTilemap>;
  colorCycles?: ColorCycleRange[];
  stageConfig: StageConfig;
  updatedAtMs: number;
}

export type FolderColor = 'blue' | 'red' | 'green' | 'yellow' | 'violet';

export interface FolderColorPalette {
  id: FolderColor;
  label: string;
  strip: string;
  handle: string;
  swatch: string;
  titleIcon: string;
  dropFill: string;
}

export const FOLDER_COLOR_OPTIONS: FolderColorPalette[] = [
  {
    id: 'blue',
    label: 'Blue',
    strip: '#0B6AA2',
    handle: '#0B6AA2',
    swatch: '#0EA5E9',
    titleIcon: '#7DD3FC',
    dropFill: '#F0F9FF',
  },
  {
    id: 'red',
    label: 'Red',
    strip: '#D9264B',
    handle: '#B81D3D',
    swatch: '#F43F5E',
    titleIcon: '#FDA4AF',
    dropFill: '#FFF1F2',
  },
  {
    id: 'green',
    label: 'Green',
    strip: '#059669',
    handle: '#047857',
    swatch: '#10B981',
    titleIcon: '#6EE7B7',
    dropFill: '#ECFDF5',
  },
  {
    id: 'yellow',
    label: 'Yellow',
    strip: '#D9820B',
    handle: '#B46909',
    swatch: '#F59E0B',
    titleIcon: '#FCD34D',
    dropFill: '#FFFBEB',
  },
  {
    id: 'violet',
    label: 'Violet',
    strip: '#7C3AED',
    handle: '#6D28D9',
    swatch: '#8B5CF6',
    titleIcon: '#C4B5FD',
    dropFill: '#F5F3FF',
  },
];

export function getFolderColorPalette(color?: FolderColor): FolderColorPalette {
  return FOLDER_COLOR_OPTIONS.find((opt) => opt.id === color) ?? FOLDER_COLOR_OPTIONS[0];
}

export const DESKTOP_ASSET_FOLDER_ID = '__desktop__';

export interface OsClipboardItem {
  mode: 'cut' | 'copy';
  kind: 'library-asset' | 'folder' | 'project' | 'app';
  id: string;
  sourceFolderId?: string;
  label: string;
}

export type ExplorerPath =
  | '/'
  | '/system'
  | '/system/tools'
  | '/cartridges'
  | '/dh0'
  | '/trash'
  | '/desktop'
  | `/folders/${string}`;

export interface DesktopFolder {
  id: string;
  name: string;
  itemIds: string[];
  color?: FolderColor;
  parentPath?: ExplorerPath;
}

export interface TrashedItem {
  id: string;
  kind: 'cartridge' | 'folder';
  itemId: string;
  label: string;
  iconKey?: string;
  folderColor?: FolderColor;
  folderItemIds?: string[];
  originalParentPath?: ExplorerPath;
  wasInstalled?: boolean;
  wasPinned?: boolean;
  deletedAtMs: number;
}

export type UiFontId = 'crisp' | 'tech' | 'pixel';

export interface DesktopProfileState {
  theme: CraftTheme;
  uiFont?: UiFontId;
  wallpaper: WallpaperId;
  customWallpaperUrl?: string;
  customWallpaperFit?: 'cover' | 'contain' | 'tile';
  customWallpaperPixelated?: boolean;
  customWallpaperPixelWidth?: number;
  gridSnap: boolean;
  soundEnabled: boolean;
  confirmAssetOverwrite?: boolean;
  installedToolIds: string[];
  pinnedDesktopIds: string[];
  shortcutPositions: Record<string, ShortcutPosition>;
  folders: DesktopFolder[];
  cartridgeColors?: Record<string, CartridgeShellColor>;
  trashedItems: TrashedItem[];
  deletedCartridgeIds: string[];
}

export const CORE_PROTECTED_APP_IDS: ReadonlySet<string> = new Set<string>([
  'craft-system',
  'craft-drive',
  'craft-project',
  'craft-stage',
  'craft-map',
  'craft-paint',
  'craft-hitbox',
  'craft-assets',
  'craft-store',
  'craft-publish',
  'craft-bbs',
  'craft-blocks',
  'craft-sound',
  'craft-sfx',
  'craft-wave',
  'craft-fonts',
  'craft-text',
  'craft-monitor',
  'craft-help',
  'desktop-prefs',
  'craft-trash',
]);

export function isProtectedSystemApp(id: string): boolean {
  return CORE_PROTECTED_APP_IDS.has(id);
}

export const STANDARD_TOOL_IDS: CoreAppId[] = [
  'craft-project',
  'craft-stage',
  'craft-map',
  'craft-paint',
  'craft-hitbox',
  'craft-assets',
  'craft-blocks',
  'craft-sound',
  'craft-sfx',
  'craft-wave',
  'craft-fonts',
  'craft-text',
  'craft-monitor',
  'craft-store',
  'craft-publish',
  'craft-bbs',
  'craft-help',
];

export const DEFAULT_PINNED_DESKTOP_IDS: string[] = [
  'craft-system',
  'craft-project',
  'craft-stage',
  'craft-map',
  'craft-paint',
  'craft-assets',
  'craft-blocks',
  'craft-sound',
];

export type StoreItemCategory =
  | 'game'
  | 'tool'
  | 'shader'
  | 'sprite'
  | 'tile'
  | 'backdrop'
  | 'music'
  | 'sfx'
  | 'code'
  | 'font'
  | 'audio';

export interface StoreAssetMeta {
  width?: number;
  height?: number;
  frameCount?: number;
  layerCount?: number;
  bpm?: number;
  sfxKind?: string;
  hasAnimStates?: boolean;
  isMod?: boolean;
}

export interface StoreCatalogItem {
  id: string;
  title: string;
  shortcutLabel: string;
  authorName: string;
  description: string;
  category: StoreItemCategory;
  itemKind?: 'cartridge' | 'asset';
  assetKind?: ProjectAssetKind;
  assetMeta?: StoreAssetMeta;
  assetPayload?: ProjectAsset;
  iconKey: string;
  installs: number;
  rating?: number;
  ratingCount?: number;
  tagline?: string;
  bannerTheme?: 'boing' | 'copper' | 'starfield' | 'knight' | 'palette' | 'audio';
  featured?: boolean;
  arcade?: boolean;
  genres?: GameGenreId[];
  isCommunity?: boolean;
  authorId?: string;
  authorUid?: string;
  source?: 'curated' | 'github' | 'cloud';
  tags?: string[];
  version?: string;
  updatedAt?: string;
  diskUrl?: string;
  coverDataUrl?: string;
  /** Custom 3.5" floppy disk sticker artwork (from Project Properties iconDataUrl / iconSpriteAssetId). */
  diskCoverUrl?: string;
  ownerLogin?: string;
  cartridgeColor?: CartridgeShellColor;
  cartridgeSnapshot?: StoreCartridgeSnapshot;
}

export const CORE_SHORTCUTS: DesktopShortcut[] = [
  { id: 'craft-system', label: 'Explorer', subtitle: 'Files & Disks', iconKey: 'system' },
  { id: 'craft-drive', label: 'DH0:', subtitle: 'Local Hard Disk', iconKey: 'drive' },
  { id: 'craft-project', label: 'Project', subtitle: 'Properties & Info', iconKey: 'project' },
  { id: 'craft-stage', label: 'Stage', subtitle: 'Live Stage', iconKey: 'stage' },
  { id: 'craft-map', label: 'Map', subtitle: 'Tile & Map Editor', iconKey: 'map' },
  { id: 'craft-paint', label: 'Paint', subtitle: 'Sprites & Tilesets', iconKey: 'paint' },
  { id: 'craft-hitbox', label: 'Hitbox', subtitle: 'Sprite & Tile Bounds', iconKey: 'hitbox' },
  { id: 'craft-assets', label: 'Assets', subtitle: 'Project Bin', iconKey: 'assets' },
  { id: 'craft-blocks', label: 'Blocks', subtitle: 'Visual Scripts', iconKey: 'blocks' },
  { id: 'craft-sound', label: 'Music', subtitle: '4-Ch Tracker', iconKey: 'sound' },
  { id: 'craft-sfx', label: 'SFX', subtitle: 'SFX Generator', iconKey: 'sfx' },
  { id: 'craft-wave', label: 'Wave', subtitle: 'Wave Editor', iconKey: 'wave' },
  { id: 'craft-fonts', label: 'Fonts', subtitle: 'Bitmap Fonts', iconKey: 'font' },
  { id: 'craft-text', label: 'Notes', subtitle: 'Project Text', iconKey: 'text' },
  { id: 'craft-monitor', label: 'Monitor', subtitle: 'FPS & Memory', iconKey: 'monitor' },
  { id: 'craft-store', label: 'Store', subtitle: 'Disk Hub', iconKey: 'store' },
  { id: 'craft-publish', label: 'Publish', subtitle: 'Share to Store', iconKey: 'publish' },
  { id: 'craft-bbs', label: 'BBS', subtitle: 'Forum & Chat', iconKey: 'bbs' },
  { id: 'craft-help', label: 'Help', subtitle: 'Manual & Index', iconKey: 'help' },
  { id: 'desktop-prefs', label: 'Preferences', subtitle: 'OS Settings', iconKey: 'prefs' },
];

export const CURATED_STORE_ITEMS: StoreCatalogItem[] = [];

export const THEME_OPTIONS: {
  id: CraftTheme;
  label: string;
  subtitle: string;
  swatches: [string, string, string, string];
}[] = [
  {
    id: 'dark-neumorph',
    label: 'Dark Obsidian',
    subtitle: 'Carbon Chassis · Cyber Cyan',
    swatches: ['#10151E', '#232C3D', '#1C6EC7', '#53B0FF'],
  },
  {
    id: 'retro-beige',
    label: "Retro Beige '87",
    subtitle: 'Putty Chassis · Signal Orange',
    swatches: ['#A99F89', '#DFD7C4', '#2052A8', '#D95D11'],
  },
  {
    id: 'light-neumorph',
    label: 'Pixel Slate',
    subtitle: 'Cool Steel · Cobalt Blue',
    swatches: ['#7F90A6', '#C8D2DE', '#1F4F8A', '#0B60A4'],
  },
  {
    id: 'hybrid-dark',
    label: 'Slab Dark',
    subtitle: 'Amiga Ribs · Warm Charcoal',
    swatches: ['#161614', '#262522', '#F5D76E', '#F28B82'],
  },
  {
    id: 'hybrid-cream',
    label: 'Slab Cream',
    subtitle: 'Amiga Ribs · Warm Linen',
    swatches: ['#EFE5CA', '#FAF6EC', '#F7D969', '#7CE0B8'],
  },
  {
    id: 'hybrid-sage',
    label: 'Slab Sage',
    subtitle: 'Amiga Ribs · Matcha Linen',
    swatches: ['#CAD6C4', '#F1F5EC', '#2F6B4F', '#B7E4A8'],
  },
  {
    id: 'graphite-dark',
    label: 'Graphite Steel',
    subtitle: 'Mid-Dark Slate · Sky Blue',
    swatches: ['#1E242E', '#28313E', '#0284C7', '#38BDF8'],
  },
  {
    id: 'windows-bright',
    label: 'Classic Bright',
    subtitle: 'Light Window · Cobalt Blue',
    swatches: ['#F3F4F6', '#FFFFFF', '#0067C0', '#2B88D8'],
  },
  {
    id: 'nord-frost',
    label: 'Arctic Frost',
    subtitle: 'Twilight Slate · Frost Cyan',
    swatches: ['#2E3440', '#3B4252', '#5E81AC', '#88C0D0'],
  },
];

export const WALLPAPER_OPTIONS: { id: WallpaperId; label: string; description: string }[] = [
  { id: 'pixel-grid', label: 'Sprite Grid 24px', description: 'Crisp architectural pixel grid lines' },
  { id: 'dots-soft', label: '16px Dot Matrix', description: 'Classic drafting pixel matrix' },
  { id: 'workbench-blue', label: 'Workbench Dither', description: 'Authentic 16-bit checkerboard weave' },
  { id: 'copper-bars', label: 'Copper Raster', description: 'Stepped horizontal copper bands' },
  { id: 'retroarch-waves', label: 'Copper Waves', description: 'Stepped pixel ribbon scanwaves' },
  { id: 'parallax-stars', label: 'Deep Space Stars', description: 'Multi-layer pixel starfield backdrop' },
  { id: 'pulsar-horizon', label: 'Pulsar Horizon', description: 'Pulsing star, polar jets & white grid' },
  { id: 'synthwave-horizon', label: 'Raster Horizon', description: 'Scanline sun & scrolling pixel grid' },
  { id: 'color-orbs', label: 'Parallax Grids', description: 'Depth-faded square grids drifting smoothly' },
  { id: 'hex-circuit', label: 'PCB Pixel Traces', description: 'Circuit traces & stepped data packets' },
  { id: 'warp-cubes', label: 'Vector Polyhedra', description: 'Bresenham wireframe cubes & octahedra' },
  { id: 'dither-clouds', label: 'Dither Sky', description: 'Bayer-dithered twilight drifting clouds' },
  { id: 'matrix-rain', label: 'Bit Stream', description: 'Vertical cascading pixel data rain' },
  { id: 'orbit-rings', label: 'Orbital Rings', description: 'Concentric planetary rings & moons' },
  { id: 'radar-sweep', label: 'Sonar Scope', description: 'Rotating phosphor radar sweep & blips' },
  { id: 'custom-image', label: 'Custom Image', description: 'Upload or pick from ASSETS > Wallpaper' },
];
