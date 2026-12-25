import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent, MutableRefObject, PointerEvent } from 'react';
import { motion } from 'motion/react';
import { ChevronRight } from 'lucide-react';
import type {
  AppId,
  CartridgeShellColor,
  DesktopFolder,
  DesktopShortcut,
  ShortcutPosition,
} from '../../types/craft';
import { DesktopIcon } from './DesktopIcon';
import { DesktopFolderIcon } from './DesktopFolderIcon';
import { DESKTOP_ICON_BOX_H, DESKTOP_ICON_BOX_W } from '../../os/hooks/useDesktopDragDrop';
import type { ExplorerDragPayload } from '../apps/explorer/explorerUtils';
import type { LibraryDragPayload } from '../../lib/projectAssets';

interface DesktopLeftDockProps {
  dockedShortcuts: Array<{ shortcut: DesktopShortcut; position: ShortcutPosition }>;
  dockedFolders: Array<{ folder: DesktopFolder; position: ShortcutPosition }>;
  folderItemCounts?: Record<string, number>;
  cartridgeColors?: Record<string, CartridgeShellColor>;
  selectedIconSet: Set<string>;
  openFolderId: string | null;
  dropTargetFolderId: string | null;
  renamingFolderId: string | null;
  blockAutoHide: boolean;
  revealTrigger?: number;
  fullscreenOverlayMode?: 'none' | 'tool' | 'console';
  draggingDesktopItemRef: MutableRefObject<boolean>;
  onItemPointerDown: (itemId: string, e: PointerEvent<HTMLDivElement>) => void;
  onOpenApp: (id: AppId) => void;
  onRemoveStoreTool: (id: string) => void;
  onIconContextMenu: (shortcut: DesktopShortcut, e: MouseEvent<HTMLDivElement>) => void;
  onOpenFolder: (folderId: string) => void;
  onStartRenameFolder: (folderId: string) => void;
  onCommitRenameFolder: (folderId: string, nextName: string) => void;
  onCancelRenameFolder: () => void;
  onFolderContextMenu: (folder: DesktopFolder, e: MouseEvent<HTMLDivElement>) => void;
  onDropLibraryPayloadToFolder?: (payload: LibraryDragPayload, folderId: string) => void;
  onDropExplorerPayloadToFolder?: (payload: ExplorerDragPayload, folderId: string) => void;
  onDropExternalFilesToFolder?: (files: FileList, folderId: string) => void;
  bootIntroPhase?: 'waiting' | 'entering' | 'done';
}

export function DesktopLeftDock({
  dockedShortcuts,
  dockedFolders,
  folderItemCounts,
  cartridgeColors,
  selectedIconSet,
  openFolderId,
  dropTargetFolderId,
  renamingFolderId,
  blockAutoHide,
  revealTrigger = 0,
  fullscreenOverlayMode = 'none',
  draggingDesktopItemRef,
  onItemPointerDown,
  onOpenApp,
  onRemoveStoreTool,
  onIconContextMenu,
  onOpenFolder,
  onStartRenameFolder,
  onCommitRenameFolder,
  onCancelRenameFolder,
  onFolderContextMenu,
  onDropLibraryPayloadToFolder,
  onDropExplorerPayloadToFolder,
  onDropExternalFilesToFolder,
  bootIntroPhase = 'done',
}: DesktopLeftDockProps) {
  const [leftDockOpen, setLeftDockOpen] = useState<boolean>(true);
  const [leftDockPinned, setLeftDockPinned] = useState<boolean>(true);
  const [edgeScratching, setEdgeScratching] = useState<boolean>(false);
  const dockOpenTimerRef = useRef<number | null>(null);
  const dockCloseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (revealTrigger > 0) {
      setLeftDockOpen(true);
    }
  }, [revealTrigger]);

  const hasLeftDockItems = dockedShortcuts.length > 0 || dockedFolders.length > 0;

  const dockContainerRef = useRef<HTMLDivElement | null>(null);
  const [containerHeight, setContainerHeight] = useState<number>(0);

  useEffect(() => {
    const el = dockContainerRef.current;
    if (!el) return;
    const measure = () => {
      const h = el.clientHeight;
      setContainerHeight((prev) => (prev === h ? prev : h));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasLeftDockItems]);

  const leftDockBounds = useMemo(() => {
    const positions: ShortcutPosition[] = [
      ...dockedShortcuts.map((s) => s.position),
      ...dockedFolders.map((f) => f.position),
    ];
    if (positions.length === 0) return null;

    const minX = Math.min(...positions.map((p) => p.x));
    const maxRight = Math.max(...positions.map((p) => p.x + DESKTOP_ICON_BOX_W));
    const minY = Math.min(...positions.map((p) => p.y));
    const maxY = Math.max(...positions.map((p) => p.y));
    const padX = 8;
    // Account for optical icon geometry inside DesktopIcon (glyph starts ~9px down, label shadow ends ~87px down)
    const iconVisualTop = minY + 9;
    const iconVisualBottom = maxY + Math.max(DESKTOP_ICON_BOX_H + 3, 87);
    const visualPadY = 14; // 12px clear inner margin + 2px dock border
    const top = Math.max(4, iconVisualTop - visualPadY);
    const bottom = iconVisualBottom + visualPadY;

    return {
      left: Math.max(6, minX - padX),
      top,
      width: maxRight - minX + padX * 2,
      height: bottom - top,
    };
  }, [dockedShortcuts, dockedFolders]);

  const verticalOffsetY = useMemo(() => {
    if (!leftDockBounds || containerHeight <= 0) return 0;
    const targetTop = Math.round((containerHeight - leftDockBounds.height) / 2);
    const maxTop = Math.max(4, containerHeight - leftDockBounds.height - 4);
    const clampedTop = Math.max(4, Math.min(targetTop, maxTop));
    return clampedTop - leftDockBounds.top;
  }, [leftDockBounds, containerHeight]);

  const leftDockTotalWidth = useMemo(() => {
    const boundsRight = leftDockBounds ? leftDockBounds.left + leftDockBounds.width : 122;
    return Math.max(126, boundsRight + 8);
  }, [leftDockBounds]);

  const dockAnchorX = leftDockBounds
    ? leftDockBounds.left + leftDockBounds.width
    : leftDockTotalWidth;

  const isLeftDockVisible = leftDockOpen || leftDockPinned;

  const clearDockTimers = useCallback(() => {
    if (dockOpenTimerRef.current !== null) {
      window.clearTimeout(dockOpenTimerRef.current);
      dockOpenTimerRef.current = null;
    }
    if (dockCloseTimerRef.current !== null) {
      window.clearTimeout(dockCloseTimerRef.current);
      dockCloseTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearDockTimers();
  }, [clearDockTimers]);

  const handleLeftEdgeEnter = useCallback(() => {
    if (!hasLeftDockItems) return;
    if (dockCloseTimerRef.current !== null) {
      window.clearTimeout(dockCloseTimerRef.current);
      dockCloseTimerRef.current = null;
    }
    if (isLeftDockVisible) return;
    setEdgeScratching(true);
    // Open immediately when dragging an item to the left edge (e.g. Trash), otherwise 0.25s scratch delay
    const delayMs = draggingDesktopItemRef.current ? 0 : 250;
    if (dockOpenTimerRef.current !== null) {
      window.clearTimeout(dockOpenTimerRef.current);
    }
    dockOpenTimerRef.current = window.setTimeout(() => {
      dockOpenTimerRef.current = null;
      setEdgeScratching(false);
      setLeftDockOpen(true);
    }, delayMs);
  }, [hasLeftDockItems, isLeftDockVisible, draggingDesktopItemRef]);

  const handleLeftEdgeLeave = useCallback(() => {
    setEdgeScratching(false);
    if (dockOpenTimerRef.current !== null) {
      window.clearTimeout(dockOpenTimerRef.current);
      dockOpenTimerRef.current = null;
    }
  }, []);

  const handleLeftDockPointerEnter = useCallback(() => {
    if (dockCloseTimerRef.current !== null) {
      window.clearTimeout(dockCloseTimerRef.current);
      dockCloseTimerRef.current = null;
    }
  }, []);

  const handleLeftDockPointerLeave = useCallback(() => {
    if (leftDockPinned || draggingDesktopItemRef.current || blockAutoHide) return;
    if (dockCloseTimerRef.current !== null) {
      window.clearTimeout(dockCloseTimerRef.current);
    }
    dockCloseTimerRef.current = window.setTimeout(() => {
      dockCloseTimerRef.current = null;
      if (!draggingDesktopItemRef.current && !leftDockPinned) {
        setLeftDockOpen(false);
      }
    }, 340);
  }, [leftDockPinned, draggingDesktopItemRef, blockAutoHide]);

  if (!hasLeftDockItems) return null;

  return (
    <>
      {/* Left-Edge 0.25s Scratch Sensor when Dock is Hidden (disabled in Stage/Console Fullscreen) */}
      {!isLeftDockVisible && fullscreenOverlayMode !== 'console' && (
        <div
          onPointerEnter={handleLeftEdgeEnter}
          onPointerLeave={handleLeftEdgeLeave}
          aria-label="Scratch left edge to reveal app dock"
          title="Hold cursor at left edge (0.25s) to open App Dock"
          className={`fixed left-0 top-8 bottom-10 w-3.5 ${
            fullscreenOverlayMode === 'tool' ? 'z-[1235]' : 'z-[815]'
          }`}
        />
      )}

      {/* Snappy Auto-Hide / Pinnable Left Icon Dock with Attached Louvered Pull-Tab Handle */}
      <motion.div
        ref={dockContainerRef}
        onPointerEnter={() => {
          if (isLeftDockVisible) handleLeftDockPointerEnter();
        }}
        onPointerLeave={() => {
          if (isLeftDockVisible) handleLeftDockPointerLeave();
        }}
        initial={false}
        animate={{
          x: isLeftDockVisible ? 0 : -dockAnchorX,
        }}
        transition={{ duration: 0.11, ease: 'linear' }}
        style={{ width: leftDockTotalWidth }}
        className={`pointer-events-none absolute left-0 top-0 bottom-0 ${
          fullscreenOverlayMode === 'tool' ? 'z-[1240]' : 'z-[820]'
        }`}
      >
        <div
          className={`relative h-full w-full ${
            bootIntroPhase === 'waiting'
              ? 'craft-boot-left-wait'
              : bootIntroPhase === 'entering'
                ? 'craft-boot-left-enter'
                : ''
          }`}
        >
        <div
          className="relative h-full w-full"
          style={{
            transform: verticalOffsetY ? `translateY(${verticalOffsetY}px)` : undefined,
          }}
        >
        {/* Dock Interior (Icons + Recessed Well) */}
        <div
          className={`relative h-full w-full transition-opacity duration-150 ${
            isLeftDockVisible
              ? 'opacity-100 pointer-events-auto'
              : 'opacity-0 pointer-events-none'
          }`}
        >
          {/* Solid 16-Bit Pixel Recessed Dock Well (zero backdrop-blur glass) */}
          {leftDockBounds && (
            <div
              aria-hidden="true"
              style={{
                left: leftDockBounds.left,
                top: leftDockBounds.top,
                width: leftDockBounds.width,
                height: leftDockBounds.height,
                backgroundColor: 'var(--craft-topbar)',
              }}
              className="craft-pixel-dock pointer-events-none absolute z-[5] shadow-[4px_4px_0_rgba(12,18,28,0.52)]"
            />
          )}

          {/* Docked Left-Column Shortcuts */}
          {dockedShortcuts.map(({ shortcut, position }) => (
            <DesktopIcon
              key={shortcut.id}
              shortcut={shortcut}
              position={position}
              location="sidebar"
              selected={selectedIconSet.has(shortcut.id)}
              cartridgeColor={cartridgeColors?.[shortcut.id]}
              onPointerDownIcon={(e) => onItemPointerDown(shortcut.id, e)}
              onOpen={() => {
                onOpenApp(shortcut.id);
                if (!leftDockPinned) setLeftDockOpen(false);
              }}
              onRemoveTool={
                shortcut.isStoreTool || shortcut.isProjectDisk
                  ? () => onRemoveStoreTool(shortcut.id)
                  : undefined
              }
              onContextMenu={(e) => onIconContextMenu(shortcut, e)}
            />
          ))}

          {/* Docked Left-Column Folders */}
          {dockedFolders.map(({ folder, position }) => (
            <DesktopFolderIcon
              key={folder.id}
              folder={folder}
              position={position}
              selected={selectedIconSet.has(folder.id)}
              isOpen={openFolderId === folder.id}
              isDropTarget={dropTargetFolderId === folder.id}
              isRenaming={renamingFolderId === folder.id}
              itemCount={folderItemCounts?.[folder.id]}
              onPointerDownFolder={(e) => onItemPointerDown(folder.id, e)}
              onOpen={() => {
                onOpenFolder(folder.id);
                if (!leftDockPinned) setLeftDockOpen(false);
              }}
              onStartRename={() => onStartRenameFolder(folder.id)}
              onCommitRename={(nextName) => onCommitRenameFolder(folder.id, nextName)}
              onCancelRename={onCancelRenameFolder}
              onContextMenu={(e) => onFolderContextMenu(folder, e)}
              onDropLibraryPayload={onDropLibraryPayloadToFolder}
              onDropExplorerPayload={onDropExplorerPayloadToFolder}
              onDropExternalFiles={onDropExternalFilesToFolder}
            />
          ))}
        </div>

        {/* Attached Louvered Pull-Tab & Pin/Latch Button (always rides on the Dock's right edge) */}
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onPointerEnter={() => {
            if (!isLeftDockVisible) handleLeftEdgeEnter();
            else handleLeftDockPointerEnter();
          }}
          onPointerLeave={() => {
            if (!isLeftDockVisible) handleLeftEdgeLeave();
          }}
          onClick={(e) => {
            e.stopPropagation();
            clearDockTimers();
            setEdgeScratching(false);
            if (leftDockPinned) {
              setLeftDockPinned(false);
              setLeftDockOpen(false);
            } else {
              setLeftDockPinned(true);
              setLeftDockOpen(true);
            }
          }}
          style={{
            left: Math.max(0, dockAnchorX - 2),
            top: leftDockBounds
              ? Math.round(leftDockBounds.top + leftDockBounds.height / 2)
              : '50%',
          }}
          title={
            leftDockPinned
              ? 'Dock pinned open · Click to unpin & hide'
              : isLeftDockVisible
                ? 'Click to pin App Dock open'
                : 'Hold cursor at left edge (0.25s) or click to pin App Dock'
          }
          aria-label={leftDockPinned ? 'Unpin App Dock' : 'Pin App Dock open'}
          aria-pressed={leftDockPinned}
          className={`craft-dock-tab group/tab absolute -translate-y-1/2 z-[20] flex h-28 flex-col items-center justify-center gap-2 border-y-2 border-r-2 transition-[width,background-color,box-shadow,opacity] duration-150 cursor-pointer ${
            fullscreenOverlayMode === 'console'
              ? 'pointer-events-none opacity-0'
              : 'pointer-events-auto opacity-100'
          } ${
            edgeScratching || leftDockPinned
              ? 'craft-dock-tab-active w-[19px]'
              : 'w-[16px] hover:w-[19px]'
          }`}
        >
          <span className="flex w-full flex-col items-center gap-[3px] px-[3px]" aria-hidden="true">
            <span className="craft-vent-slat w-full" />
            <span className="craft-vent-slat w-full" />
            <span className="craft-vent-slat w-full" />
            <span className="craft-vent-slat w-full" />
          </span>
          <ChevronRight
            size={12}
            strokeWidth={2.75}
            className={`shrink-0 text-[var(--craft-text)] transition-transform duration-150 ${
              leftDockPinned ? 'rotate-90' : 'group-hover/tab:translate-x-0.5'
            }`}
          />
          <span className="flex w-full flex-col items-center gap-[3px] px-[3px]" aria-hidden="true">
            <span className="craft-vent-slat w-full" />
            <span className="craft-vent-slat w-full" />
            <span className="craft-vent-slat w-full" />
            <span className="craft-vent-slat w-full" />
          </span>
        </button>
        </div>
        </div>
      </motion.div>
    </>
  );
}
