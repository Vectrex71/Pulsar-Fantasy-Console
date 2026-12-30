import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Eye,
  Folder,
  FolderCog,
  FolderOpen,
  FolderOutput,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Pencil,
  Pin,
  PinOff,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  LIBRARY_ASSET_DRAG_MIME,
  parseLibraryAssetDragData,
  serializeLibraryAssetDragData,
} from '../../lib/projectAssets';
import { activateExplorerEntry } from '../../lib/explorerActivation';
import { isSystemAssetFolderId, isWallpaperLibraryAsset } from '../../lib/systemAssets';
import {
  CARTRIDGE_COLOR_OPTIONS,
  CORE_SHORTCUTS,
  DESKTOP_ASSET_FOLDER_ID,
  FOLDER_COLOR_OPTIONS,
  getFolderColorPalette,
  isProtectedSystemApp,
  type AppId,
  type CartridgeShellColor,
  type CraftCartridge,
  type DesktopFolder,
  type DesktopShortcut,
  type ExplorerPath,
  type FolderColor,
  type LibraryAsset,
  type OsClipboardItem,
  type ProjectAsset,
  type StoreCatalogItem,
  type TrashedItem,
} from '../../types/craft';
import type { ContextMenuItem, ContextMenuState } from '../os/ContextMenu';
import { AssetPreviewThumb } from '../os/AssetPreviewThumb';
import { CraftCartridgeIcon, resolveCartridgeVariant } from '../os/CraftCartridgeIcon';
import { CraftDrawerArtwork } from '../os/DesktopFolderIcon';
import { CraftToolIcon } from '../os/CraftToolIcon';
import { CraftTrashIcon } from '../os/CraftTrashIcon';
import { CraftTrashApp } from './CraftTrashApp';
import { LocalDriveApp } from './LocalDriveApp';
import type { LocalDriveState } from '../../lib/localDriveSync';
import { resolveProjectDiskCoverUrl } from '../../lib/diskCoverPreview';
import {
  STANDARD_TOOL_SET,
  buildExplorerBreadcrumbs,
  folderParent,
  isUnderPath,
  parentPathOf,
  resolveExplorerDisplayPath,
  type ExplorerDragPayload as DragPayload,
  type ExplorerEntry,
} from './explorer/explorerUtils';
import { ExplorerStatusBar } from './explorer/ExplorerStatusBar';
import { SYSTEM_ASSETS_ROOT_ID } from '../../lib/systemAssets';

export { buildExplorerBreadcrumbs, resolveExplorerDisplayPath };

export interface CraftSystemAppProps {
  shortcuts: DesktopShortcut[];
  allStoreItems: StoreCatalogItem[];
  folders: DesktopFolder[];
  libraryAssets?: LibraryAsset[];
  pinnedDesktopIds: string[];
  trashedItems: TrashedItem[];
  deletedCartridgeIds: string[];
  cartridge: CraftCartridge;
  projects: CraftCartridge[];
  cartridgeColors?: Record<string, CartridgeShellColor>;
  activeProjectCoverUrl?: string;
  pathRequest?: { path: ExplorerPath; nonce: number } | null;
  onOpenApp: (id: AppId) => void;
  onOpenFolder: (folderId: string) => void;
  onTogglePinDesktop: (id: AppId) => void;
  onRequestNewFolder: (targetPath: ExplorerPath, clientX?: number, clientY?: number) => void;
  onRequestNewProject?: () => void;
  onSwitchProject?: (projectId: string) => void;
  onLaunchProjectOnStage?: (projectId?: string) => void;
  onEditProjectInDevMode?: (projectId?: string) => void;
  onEditStoreDiskInDevMode?: (itemId: string) => void;
  onDuplicateProject?: (projectId: string) => void;
  onDeleteProject?: (projectId: string) => void;
  onRenameProject?: (projectId: string, nextTitle: string) => void;
  onRecolorProject?: (projectId: string, color: CartridgeShellColor) => void;
  onRecolorCartridge?: (cartridgeId: string, color: CartridgeShellColor) => void;
  onRenameFolder: (folderId: string, nextName: string) => void;
  onRenameCartridge?: (nextTitle: string) => void;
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
  onMoveLibraryAsset?: (assetId: string, targetFolderId?: string) => void;
  onSaveAssetToLibrary?: (
    asset: Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string; folderId?: string }
  ) => LibraryAsset | null;
  onDeleteLibraryAsset?: (assetId: string) => void;
  onRenameLibraryAsset?: (assetId: string, nextName: string) => void;
  onDuplicateLibraryAsset?: (assetId: string) => void;
  onUseLibraryAssetInProject?: (asset: LibraryAsset) => void;
  onEditLibraryAssetInTool?: (asset: LibraryAsset) => void;
  onPreviewLibraryWallpaper?: (asset: LibraryAsset) => void;
  onSetLibraryAssetAsWallpaper?: (asset: LibraryAsset) => void;
  onImportFilesToFolder?: (files: FileList, folderId?: string) => void;
  clipboard?: OsClipboardItem | null;
  onCutItem?: (item: Omit<OsClipboardItem, 'mode'>) => void;
  onCopyItem?: (item: Omit<OsClipboardItem, 'mode'>) => void;
  onPasteToPath?: (targetPath: ExplorerPath) => void;
  onOpenContextMenu: (menu: ContextMenuState) => void;
  localDriveState?: LocalDriveState;
  syncStatus?: 'local' | 'syncing' | 'synced' | 'error';
  onMountLocalDrive?: () => Promise<void>;
  onReconnectLocalDrive?: () => Promise<void>;
  onUnmountLocalDrive?: () => void;
  onSyncToLocalDriveNow?: () => Promise<void>;
  onImportFromLocalDrive?: () => Promise<void>;
  onExportWorkspaceZip?: () => void;
  onImportWorkspaceZip?: (file: File) => Promise<void>;
}

export function CraftSystemApp({
  shortcuts,
  allStoreItems,
  folders,
  libraryAssets = [],
  pinnedDesktopIds,
  trashedItems,
  deletedCartridgeIds,
  cartridge,
  projects,
  cartridgeColors,
  activeProjectCoverUrl,
  pathRequest,
  onOpenApp,
  onTogglePinDesktop,
  onRequestNewFolder,
  onRequestNewProject,
  onSwitchProject,
  onLaunchProjectOnStage,
  onEditProjectInDevMode,
  onEditStoreDiskInDevMode,
  onDuplicateProject,
  onDeleteProject,
  onRenameProject,
  onRecolorProject,
  onRecolorCartridge,
  onRenameFolder,
  onRenameCartridge,
  onRecolorFolder,
  onDeleteFolder,
  onDeleteCartridge,
  onRestoreTrashedItem,
  onRestoreAllTrash,
  onDeleteTrashedItemPermanently,
  onEmptyTrash,
  onMoveItemsToFolder,
  onRemoveItemFromFolder,
  onMoveFolderToPath,
  onMoveLibraryAsset,
  onSaveAssetToLibrary,
  onDeleteLibraryAsset,
  onRenameLibraryAsset,
  onDuplicateLibraryAsset,
  onUseLibraryAssetInProject,
  onEditLibraryAssetInTool,
  onPreviewLibraryWallpaper,
  onSetLibraryAssetAsWallpaper,
  onImportFilesToFolder,
  clipboard = null,
  onCutItem,
  onCopyItem,
  onPasteToPath,
  onOpenContextMenu,
  localDriveState,
  syncStatus,
  onMountLocalDrive,
  onReconnectLocalDrive,
  onUnmountLocalDrive,
  onSyncToLocalDriveNow,
  onImportFromLocalDrive,
  onExportWorkspaceZip,
  onImportWorkspaceZip,
}: CraftSystemAppProps) {
  const [path, setPath] = useState<ExplorerPath>('/system');
  const [history, setHistory] = useState<ExplorerPath[]>(['/system']);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [renamingTarget, setRenamingTarget] = useState<
    | { kind: 'folder'; id: string }
    | { kind: 'project'; id: string; isActive: boolean }
    | { kind: 'library-asset'; id: string }
    | null
  >(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [dragging, setDragging] = useState<DragPayload | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
    '/': true,
    '/system': true,
    [`/folders/${SYSTEM_ASSETS_ROOT_ID}`]: false,
    '/cartridges': true,
    '/desktop': true,
  });
  const renameInputRef = useRef<HTMLInputElement>(null);
  const fileUploadRef = useRef<HTMLInputElement>(null);

  const pinnedSet = useMemo(() => new Set(pinnedDesktopIds), [pinnedDesktopIds]);
  const foldersById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  // All folders across Desktop and Explorer share one unified hierarchy
  const explorerFolders = folders;

  // If currently viewed folder gets deleted, fall back cleanly to /cartridges
  useEffect(() => {
    if (path.startsWith('/folders/')) {
      const fid = path.slice('/folders/'.length);
      if (!folders.some((f) => f.id === fid)) {
        setPath('/cartridges');
      }
    }
  }, [path, folders]);

  // Navigate directly when triggered externally (e.g. clicking Taskbar Drive or "Explorer" inside a Desktop folder)
  useEffect(() => {
    if (!pathRequest) return;
    setPath(pathRequest.path);
    setSelectedKey(null);
    setRenamingTarget(null);
    setHistory((prev) =>
      prev[prev.length - 1] === pathRequest.path ? prev : [...prev.slice(-15), pathRequest.path]
    );
    if (pathRequest.path.startsWith('/system')) {
      setExpandedNodes((prev) => ({ ...prev, '/': true, '/system': true }));
    } else if (pathRequest.path.startsWith('/cartridges')) {
      setExpandedNodes((prev) => ({ ...prev, '/': true, '/cartridges': true }));
    } else if (pathRequest.path.startsWith('/desktop')) {
      setExpandedNodes((prev) => ({ ...prev, '/': true, '/desktop': true }));
    } else if (pathRequest.path === '/dh0') {
      setExpandedNodes((prev) => ({ ...prev, '/': true }));
    } else if (pathRequest.path.startsWith('/folders/')) {
      const fid = pathRequest.path.slice('/folders/'.length);
      const nextExpanded: Record<string, boolean> = { '/': true, '/desktop': true, '/cartridges': true };
      let cursor: DesktopFolder | undefined = foldersById.get(fid);
      const seen = new Set<string>();
      while (cursor && !seen.has(cursor.id)) {
        seen.add(cursor.id);
        nextExpanded[`/folders/${cursor.id}`] = true;
        const p = folderParent(cursor);
        nextExpanded[p] = true;
        cursor = p.startsWith('/folders/') ? foldersById.get(p.slice('/folders/'.length)) : undefined;
      }
      setExpandedNodes((prev) => ({ ...prev, ...nextExpanded }));
    }
  }, [pathRequest?.nonce, foldersById]);

  useEffect(() => {
    if (!renamingTarget) return;
    window.setTimeout(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }, 10);
  }, [renamingTarget]);

  const toggleExpand = (nodeKey: string) => {
    setExpandedNodes((prev) => ({ ...prev, [nodeKey]: !(prev[nodeKey] ?? true) }));
  };

  const startRename = (folder: DesktopFolder) => {
    setRenamingTarget({ kind: 'folder', id: folder.id });
    setRenameDraft(folder.name);
  };

  const startRenameProject = (project: { id: string; title: string; isActive: boolean }) => {
    setRenamingTarget({ kind: 'project', id: project.id, isActive: project.isActive });
    setRenameDraft(project.title);
  };

  const startRenameLibraryAsset = (asset: LibraryAsset) => {
    setRenamingTarget({ kind: 'library-asset', id: asset.id });
    setRenameDraft(asset.name);
  };

  const commitRename = () => {
    if (renamingTarget?.kind === 'folder') {
      const trimmed = renameDraft.trim();
      if (trimmed) onRenameFolder(renamingTarget.id, trimmed);
    } else if (renamingTarget?.kind === 'project') {
      const trimmed = renameDraft.trim().slice(0, 64);
      if (trimmed) {
        if (onRenameProject) onRenameProject(renamingTarget.id, trimmed);
        else if (renamingTarget.isActive) onRenameCartridge?.(trimmed);
      }
    } else if (renamingTarget?.kind === 'library-asset') {
      const trimmed = renameDraft.trim().slice(0, 48);
      if (trimmed) onRenameLibraryAsset?.(renamingTarget.id, trimmed);
    }
    setRenamingTarget(null);
  };

  const navigate = (next: ExplorerPath) => {
    if (next === path) return;
    setPath(next);
    setSelectedKey(null);
    setRenamingTarget(null);
    setHistory((prev) => [...prev.slice(-15), next]);
    // Auto-expand ancestor branch when navigating into a subfolder
    if (next.startsWith('/system')) {
      setExpandedNodes((prev) => ({ ...prev, '/': true, '/system': true }));
    } else if (next.startsWith('/cartridges')) {
      setExpandedNodes((prev) => ({ ...prev, '/': true, '/cartridges': true }));
    } else if (next.startsWith('/desktop')) {
      setExpandedNodes((prev) => ({ ...prev, '/': true, '/desktop': true }));
    }
  };

  const goBack = () => {
    if (history.length <= 1) return;
    const nextHist = history.slice(0, -1);
    setHistory(nextHist);
    setPath(nextHist[nextHist.length - 1]);
    setSelectedKey(null);
    setRenamingTarget(null);
  };

  const goUp = () => {
    const parent = parentPathOf(path, folders);
    if (parent !== path) navigate(parent);
  };

  // All 7 built-in Standard Tools (Stage, Paint, Blocks, Music, Fonts, CPU Monitor, Store)
  const standardTools = useMemo(
    () => CORE_SHORTCUTS.filter((sc) => STANDARD_TOOL_SET.has(sc.id)),
    []
  );

  const prefsShortcut = useMemo(
    () => CORE_SHORTCUTS.find((sc) => sc.id === 'desktop-prefs') ?? null,
    []
  );

  // Unified lookup map for any app or cartridge (core tools + installed & catalog cartridges)
  const itemCatalogMap = useMemo(() => {
    const map = new Map<string, DesktopShortcut>();
    for (const sc of CORE_SHORTCUTS) {
      map.set(sc.id, sc);
    }
    for (const item of allStoreItems) {
      map.set(item.id, {
        id: item.id,
        label: item.shortcutLabel,
        subtitle:
          item.category === 'game'
            ? 'Game Disk'
            : item.category === 'audio' || item.category === 'music'
              ? 'Music Track'
              : item.category === 'sfx'
                ? 'Sound FX'
                : item.category === 'sprite'
                  ? 'Sprite Asset'
                  : item.category === 'tile'
                    ? 'Tile Asset'
                    : item.category === 'backdrop'
                      ? 'Backdrop / Parallax'
                      : item.category === 'code'
                        ? 'Code Snippet'
                        : item.category === 'font'
                          ? 'Bitmap Font'
                          : item.category === 'shader'
                            ? 'Shader Disk'
                            : 'Tool Disk',
        iconKey: item.iconKey,
        isStoreTool: true,
      });
    }
    for (const sc of shortcuts) {
      if (!map.has(sc.id)) map.set(sc.id, sc);
    }
    return map;
  }, [allStoreItems, shortcuts]);

  // Set of cartridge IDs currently in Trash or permanently deleted from CARTRIDGES
  const hiddenCartridgeSet = useMemo(() => {
    const set = new Set<string>(deletedCartridgeIds);
    for (const item of trashedItems) {
      if (item.kind === 'cartridge') set.add(item.itemId);
    }
    return set;
  }, [trashedItems, deletedCartridgeIds]);

  // Cartridges library available inside /cartridges: installed Store cartridges + starter featured cartridges (excluding trashed/deleted)
  const libraryCartridges = useMemo(() => {
    const seen = new Set<string>();
    const list: DesktopShortcut[] = [];
    // Installed cartridges first
    for (const sc of shortcuts) {
      if (sc.isStoreTool && !seen.has(sc.id) && !hiddenCartridgeSet.has(sc.id)) {
        seen.add(sc.id);
        list.push(sc);
      }
    }
    // Curated starter cartridges so CARTRIDGES is immediately rich & organizable into folders
    for (const item of allStoreItems) {
      if ((item.featured || item.isCommunity) && !seen.has(item.id) && !hiddenCartridgeSet.has(item.id)) {
        seen.add(item.id);
        const mapped = itemCatalogMap.get(item.id);
        if (mapped) list.push(mapped);
      }
    }
    return list;
  }, [shortcuts, allStoreItems, itemCatalogMap, hiddenCartridgeSet]);

  const activeFolderId = path.startsWith('/folders/') ? path.slice('/folders/'.length) : undefined;
  const activeFolder = activeFolderId ? folders.find((f) => f.id === activeFolderId) ?? null : null;

  // Strict OS protection: deletion MUST NOT be available anywhere inside SYSTEM or TOOLS
  const isProtectedSystemBranch = useMemo(() => {
    if (path === '/system' || path === '/system/tools') return true;
    if (activeFolder && isUnderPath(activeFolder, '/system', foldersById)) return true;
    return false;
  }, [path, activeFolder, foldersById]);

  const canDeleteCartridgeEntry = (entry: ExplorerEntry): boolean => {
    if (isProtectedSystemBranch) return false;
    if (entry.kind !== 'cartridge' || !entry.appId) return false;
    return !isProtectedSystemApp(entry.appId);
  };

  const canDeleteUserFolder = (folder: DesktopFolder): boolean => {
    return !isSystemAssetFolderId(folder.id);
  };

  const foldersByParent = useMemo(() => {
    const map = new Map<string, DesktopFolder[]>();
    for (const folder of explorerFolders) {
      const key = folderParent(folder);
      const list = map.get(key);
      if (list) list.push(folder);
      else map.set(key, [folder]);
    }
    return map;
  }, [explorerFolders]);

  const userProjectsList = useMemo(
    () => (projects.length > 0 ? projects : [cartridge]),
    [projects, cartridge]
  );

  const projectsById = useMemo(
    () => new Map(userProjectsList.map((p) => [p.id, p])),
    [userProjectsList]
  );

  // Cartridges already organized inside any subfolder under /cartridges
  const cartridgesFiledInSubfolders = useMemo(() => {
    const filed = new Set<string>();
    for (const folder of explorerFolders) {
      if (isUnderPath(folder, '/cartridges', foldersById)) {
        for (const itemId of folder.itemIds) {
          filed.add(itemId);
        }
      }
    }
    return filed;
  }, [explorerFolders, foldersById]);

  const libraryAssetsByFolder = useMemo(() => {
    const map = new Map<string, LibraryAsset[]>();
    for (const asset of libraryAssets) {
      const key = asset.folderId ?? '';
      const list = map.get(key);
      if (list) list.push(asset);
      else map.set(key, [asset]);
    }
    return map;
  }, [libraryAssets]);

  const countValidFolderItems = (folder: DesktopFolder): number => {
    const shortcutCount = folder.itemIds.filter(
      (id) => (itemCatalogMap.has(id) && !hiddenCartridgeSet.has(id)) || projectsById.has(id)
    ).length;
    const libCount = (libraryAssetsByFolder.get(folder.id) ?? []).length;
    return shortcutCount + libCount;
  };

  const makeFolderEntries = (parent: ExplorerPath): ExplorerEntry[] =>
    (foldersByParent.get(parent) ?? []).map((folder) => {
      const childFolderCount = (foldersByParent.get(`/folders/${folder.id}`) ?? []).length;
      const total = countValidFolderItems(folder) + childFolderCount;
      return {
        key: `folder-${folder.id}`,
        kind: 'folder',
        label: folder.name,
        subtitle: `${total} ${total === 1 ? 'item' : 'items'}`,
        targetPath: `/folders/${folder.id}`,
        folder,
      };
    });

  const makeLibraryAssetEntries = (folderId?: string): ExplorerEntry[] =>
    (libraryAssetsByFolder.get(folderId ?? '') ?? []).map((libAsset) => ({
      key: `lib-${libAsset.id}`,
      kind: 'library-asset',
      label: libAsset.name,
      subtitle: `${libAsset.kind.toUpperCase()} · PULSAR Doc`,
      libraryAsset: libAsset,
    }));

  const entries: ExplorerEntry[] = useMemo(() => {
    const childFolders = makeFolderEntries(path);

    if (path === '/') {
      const sysUserFolders = (foldersByParent.get('/system') ?? []).length;
      const cartUserFolders = (foldersByParent.get('/cartridges') ?? []).length;
      const desktopUserFolders = (foldersByParent.get('/desktop') ?? []).length;
      const desktopLibCount = (libraryAssetsByFolder.get(DESKTOP_ASSET_FOLDER_ID) ?? []).length;
      const rootCartsCount = libraryCartridges.filter((c) => !cartridgesFiledInSubfolders.has(c.id)).length;
      const unfiledProjectsCount = userProjectsList.filter(
        (p) => !cartridgesFiledInSubfolders.has(p.id)
      ).length;
      const unfiledLibCount = (libraryAssetsByFolder.get('') ?? []).length;
      return [
        {
          key: 'dir-dh0',
          kind: 'dir',
          label: 'DH0:',
          subtitle:
            localDriveState?.status === 'connected'
              ? `Mounted (${localDriveState.folderName || 'Local HD'})`
              : localDriveState?.status === 'needs-permission'
                ? 'Reconnect Local Folder'
                : 'Local Hard Disk & Backup',
          targetPath: '/dh0',
        },
        {
          key: 'dir-system',
          kind: 'dir',
          label: 'SYSTEM',
          subtitle: `${1 + (prefsShortcut ? 1 : 0) + sysUserFolders} items`,
          targetPath: '/system',
        },
        {
          key: 'dir-desktop',
          kind: 'dir',
          label: 'DESKTOP',
          subtitle: `${desktopUserFolders + desktopLibCount} items`,
          targetPath: '/desktop',
        },
        {
          key: 'dir-cartridges',
          kind: 'dir',
          label: 'DISKS',
          subtitle: `${rootCartsCount + unfiledProjectsCount + cartUserFolders + unfiledLibCount} items`,
          targetPath: '/cartridges',
        },
        {
          key: 'dir-trash',
          kind: 'dir',
          label: 'TRASH',
          subtitle:
            trashedItems.length === 0
              ? 'Empty'
              : `${trashedItems.length} ${trashedItems.length === 1 ? 'item' : 'items'}`,
          targetPath: '/trash',
        },
        ...childFolders,
      ];
    }

    if (path === '/desktop') {
      return [...childFolders, ...makeLibraryAssetEntries(DESKTOP_ASSET_FOLDER_ID)];
    }

    if (path === '/system') {
      const toolSubFolders = (foldersByParent.get('/system/tools') ?? []).length;
      return [
        {
          key: 'dir-tools',
          kind: 'dir',
          label: 'TOOLS',
          subtitle: `${standardTools.length + toolSubFolders} standard tools`,
          targetPath: '/system/tools',
        },
        ...childFolders,
        ...(prefsShortcut
          ? [
              {
                key: `tool-${prefsShortcut.id}`,
                kind: 'tool' as const,
                label: prefsShortcut.label,
                subtitle: prefsShortcut.subtitle,
                appId: prefsShortcut.id,
                iconKey: prefsShortcut.iconKey,
                pinned: pinnedSet.has(prefsShortcut.id),
              },
            ]
          : []),
      ];
    }

    if (path === '/system/tools') {
      return [
        ...childFolders,
        ...standardTools.map((sc) => ({
          key: `tool-${sc.id}`,
          kind: 'tool' as const,
          label: sc.label,
          subtitle: sc.subtitle,
          appId: sc.id,
          iconKey: sc.iconKey,
          pinned: pinnedSet.has(sc.id),
        })),
      ];
    }

    if (path === '/cartridges') {
      const unfiledCartridges = libraryCartridges.filter(
        (sc) => !cartridgesFiledInSubfolders.has(sc.id)
      );
      const unfiledProjects = userProjectsList.filter(
        (p) => !cartridgesFiledInSubfolders.has(p.id)
      );
      const sortedProjects = [
        ...unfiledProjects.filter((p) => p.id === cartridge.id),
        ...unfiledProjects.filter((p) => p.id !== cartridge.id),
      ];
      return [
        ...childFolders,
        ...makeLibraryAssetEntries(undefined),
        ...sortedProjects.map((proj) => {
          const isActive = proj.id === cartridge.id;
          return {
            key: `proj-${proj.id}`,
            kind: isActive ? ('active-cart' as const) : ('user-cart' as const),
            label: proj.title,
            subtitle: isActive
              ? `ACTIVE · ${proj.spriteSize}×${proj.spriteSize}`
              : `Project · ${proj.spriteSize}×${proj.spriteSize}`,
            appId: 'craft-stage' as AppId,
            projectId: proj.id,
            iconKey: 'stage',
            cartridgeColor: proj.projectConfig?.cartridgeColor,
            coverDataUrl: resolveProjectDiskCoverUrl(
              proj,
              isActive ? activeProjectCoverUrl : undefined
            ),
          };
        }),
        ...unfiledCartridges.map((sc) => ({
          key: `cart-${sc.id}`,
          kind: 'cartridge' as const,
          label: sc.label,
          subtitle: sc.subtitle,
          appId: sc.id,
          iconKey: sc.iconKey,
          cartridgeColor: cartridgeColors?.[sc.id],
          pinned: pinnedSet.has(sc.id),
        })),
      ];
    }

    if (activeFolder) {
      const projectsInside: ExplorerEntry[] = activeFolder.itemIds
        .map((id) => projectsById.get(id))
        .filter((proj): proj is CraftCartridge => Boolean(proj))
        .map((proj) => {
          const isActive = proj.id === cartridge.id;
          return {
            key: `proj-${proj.id}`,
            kind: isActive ? ('active-cart' as const) : ('user-cart' as const),
            label: proj.title,
            subtitle: isActive
              ? `ACTIVE · ${proj.spriteSize}×${proj.spriteSize}`
              : `Project · ${proj.spriteSize}×${proj.spriteSize}`,
            appId: 'craft-stage' as AppId,
            projectId: proj.id,
            iconKey: 'stage',
            cartridgeColor: proj.projectConfig?.cartridgeColor,
            coverDataUrl: resolveProjectDiskCoverUrl(
              proj,
              isActive ? activeProjectCoverUrl : undefined
            ),
          };
        });

      const appsInside: ExplorerEntry[] = activeFolder.itemIds
        .filter((id) => !projectsById.has(id) && !hiddenCartridgeSet.has(id))
        .map((id) => itemCatalogMap.get(id))
        .filter((s): s is DesktopShortcut => Boolean(s))
        .map((sc) => ({
          key: `${sc.isStoreTool ? 'cart' : 'tool'}-${sc.id}`,
          kind: sc.isStoreTool ? ('cartridge' as const) : ('tool' as const),
          label: sc.label,
          subtitle: sc.subtitle,
          appId: sc.id,
          iconKey: sc.iconKey,
          cartridgeColor: sc.isStoreTool ? cartridgeColors?.[sc.id] : undefined,
          pinned: pinnedSet.has(sc.id),
        }));
      return [...childFolders, ...makeLibraryAssetEntries(activeFolder.id), ...projectsInside, ...appsInside];
    }

    return [];
  }, [
    path,
    foldersByParent,
    libraryAssetsByFolder,
    libraryCartridges,
    cartridgesFiledInSubfolders,
    standardTools,
    prefsShortcut,
    cartridge,
    activeProjectCoverUrl,
    userProjectsList,
    projectsById,
    cartridgeColors,
    pinnedSet,
    activeFolder,
    itemCatalogMap,
    hiddenCartridgeSet,
    trashedItems.length,
    localDriveState?.status,
    localDriveState?.folderName,
  ]);

  const selectedEntry = entries.find((e) => e.key === selectedKey) ?? null;
  const breadcrumbs = useMemo(() => buildExplorerBreadcrumbs(path, folders), [path, folders]);
  const displayPath = useMemo(() => resolveExplorerDisplayPath(path, folders), [path, folders]);

  const activateEntry = (entry: ExplorerEntry) => {
    activateExplorerEntry(entry, {
      activeCartridgeId: cartridge.id,
      navigate,
      onEditLibraryAssetInTool,
      onPreviewLibraryWallpaper,
      onSetLibraryAssetAsWallpaper,
      onLaunchProjectOnStage,
      onSwitchProject,
      onOpenApp,
    });
  };

  // Drag & Drop Helpers inside Explorer
  const readPayload = (e: React.DragEvent): DragPayload | null => {
    if (dragging) return dragging;
    try {
      const raw = e.dataTransfer.getData('application/x-craft-explorer');
      return raw ? (JSON.parse(raw) as DragPayload) : null;
    } catch {
      return null;
    }
  };

  const canAcceptExternalDrop = (dt: DataTransfer | null): boolean => {
    if (!dt) return false;
    const types = Array.from(dt.types ?? []);
    return types.includes(LIBRARY_ASSET_DRAG_MIME) || types.includes('Files');
  };

  const hasExplorerDragType = (dt: DataTransfer | null): boolean => {
    if (!dt) return false;
    const types = Array.from(dt.types ?? []);
    return (
      types.includes('application/x-craft-explorer') || types.includes(LIBRARY_ASSET_DRAG_MIME)
    );
  };

  const handleExternalOrLibraryDropToFolder = (
    targetFolderId: string | undefined,
    e: React.DragEvent
  ): boolean => {
    const libPayload = parseLibraryAssetDragData(e.dataTransfer);
    if (libPayload) {
      if (libPayload.source === 'library' && libPayload.libraryAssetId) {
        onMoveLibraryAsset?.(libPayload.libraryAssetId, targetFolderId);
      } else {
        onSaveAssetToLibrary?.({
          ...libPayload.asset,
          id: undefined,
          ...(targetFolderId ? { folderId: targetFolderId } : {}),
        });
      }
      return true;
    }
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0 && onImportFilesToFolder) {
      onImportFilesToFolder(e.dataTransfer.files, targetFolderId);
      return true;
    }
    return false;
  };

  const handleDropOnFolder = (targetFolderId: string, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const payload = readPayload(e);
    setDropTargetKey(null);
    setDragging(null);
    if (payload) {
      if (payload.kind === 'library-asset') {
        onMoveLibraryAsset?.(payload.id, targetFolderId);
        setExpandedNodes((prev) => ({ ...prev, '/': true, [`/folders/${targetFolderId}`]: true }));
        return;
      }
      if (payload.kind === 'app' || payload.kind === 'project') {
        onMoveItemsToFolder(targetFolderId, [payload.id]);
        setExpandedNodes((prev) => ({ ...prev, '/': true, '/cartridges': true }));
        return;
      }
      if (payload.kind === 'folder' && payload.id !== targetFolderId) {
        onMoveFolderToPath(payload.id, `/folders/${targetFolderId}`);
        setExpandedNodes((prev) => ({ ...prev, [`/folders/${targetFolderId}`]: true }));
        return;
      }
    }
    handleExternalOrLibraryDropToFolder(targetFolderId, e);
  };

  const canDropPayloadOnTrash = (payload: DragPayload | null): boolean => {
    if (!payload) return false;
    if (payload.kind === 'library-asset') {
      return Boolean(onDeleteLibraryAsset);
    }
    if (payload.kind === 'folder') {
      const target = foldersById.get(payload.id);
      return Boolean(target && !isUnderPath(target, '/system', foldersById));
    }
    if (payload.kind === 'project') {
      return Boolean(onDeleteProject && userProjectsList.length > 1);
    }
    if (payload.kind === 'app') {
      if (isProtectedSystemBranch || isProtectedSystemApp(payload.id)) return false;
      if (payload.sourceFolderId) {
        const src = foldersById.get(payload.sourceFolderId);
        if (src && isUnderPath(src, '/system', foldersById)) return false;
      }
      return true;
    }
    return false;
  };

  const handleDropOnTrash = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const payload = readPayload(e);
    setDropTargetKey(null);
    setDragging(null);
    if (!payload) {
      const libPayload = parseLibraryAssetDragData(e.dataTransfer);
      if (libPayload?.source === 'library' && libPayload.libraryAssetId) {
        onDeleteLibraryAsset?.(libPayload.libraryAssetId);
      }
      return;
    }
    if (!canDropPayloadOnTrash(payload)) return;
    if (payload.kind === 'library-asset') {
      onDeleteLibraryAsset?.(payload.id);
      if (selectedKey === `lib-${payload.id}`) setSelectedKey(null);
    } else if (payload.kind === 'folder') {
      onDeleteFolder(payload.id);
      if (selectedKey === `folder-${payload.id}`) setSelectedKey(null);
    } else if (payload.kind === 'project') {
      onDeleteProject?.(payload.id);
      if (selectedKey === `proj-${payload.id}`) setSelectedKey(null);
    } else if (payload.kind === 'app') {
      onDeleteCartridge(payload.id);
      if (selectedKey === `cart-${payload.id}`) setSelectedKey(null);
    }
  };

  const handleDropOnDirectory = (targetPath: ExplorerPath, e: React.DragEvent) => {
    if (targetPath === '/trash') {
      handleDropOnTrash(e);
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const payload = readPayload(e);
    setDropTargetKey(null);
    setDragging(null);
    if (payload) {
      if (payload.kind === 'library-asset') {
        if (targetPath === '/desktop') {
          onMoveLibraryAsset?.(payload.id, DESKTOP_ASSET_FOLDER_ID);
        } else if (targetPath === '/cartridges') {
          onMoveLibraryAsset?.(payload.id, undefined);
        }
        return;
      }
      if (payload.kind === 'folder') {
        onMoveFolderToPath(payload.id, targetPath);
        setExpandedNodes((prev) => ({ ...prev, [targetPath]: true }));
        return;
      }
      if ((payload.kind === 'app' || payload.kind === 'project') && payload.sourceFolderId) {
        // Dragging an item out of a user subfolder back to DISKS / SYSTEM / TOOLS unfiles it cleanly
        onRemoveItemFromFolder(payload.sourceFolderId, payload.id, false);
        return;
      }
    }
    if (targetPath === '/desktop') {
      handleExternalOrLibraryDropToFolder(DESKTOP_ASSET_FOLDER_ID, e);
    } else if (targetPath === '/cartridges') {
      handleExternalOrLibraryDropToFolder(undefined, e);
    }
  };

  // Context Menu Builders (uses the global bouncy PULSAR ContextMenu popup!)
  const openBackgroundContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const canPasteHere = Boolean(clipboard && onPasteToPath && clipboard.id !== activeFolderId);
    const items: ContextMenuItem[] = [
      ...(canPasteHere && clipboard && onPasteToPath
        ? [
            {
              id: 'exp-paste',
              label: `Paste "${clipboard.label}"`,
              icon: <ClipboardPaste size={13} />,
              accent: true,
              onSelect: () => onPasteToPath(path),
            },
            { id: 'exp-div-paste', divider: true },
          ]
        : []),
      ...(path === '/cartridges' && onRequestNewProject
        ? [
            {
              id: 'exp-new-project',
              label: '+ New Project…',
              icon: <Plus size={13} />,
              accent: !canPasteHere,
              onSelect: onRequestNewProject,
            },
          ]
        : []),
      {
        id: 'exp-new-folder',
        label: '+ New Folder',
        icon: <FolderPlus size={13} />,
        accent: !canPasteHere && (path !== '/cartridges' || !onRequestNewProject),
        onSelect: () => onRequestNewFolder(path, e.clientX, e.clientY),
      },
      { id: 'exp-div-view', divider: true },
      {
        id: 'exp-view-grid',
        label: 'Icon Grid View',
        icon: <LayoutGrid size={13} />,
        onSelect: () => setViewMode('grid'),
      },
      {
        id: 'exp-view-list',
        label: 'Details List View',
        icon: <List size={13} />,
        onSelect: () => setViewMode('list'),
      },
      ...(path !== '/'
        ? [
            { id: 'exp-div-up', divider: true },
            {
              id: 'exp-up',
              label: 'Up One Level',
              icon: <ArrowUp size={13} />,
              onSelect: goUp,
            },
          ]
        : []),
    ];

    onOpenContextMenu({
      x: e.clientX,
      y: e.clientY,
      title: displayPath,
      items,
    });
  };

  const openStaticDirContextMenu = (
    dirPath: ExplorerPath,
    dirLabel: string,
    e: React.MouseEvent
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (dirPath === '/trash') {
      const count = trashedItems.length;
      onOpenContextMenu({
        x: e.clientX,
        y: e.clientY,
        title: count > 0 ? `TRASH (${count})` : 'TRASH',
        items: [
          {
            id: 'open-dir-trash',
            label: 'Open TRASH',
            icon: <Trash2 size={13} />,
            accent: true,
            onSelect: () => navigate('/trash'),
          },
          ...(count > 0
            ? [
                {
                  id: 'restore-all-trash-dir',
                  label: `Restore All (${count})`,
                  icon: <RotateCcw size={13} />,
                  onSelect: onRestoreAllTrash,
                },
                { id: 'div-trash-dir-empty', divider: true },
                {
                  id: 'empty-trash-dir',
                  label: 'Empty Trash',
                  icon: <Trash2 size={13} />,
                  danger: true,
                  onSelect: onEmptyTrash,
                },
              ]
            : []),
        ],
      });
      return;
    }

    if (dirPath === '/dh0') {
      onOpenContextMenu({
        x: e.clientX,
        y: e.clientY,
        title: localDriveState?.folderName ? `DH0: (${localDriveState.folderName})` : 'DH0: DRIVE',
        items: [
          {
            id: 'open-dir-dh0',
            label: 'Open DH0:',
            icon: <HardDrive size={13} />,
            accent: true,
            onSelect: () => navigate('/dh0'),
          },
          ...(localDriveState?.status === 'connected' && onSyncToLocalDriveNow
            ? [
                {
                  id: 'sync-dir-dh0',
                  label: 'Sync DH0: Now',
                  icon: <RotateCcw size={13} />,
                  onSelect: () => void onSyncToLocalDriveNow(),
                },
              ]
            : []),
        ],
      });
      return;
    }

    onOpenContextMenu({
      x: e.clientX,
      y: e.clientY,
      title: dirLabel,
      items: [
        {
          id: `open-dir-${dirPath}`,
          label: `Open ${dirLabel}`,
          icon: <FolderOpen size={13} />,
          accent: true,
          onSelect: () => navigate(dirPath),
        },
        ...(dirPath === '/cartridges' && onRequestNewProject
          ? [
              {
                id: 'new-project-in-cartridges',
                label: '+ New Project…',
                icon: <Plus size={13} />,
                onSelect: () => {
                  navigate('/cartridges');
                  onRequestNewProject();
                },
              },
            ]
          : []),
        ...(clipboard && onPasteToPath
          ? [
              {
                id: `paste-in-dir-${dirPath}`,
                label: `Paste "${clipboard.label}"`,
                icon: <ClipboardPaste size={13} />,
                onSelect: () => onPasteToPath(dirPath),
              },
            ]
          : []),
        {
          id: `new-folder-in-${dirPath}`,
          label: `+ New Folder in ${dirLabel}`,
          icon: <FolderPlus size={13} />,
          onSelect: () => {
            navigate(dirPath);
            onRequestNewFolder(dirPath, e.clientX, e.clientY);
          },
        },
      ],
    });
  };

  const openUserFolderContextMenu = (folder: DesktopFolder, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const fPath: ExplorerPath = `/folders/${folder.id}`;
    const colorItems: ContextMenuItem[] = FOLDER_COLOR_OPTIONS.map((opt) => ({
      id: `recolor-${folder.id}-${opt.id}`,
      label: `Color: ${opt.label}${(folder.color ?? 'blue') === opt.id ? ' ✓' : ''}`,
      icon: (
        <span
          style={{ backgroundColor: opt.strip }}
          className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
        />
      ),
      onSelect: () => onRecolorFolder(folder.id, opt.id),
    }));

    onOpenContextMenu({
      x: e.clientX,
      y: e.clientY,
      title: folder.name,
      items: [
        {
          id: `open-fld-${folder.id}`,
          label: 'Open Folder',
          icon: <FolderOpen size={13} />,
          accent: true,
          onSelect: () => navigate(fPath),
        },
        {
          id: `subfld-${folder.id}`,
          label: '+ New Subfolder',
          icon: <FolderPlus size={13} />,
          onSelect: () => {
            navigate(fPath);
            onRequestNewFolder(fPath, e.clientX, e.clientY);
          },
        },
        ...(!isSystemAssetFolderId(folder.id)
          ? [
              {
                id: `rename-fld-${folder.id}`,
                label: 'Rename',
                icon: <Pencil size={13} />,
                onSelect: () => startRename(folder),
              },
            ]
          : []),
        ...((!isSystemAssetFolderId(folder.id) && (onCutItem || onCopyItem)) ||
        (clipboard && onPasteToPath && clipboard.id !== folder.id)
          ? [
              { id: `div-clip-fld-${folder.id}`, divider: true },
              ...(!isSystemAssetFolderId(folder.id) && onCutItem
                ? [
                    {
                      id: `cut-fld-${folder.id}`,
                      label: 'Cut',
                      icon: <Scissors size={13} />,
                      onSelect: () =>
                        onCutItem({
                          kind: 'folder',
                          id: folder.id,
                          label: folder.name,
                        }),
                    },
                  ]
                : []),
              ...(!isSystemAssetFolderId(folder.id) && onCopyItem
                ? [
                    {
                      id: `copy-fld-${folder.id}`,
                      label: 'Copy',
                      icon: <Copy size={13} />,
                      onSelect: () =>
                        onCopyItem({
                          kind: 'folder',
                          id: folder.id,
                          label: folder.name,
                        }),
                    },
                  ]
                : []),
              ...(clipboard && onPasteToPath && clipboard.id !== folder.id
                ? [
                    {
                      id: `paste-fld-${folder.id}`,
                      label: `Paste "${clipboard.label}"`,
                      icon: <ClipboardPaste size={13} />,
                      onSelect: () => onPasteToPath(fPath),
                    },
                  ]
                : []),
            ]
          : []),
        { id: `div-col-${folder.id}`, divider: true },
        ...colorItems,
        ...(canDeleteUserFolder(folder)
          ? [
              { id: `div-del-${folder.id}`, divider: true },
              {
                id: `delete-fld-${folder.id}`,
                label: 'Move to Trash',
                icon: <Trash2 size={13} />,
                danger: true,
                onSelect: () => {
                  onDeleteFolder(folder.id);
                  if (selectedKey === `folder-${folder.id}`) setSelectedKey(null);
                },
              },
            ]
          : []),
      ],
    });
  };

  const openItemContextMenu = (entry: ExplorerEntry, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedKey(entry.key);

    if (entry.kind === 'dir' && entry.targetPath) {
      openStaticDirContextMenu(entry.targetPath, entry.label, e);
      return;
    }

    if (entry.kind === 'folder' && entry.folder) {
      openUserFolderContextMenu(entry.folder, e);
      return;
    }

    if (entry.kind === 'library-asset' && entry.libraryAsset) {
      const lib = entry.libraryAsset;
      const isWp = isWallpaperLibraryAsset(lib);
      const moveTargets = isWp ? [] : explorerFolders.filter((f) => f.id !== activeFolderId).slice(0, 8);
      const libItems: ContextMenuItem[] = [
        ...(isWp
          ? [
              ...(onPreviewLibraryWallpaper
                ? [
                    {
                      id: `preview-wp-${lib.id}`,
                      label: 'Preview Image',
                      icon: <Eye size={13} />,
                      accent: true,
                      onSelect: () => onPreviewLibraryWallpaper(lib),
                    },
                  ]
                : []),
              ...(onSetLibraryAssetAsWallpaper
                ? [
                    {
                      id: `wp-lib-${lib.id}`,
                      label: 'Set as Wallpaper',
                      icon: <ImageIcon size={13} />,
                      accent: !onPreviewLibraryWallpaper,
                      onSelect: () => onSetLibraryAssetAsWallpaper(lib),
                    },
                  ]
                : []),
            ]
          : [
              ...(onUseLibraryAssetInProject
                ? [
                    {
                      id: `use-lib-${lib.id}`,
                      label: 'Save to Project (Copy to Assets)',
                      icon: <Plus size={13} />,
                      accent: true,
                      onSelect: () => onUseLibraryAssetInProject(lib),
                    },
                  ]
                : []),
              ...(onEditLibraryAssetInTool
                ? [
                    {
                      id: `edit-lib-${lib.id}`,
                      label: 'Open / Edit in Tool',
                      icon: <ExternalLink size={13} />,
                      onSelect: () => onEditLibraryAssetInTool(lib),
                    },
                  ]
                : []),
            ]),
        {
          id: `rename-lib-${lib.id}`,
          label: 'Rename',
          icon: <Pencil size={13} />,
          onSelect: () => startRenameLibraryAsset(lib),
        },
        ...(onCutItem || onCopyItem
          ? [
              { id: `div-clip-lib-${lib.id}`, divider: true },
              ...(onCutItem
                ? [
                    {
                      id: `cut-lib-${lib.id}`,
                      label: 'Cut',
                      icon: <Scissors size={13} />,
                      onSelect: () =>
                        onCutItem({
                          kind: 'library-asset',
                          id: lib.id,
                          sourceFolderId: lib.folderId,
                          label: lib.name,
                        }),
                    },
                  ]
                : []),
              ...(onCopyItem
                ? [
                    {
                      id: `copy-lib-${lib.id}`,
                      label: 'Copy',
                      icon: <Copy size={13} />,
                      onSelect: () =>
                        onCopyItem({
                          kind: 'library-asset',
                          id: lib.id,
                          sourceFolderId: lib.folderId,
                          label: lib.name,
                        }),
                    },
                  ]
                : []),
            ]
          : onDuplicateLibraryAsset
            ? [
                {
                  id: `dup-lib-${lib.id}`,
                  label: 'Copy',
                  icon: <Copy size={13} />,
                  onSelect: () => onDuplicateLibraryAsset(lib.id),
                },
              ]
            : []),
      ];
      if (moveTargets.length > 0 && onMoveLibraryAsset) {
        libItems.push({ id: `div-move-lib-${lib.id}`, divider: true });
        for (const folder of moveTargets) {
          const pal = getFolderColorPalette(folder.color);
          libItems.push({
            id: `move-lib-${lib.id}-to-${folder.id}`,
            label: `Move to "${folder.name}"`,
            icon: (
              <span
                style={{ backgroundColor: pal.strip }}
                className="inline-block h-2.5 w-2.5 rounded-full"
              />
            ),
            onSelect: () => onMoveLibraryAsset(lib.id, folder.id),
          });
        }
      }
      if (onDeleteLibraryAsset) {
        libItems.push({ id: `div-del-lib-${lib.id}`, divider: true });
        libItems.push({
          id: `del-lib-${lib.id}`,
          label: 'Delete from PULSAR Library',
          icon: <Trash2 size={13} />,
          danger: true,
          onSelect: () => {
            onDeleteLibraryAsset(lib.id);
            if (selectedKey === entry.key) setSelectedKey(null);
          },
        });
      }
      onOpenContextMenu({
        x: e.clientX,
        y: e.clientY,
        title: lib.name,
        items: libItems,
      });
      return;
    }

    if (!entry.appId) return;
    const targetAppId = entry.appId;

    const moveTargets = explorerFolders
      .filter((f) => f.id !== activeFolderId)
      .slice(0, 6);

    if (entry.kind === 'active-cart' || entry.kind === 'user-cart') {
      const pid = entry.projectId ?? cartridge.id;
      const isAct = entry.kind === 'active-cart';
      const activeShellColor = resolveCartridgeVariant(
        pid,
        false,
        undefined,
        entry.cartridgeColor
      );
      const projItems: ContextMenuItem[] = [
        {
          id: `open-proj-${pid}`,
          label: `Play "${entry.label}"`,
          icon: <Play size={13} />,
          accent: true,
          onSelect: () => {
            if (onLaunchProjectOnStage) {
              onLaunchProjectOnStage(pid);
            } else {
              if (!isAct) onSwitchProject?.(pid);
              onOpenApp('craft-stage');
            }
          },
        },
        ...(onEditProjectInDevMode
          ? [
              {
                id: `edit-proj-${pid}`,
                label: 'Edit This Disk (DEV Mode)',
                icon: <Wrench size={13} />,
                onSelect: () => onEditProjectInDevMode(pid),
              },
            ]
          : []),
      ];
      if (onRenameProject || (isAct && onRenameCartridge)) {
        projItems.push({
          id: `rename-proj-${pid}`,
          label: 'Rename',
          icon: <Pencil size={13} />,
          onSelect: () => startRenameProject({ id: pid, title: entry.label, isActive: isAct }),
        });
      }
      if (onCutItem || onCopyItem) {
        projItems.push({ id: `div-clip-proj-${pid}`, divider: true });
        if (onCutItem) {
          projItems.push({
            id: `cut-proj-${pid}`,
            label: 'Cut',
            icon: <Scissors size={13} />,
            onSelect: () =>
              onCutItem({
                kind: 'project',
                id: pid,
                sourceFolderId: activeFolderId,
                label: entry.label,
              }),
          });
        }
        if (onCopyItem) {
          projItems.push({
            id: `copy-proj-${pid}`,
            label: 'Copy',
            icon: <Copy size={13} />,
            onSelect: () =>
              onCopyItem({
                kind: 'project',
                id: pid,
                sourceFolderId: activeFolderId,
                label: entry.label,
              }),
          });
        }
      } else if (onDuplicateProject) {
        projItems.push({
          id: `dup-proj-${pid}`,
          label: 'Copy',
          icon: <Copy size={13} />,
          onSelect: () => onDuplicateProject(pid),
        });
      }
      if (moveTargets.length > 0) {
        projItems.push({ id: `div-move-proj-${pid}`, divider: true });
        for (const folder of moveTargets) {
          const pal = getFolderColorPalette(folder.color);
          projItems.push({
            id: `move-proj-${pid}-to-${folder.id}`,
            label: `Move to "${folder.name}"`,
            icon: (
              <span
                style={{ backgroundColor: pal.strip }}
                className="inline-block h-2.5 w-2.5 rounded-full"
              />
            ),
            onSelect: () => onMoveItemsToFolder(folder.id, [pid]),
          });
        }
      }
      if (activeFolderId) {
        projItems.push({
          id: `remove-proj-folder-${pid}`,
          label: 'Remove from Folder',
          icon: <FolderOutput size={13} />,
          onSelect: () => onRemoveItemFromFolder(activeFolderId, pid, false),
        });
      }
      if (onRecolorProject) {
        projItems.push({ id: `div-col-proj-${pid}`, divider: true });
        for (const opt of CARTRIDGE_COLOR_OPTIONS) {
          projItems.push({
            id: `recolor-proj-${pid}-${opt.id}`,
            label: `Color: ${opt.label}${activeShellColor === opt.id ? ' ✓' : ''}`,
            icon: (
              <span
                style={{ backgroundColor: opt.swatch }}
                className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
              />
            ),
            onSelect: () => onRecolorProject(pid, opt.id),
          });
        }
      }
      projItems.push({ id: `div-props-${pid}`, divider: true });
      projItems.push({
        id: `props-${pid}`,
        label: 'Project Properties…',
        icon: <FolderCog size={13} />,
        onSelect: () => {
          if (!isAct) onSwitchProject?.(pid);
          onOpenApp('craft-project');
        },
      });
      if (projects.length > 1 && onDeleteProject) {
        projItems.push({ id: `div-del-proj-${pid}`, divider: true });
        projItems.push({
          id: `del-proj-${pid}`,
          label: 'Delete Project',
          icon: <Trash2 size={13} />,
          danger: true,
          onSelect: () => {
            onDeleteProject(pid);
            if (selectedKey === entry.key) setSelectedKey(null);
          },
        });
      }
      onOpenContextMenu({
        x: e.clientX,
        y: e.clientY,
        title: entry.label,
        items: projItems,
      });
      return;
    }

    const items: ContextMenuItem[] = [
      {
        id: `open-app-${entry.key}`,
        label: `Open ${entry.label}`,
        icon: <ExternalLink size={13} />,
        accent: true,
        onSelect: () => onOpenApp(targetAppId),
      },
      ...(entry.kind === 'cartridge' && onEditStoreDiskInDevMode
        ? [
            {
              id: `edit-store-disk-${entry.key}`,
              label: 'Edit This Disk (DEV Mode)',
              icon: <Wrench size={13} />,
              onSelect: () => onEditStoreDiskInDevMode(targetAppId),
            },
          ]
        : []),
      ...(onCutItem
        ? [
            { id: `div-clip-app-${entry.key}`, divider: true },
            {
              id: `cut-app-${entry.key}`,
              label: 'Cut',
              icon: <Scissors size={13} />,
              onSelect: () =>
                onCutItem({
                  kind: 'app',
                  id: targetAppId,
                  sourceFolderId: activeFolderId,
                  label: entry.label,
                }),
            },
          ]
        : []),
    ];

    {
      if (moveTargets.length > 0) {
        items.push({ id: `div-move-${entry.key}`, divider: true });
        for (const folder of moveTargets) {
          const pal = getFolderColorPalette(folder.color);
          items.push({
            id: `move-${entry.key}-to-${folder.id}`,
            label: `Move to "${folder.name}"`,
            icon: (
              <span
                style={{ backgroundColor: pal.strip }}
                className="inline-block h-2.5 w-2.5 rounded-full"
              />
            ),
            onSelect: () => onMoveItemsToFolder(folder.id, [targetAppId]),
          });
        }
      }

      if (activeFolderId) {
        items.push({
          id: `remove-from-folder-${entry.key}`,
          label: 'Remove from Folder',
          icon: <FolderOutput size={13} />,
          onSelect: () => onRemoveItemFromFolder(activeFolderId, targetAppId, false),
        });
      }

      if (entry.kind === 'cartridge' && onRecolorCartridge) {
        const activeShellColor = resolveCartridgeVariant(
          targetAppId,
          false,
          undefined,
          entry.cartridgeColor
        );
        items.push({ id: `div-col-cart-${entry.key}`, divider: true });
        for (const opt of CARTRIDGE_COLOR_OPTIONS) {
          items.push({
            id: `recolor-cart-${entry.key}-${opt.id}`,
            label: `Color: ${opt.label}${activeShellColor === opt.id ? ' ✓' : ''}`,
            icon: (
              <span
                style={{ backgroundColor: opt.swatch }}
                className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
              />
            ),
            onSelect: () => onRecolorCartridge(targetAppId, opt.id),
          });
        }
      }

      items.push({ id: `div-pin-${entry.key}`, divider: true });
      items.push({
        id: `pin-toggle-${entry.key}`,
        label: entry.pinned ? 'Remove from Sidebar' : 'Pin to Sidebar',
        icon: entry.pinned ? <PinOff size={13} /> : <Pin size={13} />,
        onSelect: () => onTogglePinDesktop(targetAppId),
      });

      // Right-click Delete / Move to Trash ONLY for cartridges inside CARTRIDGES / user folders (NEVER in SYSTEM or TOOLS!)
      if (canDeleteCartridgeEntry(entry)) {
        items.push({ id: `div-trash-${entry.key}`, divider: true });
        items.push({
          id: `trash-cart-${entry.key}`,
          label: 'Move to Trash',
          icon: <Trash2 size={13} />,
          danger: true,
          onSelect: () => {
            onDeleteCartridge(targetAppId);
            if (selectedKey === entry.key) setSelectedKey(null);
          },
        });
      }
    }

    onOpenContextMenu({
      x: e.clientX,
      y: e.clientY,
      title: entry.label,
      items,
    });
  };

  // Recursive user-folder renderer for the left Directory Tree
  const renderTreeFoldersFor = (parent: ExplorerPath, indent: number, depth = 0): React.ReactNode => {
    if (depth > 4) return null;
    const list = foldersByParent.get(parent);
    if (!list || list.length === 0) return null;

    return list.map((folder) => {
      const fPath: ExplorerPath = `/folders/${folder.id}`;
      const active = path === fPath;
      const palette = getFolderColorPalette(folder.color);
      const isDrop = dropTargetKey === `tree-folder-${folder.id}`;
      const subFolders = foldersByParent.get(fPath) ?? [];
      const hasChildren = subFolders.length > 0;
      const isExpanded = expandedNodes[fPath] ?? true;
      const totalCount = countValidFolderItems(folder) + subFolders.length;

      return (
        <div key={folder.id}>
          <div
            draggable
            data-explorer-drop-path={fPath}
            onDragStart={(e) => {
              const payload: DragPayload = { kind: 'folder', id: folder.id };
              setDragging(payload);
              e.dataTransfer.setData('application/x-craft-explorer', JSON.stringify(payload));
              e.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={(e) => {
              if (
                (dragging &&
                  (dragging.kind === 'app' ||
                    dragging.kind === 'project' ||
                    dragging.kind === 'library-asset' ||
                    dragging.id !== folder.id)) ||
                hasExplorerDragType(e.dataTransfer) ||
                canAcceptExternalDrop(e.dataTransfer)
              ) {
                e.preventDefault();
                setDropTargetKey(`tree-folder-${folder.id}`);
              }
            }}
            onDragLeave={() => {
              if (dropTargetKey === `tree-folder-${folder.id}`) setDropTargetKey(null);
            }}
            onDrop={(e) => handleDropOnFolder(folder.id, e)}
            onClick={() => navigate(fPath)}
            onContextMenu={(e) => openUserFolderContextMenu(folder, e)}
            style={{ paddingLeft: `${4 + indent * 10}px` }}
            className={`group flex w-full items-center justify-between gap-1.5 rounded-md py-1 pr-2 text-left text-[11px] transition-colors cursor-pointer ${
              isDrop
                ? 'bg-[var(--craft-drop-bg)] ring-2 ring-[var(--craft-accent)] text-[var(--craft-text)] font-semibold'
                : active
                  ? 'bg-[var(--craft-accent)] text-white font-semibold'
                  : 'text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)]'
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleExpand(fPath);
                  }}
                  aria-label={isExpanded ? 'Collapse folder' : 'Expand folder'}
                  className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded hover:bg-black/10 cursor-pointer"
                >
                  {isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
                </button>
              ) : (
                <span className="inline-block w-3 shrink-0" />
              )}
              <Folder
                size={12}
                style={{
                  color: active ? '#FFFFFF' : palette.strip,
                  fill: active ? 'rgba(255,255,255,0.28)' : `${palette.swatch}33`,
                }}
                className="shrink-0"
              />
              <span className="truncate font-mono-tech text-[10.5px] uppercase tracking-wide">
                {folder.name}
              </span>
            </span>
            <span
              className={`shrink-0 font-mono-tech tabular-nums text-[9px] ${
                active ? 'text-white/85' : 'text-[var(--craft-text-muted)]'
              }`}
            >
              {totalCount}
            </span>
          </div>
          {hasChildren && isExpanded && renderTreeFoldersFor(fPath, indent + 1, depth + 1)}
        </div>
      );
    });
  };

  // Helper to render a static Directory Tree folder node (SYSTEM, TOOLS, CARTRIDGES)
  const renderStaticFolderNode = (opts: {
    dirPath: ExplorerPath;
    label: string;
    indent: number;
    accentColor: string;
    badge: number;
    expandable?: boolean;
    children?: React.ReactNode;
  }) => {
    const active = path === opts.dirPath;
    const dropKey = `tree-dir-${opts.dirPath}`;
    const isDrop = dropTargetKey === dropKey;
    const isExpanded = expandedNodes[opts.dirPath] ?? true;

    return (
      <div key={opts.dirPath}>
        <div
          role="button"
          tabIndex={0}
          data-explorer-drop-path={opts.dirPath}
          onClick={() => navigate(opts.dirPath)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              navigate(opts.dirPath);
            }
          }}
          onContextMenu={(e) => openStaticDirContextMenu(opts.dirPath, opts.label, e)}
          onDragOver={(e) => {
            const canDrop =
              dragging?.kind === 'folder' ||
              ((dragging?.kind === 'app' || dragging?.kind === 'project') &&
                Boolean(dragging.sourceFolderId)) ||
              (dragging?.kind === 'library-asset' &&
                (opts.dirPath === '/cartridges' || opts.dirPath === '/desktop')) ||
              hasExplorerDragType(e.dataTransfer) ||
              ((opts.dirPath === '/cartridges' || opts.dirPath === '/desktop') &&
                canAcceptExternalDrop(e.dataTransfer));
            if (canDrop) {
              e.preventDefault();
              setDropTargetKey(dropKey);
            }
          }}
          onDragLeave={() => {
            if (dropTargetKey === dropKey) setDropTargetKey(null);
          }}
          onDrop={(e) => handleDropOnDirectory(opts.dirPath, e)}
          style={{ paddingLeft: `${4 + opts.indent * 10}px` }}
          className={`flex w-full items-center justify-between gap-1.5 rounded-md py-1 pr-2 text-left text-[11px] font-medium transition-colors cursor-pointer ${
            isDrop
              ? 'bg-[var(--craft-drop-bg)] ring-2 ring-[var(--craft-accent)] text-[var(--craft-text)] font-semibold'
              : active
                ? 'bg-[var(--craft-accent)] text-white font-semibold'
                : 'text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)]'
          }`}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            {opts.expandable ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleExpand(opts.dirPath);
                }}
                aria-label={isExpanded ? `Collapse ${opts.label}` : `Expand ${opts.label}`}
                className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded hover:bg-black/10 cursor-pointer"
              >
                {isExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
              </button>
            ) : (
              <span className="inline-block w-3 shrink-0" />
            )}
            <Folder
              size={12}
              style={{
                color: active ? '#FFFFFF' : opts.accentColor,
                fill: active
                  ? 'rgba(255,255,255,0.28)'
                  : opts.accentColor.startsWith('var(')
                    ? 'var(--craft-accent-soft)'
                    : `${opts.accentColor}2A`,
              }}
              className="shrink-0"
            />
            <span className="truncate font-mono-tech text-[10.5px] font-semibold tracking-wide">
              {opts.label}
            </span>
          </span>
          <span
            className={`shrink-0 font-mono-tech tabular-nums text-[9px] ${
              active ? 'text-white/85' : 'text-[var(--craft-text-muted)]'
            }`}
          >
            {opts.badge}
          </span>
        </div>
        {(!opts.expandable || isExpanded) && opts.children}
      </div>
    );
  };

  // Folder currently targeted by footer color/rename controls
  const actionFolder = selectedEntry?.folder ?? activeFolder;

  const sysChildCount =
    1 + (prefsShortcut ? 1 : 0) + (foldersByParent.get('/system') ?? []).length;
  const toolsChildCount =
    standardTools.length + (foldersByParent.get('/system/tools') ?? []).length;
  const cartUnfiledCount = libraryCartridges.filter(
    (c) => !cartridgesFiledInSubfolders.has(c.id)
  ).length;
  const cartUnfiledProjectsCount = userProjectsList.filter(
    (p) => !cartridgesFiledInSubfolders.has(p.id)
  ).length;
  const cartChildCount =
    cartUnfiledCount + cartUnfiledProjectsCount + (foldersByParent.get('/cartridges') ?? []).length;

  const rootExpanded = expandedNodes['/'] ?? true;

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden bg-[var(--craft-elevated)] text-[var(--craft-text)] select-none"
      onDragEnd={() => {
        setDragging(null);
        setDropTargetKey(null);
      }}
    >
      {/* Top Explorer Navigation & Interactive Breadcrumb Bar */}
      <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-[var(--craft-divider)] bg-[var(--craft-surface)]/80 px-2.5">
        <button
          type="button"
          onClick={goBack}
          disabled={history.length <= 1}
          title="Back"
          aria-label="Back"
          className="neu-btn flex h-6 w-6 items-center justify-center disabled:opacity-40 cursor-pointer disabled:cursor-default"
        >
          <ArrowLeft size={12} />
        </button>
        <button
          type="button"
          onClick={goUp}
          disabled={path === '/'}
          title="Up one level"
          aria-label="Up one level"
          className="neu-btn flex h-6 w-6 items-center justify-center disabled:opacity-40 cursor-pointer disabled:cursor-default"
        >
          <ArrowUp size={12} />
        </button>

        {/* Interactive Clickable Breadcrumb Path Bar */}
        <nav
          aria-label="Explorer Breadcrumbs"
          className="neu-inset-sm flex h-6 min-w-0 flex-1 items-center gap-1 overflow-x-auto px-2 font-mono-tech text-[11px] font-semibold text-[var(--craft-text)]"
        >
          <HardDrive size={11} className="shrink-0 text-[var(--craft-accent)]" />
          {breadcrumbs.map((crumb, idx) => (
            <span key={crumb.target} className="flex shrink-0 items-center gap-1">
              {idx > 0 && (
                <ChevronRight size={10} className="text-[var(--craft-text-muted)] opacity-70" />
              )}
              <button
                type="button"
                onClick={() => navigate(crumb.target)}
                className={`rounded px-1 py-0.5 uppercase tracking-wide transition-colors cursor-pointer ${
                  idx === breadcrumbs.length - 1
                    ? 'text-[var(--craft-text)]'
                    : 'text-[var(--craft-text-muted)] hover:bg-[var(--craft-accent-soft)] hover:text-[var(--craft-accent)]'
                }`}
              >
                {crumb.label}
              </button>
            </span>
          ))}
        </nav>

        {path !== '/trash' && path !== '/dh0' && (
          <>
            {path === '/cartridges' && onRequestNewProject && (
              <button
                type="button"
                onClick={onRequestNewProject}
                title="Create a new blank project disk"
                className="neu-btn flex h-6 shrink-0 items-center gap-1 px-2 text-[10px] font-bold text-[var(--craft-accent)] cursor-pointer whitespace-nowrap"
              >
                <Plus size={11} />
                <span>+ Project</span>
              </button>
            )}
            {(activeFolderId || path === '/cartridges' || path === '/desktop') && onImportFilesToFolder && (
              <button
                type="button"
                onClick={() => fileUploadRef.current?.click()}
                title="Import PNG/JPG/TXT/JSON file into current folder"
                className="neu-btn flex h-6 shrink-0 items-center gap-1 px-2 text-[10px] font-semibold text-[var(--craft-text)] hover:text-[var(--craft-accent)] cursor-pointer whitespace-nowrap"
              >
                <Upload size={11} />
                <span>Import…</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onRequestNewFolder(path)}
              title={`Create New Folder in ${displayPath}`}
              className="neu-btn flex h-6 shrink-0 items-center gap-1 px-2 text-[10px] font-semibold text-[var(--craft-text)] hover:text-[var(--craft-accent)] cursor-pointer whitespace-nowrap"
            >
              <FolderPlus size={11} />
              <span>+ Folder</span>
            </button>

            <div className="flex shrink-0 items-center gap-0.5 rounded-md border border-[var(--craft-divider)] bg-[var(--craft-elevated)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                title="Icon Grid View"
                aria-label="Icon Grid View"
                className={`flex h-5 w-5 items-center justify-center rounded cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-[var(--craft-accent)] text-white'
                    : 'text-[var(--craft-text-muted)] hover:text-[var(--craft-text)]'
                }`}
              >
                <LayoutGrid size={11} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                title="Details List View"
                aria-label="Details List View"
                className={`flex h-5 w-5 items-center justify-center rounded cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-[var(--craft-accent)] text-white'
                    : 'text-[var(--craft-text-muted)] hover:text-[var(--craft-text)]'
                }`}
              >
                <List size={11} />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Main Split View: Clean PULSAR Directory Tree + Right Contents */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Directory Tree Sidebar: PULSAR -> SYSTEM (-> TOOLS) & CARTRIDGES */}
        <aside
          onContextMenu={(e) => {
            if (e.target === e.currentTarget) {
              openStaticDirContextMenu('/', 'PULSAR', e);
            }
          }}
          className="craft-scroll w-[228px] shrink-0 overflow-y-auto border-r border-[var(--craft-divider)] bg-[var(--craft-surface)]/55 p-1.5"
        >
          <p className="px-2 pb-1 pt-0.5 font-mono-tech text-[9px] font-bold uppercase tracking-wider text-[var(--craft-text-muted)]">
            Directory Tree
          </p>

          <div className="space-y-0.5">
            {/* Root Node: PULSAR */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => navigate('/')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  navigate('/');
                }
              }}
              onContextMenu={(e) => openStaticDirContextMenu('/', 'PULSAR', e)}
              onDragOver={(e) => {
                if (dragging?.kind === 'folder') {
                  e.preventDefault();
                  setDropTargetKey('tree-dir-/');
                }
              }}
              onDragLeave={() => {
                if (dropTargetKey === 'tree-dir-/') setDropTargetKey(null);
              }}
              onDrop={(e) => handleDropOnDirectory('/', e)}
              className={`flex w-full items-center justify-between rounded-md px-1.5 py-1 text-left text-[11px] font-semibold transition-colors cursor-pointer ${
                dropTargetKey === 'tree-dir-/'
                  ? 'bg-[var(--craft-drop-bg)] ring-2 ring-[var(--craft-accent)] text-[var(--craft-text)]'
                  : path === '/'
                    ? 'bg-[var(--craft-accent)] text-white'
                    : 'text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)]'
              }`}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleExpand('/');
                  }}
                  aria-label={rootExpanded ? 'Collapse PULSAR' : 'Expand PULSAR'}
                  className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded hover:bg-black/10 cursor-pointer"
                >
                  {rootExpanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
                </button>
                <HardDrive size={12} className="shrink-0" />
                <span className="truncate font-mono-tech text-[11px]">PULSAR</span>
              </span>
            </div>

            {rootExpanded && (
              <div className="space-y-0.5">
                {/* PULSAR -> SYSTEM (Folder) */}
                {renderStaticFolderNode({
                  dirPath: '/system',
                  label: 'SYSTEM',
                  indent: 1,
                  accentColor: 'var(--craft-accent)',
                  badge: sysChildCount,
                  expandable: true,
                  children: (
                    <>
                      {/* PULSAR -> SYSTEM -> TOOLS (Folder) */}
                      {renderStaticFolderNode({
                        dirPath: '/system/tools',
                        label: 'TOOLS',
                        indent: 2,
                        accentColor: 'var(--craft-accent)',
                        badge: toolsChildCount,
                        expandable: (foldersByParent.get('/system/tools') ?? []).length > 0,
                        children: renderTreeFoldersFor('/system/tools', 3),
                      })}
                      {/* User folders created inside /system */}
                      {renderTreeFoldersFor('/system', 2)}
                    </>
                  ),
                })}

                {/* PULSAR16 -> DESKTOP (Desktop Folders & Library Docs) */}
                {renderStaticFolderNode({
                  dirPath: '/desktop',
                  label: 'DESKTOP',
                  indent: 1,
                  accentColor: '#0EA5E9',
                  badge:
                    (foldersByParent.get('/desktop') ?? []).length +
                    (libraryAssetsByFolder.get(DESKTOP_ASSET_FOLDER_ID) ?? []).length,
                  expandable: (foldersByParent.get('/desktop') ?? []).length > 0,
                  children: renderTreeFoldersFor('/desktop', 2),
                })}

                {/* PULSAR16 -> DISKS (Folder) */}
                {renderStaticFolderNode({
                  dirPath: '/cartridges',
                  label: 'DISKS',
                  indent: 1,
                  accentColor: '#D9264B',
                  badge: cartChildCount,
                  expandable: (foldersByParent.get('/cartridges') ?? []).length > 0,
                  children: renderTreeFoldersFor('/cartridges', 2),
                })}

                {/* Any user folders created directly under root PULSAR16 */}
                {renderTreeFoldersFor('/', 1)}

                {/* PULSAR16 -> DH0: (Embedded Hard Disk & Backup) */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => navigate('/dh0')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigate('/dh0');
                    }
                  }}
                  onContextMenu={(e) => openStaticDirContextMenu('/dh0', 'DH0:', e)}
                  style={{ paddingLeft: `${4 + 1 * 10}px` }}
                  className={`flex w-full items-center justify-between rounded-md py-1 pr-2 text-left text-[11px] font-medium transition-colors cursor-pointer ${
                    path === '/dh0'
                      ? 'bg-[var(--craft-accent)] text-white font-semibold'
                      : 'text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="inline-block w-3.5 shrink-0" />
                    <HardDrive
                      size={12}
                      className={`shrink-0 ${
                        path === '/dh0'
                          ? 'text-white'
                          : localDriveState?.status === 'connected'
                            ? 'text-emerald-500'
                            : localDriveState?.status === 'needs-permission'
                              ? 'text-amber-500'
                              : 'text-[var(--craft-accent)]'
                      }`}
                    />
                    <span className="truncate font-mono-tech text-[10.5px] font-semibold tracking-wide">
                      DH0:
                    </span>
                  </span>
                  <span
                    className={`font-mono-tech text-[9px] font-bold ${
                      path === '/dh0'
                        ? 'text-white/90'
                        : syncStatus === 'syncing'
                          ? 'text-amber-500'
                          : localDriveState?.status === 'connected'
                            ? 'text-emerald-500'
                            : 'text-[var(--craft-text-muted)]'
                    }`}
                  >
                    {syncStatus === 'syncing'
                      ? 'SYNC'
                      : localDriveState?.status === 'connected'
                        ? 'ON'
                        : 'HD'}
                  </span>
                </div>

                {/* PULSAR -> TRASH (Permanent Explorer Trash Node) */}
                <div
                  role="button"
                  tabIndex={0}
                  data-explorer-drop-path="/trash"
                  onClick={() => navigate('/trash')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigate('/trash');
                    }
                  }}
                  onContextMenu={(e) => openStaticDirContextMenu('/trash', 'TRASH', e)}
                  onDragOver={(e) => {
                    if (
                      canDropPayloadOnTrash(dragging) ||
                      (!dragging && hasExplorerDragType(e.dataTransfer))
                    ) {
                      e.preventDefault();
                      setDropTargetKey('tree-dir-/trash');
                    }
                  }}
                  onDragLeave={() => {
                    if (dropTargetKey === 'tree-dir-/trash') setDropTargetKey(null);
                  }}
                  onDrop={handleDropOnTrash}
                  style={{ paddingLeft: `${4 + 1 * 10}px` }}
                  className={`mt-1 flex w-full items-center justify-between rounded-md py-1 pr-2 text-left text-[11px] font-medium transition-colors cursor-pointer ${
                    dropTargetKey === 'tree-dir-/trash'
                      ? 'bg-rose-500/20 ring-2 ring-rose-500 text-rose-950 font-semibold'
                      : path === '/trash'
                        ? 'bg-[var(--craft-accent)] text-white font-semibold'
                        : 'text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="inline-block w-3.5 shrink-0" />
                    <Trash2
                      size={12}
                      className={`shrink-0 ${path === '/trash' ? 'text-white' : 'text-rose-600'}`}
                    />
                    <span className="truncate font-mono-tech text-[10.5px] font-semibold tracking-wide">
                      TRASH
                    </span>
                  </span>
                  <span
                    className={`font-mono-tech tabular-nums text-[9px] ${
                      path === '/trash' ? 'text-white/85' : 'text-[var(--craft-text-muted)]'
                    }`}
                  >
                    {trashedItems.length}
                  </span>
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Right File, Tool, Cartridge, Embedded DH0: & Embedded Trash Content Area */}
        {path === '/trash' ? (
          <div className="min-h-0 flex-1 overflow-hidden">
            <CraftTrashApp
              trashedItems={trashedItems}
              onRestoreItem={onRestoreTrashedItem}
              onRestoreAll={onRestoreAllTrash}
              onDeletePermanently={onDeleteTrashedItemPermanently}
              onEmptyTrash={onEmptyTrash}
              onOpenContextMenu={onOpenContextMenu}
            />
          </div>
        ) : path === '/dh0' ? (
          <div className="craft-scroll min-h-0 flex-1 overflow-y-auto p-3">
            {localDriveState &&
            onMountLocalDrive &&
            onReconnectLocalDrive &&
            onUnmountLocalDrive &&
            onSyncToLocalDriveNow &&
            onImportFromLocalDrive &&
            onExportWorkspaceZip &&
            onImportWorkspaceZip ? (
              <LocalDriveApp
                driveState={localDriveState}
                projectCount={userProjectsList.length}
                libraryAssetCount={libraryAssets.length}
                folderCount={folders.length}
                onMountFolder={onMountLocalDrive}
                onReconnectFolder={onReconnectLocalDrive}
                onUnmountFolder={onUnmountLocalDrive}
                onSyncNow={onSyncToLocalDriveNow}
                onPullFromDrive={onImportFromLocalDrive}
                onExportWorkspaceZip={onExportWorkspaceZip}
                onImportWorkspaceZip={onImportWorkspaceZip}
              />
            ) : (
              <div className="neu-inset-sm flex h-full min-h-[180px] items-center justify-center p-4 text-xs text-[var(--craft-text-muted)]">
                DH0: Hard Disk controller unavailable.
              </div>
            )}
          </div>
        ) : (
        <section
          data-explorer-drop-path={path}
          className={`craft-scroll flex-1 overflow-y-auto p-3 transition-colors ${
            dropTargetKey === 'pane-active' ? 'bg-[var(--craft-drop-bg)] ring-2 ring-inset ring-[var(--craft-accent)]' : ''
          }`}
          onContextMenu={openBackgroundContextMenu}
          onDragOver={(e) => {
            const types = Array.from(e.dataTransfer?.types ?? []);
            const hasExplorerDrag = types.includes('application/x-craft-explorer');
            if (!activeFolderId && path !== '/cartridges' && path !== '/desktop' && path !== '/system' && path !== '/system/tools') return;
            if (!hasExplorerDrag && !canAcceptExternalDrop(e.dataTransfer) && dragging?.kind !== 'library-asset') return;
            e.preventDefault();
            setDropTargetKey('pane-active');
          }}
          onDragLeave={(e) => {
            if (
              dropTargetKey === 'pane-active' &&
              !e.currentTarget.contains(e.relatedTarget as Node | null)
            ) {
              setDropTargetKey(null);
            }
          }}
          onDrop={(e) => {
            if (dropTargetKey === 'pane-active') setDropTargetKey(null);
            const expPayload = readPayload(e);
            const targetFolderForLib =
              activeFolderId ?? (path === '/desktop' ? DESKTOP_ASSET_FOLDER_ID : undefined);
            if (expPayload) {
              if (expPayload.kind === 'folder') {
                e.preventDefault();
                e.stopPropagation();
                setDragging(null);
                if (path !== `/folders/${expPayload.id}`) {
                  onMoveFolderToPath(expPayload.id, path);
                }
                return;
              }
              if (expPayload.kind === 'library-asset') {
                if (!activeFolderId && path !== '/cartridges' && path !== '/desktop') return;
                e.preventDefault();
                e.stopPropagation();
                onMoveLibraryAsset?.(expPayload.id, targetFolderForLib);
                setDragging(null);
                return;
              }
              if (expPayload.kind === 'app' || expPayload.kind === 'project') {
                e.preventDefault();
                e.stopPropagation();
                setDragging(null);
                if (activeFolderId) {
                  onMoveItemsToFolder(activeFolderId, [expPayload.id]);
                  return;
                }
                if (expPayload.sourceFolderId) {
                  onRemoveItemFromFolder(expPayload.sourceFolderId, expPayload.id, false);
                }
                return;
              }
            }
            if (!activeFolderId && path !== '/cartridges' && path !== '/desktop') return;
            if (handleExternalOrLibraryDropToFolder(targetFolderForLib, e)) {
              e.preventDefault();
              e.stopPropagation();
            }
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedKey(null);
              setRenamingTarget(null);
            }
          }}
        >
          {entries.length === 0 ? (
            <div className="neu-inset-sm flex h-full min-h-[190px] flex-col items-center justify-center gap-2 p-6 text-center">
              <p className="text-xs font-semibold text-[var(--craft-text)]">This folder is empty</p>
              <p className="max-w-[320px] text-[11px] text-[var(--craft-text-muted)]">
                Right-click to create subfolders, drag Project Assets or PNG/TXT files directly here, or use Save to PULSAR inside any tool.
              </p>
              <button
                type="button"
                onClick={() => onRequestNewFolder(path)}
                className="neu-btn mt-1 flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-[var(--craft-accent)] cursor-pointer"
              >
                <FolderPlus size={12} />
                <span>+ New Folder</span>
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(122px,1fr))] gap-2.5">
              {entries.map((entry) => {
                const isSelected = selectedKey === entry.key;
                const folder = entry.folder;
                const libAsset = entry.libraryAsset;
                const isProjectEntry = entry.kind === 'active-cart' || entry.kind === 'user-cart';
                const isRenamingThis = Boolean(
                  (folder && renamingTarget?.kind === 'folder' && renamingTarget.id === folder.id) ||
                    (isProjectEntry &&
                      renamingTarget?.kind === 'project' &&
                      renamingTarget.id === (entry.projectId ?? cartridge.id)) ||
                    (libAsset &&
                      renamingTarget?.kind === 'library-asset' &&
                      renamingTarget.id === libAsset.id)
                );
                const isDropHere = Boolean(folder && dropTargetKey === `tile-folder-${folder.id}`);
                const isStaticDirDrop = Boolean(
                  entry.kind === 'dir' &&
                    entry.targetPath &&
                    dropTargetKey === `tile-dir-${entry.targetPath}`
                );
                const isDraggable =
                  ((entry.kind === 'tool' || entry.kind === 'cartridge') && Boolean(entry.appId)) ||
                  (isProjectEntry && Boolean(entry.projectId)) ||
                  (entry.kind === 'library-asset' && Boolean(libAsset)) ||
                  (entry.kind === 'folder' && Boolean(folder));

                return (
                  <div
                    key={entry.key}
                    role="button"
                    tabIndex={0}
                    draggable={isDraggable && !isRenamingThis}
                    onContextMenu={(e) => openItemContextMenu(entry, e)}
                    onDragStart={(e) => {
                      if (libAsset) {
                        const payload: DragPayload = {
                          kind: 'library-asset',
                          id: libAsset.id,
                          sourceFolderId: activeFolderId,
                        };
                        setDragging(payload);
                        e.dataTransfer.setData('application/x-craft-explorer', JSON.stringify(payload));
                        e.dataTransfer.setData(
                          LIBRARY_ASSET_DRAG_MIME,
                          serializeLibraryAssetDragData({
                            source: 'library',
                            libraryAssetId: libAsset.id,
                            asset: libAsset,
                          })
                        );
                        e.dataTransfer.effectAllowed = 'copyMove';
                      } else if ((entry.kind === 'tool' || entry.kind === 'cartridge') && entry.appId) {
                        const payload: DragPayload = {
                          kind: 'app',
                          id: entry.appId,
                          sourceFolderId: activeFolderId,
                        };
                        setDragging(payload);
                        e.dataTransfer.setData('application/x-craft-explorer', JSON.stringify(payload));
                        e.dataTransfer.effectAllowed = 'move';
                      } else if (isProjectEntry && entry.projectId) {
                        const payload: DragPayload = {
                          kind: 'project',
                          id: entry.projectId,
                          sourceFolderId: activeFolderId,
                        };
                        setDragging(payload);
                        e.dataTransfer.setData('application/x-craft-explorer', JSON.stringify(payload));
                        e.dataTransfer.effectAllowed = 'move';
                      } else if (entry.kind === 'folder' && folder) {
                        const payload: DragPayload = { kind: 'folder', id: folder.id };
                        setDragging(payload);
                        e.dataTransfer.setData('application/x-craft-explorer', JSON.stringify(payload));
                        e.dataTransfer.effectAllowed = 'move';
                      }
                    }}
                    onDragOver={
                      folder
                        ? (e) => {
                            if (
                              (dragging &&
                                (dragging.kind === 'app' ||
                                  dragging.kind === 'project' ||
                                  dragging.kind === 'library-asset' ||
                                  dragging.id !== folder.id)) ||
                              hasExplorerDragType(e.dataTransfer) ||
                              canAcceptExternalDrop(e.dataTransfer)
                            ) {
                              e.preventDefault();
                              e.stopPropagation();
                              setDropTargetKey(`tile-folder-${folder.id}`);
                            }
                          }
                        : entry.kind === 'dir' && entry.targetPath === '/trash'
                          ? (e) => {
                              if (
                                canDropPayloadOnTrash(dragging) ||
                                (!dragging && hasExplorerDragType(e.dataTransfer))
                              ) {
                                e.preventDefault();
                                setDropTargetKey('tile-dir-/trash');
                              }
                            }
                          : entry.kind === 'dir' && entry.targetPath
                            ? (e) => {
                                const canDropDir =
                                  dragging?.kind === 'folder' ||
                                  ((dragging?.kind === 'app' || dragging?.kind === 'project') &&
                                    Boolean(dragging.sourceFolderId)) ||
                                  (dragging?.kind === 'library-asset' &&
                                    (entry.targetPath === '/cartridges' ||
                                      entry.targetPath === '/desktop')) ||
                                  hasExplorerDragType(e.dataTransfer) ||
                                  ((entry.targetPath === '/cartridges' ||
                                    entry.targetPath === '/desktop') &&
                                    canAcceptExternalDrop(e.dataTransfer));
                                if (canDropDir) {
                                  e.preventDefault();
                                  setDropTargetKey(`tile-dir-${entry.targetPath}`);
                                }
                              }
                            : undefined
                    }
                    onDragLeave={
                      folder
                        ? () => {
                            if (dropTargetKey === `tile-folder-${folder.id}`) setDropTargetKey(null);
                          }
                        : entry.kind === 'dir' && entry.targetPath
                          ? () => {
                              if (dropTargetKey === `tile-dir-${entry.targetPath}`) {
                                setDropTargetKey(null);
                              }
                            }
                          : undefined
                    }
                    onDrop={
                      folder
                        ? (e) => handleDropOnFolder(folder.id, e)
                        : entry.kind === 'dir' && entry.targetPath
                          ? (e) => handleDropOnDirectory(entry.targetPath!, e)
                          : undefined
                    }
                    onClick={() => setSelectedKey(entry.key)}
                    onDoubleClick={() => {
                      if (!isRenamingThis) activateEntry(entry);
                    }}
                    onKeyDown={(e) => {
                      if (isRenamingThis) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        activateEntry(entry);
                      }
                    }}
                    className={`group relative flex flex-col items-center gap-1.5 rounded-xl border p-2 text-center outline-none focus-visible:ring-2 focus-visible:ring-[var(--craft-accent)] transition-colors cursor-pointer ${
                      clipboard?.mode === 'cut' &&
                      (clipboard.id === libAsset?.id ||
                        clipboard.id === folder?.id ||
                        clipboard.id === entry.projectId ||
                        clipboard.id === entry.appId)
                        ? 'opacity-55'
                        : ''
                    } ${
                      isStaticDirDrop && entry.targetPath === '/trash'
                        ? 'border-rose-500 bg-rose-500/20 ring-2 ring-rose-500 scale-[1.03]'
                        : isDropHere || isStaticDirDrop
                          ? 'border-[var(--craft-accent)] bg-[var(--craft-drop-bg)] ring-2 ring-[var(--craft-accent)] scale-[1.03]'
                          : isSelected
                            ? 'border-[var(--craft-select-border)] bg-[var(--craft-select-bg)]'
                            : 'border-transparent hover:border-[var(--craft-divider)] hover:bg-[var(--craft-surface)]/75'
                    }`}
                  >
                    {/* Quick Hover Rename & Delete Buttons on User Folders / User Projects / Library Assets */}
                    {((folder && !isSystemAssetFolderId(folder.id) && !isRenamingThis) ||
                      (libAsset && !isRenamingThis) ||
                      (isProjectEntry && (onRenameProject || onRenameCartridge) && !isRenamingThis)) && (
                      <div className="absolute right-1 top-1 z-10 flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedKey(entry.key);
                            if (folder) startRename(folder);
                            else if (libAsset) startRenameLibraryAsset(libAsset);
                            else {
                              startRenameProject({
                                id: entry.projectId ?? cartridge.id,
                                title: entry.label,
                                isActive: entry.kind === 'active-cart',
                              });
                            }
                          }}
                          title={folder ? 'Rename Folder' : libAsset ? 'Rename Document' : 'Rename Project'}
                          aria-label={`Rename ${entry.label}`}
                          className="flex h-5 w-5 items-center justify-center rounded-md bg-[var(--craft-elevated)] text-[var(--craft-text-muted)] hover:text-[var(--craft-accent)] shadow-xs cursor-pointer"
                        >
                          <Pencil size={10} />
                        </button>
                        {folder && canDeleteUserFolder(folder) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteFolder(folder.id);
                              if (selectedKey === entry.key) setSelectedKey(null);
                            }}
                            title="Move Folder to Trash"
                            aria-label={`Move ${folder.name} to Trash`}
                            className="flex h-5 w-5 items-center justify-center rounded-md bg-[var(--craft-elevated)] text-[var(--craft-text-muted)] hover:text-rose-600 shadow-xs cursor-pointer"
                          >
                            <Trash2 size={10} />
                          </button>
                        )}
                        {libAsset && onDeleteLibraryAsset && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteLibraryAsset(libAsset.id);
                              if (selectedKey === entry.key) setSelectedKey(null);
                            }}
                            title="Delete from PULSAR Library"
                            aria-label={`Delete ${libAsset.name}`}
                            className="flex h-5 w-5 items-center justify-center rounded-md bg-[var(--craft-elevated)] text-[var(--craft-text-muted)] hover:text-rose-600 shadow-xs cursor-pointer"
                          >
                            <Trash2 size={10} />
                          </button>
                        )}
                        {isProjectEntry && projects.length > 1 && onDeleteProject && entry.projectId && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteProject(entry.projectId!);
                              if (selectedKey === entry.key) setSelectedKey(null);
                            }}
                            title="Delete Project"
                            aria-label={`Delete ${entry.label}`}
                            className="flex h-5 w-5 items-center justify-center rounded-md bg-[var(--craft-elevated)] text-[var(--craft-text-muted)] hover:text-rose-600 shadow-xs cursor-pointer"
                          >
                            <Trash2 size={10} />
                          </button>
                        )}
                      </div>
                    )}
                    {entry.kind === 'active-cart' && !isRenamingThis && (
                      <span className="pointer-events-none absolute left-1 top-1 z-10 border border-[var(--craft-ink-border)] bg-emerald-600 px-1 py-[1px] font-mono-tech text-[8px] font-bold leading-none tracking-wide text-white shadow-sm">
                        ACTIVE
                      </span>
                    )}

                    {/* Entry Artwork: Folders = Drawers, Built-in Tools = CraftToolIcon, Library Docs = AssetPreviewThumb, Cartridges = CraftCartridgeIcon */}
                    <div className="flex h-[68px] w-full items-center justify-center">
                      {entry.kind === 'dir' && entry.targetPath === '/trash' ? (
                        <CraftTrashIcon
                          size="md"
                          count={trashedItems.length}
                          selected={isSelected}
                          isDropTarget={isStaticDirDrop}
                        />
                      ) : entry.kind === 'dir' && entry.targetPath === '/dh0' ? (
                        <CraftToolIcon appId="craft-drive" size="lg" selected={isSelected} />
                      ) : entry.kind === 'dir' ? (
                        <CraftDrawerArtwork
                          uid={`exp-dir-${entry.key}`}
                          color={
                            entry.targetPath === '/cartridges'
                              ? 'red'
                              : 'blue'
                          }
                          useThemeAccent={entry.targetPath === '/system' || entry.targetPath === '/system/tools'}
                          count={entry.targetPath === '/system/tools' ? standardTools.length : 2}
                          width={62}
                          height={55}
                          selected={isSelected}
                          isDropTarget={isStaticDirDrop}
                          className="drop-shadow-[0_3px_4px_rgba(22,30,46,0.25)]"
                        />
                      ) : entry.kind === 'folder' && folder ? (
                        <CraftDrawerArtwork
                          uid={`exp-fld-${folder.id}`}
                          color={folder.color}
                          count={countValidFolderItems(folder)}
                          width={62}
                          height={55}
                          selected={isSelected}
                          isDropTarget={isDropHere}
                          className="drop-shadow-[0_3px_4px_rgba(22,30,46,0.25)]"
                        />
                      ) : libAsset ? (
                        <AssetPreviewThumb asset={libAsset} sizeVariant="tile" />
                      ) : entry.kind === 'tool' && entry.appId ? (
                        <CraftToolIcon appId={entry.appId} size="lg" selected={isSelected} />
                      ) : (
                        <CraftCartridgeIcon
                          iconKey={entry.iconKey || 'tool'}
                          variant={resolveCartridgeVariant(
                            entry.projectId || entry.appId || entry.key,
                            false,
                            undefined,
                            entry.cartridgeColor
                          )}
                          coverDataUrl={entry.coverDataUrl}
                          size="lg"
                          selected={isSelected}
                        />
                      )}
                    </div>

                    {isRenamingThis ? (
                      <input
                        ref={renameInputRef}
                        type="text"
                        maxLength={isProjectEntry ? 64 : libAsset ? 48 : 32}
                        value={renameDraft}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={commitRename}
                        onKeyDown={(e) => {
                          e.stopPropagation();
                          if (e.key === 'Enter') commitRename();
                          if (e.key === 'Escape') setRenamingTarget(null);
                        }}
                        className="w-full rounded border border-[var(--craft-accent)] bg-white px-1 py-0.5 text-center font-mono-tech text-[10px] font-semibold text-slate-900 outline-none"
                      />
                    ) : (
                      <span
                        className={`line-clamp-2 max-w-full break-words rounded px-1.5 py-0.5 text-center font-mono-tech text-[10px] font-semibold uppercase tracking-wide leading-tight ${
                          isSelected
                            ? 'bg-[var(--craft-accent)] text-white'
                            : 'text-[var(--craft-text)]'
                        }`}
                      >
                        {entry.label}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-1">
              {entries.map((entry) => {
                const isSelected = selectedKey === entry.key;
                const folder = entry.folder;
                const libAsset = entry.libraryAsset;
                const isProjectEntry = entry.kind === 'active-cart' || entry.kind === 'user-cart';
                const isRenamingThis = Boolean(
                  (folder && renamingTarget?.kind === 'folder' && renamingTarget.id === folder.id) ||
                    (isProjectEntry &&
                      renamingTarget?.kind === 'project' &&
                      renamingTarget.id === (entry.projectId ?? cartridge.id)) ||
                    (libAsset &&
                      renamingTarget?.kind === 'library-asset' &&
                      renamingTarget.id === libAsset.id)
                );
                const isDropHere = Boolean(folder && dropTargetKey === `row-folder-${folder.id}`);
                const isStaticDirDrop = Boolean(
                  entry.kind === 'dir' &&
                    entry.targetPath &&
                    dropTargetKey === `row-dir-${entry.targetPath}`
                );
                const isDraggable =
                  ((entry.kind === 'tool' || entry.kind === 'cartridge') && Boolean(entry.appId)) ||
                  (isProjectEntry && Boolean(entry.projectId)) ||
                  (entry.kind === 'library-asset' && Boolean(libAsset)) ||
                  (entry.kind === 'folder' && Boolean(folder));

                return (
                  <div
                    key={entry.key}
                    role="button"
                    tabIndex={0}
                    draggable={isDraggable && !isRenamingThis}
                    onContextMenu={(e) => openItemContextMenu(entry, e)}
                    onDragStart={(e) => {
                      if (libAsset) {
                        const payload: DragPayload = {
                          kind: 'library-asset',
                          id: libAsset.id,
                          sourceFolderId: activeFolderId,
                        };
                        setDragging(payload);
                        e.dataTransfer.setData('application/x-craft-explorer', JSON.stringify(payload));
                        e.dataTransfer.setData(
                          LIBRARY_ASSET_DRAG_MIME,
                          serializeLibraryAssetDragData({
                            source: 'library',
                            libraryAssetId: libAsset.id,
                            asset: libAsset,
                          })
                        );
                        e.dataTransfer.effectAllowed = 'copyMove';
                      } else if ((entry.kind === 'tool' || entry.kind === 'cartridge') && entry.appId) {
                        const payload: DragPayload = {
                          kind: 'app',
                          id: entry.appId,
                          sourceFolderId: activeFolderId,
                        };
                        setDragging(payload);
                        e.dataTransfer.setData('application/x-craft-explorer', JSON.stringify(payload));
                        e.dataTransfer.effectAllowed = 'move';
                      } else if (isProjectEntry && entry.projectId) {
                        const payload: DragPayload = {
                          kind: 'project',
                          id: entry.projectId,
                          sourceFolderId: activeFolderId,
                        };
                        setDragging(payload);
                        e.dataTransfer.setData('application/x-craft-explorer', JSON.stringify(payload));
                        e.dataTransfer.effectAllowed = 'move';
                      } else if (entry.kind === 'folder' && folder) {
                        const payload: DragPayload = { kind: 'folder', id: folder.id };
                        setDragging(payload);
                        e.dataTransfer.setData('application/x-craft-explorer', JSON.stringify(payload));
                        e.dataTransfer.effectAllowed = 'move';
                      }
                    }}
                    onDragOver={
                      folder
                        ? (e) => {
                            if (
                              (dragging &&
                                (dragging.kind === 'app' ||
                                  dragging.kind === 'project' ||
                                  dragging.kind === 'library-asset' ||
                                  dragging.id !== folder.id)) ||
                              hasExplorerDragType(e.dataTransfer) ||
                              canAcceptExternalDrop(e.dataTransfer)
                            ) {
                              e.preventDefault();
                              e.stopPropagation();
                              setDropTargetKey(`row-folder-${folder.id}`);
                            }
                          }
                        : entry.kind === 'dir' && entry.targetPath === '/trash'
                          ? (e) => {
                              if (
                                canDropPayloadOnTrash(dragging) ||
                                (!dragging && hasExplorerDragType(e.dataTransfer))
                              ) {
                                e.preventDefault();
                                setDropTargetKey('row-dir-/trash');
                              }
                            }
                          : entry.kind === 'dir' && entry.targetPath
                            ? (e) => {
                                const canDropDir =
                                  dragging?.kind === 'folder' ||
                                  ((dragging?.kind === 'app' || dragging?.kind === 'project') &&
                                    Boolean(dragging.sourceFolderId)) ||
                                  (dragging?.kind === 'library-asset' &&
                                    (entry.targetPath === '/cartridges' ||
                                      entry.targetPath === '/desktop')) ||
                                  hasExplorerDragType(e.dataTransfer) ||
                                  ((entry.targetPath === '/cartridges' ||
                                    entry.targetPath === '/desktop') &&
                                    canAcceptExternalDrop(e.dataTransfer));
                                if (canDropDir) {
                                  e.preventDefault();
                                  setDropTargetKey(`row-dir-${entry.targetPath}`);
                                }
                              }
                            : undefined
                    }
                    onDragLeave={
                      folder
                        ? () => {
                            if (dropTargetKey === `row-folder-${folder.id}`) setDropTargetKey(null);
                          }
                        : entry.kind === 'dir' && entry.targetPath
                          ? () => {
                              if (dropTargetKey === `row-dir-${entry.targetPath}`) {
                                setDropTargetKey(null);
                              }
                            }
                          : undefined
                    }
                    onDrop={
                      folder
                        ? (e) => handleDropOnFolder(folder.id, e)
                        : entry.kind === 'dir' && entry.targetPath
                          ? (e) => handleDropOnDirectory(entry.targetPath!, e)
                          : undefined
                    }
                    onClick={() => setSelectedKey(entry.key)}
                    onDoubleClick={() => {
                      if (!isRenamingThis) activateEntry(entry);
                    }}
                    onKeyDown={(e) => {
                      if (isRenamingThis) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        activateEntry(entry);
                      }
                    }}
                    className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-[var(--craft-accent)] transition-colors cursor-pointer ${
                      clipboard?.mode === 'cut' &&
                      (clipboard.id === libAsset?.id ||
                        clipboard.id === folder?.id ||
                        clipboard.id === entry.projectId ||
                        clipboard.id === entry.appId)
                        ? 'opacity-55'
                        : ''
                    } ${
                      isStaticDirDrop && entry.targetPath === '/trash'
                        ? 'bg-rose-500/20 ring-2 ring-rose-500'
                        : isDropHere || isStaticDirDrop
                          ? 'bg-[var(--craft-drop-bg)] ring-2 ring-[var(--craft-accent)]'
                          : isSelected
                            ? 'bg-[var(--craft-select-bg)] ring-1 ring-[var(--craft-select-border)]'
                            : 'hover:bg-[var(--craft-surface)]/80'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {entry.kind === 'folder' && folder ? (
                        <Folder
                          size={14}
                          style={{
                            color: getFolderColorPalette(folder.color).strip,
                            fill: `${getFolderColorPalette(folder.color).swatch}33`,
                          }}
                          className="shrink-0"
                        />
                      ) : entry.kind === 'dir' && entry.targetPath === '/trash' ? (
                        <Trash2 size={14} className="shrink-0 text-[var(--craft-danger)]" />
                      ) : entry.kind === 'dir' && entry.targetPath === '/dh0' ? (
                        <HardDrive size={14} className="shrink-0 text-emerald-500" />
                      ) : entry.kind === 'dir' ? (
                        <Folder
                          size={14}
                          style={{
                            color:
                              entry.targetPath === '/cartridges'
                                ? '#D9264B'
                                : entry.targetPath === '/desktop'
                                  ? '#0EA5E9'
                                  : 'var(--craft-accent)',
                          }}
                          className="shrink-0"
                        />
                      ) : libAsset ? (
                        <AssetPreviewThumb asset={libAsset} sizeVariant="compact" interactiveAudio={false} />
                      ) : entry.kind === 'tool' && entry.appId ? (
                        <div className="scale-[0.58] -my-2 -mx-1.5 shrink-0">
                          <CraftToolIcon appId={entry.appId} size="sm" />
                        </div>
                      ) : (
                        <CraftCartridgeIcon
                          iconKey={entry.iconKey || 'tool'}
                          variant={resolveCartridgeVariant(
                            entry.projectId || entry.appId || entry.key,
                            false,
                            undefined,
                            entry.cartridgeColor
                          )}
                          coverDataUrl={entry.coverDataUrl}
                          size="xs"
                        />
                      )}

                      {isRenamingThis ? (
                        <input
                          ref={renameInputRef}
                          data-esc-local="true"
                          type="text"
                          maxLength={isProjectEntry ? 64 : libAsset ? 48 : 32}
                          value={renameDraft}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={commitRename}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter') commitRename();
                            if (e.key === 'Escape') setRenamingTarget(null);
                          }}
                          className="w-36 rounded border border-[var(--craft-accent)] bg-white px-1.5 py-0.5 font-mono-tech text-[11px] font-semibold text-slate-900 outline-none"
                        />
                      ) : (
                        <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-wide text-[var(--craft-text)] truncate">
                          {entry.label}
                        </span>
                      )}
                      <span className="text-[10px] text-[var(--craft-text-muted)] truncate">
                        {entry.subtitle}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {libAsset && (
                        <>
                          {isWallpaperLibraryAsset(libAsset)
                            ? onSetLibraryAssetAsWallpaper && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSetLibraryAssetAsWallpaper(libAsset);
                                  }}
                                  title="Set as desktop wallpaper"
                                  className="neu-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--craft-accent)] cursor-pointer"
                                >
                                  <ImageIcon size={10} />
                                  <span>Wallpaper</span>
                                </button>
                              )
                            : onUseLibraryAssetInProject && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onUseLibraryAssetInProject(libAsset);
                                  }}
                                  title="Save to current Project Assets"
                                  className="neu-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--craft-accent)] cursor-pointer"
                                >
                                  <Plus size={10} />
                                  <span>Project</span>
                                </button>
                              )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startRenameLibraryAsset(libAsset);
                            }}
                            title="Rename Document"
                            className="neu-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
                          >
                            <Pencil size={10} />
                          </button>
                          {onDeleteLibraryAsset && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteLibraryAsset(libAsset.id);
                                if (selectedKey === entry.key) setSelectedKey(null);
                              }}
                              title="Delete Document"
                              className="neu-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] text-[var(--craft-text-muted)] hover:text-[var(--craft-danger)] cursor-pointer"
                            >
                              <Trash2 size={10} />
                            </button>
                          )}
                        </>
                      )}
                      {isProjectEntry && (onRenameProject || onRenameCartridge) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            startRenameProject({
                              id: entry.projectId ?? cartridge.id,
                              title: entry.label,
                              isActive: entry.kind === 'active-cart',
                            });
                          }}
                          title="Rename Project"
                          aria-label={`Rename ${entry.label}`}
                          className="neu-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
                        >
                          <Pencil size={10} />
                        </button>
                      )}
                      {isProjectEntry && projects.length > 1 && onDeleteProject && entry.projectId && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteProject(entry.projectId!);
                            if (selectedKey === entry.key) setSelectedKey(null);
                          }}
                          title="Delete Project"
                          aria-label={`Delete ${entry.label}`}
                          className="neu-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] text-[var(--craft-text-muted)] hover:text-[var(--craft-danger)] cursor-pointer"
                        >
                          <Trash2 size={10} />
                        </button>
                      )}
                      {folder && !isSystemAssetFolderId(folder.id) && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startRename(folder);
                            }}
                            title="Rename Folder"
                            className="neu-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
                          >
                            <Pencil size={10} />
                          </button>
                          {canDeleteUserFolder(folder) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteFolder(folder.id);
                                if (selectedKey === entry.key) setSelectedKey(null);
                              }}
                              title="Move Folder to Trash"
                              className="neu-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] text-[var(--craft-text-muted)] hover:text-[var(--craft-danger)] cursor-pointer"
                            >
                              <Trash2 size={10} />
                            </button>
                          )}
                        </>
                      )}
                      {canDeleteCartridgeEntry(entry) && entry.appId && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteCartridge(entry.appId!);
                            if (selectedKey === entry.key) setSelectedKey(null);
                          }}
                          title={`Move ${entry.label} to Trash`}
                          aria-label={`Move ${entry.label} to Trash`}
                          className="neu-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] text-[var(--craft-text-muted)] hover:text-[var(--craft-danger)] cursor-pointer"
                        >
                          <Trash2 size={10} />
                        </button>
                      )}
                      {(entry.kind === 'tool' || entry.kind === 'cartridge') && entry.appId && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onTogglePinDesktop(entry.appId!);
                          }}
                          className={`neu-btn inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                            entry.pinned
                              ? 'text-[var(--craft-accent)]'
                              : 'text-[var(--craft-text-muted)]'
                          }`}
                        >
                          {entry.pinned ? <PinOff size={10} /> : <Pin size={10} />}
                          <span>{entry.pinned ? 'Unpin' : 'Sidebar'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          activateEntry(entry);
                        }}
                        className="neu-btn inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-[var(--craft-accent)] cursor-pointer"
                      >
                        <Play size={9} fill="currentColor" />
                        <span>Open</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
        )}
      </div>

      {path !== '/trash' && path !== '/dh0' && (
        <ExplorerStatusBar
          dragging={dragging}
          selectedEntry={selectedEntry}
          entryCount={entries.length}
          displayPath={displayPath}
        />
      )}

      {onImportFilesToFolder && (
        <input
          ref={fileUploadRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif,.txt,.md,.json,.mod"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              const targetFid =
                activeFolderId ?? (path === '/desktop' ? DESKTOP_ASSET_FOLDER_ID : undefined);
              onImportFilesToFolder(e.target.files, targetFid);
            }
            e.target.value = '';
          }}
        />
      )}
    </div>
  );
}
