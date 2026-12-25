import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import { VALID_ASSET_SFX_KINDS, normalizeSfxSlot } from '../../../lib/projectAssets';
import type { ProjectAsset } from '../../../types/craft';

const ADD_CUSTOM_SENTINEL = '__add_custom__';

interface SfxSlotSelectProps {
  value: string;
  assets: ProjectAsset[];
  includeSampleOption?: boolean;
  onChange: (nextSlot: string) => void;
}

/**
 * Compact SFX slot selector supporting built-in slots, any custom slots already
 * saved in project assets, creating new custom slots (e.g. "whistle", "kick"),
 * and renaming the currently selected slot inline.
 */
export function SfxSlotSelect({
  value,
  assets,
  includeSampleOption = false,
  onChange,
}: SfxSlotSelectProps) {
  const [editing, setEditing] = useState<'add' | 'rename' | null>(null);
  const [draft, setDraft] = useState<string>('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const { builtinSlots, customSlots } = useMemo(() => {
    const builtinSet = new Set<string>(VALID_ASSET_SFX_KINDS);
    const customSet = new Set<string>();
    for (const a of assets) {
      if (a.kind === 'sfx' && a.sfxKind) {
        const norm = normalizeSfxSlot(a.sfxKind);
        if (norm && !builtinSet.has(norm)) {
          customSet.add(norm);
        }
      }
    }
    if (value && value !== 'sample' && !builtinSet.has(value)) {
      customSet.add(value);
    }
    return {
      builtinSlots: [...VALID_ASSET_SFX_KINDS],
      customSlots: Array.from(customSet).sort((a, b) => a.localeCompare(b)),
    };
  }, [assets, value]);

  const commitDraft = () => {
    const normalized = normalizeSfxSlot(draft);
    if (normalized && normalized !== 'sample') {
      onChange(normalized);
    }
    setEditing(null);
    setDraft('');
  };

  if (editing) {
    return (
      <div className="flex shrink-0 items-center gap-1">
        <input
          ref={inputRef}
          type="text"
          maxLength={24}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraft();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setEditing(null);
              setDraft('');
            }
          }}
          placeholder={editing === 'add' ? 'e.g. whistle' : 'rename slot'}
          className="neu-inset-sm h-8 w-[124px] px-2 font-mono-tech text-[10px] font-bold uppercase outline-none"
        />
        <button
          type="button"
          onClick={commitDraft}
          title="Save slot name"
          aria-label="Save slot name"
          className="neu-btn flex h-8 w-7 items-center justify-center text-[var(--craft-accent)] cursor-pointer"
        >
          <Check size={12} />
        </button>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setDraft('');
          }}
          title="Cancel"
          aria-label="Cancel"
          className="neu-btn flex h-8 w-7 items-center justify-center cursor-pointer"
        >
          <X size={12} />
        </button>
      </div>
    );
  }

  return (
    <div className="flex shrink-0 items-center gap-1">
      <select
        value={value}
        onChange={(e) => {
          const next = e.target.value;
          if (next === ADD_CUSTOM_SENTINEL) {
            setDraft('');
            setEditing('add');
            return;
          }
          onChange(next);
        }}
        title="Assign to a built-in slot, a custom slot, or create your own"
        className="neu-inset-sm h-8 max-w-[164px] px-2 font-mono-tech text-[10px] font-bold uppercase outline-none cursor-pointer"
      >
        {includeSampleOption && <option value="sample">SAMPLE (WAV)</option>}
        <optgroup label="Default">
          {builtinSlots.map((k) => (
            <option key={k} value={k}>
              {k.toUpperCase()}
            </option>
          ))}
        </optgroup>
        {customSlots.length > 0 && (
          <optgroup label="Custom">
            {customSlots.map((k) => (
              <option key={k} value={k}>
                {k.toUpperCase()}
              </option>
            ))}
          </optgroup>
        )}
        <option value={ADD_CUSTOM_SENTINEL}>+ Custom…</option>
      </select>
      {value !== 'sample' && (
        <button
          type="button"
          onClick={() => {
            setDraft(value);
            setEditing('rename');
          }}
          title="Rename current SFX slot"
          aria-label="Rename current SFX slot"
          className="neu-btn flex h-8 w-7 items-center justify-center cursor-pointer"
        >
          <Pencil size={11} />
        </button>
      )}
    </div>
  );
}
