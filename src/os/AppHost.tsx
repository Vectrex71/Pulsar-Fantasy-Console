import { Suspense, useCallback, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import type { GitHubStoreFetchStatus } from '../lib/githubStore';
import type { LocalDriveState } from '../lib/localDriveSync';
import type { ScreensaverMode, ScreensaverTimeoutSec } from '../components/os/RetroScreensaver';
import type {
  AppId,
  CartridgeBackdrop,
  CartridgeShellColor,
  ColorCycleRange,
  CraftCartridge,
  CraftTheme,
  DesktopProfileState,
  DesktopShortcut,
  ExplorerPath,
  FolderColor,
  LibraryAsset,
  OsClipboardItem,
  ParallaxStarDirection,
  ProjectAsset,
  SavedPaintLayer,
  SceneTilemap,
  SpriteSize,
  StageConfig,
  StoreCartridgeSnapshot,
  StoreCatalogItem,
  WallpaperId,
  WindowState,
  WindowTransitionKind,
} from '../types/craft';
import type { AssetDraft } from '../lib/libraryImport';
import { CraftWindow } from '../components/os/CraftWindow';
import { CraftAppIcon } from '../components/os/CraftIcons';
import type { StageViewMode } from '../lib/stageMode';
import type { ContextMenuState } from '../components/os/ContextMenu';
import { ModuleErrorBoundary } from './ModuleErrorBoundary';
import {
  LazyCartridgeLauncherTool,
  LazyCopperLabTool,
  LazyCraftAssetsApp,
  LazyCraftBbsApp,
  LazyCraftBlocksApp,
  LazyCraftHelpApp,
  LazyCraftHitboxApp,
  LazyCraftMapApp,
  LazyCraftMonitorApp,
  LazyCraftPaintApp,
  LazyCraftProjectPropsApp,
  LazyCraftSfxApp,
  LazyCraftSoundApp,
  LazyCraftStageApp,
  LazyCraftPublishApp,
  LazyCraftStoreApp,
  LazyCraftSystemApp,
  LazyCraftTextApp,
  LazyCraftTrashApp,
  LazyCraftWaveApp,
  LazyDesktopPrefsApp,
  LazyFontForgeTool,
  LazyLocalDriveApp,
  LazyPaletteMixerTool,
} from './appRegistry';
import type { WaveEditorRequest } from '../components/apps/CraftWaveApp';
import { resolveProjectDiskCoverUrl } from '../lib/diskCoverPreview';
import type { PulsarBlockSnippetPayload } from '../components/apps/blocks/blockSnippetCodec';
import type { ProjectProperties } from '../lib/projectProperties';
import { isWindowFullscreenAllowed, type WindowDodgeState } from './hooks/useWindowManager';

interface AppHostProps {
  stageMode: StageViewMode;
  onChangeStageMode: (mode: StageViewMode) => void;
  windows: WindowState[];
  focusedWindowId: AppId | null;
  fullscreenWindowId: AppId | null;
  transitionIntents: Record<string, WindowTransitionKind>;
  dodgeStates?: Record<string, WindowDodgeState>;
  desktopShortcuts: DesktopShortcut[];
  allStoreItems: StoreCatalogItem[];
  profile: DesktopProfileState;
  cartridge: CraftCartridge;
  projects: CraftCartridge[];
  projectProps: ProjectProperties;
  selectedPaintColor: number;
  copperStops: number[];
  fps: number;
  isStagePlaying: boolean;
  stageResetNonce: number;
  stageBootNonce?: number;
  suppressStageInitialBoot?: boolean;
  localDriveState: LocalDriveState;
  syncStatus: 'local' | 'syncing' | 'synced' | 'error';
  storeCatalogStatus: GitHubStoreFetchStatus;
  explorerPathRequest?: { path: ExplorerPath; nonce: number } | null;
  onFocus: (id: AppId) => void;
  onClose: (id: AppId) => void;
  onMinimize: (id: AppId) => void;
  onToggleMaximize: (id: AppId) => void;
  onMove: (id: AppId, x: number, y: number) => void;
  onResize: (id: AppId, w: number, h: number) => void;
  onEnterFullscreen: (id: AppId, useNativeBrowserFs?: boolean) => void;
  onExitFullscreen: () => void;
  onCycleFullscreen: (direction: -1 | 1) => void;
  onOpenApp: (id: AppId) => void;
  onOpenDriveInExplorer: () => void;
  onFpsUpdate: (fps: number) => void;
  onChangeStageConfig: (patch: Partial<StageConfig>) => void;
  onChangeTitle: (title: string) => void;
  onUpdateProjectProps: (patch: Partial<ProjectProperties>) => void;
  onCaptureStageScreenshot: () => void;
  onClearStage: () => void;
  onSelectPaintColor: (idx: number) => void;
  onUpdatePixels: (pixels: number[], size?: SpriteSize, spriteLayers?: SavedPaintLayer[]) => void;
  onUpdateBackdrop: (backdrop: CartridgeBackdrop | undefined) => void;
  onUpdateColorCycles?: (cycles: ColorCycleRange[]) => void;
  onUpdateBlocklyWorkspaces: (workspaces: Record<string, string>) => void;
  onUpdateSceneTilemap: (sceneId: string, tilemap: SceneTilemap | null) => void;
  onPauseStage?: () => void;
  onTogglePlayStage?: () => void;
  onResetStage?: () => void;
  onLoadStarterDemo?: () => void;
  paintTargetRequest?: { target: 'sprite' | 'tile' | 'backdrop' | 'cover'; nonce: number } | null;
  paintAssetRequest?: { asset: ProjectAsset; nonce: number } | null;
  stageTileSelectRequest?: { assetId: string; nonce: number } | null;
  soundAssetRequest?: { asset: ProjectAsset; nonce: number } | null;
  sfxAssetRequest?: { asset: ProjectAsset; nonce: number } | null;
  waveEditorRequest?: WaveEditorRequest | null;
  onSendToWaveEditor?: (payload: NonNullable<WaveEditorRequest['handoff']>) => void;
  onOpenSfxTool?: () => void;
  onOpenWaveTool?: (openUpload?: boolean) => void;
  fontAssetRequest?: { asset: ProjectAsset; nonce: number } | null;
  hitboxAssetRequest?: { asset: ProjectAsset; nonce: number } | null;
  codeAssetRequest?: { asset: ProjectAsset; nonce: number } | null;
  snippetInsertRequest?: { snippet: PulsarBlockSnippetPayload; nonce: number } | null;
  onInsertBlockSnippet?: (snippet: PulsarBlockSnippetPayload) => void;
  textAssetRequest?: { asset: ProjectAsset; nonce: number } | null;
  onUpsertAsset: (
    input: Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string }
  ) => ProjectAsset | null;
  onDeleteAsset: (assetId: string) => void;
  onRenameAsset: (assetId: string, nextName: string) => void;
  onDuplicateAsset: (assetId: string) => void;
  onApplyAssetToStage: (asset: ProjectAsset) => void;
  onDropAssetIdToStage: (assetId: string) => void;
  onEditAssetInTool: (asset: ProjectAsset) => void;
  onEditAssetHitbox?: (asset: ProjectAsset) => void;
  onCreateAssetInPaint?: (kind: 'sprite' | 'tile' | 'backdrop' | 'cover') => void;
  onSendTileToStage?: (assetId: string) => void;
  onInstallStoreTool: (item: StoreCatalogItem) => void;
  onRemixStoreItem: (item: StoreCatalogItem) => void;
  onRefreshStoreCatalog: () => void;
  onTestLocalStoreItem: (item: StoreCatalogItem) => void;
  onStoreItemPublished?: (item: StoreCatalogItem) => void;
  onStoreItemDeleted?: (diskId: string) => void;
  onPublishProjectToStore?: () => void;
  storePublishRequestNonce?: number;
  onChangeTheme: (theme: CraftTheme) => void;
  onChangeWallpaper: (wp: WallpaperId) => void;
  onUpdateCustomWallpaper?: (patch: {
    url?: string | null;
    fit?: 'cover' | 'contain' | 'tile';
    pixelated?: boolean;
    pixelWidth?: number;
    activate?: boolean;
  }) => void;
  onToggleGridSnap: () => void;
  onToggleConfirmAssetOverwrite?: () => void;
  onChangeUiFont?: (font: 'crisp' | 'tech' | 'pixel') => void;
  starsEnabled: boolean;
  onToggleStars: () => void;
  parallaxDirection: ParallaxStarDirection;
  onChangeParallaxDirection: (dir: ParallaxStarDirection) => void;
  audioReactiveBg: boolean;
  onToggleAudioReactiveBg: () => void;
  crtEnabled: boolean;
  onToggleCrt: () => void;
  wobblyWindows: boolean;
  onToggleWobblyWindows: () => void;
  windowDodge: boolean;
  onToggleWindowDodge: () => void;
  screensaverEnabled: boolean;
  onToggleScreensaver: () => void;
  screensaverTimeoutSec: ScreensaverTimeoutSec;
  onChangeScreensaverTimeout: (sec: ScreensaverTimeoutSec) => void;
  screensaverMode: ScreensaverMode;
  onChangeScreensaverMode: (mode: ScreensaverMode) => void;
  onPreviewScreensaver: () => void;
  isRadioPlaying: boolean;
  onResetLayout: () => void;
  onClearLocalCache: () => void;
  onMountLocalDrive: () => Promise<void>;
  onReconnectLocalDrive: () => Promise<void>;
  onUnmountLocalDrive: () => void;
  onSyncToLocalDriveNow: () => Promise<void>;
  onImportFromLocalDrive: () => Promise<void>;
  onExportWorkspaceZip: () => void;
  onImportWorkspaceZip: (file: File) => Promise<void>;
  onApplyCopperStops: (stops: number[]) => void;
  onLoadCartridgePreset: (title: string, pixels: number[], cfg: Partial<StageConfig>) => void;
  onLoadCartridgeSnapshot: (snapshot: StoreCartridgeSnapshot, openInPaint?: boolean) => void;
  onExportCartridge: () => void;
  onExportCartridgeZip: () => void;
  onExportOfflinePwaZip: () => void;
  onNotify: (msg: string) => void;
  onWindowContextMenu: (win: WindowState, e: React.MouseEvent<HTMLDivElement>) => void;
  onOpenContextMenu: (menu: ContextMenuState) => void;
  onOpenFolder: (folderId: string) => void;
  onTogglePinDesktop: (id: AppId) => void;
  onRequestNewFolder: (targetPath: ExplorerPath, clientX?: number, clientY?: number) => void;
  onRenameFolder: (folderId: string, nextName: string) => void;
  onRecolorFolder: (folderId: string, color: FolderColor) => void;
  onDeleteFolder: (folderId: string) => void;
  onDeleteCartridge: (cartridgeId: string) => void;
  onRestoreTrashedItem: (trashId: string) => void;
  onRestoreAllTrash: () => void;
  onDeleteTrashedItemPermanently: (trashId: string) => void;
  onEmptyTrash: () => void;
  onMoveItemsToFolder: (folderId: string, itemIds: string[]) => void;
  onRemoveItemFromFolder: (folderId: string, itemId: string, pinToDesktop?: boolean) => void;
  onMoveFolderToPath: (folderId: string, targetPath: ExplorerPath) => void;
  onReorderFolders: (sourceId: string, targetId: string) => void;
  onRequestNewProject: () => void;
  onSwitchProject: (projectId: string) => void;
  onLaunchProjectOnStage?: (projectId?: string) => void;
  onEditProjectInDevMode?: (projectId?: string) => void;
  onEditStoreDiskInDevMode?: (itemId: string) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onRenameProject: (projectId: string, nextTitle: string) => void;
  onRecolorProject: (projectId: string, color: CartridgeShellColor) => void;
  onRecolorCartridge: (cartridgeId: string, color: CartridgeShellColor) => void;
  libraryAssets?: LibraryAsset[];
  onSaveToLibraryFolder?: (draft: AssetDraft) => void;
  onSaveToExplorerLibrary?: (
    draft: AssetDraft,
    options?: { folderId?: string; forceCopy?: boolean }
  ) => LibraryAsset | null;
  onMoveLibraryAsset?: (assetId: string, targetFolderId?: string) => void;
  onSaveAssetToLibrary?: (
    asset: AssetDraft & { folderId?: string }
  ) => LibraryAsset | null;
  onDeleteLibraryAsset?: (assetId: string) => void;
  onRenameLibraryAsset?: (assetId: string, nextName: string) => void;
  onDuplicateLibraryAsset?: (assetId: string) => void;
  onUseLibraryAssetInProject?: (asset: LibraryAsset) => void;
  onEditLibraryAssetInTool?: (asset: LibraryAsset) => void;
  onPreviewLibraryWallpaper?: (asset: LibraryAsset) => void;
  onSetLibraryAssetAsWallpaper?: (asset: LibraryAsset) => void;
  onImportFilesToFolder?: (files: FileList, folderId?: string) => void;
  onImportAndApplyLibraryAssetToStage?: (draft: AssetDraft) => void;
  clipboard?: OsClipboardItem | null;
  onCutItem?: (item: Omit<OsClipboardItem, 'mode'>) => void;
  onCopyItem?: (item: Omit<OsClipboardItem, 'mode'>) => void;
  onPasteToPath?: (targetPath: ExplorerPath) => void;
}

function ModuleLoadingFallback({ title }: { title: string }) {
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="neu-inset-sm px-4 py-2.5 font-mono-tech text-[11px] text-[var(--craft-text-muted)]">
        Loading {title}...
      </div>
    </div>
  );
}

export function AppHost(props: AppHostProps) {
  const [playFromSpawn, setPlayFromSpawn] = useState<{
    sceneId: string;
    x: number;
    y: number;
    nonce: number;
  } | null>(null);
  const {
    windows,
    focusedWindowId,
    desktopShortcuts,
    allStoreItems,
    profile,
    cartridge,
    selectedPaintColor,
    copperStops,
    fps,
    isStagePlaying,
    stageResetNonce,
    stageBootNonce,
    suppressStageInitialBoot,
    localDriveState,
    syncStatus,
    storeCatalogStatus,
  } = props;

  const getWindowIconKey = (id: AppId): string => {
    if (id === 'craft-trash') return 'trash';
    const found = desktopShortcuts.find((s) => s.id === id);
    if (found) return found.iconKey;
    const storeItem = allStoreItems.find((i) => i.id === id);
    return storeItem?.iconKey || 'tool';
  };

  // Only mount windows that are actually open and visible — closed apps consume zero RAM
  const activeWindows = windows.filter((w) => w.isOpen && !w.isMinimized);

  const renderModuleContent = (win: WindowState) => {
    switch (win.id) {
      case 'craft-system':
        return (
          <LazyCraftSystemApp
            shortcuts={desktopShortcuts}
            allStoreItems={allStoreItems}
            folders={profile.folders}
            libraryAssets={props.libraryAssets}
            pinnedDesktopIds={profile.pinnedDesktopIds}
            trashedItems={profile.trashedItems}
            deletedCartridgeIds={profile.deletedCartridgeIds}
            cartridge={cartridge}
            projects={props.projects}
            cartridgeColors={profile.cartridgeColors}
            activeProjectCoverUrl={resolveProjectDiskCoverUrl(
              cartridge,
              props.projectProps.iconDataUrl,
              props.projectProps.iconSpriteAssetId
            )}
            pathRequest={props.explorerPathRequest}
            onOpenApp={props.onOpenApp}
            onOpenFolder={props.onOpenFolder}
            onTogglePinDesktop={props.onTogglePinDesktop}
            onRequestNewFolder={props.onRequestNewFolder}
            onRequestNewProject={props.onRequestNewProject}
            onSwitchProject={props.onSwitchProject}
            onLaunchProjectOnStage={props.onLaunchProjectOnStage}
            onEditProjectInDevMode={props.onEditProjectInDevMode}
            onEditStoreDiskInDevMode={props.onEditStoreDiskInDevMode}
            onDuplicateProject={props.onDuplicateProject}
            onDeleteProject={props.onDeleteProject}
            onRenameProject={props.onRenameProject}
            onRecolorProject={props.onRecolorProject}
            onRecolorCartridge={props.onRecolorCartridge}
            onRenameFolder={props.onRenameFolder}
            onRenameCartridge={props.onChangeTitle}
            onRecolorFolder={props.onRecolorFolder}
            onDeleteFolder={props.onDeleteFolder}
            onDeleteCartridge={props.onDeleteCartridge}
            onRestoreTrashedItem={props.onRestoreTrashedItem}
            onRestoreAllTrash={props.onRestoreAllTrash}
            onDeleteTrashedItemPermanently={props.onDeleteTrashedItemPermanently}
            onEmptyTrash={props.onEmptyTrash}
            onMoveItemsToFolder={props.onMoveItemsToFolder}
            onRemoveItemFromFolder={props.onRemoveItemFromFolder}
            onMoveFolderToPath={props.onMoveFolderToPath}
            onReorderFolders={props.onReorderFolders}
            onMoveLibraryAsset={props.onMoveLibraryAsset}
            onSaveAssetToLibrary={props.onSaveAssetToLibrary}
            onDeleteLibraryAsset={props.onDeleteLibraryAsset}
            onRenameLibraryAsset={props.onRenameLibraryAsset}
            onDuplicateLibraryAsset={props.onDuplicateLibraryAsset}
            onUseLibraryAssetInProject={props.onUseLibraryAssetInProject}
            onEditLibraryAssetInTool={props.onEditLibraryAssetInTool}
            onPreviewLibraryWallpaper={props.onPreviewLibraryWallpaper}
            onSetLibraryAssetAsWallpaper={props.onSetLibraryAssetAsWallpaper}
            onImportFilesToFolder={props.onImportFilesToFolder}
            clipboard={props.clipboard}
            onCutItem={props.onCutItem}
            onCopyItem={props.onCopyItem}
            onPasteToPath={props.onPasteToPath}
            onOpenContextMenu={props.onOpenContextMenu}
            localDriveState={localDriveState}
            syncStatus={syncStatus}
            onMountLocalDrive={props.onMountLocalDrive}
            onReconnectLocalDrive={props.onReconnectLocalDrive}
            onUnmountLocalDrive={props.onUnmountLocalDrive}
            onSyncToLocalDriveNow={props.onSyncToLocalDriveNow}
            onImportFromLocalDrive={props.onImportFromLocalDrive}
            onExportWorkspaceZip={props.onExportWorkspaceZip}
            onImportWorkspaceZip={props.onImportWorkspaceZip}
          />
        );
      case 'craft-drive':
        return (
          <LazyLocalDriveApp
            driveState={localDriveState}
            projectCount={props.projects.length || 1}
            libraryAssetCount={props.libraryAssets?.length ?? 0}
            folderCount={profile.folders.length}
            onMountFolder={props.onMountLocalDrive}
            onReconnectFolder={props.onReconnectLocalDrive}
            onUnmountFolder={props.onUnmountLocalDrive}
            onSyncNow={props.onSyncToLocalDriveNow}
            onPullFromDrive={props.onImportFromLocalDrive}
            onExportWorkspaceZip={props.onExportWorkspaceZip}
            onImportWorkspaceZip={props.onImportWorkspaceZip}
          />
        );
      case 'craft-trash':
        return (
          <LazyCraftTrashApp
            trashedItems={profile.trashedItems}
            onRestoreItem={props.onRestoreTrashedItem}
            onRestoreAll={props.onRestoreAllTrash}
            onDeletePermanently={props.onDeleteTrashedItemPermanently}
            onEmptyTrash={props.onEmptyTrash}
            onOpenContextMenu={props.onOpenContextMenu}
          />
        );
      case 'craft-assets':
        return (
          <LazyCraftAssetsApp
            key={`assets-${cartridge.id}`}
            projectTitle={cartridge.title}
            assets={cartridge.assets ?? []}
            libraryAssets={props.libraryAssets}
            confirmAssetOverwrite={profile.confirmAssetOverwrite !== false}
            onToggleConfirmAssetOverwrite={props.onToggleConfirmAssetOverwrite}
            coverAssetId={props.projectProps.iconSpriteAssetId}
            onUpsertAsset={props.onUpsertAsset}
            onDeleteAsset={props.onDeleteAsset}
            onRenameAsset={props.onRenameAsset}
            onDuplicateAsset={props.onDuplicateAsset}
            onApplyToStage={props.onApplyAssetToStage}
            onEditInTool={props.onEditAssetInTool}
            onEditHitbox={props.onEditAssetHitbox}
            onCreateInPaint={props.onCreateAssetInPaint}
            onOpenMapTool={() => props.onOpenApp('craft-map')}
            onOpenMusicTool={() => props.onOpenApp('craft-sound')}
            onOpenSfxTool={props.onOpenSfxTool}
            onOpenWaveTool={props.onOpenWaveTool}
            onSaveToLibraryFolder={props.onSaveToLibraryFolder}
            onNotify={props.onNotify}
          />
        );
      case 'craft-project':
        return (
          <LazyCraftProjectPropsApp
            key={`project-${cartridge.id}`}
            cartridge={cartridge}
            projectProps={props.projectProps}
            onChangeTitle={props.onChangeTitle}
            onChangeStageConfig={props.onChangeStageConfig}
            onUpdateProjectProps={props.onUpdateProjectProps}
            onUpdateSceneTilemap={props.onUpdateSceneTilemap}
            onUpdateBlocklyWorkspaces={props.onUpdateBlocklyWorkspaces}
            onCaptureStageScreenshot={props.onCaptureStageScreenshot}
            onClearStage={props.onClearStage}
            onOpenStage={() => props.onOpenApp('craft-stage')}
            onOpenPaint={() => props.onOpenApp('craft-paint')}
            onPaintCover={() => props.onCreateAssetInPaint?.('cover')}
            onEditCoverAsset={props.onEditAssetInTool}
            onOpenBlocks={() => props.onOpenApp('craft-blocks')}
            onPublishToStore={props.onPublishProjectToStore}
            onNotify={props.onNotify}
          />
        );
      case 'craft-stage':
        return (
          <LazyCraftStageApp
            key={`stage-${cartridge.id}`}
            cartridge={cartridge}
            copperStops={copperStops}
            stageWidth={props.projectProps.stageWidth}
            stageHeight={props.projectProps.stageHeight}
            showGrid={props.projectProps.stageGrid}
            scenes={props.projectProps.scenes}
            activeSceneId={props.projectProps.activeSceneId}
            startSceneId={props.projectProps.startSceneId}
            onActiveSceneChange={(sceneId) => props.onUpdateProjectProps({ activeSceneId: sceneId })}
            isPlaying={isStagePlaying}
            crtEnabled={props.crtEnabled}
            resetNonce={stageResetNonce}
            bootNonce={stageBootNonce}
            suppressInitialBoot={suppressStageInitialBoot}
            onChangeStageConfig={props.onChangeStageConfig}
            onFpsUpdate={props.onFpsUpdate}
            onDropAssetId={props.onDropAssetIdToStage}
            onImportAndApplyLibraryAsset={props.onImportAndApplyLibraryAssetToStage}
            projects={props.projects}
            folders={props.profile.folders}
            shortcuts={desktopShortcuts}
            allStoreItems={allStoreItems}
            trashedItems={profile.trashedItems}
            onUpsertAsset={props.onUpsertAsset}
            onDeleteAsset={props.onDeleteAsset}
            onOpenApp={props.onOpenApp}
            onPauseStage={props.onPauseStage}
            onTogglePlayStage={props.onTogglePlayStage}
            onResetStage={props.onResetStage}
            onLoadStarterDemo={props.onLoadStarterDemo}
            stageMode={props.stageMode}
            onRequestStageMode={props.onChangeStageMode}
            playFromSpawn={playFromSpawn}
            isFullscreen={props.fullscreenWindowId === 'craft-stage'}
          />
        );
      case 'craft-map':
        return (
          <LazyCraftMapApp
            key={`map-${cartridge.id}`}
            cartridge={cartridge}
            stageWidth={props.projectProps.stageWidth}
            stageHeight={props.projectProps.stageHeight}
            scenes={props.projectProps.scenes}
            activeSceneId={props.projectProps.activeSceneId}
            onActiveSceneChange={(sceneId) => props.onUpdateProjectProps({ activeSceneId: sceneId })}
            onUpdateSceneTilemap={props.onUpdateSceneTilemap}
            onOpenApp={props.onOpenApp}
            onImportAndApplyLibraryAsset={props.onImportAndApplyLibraryAssetToStage}
            onPlayFromHere={(sceneId, x, y) => {
              setPlayFromSpawn({ sceneId, x, y, nonce: Date.now() });
              props.onUpdateProjectProps({ activeSceneId: sceneId });
              props.onOpenApp('craft-stage');
              props.onResetStage?.();
            }}
            tileSelectRequest={props.stageTileSelectRequest}
            isWindowActive={focusedWindowId === 'craft-map'}
          />
        );
      case 'craft-paint':
        return (
          <LazyCraftPaintApp
            key={`paint-${cartridge.id}`}
            cartridge={cartridge}
            selectedColor={selectedPaintColor}
            onSelectColor={props.onSelectPaintColor}
            onUpdatePixels={props.onUpdatePixels}
            onUpdateBackdrop={props.onUpdateBackdrop}
            onUpdateColorCycles={props.onUpdateColorCycles}
            targetRequest={props.paintTargetRequest}
            assetRequest={props.paintAssetRequest}
            onSaveToAssets={props.onUpsertAsset}
            onSaveToLibraryFolder={props.onSaveToLibraryFolder}
            onSaveToExplorerLibrary={props.onSaveToExplorerLibrary}
            onSendTileToStage={props.onSendTileToStage}
            onNotify={props.onNotify}
            isWindowActive={focusedWindowId === 'craft-paint'}
          />
        );
      case 'craft-store':
        return (
          <LazyCraftStoreApp
            items={allStoreItems}
            installedToolIds={profile.installedToolIds}
            cartridge={cartridge}
            projects={props.projects}
            storeCatalogStatus={storeCatalogStatus}
            isZoomed={win.isMaximized}
            onInstallToDesktop={props.onInstallStoreTool}
            onOpenTool={props.onOpenApp}
            onRemixItem={props.onRemixStoreItem}
            onOpenStage={() => props.onOpenApp('craft-stage')}
            onRefreshCatalog={props.onRefreshStoreCatalog}
            onTestLocalStoreItem={props.onTestLocalStoreItem}
            onStoreItemPublished={props.onStoreItemPublished}
            onStoreItemDeleted={props.onStoreItemDeleted}
            onAddAssetToProject={props.onUpsertAsset}
            onSaveAssetToLibrary={props.onSaveToLibraryFolder}
            onInsertBlockSnippet={props.onInsertBlockSnippet}
            onOpenPublish={() => props.onOpenApp('craft-publish')}
            onNotify={props.onNotify}
          />
        );
      case 'craft-publish':
        return (
          <LazyCraftPublishApp
            cartridge={cartridge}
            projects={props.projects}
            libraryAssets={props.libraryAssets}
            activeProjectCoverUrl={resolveProjectDiskCoverUrl(
              cartridge,
              props.projectProps.iconDataUrl,
              props.projectProps.iconSpriteAssetId
            )}
            onTestLocalStoreItem={props.onTestLocalStoreItem}
            onStoreItemPublished={props.onStoreItemPublished}
            onInstallToDesktop={props.onInstallStoreTool}
            onOpenStore={() => props.onOpenApp('craft-store')}
            onNotify={props.onNotify}
          />
        );
      case 'craft-help':
        return <LazyCraftHelpApp onOpenApp={props.onOpenApp} />;
      case 'craft-bbs':
        return (
          <LazyCraftBbsApp
            theme={profile.theme}
            projectAssets={cartridge.assets ?? []}
            onInsertBlockSnippet={props.onInsertBlockSnippet}
            onNotify={props.onNotify}
          />
        );
      case 'desktop-prefs':
        return (
          <LazyDesktopPrefsApp
            profile={profile}
            localDriveState={localDriveState}
            syncStatus={syncStatus}
            onChangeTheme={props.onChangeTheme}
            onChangeWallpaper={props.onChangeWallpaper}
            onUpdateCustomWallpaper={props.onUpdateCustomWallpaper}
            libraryAssets={props.libraryAssets}
            onSaveAssetToLibrary={props.onSaveAssetToLibrary}
            onNotify={props.onNotify}
            onToggleGridSnap={props.onToggleGridSnap}
            onToggleConfirmAssetOverwrite={props.onToggleConfirmAssetOverwrite}
            onChangeUiFont={props.onChangeUiFont}
            starsEnabled={props.starsEnabled}
            onToggleStars={props.onToggleStars}
            parallaxDirection={props.parallaxDirection}
            onChangeParallaxDirection={props.onChangeParallaxDirection}
            audioReactiveBg={props.audioReactiveBg}
            onToggleAudioReactiveBg={props.onToggleAudioReactiveBg}
            crtEnabled={props.crtEnabled}
            onToggleCrt={props.onToggleCrt}
            wobblyWindows={props.wobblyWindows}
            onToggleWobblyWindows={props.onToggleWobblyWindows}
            windowDodge={props.windowDodge}
            onToggleWindowDodge={props.onToggleWindowDodge}
            screensaverEnabled={props.screensaverEnabled}
            onToggleScreensaver={props.onToggleScreensaver}
            screensaverTimeoutSec={props.screensaverTimeoutSec}
            onChangeScreensaverTimeout={props.onChangeScreensaverTimeout}
            screensaverMode={props.screensaverMode}
            onChangeScreensaverMode={props.onChangeScreensaverMode}
            onPreviewScreensaver={props.onPreviewScreensaver}
            isRadioPlaying={props.isRadioPlaying}
            onResetLayout={props.onResetLayout}
            onClearLocalCache={props.onClearLocalCache}
            onOpenDriveManager={props.onOpenDriveInExplorer}
            onMountLocalDrive={() => void props.onMountLocalDrive()}
            onExportWorkspaceZip={props.onExportWorkspaceZip}
          />
        );
      case 'craft-blocks':
        return (
          <LazyCraftBlocksApp
            key={`blocks-${cartridge.id}`}
            cartridgeId={cartridge.id}
            theme={profile.theme}
            assets={cartridge.assets ?? []}
            scenes={props.projectProps.scenes}
            activeSceneId={props.projectProps.activeSceneId}
            startSceneId={props.projectProps.startSceneId}
            stageConfig={cartridge.stageConfig}
            blocklyWorkspaces={cartridge.blocklyWorkspaces}
            assetRequest={props.codeAssetRequest}
            snippetInsertRequest={props.snippetInsertRequest}
            onChangeStageConfig={props.onChangeStageConfig}
            onUpdateBlocklyWorkspaces={props.onUpdateBlocklyWorkspaces}
            onSelectScene={(sceneId) => props.onUpdateProjectProps({ activeSceneId: sceneId })}
            onUpdateScenes={(patch) => props.onUpdateProjectProps(patch)}
            onDuplicateSceneTilemap={(sourceSceneId, newSceneId) => {
              const sourceMap = cartridge.tilemaps?.[sourceSceneId];
              if (sourceMap) {
                props.onUpdateSceneTilemap(
                  newSceneId,
                  JSON.parse(JSON.stringify(sourceMap))
                );
              }
            }}
            onOpenStage={() => props.onOpenApp('craft-stage')}
            onSaveToAssets={(input) => {
              const saved = props.onUpsertAsset(input);
              if (saved) props.onNotify(`Saved "${saved.name}" to Project Assets.`);
              return saved;
            }}
            onSaveToLibraryFolder={props.onSaveToLibraryFolder}
            onSaveToExplorerLibrary={props.onSaveToExplorerLibrary}
            onNotify={props.onNotify}
          />
        );
      case 'craft-sound':
        return (
          <LazyCraftSoundApp
            assetRequest={props.soundAssetRequest}
            projectAssets={cartridge.assets ?? []}
            libraryAssets={props.libraryAssets}
            folders={profile.folders}
            confirmAssetOverwrite={profile.confirmAssetOverwrite !== false}
            onToggleConfirmAssetOverwrite={props.onToggleConfirmAssetOverwrite}
            onSaveAssetToLibrary={props.onSaveAssetToLibrary}
            onSaveToLibraryFolder={props.onSaveToLibraryFolder}
            onNotify={props.onNotify}
          />
        );
      case 'craft-sfx':
        return (
          <LazyCraftSfxApp
            assets={cartridge.assets ?? []}
            assetRequest={props.sfxAssetRequest}
            onSaveToAssets={props.onUpsertAsset}
            onSaveToExplorerLibrary={props.onSaveToExplorerLibrary}
            onSendToWaveEditor={(payload) => {
              props.onSendToWaveEditor?.(payload);
            }}
            onNotify={props.onNotify}
          />
        );
      case 'craft-wave':
        return (
          <LazyCraftWaveApp
            assets={cartridge.assets ?? []}
            request={props.waveEditorRequest}
            onSaveToAssets={props.onUpsertAsset}
            onSaveToExplorerLibrary={props.onSaveToExplorerLibrary}
            onNotify={props.onNotify}
          />
        );
      case 'craft-hitbox':
        return (
          <LazyCraftHitboxApp
            key={`hitbox-${cartridge.id}`}
            assets={cartridge.assets ?? []}
            assetRequest={props.hitboxAssetRequest}
            onUpsertAsset={props.onUpsertAsset}
            onNotify={props.onNotify}
          />
        );
      case 'craft-monitor': {
        const stageRunning =
          isStagePlaying &&
          windows.some((w) => w.id === 'craft-stage' && w.isOpen && !w.isMinimized);
        return (
          <LazyCraftMonitorApp
            cartridge={cartridge}
            copperStops={copperStops}
            fps={fps}
            stageRunning={stageRunning}
            authorName={props.projectProps.coderName || 'PULSAR Creator'}
            onOpenStage={() => props.onOpenApp('craft-stage')}
            onExportCartridge={props.onExportCartridge}
            onExportCartridgeZip={props.onExportCartridgeZip}
            onExportOfflinePwaZip={props.onExportOfflinePwaZip}
          />
        );
      }
      case 'tool-palette-mixer':
        return (
          <LazyPaletteMixerTool
            onSendColorToPaint={(colorIdx) => {
              props.onSelectPaintColor(colorIdx);
              props.onOpenApp('craft-paint');
              props.onNotify(`Color #${colorIdx} selected in PULSAR Paint.`);
            }}
          />
        );
      case 'craft-fonts':
      case 'tool-font-forge':
        return (
          <LazyFontForgeTool
            assetRequest={props.fontAssetRequest}
            onSaveToAssets={(input) => {
              const saved = props.onUpsertAsset(input);
              if (saved) props.onNotify(`Saved "${saved.name}" to Project Assets.`);
            }}
            onSaveToLibraryFolder={props.onSaveToLibraryFolder}
            onSaveToExplorerLibrary={props.onSaveToExplorerLibrary}
            onNotify={props.onNotify}
          />
        );
      case 'craft-text':
        return (
          <LazyCraftTextApp
            key={`text-${cartridge.id}`}
            projectTitle={cartridge.title}
            assets={cartridge.assets ?? []}
            assetRequest={props.textAssetRequest}
            onUpsertAsset={props.onUpsertAsset}
            onDeleteAsset={props.onDeleteAsset}
            onSaveToLibraryFolder={props.onSaveToLibraryFolder}
            onSaveToExplorerLibrary={props.onSaveToExplorerLibrary}
            onNotify={props.onNotify}
          />
        );
      case 'tool-copper-lab':
        return (
          <LazyCopperLabTool
            copperStops={copperStops}
            onApplyCopperStops={(stops) => {
              props.onApplyCopperStops(stops);
              props.onChangeStageConfig({ copperEnabled: true });
              props.onOpenApp('craft-stage');
              props.onNotify('Copper sky applied to PULSAR Stage.');
            }}
          />
        );
      default: {
        const storeItem = allStoreItems.find((i) => i.id === win.id);
        if (!storeItem) return null;
        return (
          <LazyCartridgeLauncherTool
            item={storeItem}
            onLoadCartridgePreset={(title, pixels, cfg) => {
              props.onLoadCartridgePreset(title, pixels, cfg);
              props.onOpenApp('craft-stage');
              props.onNotify(`Loaded "${title}" into PULSAR Stage.`);
            }}
            onLoadCartridgeSnapshot={(snapshot, openInPaint) => {
              props.onLoadCartridgeSnapshot(snapshot, openInPaint);
            }}
          />
        );
      }
    }
  };

  const activeSceneName =
    props.projectProps.scenes.find((s) => s.id === props.projectProps.activeSceneId)?.name ??
    props.projectProps.scenes[0]?.name ??
    'Scene 1';

  return (
    <>
      <AnimatePresence custom={props.transitionIntents}>
        {activeWindows.map((win) => {
          const displayWin =
            win.id === 'craft-stage' && props.projectProps.scenes.length > 1
              ? { ...win, title: `Stage · ${activeSceneName}` }
              : win;
          return (
            <CraftWindow
              key={win.id}
              win={displayWin}
              iconKey={getWindowIconKey(win.id)}
              isFocused={focusedWindowId === win.id}
              flush={
                win.id === 'craft-stage' ||
                win.id === 'craft-map' ||
                win.id === 'craft-project' ||
                win.id === 'craft-system' ||
                win.id === 'craft-store' ||
                win.id === 'craft-publish' ||
                win.id === 'craft-bbs' ||
                win.id === 'craft-paint' ||
                win.id === 'craft-hitbox' ||
                win.id === 'craft-sound' ||
                win.id === 'craft-sfx' ||
                win.id === 'craft-wave' ||
                win.id === 'craft-fonts' ||
                win.id === 'craft-trash' ||
                win.id === 'craft-assets' ||
                win.id === 'craft-blocks' ||
                win.id === 'craft-text' ||
                win.id === 'craft-help'
              }
              fluidHost={win.windowMode === 'editor' || win.id === 'craft-stage'}
              dodgeState={props.dodgeStates?.[win.id]}
              consoleWidth={win.id === 'craft-stage' ? props.projectProps.stageWidth : undefined}
              consoleHeight={win.id === 'craft-stage' ? props.projectProps.stageHeight : undefined}
              theme={profile.theme}
              wobblyWindows={props.wobblyWindows}
              fixedSize={
                win.id === 'desktop-prefs' ||
                win.id === 'craft-monitor'
              }
              allowFullscreen={isWindowFullscreenAllowed(win.id)}
              isFullscreen={props.fullscreenWindowId === win.id}
              onEnterFullscreen={(useNativeBrowserFs) =>
                props.onEnterFullscreen(win.id, useNativeBrowserFs)
              }
              onExitFullscreen={props.onExitFullscreen}
              onCycleFullscreen={props.onCycleFullscreen}
              onFocus={() => props.onFocus(win.id)}
              onClose={() => props.onClose(win.id)}
              onMinimize={() => props.onMinimize(win.id)}
              onToggleMaximize={() => props.onToggleMaximize(win.id)}
              onMove={(x, y) => props.onMove(win.id, x, y)}
              onResize={(w, h) => props.onResize(win.id, w, h)}
              onTitleContextMenu={(e) => props.onWindowContextMenu(win, e)}
            >
              <ModuleErrorBoundary moduleName={win.title} onClose={() => props.onClose(win.id)}>
                <Suspense fallback={<ModuleLoadingFallback title={win.title} />}>
                  {renderModuleContent(win)}
                </Suspense>
              </ModuleErrorBoundary>
            </CraftWindow>
          );
        })}
      </AnimatePresence>
    </>
  );
}
