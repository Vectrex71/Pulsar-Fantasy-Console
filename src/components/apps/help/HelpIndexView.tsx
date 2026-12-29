import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { HELP_KEYWORD_INDEX } from './content';
import type { HelpKeywordEntry } from './types';

interface HelpIndexViewProps {
  onSelectEntry: (entry: HelpKeywordEntry) => void;
}

export function HelpIndexView({ onSelectEntry }: HelpIndexViewProps) {
  const [filterText, setFilterText] = useState('');

  const grouped = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const filtered = HELP_KEYWORD_INDEX.filter((entry) => {
      if (!q) return true;
      const hay = `${entry.term} ${entry.summary} ${(entry.keywords ?? []).join(' ')}`.toLowerCase();
      return hay.includes(q);
    }).sort((a, b) => a.term.localeCompare(b.term));

    const map = new Map<string, HelpKeywordEntry[]>();
    for (const entry of filtered) {
      const letter = entry.term[0]?.toUpperCase() || '#';
      const bucket = map.get(letter) ?? [];
      bucket.push(entry);
      map.set(letter, bucket);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filterText]);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--craft-divider)] pb-3">
        <div>
          <h1 className="font-pixel text-[14px] font-bold text-[var(--craft-text)]">
            Keyword Index (A–Z)
          </h1>
          <p className="mt-1 font-mono-tech text-[11.5px] text-[var(--craft-text-muted)]">
            Jump directly to any feature, tool, specification, or storage topic.
          </p>
        </div>
        <input
          type="search"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          placeholder="Filter keywords…"
          className="neu-inset-sm w-48 px-2.5 py-1 font-mono-tech text-[11px] text-[var(--craft-text)] outline-none placeholder:text-[var(--craft-text-muted)]"
        />
      </header>

      {grouped.length === 0 ? (
        <div className="neu-inset-sm p-4 font-mono-tech text-[11.5px] text-[var(--craft-text-muted)]">
          No index terms match &ldquo;{filterText}&rdquo;.
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map(([letter, entries]) => (
            <section key={letter} className="space-y-1.5">
              <div className="font-pixel text-[12px] font-bold text-[var(--craft-accent)]">
                {letter}
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {entries.map((entry) => (
                  <button
                    key={entry.term}
                    type="button"
                    onClick={() => onSelectEntry(entry)}
                    className="neu-btn group flex items-center justify-between gap-2 px-3 py-2 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-mono-tech text-[11.5px] font-bold text-[var(--craft-text)] group-hover:text-[var(--craft-accent)]">
                        {entry.term}
                      </div>
                      <div className="truncate font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                        {entry.summary}
                      </div>
                    </div>
                    <ArrowRight size={12} className="shrink-0 text-[var(--craft-text-muted)] group-hover:text-[var(--craft-accent)]" />
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
