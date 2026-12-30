import type { LibraryAsset, ProjectAssetKind } from '../types/craft';
import {
  SYSTEM_ASSETS_BLOCKS_ID,
  SYSTEM_ASSETS_MUSIC_ID,
} from './systemAssets';

export const SYSTEM_ASSET_FOLDER_BY_KIND: Record<
  ProjectAssetKind,
  { folderId: string; label: string }
> = {
  music: { folderId: SYSTEM_ASSETS_MUSIC_ID, label: 'ASSETS / MUSIC' },
  sfx: { folderId: 'sys-assets-soundfx', label: 'ASSETS / SoundFX' },
  sample: { folderId: 'sys-assets-samples', label: 'ASSETS / Samples' },
  sprite: { folderId: 'sys-assets-sprites', label: 'ASSETS / Sprites' },
  tile: { folderId: 'sys-assets-tiles', label: 'ASSETS / Tiles' },
  backdrop: { folderId: 'sys-assets-backdrops', label: 'ASSETS / Backdrops' },
  font: { folderId: 'sys-assets-fonts', label: 'ASSETS / Fonts' },
  code: { folderId: SYSTEM_ASSETS_BLOCKS_ID, label: 'ASSETS / Blocks' },
  text: { folderId: 'sys-assets-text', label: 'ASSETS / Text' },
};

export function getSystemAssetFolderForKind(kind: ProjectAssetKind): {
  folderId: string;
  label: string;
} {
  return SYSTEM_ASSET_FOLDER_BY_KIND[kind];
}

export function normalizeAssetNameKey(name: string, kind: ProjectAssetKind): string {
  const trimmed = name.trim();
  const stripped = kind === 'music' ? trimmed.replace(/\.mod$/i, '') : trimmed;
  return stripped.toLowerCase();
}

export function findMatchingLibraryAsset(
  libraryAssets: LibraryAsset[],
  kind: ProjectAssetKind,
  name: string,
  folderId?: string
): LibraryAsset | undefined {
  const targetFolderId = folderId ?? getSystemAssetFolderForKind(kind).folderId;
  const needle = normalizeAssetNameKey(name, kind);
  return libraryAssets.find(
    (a) =>
      a.kind === kind &&
      a.folderId === targetFolderId &&
      normalizeAssetNameKey(a.name, kind) === needle
  );
}

export function buildUniqueCopyName(
  libraryAssets: LibraryAsset[],
  kind: ProjectAssetKind,
  baseName: string,
  folderId?: string
): string {
  const targetFolderId = folderId ?? getSystemAssetFolderForKind(kind).folderId;
  const isMod = kind === 'music' && /\.mod$/i.test(baseName.trim());
  const stem = isMod
    ? baseName.trim().replace(/\.mod$/i, '').trim()
    : baseName.trim();
  const existingKeys = new Set(
    libraryAssets
      .filter((a) => a.kind === kind && a.folderId === targetFolderId)
      .map((a) => normalizeAssetNameKey(a.name, kind))
  );
  let n = 2;
  let candidate = isMod ? `${stem} ${n}.MOD` : `${stem} ${n}`;
  while (existingKeys.has(normalizeAssetNameKey(candidate, kind)) && n < 999) {
    n += 1;
    candidate = isMod ? `${stem} ${n}.MOD` : `${stem} ${n}`;
  }
  return candidate;
}
