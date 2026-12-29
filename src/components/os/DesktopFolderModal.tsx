import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Eye,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  Pencil,
  Plus,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import {
  LIBRARY_ASSET_DRAG_MIME,
  parseLibraryAssetDragData,
  serializeLibraryAssetDragData,
  type LibraryDragPayload,
} from '../../lib/projectAssets';
import { isSystemAssetFolderId, isWallpaperLibraryAsset } from '../../lib/systemAssets';
import {
  FOLDER_COLOR_OPTIONS,
  getFolderColorPalette,
  type CartridgeShellColor,
  type DesktopFolder,
  type DesktopShortcut,
  type ExplorerPath,
  type FolderColor,
  type LibraryAsset,
  type OsClipboardItem,
} from '../../types/craft';
import type { ContextMenuState } from './ContextMenu';
import { AssetPreviewThumb } from './AssetPreviewThumb';
import { CraftCartridgeIcon, resolveCartridgeVariant } from './CraftCartridgeIcon';
import { CraftToolIcon } from './CraftToolIcon';
import { CraftDrawerArtwork } from './DesktopFolderIcon';
import { useDraggableDialog } from '../../os/hooks/useDraggableDialog';
import type { ExplorerDragPayload } from '../apps/explorer/explorerUtils';

const SPRING_OPEN = { type: 'spring' as const, stiffness: 420, damping: 28, mass: 0.78 };
const EXIT_ANIM = {
  scale: 0.88,
  y: 12,
  opacity: 0,
  transition: { duration: 0.18, ease: [0.4, 0, 0.6, 1] as const },
};

export const STARTER_LIBRARY_SUBFOLDERS: Array<{ name: string; color: FolderColor }> = [
  { name: 'SFX', color: 'yellow' },
  { name: 'Music', color: 'green' },
  { name: 'Sprites', color: 'red' },
  { name: 'Logos', color: 'violet' },
  { name: 'Backdrops', color: 'blue' },
  { name: 'Text', color: 'blue' },
  { name: 'Code', color: 'green' },
];

interface CreateFolderDialogProps {
  open: boolean;
  initialCount?: number;
  locationLabel?: string;
  onConfirm: (
    name: string,
    color: FolderColor,
    subfolders?: Array<{ name: string; color?: FolderColor }>
  ) => void;
  onCancel: () => void;
}

export function CreateFolderDialog({
  open,
  initialCount = 0,
  locationLabel = '/desktop',
  onConfirm,
  onCancel,
}: CreateFolderDialogProps) {
  const [name, setName] = useState('New Folder');
  const [color, setColor] = useState<FolderColor>('blue');
  const [createStarterSubs, setCreateStarterSubs] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { dialogRef, handleTitlePointerDown, dragStyle } = useDraggableDialog<HTMLDivElement>(open);

  useEffect(() => {
    if (!open) return;
    setName(initialCount > 0 ? 'My Collection' : 'New Folder');
    setColor('blue');
    setCreateStarterSubs(false);
    window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 20);
  }, [open, initialCount]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  const activePalette = getFolderColorPalette(color);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(
      name.trim() || 'New Folder',
      color,
      createStarterSubs ? STARTER_LIBRARY_SUBFOLDERS : undefined
    );
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="pointer-events-none fixed inset-0 z-[940] flex items-center justify-center p-4">
          <div ref={dialogRef} style={dragStyle} className="pointer-events-auto w-full max-w-sm">
            <motion.div
              role="dialog"
              aria-modal="false"
              aria-label="Create New Folder"
              initial={{ scale: 0.91, y: 18, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={EXIT_ANIM}
              transition={SPRING_OPEN}
              className="neu-window neu-window-focused overflow-hidden"
            >
              <div
                onPointerDown={handleTitlePointerDown}
                className="craft-titlebar-active flex h-9 items-center justify-between px-2.5 select-none cursor-grab active:cursor-grabbing"
              >
                <div className="flex items-center gap-2">
                  <FolderPlus size={14} style={{ color: activePalette.titleIcon }} />
                  <span className="font-pixel text-[11px] font-bold text-white">Create New Folder</span>
                </div>
                <button
                  type="button"
                  onClick={onCancel}
                  aria-label="Close"
                  className="craft-titlebar-btn flex h-[22px] w-[22px] items-center justify-center hover:bg-[var(--craft-danger)] hover:text-white cursor-pointer"
                >
                  <X size={11} strokeWidth={2.8} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3 bg-[var(--craft-elevated)] p-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-[11px] font-semibold text-[var(--craft-text)]">
                      Folder Name
                    </label>
                    <span className="max-w-[190px] truncate rounded bg-[var(--craft-surface)] px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold text-[var(--craft-text-muted)]">
                      {locationLabel}
                    </span>
                  </div>
                  <input
                    ref={inputRef}
                    type="text"
                    required
                    maxLength={32}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Mein Stuff"
                    className="neu-inset-sm w-full px-3 py-2 text-xs font-medium text-[var(--craft-text)] outline-none"
                  />
                  {initialCount > 0 && (
                    <p className="text-[10px] text-[var(--craft-text-muted)]">
                      {initialCount} selected disks will be moved directly into this folder.
                    </p>
                  )}
                </div>

                {/* Preset Starter Subfolders */}
                <div className="neu-inset-sm space-y-2 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold text-[var(--craft-text)]">
                      Library Template
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setName('Mein Stuff');
                        setColor('yellow');
                        setCreateStarterSubs(true);
                      }}
                      className="neu-btn px-2 py-0.5 font-mono-tech text-[10px] font-bold text-[var(--craft-accent)] cursor-pointer"
                    >
                      Mein Stuff + Subfolders
                    </button>
                  </div>
                  <label className="flex items-start gap-2 text-[10.5px] leading-snug text-[var(--craft-text-muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createStarterSubs}
                      onChange={(e) => setCreateStarterSubs(e.target.checked)}
                      className="mt-0.5 accent-[var(--craft-accent)]"
                    />
                    <span>
                      Create starter subfolders ({STARTER_LIBRARY_SUBFOLDERS.map((s) => s.name).join(', ')})
                    </span>
                  </label>
                </div>

                {/* Drawer Color Picker with Live Matte Drawer Preview */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[var(--craft-text)]">
                      Folder Color
                    </span>
                    <span className="font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                      {activePalette.label}
                    </span>
                  </div>
                  <div className="neu-inset-sm flex items-center justify-between gap-3 px-3 py-2">
                    <CraftDrawerArtwork
                      uid="create-folder-preview"
                      color={color}
                      count={initialCount || (createStarterSubs ? 3 : 0)}
                      width={50}
                      height={44}
                      className="shrink-0 drop-shadow-[2px_2px_0_rgba(16,20,28,0.34)]"
                    />
                    <div className="flex items-center gap-2">
                      {FOLDER_COLOR_OPTIONS.map((opt) => {
                        const isSelected = opt.id === color;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setColor(opt.id)}
                            aria-label={opt.label}
                            title={opt.label}
                            style={{ backgroundColor: opt.strip }}
                            className={`flex h-6 w-6 items-center justify-center border-[1.5px] border-[var(--craft-ink-border)] transition-transform cursor-pointer ${
                              isSelected
                                ? 'scale-110 shadow-[2px_2px_0_rgba(16,20,28,0.45)]'
                                : 'opacity-85 hover:opacity-100 hover:scale-105'
                            }`}
                          >
                            {isSelected && <Check size={12} strokeWidth={3} className="text-white" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Local Browser & DH0: Storage Notice */}
                <div className="neu-inset-sm p-3">
                  <div className="flex items-start gap-2.5">
                    <HardDrive size={15} className="mt-0.5 shrink-0 text-[var(--craft-accent)]" />
                    <div className="space-y-1 text-[11px] leading-relaxed text-[var(--craft-text-muted)]">
                      <p className="font-semibold text-[var(--craft-text)]">
                        Local Browser &amp; DH0: Storage
                      </p>
                      <p>
                        Folders and library assets are saved automatically in your browser (IndexedDB) and mirrored to your mounted <strong className="text-[var(--craft-text)]">DH0:</strong> folder.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onCancel}
                    className="neu-btn px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    style={{ backgroundColor: activePalette.strip }}
                    className="border-[1.5px] border-[var(--craft-ink-border)] px-4 py-1.5 font-pixel text-[10px] font-bold text-white shadow-[inset_1.5px_1.5px_0_rgba(255,255,255,0.35)] hover:brightness-110 transition-all cursor-pointer"
                  >
                    Create Folder
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
}

interface FolderViewerPopoverProps {
  folder: DesktopFolder | null;
  allFolders?: DesktopFolder[];
  libraryAssets?: LibraryAsset[];
  shortcuts: DesktopShortcut[];
  cartridgeColors?: Record<string, CartridgeShellColor>;
  onClose: () => void;
  onNavigateFolder?: (folderId: string) => void;
  onOpenInExplorer?: (folderId: string) => void;
  onRequestNewSubfolder?: (parentPath: ExplorerPath) => void;
  onOpenApp: (id: string) => void;
  onMoveOutToDesktop: (folderId: string, itemId: string) => void;
  onRenameFolder: (folderId: string, nextName: string) => void;
  onChangeColor: (folderId: string, color: FolderColor) => void;
  onDeleteFolder: (folderId: string) => void;
  onDropLibraryPayload?: (payload: LibraryDragPayload, targetFolderId: string) => void;
  onDropExplorerPayload?: (payload: ExplorerDragPayload, targetFolderId: string) => void;
  onImportExternalFilesToFolder?: (files: FileList, targetFolderId: string) => void;
  onUseLibraryAsset?: (asset: LibraryAsset) => void;
  onEditLibraryAsset?: (asset: LibraryAsset) => void;
  onPreviewLibraryWallpaper?: (asset: LibraryAsset) => void;
  onSetLibraryAssetAsWallpaper?: (asset: LibraryAsset) => void;
  onRenameLibraryAsset?: (assetId: string, nextName: string) => void;
  onDeleteLibraryAsset?: (assetId: string) => void;
  clipboard?: OsClipboardItem | null;
  onCutItem?: (item: Omit<OsClipboardItem, 'mode'>) => void;
  onCopyItem?: (item: Omit<OsClipboardItem, 'mode'>) => void;
  onPasteToPath?: (targetPath: ExplorerPath) => void;
  onOpenContextMenu?: (menu: ContextMenuState) => void;
  zIndex?: number;
  focused?: boolean;
  initialOffset?: { x: number; y: number };
  onFocus?: () => void;
}

export function FolderViewerPopover({
  folder,
  allFolders = [],
  libraryAssets = [],
  shortcuts,
  cartridgeColors,
  onClose,
  onNavigateFolder,
  onOpenInExplorer,
  onRequestNewSubfolder,
  onOpenApp,
  onMoveOutToDesktop,
  onRenameFolder,
  onChangeColor,
  onDeleteFolder,
  onDropLibraryPayload,
  onDropExplorerPayload,
  onImportExternalFilesToFolder,
  onUseLibraryAsset,
  onEditLibraryAsset,
  onPreviewLibraryWallpaper,
  onSetLibraryAssetAsWallpaper,
  onRenameLibraryAsset,
  onDeleteLibraryAsset,
  clipboard = null,
  onCutItem,
  onCopyItem,
  onPasteToPath,
  onOpenContextMenu,
  zIndex = 880,
  focused = true,
  initialOffset,
  onFocus,
}: FolderViewerPopoverProps) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [renamingAssetId, setRenamingAssetId] = useState<string | null>(null);
  const [assetRenameDraft, setAssetRenameDraft] = useState('');
  const [bodyDropActive, setBodyDropActive] = useState(false);
  const [subDropId, setSubDropId] = useState<string | null>(null);
  const { dialogRef, handleTitlePointerDown, dragStyle } = useDraggableDialog<HTMLDivElement>(
    folder?.id ?? null,
    initialOffset
  );

  useEffect(() => {
    setEditingTitle(false);
    setRenamingAssetId(null);
    setTitleDraft(folder?.name ?? '');
    setBodyDropActive(false);
    setSubDropId(null);
  }, [folder?.id, folder?.name]);

  useEffect(() => {
    if (!folder || !focused || editingTitle || renamingAssetId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [folder, focused, editingTitle, renamingAssetId, onClose]);

  const childFolders = useMemo(
    () =>
      folder
        ? allFolders.filter((f) => (f.parentPath ?? '/desktop') === `/folders/${folder.id}`)
        : [],
    [allFolders, folder]
  );

  const folderLibraryAssets = useMemo(
    () => (folder ? libraryAssets.filter((a) => a.folderId === folder.id) : []),
    [libraryAssets, folder]
  );

  const parentFolder = useMemo(() => {
    if (!folder?.parentPath?.startsWith('/folders/')) return null;
    const pid = folder.parentPath.slice('/folders/'.length);
    return allFolders.find((f) => f.id === pid) ?? null;
  }, [folder, allFolders]);

  const palette = getFolderColorPalette(folder?.color);
  const containedShortcuts = folder
    ? folder.itemIds
        .map((id) => shortcuts.find((s) => s.id === id))
        .filter((s): s is DesktopShortcut => Boolean(s))
    : [];

  const totalItemCount =
    childFolders.length + containedShortcuts.length + folderLibraryAssets.length;

  const commitTitle = () => {
    if (!folder) return;
    const trimmed = titleDraft.trim();
    if (trimmed) {
      onRenameFolder(folder.id, trimmed);
    }
    setEditingTitle(false);
  };

  const canAcceptHtmlDrop = (dt: DataTransfer | null): boolean => {
    if (!dt) return false;
    const types = Array.from(dt.types ?? []);
    return (
      types.includes('application/x-craft-explorer') ||
      types.includes(LIBRARY_ASSET_DRAG_MIME) ||
      (Boolean(onImportExternalFilesToFolder) && types.includes('Files'))
    );
  };

  const parseExplorerPayload = (dt: DataTransfer): ExplorerDragPayload | null => {
    const raw = dt.getData('application/x-craft-explorer');
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as ExplorerDragPayload;
      return parsed && parsed.id ? parsed : null;
    } catch {
      return null;
    }
  };

  return (
    <AnimatePresence>
      {folder && (
        <div
          style={{ zIndex }}
          className="pointer-events-none fixed inset-0 flex items-center justify-center p-4"
        >
          <div
            ref={dialogRef}
            style={dragStyle}
            onPointerDown={() => onFocus?.()}
            className="pointer-events-auto w-full max-w-md"
          >
            <motion.section
              key={folder.id}
              aria-label={folder.name}
              initial={{ scale: 0.91, y: 18, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={EXIT_ANIM}
              transition={SPRING_OPEN}
              className={`neu-window flex flex-col overflow-hidden ${focused ? 'neu-window-focused' : ''}`}
            >
              <div
                onPointerDown={handleTitlePointerDown}
                className={`${focused ? 'craft-titlebar-active' : 'craft-titlebar-inactive'} flex h-9 shrink-0 items-center justify-between gap-2 px-2.5 select-none cursor-grab active:cursor-grabbing`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  {parentFolder && onNavigateFolder && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => onNavigateFolder(parentFolder.id)}
                      title={`Back to ${parentFolder.name}`}
                      className="craft-titlebar-btn flex h-[22px] w-[22px] shrink-0 items-center justify-center cursor-pointer"
                    >
                      <ArrowLeft size={11} />
                    </button>
                  )}
                  <FolderOpen size={14} style={{ color: palette.titleIcon }} className="shrink-0" />
                  {editingTitle ? (
                    <input
                      type="text"
                      autoFocus
                      maxLength={32}
                      value={titleDraft}
                      onChange={(e) => setTitleDraft(e.target.value)}
                      onBlur={commitTitle}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitTitle();
                        if (e.key === 'Escape') setEditingTitle(false);
                      }}
                      className="w-40 border border-white bg-slate-900 px-1.5 py-0.5 font-mono-tech text-xs font-bold text-white outline-none"
                    />
                  ) : (
                    <h2 className="truncate font-pixel text-[11px] font-bold uppercase text-white">{folder.name}</h2>
                  )}
                  <span className="font-mono-tech tabular-nums shrink-0 text-[10px] text-slate-200">
                    ({totalItemCount})
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close folder"
                    className="craft-titlebar-btn flex h-[22px] w-[22px] items-center justify-center hover:bg-[var(--craft-danger)] hover:text-white cursor-pointer"
                  >
                    <X size={11} strokeWidth={2.8} />
                  </button>
                </div>
              </div>

              {/* Minimal Path Bar */}
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--craft-divider)] bg-[var(--craft-surface)]/80 px-3 py-1.5">
                <span className="truncate font-mono-tech text-[10px] uppercase tracking-wide text-[var(--craft-text-muted)]">
                  {parentFolder ? `${parentFolder.name} / ${folder.name}` : `PULSAR / ${folder.name}`}
                </span>
              </div>

              {/* Contents & Drop Surface */}
              <div
                data-explorer-drop-path={`/folders/${folder.id}`}
                onContextMenu={(e) => {
                  if (!onOpenContextMenu) return;
                  e.preventDefault();
                  e.stopPropagation();
                  const items = [
                    ...(clipboard && onPasteToPath && clipboard.id !== folder.id
                      ? [
                          {
                            id: `fpop-paste-${folder.id}`,
                            label: `Paste "${clipboard.label}"`,
                            icon: <ClipboardPaste size={13} />,
                            accent: true,
                            onSelect: () => onPasteToPath(`/folders/${folder.id}`),
                          },
                          { id: `fpop-div-paste-${folder.id}`, divider: true },
                        ]
                      : []),
                    ...(onRequestNewSubfolder
                      ? [
                          {
                            id: `fpop-new-sub-${folder.id}`,
                            label: '+ New Subfolder',
                            icon: <FolderPlus size={13} />,
                            accent: !(clipboard && onPasteToPath),
                            onSelect: () => onRequestNewSubfolder(`/folders/${folder.id}`),
                          },
                        ]
                      : []),
                    ...(onOpenInExplorer
                      ? [
                          {
                            id: `fpop-exp-${folder.id}`,
                            label: 'Open in Explorer',
                            icon: <ExternalLink size={13} />,
                            onSelect: () => onOpenInExplorer(folder.id),
                          },
                        ]
                      : []),
                  ];
                  if (items.length > 0) {
                    onOpenContextMenu({
                      x: e.clientX,
                      y: e.clientY,
                      title: folder.name,
                      items,
                    });
                  }
                }}
                onDragOver={(e) => {
                  if (!canAcceptHtmlDrop(e.dataTransfer)) return;
                  e.preventDefault();
                  e.stopPropagation();
                  setBodyDropActive(true);
                }}
                onDragLeave={(e) => {
                  if (bodyDropActive && !e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setBodyDropActive(false);
                  }
                }}
                onDrop={(e) => {
                  if (!canAcceptHtmlDrop(e.dataTransfer)) return;
                  e.preventDefault();
                  e.stopPropagation();
                  setBodyDropActive(false);
                  const expPayload = parseExplorerPayload(e.dataTransfer);
                  if (expPayload && onDropExplorerPayload) {
                    onDropExplorerPayload(expPayload, folder.id);
                    return;
                  }
                  const payload = parseLibraryAssetDragData(e.dataTransfer);
                  if (payload && onDropLibraryPayload) {
                    onDropLibraryPayload(payload, folder.id);
                    return;
                  }
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0 && onImportExternalFilesToFolder) {
                    onImportExternalFilesToFolder(e.dataTransfer.files, folder.id);
                  }
                }}
                className={`craft-scroll max-h-[420px] min-h-[220px] overflow-y-auto bg-[var(--craft-elevated)] p-3.5 transition-colors ${
                  bodyDropActive ? 'ring-2 ring-inset ring-[var(--craft-accent)] bg-[var(--craft-drop-bg)]' : ''
                }`}
              >
                {totalItemCount === 0 ? (
                  <div className="neu-inset-sm flex h-[184px] flex-col items-center justify-center gap-1.5 px-4 text-center">
                    <p className="font-pixel text-[11px] font-bold text-[var(--craft-text)]">
                      This folder is empty
                    </p>
                    <p className="font-mono-tech text-[11px] text-[var(--craft-text-muted)]">
                      Drag folders, tools, disks, assets, or PNG/TXT files directly in here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* Child Subfolders */}
                    {childFolders.length > 0 && (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {childFolders.map((sub) => {
                          const subLibCount = libraryAssets.filter((a) => a.folderId === sub.id).length;
                          const subNestedCount = allFolders.filter(
                            (f) => f.parentPath === `/folders/${sub.id}`
                          ).length;
                          const subTotal = sub.itemIds.length + subLibCount + subNestedCount;
                          const isSubDrop = subDropId === sub.id;
                          return (
                            <div
                              key={sub.id}
                              draggable
                              data-explorer-drop-path={`/folders/${sub.id}`}
                              onDragStart={(e) => {
                                const payload: ExplorerDragPayload = { kind: 'folder', id: sub.id };
                                e.dataTransfer.setData(
                                  'application/x-craft-explorer',
                                  JSON.stringify(payload)
                                );
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragOver={(e) => {
                                if (!canAcceptHtmlDrop(e.dataTransfer)) return;
                                e.preventDefault();
                                e.stopPropagation();
                                setSubDropId(sub.id);
                              }}
                              onDragLeave={() => {
                                if (subDropId === sub.id) setSubDropId(null);
                              }}
                              onDrop={(e) => {
                                if (!canAcceptHtmlDrop(e.dataTransfer)) return;
                                e.preventDefault();
                                e.stopPropagation();
                                setSubDropId(null);
                                setBodyDropActive(false);
                                const expPayload = parseExplorerPayload(e.dataTransfer);
                                if (expPayload && onDropExplorerPayload) {
                                  if (expPayload.kind === 'folder' && expPayload.id === sub.id) {
                                    return;
                                  }
                                  onDropExplorerPayload(expPayload, sub.id);
                                  return;
                                }
                                const payload = parseLibraryAssetDragData(e.dataTransfer);
                                if (payload && onDropLibraryPayload) {
                                  onDropLibraryPayload(payload, sub.id);
                                  return;
                                }
                                if (
                                  e.dataTransfer.files &&
                                  e.dataTransfer.files.length > 0 &&
                                  onImportExternalFilesToFolder
                                ) {
                                  onImportExternalFilesToFolder(e.dataTransfer.files, sub.id);
                                }
                              }}
                              onClick={() => onNavigateFolder?.(sub.id)}
                              onContextMenu={(e) => {
                                if (!onOpenContextMenu) return;
                                e.preventDefault();
                                e.stopPropagation();
                                onOpenContextMenu({
                                  x: e.clientX,
                                  y: e.clientY,
                                  title: sub.name,
                                  items: [
                                    {
                                      id: `fsub-open-${sub.id}`,
                                      label: 'Open Folder',
                                      icon: <FolderOpen size={13} />,
                                      accent: true,
                                      onSelect: () => onNavigateFolder?.(sub.id),
                                    },
                                    ...(!isSystemAssetFolderId(sub.id) && onCutItem
                                      ? [
                                          {
                                            id: `fsub-cut-${sub.id}`,
                                            label: 'Cut',
                                            icon: <Scissors size={13} />,
                                            onSelect: () =>
                                              onCutItem({
                                                kind: 'folder',
                                                id: sub.id,
                                                sourceFolderId: folder.id,
                                                label: sub.name,
                                              }),
                                          },
                                        ]
                                      : []),
                                    ...(!isSystemAssetFolderId(sub.id) && onCopyItem
                                      ? [
                                          {
                                            id: `fsub-copy-${sub.id}`,
                                            label: 'Copy',
                                            icon: <Copy size={13} />,
                                            onSelect: () =>
                                              onCopyItem({
                                                kind: 'folder',
                                                id: sub.id,
                                                sourceFolderId: folder.id,
                                                label: sub.name,
                                              }),
                                          },
                                        ]
                                      : []),
                                    ...(clipboard && onPasteToPath && clipboard.id !== sub.id
                                      ? [
                                          {
                                            id: `fsub-paste-${sub.id}`,
                                            label: `Paste "${clipboard.label}"`,
                                            icon: <ClipboardPaste size={13} />,
                                            onSelect: () => onPasteToPath(`/folders/${sub.id}`),
                                          },
                                        ]
                                      : []),
                                    ...(!isSystemAssetFolderId(sub.id)
                                      ? [
                                          { id: `fsub-div-del-${sub.id}`, divider: true },
                                          {
                                            id: `fsub-del-${sub.id}`,
                                            label: 'Move to Trash',
                                            icon: <Trash2 size={13} />,
                                            danger: true,
                                            onSelect: () => onDeleteFolder(sub.id),
                                          },
                                        ]
                                      : []),
                                  ],
                                });
                              }}
                              className={`neu-inset-sm flex flex-col items-center gap-1 p-2 text-center transition-all cursor-grab active:cursor-grabbing ${
                                clipboard?.mode === 'cut' && clipboard.id === sub.id ? 'opacity-55' : ''
                              } ${
                                isSubDrop
                                  ? 'ring-2 ring-[var(--craft-accent)] bg-[var(--craft-drop-bg)] scale-[1.03]'
                                  : 'hover:bg-[var(--craft-surface)]'
                              }`}
                            >
                              <CraftDrawerArtwork
                                uid={`pop-sub-${sub.id}`}
                                color={sub.color}
                                count={subTotal}
                                isDropTarget={isSubDrop}
                                width={46}
                                height={40}
                              />
                              <span className="max-w-full truncate font-mono-tech text-[10px] font-bold uppercase tracking-wide text-[var(--craft-text)]">
                                {sub.name}
                              </span>
                              <span className="font-mono-tech text-[9px] text-[var(--craft-text-muted)]">
                                {subTotal} {subTotal === 1 ? 'item' : 'items'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Library Asset Documents */}
                    {folderLibraryAssets.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {folderLibraryAssets.map((asset) => {
                          const isRenaming = renamingAssetId === asset.id;
                          return (
                            <div
                              key={asset.id}
                              draggable={!isRenaming}
                              onDragStart={(e) => {
                                if (isRenaming) {
                                  e.preventDefault();
                                  return;
                                }
                                const expPayload: ExplorerDragPayload = {
                                  kind: 'library-asset',
                                  id: asset.id,
                                  sourceFolderId: folder.id,
                                };
                                e.dataTransfer.setData(
                                  'application/x-craft-explorer',
                                  JSON.stringify(expPayload)
                                );
                                e.dataTransfer.setData(
                                  LIBRARY_ASSET_DRAG_MIME,
                                  serializeLibraryAssetDragData({
                                    source: 'library',
                                    libraryAssetId: asset.id,
                                    asset,
                                  })
                                );
                                e.dataTransfer.effectAllowed = 'copyMove';
                              }}
                              onContextMenu={(e) => {
                                if (!onOpenContextMenu) return;
                                e.preventDefault();
                                e.stopPropagation();
                                onOpenContextMenu({
                                  x: e.clientX,
                                  y: e.clientY,
                                  title: asset.name,
                                  items: [
                                    ...(isWallpaperLibraryAsset(asset)
                                      ? [
                                          ...(onPreviewLibraryWallpaper
                                            ? [
                                                {
                                                  id: `fasset-preview-${asset.id}`,
                                                  label: 'Preview Image',
                                                  icon: <Eye size={13} />,
                                                  accent: true,
                                                  onSelect: () => onPreviewLibraryWallpaper(asset),
                                                },
                                              ]
                                            : []),
                                          ...(onSetLibraryAssetAsWallpaper
                                            ? [
                                                {
                                                  id: `fasset-wp-${asset.id}`,
                                                  label: 'Set as Wallpaper',
                                                  icon: <ImageIcon size={13} />,
                                                  accent: !onPreviewLibraryWallpaper,
                                                  onSelect: () => onSetLibraryAssetAsWallpaper(asset),
                                                },
                                              ]
                                            : []),
                                        ]
                                      : [
                                          ...(onUseLibraryAsset
                                            ? [
                                                {
                                                  id: `fasset-use-${asset.id}`,
                                                  label: 'Save to Project',
                                                  icon: <Plus size={13} />,
                                                  accent: true,
                                                  onSelect: () => onUseLibraryAsset(asset),
                                                },
                                              ]
                                            : []),
                                          ...(onEditLibraryAsset
                                            ? [
                                                {
                                                  id: `fasset-edit-${asset.id}`,
                                                  label: 'Open / Edit in Tool',
                                                  icon: <ExternalLink size={13} />,
                                                  onSelect: () => onEditLibraryAsset(asset),
                                                },
                                              ]
                                            : []),
                                        ]),
                                    ...(onCutItem || onCopyItem
                                      ? [
                                          { id: `fasset-div-clip-${asset.id}`, divider: true },
                                          ...(onCutItem
                                            ? [
                                                {
                                                  id: `fasset-cut-${asset.id}`,
                                                  label: 'Cut',
                                                  icon: <Scissors size={13} />,
                                                  onSelect: () =>
                                                    onCutItem({
                                                      kind: 'library-asset',
                                                      id: asset.id,
                                                      sourceFolderId: folder.id,
                                                      label: asset.name,
                                                    }),
                                                },
                                              ]
                                            : []),
                                          ...(onCopyItem
                                            ? [
                                                {
                                                  id: `fasset-copy-${asset.id}`,
                                                  label: 'Copy',
                                                  icon: <Copy size={13} />,
                                                  onSelect: () =>
                                                    onCopyItem({
                                                      kind: 'library-asset',
                                                      id: asset.id,
                                                      sourceFolderId: folder.id,
                                                      label: asset.name,
                                                    }),
                                                },
                                              ]
                                            : []),
                                        ]
                                      : []),
                                    ...(onRenameLibraryAsset
                                      ? [
                                          {
                                            id: `fasset-ren-${asset.id}`,
                                            label: 'Rename',
                                            icon: <Pencil size={13} />,
                                            onSelect: () => {
                                              setRenamingAssetId(asset.id);
                                              setAssetRenameDraft(asset.name);
                                            },
                                          },
                                        ]
                                      : []),
                                    ...(onDeleteLibraryAsset
                                      ? [
                                          { id: `fasset-div-del-${asset.id}`, divider: true },
                                          {
                                            id: `fasset-del-${asset.id}`,
                                            label: 'Delete from PULSAR Library',
                                            icon: <Trash2 size={13} />,
                                            danger: true,
                                            onSelect: () => onDeleteLibraryAsset(asset.id),
                                          },
                                        ]
                                      : []),
                                  ],
                                });
                              }}
                              onDoubleClick={() => {
                                if (isRenaming) return;
                                if (isWallpaperLibraryAsset(asset)) {
                                  if (onPreviewLibraryWallpaper) {
                                    onPreviewLibraryWallpaper(asset);
                                  } else {
                                    onSetLibraryAssetAsWallpaper?.(asset);
                                  }
                                } else {
                                  onEditLibraryAsset?.(asset);
                                }
                              }}
                              className={`neu-panel flex flex-col gap-1.5 p-2 cursor-grab active:cursor-grabbing ${
                                clipboard?.mode === 'cut' && clipboard.id === asset.id ? 'opacity-55' : ''
                              }`}
                            >
                              <AssetPreviewThumb asset={asset} sizeVariant="tile" />
                              <div className="flex items-center justify-between gap-1 min-w-0">
                                {isRenaming ? (
                                  <input
                                    autoFocus
                                    value={assetRenameDraft}
                                    onChange={(e) => setAssetRenameDraft(e.target.value)}
                                    onBlur={() => {
                                      if (assetRenameDraft.trim()) {
                                        onRenameLibraryAsset?.(asset.id, assetRenameDraft);
                                      }
                                      setRenamingAssetId(null);
                                    }}
                                    onKeyDown={(e) => {
                                      e.stopPropagation();
                                      if (e.key === 'Enter') e.currentTarget.blur();
                                      if (e.key === 'Escape') setRenamingAssetId(null);
                                    }}
                                    className="neu-inset-sm min-w-0 flex-1 px-1 py-0.5 text-[10px] font-semibold outline-none"
                                  />
                                ) : (
                                  <span
                                    onClick={(e) => {
                                      if (!onRenameLibraryAsset) return;
                                      e.stopPropagation();
                                      setRenamingAssetId(asset.id);
                                      setAssetRenameDraft(asset.name);
                                    }}
                                    className="min-w-0 flex-1 truncate font-mono-tech text-[10px] font-bold uppercase tracking-wide text-[var(--craft-text)] hover:text-[var(--craft-accent)] cursor-text"
                                  >
                                    {asset.name}
                                  </span>
                                )}
                                <span className="shrink-0 font-mono-tech text-[8.5px] uppercase text-[var(--craft-text-muted)]">
                                  {asset.kind}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-1 pt-0.5">
                                <div className="flex items-center gap-1">
                                  {isWallpaperLibraryAsset(asset) ? (
                                    onSetLibraryAssetAsWallpaper && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onSetLibraryAssetAsWallpaper(asset);
                                        }}
                                        title="Set as desktop wallpaper"
                                        className="flex items-center gap-0.5 bg-[var(--craft-accent)] px-1.5 py-0.5 text-[9.5px] font-bold text-white cursor-pointer hover:brightness-110"
                                      >
                                        <ImageIcon size={9} />
                                        <span>Wallpaper</span>
                                      </button>
                                    )
                                  ) : (
                                    <>
                                      {onUseLibraryAsset && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onUseLibraryAsset(asset);
                                          }}
                                          title="Add to current Project Assets"
                                          className="flex items-center gap-0.5 bg-[var(--craft-accent)] px-1.5 py-0.5 text-[9.5px] font-bold text-white cursor-pointer hover:brightness-110"
                                        >
                                          <Plus size={9} />
                                          <span>Project</span>
                                        </button>
                                      )}
                                      {onEditLibraryAsset && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onEditLibraryAsset(asset);
                                          }}
                                          title="Add to Project & Edit in Tool"
                                          className="neu-btn flex items-center gap-0.5 px-1.5 py-0.5 text-[9.5px] font-semibold cursor-pointer"
                                        >
                                          <Pencil size={9} />
                                          <span>Edit</span>
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                                {onDeleteLibraryAsset && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onDeleteLibraryAsset(asset.id);
                                    }}
                                    title="Delete from PULSAR Library"
                                    className="flex h-5 w-5 items-center justify-center text-[var(--craft-text-muted)] hover:bg-rose-500/15 hover:text-[var(--craft-danger)] cursor-pointer"
                                  >
                                    <Trash2 size={10} />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Contained Apps & Cartridges */}
                    {containedShortcuts.length > 0 && (
                      <div className="grid grid-cols-3 gap-2.5">
                        {containedShortcuts.map((sc) => (
                          <div
                            key={sc.id}
                            draggable
                            onDragStart={(e) => {
                              const payload: ExplorerDragPayload = {
                                kind: sc.isProjectDisk ? 'project' : 'app',
                                id: sc.id,
                                sourceFolderId: folder.id,
                              };
                              e.dataTransfer.setData(
                                'application/x-craft-explorer',
                                JSON.stringify(payload)
                              );
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onDoubleClick={() => {
                              onOpenApp(sc.id);
                              onClose();
                            }}
                            className="neu-inset-sm group flex flex-col items-center gap-1.5 p-2.5 text-center transition-colors hover:bg-[var(--craft-elevated)] cursor-grab active:cursor-grabbing"
                          >
                            {sc.isStoreTool || sc.isProjectDisk ? (
                              <CraftCartridgeIcon
                                iconKey={sc.iconKey}
                                variant={resolveCartridgeVariant(
                                  sc.id,
                                  false,
                                  undefined,
                                  sc.cartridgeColor ?? cartridgeColors?.[sc.id]
                                )}
                                coverDataUrl={sc.coverDataUrl}
                                size="sm"
                              />
                            ) : (
                              <CraftToolIcon appId={sc.id} size="sm" />
                            )}
                            <span className="max-w-full truncate font-mono-tech text-[10px] font-semibold uppercase tracking-wide text-[var(--craft-text)]">
                              {sc.label}
                            </span>
                            <div className="flex w-full items-center justify-center gap-1 pt-0.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenApp(sc.id);
                                  onClose();
                                }}
                                className="neu-btn px-2 py-0.5 text-[10px] font-semibold text-[var(--craft-accent)] cursor-pointer"
                              >
                                Open
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onMoveOutToDesktop(folder.id, sc.id);
                                }}
                                title="Move back to Desktop"
                                className="neu-btn inline-flex items-center px-1.5 py-0.5 text-[10px] text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
                              >
                                <ArrowUpRight size={11} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.section>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
}
