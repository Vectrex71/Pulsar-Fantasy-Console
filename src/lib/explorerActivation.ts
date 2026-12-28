import type { AppId, ExplorerPath, LibraryAsset } from '../types/craft';
import { isWallpaperLibraryAsset } from './systemAssets';

export interface ExplorerActivatableEntry {
  kind: 'dir' | 'folder' | 'tool' | 'cartridge' | 'active-cart' | 'user-cart' | 'library-asset';
  targetPath?: ExplorerPath;
  appId?: AppId;
  projectId?: string;
  libraryAsset?: LibraryAsset;
}

export interface ExplorerActivationHandlers {
  activeCartridgeId: string;
  navigate: (path: ExplorerPath) => void;
  onEditLibraryAssetInTool?: (asset: LibraryAsset) => void;
  onPreviewLibraryWallpaper?: (asset: LibraryAsset) => void;
  onSetLibraryAssetAsWallpaper?: (asset: LibraryAsset) => void;
  onLaunchProjectOnStage?: (projectId?: string) => void;
  onSwitchProject?: (projectId: string) => void;
  onOpenApp: (id: AppId) => void;
}

export function activateExplorerEntry(
  entry: ExplorerActivatableEntry,
  handlers: ExplorerActivationHandlers
): void {
  if (entry.targetPath) {
    handlers.navigate(entry.targetPath);
    return;
  }
  if (entry.kind === 'library-asset' && entry.libraryAsset) {
    if (isWallpaperLibraryAsset(entry.libraryAsset)) {
      if (handlers.onPreviewLibraryWallpaper) {
        handlers.onPreviewLibraryWallpaper(entry.libraryAsset);
      } else {
        handlers.onSetLibraryAssetAsWallpaper?.(entry.libraryAsset);
      }
      return;
    }
    handlers.onEditLibraryAssetInTool?.(entry.libraryAsset);
    return;
  }
  if (entry.kind === 'active-cart' || entry.kind === 'user-cart') {
    const targetProjectId = entry.projectId ?? handlers.activeCartridgeId;
    if (handlers.onLaunchProjectOnStage) {
      handlers.onLaunchProjectOnStage(targetProjectId);
    } else {
      if (entry.kind === 'user-cart' && entry.projectId) {
        handlers.onSwitchProject?.(entry.projectId);
      }
      handlers.onOpenApp('craft-stage');
    }
    return;
  }
  if (entry.appId) {
    handlers.onOpenApp(entry.appId);
  }
}
