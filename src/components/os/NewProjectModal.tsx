import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FolderPlus, X } from 'lucide-react';
import {
  DEFAULT_STAGE_H,
  DEFAULT_STAGE_W,
  MAX_STAGE_H,
  MAX_STAGE_W,
  MIN_STAGE_H,
  MIN_STAGE_W,
  STAGE_RESOLUTION_PRESETS,
  clampStageResolution,
  formatStageAspectRatio,
  formatStageTileCount,
} from '../../lib/projectProperties';
import { useDraggableDialog } from '../../os/hooks/useDraggableDialog';
import type { CreateProjectOptions } from '../../os/hooks/useCartridge';
import { VALID_SPRITE_SIZES, type SpriteSize } from '../../types/craft';

interface NewProjectModalProps {
  open: boolean;
  existingCount: number;
  onCancel: () => void;
  onCreate: (options: CreateProjectOptions) => void;
}

const DEFAULT_PRESET_ID = `${DEFAULT_STAGE_W}x${DEFAULT_STAGE_H}`;

export function NewProjectModal({
  open,
  existingCount,
  onCancel,
  onCreate,
}: NewProjectModalProps) {
  const [title, setTitle] = useState('');
  const [presetId, setPresetId] = useState<string>(DEFAULT_PRESET_ID);
  const [customWidth, setCustomWidth] = useState<string>('');
  const [customHeight, setCustomHeight] = useState<string>('');
  const [spriteSize, setSpriteSize] = useState<SpriteSize>(16);
  const inputRef = useRef<HTMLInputElement>(null);
  const { dialogRef, handleTitlePointerDown, dragStyle } = useDraggableDialog<HTMLDivElement>(open);

  useEffect(() => {
    if (!open) return;
    setTitle(`Project ${existingCount + 1}`);
    setPresetId(DEFAULT_PRESET_ID);
    setCustomWidth('');
    setCustomHeight('');
    setSpriteSize(16);
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 30);
    return () => window.clearTimeout(id);
  }, [open, existingCount]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  const rawW = Number(customWidth);
  const rawH = Number(customHeight);
  const hasCustomValues =
    customWidth.trim().length > 0 &&
    customHeight.trim().length > 0 &&
    Number.isFinite(rawW) &&
    Number.isFinite(rawH) &&
    rawW > 0 &&
    rawH > 0;

  const parsedCustom = hasCustomValues ? clampStageResolution(rawW, rawH) : null;
  const customAspect = parsedCustom
    ? formatStageAspectRatio(parsedCustom.stageWidth, parsedCustom.stageHeight)
    : null;
  const customTiles = parsedCustom
    ? formatStageTileCount(parsedCustom.stageWidth, parsedCustom.stageHeight, spriteSize)
    : null;

  const commitCustomInputs = () => {
    if (customWidth.trim().length > 0 && Number.isFinite(Number(customWidth))) {
      const { stageWidth } = clampStageResolution(Number(customWidth), DEFAULT_STAGE_H);
      setCustomWidth(String(stageWidth));
    }
    if (customHeight.trim().length > 0 && Number.isFinite(Number(customHeight))) {
      const { stageHeight } = clampStageResolution(DEFAULT_STAGE_W, Number(customHeight));
      setCustomHeight(String(stageHeight));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = title.trim().slice(0, 64);
    if (!cleaned) return;
    if (presetId === 'custom') {
      if (!parsedCustom) return;
      onCreate({
        title: cleaned,
        spriteSize,
        stageWidth: parsedCustom.stageWidth,
        stageHeight: parsedCustom.stageHeight,
      });
      return;
    }
    const preset =
      STAGE_RESOLUTION_PRESETS.find((p) => p.id === presetId) ??
      STAGE_RESOLUTION_PRESETS.find((p) => p.id === DEFAULT_PRESET_ID) ??
      STAGE_RESOLUTION_PRESETS[0];
    onCreate({
      title: cleaned,
      spriteSize,
      stageWidth: preset.width,
      stageHeight: preset.height,
    });
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="pointer-events-none fixed inset-0 z-[970] flex items-center justify-center p-4">
          <div ref={dialogRef} style={dragStyle} className="pointer-events-auto w-full max-w-[460px]">
            <motion.div
              role="dialog"
              aria-modal="false"
              aria-label="New Project"
              initial={{ scale: 0.92, y: 14, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.94, y: 8, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 460, damping: 28 }}
              className="neu-window neu-window-focused overflow-hidden"
            >
              <div
                onPointerDown={handleTitlePointerDown}
                className="craft-titlebar-active flex h-9 items-center justify-between px-3 select-none cursor-grab active:cursor-grabbing"
              >
                <div className="flex items-center gap-2">
                  <FolderPlus size={14} className="text-amber-300" />
                  <span className="font-pixel text-[11px] font-bold text-white">New Project</span>
                </div>
                <button
                  type="button"
                  onClick={onCancel}
                  aria-label="Close"
                  className="craft-titlebar-btn flex h-[22px] w-[22px] items-center justify-center hover:bg-[var(--craft-danger)] hover:text-white cursor-pointer"
                >
                  <X size={11} strokeWidth={2.8} />
                </button>
              </div>

            <form
              onSubmit={handleSubmit}
              className="space-y-4 bg-[var(--craft-elevated)] p-5"
            >
              <div className="space-y-1.5">
                <label className="block font-pixel text-[11px] font-bold text-[var(--craft-text)]">
                  Project / Disk Name
                </label>
                <input
                  ref={inputRef}
                  type="text"
                  required
                  maxLength={64}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Space Runner"
                  className="neu-inset-sm w-full px-3 py-2 font-mono-tech text-[13px] font-semibold text-[var(--craft-text)] outline-none"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block font-pixel text-[11px] font-bold text-[var(--craft-text)]">
                    Video Mode
                  </label>
                  <span className="font-mono-tech text-[10px] font-semibold text-[var(--craft-text-muted)]">
                    Cap {MAX_STAGE_W}×{MAX_STAGE_H} · Grid {spriteSize}×{spriteSize}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {STAGE_RESOLUTION_PRESETS.map((preset) => {
                    const active = preset.id === presetId;
                    const tileText = formatStageTileCount(
                      preset.width,
                      preset.height,
                      spriteSize
                    );
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setPresetId(preset.id)}
                        className={`flex flex-col items-stretch gap-1 px-3 py-2 text-left transition-colors cursor-pointer ${
                          active
                            ? 'neu-btn-active'
                            : 'neu-btn text-[var(--craft-text)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-pixel text-[11px] font-bold">
                            {preset.label}
                          </span>
                          <span className="rounded-[3px] border border-[var(--craft-divider)] bg-[var(--craft-surface)] px-1.5 py-0.5 font-mono-tech text-[9.5px] font-bold text-[var(--craft-text)]">
                            {preset.modeCode ?? preset.ratio}
                          </span>
                        </div>
                        <span className="font-mono-tech text-[10px] font-semibold text-[var(--craft-text-muted)]">
                          {preset.tier} · {tileText}
                        </span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setPresetId('custom')}
                    className={`col-span-2 flex items-center justify-between gap-2 px-3 py-2 text-left transition-colors cursor-pointer ${
                      presetId === 'custom'
                        ? 'neu-btn-active'
                        : 'neu-btn text-[var(--craft-text)]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-pixel text-[11px] font-bold">
                        {parsedCustom
                          ? `Custom · ${parsedCustom.stageWidth}×${parsedCustom.stageHeight}`
                          : 'Custom Resolution'}
                      </span>
                      <span className="font-mono-tech text-[10px] font-semibold text-[var(--craft-text-muted)]">
                        {customTiles ?? `Free bounds up to ${MAX_STAGE_W}×${MAX_STAGE_H}`}
                      </span>
                    </div>
                    <span className="rounded-[3px] border border-[var(--craft-divider)] bg-[var(--craft-surface)] px-1.5 py-0.5 font-mono-tech text-[9.5px] font-bold text-[var(--craft-text)]">
                      {customAspect ?? 'W:H'}
                    </span>
                  </button>
                </div>

                {presetId === 'custom' && (
                  <div className="neu-inset-sm mt-1.5 space-y-2 p-3">
                    <div className="flex items-end gap-2.5">
                      <label className="min-w-0 flex-1 space-y-1">
                        <span className="block font-mono-tech text-[10px] font-semibold text-[var(--craft-text-muted)]">
                          Width ({MIN_STAGE_W}–{MAX_STAGE_W})
                        </span>
                        <input
                          type="number"
                          required
                          min={MIN_STAGE_W}
                          max={MAX_STAGE_W}
                          value={customWidth}
                          onChange={(e) => setCustomWidth(e.target.value)}
                          onBlur={commitCustomInputs}
                          placeholder="e.g. 240"
                          className="neu-inset-sm w-full px-2.5 py-1.5 font-mono-tech text-xs font-semibold text-[var(--craft-text)] outline-none"
                        />
                      </label>
                      <span className="pb-2 font-mono-tech text-xs font-bold text-[var(--craft-text-muted)]">
                        ×
                      </span>
                      <label className="min-w-0 flex-1 space-y-1">
                        <span className="block font-mono-tech text-[10px] font-semibold text-[var(--craft-text-muted)]">
                          Height ({MIN_STAGE_H}–{MAX_STAGE_H})
                        </span>
                        <input
                          type="number"
                          required
                          min={MIN_STAGE_H}
                          max={MAX_STAGE_H}
                          value={customHeight}
                          onChange={(e) => setCustomHeight(e.target.value)}
                          onBlur={commitCustomInputs}
                          placeholder="e.g. 320"
                          className="neu-inset-sm w-full px-2.5 py-1.5 font-mono-tech text-xs font-semibold text-[var(--craft-text)] outline-none"
                        />
                      </label>
                    </div>
                    <p className="font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                      {parsedCustom
                        ? `Format ${customAspect} · ${customTiles}`
                        : `Enter Width & Height (e.g. 240×320 or up to ${MAX_STAGE_W}×${MAX_STAGE_H})`}
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="block font-pixel text-[11px] font-bold text-[var(--craft-text)]">
                  Default Sprite Size
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {VALID_SPRITE_SIZES.map((sz) => {
                    const active = spriteSize === sz;
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setSpriteSize(sz)}
                        className={`flex items-center justify-center py-2 font-pixel text-[10px] font-bold cursor-pointer ${
                          active ? 'neu-btn-active' : 'neu-btn text-[var(--craft-text)]'
                        }`}
                      >
                        {sz}×{sz} px
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onCancel}
                  className="neu-btn px-3.5 py-2 font-pixel text-[10px] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="border-[1.5px] border-[var(--craft-ink-border)] bg-[var(--craft-accent)] px-4 py-2 font-pixel text-[10px] font-bold text-white shadow-[inset_1.5px_1.5px_0_rgba(255,255,255,0.35)] hover:brightness-110 transition-all cursor-pointer"
                >
                  Create Project
                </button>
              </div>
            </form>
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
}
