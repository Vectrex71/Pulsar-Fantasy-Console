import { X } from 'lucide-react';
import { SCRIPT_MODULE_PRESETS } from '../../../lib/scriptModules';

interface AddScriptModulePopoverProps {
  newScriptName: string;
  onChangeName: (value: string) => void;
  onAddModule: (rawName: string) => void;
  onClose: () => void;
}

export function AddScriptModulePopover({
  newScriptName,
  onChangeName,
  onAddModule,
  onClose,
}: AddScriptModulePopoverProps) {
  return (
    <div
      data-esc-local="true"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
      className="neu-window absolute top-full left-2 z-[60] mt-1.5 flex w-[290px] flex-col gap-2.5 p-3"
    >
      <div className="flex items-center justify-between">
        <span className="font-pixel text-[9px] font-bold uppercase text-cyan-900 dark:text-cyan-300">
          New Script Module
        </span>
        <button
          type="button"
          aria-label="Close new script menu"
          onClick={onClose}
          className="neu-btn flex h-5 w-5 items-center justify-center cursor-pointer"
        >
          <X size={10} />
        </button>
      </div>
      <p className="font-mono-tech text-[9px] leading-snug text-[var(--craft-text-muted)]">
        Split big games into clean tabs. Use <span className="font-bold text-cyan-700 dark:text-cyan-300">import script</span> to reuse a tab only in chosen scenes.
      </p>
      <div className="flex flex-wrap gap-1">
        {SCRIPT_MODULE_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => onAddModule(preset)}
            className="neu-btn h-6 px-2 font-pixel text-[9px] font-bold cursor-pointer"
          >
            + {preset}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const clean = newScriptName.trim();
          if (!clean) return;
          onAddModule(clean);
        }}
        className="flex items-center gap-1"
      >
        <input
          type="text"
          autoFocus
          data-esc-local="true"
          maxLength={24}
          value={newScriptName}
          onChange={(e) => onChangeName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              onClose();
            }
          }}
          placeholder="Custom script (e.g. Boss_2)..."
          className="neu-inset-sm h-7 min-w-0 flex-1 px-2 font-mono-tech text-[10px] text-[var(--craft-text)]"
        />
        <button
          type="submit"
          disabled={!newScriptName.trim()}
          className="neu-btn h-7 px-2 font-pixel text-[9px] font-bold disabled:opacity-40 cursor-pointer"
        >
          ADD
        </button>
      </form>
    </div>
  );
}
