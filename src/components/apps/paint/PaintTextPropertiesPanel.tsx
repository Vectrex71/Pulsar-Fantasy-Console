import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Bold, Check, GripHorizontal, Italic, Type, Underline, X } from 'lucide-react';
import {
  PAINT_FONT_OPTIONS,
  type PaintFontId,
  type PaintTextStyle,
} from './paintEngine';

interface PaintTextPropertiesPanelProps {
  open: boolean;
  anchorRef?: React.RefObject<HTMLElement | null>;
  style: PaintTextStyle;
  onChangeStyle: (patch: Partial<PaintTextStyle>) => void;
  draftText: string | null;
  hasPlacement: boolean;
  onChangeDraftText: (text: string) => void;
  onStamp: () => void;
  onCancelDraft: () => void;
  onClose: () => void;
}

const SIZE_PRESETS = [5, 7, 10, 14, 21, 28, 36] as const;
const PANEL_W = 356;

function computeInitialPos(anchorEl: HTMLElement | null): { x: number; y: number } {
  if (anchorEl) {
    const r = anchorEl.getBoundingClientRect();
    // Place neatly inside Paint's canvas area (clear of top menu bar & 66px right toolbox)
    const preferredX = r.right - 66 - PANEL_W - 18;
    const x = Math.round(Math.max(r.left + 14, preferredX));
    const y = Math.round(r.top + 42);
    return { x, y };
  }
  return { x: 80, y: 80 };
}

export function PaintTextPropertiesPanel({
  open,
  anchorRef,
  style,
  onChangeStyle,
  draftText,
  hasPlacement,
  onChangeDraftText,
  onStamp,
  onCancelDraft,
  onClose,
}: PaintTextPropertiesPanelProps) {
  const [pos, setPos] = useState<{ x: number; y: number }>(() =>
    computeInitialPos(anchorRef?.current ?? null)
  );
  const hasUserMovedRef = useRef<boolean>(false);
  const dragRef = useRef<{ startX: number; startY: number; ox: number; oy: number } | null>(
    null
  );

  // Position cleanly inside the Paint window when opened (until user drags it elsewhere)
  useEffect(() => {
    if (open && !hasUserMovedRef.current) {
      setPos(computeInitialPos(anchorRef?.current ?? null));
    }
  }, [open, anchorRef]);

  // Keep panel reachable if browser window shrinks
  useEffect(() => {
    const onResize = () => {
      setPos((cur) => ({
        x: Math.max(8, Math.min(window.innerWidth - 100, cur.x)),
        y: Math.max(36, Math.min(window.innerHeight - 56, cur.y)),
      }));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    e.stopPropagation();
    hasUserMovedRef.current = true;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      ox: pos.x,
      oy: pos.y,
    };

    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      const nextX = dragRef.current.ox + (ev.clientX - dragRef.current.startX);
      const nextY = dragRef.current.oy + (ev.clientY - dragRef.current.startY);
      setPos({
        x: Math.max(8, Math.min(window.innerWidth - 100, nextX)),
        y: Math.max(36, Math.min(window.innerHeight - 56, nextY)),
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

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 6 }}
          transition={{ type: 'spring', stiffness: 460, damping: 28, mass: 0.7 }}
          style={{ left: pos.x, top: pos.y }}
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.stopPropagation()}
          className="neu-window fixed z-[1200] flex w-[356px] flex-col overflow-hidden ring-1 ring-[#344052]/40 bg-[var(--craft-surface)] text-[var(--craft-text)] select-none"
        >
          {/* Native CRAFT OS Window Titlebar (exact 36px / h-9) */}
          <div
            onPointerDown={handleDragStart}
            className="craft-titlebar-active flex h-9 shrink-0 items-center justify-between px-3 select-none cursor-grab active:cursor-grabbing"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white/85 text-[#182232] shadow-xs">
                <Type size={13} strokeWidth={2.4} />
              </span>
              <span className="truncate text-xs font-bold tracking-tight text-slate-100">
                Text Properties
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <GripHorizontal size={13} className="text-slate-300/60" />
              <button
                type="button"
                onClick={onClose}
                title="Hide Text Properties"
                className="craft-titlebar-btn flex h-6 w-6 items-center justify-center hover:bg-rose-500/35 hover:border-rose-300/60 hover:text-rose-100 cursor-pointer"
              >
                <X size={12} strokeWidth={2.4} />
              </button>
            </div>
          </div>

          <div className="space-y-4 p-4">
            {/* Font Selector */}
            <div className="space-y-1.5">
              <span className="block font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[var(--craft-text-muted)]">
                Font Family
              </span>
              <div className="grid grid-cols-2 gap-2">
                {PAINT_FONT_OPTIONS.map((f) => {
                  const active = style.font === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onChangeStyle({ font: f.id as PaintFontId })}
                      className={`${
                        active ? 'neu-btn-active' : 'neu-btn'
                      } flex items-center justify-between px-2.5 py-2 font-mono-tech text-[12px] font-semibold cursor-pointer`}
                    >
                      <span>{f.label}</span>
                      <span className="ml-1.5 text-[10px] opacity-70">{f.tag}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Size Slider & Quick Sizes */}
            <div className="space-y-2">
              <div className="flex items-center justify-between font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[var(--craft-text-muted)]">
                <span>Font Size</span>
                <span className="text-[13px] text-[var(--craft-text)]">{style.size} px</span>
              </div>
              <div className="flex items-center gap-2 py-0.5">
                <input
                  type="range"
                  min={5}
                  max={48}
                  value={style.size}
                  onChange={(e) => onChangeStyle({ size: Number(e.target.value) })}
                  className="h-2 flex-1 accent-[#182232] cursor-pointer"
                />
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {SIZE_PRESETS.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onChangeStyle({ size: sz })}
                    className={`${
                      style.size === sz ? 'neu-btn-active' : 'neu-btn'
                    } py-1.5 font-mono-tech text-[11px] font-bold cursor-pointer`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            {/* Style Toggles: Bold, Italic, Underline, Drop Shadow */}
            <div className="space-y-2">
              <span className="block font-mono-tech text-[11px] font-bold uppercase tracking-wider text-[var(--craft-text-muted)]">
                Style & Spacing
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeStyle({ bold: !style.bold })}
                  title="Bold"
                  className={`${
                    style.bold ? 'neu-btn-active' : 'neu-btn'
                  } flex h-9 items-center justify-center gap-1 font-mono-tech text-[11px] font-bold cursor-pointer`}
                >
                  <Bold size={14} />
                  <span>Bold</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeStyle({ italic: !style.italic })}
                  title="Italic"
                  className={`${
                    style.italic ? 'neu-btn-active' : 'neu-btn'
                  } flex h-9 items-center justify-center gap-1 font-mono-tech text-[11px] font-bold cursor-pointer`}
                >
                  <Italic size={14} />
                  <span>Italic</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeStyle({ underline: !style.underline })}
                  title="Underline"
                  className={`${
                    style.underline ? 'neu-btn-active' : 'neu-btn'
                  } flex h-9 items-center justify-center gap-1 font-mono-tech text-[11px] font-bold cursor-pointer`}
                >
                  <Underline size={14} />
                  <span>Line</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeStyle({ shadow: !style.shadow })}
                  title="EHB 50% Drop Shadow"
                  className={`${
                    style.shadow ? 'neu-btn-active' : 'neu-btn'
                  } flex h-9 items-center justify-center font-mono-tech text-[11px] font-bold cursor-pointer`}
                >
                  Shadow
                </button>
              </div>

              {/* Letter spacing row */}
              <div className="flex items-center justify-between pt-1 font-mono-tech text-[12px] font-semibold text-[var(--craft-text-muted)]">
                <span>Letter Spacing</span>
                <div className="flex items-center gap-1.5">
                  {[0, 1, 2, 3].map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => onChangeStyle({ spacing: sp })}
                      className={`${
                        style.spacing === sp ? 'neu-btn-active' : 'neu-btn'
                      } px-2.5 py-1 text-[11px] font-bold cursor-pointer`}
                    >
                      +{sp}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Live Text Input / Status */}
            <div className="space-y-2.5 border-t border-[var(--craft-divider)] pt-3">
              {hasPlacement ? (
                <>
                  <input
                    type="text"
                    value={draftText ?? ''}
                    onChange={(e) => onChangeDraftText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        onStamp();
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        onCancelDraft();
                      }
                    }}
                    placeholder="Type text..."
                    className="neu-inset-sm w-full px-3 py-2 font-mono-tech text-[14px] font-bold text-[var(--craft-text)] focus:outline-none"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[11px] text-[var(--craft-text-muted)]">
                      Arrows: Nudge · Enter: Stamp
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={onCancelDraft}
                        className="neu-btn px-3 py-1.5 font-mono-tech text-[12px] font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!draftText}
                        onClick={onStamp}
                        className="neu-btn-active flex items-center gap-1.5 px-3.5 py-1.5 font-mono-tech text-[12px] font-bold disabled:opacity-40 cursor-pointer"
                      >
                        <Check size={13} />
                        <span>Stamp</span>
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <p className="neu-inset-sm px-3 py-2.5 font-mono-tech text-[12px] leading-relaxed text-[var(--craft-text-muted)]">
                  Click anywhere on the canvas to place the text cursor and start typing.
                </p>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
