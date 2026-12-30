import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { MAX_CANVAS_H, MAX_CANVAS_W, MIN_CANVAS_DIM } from './paintEngine';
import { isValidSpriteSize } from '../../../types/craft';

export type PaintAssetRole = 'sprite' | 'tile' | 'backdrop';

export interface NewCanvasOptions {
  width: number;
  height: number;
  assetRole: PaintAssetRole;
  fillMode: 'transparent' | 'active-color';
  includeBackgroundLayer: boolean;
  syncToStage: boolean;
}

export interface ResizeCanvasOptions {
  width: number;
  height: number;
  assetRole: PaintAssetRole;
}

interface PaintNewCanvasModalProps {
  open: boolean;
  mode?: 'create' | 'resize';
  currentWidth: number;
  currentHeight: number;
  currentAssetRole?: PaintAssetRole;
  forcedRole?: PaintAssetRole | null;
  onClose: () => void;
  onCreate: (opts: NewCanvasOptions) => void;
  onResize?: (opts: ResizeCanvasOptions) => void;
}

const QUICK_SIZES: { label: string; tag: string; w: number; h: number }[] = [
  { label: '4×4', tag: 'Micro', w: 4, h: 4 },
  { label: '8×8', tag: 'Mini Spr', w: 8, h: 8 },
  { label: '16×16', tag: 'Tile / Spr', w: 16, h: 16 },
  { label: '32×32', tag: 'Big Spr', w: 32, h: 32 },
  { label: '64×64', tag: 'Boss Spr', w: 64, h: 64 },
  { label: '128×128', tag: 'Mega Spr', w: 128, h: 128 },
  { label: '320×180', tag: 'Default 16:9', w: 320, h: 180 },
  { label: '480×270', tag: 'Hi-Res 16:9', w: 480, h: 270 },
];

const TILE_SHEET_PRESETS: { label: string; tag: string; w: number; h: number }[] = [
  { label: '1×1', tag: '1 Tile · 16×16', w: 16, h: 16 },
  { label: '4×1', tag: '4 Tiles · 64×16', w: 64, h: 16 },
  { label: '6×1', tag: '6 Tiles · 96×16', w: 96, h: 16 },
  { label: '8×1', tag: '8 Tiles · 128×16', w: 128, h: 16 },
  { label: '4×2', tag: '8 Tiles · 64×32', w: 64, h: 32 },
  { label: '8×4', tag: '32 Tiles · 128×64', w: 128, h: 64 },
];

export function PaintNewCanvasModal({
  open,
  mode = 'create',
  currentWidth,
  currentHeight,
  currentAssetRole,
  forcedRole,
  onClose,
  onCreate,
  onResize,
}: PaintNewCanvasModalProps) {
  const isResize = mode === 'resize';
  const inferredDefaultRole: PaintAssetRole =
    forcedRole ??
    currentAssetRole ??
    (currentWidth <= 128 && currentHeight <= 128 ? 'sprite' : 'backdrop');
  const [assetRole, setAssetRole] = useState<PaintAssetRole>(inferredDefaultRole);
  const [widthInput, setWidthInput] = useState<string>(String(currentWidth));
  const [heightInput, setHeightInput] = useState<string>(String(currentHeight));
  const [fillMode, setFillMode] = useState<'transparent' | 'active-color'>('transparent');
  const [includeBgLayer, setIncludeBgLayer] = useState<boolean>(true);

  useEffect(() => {
    if (!open) return;
    const nextRole: PaintAssetRole =
      forcedRole ??
      currentAssetRole ??
      (currentWidth <= 128 && currentHeight <= 128 ? 'sprite' : 'backdrop');
    setAssetRole(nextRole);
    if (nextRole === 'tile') {
      const isTileSheetDim =
        currentWidth >= 16 &&
        currentHeight >= 16 &&
        currentWidth <= MAX_CANVAS_W &&
        currentHeight <= MAX_CANVAS_H &&
        currentWidth % 16 === 0 &&
        currentHeight % 16 === 0;
      if (!isResize && (forcedRole === 'tile' || !isTileSheetDim)) {
        setWidthInput('64');
        setHeightInput('64');
      } else {
        setWidthInput(String(currentWidth));
        setHeightInput(String(currentHeight));
      }
      setIncludeBgLayer(false);
    } else {
      setWidthInput(String(currentWidth));
      setHeightInput(String(currentHeight));
      setIncludeBgLayer(true);
    }
  }, [open, isResize, currentWidth, currentHeight, currentAssetRole, forcedRole]);

  const clampW = (val: number) =>
    Math.max(MIN_CANVAS_DIM, Math.min(MAX_CANVAS_W, Math.round(val || 16)));
  const clampH = (val: number) =>
    Math.max(MIN_CANVAS_DIM, Math.min(MAX_CANVAS_H, Math.round(val || 16)));

  const parsedW = clampW(Number(widthInput));
  const parsedH = clampH(Number(heightInput));
  const canStageSync =
    assetRole === 'sprite' && parsedW === parsedH && isValidSpriteSize(parsedW);

  const handleSelectRole = (nextRole: PaintAssetRole) => {
    setAssetRole(nextRole);
    if (nextRole === 'tile') {
      setIncludeBgLayer(false);
      if (parsedW < 16 || parsedH < 16 || parsedW > 128 || parsedH > 128 || parsedW % 16 !== 0 || parsedH % 16 !== 0) {
        setWidthInput('64');
        setHeightInput('64');
      }
    } else if (nextRole === 'sprite') {
      if (parsedW > 128 || parsedH > 128) {
        setWidthInput('16');
        setHeightInput('16');
      }
    } else if (nextRole === 'backdrop') {
      if (parsedW <= 128 && parsedH <= 128) {
        setWidthInput('640');
        setHeightInput('360');
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isResize && onResize) {
      onResize({
        width: parsedW,
        height: parsedH,
        assetRole,
      });
      return;
    }
    onCreate({
      width: parsedW,
      height: parsedH,
      assetRole,
      fillMode,
      includeBackgroundLayer: includeBgLayer,
      syncToStage: canStageSync,
    });
  };

  const tileCols = Math.max(1, Math.floor(parsedW / 16));
  const tileRows = Math.max(1, Math.floor(parsedH / 16));
  const tileCount = tileCols * tileRows;
  const willCrop = isResize && (parsedW < currentWidth || parsedH < currentHeight);

  return (
    <AnimatePresence>
      {open && (
        <div
          data-esc-local="true"
          className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center p-4"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              onClose();
            }
          }}
        >
          <motion.form
            noValidate
            initial={{ opacity: 0, scale: 0.9, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 8 }}
            transition={{ type: 'spring', stiffness: 460, damping: 28, mass: 0.7 }}
            onSubmit={handleSubmit}
            className="neu-window pointer-events-auto w-full max-w-[388px] overflow-hidden border border-[#64748b] bg-[var(--craft-surface)] text-[var(--craft-text)] shadow-2xl"
          >
            {/* Title Header */}
            <div className="flex items-center justify-between border-b border-[var(--craft-divider)] bg-[#2c3646] px-3 py-2 text-white">
              <span className="font-mono-tech text-[11px] font-bold tracking-wide">
                {isResize
                  ? assetRole === 'tile'
                    ? 'Resize Tile Sheet (Keep Artwork)'
                    : 'Resize Canvas (Keep Artwork)'
                  : assetRole === 'tile'
                    ? 'New Tile Sheet (16×16 Grid)'
                    : 'New Canvas (2×2 – 640×360)'}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="flex h-5 w-5 items-center justify-center rounded hover:bg-white/15 cursor-pointer"
                aria-label="Close"
              >
                <X size={12} />
              </button>
            </div>

            <div className="space-y-3 p-3.5">
              {/* Asset Type Role Selector */}
              <div className="space-y-1">
                <span className="block font-mono-tech text-[10px] font-bold text-[var(--craft-text-muted)]">
                  Asset Type
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['sprite', 'Sprite (Actor)'],
                      ['tile', 'Tile Sheet'],
                      ['backdrop', 'Backdrop'],
                    ] as const
                  ).map(([roleId, label]) => (
                    <button
                      key={roleId}
                      type="button"
                      onClick={() => handleSelectRole(roleId)}
                      className={`${
                        assetRole === roleId ? 'neu-btn-active' : 'neu-btn'
                      } px-2 py-1.5 font-mono-tech text-[10px] font-bold cursor-pointer`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tile Sheet Layout Presets OR General Quick Presets */}
              {assetRole === 'tile' ? (
                <div className="space-y-1">
                  <span className="block font-mono-tech text-[10px] font-bold text-[var(--craft-text-muted)]">
                    Tile Sheet Grid (16×16 Tiles)
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {TILE_SHEET_PRESETS.map((preset) => {
                      const isSelected = parsedW === preset.w && parsedH === preset.h;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setWidthInput(String(preset.w));
                            setHeightInput(String(preset.h));
                          }}
                          className={`${
                            isSelected ? 'neu-btn-active' : 'neu-btn'
                          } flex flex-col items-center px-1.5 py-1.5 text-center cursor-pointer`}
                        >
                          <span className="font-mono-tech text-[11px] font-bold leading-tight">
                            {preset.label}
                          </span>
                          <span className="text-[8px] opacity-80 leading-tight">
                            {preset.tag}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <span className="block font-mono-tech text-[10px] font-bold text-[var(--craft-text-muted)]">
                    Quick Presets
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {QUICK_SIZES.map((preset) => {
                      const isSelected = parsedW === preset.w && parsedH === preset.h;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setWidthInput(String(preset.w));
                            setHeightInput(String(preset.h));
                            if (preset.w >= 320) {
                              setAssetRole('backdrop');
                            } else if (assetRole === 'backdrop') {
                              setAssetRole('sprite');
                            }
                          }}
                          className={`${
                            isSelected ? 'neu-btn-active' : 'neu-btn'
                          } flex flex-col items-center px-1 py-1 text-center cursor-pointer`}
                        >
                          <span className="font-mono-tech text-[10px] font-bold leading-tight">
                            {preset.label}
                          </span>
                          <span className="text-[8px] opacity-75 leading-tight">
                            {preset.tag}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setWidthInput('48');
                      setHeightInput('36');
                      setAssetRole('backdrop');
                    }}
                    className={`${
                      parsedW === 48 && parsedH === 36 ? 'neu-btn-active' : 'neu-btn'
                    } mt-1.5 flex w-full items-center justify-between px-2.5 py-1.5 font-mono-tech text-[10px] font-bold cursor-pointer`}
                  >
                    <span>Disk Cover · 48×36 px</span>
                    <span className="text-[8.5px] opacity-80">Exact 4:3 Floppy Label</span>
                  </button>
                </div>
              )}

              {/* Manual Width × Height Entry */}
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="block font-mono-tech text-[10px] font-bold text-[var(--craft-text-muted)]">
                    Width ({assetRole === 'tile' ? '16px step' : '2–640 px'})
                  </span>
                  <input
                    type="number"
                    min={assetRole === 'tile' ? 16 : MIN_CANVAS_DIM}
                    max={MAX_CANVAS_W}
                    step={assetRole === 'tile' ? 16 : 1}
                    value={widthInput}
                    onChange={(e) => setWidthInput(e.target.value)}
                    className="neu-inset-sm w-full px-2.5 py-1.5 font-mono-tech text-[12px] font-bold text-[var(--craft-text)] focus:outline-none"
                  />
                </label>

                <label className="space-y-1">
                  <span className="block font-mono-tech text-[10px] font-bold text-[var(--craft-text-muted)]">
                    Height ({assetRole === 'tile' ? '16px step' : '2–360 px'})
                  </span>
                  <input
                    type="number"
                    min={assetRole === 'tile' ? 16 : MIN_CANVAS_DIM}
                    max={MAX_CANVAS_H}
                    step={assetRole === 'tile' ? 16 : 1}
                    value={heightInput}
                    onChange={(e) => setHeightInput(e.target.value)}
                    className="neu-inset-sm w-full px-2.5 py-1.5 font-mono-tech text-[12px] font-bold text-[var(--craft-text)] focus:outline-none"
                  />
                </label>
              </div>

              {/* Quick 16px Tile Sheet Expanders in Resize Mode */}
              {isResize && assetRole === 'tile' && (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={parsedW + 16 > MAX_CANVAS_W}
                    onClick={() => setWidthInput(String(Math.min(MAX_CANVAS_W, parsedW + 16)))}
                    className="neu-btn px-2 py-1.5 font-mono-tech text-[10px] font-bold cursor-pointer disabled:opacity-40"
                  >
                    +1 Tile Col (+16W)
                  </button>
                  <button
                    type="button"
                    disabled={parsedH + 16 > MAX_CANVAS_H}
                    onClick={() => setHeightInput(String(Math.min(MAX_CANVAS_H, parsedH + 16)))}
                    className="neu-btn px-2 py-1.5 font-mono-tech text-[10px] font-bold cursor-pointer disabled:opacity-40"
                  >
                    +1 Tile Row (+16H)
                  </button>
                </div>
              )}

              {/* Fill & Layer Setup (Create Mode Only) */}
              {!isResize && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFillMode('transparent')}
                      className={`${
                        fillMode === 'transparent' ? 'neu-btn-active' : 'neu-btn'
                      } px-2 py-1.5 font-mono-tech text-[10px] font-bold cursor-pointer`}
                    >
                      Transparent
                    </button>
                    <button
                      type="button"
                      onClick={() => setFillMode('active-color')}
                      className={`${
                        fillMode === 'active-color' ? 'neu-btn-active' : 'neu-btn'
                      } px-2 py-1.5 font-mono-tech text-[10px] font-bold cursor-pointer`}
                    >
                      Fill Active Color
                    </button>
                  </div>

                  <label className="flex items-center gap-2 font-mono-tech text-[11px] text-[var(--craft-text)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeBgLayer}
                      onChange={(e) => setIncludeBgLayer(e.target.checked)}
                      className="accent-[var(--craft-accent)]"
                    />
                    <span>Start with Background + Foreground layers</span>
                  </label>
                </>
              )}

              {/* Status note */}
              <div className="neu-inset-sm px-2.5 py-1.5 font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                {willCrop
                  ? `Warning: shrinking from ${currentWidth}×${currentHeight} to ${parsedW}×${parsedH} crops right/bottom pixels.`
                  : isResize
                    ? assetRole === 'tile'
                      ? `Preserves all existing layers (${tileCols}×${tileRows} = ${tileCount} tiles of 16×16).`
                      : `Preserves all existing layers & frames anchored at top-left (${parsedW}×${parsedH}).`
                    : assetRole === 'tile'
                      ? tileCount > 1
                        ? `Tile Sheet (${tileCols}×${tileRows} = ${tileCount} tiles of 16×16) — framed grid ready to paint and save as one TILE image.`
                        : `Single Tile (${parsedW}×${parsedH}) — saved as one TILE asset for Stage Tilemaps.`
                      : canStageSync
                        ? `Sprite Asset (${parsedW}×${parsedH}) — Stage Live Sync enabled.`
                        : `Studio Asset (${parsedW}×${parsedH}) — ideal for multi-layer backdrops up to 640×360.`}
              </div>

              {/* Action Row */}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="neu-btn px-3 py-1.5 font-mono-tech text-[11px] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="neu-btn-active px-3.5 py-1.5 font-mono-tech text-[11px] font-bold cursor-pointer"
                >
                  {isResize ? `Resize to ${parsedW}×${parsedH}` : `Create ${parsedW}×${parsedH}`}
                </button>
              </div>
            </div>
          </motion.form>
        </div>
      )}
    </AnimatePresence>
  );
}
