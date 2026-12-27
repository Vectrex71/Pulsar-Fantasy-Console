import { resolveProjectDiskCoverUrl } from '../../../lib/diskCoverPreview';
import { sanitizeCoverDataUrl } from '../../../lib/githubStore';
import { compositeBackdropToCanvas } from '../../../lib/layerCodec';
import type {
  ProjectAsset,
  StoreCatalogItem,
  StoreItemCategory,
} from '../../../types/craft';

export const CATEGORY_LABELS: Record<StoreCatalogItem['category'], string> = {
  game: 'Games',
  tool: 'Tools',
  shader: 'Shaders',
  sprite: 'Sprites',
  tile: 'Tiles',
  backdrop: 'Backdrops',
  music: 'Music',
  sfx: 'SFX',
  code: 'Code',
  font: 'Fonts',
  audio: 'Audio',
};

export const ASSET_CATEGORY_IDS = [
  'sprite',
  'tile',
  'backdrop',
  'music',
  'sfx',
  'code',
  'font',
] as const;

export function isAssetCategoryId(
  cat: string
): cat is (typeof ASSET_CATEGORY_IDS)[number] {
  return (ASSET_CATEGORY_IDS as readonly string[]).includes(cat);
}

export const ASSET_KIND_LABELS: Record<ProjectAsset['kind'], string> = {
  sprite: 'Sprite',
  tile: 'Tile',
  backdrop: 'Backdrop / Parallax',
  music: 'Music',
  sfx: 'Sound FX',
  font: 'Bitmap Font',
  code: 'Code (Blockly)',
  text: 'Notes',
  sample: 'Wave Sample',
};

export const GAME_PRESET_TAGS = [
  '60 FPS',
  'EHB-64',
  'Single Player',
  '2 Players',
  'Boss Fight',
  'High Score',
  'Touch Controls',
  'Controller',
] as const;

export const TOOL_PRESET_TAGS = ['EHB-64', 'Editor', 'Utility', 'Workflow'] as const;

export const SHADER_PRESET_TAGS = ['60 FPS', 'EHB-64', 'Copper FX', 'CRT', 'Post FX'] as const;

export const ASSET_PRESET_TAGS: Record<ProjectAsset['kind'], readonly string[]> = {
  sprite: ['EHB-64', 'Animated', 'Character', 'Enemy', 'Item'],
  tile: ['EHB-64', 'Tileset', 'Autotile'],
  backdrop: ['EHB-64', 'Parallax', 'Sky'],
  music: ['Chiptune', 'MOD', 'Loop'],
  sfx: ['SFX', 'Retro'],
  sample: ['SFX', 'Retro'],
  code: ['Blockly', 'Snippet'],
  font: ['Bitmap Font', 'Pixel'],
  text: ['Bitmap Font', 'Pixel'],
};

export function getPresetTagsForSubmission(
  subMode: 'cartridge' | 'asset',
  subCategory: StoreItemCategory,
  assetKind?: ProjectAsset['kind']
): readonly string[] {
  if (subMode === 'asset') {
    return ASSET_PRESET_TAGS[assetKind ?? 'sprite'] ?? ['EHB-64'];
  }
  if (subCategory === 'tool') return TOOL_PRESET_TAGS;
  if (subCategory === 'shader') return SHADER_PRESET_TAGS;
  return GAME_PRESET_TAGS;
}

export function getDefaultTagsForSubmission(
  subMode: 'cartridge' | 'asset',
  subCategory: StoreItemCategory,
  asset?: ProjectAsset
): string[] {
  if (subMode === 'asset' && asset) {
    return assetDefaultTags(asset);
  }
  if (subCategory === 'tool') return ['EHB-64', 'Utility'];
  if (subCategory === 'shader') return ['60 FPS', 'EHB-64', 'Copper FX'];
  return ['60 FPS', 'EHB-64'];
}

export function deriveSubmissionIconKey(
  subMode: 'cartridge' | 'asset',
  subCategory: StoreItemCategory,
  assetKind?: ProjectAsset['kind']
): string {
  if (subMode === 'asset' && assetKind) {
    return assetDefaultIcon(assetKind);
  }
  if (subCategory === 'shader') return 'copper';
  if (subCategory === 'tool') return 'tool';
  return 'arcade';
}

export function downscaleToCoverDataUrl(
  source: HTMLCanvasElement | HTMLImageElement,
  srcW: number,
  srcH: number
): string | undefined {
  if (srcW <= 0 || srcH <= 0) return undefined;
  const maxW = 320;
  const maxH = 180;
  const scale = Math.min(1, maxW / srcW, maxH / srcH);
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0, outW, outH);
  const jpeg = canvas.toDataURL('image/jpeg', 0.78);
  return sanitizeCoverDataUrl(jpeg);
}

export function renderAssetCoverDataUrl(asset: ProjectAsset): string | undefined {
  if (!asset.layers || asset.layers.length === 0) return undefined;
  const w = Math.max(1, Math.min(640, asset.width ?? (asset.kind === 'backdrop' ? 320 : 16)));
  const h = Math.max(1, Math.min(360, asset.height ?? (asset.kind === 'backdrop' ? 180 : 16)));
  const src = compositeBackdropToCanvas({ width: w, height: h, layers: asset.layers });
  if (!src) return undefined;
  const targetW = asset.kind === 'backdrop' ? 320 : 128;
  const targetH = asset.kind === 'backdrop' ? 180 : 128;
  const scale = Math.max(1, Math.min(targetW / src.width, targetH / src.height));
  const outW = Math.max(1, Math.min(320, Math.round(src.width * scale)));
  const outH = Math.max(1, Math.min(180, Math.round(src.height * scale)));
  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const outCtx = out.getContext('2d');
  if (!outCtx) return undefined;
  outCtx.fillStyle = '#090D16';
  outCtx.fillRect(0, 0, outW, outH);
  outCtx.imageSmoothingEnabled = false;
  outCtx.drawImage(src, 0, 0, outW, outH);
  return sanitizeCoverDataUrl(out.toDataURL('image/png'));
}

export function assetDefaultIcon(kind: ProjectAsset['kind']): string {
  switch (kind) {
    case 'sprite':
      return 'sprite';
    case 'tile':
      return 'tile';
    case 'backdrop':
      return 'backdrop';
    case 'music':
      return 'sound';
    case 'sfx':
    case 'sample':
      return 'sfx';
    case 'code':
      return 'blocks';
    case 'font':
    case 'text':
      return 'font';
    default:
      return 'tool';
  }
}

export function assetDefaultTags(asset: ProjectAsset): string[] {
  const allowed = ASSET_PRESET_TAGS[asset.kind] ?? ['EHB-64'];
  const tags: string[] = [];
  if (asset.kind === 'sprite') {
    tags.push('EHB-64');
    if ((asset.frames?.length ?? 0) > 1 || (asset.animStates?.length ?? 0) > 0) {
      tags.push('Animated');
    }
  } else if (asset.kind === 'tile') {
    tags.push('EHB-64', 'Tileset');
  } else if (asset.kind === 'backdrop') {
    tags.push('EHB-64');
    if ((asset.layers?.length ?? 0) > 1) tags.push('Parallax');
  } else if (asset.kind === 'music') {
    tags.push(asset.audioDataUrl ? 'MOD' : 'Chiptune');
  } else if (asset.kind === 'sfx' || asset.kind === 'sample') {
    tags.push('SFX');
  } else if (asset.kind === 'code') {
    tags.push('Blockly');
  } else if (asset.kind === 'font' || asset.kind === 'text') {
    tags.push('Bitmap Font');
  }
  return tags.filter((t) => allowed.includes(t)).slice(0, 4);
}

export function getDiskStickerUrl(item: StoreCatalogItem): string | undefined {
  if (item.diskCoverUrl) return item.diskCoverUrl;
  const snap = item.cartridgeSnapshot;
  if (!snap) return undefined;
  return resolveProjectDiskCoverUrl(
    {
      id: item.id,
      title: snap.title,
      spriteSize: snap.spriteSize,
      spritePixels: snap.spritePixels,
      spriteLayers: snap.spriteLayers,
      backdrop: snap.backdrop,
      assets: snap.assets,
      projectConfig: snap.projectConfig,
      stageConfig: snap.stageConfig,
      updatedAtMs: 0,
    },
    snap.projectConfig?.iconDataUrl
  );
}
