import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export interface AssetOverwritePromptProps {
  open: boolean;
  assetName: string;
  folderLabel: string;
  confirmEnabled: boolean;
  onOverwrite: (dontAskAgain: boolean) => void;
  onSaveCopy: () => void;
  onCancel: () => void;
}

export function AssetOverwriteModal({
  open,
  assetName,
  folderLabel,
  confirmEnabled,
  onOverwrite,
  onSaveCopy,
  onCancel,
}: AssetOverwritePromptProps) {
  const [dontAskAgain, setDontAskAgain] = useState(false);

  useEffect(() => {
    if (open) setDontAskAgain(false);
  }, [open, assetName]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      data-esc-local="true"
      className="fixed inset-0 z-[12000] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[1px]"
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="neu-window w-full max-w-[400px] overflow-hidden"
      >
        <div className="craft-titlebar-active flex items-center justify-between px-3 py-2">
          <span className="flex items-center gap-1.5 font-pixel text-[10px] font-bold text-slate-100">
            <AlertTriangle size={12} className="text-amber-300" />
            <span>Asset Already Exists</span>
          </span>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel"
            className="flex h-5 w-5 items-center justify-center rounded text-slate-300 hover:text-white cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>

        <div className="space-y-3 p-3.5 text-[var(--craft-text)]">
          <p className="text-xs leading-relaxed">
            <strong>&quot;{assetName}&quot;</strong> already exists in Explorer (
            <strong>{folderLabel}</strong>). Overwrite it with the new version?
          </p>

          {confirmEnabled && (
            <label className="inline-flex items-center gap-2 font-mono-tech text-[10px] text-[var(--craft-text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={dontAskAgain}
                onChange={(e) => setDontAskAgain(e.target.checked)}
                className="h-3.5 w-3.5 accent-[var(--craft-accent)]"
              />
              <span>Don&apos;t ask again (re-enable in Preferences)</span>
            </label>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="neu-btn px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onSaveCopy}
              className="neu-btn px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
            >
              Save Copy
            </button>
            <button
              type="button"
              onClick={() => onOverwrite(dontAskAgain)}
              className="rounded-[6px] bg-[var(--craft-danger)] px-3 py-1.5 text-xs font-semibold text-white hover:brightness-110 cursor-pointer"
            >
              Overwrite
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
