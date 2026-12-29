import { useCallback, useEffect, useRef, useState } from 'react';
import type { MutableRefObject, MouseEvent, PointerEvent } from 'react';
import type {
  AppId,
  DesktopFolder,
  DesktopShortcut,
  ExplorerPath,
  ShortcutPosition,
} from '../../types/craft';

export const DESKTOP_ICON_BOX_W = 96;
export const DESKTOP_ICON_BOX_H = 84;
export const DESKTOP_TILE_ORIGIN_X = 16;
export const DESKTOP_TILE_ORIGIN_Y = 16;
export const DESKTOP_TILE_STEP_X = 112;
export const DESKTOP_TILE_STEP_Y = 88;

export function snapPosToTileGrid(
  pos: ShortcutPosition,
  desktopW: number,
  desktopH: number
): ShortcutPosition {
  const maxCol = Math.max(
    0,
    Math.floor((desktopW - DESKTOP_TILE_ORIGIN_X - DESKTOP_ICON_BOX_W - 16) / DESKTOP_TILE_STEP_X)
  );
  const maxRow = Math.max(
    0,
    Math.floor((desktopH - DESKTOP_TILE_ORIGIN_Y - DESKTOP_ICON_BOX_H - 16) / DESKTOP_TILE_STEP_Y)
  );
  const col = Math.max(
    0,
    Math.min(maxCol, Math.round((pos.x - DESKTOP_TILE_ORIGIN_X) / DESKTOP_TILE_STEP_X))
  );
  const row = Math.max(
    0,
    Math.min(maxRow, Math.round((pos.y - DESKTOP_TILE_ORIGIN_Y) / DESKTOP_TILE_STEP_Y))
  );
  return {
    x: DESKTOP_TILE_ORIGIN_X + col * DESKTOP_TILE_STEP_X,
    y: DESKTOP_TILE_ORIGIN_Y + row * DESKTOP_TILE_STEP_Y,
  };
}

function findNearestFreeTileCell(
  targetCol: number,
  targetRow: number,
  maxCol: number,
  maxRow: number,
  occupiedKeys: Set<string>,
  minCol = 1
): { col: number; row: number; x: number; y: number } {
  const safeMinCol = Math.min(minCol, maxCol);
  const clampedCol = Math.max(safeMinCol, Math.min(maxCol, targetCol));
  const clampedRow = Math.max(0, Math.min(maxRow, targetRow));
  const startKey = `${clampedCol},${clampedRow}`;
  if (!occupiedKeys.has(startKey)) {
    return {
      col: clampedCol,
      row: clampedRow,
      x: DESKTOP_TILE_ORIGIN_X + clampedCol * DESKTOP_TILE_STEP_X,
      y: DESKTOP_TILE_ORIGIN_Y + clampedRow * DESKTOP_TILE_STEP_Y,
    };
  }

  let bestCol = clampedCol;
  let bestRow = clampedRow;
  let bestDist = Infinity;
  for (let c = safeMinCol; c <= maxCol; c += 1) {
    for (let r = 0; r <= maxRow; r += 1) {
      if (occupiedKeys.has(`${c},${r}`)) continue;
      const dc = c - clampedCol;
      const dr = r - clampedRow;
      const dist = dc * dc + dr * dr;
      if (
        dist < bestDist ||
        (dist === bestDist && (r < bestRow || (r === bestRow && c < bestCol)))
      ) {
        bestDist = dist;
        bestCol = c;
        bestRow = r;
      }
    }
  }

  return {
    col: bestCol,
    row: bestRow,
    x: DESKTOP_TILE_ORIGIN_X + bestCol * DESKTOP_TILE_STEP_X,
    y: DESKTOP_TILE_ORIGIN_Y + bestRow * DESKTOP_TILE_STEP_Y,
  };
}

export interface MarqueeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PendingFolderRequest {
  pos: ShortcutPosition;
  initialItemIds: string[];
  parentPath: ExplorerPath;
  locationLabel: string;
}

interface UseDesktopDragDropParams {
  desktopRef: MutableRefObject<HTMLElement | null>;
  visibleDesktopItemIds: string[];
  visibleDesktopShortcutsCount: number;
  desktopFolders: DesktopFolder[];
  selectedIconIds: string[];
  selectedIconSet: Set<string>;
  gridSnap: boolean;
  openFolderId: string | null;
  getDesktopItemPosition: (id: string, fallbackIndex: number) => ShortcutPosition;
  setSelectedIconIds: React.Dispatch<React.SetStateAction<string[]>>;
  setOpenFolderId: React.Dispatch<React.SetStateAction<string | null>>;
  setRenamingFolderId: React.Dispatch<React.SetStateAction<string | null>>;
  closeContextMenu: () => void;
  moveShortcuts: (updates: Record<string, ShortcutPosition>) => void;
  moveItemsToFolder: (folderId: string, itemIds: string[]) => void;
  moveFolderToPath?: (folderId: string, targetPath: ExplorerPath) => void;
  onDropItemsOnExplorerPath?: (
    targetPath: ExplorerPath,
    itemIds: string[],
    sourceById: Record<string, 'sidebar' | 'desktop'>
  ) => void;
  isDockedInSidebar?: (id: string) => boolean;
  onArrangeSidebar?: () => void;
  libraryAssetIdSet?: Set<string>;
  onMoveLibraryAssetToFolder?: (assetId: string, targetFolderId?: string) => void;
  onDeleteLibraryAsset?: (assetId: string) => void;
  deleteFolder: (folderId: string) => void;
  moveCartridgeToTrash: (cartridgeId: string) => void;
  isProtectedApp: (id: string) => boolean;
  isSystemFolder?: (id: string) => boolean;
  onUnpinFolderShortcut?: (folderId: string) => void;
  showToast: (msg: string) => void;
}

export function useDesktopDragDrop({
  desktopRef,
  visibleDesktopItemIds,
  visibleDesktopShortcutsCount,
  desktopFolders,
  selectedIconIds,
  selectedIconSet,
  gridSnap,
  openFolderId,
  getDesktopItemPosition,
  setSelectedIconIds,
  setOpenFolderId,
  setRenamingFolderId,
  closeContextMenu,
  moveShortcuts,
  moveItemsToFolder,
  moveFolderToPath,
  onDropItemsOnExplorerPath,
  isDockedInSidebar,
  onArrangeSidebar,
  libraryAssetIdSet,
  onMoveLibraryAssetToFolder,
  onDeleteLibraryAsset,
  deleteFolder,
  moveCartridgeToTrash,
  isProtectedApp,
  isSystemFolder,
  onUnpinFolderShortcut,
  showToast,
}: UseDesktopDragDropParams) {
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null);
  const [dropTargetFolderId, setDropTargetFolderId] = useState<string | null>(null);
  const [dropTargetTrash, setDropTargetTrash] = useState<boolean>(false);
  const draggingDesktopItemRef = useRef<boolean>(false);

  // Clear marquee/drop states cleanly if desktop is reset or unmounted
  useEffect(() => {
    return () => {
      draggingDesktopItemRef.current = false;
    };
  }, []);

  const handleDesktopPointerDown = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[role="menu"]')) {
        return;
      }

      closeContextMenu();
      setRenamingFolderId(null);
      if (e.button !== 0) return;

      if (
        target?.closest('.neu-window') ||
        target?.closest('[data-desktop-icon="true"]') ||
        target?.closest('[role="dialog"]')
      ) {
        return;
      }

      const desktopEl = desktopRef.current;
      if (!desktopEl) return;
      const rect = desktopEl.getBoundingClientRect();
      const startX = e.clientX - rect.left;
      const startY = e.clientY - rect.top;
      const additive = e.shiftKey || e.metaKey || e.ctrlKey;
      const baseSelection = additive ? selectedIconIds : [];
      let didDrag = false;

      const itemBoxes = visibleDesktopItemIds.map((id, idx) => {
        const pos = getDesktopItemPosition(id, idx);
        return {
          id,
          left: pos.x,
          top: pos.y,
          right: pos.x + DESKTOP_ICON_BOX_W,
          bottom: pos.y + DESKTOP_ICON_BOX_H,
        };
      });

      const handleMove = (moveEvent: globalThis.PointerEvent) => {
        const curX = Math.max(0, Math.min(rect.width, moveEvent.clientX - rect.left));
        const curY = Math.max(0, Math.min(rect.height, moveEvent.clientY - rect.top));
        const dx = curX - startX;
        const dy = curY - startY;

        if (!didDrag && Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
        didDrag = true;

        const left = Math.min(startX, curX);
        const top = Math.min(startY, curY);
        const width = Math.abs(dx);
        const height = Math.abs(dy);
        const right = left + width;
        const bottom = top + height;

        setMarquee({ x: left, y: top, width, height });

        const hitIds = itemBoxes
          .filter(
            (box) =>
              box.left < right &&
              box.right > left &&
              box.top < bottom &&
              box.bottom > top
          )
          .map((box) => box.id);

        if (additive) {
          const merged = new Set<string>(baseSelection);
          for (const id of hitIds) merged.add(id);
          setSelectedIconIds(Array.from(merged));
        } else {
          setSelectedIconIds(hitIds);
        }
      };

      const handleUp = () => {
        setMarquee(null);
        if (!didDrag && !additive) {
          setSelectedIconIds([]);
        }
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
    },
    [
      desktopRef,
      closeContextMenu,
      setRenamingFolderId,
      visibleDesktopItemIds,
      getDesktopItemPosition,
      selectedIconIds,
      setSelectedIconIds,
    ]
  );

  // Unified drag handler for both Cartridges AND Folders, with live Drag-into-Folder & Trash drop detection
  const handleDesktopItemPointerDown = useCallback(
    (itemId: string, e: PointerEvent<HTMLDivElement>) => {
      closeContextMenu();
      const isModifier = e.shiftKey || e.metaKey || e.ctrlKey;

      if (isModifier) {
        setSelectedIconIds((prev) =>
          prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
        );
        return;
      }

      const alreadyInMulti = selectedIconSet.has(itemId) && selectedIconIds.length > 1;
      const dragIds: string[] = alreadyInMulti ? selectedIconIds : [itemId];
      if (!alreadyInMulti) {
        setSelectedIconIds([itemId]);
      }

      if (e.button !== 0) return;

      const desktopRect = desktopRef.current?.getBoundingClientRect();
      const desktopW = desktopRect ? desktopRect.width : window.innerWidth;
      const desktopH = desktopRect ? desktopRect.height : Math.max(460, window.innerHeight - 80);

      const origPositions: Record<string, ShortcutPosition> = {};
      const sourceById: Record<string, 'sidebar' | 'desktop'> = {};
      let minOrigX = Infinity;
      let maxOrigX = -Infinity;
      let minOrigY = Infinity;
      let maxOrigY = -Infinity;

      visibleDesktopItemIds.forEach((id, idx) => {
        if (!dragIds.includes(id)) return;
        const pos = getDesktopItemPosition(id, idx);
        origPositions[id] = pos;
        sourceById[id] = isDockedInSidebar
          ? isDockedInSidebar(id)
            ? 'sidebar'
            : 'desktop'
          : pos.x <= 64
            ? 'sidebar'
            : 'desktop';
        if (pos.x < minOrigX) minOrigX = pos.x;
        if (pos.x > maxOrigX) maxOrigX = pos.x;
        if (pos.y < minOrigY) minOrigY = pos.y;
        if (pos.y > maxOrigY) maxOrigY = pos.y;
      });

      const dragLibraryAssetIds = dragIds.filter((id) => Boolean(libraryAssetIdSet?.has(id)));
      const systemFolderIds = dragIds.filter((id) => Boolean(isSystemFolder?.(id)));
      const dragAppIds = dragIds.filter(
        (id) =>
          !id.startsWith('folder-') &&
          !isSystemFolder?.(id) &&
          !libraryAssetIdSet?.has(id) &&
          id !== 'craft-system' &&
          id !== 'craft-trash'
      );
      const draggingTrashItself = dragIds.includes('craft-trash');
      const trashableFolderIds = dragIds.filter((id) => id.startsWith('folder-'));
      const trashableCartridgeIds = dragIds.filter(
        (id) =>
          !id.startsWith('folder-') &&
          !isSystemFolder?.(id) &&
          !libraryAssetIdSet?.has(id) &&
          !isProtectedApp(id)
      );
      const hasProtectedDragItem = dragIds.some(
        (id) =>
          !id.startsWith('folder-') &&
          !isSystemFolder?.(id) &&
          !libraryAssetIdSet?.has(id) &&
          isProtectedApp(id) &&
          id !== 'craft-trash'
      );
      const canDropOnTrash =
        !draggingTrashItself &&
        !hasProtectedDragItem &&
        (trashableFolderIds.length > 0 ||
          trashableCartridgeIds.length > 0 ||
          (systemFolderIds.length > 0 && Boolean(onUnpinFolderShortcut)) ||
          (dragLibraryAssetIds.length > 0 && Boolean(onDeleteLibraryAsset)));

      const candidateFolders =
        dragAppIds.length > 0 ||
        (dragLibraryAssetIds.length > 0 && Boolean(onMoveLibraryAssetToFolder)) ||
        (trashableFolderIds.length > 0 && Boolean(moveFolderToPath))
          ? desktopFolders
              .filter((f) => !dragIds.includes(f.id))
              .map((f, idx) => {
                const folderEl = document.querySelector<HTMLElement>(
                  `[data-desktop-folder-id="${f.id}"]`
                );
                if (folderEl && desktopRect) {
                  const fRect = folderEl.getBoundingClientRect();
                  if (fRect.width > 0 && fRect.height > 0) {
                    return {
                      id: f.id,
                      left: fRect.left - desktopRect.left,
                      top: fRect.top - desktopRect.top,
                      right: fRect.right - desktopRect.left,
                      bottom: fRect.bottom - desktopRect.top,
                    };
                  }
                }
                const pos = getDesktopItemPosition(f.id, visibleDesktopShortcutsCount + idx);
                return {
                  id: f.id,
                  left: pos.x,
                  top: pos.y,
                  right: pos.x + DESKTOP_ICON_BOX_W,
                  bottom: pos.y + DESKTOP_ICON_BOX_H,
                };
              })
          : [];

      const startX = e.clientX;
      const startY = e.clientY;
      let moved = false;
      let lastUpdates: Record<string, ShortcutPosition> = {};
      let hoveredFolderId: string | null = null;
      let hoveredTrash = false;
      let hoveredExplorerEl: HTMLElement | null = null;
      let hoveredExplorerPath: ExplorerPath | null = null;

      const setExplorerHover = (el: HTMLElement | null, nextPath: ExplorerPath | null) => {
        if (hoveredExplorerEl && hoveredExplorerEl !== el) {
          hoveredExplorerEl.removeAttribute('data-explorer-drop-hover');
        }
        hoveredExplorerEl = el;
        hoveredExplorerPath = nextPath;
        if (el) {
          el.setAttribute('data-explorer-drop-hover', 'true');
        }
      };

      const minDx = 16 - minOrigX;
      const maxDx = Math.max(minDx, desktopW - DESKTOP_ICON_BOX_W - 16 - maxOrigX);
      const minDy = 16 - minOrigY;
      const maxDy = Math.max(minDy, desktopH - DESKTOP_ICON_BOX_H - 16 - maxOrigY);

      const dockTrashEl = document.querySelector<HTMLElement>('[data-dock-trash="true"]');
      const rawDockTrashRect = dockTrashEl ? dockTrashEl.getBoundingClientRect() : null;
      const dockTrashRect =
        rawDockTrashRect && rawDockTrashRect.width > 0 && rawDockTrashRect.height > 0
          ? rawDockTrashRect
          : null;

      const handleMove = (moveEvent: globalThis.PointerEvent) => {
        const rawDx = moveEvent.clientX - startX;
        const rawDy = moveEvent.clientY - startY;
        if (!moved && Math.abs(rawDx) < 4 && Math.abs(rawDy) < 4) return;
        moved = true;
        draggingDesktopItemRef.current = true;

        const overDockTrash =
          Boolean(dockTrashRect) &&
          !draggingTrashItself &&
          moveEvent.clientX >= dockTrashRect!.left - 8 &&
          moveEvent.clientX <= dockTrashRect!.right + 8 &&
          moveEvent.clientY >= dockTrashRect!.top - 8 &&
          moveEvent.clientY <= dockTrashRect!.bottom + 8;

        if (desktopRect) {
          const px = moveEvent.clientX - desktopRect.left;
          const py = moveEvent.clientY - desktopRect.top;

          if (!overDockTrash && candidateFolders.length > 0) {
            const hit = candidateFolders.find(
              (fb) => px >= fb.left && px <= fb.right && py >= fb.top && py <= fb.bottom
            );
            hoveredFolderId = hit ? hit.id : null;
            setDropTargetFolderId(hoveredFolderId);
          } else {
            hoveredFolderId = null;
            setDropTargetFolderId(null);
          }
        }

        const overTrash = overDockTrash;
        hoveredTrash = overTrash;
        setDropTargetTrash(overTrash && canDropOnTrash);

        // Check if dragging over an open Explorer window drop zone
        let foundExpEl: HTMLElement | null = null;
        let foundExpPath: ExplorerPath | null = null;
        if (typeof document.elementsFromPoint === 'function') {
          const stack = document.elementsFromPoint(moveEvent.clientX, moveEvent.clientY);
          for (const node of stack) {
            if (!(node instanceof HTMLElement)) continue;
            if (node.closest('[data-desktop-icon="true"]')) continue;
            const winEl = node.closest('.neu-window');
            const dropEl = node.closest<HTMLElement>('[data-explorer-drop-path]');
            if (dropEl) {
              foundExpEl = dropEl;
              foundExpPath = dropEl.getAttribute('data-explorer-drop-path') as ExplorerPath;
              break;
            }
            if (winEl) {
              // Cursor is over another window on top of Explorer
              break;
            }
          }
        }
        if (foundExpPath && foundExpPath !== '/desktop') {
          setExplorerHover(foundExpEl, foundExpPath);
        } else {
          setExplorerHover(null, null);
        }

        const clampedDx = Math.max(minDx, Math.min(maxDx, rawDx));
        const clampedDy = Math.max(minDy, Math.min(maxDy, rawDy));
        const updates: Record<string, ShortcutPosition> = {};

        for (const id of dragIds) {
          const orig = origPositions[id];
          if (!orig) continue;
          const nextX = Math.round(orig.x + clampedDx);
          const nextY = Math.round(orig.y + clampedDy);
          updates[id] = { x: nextX, y: nextY };
        }

        lastUpdates = updates;
        moveShortcuts(updates);
      };

      const handleUp = () => {
        draggingDesktopItemRef.current = false;
        setDropTargetFolderId(null);
        setDropTargetTrash(false);
        const dropExpPath = hoveredExplorerPath;
        setExplorerHover(null, null);
        if (moved && dropExpPath && dropExpPath !== '/desktop') {
          moveShortcuts(origPositions);
          if (dropExpPath === '/trash') {
            if (canDropOnTrash) {
              for (const fid of trashableFolderIds) {
                if (openFolderId === fid) setOpenFolderId(null);
                deleteFolder(fid);
              }
              for (const cid of trashableCartridgeIds) {
                moveCartridgeToTrash(cid);
              }
              if (onDeleteLibraryAsset) {
                for (const aid of dragLibraryAssetIds) {
                  onDeleteLibraryAsset(aid);
                }
              }
              if (onUnpinFolderShortcut) {
                for (const sid of systemFolderIds) {
                  if (openFolderId === sid) setOpenFolderId(null);
                  onUnpinFolderShortcut(sid);
                }
              }
              setSelectedIconIds([]);
            } else if (hasProtectedDragItem) {
              showToast('System tools cannot be moved to Trash.');
            }
          } else if (onDropItemsOnExplorerPath) {
            onDropItemsOnExplorerPath(dropExpPath, dragIds, sourceById);
            setSelectedIconIds([]);
          } else if (dropExpPath.startsWith('/folders/')) {
            const targetFid = dropExpPath.slice('/folders/'.length);
            if (dragAppIds.length > 0) moveItemsToFolder(targetFid, dragAppIds);
            if (onMoveLibraryAssetToFolder) {
              for (const aid of dragLibraryAssetIds) {
                onMoveLibraryAssetToFolder(aid, targetFid);
              }
            }
            if (moveFolderToPath) {
              for (const fid of trashableFolderIds) {
                if (fid !== targetFid) moveFolderToPath(fid, dropExpPath);
              }
            }
            setSelectedIconIds([]);
          } else if (dropExpPath === '/cartridges' && onMoveLibraryAssetToFolder) {
            for (const aid of dragLibraryAssetIds) {
              onMoveLibraryAssetToFolder(aid, undefined);
            }
            if (moveFolderToPath) {
              for (const fid of trashableFolderIds) {
                moveFolderToPath(fid, dropExpPath);
              }
            }
            setSelectedIconIds([]);
          } else if (moveFolderToPath || onUnpinFolderShortcut) {
            if (moveFolderToPath) {
              for (const fid of trashableFolderIds) {
                moveFolderToPath(fid, dropExpPath);
              }
            }
            if (onUnpinFolderShortcut) {
              for (const sid of systemFolderIds) {
                onUnpinFolderShortcut(sid);
              }
            }
            setSelectedIconIds([]);
          }
          if (dragIds.some((id) => sourceById[id] === 'sidebar') && onArrangeSidebar) {
            onArrangeSidebar();
          }
        } else if (moved && hoveredTrash && !draggingTrashItself) {
          moveShortcuts(origPositions);
          if (canDropOnTrash) {
            for (const fid of trashableFolderIds) {
              if (openFolderId === fid) setOpenFolderId(null);
              deleteFolder(fid);
            }
            for (const cid of trashableCartridgeIds) {
              moveCartridgeToTrash(cid);
            }
            if (onDeleteLibraryAsset) {
              for (const aid of dragLibraryAssetIds) {
                onDeleteLibraryAsset(aid);
              }
            }
            if (onUnpinFolderShortcut) {
              for (const sid of systemFolderIds) {
                if (openFolderId === sid) setOpenFolderId(null);
                onUnpinFolderShortcut(sid);
              }
            }
            setSelectedIconIds([]);
          } else if (hasProtectedDragItem) {
            showToast('System tools cannot be moved to Trash.');
          }
          if (dragIds.some((id) => sourceById[id] === 'sidebar') && onArrangeSidebar) {
            onArrangeSidebar();
          }
        } else if (
          moved &&
          hoveredFolderId &&
          (dragAppIds.length > 0 ||
            (dragLibraryAssetIds.length > 0 && Boolean(onMoveLibraryAssetToFolder)) ||
            (trashableFolderIds.length > 0 && moveFolderToPath))
        ) {
          moveShortcuts(origPositions);
          if (dragAppIds.length > 0) {
            moveItemsToFolder(hoveredFolderId, dragAppIds);
          }
          if (onMoveLibraryAssetToFolder) {
            for (const aid of dragLibraryAssetIds) {
              onMoveLibraryAssetToFolder(aid, hoveredFolderId);
            }
          }
          if (moveFolderToPath && trashableFolderIds.length > 0) {
            for (const fid of trashableFolderIds) {
              if (fid !== hoveredFolderId) {
                moveFolderToPath(fid, `/folders/${hoveredFolderId}`);
              }
            }
          }
          setSelectedIconIds([hoveredFolderId]);
          if (dragIds.some((id) => sourceById[id] === 'sidebar') && onArrangeSidebar) {
            onArrangeSidebar();
          }
        } else if (moved) {
          const finalUpdates: Record<string, ShortcutPosition> = {};
          let touchesSidebar = dragIds.some((id) => sourceById[id] === 'sidebar');
          const maxCol = Math.max(
            0,
            Math.floor(
              (desktopW - DESKTOP_TILE_ORIGIN_X - DESKTOP_ICON_BOX_W - 16) / DESKTOP_TILE_STEP_X
            )
          );
          const maxRow = Math.max(
            0,
            Math.floor(
              (desktopH - DESKTOP_TILE_ORIGIN_Y - DESKTOP_ICON_BOX_H - 16) / DESKTOP_TILE_STEP_Y
            )
          );
          const occupiedKeys = new Set<string>();
          if (gridSnap) {
            visibleDesktopItemIds.forEach((id, idx) => {
              if (dragIds.includes(id)) return;
              const isSidebarItem = isDockedInSidebar
                ? isDockedInSidebar(id)
                : getDesktopItemPosition(id, idx).x <= 64;
              if (isSidebarItem) return;
              const pos = getDesktopItemPosition(id, idx);
              const c = Math.max(
                0,
                Math.min(maxCol, Math.round((pos.x - DESKTOP_TILE_ORIGIN_X) / DESKTOP_TILE_STEP_X))
              );
              const r = Math.max(
                0,
                Math.min(maxRow, Math.round((pos.y - DESKTOP_TILE_ORIGIN_Y) / DESKTOP_TILE_STEP_Y))
              );
              occupiedKeys.add(`${c},${r}`);
            });
          }

          const orderedDragIds = [...dragIds].sort((a, b) => {
            const pa = lastUpdates[a] ?? origPositions[a];
            const pb = lastUpdates[b] ?? origPositions[b];
            return (pa?.y ?? 0) - (pb?.y ?? 0) || (pa?.x ?? 0) - (pb?.x ?? 0);
          });

          for (const id of orderedDragIds) {
            const rawPos = lastUpdates[id] ?? origPositions[id];
            if (!rawPos) continue;
            if (rawPos.x <= 64) {
              touchesSidebar = true;
              finalUpdates[id] = { x: DESKTOP_TILE_ORIGIN_X, y: Math.max(16, rawPos.y) };
              continue;
            }
            if (gridSnap) {
              const targetCol = Math.round(
                (rawPos.x - DESKTOP_TILE_ORIGIN_X) / DESKTOP_TILE_STEP_X
              );
              const targetRow = Math.round(
                (rawPos.y - DESKTOP_TILE_ORIGIN_Y) / DESKTOP_TILE_STEP_Y
              );
              const cell = findNearestFreeTileCell(
                targetCol,
                targetRow,
                maxCol,
                maxRow,
                occupiedKeys,
                1
              );
              occupiedKeys.add(`${cell.col},${cell.row}`);
              finalUpdates[id] = { x: cell.x, y: cell.y };
            } else {
              finalUpdates[id] = rawPos;
            }
          }

          if (Object.keys(finalUpdates).length > 0) {
            moveShortcuts(finalUpdates);
          }
          if (touchesSidebar && onArrangeSidebar) {
            onArrangeSidebar();
          }
        } else if (!moved && alreadyInMulti) {
          setSelectedIconIds([itemId]);
        }
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
    },
    [
      desktopRef,
      closeContextMenu,
      selectedIconSet,
      selectedIconIds,
      setSelectedIconIds,
      visibleDesktopItemIds,
      visibleDesktopShortcutsCount,
      desktopFolders,
      getDesktopItemPosition,
      isProtectedApp,
      isSystemFolder,
      onUnpinFolderShortcut,
      gridSnap,
      moveShortcuts,
      openFolderId,
      setOpenFolderId,
      deleteFolder,
      moveCartridgeToTrash,
      showToast,
      moveItemsToFolder,
      moveFolderToPath,
      onDropItemsOnExplorerPath,
      isDockedInSidebar,
      onArrangeSidebar,
      libraryAssetIdSet,
      onMoveLibraryAssetToFolder,
      onDeleteLibraryAsset,
    ]
  );

  // Align selected desktop items (2+) cleanly into column/row/grid
  const alignSelectedIcons = useCallback(
    (mode: 'column' | 'row' | 'grid') => {
      if (selectedIconIds.length < 2) return;
      const desktopRect = desktopRef.current?.getBoundingClientRect();
      const desktopW = desktopRect ? desktopRect.width : window.innerWidth;
      const desktopH = desktopRect ? desktopRect.height : Math.max(460, window.innerHeight - 80);

      const entries = visibleDesktopItemIds
        .map((id, idx) => ({ id, pos: getDesktopItemPosition(id, idx) }))
        .filter((entry) => selectedIconSet.has(entry.id));

      if (entries.length < 2) return;

      const sorted = [...entries].sort((a, b) =>
        mode === 'row' ? a.pos.x - b.pos.x || a.pos.y - b.pos.y : a.pos.y - b.pos.y || a.pos.x - b.pos.x
      );

      const maxCol = Math.max(
        0,
        Math.floor(
          (desktopW - DESKTOP_TILE_ORIGIN_X - DESKTOP_ICON_BOX_W - 16) / DESKTOP_TILE_STEP_X
        )
      );
      const maxRow = Math.max(
        0,
        Math.floor(
          (desktopH - DESKTOP_TILE_ORIGIN_Y - DESKTOP_ICON_BOX_H - 16) / DESKTOP_TILE_STEP_Y
        )
      );
      const maxX = DESKTOP_TILE_ORIGIN_X + maxCol * DESKTOP_TILE_STEP_X;
      const maxY = DESKTOP_TILE_ORIGIN_Y + maxRow * DESKTOP_TILE_STEP_Y;
      const stepX = DESKTOP_TILE_STEP_X;
      const stepY = DESKTOP_TILE_STEP_Y;
      const minAnchorX = Math.min(...sorted.map((e) => e.pos.x));
      const minAnchorY = Math.min(...sorted.map((e) => e.pos.y));
      const anchorX = gridSnap
        ? snapPosToTileGrid({ x: minAnchorX, y: minAnchorY }, desktopW, desktopH).x
        : Math.max(16, Math.min(maxX, Math.round(minAnchorX)));
      const anchorY = gridSnap
        ? snapPosToTileGrid({ x: minAnchorX, y: minAnchorY }, desktopW, desktopH).y
        : Math.max(16, Math.min(maxY, Math.round(minAnchorY)));

      const maxCols = Math.max(1, Math.floor((desktopW - anchorX - 16) / stepX));
      const maxRows = Math.max(1, Math.floor((desktopH - anchorY - 16) / stepY));
      const gridCols = Math.min(maxCols, Math.max(2, Math.ceil(Math.sqrt(sorted.length))));

      const updates: Record<string, ShortcutPosition> = {};
      sorted.forEach((entry, i) => {
        let col = 0;
        let row = 0;
        if (mode === 'column') {
          row = i % maxRows;
          col = Math.floor(i / maxRows);
        } else if (mode === 'row') {
          col = i % maxCols;
          row = Math.floor(i / maxCols);
        } else {
          col = i % gridCols;
          row = Math.floor(i / gridCols);
        }

        const nextX = Math.max(16, Math.min(maxX, anchorX + col * stepX));
        const nextY = Math.max(16, Math.min(maxY, anchorY + row * stepY));
        updates[entry.id] = { x: nextX, y: nextY };
      });

      moveShortcuts(updates);
      const label = mode === 'column' ? 'column' : mode === 'row' ? 'row' : 'grid';
      showToast(`Aligned ${sorted.length} items into a ${label}.`);
    },
    [
      desktopRef,
      selectedIconIds.length,
      visibleDesktopItemIds,
      getDesktopItemPosition,
      selectedIconSet,
      gridSnap,
      moveShortcuts,
      showToast,
    ]
  );

  // Also return typesafe event adapter signature reference for MouseEvent consumers if needed
  void (undefined as unknown as MouseEvent | AppId);

  return {
    marquee,
    dropTargetFolderId,
    dropTargetTrash,
    draggingDesktopItemRef,
    handleDesktopPointerDown,
    handleDesktopItemPointerDown,
    alignSelectedIcons,
  };
}
