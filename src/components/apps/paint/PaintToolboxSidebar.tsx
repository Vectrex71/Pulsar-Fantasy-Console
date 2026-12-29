import { Layers, Repeat } from 'lucide-react';
import { EHB_PALETTE, EHB_PALETTE_DISPLAY_ORDER, getEhbColor } from '../../../lib/ehbPalette';
import type {
  BuiltinBrushId,
  CustomBrush,
  PaintToolId,
  SymmetryMode,
} from './paintEngine';
import { BUILTIN_BRUSHES } from './paintEngine';
import {
  AirbrushIcon,
  BrushGrabIcon,
  BrushIcon,
  CurveToolIcon,
  DottedFreehandIcon,
  FillBucketIcon,
  FreehandIcon,
  GridToggleIcon,
  LineToolIcon,
  MagnifyIcon,
  SplitShapeCell,
  SymmetryIcon,
  TextToolIcon,
  ZoomSplitCell,
} from './PaintToolboxIcons';

interface PaintToolboxSidebarProps {
  tool: PaintToolId;
  onSelectTool: (tool: PaintToolId) => void;
  builtinBrush: BuiltinBrushId;
  customBrush: CustomBrush | null;
  onSelectBuiltinBrush: (brush: BuiltinBrushId) => void;
  onClearCustomBrush: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  symmetry: SymmetryMode;
  onCycleSymmetry: () => void;
  magnifyMode: boolean;
  onToggleMagnify: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  layersOpen: boolean;
  layerCount: number;
  onToggleLayers: () => void;
  onClear: () => void;
  fgColor: number;
  onSelectFg: (idx: number) => void;
  onToggleHalfbrite: () => void;
  colorCycleOpen?: boolean;
  colorCyclePlaying?: boolean;
  activeCycleCount?: number;
  cycledIndices?: ReadonlySet<number>;
  pickedCycleOrder?: ReadonlyMap<number, number>;
  onToggleColorCycle?: () => void;
}

const BRUSH_ROW_1: BuiltinBrushId[] = ['dot-1', 'round-3', 'round-5', 'round-7'];
const BRUSH_ROW_2: BuiltinBrushId[] = ['sq-7', 'sq-5', 'sq-3', 'sq-2'];
const BRUSH_ROW_3: BuiltinBrushId[] = ['dither-3', 'dither-5'];

export function PaintToolboxSidebar({
  tool,
  onSelectTool,
  builtinBrush,
  customBrush,
  onSelectBuiltinBrush,
  onClearCustomBrush,
  showGrid,
  onToggleGrid,
  symmetry,
  onCycleSymmetry,
  magnifyMode,
  onToggleMagnify,
  onZoomIn,
  onZoomOut,
  layersOpen,
  layerCount,
  onToggleLayers,
  onClear,
  fgColor,
  onSelectFg,
  onToggleHalfbrite,
  colorCycleOpen = false,
  colorCyclePlaying = false,
  activeCycleCount = 0,
  cycledIndices,
  pickedCycleOrder,
  onToggleColorCycle,
}: PaintToolboxSidebarProps) {
  // Compact uniform tool cells inside an 80px 2-col grid so all 64 palette swatches stay visible
  const cellBase =
    'flex h-[26px] w-full items-center justify-center border border-[var(--craft-ink-border)] cursor-pointer transition-colors focus:outline-none';
  const cellClass = (active: boolean, square = false) =>
    `${square ? 'flex aspect-square w-full items-center justify-center border border-[var(--craft-ink-border)] cursor-pointer transition-colors focus:outline-none' : cellBase} ${
      active
        ? 'bg-[var(--craft-accent)] text-white shadow-[inset_2px_2px_0_rgba(255,255,255,0.35),inset_-2px_-2px_0_rgba(0,0,0,0.35)]'
        : 'bg-[var(--craft-elevated)] text-[var(--craft-text)] shadow-[var(--craft-shadow-sm)] hover:bg-[var(--craft-bevel-hi)]'
    }`;

  // Ramp-sorted 16 rows × 4 columns (hue families flowing dark → mid → bright; indices 0..63 unchanged)
  const paletteCells = EHB_PALETTE_DISPLAY_ORDER;

  const activeSwatch = getEhbColor(fgColor);

  return (
    <aside
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className="craft-scroll flex h-full w-[80px] shrink-0 select-none flex-col overflow-y-auto border-l-2 border-[var(--craft-ink-border)] bg-[var(--craft-surface)]"
    >
      {/* 1. Classic 10-Brush Selector Box */}
      <div className="shrink-0 border-b-2 border-[var(--craft-ink-border)] bg-[var(--craft-surface)] p-[2px]">
        <div className="grid grid-cols-4">
          {BRUSH_ROW_1.map((id) => {
            const active = !customBrush && builtinBrush === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectBuiltinBrush(id)}
                title={BUILTIN_BRUSHES[id].label}
                className={`flex h-[15px] items-center justify-center cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--craft-accent)]'
                    : 'bg-[var(--craft-elevated)] hover:bg-[var(--craft-bevel-hi)]'
                }`}
              >
                <BrushIcon id={id} active={active} />
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-4">
          {BRUSH_ROW_2.map((id) => {
            const active = !customBrush && builtinBrush === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectBuiltinBrush(id)}
                title={BUILTIN_BRUSHES[id].label}
                className={`flex h-[15px] items-center justify-center cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--craft-accent)]'
                    : 'bg-[var(--craft-elevated)] hover:bg-[var(--craft-bevel-hi)]'
                }`}
              >
                <BrushIcon id={id} active={active} />
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2">
          {BRUSH_ROW_3.map((id) => {
            const active = !customBrush && builtinBrush === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectBuiltinBrush(id)}
                title={BUILTIN_BRUSHES[id].label}
                className={`flex h-[14px] items-center justify-center cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--craft-accent)]'
                    : 'bg-[var(--craft-elevated)] hover:bg-[var(--craft-bevel-hi)]'
                }`}
              >
                <BrushIcon id={id} active={active} />
              </button>
            );
          })}
        </div>

        {customBrush && (
          <div className="mt-[2px] flex items-center justify-between bg-[var(--craft-titlebar-active)] px-1 py-[1px] font-pixel text-[8px] text-white">
            <span className="truncate">
              {customBrush.width}X{customBrush.height}
            </span>
            <button
              type="button"
              onClick={onClearCustomBrush}
              title="Restore Standard Brush"
              className="font-bold text-white/80 hover:text-white cursor-pointer"
            >
              ×
            </button>
          </div>
        )}
      </div>

      {/* 2. Iconic 2×9 Equal-Square Tool Grid (every cell is 1:1 square) */}
      <div className="grid shrink-0 grid-cols-2">
        {/* Row 1: Dotted Freehand | Continuous Freehand */}
        <button
          type="button"
          onClick={() => onSelectTool('dotted')}
          title="Dotted Freehand (Stamp)"
          className={cellClass(tool === 'dotted')}
        >
          <DottedFreehandIcon active={tool === 'dotted'} />
        </button>
        <button
          type="button"
          onClick={() => onSelectTool('freehand')}
          title="Continuous Freehand (D) — Right-Click erases on active layer"
          className={cellClass(tool === 'freehand')}
        >
          <FreehandIcon active={tool === 'freehand'} />
        </button>

        {/* Row 2: Straight Line | Curve */}
        <button
          type="button"
          onClick={() => onSelectTool('line')}
          title="Straight Line (V)"
          className={cellClass(tool === 'line')}
        >
          <LineToolIcon active={tool === 'line'} />
        </button>
        <button
          type="button"
          onClick={() => onSelectTool('curve')}
          title="Quadratic Curve (2-Step: Drag endpoints, click to bend)"
          className={cellClass(tool === 'curve')}
        >
          <CurveToolIcon active={tool === 'curve'} />
        </button>

        {/* Row 3: Flood Fill | Airbrush */}
        <button
          type="button"
          onClick={() => onSelectTool('fill')}
          title="Flood Fill (F) — Left: Fill Color, Right: Erase Region"
          className={cellClass(tool === 'fill')}
        >
          <FillBucketIcon active={tool === 'fill'} />
        </button>
        <button
          type="button"
          onClick={() => onSelectTool('airbrush')}
          title="Airbrush Spray"
          className={cellClass(tool === 'airbrush')}
        >
          <AirbrushIcon active={tool === 'airbrush'} />
        </button>

        {/* Row 4: Split Rect | Split Circle */}
        <SplitShapeCell
          kind="rect"
          hollowActive={tool === 'rect'}
          filledActive={tool === 'rect-filled'}
          onSelectHollow={() => onSelectTool('rect')}
          onSelectFilled={() => onSelectTool('rect-filled')}
          titleHollow="Hollow Rectangle"
          titleFilled="Filled Rectangle"
        />
        <SplitShapeCell
          kind="circle"
          hollowActive={tool === 'circle'}
          filledActive={tool === 'circle-filled'}
          onSelectHollow={() => onSelectTool('circle')}
          onSelectFilled={() => onSelectTool('circle-filled')}
          titleHollow="Hollow Circle"
          titleFilled="Filled Circle"
        />

        {/* Row 5: Split Ellipse | Split Polygon */}
        <SplitShapeCell
          kind="ellipse"
          hollowActive={tool === 'ellipse'}
          filledActive={tool === 'ellipse-filled'}
          onSelectHollow={() => onSelectTool('ellipse')}
          onSelectFilled={() => onSelectTool('ellipse-filled')}
          titleHollow="Hollow Ellipse"
          titleFilled="Filled Ellipse"
        />
        <SplitShapeCell
          kind="poly"
          hollowActive={tool === 'poly'}
          filledActive={tool === 'poly-filled'}
          onSelectHollow={() => onSelectTool('poly')}
          onSelectFilled={() => onSelectTool('poly-filled')}
          titleHollow="Hollow Polygon (Click points, double-click/Enter to close)"
          titleFilled="Filled Polygon (Click points, double-click/Enter to close)"
        />

        {/* Row 6: Custom Brush Grab | Bitmap Text */}
        <button
          type="button"
          onClick={() => onSelectTool('brush-grab')}
          title="Grab Custom Brush (B) — Left drag: Copy, Right drag: Cut"
          className={cellClass(tool === 'brush-grab')}
        >
          <BrushGrabIcon active={tool === 'brush-grab'} />
        </button>
        <button
          type="button"
          onClick={() => onSelectTool('text')}
          title="Bitmap Text (T) — Click canvas & type, Enter to stamp"
          className={cellClass(tool === 'text')}
        >
          <TextToolIcon active={tool === 'text'} />
        </button>

        {/* Row 7: Grid Toggle | Symmetry Toggle */}
        <button
          type="button"
          onClick={onToggleGrid}
          title="Toggle Pixel Grid (G)"
          className={cellClass(showGrid)}
        >
          <GridToggleIcon active={showGrid} />
        </button>
        <button
          type="button"
          onClick={onCycleSymmetry}
          title={`Symmetry Mirror: ${symmetry.toUpperCase()} (Click to cycle Off / X / Y / Quad)`}
          className={`${cellClass(symmetry !== 'off')} relative`}
        >
          <SymmetryIcon active={symmetry !== 'off'} />
          {symmetry !== 'off' && (
            <span className="absolute right-0.5 bottom-0 font-mono-tech text-[7px] font-bold leading-none text-[#93c5fd]">
              {symmetry === 'quad' ? '4' : symmetry.toUpperCase()}
            </span>
          )}
        </button>

        {/* Row 8: Split Magnify | Zoom In/Out Split */}
        <button
          type="button"
          onClick={onToggleMagnify}
          title="Toggle Split Magnifier View (M)"
          className={cellClass(magnifyMode, true)}
        >
          <MagnifyIcon active={magnifyMode} />
        </button>
        <ZoomSplitCell onZoomIn={onZoomIn} onZoomOut={onZoomOut} />

        {/* Row 9: LAYERS DRAWER | CLR */}
        <button
          type="button"
          onClick={onToggleLayers}
          title={`Toggle Layers Panel (${layerCount} ${layerCount === 1 ? 'layer' : 'layers'})`}
          aria-label="Toggle Layers Panel"
          aria-pressed={layersOpen}
          className={`${cellClass(layersOpen)} relative`}
        >
          <Layers size={13} strokeWidth={2.1} />
          {layerCount > 1 && (
            <span
              className={`absolute right-0.5 bottom-0 font-mono-tech text-[7px] font-bold leading-none ${
                layersOpen ? 'text-[#93c5fd]' : 'text-[var(--craft-accent)]'
              }`}
            >
              {layerCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={onClear}
          title="Clear Active Layer to Transparent"
          className={`${cellBase} bg-[var(--craft-elevated)] font-pixel text-[9px] font-bold text-[var(--craft-danger)] shadow-[var(--craft-shadow-sm)] hover:bg-[var(--craft-danger)] hover:text-white`}
        >
          CLR
        </button>
      </div>

      {/* 3. Theme-Synced EHB Active Color Header */}
      <div className="flex h-[14px] shrink-0 items-center justify-center border-t-2 border-[var(--craft-ink-border)] bg-[var(--craft-titlebar-active)] font-tracker-mono text-[7.5px] font-bold tracking-wider text-white">
        64-COL
      </div>
      <button
        type="button"
        onClick={onToggleHalfbrite}
        title={`${activeSwatch.name} (#${String(activeSwatch.index).padStart(2, '0')} ${activeSwatch.hex}) — Click to toggle Master 100% / EHB 50%`}
        style={{ backgroundColor: activeSwatch.hex }}
        className="relative flex h-[20px] shrink-0 items-center justify-center border-y-2 border-[var(--craft-ink-border)] cursor-pointer focus:outline-none"
      >
        <span className="bg-[var(--craft-ink-border)]/85 px-1 font-pixel text-[8px] font-bold tracking-tight text-white">
          #{String(activeSwatch.index).padStart(2, '0')}
          {activeSwatch.isHalfbrite ? '½' : ''}
        </span>
      </button>

      {/* 4. Ramp-Sorted 64-Color EHB 4×16 Palette Grid (fits all 64 colors without scrolling) */}
      <div className="grid shrink-0 grid-cols-4 auto-rows-[14px] bg-[var(--craft-ink-border)] p-[2px]">
        {paletteCells.map((colorIdx) => {
          const swatch = EHB_PALETTE[colorIdx];
          const isFg = fgColor === colorIdx;
          const isCycled = cycledIndices?.has(colorIdx) ?? false;
          const pickStep = pickedCycleOrder?.get(colorIdx);
          return (
            <button
              key={colorIdx}
              type="button"
              onClick={() => onSelectFg(colorIdx)}
              style={{ backgroundColor: swatch.hex }}
              title={`${swatch.name} (#${String(colorIdx).padStart(2, '0')} ${swatch.hex})${
                pickStep !== undefined
                  ? ` · Cycle step ${pickStep}`
                  : isCycled
                    ? ' · Color Cycle'
                    : ''
              }`}
              className={`relative flex h-full w-full items-center justify-center cursor-pointer focus:outline-none ${
                pickStep !== undefined
                  ? 'z-20 ring-[2px] ring-inset ring-emerald-300 shadow-[0_0_0_1px_#000]'
                  : isFg
                    ? 'z-20 ring-[2px] ring-inset ring-white shadow-[0_0_0_1px_#0f172a]'
                    : 'hover:brightness-115'
              }`}
            >
              {pickStep !== undefined ? (
                <span className="pointer-events-none font-tracker-mono text-[8px] font-bold leading-none text-white drop-shadow-[0_1px_1px_rgba(0,0,0,1)]">
                  {pickStep}
                </span>
              ) : (
                isCycled && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute right-[1px] top-[1px] h-[3px] w-[3px] bg-white shadow-[0_0_0_1px_#000]"
                  />
                )
              )}
            </button>
          );
        })}
      </div>

      {/* 5. Color Cycling Panel Toggle */}
      {onToggleColorCycle && (
        <div className="shrink-0 border-t-2 border-[var(--craft-ink-border)] bg-[var(--craft-surface)] p-[2px]">
          <button
            type="button"
            onClick={onToggleColorCycle}
            title="Open Color Cycling (animated palette ranges like Deluxe Paint)"
            className={`flex h-[26px] w-full items-center justify-center gap-1 border border-[var(--craft-ink-border)] px-1 font-tracker-mono text-[10px] font-bold leading-none tracking-[0.02em] cursor-pointer transition-colors ${
              colorCycleOpen
                ? 'bg-[var(--craft-accent)] text-white shadow-[inset_2px_2px_0_rgba(255,255,255,0.35),inset_-2px_-2px_0_rgba(0,0,0,0.35)]'
                : 'bg-[var(--craft-elevated)] text-[var(--craft-text)] shadow-[var(--craft-shadow-sm)] hover:bg-[var(--craft-bevel-hi)]'
            }`}
          >
            <Repeat size={11} className={`shrink-0 ${colorCyclePlaying && activeCycleCount > 0 ? 'animate-spin' : ''}`} />
            <span>CYCLE</span>
            {activeCycleCount > 0 && (
              <span
                className={`flex h-[14px] min-w-[14px] shrink-0 items-center justify-center px-0.5 font-tracker-mono text-[9px] font-bold leading-none ${
                  colorCyclePlaying
                    ? 'bg-emerald-500 text-black'
                    : 'bg-[var(--craft-ink-border)] text-white'
                }`}
              >
                {activeCycleCount}
              </span>
            )}
          </button>
        </div>
      )}
    </aside>
  );
}
