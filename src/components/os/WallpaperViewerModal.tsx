import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Image as ImageIcon, X } from 'lucide-react';
import { renderSpriteAssetCoverUrl } from '../../lib/diskCoverPreview';
import type { LibraryAsset } from '../../types/craft';
import { useDraggableDialog } from '../../os/hooks/useDraggableDialog';

interface WallpaperViewerModalProps {
  open: boolean;
  asset: LibraryAsset | null;
  allWallpapers: LibraryAsset[];
  onSelectAsset: (asset: LibraryAsset) => void;
  onSetAsWallpaper: (asset: LibraryAsset) => void;
  onClose: () => void;
}

export function WallpaperViewerModal({
  open,
  asset,
  allWallpapers,
  onSelectAsset,
  onSetAsWallpaper,
  onClose,
}: WallpaperViewerModalProps) {
  const { dialogRef, handleTitlePointerDown, dragStyle } = useDraggableDialog<HTMLDivElement>(open);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);

  const imageUrl = useMemo(() => {
    if (!asset) return undefined;
    return asset.imageDataUrl ?? renderSpriteAssetCoverUrl(asset, 0);
  }, [asset]);

  const currentIndex = useMemo(() => {
    if (!asset) return -1;
    return allWallpapers.findIndex((item) => item.id === asset.id);
  }, [asset, allWallpapers]);

  const canNavigate = allWallpapers.length > 1 && currentIndex >= 0;

  useEffect(() => {
    setDims(null);
  }, [asset?.id]);

  useEffect(() => {
    if (!open || !asset) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' && canNavigate) {
        e.preventDefault();
        const prev = allWallpapers[(currentIndex - 1 + allWallpapers.length) % allWallpapers.length];
        if (prev) onSelectAsset(prev);
      } else if (e.key === 'ArrowRight' && canNavigate) {
        e.preventDefault();
        const next = allWallpapers[(currentIndex + 1) % allWallpapers.length];
        if (next) onSelectAsset(next);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, asset, canNavigate, allWallpapers, currentIndex, onSelectAsset, onClose]);

  if (!open || !asset) return null;

  const isPixelated = Boolean(asset.layers && !asset.imageDataUrl);
  const handlePrev = () => {
    if (!canNavigate) return;
    onSelectAsset(allWallpapers[(currentIndex - 1 + allWallpapers.length) % allWallpapers.length]);
  };
  const handleNext = () => {
    if (!canNavigate) return;
    onSelectAsset(allWallpapers[(currentIndex + 1) % allWallpapers.length]);
  };

  return (
    <div
      className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        style={dragStyle}
        role="dialog"
        aria-modal="true"
        aria-label={`Wallpaper preview: ${asset.name}`}
        className="neu-window flex max-h-[88vh] w-full max-w-[920px] flex-col overflow-hidden"
      >
        {/* Titlebar */}
        <div
          onPointerDown={handleTitlePointerDown}
          className="craft-titlebar-active flex h-9 shrink-0 items-center justify-between gap-2 border-b-2 border-[var(--craft-ink-border)] px-2.5 select-none cursor-move"
        >
          <div className="flex min-w-0 items-center gap-2">
            <ImageIcon size={13} className="shrink-0 text-[var(--craft-titlebar-text)]" />
            <span className="truncate font-pixel text-[10px] font-bold uppercase tracking-wider text-[var(--craft-titlebar-text)]">
              {asset.name}
            </span>
            {dims && (
              <span className="shrink-0 font-mono-tech text-[10px] text-[var(--craft-titlebar-text)] opacity-80">
                {dims.w}×{dims.h}
              </span>
            )}
            {canNavigate && (
              <span className="shrink-0 font-mono-tech text-[10px] text-[var(--craft-titlebar-text)] opacity-75">
                ({currentIndex + 1}/{allWallpapers.length})
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image viewer"
            className="craft-titlebar-btn-light flex h-5 w-5 shrink-0 items-center justify-center cursor-pointer"
          >
            <X size={12} />
          </button>
        </div>

        {/* Image preview stage */}
        <div className="relative flex min-h-[260px] flex-1 items-center justify-center overflow-hidden bg-[#0b1018] p-4">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={asset.name}
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  setDims({ w: img.naturalWidth, h: img.naturalHeight });
                }
              }}
              className="max-h-[64vh] max-w-full object-contain border border-white/10 shadow-[0_8px_28px_rgba(0,0,0,0.6)]"
              style={{ imageRendering: isPixelated ? 'pixelated' : 'auto' }}
            />
          ) : (
            <p className="font-mono-tech text-xs text-slate-400">
              No image data available for this wallpaper.
            </p>
          )}

          {canNavigate && (
            <>
              <button
                type="button"
                onClick={handlePrev}
                title="Previous wallpaper (Left Arrow)"
                aria-label="Previous wallpaper"
                className="neu-btn absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center opacity-85 hover:opacity-100 cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={handleNext}
                title="Next wallpaper (Right Arrow)"
                aria-label="Next wallpaper"
                className="neu-btn absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center opacity-85 hover:opacity-100 cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>
            </>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t-2 border-[var(--craft-ink-border)] bg-[var(--craft-surface)] px-3 py-2.5">
          <span className="truncate font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
            {dims
              ? `${dims.w} × ${dims.h} px · ${isPixelated ? 'Pixel Art' : 'Wallpaper Image'}`
              : 'Wallpaper Viewer · Double-click to preview, right-click for quick actions'}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="neu-btn px-3 py-1.5 font-mono-tech text-[11px] font-semibold cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              disabled={!imageUrl}
              onClick={() => {
                onSetAsWallpaper(asset);
                onClose();
              }}
              className="neu-btn-active inline-flex items-center gap-1.5 px-3 py-1.5 font-mono-tech text-[11px] font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <ImageIcon size={12} />
              <span>Set as Wallpaper</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
