import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Redo2, Undo2 } from 'lucide-react';
import type { CustomBrush, PaintDrawMode, SymmetryMode } from './paintEngine';

interface PaintMenuBarProps {
  canvasW: number;
  canvasH: number;
  hasStageBackdrop: boolean;
  editingAssetName?: string | null;
  editingAssetKind?: 'sprite' | 'tile' | 'backdrop' | null;
  onSaveToAssetsOnly: () => void;
  onSaveAsNewAsset: () => void;
  onSaveToLibraryFolder?: () => void;
  onSendCurrentToStage: () => void;
  onClearStageBackdrop: () => void;
  layerCount: number;
  undoCount: number;
  redoCount: number;
  onUndo: () => void;
  onRedo: () => void;
  canMoveLayerUp: boolean;
  canMoveLayerDown: boolean;
  canMergeDown: boolean;
  drawMode: PaintDrawMode;
  onChangeDrawMode: (mode: PaintDrawMode) => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  showCoords: boolean;
  onToggleCoords: () => void;
  symmetry: SymmetryMode;
  onSetSymmetry: (s: SymmetryMode) => void;
  showTextPanel: boolean;
  onToggleTextPanel: () => void;
  customBrush: CustomBrush | null;
  onOpenNewCanvas: () => void;
  onOpenNewTileSheet: () => void;
  onOpenResizeCanvas: () => void;
  onExpandTileCol?: () => void;
  onExpandTileRow?: () => void;
  onImportImage: () => void;
  onFitZoom: () => void;
  onExportPng: (nativeScale: boolean) => void;
  onFlipH: () => void;
  onFlipV: () => void;
  onShift: (dx: number, dy: number) => void;
  onClearLayer: () => void;
  onAddLayer: () => void;
  onDuplicateLayer: () => void;
  onMoveLayerUp: () => void;
  onMoveLayerDown: () => void;
  onMergeLayerDown: () => void;
  onFlattenLayers: () => void;
  onDeleteLayer: () => void;
  onRestoreBrush: () => void;
  onFlipBrushH: () => void;
  onFlipBrushV: () => void;
  onRotateBrush90: () => void;
  onScaleBrush: (factor: 0.5 | 2) => void;
  onToggleHalfbriteFg: () => void;
  onPickEyedropper: () => void;
  statusRight: string;
  coordSpanRef?: React.RefObject<HTMLSpanElement | null>;
}

type MenuKey = 'file' | 'edit' | 'layer' | 'view' | 'help';

export function PaintMenuBar(props: PaintMenuBarProps) {
  const [openMenu, setOpenMenu] = useState<MenuKey | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpenMenu(null);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [openMenu]);

  const run = (fn: () => void) => {
    fn();
    setOpenMenu(null);
  };

  const triggerClass = (key: MenuKey) =>
    `h-6 px-2 font-pixel text-[10px] uppercase tracking-wide cursor-pointer transition-colors whitespace-nowrap shrink-0 border ${
      openMenu === key
        ? 'border-[var(--craft-ink-border)] bg-[var(--craft-accent)] text-white font-bold'
        : 'border-transparent text-[var(--craft-text)] hover:border-[var(--craft-ink-border)] hover:bg-[var(--craft-elevated)]'
    }`;

  const itemClass =
    'flex w-full items-center justify-between gap-4 px-2.5 py-1.5 text-left font-mono-tech text-[11px] font-medium text-[var(--craft-text)] transition-colors hover:bg-[var(--craft-accent)] hover:text-white disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-[var(--craft-text)] cursor-pointer whitespace-nowrap';

  const menus: { key: MenuKey; label: string }[] = [
    { key: 'file', label: 'File' },
    { key: 'edit', label: 'Edit' },
    { key: 'layer', label: 'Layer' },
    { key: 'view', label: 'View' },
    { key: 'help', label: '?' },
  ];

  const isTileSheet =
    props.editingAssetKind === 'tile' && (props.canvasW > 16 || props.canvasH > 16);

  const dims = `${props.canvasW}×${props.canvasH}`;
  const kindLabel =
    props.editingAssetKind === 'tile'
      ? isTileSheet
        ? 'Tile Sheet'
        : 'Tile'
      : props.editingAssetKind === 'backdrop'
        ? 'Backdrop'
        : props.editingAssetKind === 'sprite'
          ? 'Sprite'
          : null;

  const assetReadout = (() => {
    const rawName = props.editingAssetName?.trim() ?? '';
    if (rawName) {
      if (rawName.includes(dims)) return rawName;
      return kindLabel ? `${kindLabel}: ${rawName} · ${dims}` : `${rawName} · ${dims}`;
    }
    return kindLabel ? `${kindLabel} ${dims}` : dims;
  })();

  const sendToStageLabel =
    props.editingAssetKind === 'tile'
      ? 'Use Tile in Stage'
      : props.canvasW <= 128 && props.canvasH <= 128
        ? 'Send Sprite to Stage'
        : 'Set as Stage Backdrop';

  return (
    <div
      ref={barRef}
      className="neu-bar relative z-30 flex h-[36px] shrink-0 items-center justify-between border-b-2 px-2 select-none"
    >
      {/* Left: KISS Menu Bar + Undo/Redo */}
      <div className="flex items-center gap-0.5">
        {menus.map(({ key, label }) => (
          <div key={key} className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((cur) => (cur === key ? null : key))}
              onMouseEnter={() => {
                if (openMenu && openMenu !== key) setOpenMenu(key);
              }}
              className={triggerClass(key)}
            >
              {label}
            </button>

            <AnimatePresence>
              {openMenu === key && (
                <motion.div
                  data-esc-local="true"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.12 }}
                  className={`neu-window craft-dropdown-panel absolute top-full left-0 z-50 mt-1 p-1 font-mono-tech text-xs ${
                    key === 'help' ? 'w-[348px]' : 'min-w-[228px]'
                  }`}
                >
                  {key === 'file' && (
                    <>
                      <button
                        type="button"
                        onClick={() => run(props.onOpenNewCanvas)}
                        className={itemClass}
                      >
                        <span>New Canvas...</span>
                        <span className="text-[9px] opacity-65">Ctrl+N</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => run(props.onOpenNewTileSheet)}
                        className={itemClass}
                      >
                        <span>New Tile Sheet...</span>
                        <span className="text-[9px] opacity-65">16×16 Grid</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => run(props.onImportImage)}
                        className={itemClass}
                      >
                        <span>Import Image...</span>
                        <span className="text-[9px] opacity-65">DH0: · PNG</span>
                      </button>
                      <div className="my-1 h-px bg-[var(--craft-divider)]" />
                      <button
                        type="button"
                        onClick={() => run(props.onSaveToAssetsOnly)}
                        className={itemClass}
                      >
                        <span>Save</span>
                        <span className="text-[9px] opacity-65">Ctrl+S</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => run(props.onSaveAsNewAsset)}
                        className={itemClass}
                      >
                        <span>Save as Copy...</span>
                      </button>
                      {props.onSaveToLibraryFolder && (
                        <button
                          type="button"
                          onClick={() => run(props.onSaveToLibraryFolder!)}
                          className={itemClass}
                        >
                          <span>Save to PULSAR Folder...</span>
                        </button>
                      )}
                      <div className="my-1 h-px bg-[var(--craft-divider)]" />
                      <button
                        type="button"
                        onClick={() => run(props.onSendCurrentToStage)}
                        className={itemClass}
                      >
                        <span>{sendToStageLabel}</span>
                      </button>
                      {props.hasStageBackdrop && (
                        <button
                          type="button"
                          onClick={() => run(props.onClearStageBackdrop)}
                          className={itemClass}
                        >
                          <span>Clear Stage Backdrop</span>
                        </button>
                      )}
                      <div className="my-1 h-px bg-[var(--craft-divider)]" />
                      <button
                        type="button"
                        onClick={() => run(() => props.onExportPng(true))}
                        className={itemClass}
                      >
                        <span>Export PNG (1×)</span>
                        <span className="text-[9px] opacity-65 tabular-nums">
                          {props.canvasW}×{props.canvasH}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => run(() => props.onExportPng(false))}
                        className={itemClass}
                      >
                        <span>Export PNG (Scaled)</span>
                        <span className="text-[9px] opacity-65">DH0:</span>
                      </button>
                    </>
                  )}

                  {key === 'edit' && (
                    <>
                      <button
                        type="button"
                        disabled={props.undoCount === 0}
                        onClick={() => run(props.onUndo)}
                        className={itemClass}
                      >
                        <span>Undo</span>
                        <span className="text-[9px] opacity-65">Ctrl+Z</span>
                      </button>
                      <button
                        type="button"
                        disabled={props.redoCount === 0}
                        onClick={() => run(props.onRedo)}
                        className={itemClass}
                      >
                        <span>Redo</span>
                        <span className="text-[9px] opacity-65">Ctrl+Y</span>
                      </button>
                      <div className="my-1 h-px bg-[var(--craft-divider)]" />
                      <button
                        type="button"
                        onClick={() => run(props.onFlipH)}
                        className={itemClass}
                      >
                        <span>Flip Horizontal</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => run(props.onFlipV)}
                        className={itemClass}
                      >
                        <span>Flip Vertical</span>
                      </button>
                      <div className="flex items-center justify-between gap-2 px-2.5 py-1">
                        <span className="font-mono-tech text-[11px] font-medium text-[var(--craft-text)]">
                          Nudge 1px
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => props.onShift(-1, 0)}
                            title="Nudge Left (Wrap)"
                            className="neu-btn flex h-6 w-6 items-center justify-center cursor-pointer"
                          >
                            <ArrowLeft size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={() => props.onShift(0, -1)}
                            title="Nudge Up (Wrap)"
                            className="neu-btn flex h-6 w-6 items-center justify-center cursor-pointer"
                          >
                            <ArrowUp size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={() => props.onShift(0, 1)}
                            title="Nudge Down (Wrap)"
                            className="neu-btn flex h-6 w-6 items-center justify-center cursor-pointer"
                          >
                            <ArrowDown size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={() => props.onShift(1, 0)}
                            title="Nudge Right (Wrap)"
                            className="neu-btn flex h-6 w-6 items-center justify-center cursor-pointer"
                          >
                            <ArrowRight size={11} />
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => run(props.onClearLayer)}
                        className={itemClass}
                      >
                        <span>Clear Layer</span>
                      </button>
                      <div className="my-1 h-px bg-[var(--craft-divider)]" />
                      <button
                        type="button"
                        onClick={() => run(props.onOpenResizeCanvas)}
                        className={itemClass}
                      >
                        <span>
                          {props.editingAssetKind === 'tile'
                            ? 'Resize Tile Sheet...'
                            : 'Resize Canvas...'}
                        </span>
                        <span className="text-[9px] opacity-65 tabular-nums">
                          {props.canvasW}×{props.canvasH}
                        </span>
                      </button>
                      {props.editingAssetKind === 'tile' && props.onExpandTileCol && (
                        <button
                          type="button"
                          onClick={() => run(props.onExpandTileCol!)}
                          className={itemClass}
                        >
                          <span>+ Add Tile Slot</span>
                          <span className="text-[9px] opacity-65">+16px W</span>
                        </button>
                      )}
                      {props.editingAssetKind === 'tile' && props.onExpandTileRow && (
                        <button
                          type="button"
                          onClick={() => run(props.onExpandTileRow!)}
                          className={itemClass}
                        >
                          <span>+ Add Tile Row</span>
                          <span className="text-[9px] opacity-65">+16px H</span>
                        </button>
                      )}
                      <div className="my-1 h-px bg-[var(--craft-divider)]" />
                      <div className="px-2.5 py-0.5 font-mono-tech text-[10px] font-bold uppercase tracking-wide text-[var(--craft-text-muted)]">
                        Draw Mode
                      </div>
                      <div className="grid grid-cols-2 gap-1 px-2 py-1">
                        {(
                          [
                            ['color', 'Color'],
                            ['replace', 'Replace'],
                            ['shade', 'Shade ½'],
                            ['erase', 'Erase'],
                          ] as const
                        ).map(([m, label]) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => run(() => props.onChangeDrawMode(m))}
                            className={`${
                              props.drawMode === m ? 'neu-btn-active' : 'neu-btn'
                            } px-2 py-1 font-mono-tech text-[10px] font-bold cursor-pointer`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <div className="my-1 h-px bg-[var(--craft-divider)]" />
                      <button
                        type="button"
                        onClick={() => run(props.onPickEyedropper)}
                        className={itemClass}
                      >
                        <span>Eyedropper</span>
                        <span className="text-[9px] opacity-65">Alt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => run(props.onToggleHalfbriteFg)}
                        className={itemClass}
                      >
                        <span>Toggle Halfbrite 50%</span>
                      </button>
                      {props.customBrush && (
                        <>
                          <div className="my-1 h-px bg-[var(--craft-divider)]" />
                          <div className="px-2.5 py-0.5 font-mono-tech text-[10px] font-bold uppercase tracking-wide text-[var(--craft-text-muted)]">
                            Custom Brush ({props.customBrush.width}×{props.customBrush.height})
                          </div>
                          <div className="grid grid-cols-3 gap-1 px-2 py-1">
                            <button
                              type="button"
                              onClick={() => run(props.onFlipBrushH)}
                              className="neu-btn px-1.5 py-1 font-mono-tech text-[10px] font-bold cursor-pointer"
                            >
                              Flip H
                            </button>
                            <button
                              type="button"
                              onClick={() => run(props.onFlipBrushV)}
                              className="neu-btn px-1.5 py-1 font-mono-tech text-[10px] font-bold cursor-pointer"
                            >
                              Flip V
                            </button>
                            <button
                              type="button"
                              onClick={() => run(props.onRotateBrush90)}
                              className="neu-btn px-1.5 py-1 font-mono-tech text-[10px] font-bold cursor-pointer"
                            >
                              Rot 90°
                            </button>
                            <button
                              type="button"
                              onClick={() => run(() => props.onScaleBrush(0.5))}
                              className="neu-btn px-1.5 py-1 font-mono-tech text-[10px] font-bold cursor-pointer"
                            >
                              ×0.5
                            </button>
                            <button
                              type="button"
                              onClick={() => run(() => props.onScaleBrush(2))}
                              className="neu-btn px-1.5 py-1 font-mono-tech text-[10px] font-bold cursor-pointer"
                            >
                              ×2
                            </button>
                            <button
                              type="button"
                              onClick={() => run(props.onRestoreBrush)}
                              className="neu-btn px-1.5 py-1 font-mono-tech text-[10px] font-bold cursor-pointer"
                            >
                              Reset
                            </button>
                          </div>
                        </>
                      )}
                    </>
                  )}

                  {key === 'layer' && (
                    <>
                      <button
                        type="button"
                        onClick={() => run(props.onAddLayer)}
                        className={itemClass}
                      >
                        <span>New Layer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => run(props.onDuplicateLayer)}
                        className={itemClass}
                      >
                        <span>Duplicate Layer</span>
                      </button>
                      <div className="my-1 h-px bg-[var(--craft-divider)]" />
                      <button
                        type="button"
                        disabled={!props.canMoveLayerUp}
                        onClick={() => run(props.onMoveLayerUp)}
                        className={itemClass}
                      >
                        <span>Move Up</span>
                      </button>
                      <button
                        type="button"
                        disabled={!props.canMoveLayerDown}
                        onClick={() => run(props.onMoveLayerDown)}
                        className={itemClass}
                      >
                        <span>Move Down</span>
                      </button>
                      <div className="my-1 h-px bg-[var(--craft-divider)]" />
                      <button
                        type="button"
                        disabled={!props.canMergeDown}
                        onClick={() => run(props.onMergeLayerDown)}
                        className={itemClass}
                      >
                        <span>Merge Down</span>
                      </button>
                      <button
                        type="button"
                        disabled={props.layerCount <= 1}
                        onClick={() => run(props.onFlattenLayers)}
                        className={itemClass}
                      >
                        <span>Flatten All</span>
                      </button>
                      <div className="my-1 h-px bg-[var(--craft-divider)]" />
                      <button
                        type="button"
                        disabled={props.layerCount <= 1}
                        onClick={() => run(props.onDeleteLayer)}
                        className={itemClass}
                      >
                        <span>Delete Layer</span>
                      </button>
                    </>
                  )}

                  {key === 'view' && (
                    <>
                      <button
                        type="button"
                        onClick={() => run(props.onFitZoom)}
                        className={itemClass}
                      >
                        <span>Zoom to Fit</span>
                        <span className="text-[9px] opacity-65">0</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => run(props.onToggleGrid)}
                        className={itemClass}
                      >
                        <span>Pixel Grid</span>
                        <span>{props.showGrid ? '✓' : ''}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => run(props.onToggleCoords)}
                        className={itemClass}
                      >
                        <span>Coordinates</span>
                        <span>{props.showCoords ? '✓' : ''}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => run(props.onToggleTextPanel)}
                        className={itemClass}
                      >
                        <span>Text Properties Panel</span>
                        <span>{props.showTextPanel ? '✓' : ''}</span>
                      </button>
                      <div className="my-1 h-px bg-[var(--craft-divider)]" />
                      <div className="px-2.5 py-0.5 font-mono-tech text-[10px] font-bold uppercase tracking-wide text-[var(--craft-text-muted)]">
                        Symmetry
                      </div>
                      {(['off', 'x', 'y', 'quad'] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => run(() => props.onSetSymmetry(s))}
                          className={itemClass}
                        >
                          <span>
                            {s === 'off'
                              ? 'Off'
                              : s === 'x'
                                ? 'Mirror X'
                                : s === 'y'
                                  ? 'Mirror Y'
                                  : 'Quad (X+Y)'}
                          </span>
                          <span>{props.symmetry === s ? '✓' : ''}</span>
                        </button>
                      ))}
                    </>
                  )}

                  {key === 'help' && (
                    <div className="px-2.5 py-1.5 font-mono-tech text-[11px] text-[var(--craft-text)]">
                      <div className="mb-2 flex items-center justify-between border-b border-[var(--craft-divider)] pb-1.5">
                        <span className="font-pixel text-[10px] font-bold text-[var(--craft-text)]">
                          Paint Shortcuts
                        </span>
                        <span className="font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                          Quick Reference
                        </span>
                      </div>

                      <div className="mb-2.5 space-y-1.5">
                        <div className="font-pixel text-[9px] uppercase text-[var(--craft-text-muted)]">
                          Canvas & Navigation
                        </div>
                        {[
                          ['Paint / Erase', ['L-Click', 'R-Click']],
                          ['Zoom In / Out', ['Wheel', '+ / -']],
                          ['Pan Canvas', ['Mid-Drag', 'Space+Drag']],
                          ['Fit Canvas', ['0']],
                          ['Eyedropper', ['Alt + Click']],
                        ].map(([label, keys]) => (
                          <div
                            key={label as string}
                            className="flex items-center justify-between gap-2"
                          >
                            <span className="font-mono-tech text-[11px] text-[var(--craft-text)]">
                              {label as string}
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              {(keys as string[]).map((k) => (
                                <kbd
                                  key={k}
                                  className="neu-inset-sm px-1.5 py-[1px] font-mono-tech text-[10px] font-semibold text-[var(--craft-text)]"
                                >
                                  {k}
                                </kbd>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="mb-2.5 border-t border-[var(--craft-divider)] pt-2">
                        <div className="mb-1.5 font-pixel text-[9px] uppercase text-[var(--craft-text-muted)]">
                          Tools
                        </div>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                          {[
                            ['D', 'Freehand'],
                            ['V', 'Line'],
                            ['F', 'Flood Fill'],
                            ['B', 'Brush Grab'],
                            ['T', 'Text Tool'],
                            ['.', '1px Dot'],
                          ].map(([k, label]) => (
                            <div key={k} className="flex items-center gap-2">
                              <kbd className="neu-inset-sm flex h-[18px] min-w-[20px] items-center justify-center px-1 font-mono-tech text-[10px] font-semibold text-[var(--craft-text)]">
                                {k}
                              </kbd>
                              <span className="font-mono-tech text-[11px] text-[var(--craft-text)]">
                                {label}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5 border-t border-[var(--craft-divider)] pt-2">
                        <div className="font-pixel text-[9px] uppercase text-[var(--craft-text-muted)]">
                          Actions
                        </div>
                        {[
                          ['New Canvas', ['Ctrl + N']],
                          ['Save', ['Ctrl + S']],
                          ['Pixel Grid', ['G']],
                          ['Split Magnifier', ['M']],
                          ['Undo / Redo', ['Ctrl + Z', 'Ctrl + Y']],
                        ].map(([label, keys]) => (
                          <div
                            key={label as string}
                            className="flex items-center justify-between gap-2"
                          >
                            <span className="font-mono-tech text-[11px] text-[var(--craft-text)]">
                              {label as string}
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              {(keys as string[]).map((k) => (
                                <kbd
                                  key={k}
                                  className="neu-inset-sm px-1.5 py-[1px] font-mono-tech text-[10px] font-semibold text-[var(--craft-text)]"
                                >
                                  {k}
                                </kbd>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}

        {/* Undo / Redo */}
        <div className="mx-1 h-4 w-px bg-[var(--craft-divider)]" />
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={props.onUndo}
            disabled={props.undoCount === 0}
            title={
              props.undoCount > 0
                ? `Undo (Ctrl+Z · ${props.undoCount} ${props.undoCount === 1 ? 'step' : 'steps'})`
                : 'Nothing to undo (Ctrl+Z)'
            }
            aria-label="Undo"
            className="flex h-6 w-6 items-center justify-center border border-transparent text-[var(--craft-text)] transition-colors hover:border-[var(--craft-ink-border)] hover:bg-[var(--craft-elevated)] hover:text-[var(--craft-accent)] disabled:opacity-35 disabled:hover:border-transparent disabled:hover:bg-transparent disabled:hover:text-[var(--craft-text)] disabled:cursor-default cursor-pointer"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            onClick={props.onRedo}
            disabled={props.redoCount === 0}
            title={
              props.redoCount > 0
                ? `Redo (Ctrl+Y / Ctrl+Shift+Z · ${props.redoCount} ${props.redoCount === 1 ? 'step' : 'steps'})`
                : 'Nothing to redo (Ctrl+Y / Ctrl+Shift+Z)'
            }
            aria-label="Redo"
            className="flex h-6 w-6 items-center justify-center border border-transparent text-[var(--craft-text)] transition-colors hover:border-[var(--craft-ink-border)] hover:bg-[var(--craft-elevated)] hover:text-[var(--craft-accent)] disabled:opacity-35 disabled:hover:border-transparent disabled:hover:bg-transparent disabled:hover:text-[var(--craft-text)] disabled:cursor-default cursor-pointer"
          >
            <Redo2 size={14} />
          </button>
        </div>
      </div>

      {/* Right: Clean inline status readout (no duplication, no big action buttons) */}
      <div className="flex items-center gap-2 pr-1 font-mono-tech text-[10px] text-[var(--craft-text-muted)] tabular-nums whitespace-nowrap">
        {props.drawMode !== 'color' && (
          <span className="font-semibold uppercase text-[var(--craft-accent)]">
            {props.drawMode}
          </span>
        )}
        <span className="hidden md:inline max-w-[200px] truncate text-[var(--craft-text)]">
          {assetReadout}
        </span>
        <span ref={props.coordSpanRef} className="hidden sm:inline" />
        <span className="hidden sm:inline">{props.statusRight}</span>
      </div>
    </div>
  );
}
