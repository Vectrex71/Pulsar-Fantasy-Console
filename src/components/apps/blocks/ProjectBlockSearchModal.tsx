import { Search, X } from 'lucide-react';
import type { ProjectBlockSearchHit } from './projectBlockSearch';

interface ProjectBlockSearchModalProps {
  query: string;
  hits: ProjectBlockSearchHit[];
  onChangeQuery: (next: string) => void;
  onSelectHit: (hit: ProjectBlockSearchHit) => void;
  onClose: () => void;
}

export function ProjectBlockSearchModal({
  query,
  hits,
  onChangeQuery,
  onSelectHit,
  onClose,
}: ProjectBlockSearchModalProps) {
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
      className="absolute inset-0 z-50 flex items-start justify-center bg-slate-950/30 p-6 pt-14 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="neu-window flex w-full max-w-[420px] flex-col gap-2.5 p-3.5"
      >
        <div className="flex items-center justify-between">
          <span className="font-pixel text-[11px] font-bold text-[var(--craft-text)]">
            Find Blocks Across Tabs
          </span>
          <button
            type="button"
            aria-label="Close project search"
            onClick={onClose}
            className="neu-btn flex h-5 w-5 items-center justify-center cursor-pointer"
          >
            <X size={10} />
          </button>
        </div>
        <div className="neu-inset-sm flex h-8 items-center gap-2 px-2.5">
          <Search size={12} className="shrink-0 text-[var(--craft-text-muted)]" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => onChangeQuery(e.target.value)}
            placeholder="Variable, broadcast, actor, block type..."
            className="min-w-0 flex-1 bg-transparent font-mono-tech text-[11px] text-[var(--craft-text)] outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear query"
              onClick={() => onChangeQuery('')}
              className="text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
            >
              <X size={11} />
            </button>
          )}
        </div>
        <div className="craft-scroll flex max-h-[260px] flex-col gap-1 overflow-y-auto">
          {!query.trim() ? (
            <div className="py-5 text-center font-pixel text-[9px] text-[var(--craft-text-muted)]">
              Type a variable, broadcast, actor, or block name to search all tabs.
            </div>
          ) : hits.length === 0 ? (
            <div className="py-5 text-center font-pixel text-[9px] text-[var(--craft-text-muted)]">
              No matching blocks found in any tab.
            </div>
          ) : (
            hits.map((hit, idx) => {
              const badgeClass =
                hit.tabKind === 'global'
                  ? 'border-amber-700/50 bg-amber-500/18 text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300'
                  : hit.tabKind === 'module'
                    ? 'border-cyan-800/45 bg-cyan-600/15 text-cyan-950 dark:border-cyan-500/40 dark:bg-cyan-500/12 dark:text-cyan-200'
                    : 'border-[var(--craft-divider)] bg-[var(--craft-elevated)] text-[var(--craft-text)]';
              return (
                <button
                  key={`${hit.tabKey}-${hit.blockId ?? idx}-${idx}`}
                  type="button"
                  onClick={() => onSelectHit(hit)}
                  className="flex w-full items-center justify-between gap-2 rounded-[6px] border border-[var(--craft-divider)] bg-[var(--craft-surface)] px-2.5 py-1.5 text-left hover:border-[var(--craft-accent)] hover:bg-[var(--craft-accent-soft)] transition-colors cursor-pointer"
                >
                  <span className="min-w-0 truncate font-mono-tech text-[10px] font-bold text-[var(--craft-text)]">
                    {hit.preview}
                  </span>
                  <span
                    className={`shrink-0 rounded border px-1.5 py-0.5 font-pixel text-[8px] font-bold uppercase ${badgeClass}`}
                  >
                    {hit.tabLabel}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
