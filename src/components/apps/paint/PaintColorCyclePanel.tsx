import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Eraser,
  GripHorizontal,
  Pause,
  Pipette,
  Play,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import { EHB_PALETTE, EHB_PALETTE_DISPLAY_ORDER } from '../../../lib/ehbPalette';
import {
  COLOR_CYCLE_PRESETS,
  MAX_COLOR_CYCLES,
  computeCycleShift,
  generateColorCycleId,
  getCycleIndices,
  type ColorCycleDirection,
  type ColorCycleRange,
} from '../../../lib/ehbColorCycle';

interface PaintColorCyclePanelProps {
  open: boolean;
  anchorRef?: React.RefObject<HTMLElement | null>;
  cycles: ColorCycleRange[];
  isPlaying: boolean;
  pickingCycleId: string | null;
  onChangePickingCycleId: (id: string | null) => void;
  onTogglePlaying: () => void;
  onChangeCycles: (next: ColorCycleRange[]) => void;
  onSelectColor?: (idx: number) => void;
  onClose: () => void;
}

const PANEL_W = 392;

const ROW_LABELS: readonly string[] = [
  'Dark',
  'Mid',
  'Light',
  'Red',
  'Orange',
  'Gold',
  'Cream',
  'Green',
  'Teal',
  'Ice',
  'Cyan',
  'Blue',
  'Violet',
  'Magenta',
  'Rose',
  'Brown',
];

function computeInitialPos(anchorEl: HTMLElement | null): { x: number; y: number } {
  if (anchorEl) {
    const r = anchorEl.getBoundingClientRect();
    const preferredX = r.right - 92 - PANEL_W - 14;
    const x = Math.round(Math.max(r.left + 12, Math.min(window.innerWidth - PANEL_W - 12, preferredX)));
    const y = Math.round(Math.max(40, r.top + 48));
    return { x, y };
  }
  return { x: 100, y: 100 };
}

function RangeSwatchStrip({
  range,
  tickSec,
  playing,
  picking,
  onClickSwatch,
}: {
  range: ColorCycleRange;
  tickSec: number;
  playing: boolean;
  picking: boolean;
  onClickSwatch: (rawIdx: number) => void;
}) {
  const seq = getCycleIndices(range);
  const count = seq.length;
  const shift =
    playing && range.enabled && count > 1
      ? computeCycleShift(count, range.speed, range.direction, tickSec)
      : 0;

  if (count === 0) {
    return (
      <div className="flex h-[18px] w-full items-center justify-center border border-dashed border-[var(--craft-divider)] bg-black/30 font-tracker-mono text-[9.5px] text-[var(--craft-text-muted)]">
        Pick 2+ colors below
      </div>
    );
  }

  return (
    <div className="flex h-[18px] w-full overflow-hidden border border-[var(--craft-ink-border)] bg-black">
      {seq.map((rawIdx, k) => {
        const effIdx = seq[(k - shift + count) % count];
        const col = EHB_PALETTE[effIdx] ?? EHB_PALETTE[0];
        const rawCol = EHB_PALETTE[rawIdx] ?? EHB_PALETTE[0];
        return (
          <button
            key={`${rawIdx}-${k}`}
            type="button"
            onClick={() => onClickSwatch(rawIdx)}
            title={
              picking
                ? `Remove #${String(rawIdx).padStart(2, '0')} ${rawCol.name}`
                : `#${String(rawIdx).padStart(2, '0')} ${rawCol.name} (click to paint with it)`
            }
            style={{ backgroundColor: col.hex }}
            className="group relative h-full flex-1 cursor-pointer focus:outline-none hover:brightness-115"
          >
            {picking && (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 font-tracker-mono text-[8px] font-bold text-white opacity-0 drop-shadow-[0_1px_1px_rgba(0,0,0,1)] group-hover:bg-black/45 group-hover:opacity-100">
                ×
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function PaintColorCyclePanel({
  open,
  anchorRef,
  cycles,
  isPlaying,
  pickingCycleId,
  onChangePickingCycleId,
  onTogglePlaying,
  onChangeCycles,
  onSelectColor,
  onClose,
}: PaintColorCyclePanelProps) {
  const [pos, setPos] = useState<{ x: number; y: number }>(() =>
    computeInitialPos(anchorRef?.current ?? null)
  );
  const hasUserMovedRef = useRef(false);
  const dragRef = useRef<{ startX: number; startY: number; ox: number; oy: number } | null>(null);
  const [tickSec, setTickSec] = useState(0);

  useEffect(() => {
    if (open && !hasUserMovedRef.current) {
      setPos(computeInitialPos(anchorRef?.current ?? null));
    }
  }, [open, anchorRef]);

  useEffect(() => {
    const onResize = () => {
      setPos((cur) => ({
        x: Math.max(8, Math.min(window.innerWidth - 120, cur.x)),
        y: Math.max(36, Math.min(window.innerHeight - 60, cur.y)),
      }));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!open || !isPlaying || cycles.length === 0) return;
    const t0 = performance.now();
    const id = window.setInterval(() => {
      setTickSec((performance.now() - t0) / 1000);
    }, 66);
    return () => window.clearInterval(id);
  }, [open, isPlaying, cycles.length]);

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    hasUserMovedRef.current = true;
    dragRef.current = { startX: e.clientX, startY: e.clientY, ox: pos.x, oy: pos.y };
    const onMove = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      setPos({
        x: Math.max(8, Math.min(window.innerWidth - 120, d.ox + (ev.clientX - d.startX))),
        y: Math.max(36, Math.min(window.innerHeight - 60, d.oy + (ev.clientY - d.startY))),
      });
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const addRange = (preset?: {
    name: string;
    indices: readonly number[];
    speed: number;
    direction: ColorCycleDirection;
  }) => {
    if (cycles.length >= MAX_COLOR_CYCLES) return;
    const id = generateColorCycleId();
    const indices = preset ? [...preset.indices] : [];
    const next: ColorCycleRange = {
      id,
      name: preset ? preset.name : `Cycle ${cycles.length + 1}`,
      enabled: true,
      start: indices[0] ?? 0,
      end: indices[indices.length - 1] ?? 0,
      indices,
      speed: preset ? preset.speed : 6,
      direction: preset ? preset.direction : 'forward',
    };
    onChangeCycles([...cycles, next]);
    if (!preset) {
      onChangePickingCycleId(id);
    }
  };

  const updateRange = (id: string, patch: Partial<ColorCycleRange>) => {
    onChangeCycles(
      cycles.map((c) => {
        if (c.id !== id) return c;
        const merged = { ...c, ...patch };
        const seq = merged.indices;
        return {
          ...merged,
          start: seq && seq.length > 0 ? seq[0] : merged.start,
          end: seq && seq.length > 0 ? seq[seq.length - 1] : merged.end,
          speed: Math.max(1, Math.min(30, Math.round(merged.speed))),
        };
      })
    );
  };

  const toggleIndexInRange = (id: string, colorIdx: number) => {
    const target = cycles.find((c) => c.id === id);
    if (!target) return;
    const cur = getCycleIndices(target);
    const exists = cur.includes(colorIdx);
    const next = exists ? cur.filter((x) => x !== colorIdx) : [...cur, colorIdx];
    updateRange(id, { indices: next });
  };

  const setRowInRange = (id: string, rowIndices: readonly number[]) => {
    const target = cycles.find((c) => c.id === id);
    if (!target) return;
    const cur = getCycleIndices(target);
    const allPresent = rowIndices.every((idx) => cur.includes(idx));
    if (allPresent) {
      updateRange(id, { indices: cur.filter((idx) => !rowIndices.includes(idx)) });
    } else {
      const next = [...cur];
      for (const idx of rowIndices) {
        if (!next.includes(idx)) next.push(idx);
      }
      updateRange(id, { indices: next });
    }
  };

  const removeRange = (id: string) => {
    if (pickingCycleId === id) onChangePickingCycleId(null);
    onChangeCycles(cycles.filter((c) => c.id !== id));
  };

  const cycleDirection = (dir: ColorCycleDirection): ColorCycleDirection =>
    dir === 'forward' ? 'reverse' : dir === 'reverse' ? 'pingpong' : 'forward';

  if (typeof document === 'undefined') return null;

  const pickingRange = pickingCycleId ? cycles.find((c) => c.id === pickingCycleId) ?? null : null;
  const pickingSeq = pickingRange ? getCycleIndices(pickingRange) : [];

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="paint-color-cycle-panel"
          initial={{ opacity: 0, scale: 0.96, y: -6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: -6 }}
          transition={{ duration: 0.14 }}
          style={{ left: pos.x, top: pos.y, width: PANEL_W }}
          className="neu-window fixed z-[1400] flex max-h-[82vh] flex-col overflow-hidden"
        >
          {/* Draggable Titlebar */}
          <div
            onPointerDown={handleHeaderPointerDown}
            className="craft-titlebar-active flex h-9 shrink-0 items-center justify-between gap-2 border-b-2 border-[var(--craft-ink-border)] px-2.5 select-none cursor-move"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <GripHorizontal size={12} className="shrink-0 text-[var(--craft-titlebar-text)] opacity-75" />
              <Repeat size={12} className="shrink-0 text-[var(--craft-titlebar-text)]" />
              <span className="truncate font-tracker-mono text-[11px] font-bold uppercase tracking-wider leading-none text-[var(--craft-titlebar-text)]">
                Color Cycling ({cycles.length}/{MAX_COLOR_CYCLES})
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close color cycling panel"
              className="craft-titlebar-btn-light flex h-5 w-5 shrink-0 items-center justify-center cursor-pointer"
            >
              <X size={11} />
            </button>
          </div>

          {/* Controls Toolbar */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--craft-divider)] bg-[var(--craft-surface)] px-2.5 py-2">
            <button
              type="button"
              onClick={onTogglePlaying}
              className={`${
                isPlaying ? 'neu-btn-active' : 'neu-btn'
              } flex items-center gap-1.5 px-2.5 py-1 font-tracker-mono text-[10.5px] font-bold cursor-pointer`}
            >
              {isPlaying ? <Pause size={11} /> : <Play size={11} />}
              <span>{isPlaying ? 'Preview ON' : 'Preview OFF'}</span>
            </button>
            <button
              type="button"
              disabled={cycles.length >= MAX_COLOR_CYCLES}
              onClick={() => addRange()}
              className="neu-btn flex items-center gap-1 px-2.5 py-1 font-tracker-mono text-[10.5px] font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Plus size={11} />
              <span>New Cycle</span>
            </button>
          </div>

          {/* Body */}
          <div className="craft-scroll flex-1 space-y-2.5 overflow-y-auto p-2.5">
            {cycles.length === 0 ? (
              <div className="neu-inset-sm p-3 text-center">
                <p className="font-tracker-mono text-[11px] font-bold text-[var(--craft-text)]">
                  No color cycles yet.
                </p>
                <p className="mt-1 font-tracker-mono text-[10px] leading-relaxed text-[var(--craft-text-muted)]">
                  Click <b>New Cycle</b> to pick exact colors (e.g. a row of blues or browns), or click a preset below.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {cycles.map((range) => {
                  const isPicking = pickingCycleId === range.id;
                  const seq = getCycleIndices(range);
                  return (
                    <div
                      key={range.id}
                      className={`neu-inset-sm space-y-1.5 p-2 ${
                        isPicking ? 'ring-1 ring-[var(--craft-accent)]' : ''
                      }`}
                    >
                      {/* Header row */}
                      <div className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={range.enabled}
                          onChange={(e) => updateRange(range.id, { enabled: e.target.checked })}
                          title="Enable / disable this cycle"
                          className="h-3.5 w-3.5 shrink-0 accent-[var(--craft-accent)] cursor-pointer"
                        />
                        <input
                          type="text"
                          value={range.name}
                          maxLength={24}
                          onChange={(e) => updateRange(range.id, { name: e.target.value })}
                          className="neu-input min-w-0 flex-1 px-1.5 py-0.5 font-tracker-mono text-[10.5px] font-bold text-[var(--craft-text)]"
                        />
                        <button
                          type="button"
                          onClick={() => updateRange(range.id, { direction: cycleDirection(range.direction) })}
                          title={`Direction: ${range.direction} (click to switch)`}
                          className="neu-btn flex h-6 w-6 shrink-0 items-center justify-center cursor-pointer"
                        >
                          {range.direction === 'forward' ? (
                            <ArrowRight size={11} />
                          ) : range.direction === 'reverse' ? (
                            <ArrowLeft size={11} />
                          ) : (
                            <ArrowLeftRight size={11} />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeRange(range.id)}
                          title="Delete cycle"
                          className="neu-btn flex h-6 w-6 shrink-0 items-center justify-center text-[var(--craft-text-muted)] hover:text-[var(--craft-danger)] cursor-pointer"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>

                      {/* Live animated swatch strip */}
                      <RangeSwatchStrip
                        range={range}
                        tickSec={tickSec}
                        playing={isPlaying}
                        picking={isPicking}
                        onClickSwatch={(rawIdx) => {
                          if (isPicking) {
                            toggleIndexInRange(range.id, rawIdx);
                          } else {
                            onSelectColor?.(rawIdx);
                          }
                        }}
                      />

                      {/* Action / FPS row */}
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onChangePickingCycleId(isPicking ? null : range.id)}
                            className={`${
                              isPicking ? 'neu-btn-active' : 'neu-btn'
                            } flex items-center gap-1 px-2 py-0.5 font-tracker-mono text-[10px] font-bold cursor-pointer`}
                          >
                            <Pipette size={10} />
                            <span>{isPicking ? 'Done Picking' : `Pick Colors (${seq.length})`}</span>
                          </button>
                          {isPicking && seq.length > 0 && (
                            <button
                              type="button"
                              onClick={() => updateRange(range.id, { indices: [] })}
                              title="Clear all colors from this cycle"
                              className="neu-btn flex items-center gap-1 px-1.5 py-0.5 font-tracker-mono text-[10px] text-[var(--craft-text-muted)] hover:text-[var(--craft-danger)] cursor-pointer"
                            >
                              <Eraser size={10} />
                              <span>Clear</span>
                            </button>
                          )}
                        </div>
                        <label className="flex items-center gap-1.5 font-tracker-mono text-[10px] text-[var(--craft-text-muted)]">
                          <span>FPS</span>
                          <input
                            type="number"
                            min={1}
                            max={30}
                            value={range.speed}
                            onChange={(e) => updateRange(range.id, { speed: Number(e.target.value) })}
                            className="neu-input w-12 px-1 py-0.5 text-center font-tracker-mono text-[10.5px] font-bold tabular-nums text-[var(--craft-text)]"
                          />
                        </label>
                      </div>

                      {/* Inline visual ramp-sorted swatch picker */}
                      {isPicking && (
                        <div className="space-y-1 border-t border-[var(--craft-divider)] pt-2">
                          <p className="font-tracker-mono text-[9.5px] text-[var(--craft-text-muted)]">
                            Click colors in order (or a row button to add all 4). You can also click Paint&apos;s palette sidebar!
                          </p>
                          <div className="grid grid-cols-1 gap-[2px] rounded bg-[var(--craft-ink-border)] p-[2px]">
                            {Array.from({ length: 16 }, (_, row) => {
                              const rowIndices = EHB_PALETTE_DISPLAY_ORDER.slice(row * 4, row * 4 + 4);
                              const allInRow = rowIndices.every((idx) => pickingSeq.includes(idx));
                              return (
                                <div key={row} className="flex items-center gap-[2px]">
                                  <button
                                    type="button"
                                    onClick={() => setRowInRange(range.id, rowIndices)}
                                    title={allInRow ? `Remove ${ROW_LABELS[row]} row` : `Add entire ${ROW_LABELS[row]} row`}
                                    className={`h-[16px] w-[48px] shrink-0 px-1 text-left font-tracker-mono text-[8.5px] font-bold leading-none cursor-pointer ${
                                      allInRow
                                        ? 'bg-[var(--craft-accent)] text-white'
                                        : 'bg-[var(--craft-elevated)] text-[var(--craft-text-muted)] hover:bg-[var(--craft-bevel-hi)] hover:text-[var(--craft-text)]'
                                    }`}
                                  >
                                    {allInRow ? '✓ ' : '+ '}{ROW_LABELS[row]}
                                  </button>
                                  <div className="grid flex-1 grid-cols-4 gap-[2px]">
                                    {rowIndices.map((colorIdx) => {
                                      const sw = EHB_PALETTE[colorIdx];
                                      const order = pickingSeq.indexOf(colorIdx);
                                      const selected = order >= 0;
                                      return (
                                        <button
                                          key={colorIdx}
                                          type="button"
                                          onClick={() => toggleIndexInRange(range.id, colorIdx)}
                                          title={`${sw.name} (#${String(colorIdx).padStart(2, '0')} ${sw.hex})`}
                                          style={{ backgroundColor: sw.hex }}
                                          className={`relative flex h-[16px] w-full items-center justify-center cursor-pointer focus:outline-none ${
                                            selected
                                              ? 'ring-[2px] ring-inset ring-white shadow-[0_0_0_1px_#000]'
                                              : 'hover:brightness-115'
                                          }`}
                                        >
                                          {selected && (
                                            <span className="font-tracker-mono text-[9px] font-bold leading-none text-white drop-shadow-[0_1px_1px_rgba(0,0,0,1)]">
                                              {order + 1}
                                            </span>
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* 1-Click Presets */}
            <div className="space-y-1.5 border-t border-[var(--craft-divider)] pt-2">
              <p className="font-tracker-mono text-[9.5px] font-bold uppercase tracking-wider text-[var(--craft-text-muted)]">
                Quick Presets
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {COLOR_CYCLE_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    disabled={cycles.length >= MAX_COLOR_CYCLES}
                    onClick={() => addRange(preset)}
                    className="neu-btn flex flex-col gap-1 p-1.5 text-left cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="truncate font-tracker-mono text-[10px] font-bold text-[var(--craft-text)]">
                        {preset.name}
                      </span>
                      <span className="shrink-0 font-tracker-mono text-[9px] text-[var(--craft-text-muted)]">
                        {preset.indices.length} col
                      </span>
                    </div>
                    <div className="flex h-[6px] w-full overflow-hidden rounded-[1px]">
                      {preset.indices.map((idx) => (
                        <span
                          key={idx}
                          className="h-full flex-1"
                          style={{ backgroundColor: EHB_PALETTE[idx]?.hex }}
                        />
                      ))}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
