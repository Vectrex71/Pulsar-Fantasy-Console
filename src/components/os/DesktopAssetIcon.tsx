import { useEffect, useRef, useState } from 'react';
import type { LibraryAsset, ShortcutPosition } from '../../types/craft';
import { AssetPreviewThumb } from './AssetPreviewThumb';

interface DesktopAssetIconProps {
  asset: LibraryAsset;
  position: ShortcutPosition;
  selected: boolean;
  isCut?: boolean;
  isRenaming: boolean;
  onPointerDownAsset: (e: React.PointerEvent<HTMLDivElement>) => void;
  onOpen: () => void;
  onStartRename: () => void;
  onCommitRename: (nextName: string) => void;
  onCancelRename: () => void;
  onContextMenu: (e: React.MouseEvent<HTMLDivElement>) => void;
}

export function DesktopAssetIcon({
  asset,
  position,
  selected,
  isCut = false,
  isRenaming,
  onPointerDownAsset,
  onOpen,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onContextMenu,
}: DesktopAssetIconProps) {
  const [draftName, setDraftName] = useState(asset.name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isRenaming) {
      setDraftName(asset.name);
      window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 0);
    }
  }, [isRenaming, asset.name]);

  return (
    <div
      role="button"
      tabIndex={0}
      data-desktop-icon="true"
      data-desktop-asset-id={asset.id}
      onPointerDown={(e) => {
        if (isRenaming) {
          e.stopPropagation();
          return;
        }
        e.stopPropagation();
        onPointerDownAsset(e);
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
      className={`group absolute left-0 top-0 z-10 flex w-[104px] flex-col items-center gap-1 border-2 px-1 py-1 select-none outline-none cursor-grab active:cursor-grabbing transition-all ${
        isCut ? 'opacity-55' : ''
      } ${
        selected
          ? 'border-[var(--craft-select-border)] bg-[var(--craft-select-bg)]'
          : 'border-transparent hover:bg-white/15'
      }`}
    >
      <div className="flex h-[58px] w-full items-center justify-center">
        <AssetPreviewThumb asset={asset} sizeVariant="tile" />
      </div>

      {isRenaming ? (
        <input
          ref={inputRef}
          type="text"
          maxLength={48}
          value={draftName}
          onChange={(e) => setDraftName(e.target.value)}
          onBlur={() => onCommitRename(draftName)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') onCommitRename(draftName);
            else if (e.key === 'Escape') onCancelRename();
          }}
          className="w-[96px] border-2 border-[var(--craft-accent)] bg-white px-1 py-0.5 text-center font-mono-tech text-[10px] font-bold text-slate-900 outline-none"
        />
      ) : (
        <span
          onDoubleClick={(e) => {
            e.stopPropagation();
            onStartRename();
          }}
          style={
            selected
              ? { backgroundColor: 'var(--craft-accent)', color: '#FFFFFF' }
              : {
                  backgroundColor: 'var(--craft-icon-label-bg)',
                  color: 'var(--craft-icon-label-text)',
                }
          }
          className="line-clamp-2 max-w-full break-words border border-[var(--craft-ink-border)] px-1.5 py-0.5 text-center font-pixel text-[8.5px] font-bold leading-tight shadow-[2px_2px_0_rgba(16,20,28,0.28)] transition-colors"
        >
          {asset.name}
        </span>
      )}
    </div>
  );
}
