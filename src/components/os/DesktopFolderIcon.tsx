import { useEffect, useRef, useState } from 'react';
import {
  LIBRARY_ASSET_DRAG_MIME,
  parseLibraryAssetDragData,
  type LibraryDragPayload,
} from '../../lib/projectAssets';
import {
  getFolderColorPalette,
  type DesktopFolder,
  type FolderColor,
  type ShortcutPosition,
} from '../../types/craft';
import type { ExplorerDragPayload } from '../apps/explorer/explorerUtils';

interface CraftDrawerArtworkProps {
  uid: string;
  color?: FolderColor;
  count?: number;
  selected?: boolean;
  isOpen?: boolean;
  isDropTarget?: boolean;
  useThemeAccent?: boolean;
  width?: number;
  height?: number;
  className?: string;
}

/**
 * Minimalist 2-plane matte PULSAR Drawer artwork.
 * Matches the exact matte titanium shell & calm soft-white surface of PULSAR Cartridges,
 * paired with user-selectable wallpaper-harmonized color accents.
 */
export function CraftDrawerArtwork({
  uid,
  color = 'blue',
  count = 0,
  selected = false,
  isOpen = false,
  isDropTarget = false,
  useThemeAccent = false,
  width = 60,
  height = 54,
  className = '',
}: CraftDrawerArtworkProps) {
  const palette = getFolderColorPalette(color);
  const stripColor = useThemeAccent ? 'var(--craft-accent)' : palette.strip;
  const handleColor = useThemeAccent ? 'var(--craft-accent)' : palette.handle;
  const swatchColor = useThemeAccent ? 'var(--craft-accent-bright)' : palette.swatch;
  const isActive = isOpen || isDropTarget || selected;

  return (
    <svg
      viewBox="0 0 60 54"
      width={width}
      height={height}
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        {/* Exact matte titanium-slate gradient matching official PULSAR Cartridges */}
        <linearGradient id={`${uid}-shell`} x1="0" y1="11" x2="0" y2="49" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isDropTarget ? palette.swatch : '#3C4B61'} />
          <stop offset="100%" stopColor={isDropTarget ? palette.strip : '#253042'} />
        </linearGradient>

        {/* Clean clip for the recessed drawer face + top accent strip */}
        <clipPath id={`${uid}-face-clip`}>
          <rect x="7" y="16" width="46" height="27.5" rx="0" />
        </clipPath>
      </defs>

      {/* Subtle peeking cartridge tabs tucked cleanly behind the drawer rim when populated */}
      {count > 0 && (
        <g
          className={
            isOpen || isDropTarget
              ? '-translate-y-[1.5px] transition-transform duration-150'
              : 'transition-transform duration-150'
          }
        >
          <rect
            x="11"
            y="6.5"
            width="13"
            height="9"
            rx="2"
            fill="#3C4B61"
            stroke="#1B2331"
            strokeWidth="1.1"
          />
          <rect x="13" y="8.2" width="9" height="2.4" rx="0.7" fill={stripColor} />

          {count > 1 && (
            <>
              <rect
                x="26"
                y="5.5"
                width="13"
                height="10"
                rx="2"
                fill="#B83246"
                stroke="#691321"
                strokeWidth="1.1"
              />
              <rect x="28" y="7.2" width="9" height="2.4" rx="0.7" fill="#F8FAFC" opacity="0.9" />
            </>
          )}

          {count > 2 && (
            <>
              <rect
                x="41"
                y="7"
                width="10"
                height="8.5"
                rx="2"
                fill="#1B8AA0"
                stroke="#0B4350"
                strokeWidth="1.1"
              />
              <rect x="42.8" y="8.6" width="6.4" height="2.2" rx="0.7" fill="#F1F8FA" opacity="0.9" />
            </>
          )}
        </g>
      )}

      {/* Layer 1: Crisp 0px Matte Titanium Drawer Housing */}
      <rect
        x="2.5"
        y="11.5"
        width="55"
        height="36.5"
        rx="0"
        fill={`url(#${uid}-shell)`}
        stroke={selected || isDropTarget ? swatchColor : '#1B2331'}
        strokeWidth={selected || isDropTarget ? '2' : '1.5'}
      />

      {/* Crisp top pixel highlight rim */}
      <path
        d="M4 13 H56"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1.2"
      />

      {/* Layer 2: Crisp Recessed Drawer Face */}
      <rect
        x="7"
        y="16"
        width="46"
        height="27.5"
        rx="0"
        fill={isDropTarget ? (useThemeAccent ? '#FFF3E8' : palette.dropFill) : '#EAF0F6'}
        stroke="#1F2939"
        strokeWidth="1.1"
      />

      {/* Clipped Color-Coded Top Index Strip */}
      <g clipPath={`url(#${uid}-face-clip)`}>
        <rect
          x="7"
          y="16"
          width="46"
          height="6.2"
          fill={isDropTarget ? swatchColor : stripColor}
        />
      </g>

      {/* Square 16-Bit Drawer Pull Latch */}
      <rect
        x="21"
        y="30"
        width="18"
        height="4.5"
        rx="0"
        fill={isActive ? swatchColor : handleColor}
        stroke="#181E29"
        strokeWidth="0.9"
      />
      <path
        d="M22 31.2 H38"
        stroke="rgba(255,255,255,0.35)"
        strokeWidth="0.9"
      />
    </svg>
  );
}

interface DesktopFolderIconProps {
  folder: DesktopFolder;
  position: ShortcutPosition;
  selected: boolean;
  isOpen?: boolean;
  isDropTarget: boolean;
  isRenaming: boolean;
  itemCount?: number;
  onPointerDownFolder: (e: React.PointerEvent<HTMLDivElement>) => void;
  onOpen: () => void;
  onStartRename?: () => void;
  onCommitRename: (nextName: string) => void;
  onCancelRename: () => void;
  onContextMenu: (e: React.MouseEvent<HTMLDivElement>) => void;
  onDropLibraryPayload?: (payload: LibraryDragPayload, folderId: string) => void;
  onDropExplorerPayload?: (payload: ExplorerDragPayload, folderId: string) => void;
  onDropExternalFiles?: (files: FileList, folderId: string) => void;
}

export function DesktopFolderIcon({
  folder,
  position,
  selected,
  isOpen = false,
  isDropTarget,
  isRenaming,
  itemCount,
  onPointerDownFolder,
  onOpen,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onContextMenu,
  onDropLibraryPayload,
  onDropExplorerPayload,
  onDropExternalFiles,
}: DesktopFolderIconProps) {
  const [draftName, setDraftName] = useState(folder.name);
  const [isHtmlDragOver, setIsHtmlDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isRenaming) {
      setDraftName(folder.name);
      window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 0);
    }
  }, [isRenaming, folder.name]);

  const count = itemCount ?? folder.itemIds.length;
  const activeDrop = isDropTarget || isHtmlDragOver;
  const uid = `drawer-${folder.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const palette = getFolderColorPalette(folder.color);

  const canAcceptHtmlDrop = (dt: DataTransfer | null): boolean => {
    if (!dt) return false;
    const types = Array.from(dt.types ?? []);
    return (
      types.includes('application/x-craft-explorer') ||
      types.includes(LIBRARY_ASSET_DRAG_MIME) ||
      (Boolean(onDropExternalFiles) && types.includes('Files'))
    );
  };

  return (
    <div
      role="button"
      tabIndex={0}
      data-desktop-icon="true"
      data-desktop-folder-id={folder.id}
      onPointerDown={(e) => {
        if (isRenaming) {
          e.stopPropagation();
          return;
        }
        e.stopPropagation();
        onPointerDownFolder(e);
      }}
      onDragOver={(e) => {
        if (!canAcceptHtmlDrop(e.dataTransfer)) return;
        e.preventDefault();
        e.stopPropagation();
        setIsHtmlDragOver(true);
      }}
      onDragLeave={(e) => {
        if (isHtmlDragOver && !e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsHtmlDragOver(false);
        }
      }}
      onDrop={(e) => {
        if (!canAcceptHtmlDrop(e.dataTransfer)) return;
        e.preventDefault();
        e.stopPropagation();
        setIsHtmlDragOver(false);
        const rawExp = e.dataTransfer.getData('application/x-craft-explorer');
        if (rawExp && onDropExplorerPayload) {
          try {
            const expPayload = JSON.parse(rawExp) as ExplorerDragPayload;
            if (expPayload && expPayload.id) {
              if (expPayload.kind === 'folder' && expPayload.id === folder.id) return;
              onDropExplorerPayload(expPayload, folder.id);
              return;
            }
          } catch {
            // fall through to library/file drops
          }
        }
        const payload = parseLibraryAssetDragData(e.dataTransfer);
        if (payload && onDropLibraryPayload) {
          onDropLibraryPayload(payload, folder.id);
          return;
        }
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0 && onDropExternalFiles) {
          onDropExternalFiles(e.dataTransfer.files, folder.id);
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenu(e);
      }}
      onDoubleClick={(e) => {
        if (isRenaming) return;
        e.stopPropagation();
        onOpen();
      }}
      onKeyDown={(e) => {
        if (isRenaming) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      style={{
        transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
      }}
      className={`group absolute left-0 top-0 z-10 flex w-[96px] flex-col items-center gap-1 border-2 px-1 py-1 select-none outline-none cursor-grab active:cursor-grabbing transition-colors ${
        activeDrop
          ? 'border-[var(--craft-accent)] bg-[var(--craft-drop-bg)] scale-[1.04]'
          : selected
            ? 'border-[var(--craft-select-border)] bg-[var(--craft-select-bg)]'
            : 'border-transparent hover:bg-white/15'
      }`}
    >
      <div className="relative flex h-[60px] w-[62px] items-center justify-center">
        <CraftDrawerArtwork
          uid={uid}
          color={folder.color}
          count={count}
          selected={selected}
          isOpen={isOpen}
          isDropTarget={activeDrop}
          className={`block drop-shadow-[2px_2px_0_rgba(16,20,28,0.38)] transition-transform duration-150 ${
            selected || activeDrop ? 'scale-[1.05]' : 'group-hover:-translate-y-0.5'
          }`}
        />

        {/* Crisp Square Pixel Item Counter Badge */}
        {count > 0 && (
          <span className="font-mono-tech tabular-nums pointer-events-none absolute bottom-1 right-0 border border-[var(--craft-ink-border)] bg-slate-900 px-1 py-0.5 text-[9px] font-bold leading-none text-white">
            {count}
          </span>
        )}
      </div>

      {isRenaming ? (
        <input
          ref={inputRef}
          type="text"
          maxLength={32}
          value={draftName}
          onChange={(e) => setDraftName(e.target.value)}
          onBlur={() => onCommitRename(draftName)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
              onCommitRename(draftName);
            } else if (e.key === 'Escape') {
              onCancelRename();
            }
          }}
          className="w-[88px] border-2 border-[var(--craft-accent)] bg-white px-1 py-0.5 text-center font-mono-tech text-[10px] font-bold text-slate-900 outline-none"
        />
      ) : (
        <span
          onDoubleClick={(e) => {
            if (!onStartRename) return;
            e.stopPropagation();
            onStartRename();
          }}
          style={
            selected || activeDrop
              ? { backgroundColor: palette.strip, color: '#FFFFFF' }
              : {
                  backgroundColor: 'var(--craft-icon-label-bg)',
                  color: 'var(--craft-icon-label-text)',
                }
          }
          className="max-w-full truncate border border-[var(--craft-ink-border)] px-1.5 py-0.5 text-center font-pixel text-[9px] font-bold uppercase leading-tight shadow-[2px_2px_0_rgba(16,20,28,0.28)] transition-colors"
        >
          {folder.name}
        </span>
      )}
    </div>
  );
}
