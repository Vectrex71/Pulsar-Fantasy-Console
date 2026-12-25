import { ArrowRightLeft, Copy, Flag, X } from 'lucide-react';
import type { SerializedBlockTransferPayload } from './blockTransfer';

export interface BlockTransferTarget {
  key: string;
  label: string;
  kind: 'global' | 'module' | 'scene';
  isStart?: boolean;
}

interface BlockTransferModalProps {
  mode: 'copy' | 'move';
  payload: SerializedBlockTransferPayload;
  targets: BlockTransferTarget[];
  switchAfterTransfer: boolean;
  onChangeMode: (mode: 'copy' | 'move') => void;
  onChangeSwitchAfter: (checked: boolean) => void;
  onSelectTarget: (target: BlockTransferTarget) => void;
  onClose: () => void;
}

export function BlockTransferModal({
  mode,
  payload,
  targets,
  switchAfterTransfer,
  onChangeMode,
  onChangeSwitchAfter,
  onSelectTarget,
  onClose,
}: BlockTransferModalProps) {
  return (
    <div
      data-esc-local="true"
      onClick={onClose}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
      className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="neu-window w-full max-w-[320px] p-3.5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-pixel text-[11px] font-bold text-[var(--craft-text)]">
            <ArrowRightLeft size={13} className="shrink-0 text-[var(--craft-accent)]" />
            <span>Send Blocks to Tab</span>
          </div>
          <button
            type="button"
            aria-label="Close transfer dialog"
            onClick={onClose}
            className="neu-btn flex h-5 w-5 items-center justify-center cursor-pointer"
          >
            <X size={10} />
          </button>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[var(--craft-inset)] p-0.5">
          <button
            type="button"
            onClick={() => onChangeMode('copy')}
            className={`flex h-7 flex-1 items-center justify-center gap-1.5 rounded-[6px] font-pixel text-[10px] font-bold transition-all cursor-pointer ${
              mode === 'copy'
                ? 'bg-[var(--craft-accent)] text-white shadow-xs'
                : 'text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)]'
            }`}
          >
            <Copy size={11} />
            <span>Copy</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('move')}
            className={`flex h-7 flex-1 items-center justify-center gap-1.5 rounded-[6px] font-pixel text-[10px] font-bold transition-all cursor-pointer ${
              mode === 'move'
                ? 'bg-[var(--craft-accent)] text-white shadow-xs'
                : 'text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)]'
            }`}
          >
            <ArrowRightLeft size={11} />
            <span>Move</span>
          </button>
        </div>

        <div className="text-[10px] font-pixel text-[var(--craft-text-muted)]">
          {payload.blockCount === 1
            ? '1 block selected'
            : `${payload.blockCount} blocks in stack`}
        </div>

        <div className="craft-scroll flex max-h-[220px] flex-col gap-1.5 overflow-y-auto pr-0.5">
          {targets.map((target) => {
            const styleClass =
              target.kind === 'global'
                ? 'border-amber-700/60 bg-amber-500/18 text-amber-950 hover:bg-amber-500/30 dark:border-amber-500/45 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25'
                : target.kind === 'module'
                  ? 'border-cyan-800/55 bg-cyan-600/16 text-cyan-950 hover:bg-cyan-600/28 dark:border-cyan-500/40 dark:bg-cyan-500/12 dark:text-cyan-200 dark:hover:bg-cyan-500/22'
                  : 'border-[var(--craft-divider)] bg-[var(--craft-surface)] text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)] hover:border-[var(--craft-accent)]';
            return (
              <button
                key={target.key}
                type="button"
                onClick={() => onSelectTarget(target)}
                className={`flex h-8 w-full items-center justify-between gap-2 rounded-[6px] border px-2.5 font-pixel text-[10px] font-bold transition-colors cursor-pointer ${styleClass}`}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  {target.kind === 'global' && <span aria-hidden="true">★</span>}
                  {target.kind === 'scene' && target.isStart && (
                    <Flag size={10} className="shrink-0 text-amber-600 dark:text-amber-400" />
                  )}
                  <span className="truncate">{target.label}</span>
                </span>
                <span className="shrink-0 text-[8px] uppercase opacity-75">
                  {target.kind === 'global'
                    ? 'Global'
                    : target.kind === 'module'
                      ? 'Script'
                      : 'Scene'}
                </span>
              </button>
            );
          })}
        </div>

        <label className="flex items-center gap-2 pt-0.5 font-pixel text-[9px] font-bold text-[var(--craft-text)] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={switchAfterTransfer}
            onChange={(e) => onChangeSwitchAfter(e.target.checked)}
            className="h-3.5 w-3.5 accent-[var(--craft-accent)] cursor-pointer"
          />
          <span>Switch to tab after</span>
        </label>
      </div>
    </div>
  );
}
