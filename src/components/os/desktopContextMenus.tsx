import {
  AlignHorizontalJustifyStart,
  AlignVerticalJustifyStart,
  ClipboardPaste,
  Copy,
  ExternalLink,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Grid2x2,
  Maximize2,
  Minimize2,
  Minus,
  Pencil,
  PinOff,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  CARTRIDGE_COLOR_OPTIONS,
  FOLDER_COLOR_OPTIONS,
  isProtectedSystemApp,
  type AppId,
  type CartridgeShellColor,
  type DesktopFolder,
  type DesktopShortcut,
  type ExplorerPath,
  type FolderColor,
  type OsClipboardItem,
  type WindowState,
} from '../../types/craft';
import { isSystemAssetFolderId } from '../../lib/systemAssets';
import { resolveCartridgeVariant } from './CraftCartridgeIcon';
import type { ContextMenuState } from './ContextMenu';

export function buildDesktopContextMenu(params: {
  x: number;
  y: number;
  selectedIconIds: string[];
  onRequestCreateFolder: (
    x: number,
    y: number,
    initialItemIds?: string[],
    parentPath?: ExplorerPath
  ) => void;
  onAlignIcons: (mode: 'column' | 'row' | 'grid') => void;
  onOpenPrefs: () => void;
  clipboard?: OsClipboardItem | null;
  onPaste?: () => void;
}): ContextMenuState {
  const {
    x,
    y,
    selectedIconIds,
    onRequestCreateFolder,
    onAlignIcons,
    onOpenPrefs,
    clipboard,
    onPaste,
  } = params;
  const hasMultiSelection = selectedIconIds.length > 1;
  const selectedApps = selectedIconIds.filter(
    (id) =>
      !id.startsWith('folder-') &&
      !isSystemAssetFolderId(id) &&
      id !== 'craft-system' &&
      id !== 'craft-trash'
  );

  return {
    x,
    y,
    title: hasMultiSelection ? `${selectedIconIds.length} Selected` : 'PULSAR Desktop',
    items: [
      ...(clipboard && onPaste
        ? [
            {
              id: 'desk-paste',
              label: `Paste "${clipboard.label}"`,
              icon: <ClipboardPaste size={13} />,
              accent: true,
              onSelect: onPaste,
            },
            { id: 'div-desk-paste', divider: true },
          ]
        : []),
      {
        id: 'new-folder',
        label: '+ Folder',
        icon: <FolderPlus size={13} />,
        accent: !(clipboard && onPaste),
        onSelect: () => onRequestCreateFolder(x, y),
      },
      ...(hasMultiSelection
        ? [
            ...(selectedApps.length > 0
              ? [
                  {
                    id: 'new-folder-selection',
                    label: `New Folder with Selection (${selectedApps.length})`,
                    icon: <FolderInput size={13} />,
                    onSelect: () => onRequestCreateFolder(x, y, selectedApps),
                  },
                ]
              : []),
            { id: 'div-align', divider: true },
            {
              id: 'desk-align-col',
              label: 'Align Column',
              icon: <AlignVerticalJustifyStart size={13} />,
              onSelect: () => onAlignIcons('column'),
            },
            {
              id: 'desk-align-row',
              label: 'Align Row',
              icon: <AlignHorizontalJustifyStart size={13} />,
              onSelect: () => onAlignIcons('row'),
            },
            {
              id: 'desk-align-grid',
              label: 'Align Grid',
              icon: <Grid2x2 size={13} />,
              onSelect: () => onAlignIcons('grid'),
            },
          ]
        : []),
      { id: 'div-desk', divider: true },
      {
        id: 'prefs',
        label: 'Preferences',
        icon: <SlidersHorizontal size={13} />,
        onSelect: onOpenPrefs,
      },
    ],
  };
}

export function buildIconContextMenu(params: {
  x: number;
  y: number;
  shortcut: DesktopShortcut;
  targetIds: string[];
  allShortcuts: DesktopShortcut[];
  folders: DesktopFolder[];
  openFolderId: string | null;
  cartridgeColor?: CartridgeShellColor;
  onRecolorCartridge?: (color: CartridgeShellColor) => void;
  onRequestCreateFolder: (x: number, y: number, initialItemIds?: string[]) => void;
  onMoveItemsToFolder: (folderId: string, itemIds: string[]) => void;
  onSelectIds: (ids: string[]) => void;
  onAlignIcons: (mode: 'column' | 'row' | 'grid') => void;
  onOpenApp: (id: AppId) => void;
  onEditStoreDisk?: (id: AppId) => void;
  onCloseFolder: () => void;
  onDeleteFolder: (folderId: string) => void;
  onMoveCartridgeToTrash: (id: string) => void;
  onRemoveStoreTool: (id: string) => void;
  onTogglePinDesktop: (id: AppId) => void;
  isDockedInSidebar?: boolean;
  onCut?: () => void;
  onCopy?: () => void;
}): ContextMenuState {
  const {
    x,
    y,
    shortcut,
    targetIds,
    allShortcuts,
    folders,
    openFolderId,
    cartridgeColor,
    onRecolorCartridge,
    onRequestCreateFolder,
    onMoveItemsToFolder,
    onSelectIds,
    onAlignIcons,
    onOpenApp,
    onEditStoreDisk,
    onCloseFolder,
    onDeleteFolder,
    onMoveCartridgeToTrash,
    onRemoveStoreTool,
    onTogglePinDesktop,
    isDockedInSidebar = true,
    onCut,
    onCopy,
  } = params;

  const appTargetIds = targetIds.filter(
    (id) =>
      !id.startsWith('folder-') &&
      !isSystemAssetFolderId(id) &&
      id !== 'craft-system' &&
      id !== 'craft-trash'
  );
  const selectedFolderIds = targetIds.filter((id) => id.startsWith('folder-'));

  if (targetIds.length > 1) {
    const trashableCartridges = allShortcuts.filter(
      (sc) => sc.isStoreTool && !isProtectedSystemApp(sc.id) && appTargetIds.includes(sc.id)
    );
    const trashableCount = trashableCartridges.length + selectedFolderIds.length;

    return {
      x,
      y,
      title: `${targetIds.length} Selected`,
      items: [
        ...(appTargetIds.length > 0
          ? [
              {
                id: 'group-new-folder',
                label: `New Folder with Selection (${appTargetIds.length})`,
                icon: <FolderPlus size={13} />,
                accent: true,
                onSelect: () => onRequestCreateFolder(x, y, appTargetIds),
              },
            ]
          : []),
        ...folders.slice(0, 4).map((folder) => ({
          id: `move-group-to-${folder.id}`,
          label: `Move to "${folder.name}"`,
          icon: <FolderInput size={13} />,
          onSelect: () => {
            onMoveItemsToFolder(folder.id, appTargetIds);
            onSelectIds([folder.id]);
          },
        })),
        { id: 'div-group-align', divider: true },
        {
          id: 'align-col',
          label: 'Align Column',
          icon: <AlignVerticalJustifyStart size={13} />,
          onSelect: () => onAlignIcons('column'),
        },
        {
          id: 'align-row',
          label: 'Align Row',
          icon: <AlignHorizontalJustifyStart size={13} />,
          onSelect: () => onAlignIcons('row'),
        },
        {
          id: 'align-grid',
          label: 'Align Grid',
          icon: <Grid2x2 size={13} />,
          onSelect: () => onAlignIcons('grid'),
        },
        { id: 'div-group-open', divider: true },
        {
          id: 'open-selected',
          label: `Open All (${appTargetIds.length})`,
          icon: <ExternalLink size={13} />,
          onSelect: () => appTargetIds.forEach((id) => onOpenApp(id as AppId)),
        },
        ...(trashableCount > 0
          ? [
              {
                id: 'trash-selected-items',
                label: `Move ${trashableCount} ${trashableCount === 1 ? 'Item' : 'Items'} to Trash`,
                icon: <Trash2 size={13} />,
                danger: true,
                onSelect: () => {
                  selectedFolderIds.forEach((fid) => {
                    if (openFolderId === fid) onCloseFolder();
                    onDeleteFolder(fid);
                  });
                  trashableCartridges.forEach((sc) => onMoveCartridgeToTrash(sc.id));
                },
              },
            ]
          : []),
      ],
    };
  }

  return {
    x,
    y,
    title: shortcut.label,
    items: [
      {
        id: 'open-shortcut',
        label: `Open ${shortcut.label}`,
        icon: <ExternalLink size={13} />,
        accent: true,
        onSelect: () => onOpenApp(shortcut.id),
      },
      ...(shortcut.isStoreTool && !shortcut.isProjectDisk && onEditStoreDisk
        ? [
            {
              id: 'edit-store-disk',
              label: 'Edit This Disk (DEV Mode)',
              icon: <Wrench size={13} />,
              onSelect: () => onEditStoreDisk(shortcut.id),
            },
          ]
        : []),
      ...(onCut || onCopy
        ? [
            { id: 'div-icon-clip', divider: true },
            ...(onCut
              ? [
                  {
                    id: 'cut-shortcut',
                    label: 'Cut',
                    icon: <Scissors size={13} />,
                    onSelect: onCut,
                  },
                ]
              : []),
            ...(onCopy
              ? [
                  {
                    id: 'copy-shortcut',
                    label: 'Copy',
                    icon: <Copy size={13} />,
                    onSelect: onCopy,
                  },
                ]
              : []),
          ]
        : []),
      ...(shortcut.id !== 'craft-system'
        ? folders.slice(0, 4).map((folder) => ({
            id: `move-to-${folder.id}`,
            label: `Move to "${folder.name}"`,
            icon: <FolderInput size={13} />,
            onSelect: () => {
              onMoveItemsToFolder(folder.id, [shortcut.id]);
              onSelectIds([folder.id]);
            },
          }))
        : []),
      ...(shortcut.isProjectDisk
        ? [
            {
              id: 'unpin-project-disk',
              label: isDockedInSidebar ? 'Unpin from Sidebar' : 'Remove from Desktop',
              icon: <PinOff size={13} />,
              onSelect: () => onTogglePinDesktop(shortcut.id),
            },
          ]
        : shortcut.isStoreTool && !isProtectedSystemApp(shortcut.id)
          ? [
              {
                id: 'unpin-cartridge',
                label: isDockedInSidebar ? 'Unpin from Sidebar' : 'Remove from Desktop',
                icon: <PinOff size={13} />,
                onSelect: () => onRemoveStoreTool(shortcut.id),
              },
              {
                id: 'trash-cartridge',
                label: 'Move to Trash',
                icon: <Trash2 size={13} />,
                danger: true,
                onSelect: () => onMoveCartridgeToTrash(shortcut.id),
              },
            ]
          : shortcut.id !== 'craft-system'
            ? [
                {
                  id: 'unpin-shortcut',
                  label: isDockedInSidebar ? 'Unpin from Sidebar' : 'Remove from Desktop',
                  icon: <PinOff size={13} />,
                  onSelect: () => onTogglePinDesktop(shortcut.id),
                },
              ]
            : []),
      ...((shortcut.isStoreTool || shortcut.isProjectDisk) && onRecolorCartridge
        ? [
            { id: 'div-cart-color', divider: true },
            ...CARTRIDGE_COLOR_OPTIONS.map((opt) => {
              const activeVariant = resolveCartridgeVariant(
                shortcut.id,
                false,
                undefined,
                cartridgeColor
              );
              return {
                id: `recolor-icon-${shortcut.id}-${opt.id}`,
                label: `Color: ${opt.label}${activeVariant === opt.id ? ' ✓' : ''}`,
                icon: (
                  <span
                    style={{ backgroundColor: opt.swatch }}
                    className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
                  />
                ),
                onSelect: () => onRecolorCartridge(opt.id),
              };
            }),
          ]
        : []),
    ],
  };
}

export function buildFolderContextMenu(params: {
  x: number;
  y: number;
  folder: DesktopFolder;
  isSystemFolder?: boolean;
  onOpenFolder: () => void;
  onRenameFolder: () => void;
  onRecolorFolder: (color: FolderColor) => void;
  onDeleteFolder: () => void;
  onRemoveShortcut?: () => void;
  clipboard?: OsClipboardItem | null;
  onCutFolder?: () => void;
  onCopyFolder?: () => void;
  onPasteIntoFolder?: () => void;
}): ContextMenuState {
  const {
    x,
    y,
    folder,
    isSystemFolder = false,
    onOpenFolder,
    onRenameFolder,
    onRecolorFolder,
    onDeleteFolder,
    onRemoveShortcut,
    clipboard,
    onCutFolder,
    onCopyFolder,
    onPasteIntoFolder,
  } = params;
  return {
    x,
    y,
    title: folder.name,
    items: [
      {
        id: 'open-folder',
        label: 'Open Folder',
        icon: <FolderOpen size={13} />,
        accent: true,
        onSelect: onOpenFolder,
      },
      ...(!isSystemFolder
        ? [
            {
              id: 'rename-folder',
              label: 'Rename',
              icon: <Pencil size={13} />,
              onSelect: onRenameFolder,
            },
          ]
        : []),
      ...((!isSystemFolder && (onCutFolder || onCopyFolder)) || (clipboard && onPasteIntoFolder)
        ? [
            { id: 'div-folder-clip', divider: true },
            ...(!isSystemFolder && onCutFolder
              ? [
                  {
                    id: 'cut-folder',
                    label: 'Cut',
                    icon: <Scissors size={13} />,
                    onSelect: onCutFolder,
                  },
                ]
              : []),
            ...(!isSystemFolder && onCopyFolder
              ? [
                  {
                    id: 'copy-folder',
                    label: 'Copy',
                    icon: <Copy size={13} />,
                    onSelect: onCopyFolder,
                  },
                ]
              : []),
            ...(clipboard && onPasteIntoFolder && clipboard.id !== folder.id
              ? [
                  {
                    id: 'paste-into-folder',
                    label: `Paste "${clipboard.label}"`,
                    icon: <ClipboardPaste size={13} />,
                    onSelect: onPasteIntoFolder,
                  },
                ]
              : []),
          ]
        : []),
      { id: 'div-folder-color', divider: true },
      ...FOLDER_COLOR_OPTIONS.map((opt) => ({
        id: `recolor-desk-folder-${folder.id}-${opt.id}`,
        label: `Color: ${opt.label}${(folder.color ?? 'blue') === opt.id ? ' ✓' : ''}`,
        icon: (
          <span
            style={{ backgroundColor: opt.strip }}
            className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
          />
        ),
        onSelect: () => onRecolorFolder(opt.id),
      })),
      { id: 'div-folder', divider: true },
      ...(isSystemFolder
        ? onRemoveShortcut
          ? [
              {
                id: 'remove-folder-shortcut',
                label: 'Remove Shortcut',
                icon: <PinOff size={13} />,
                onSelect: onRemoveShortcut,
              },
            ]
          : []
        : [
            {
              id: 'delete-folder',
              label: 'Move to Trash',
              icon: <Trash2 size={13} />,
              danger: true,
              onSelect: onDeleteFolder,
            },
          ]),
    ],
  };
}

export function buildTrashContextMenu(params: {
  x: number;
  y: number;
  count: number;
  onRestoreAll: () => void;
  onEmptyTrash: () => void;
}): ContextMenuState {
  const { x, y, count, onRestoreAll, onEmptyTrash } = params;
  return {
    x,
    y,
    title: `Trash (${count})`,
    items: [
      {
        id: 'restore-all-trash',
        label: `Restore All (${count})`,
        icon: <RotateCcw size={13} />,
        accent: true,
        onSelect: onRestoreAll,
      },
      { id: 'div-trash-empty', divider: true },
      {
        id: 'empty-trash',
        label: 'Empty Trash',
        icon: <Trash2 size={13} />,
        danger: true,
        onSelect: onEmptyTrash,
      },
    ],
  };
}

export function buildWindowContextMenu(params: {
  x: number;
  y: number;
  win: WindowState;
  stageWidth: number;
  stageHeight: number;
  onToggleMaximize: () => void;
  onMinimize: () => void;
  onClose: () => void;
}): ContextMenuState {
  const { x, y, win, stageWidth, stageHeight, onToggleMaximize, onMinimize, onClose } = params;
  const isFixedWindow =
    win.id === 'craft-paint' ||
    win.id === 'desktop-prefs' ||
    win.id === 'craft-monitor';

  return {
    x,
    y,
    title: win.title,
    items: [
      ...(!isFixedWindow
        ? [
            {
              id: 'zoom-toggle',
              label:
                win.id === 'craft-store'
                  ? win.isMaximized
                    ? 'Restore Standard View'
                    : 'Zoom Wide & Full Height'
                  : win.windowMode === 'editor'
                    ? win.isMaximized
                      ? 'Restore Window Size'
                      : 'Maximize Window'
                    : win.isMaximized
                      ? `Restore 1× (${stageWidth}×${stageHeight})`
                      : `Zoom 2× (${stageWidth * 2}×${stageHeight * 2})`,
              shortcut: win.windowMode === 'console' ? (win.isMaximized ? '1×' : '2×') : undefined,
              icon: win.isMaximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />,
              accent: true,
              onSelect: onToggleMaximize,
            },
          ]
        : []),
      {
        id: 'min-win',
        label: 'Minimize to Taskbar',
        icon: <Minus size={13} />,
        onSelect: onMinimize,
      },
      { id: 'div-win', divider: true },
      {
        id: 'close-win',
        label: 'Close Window',
        icon: <X size={13} />,
        danger: true,
        onSelect: onClose,
      },
    ],
  };
}
