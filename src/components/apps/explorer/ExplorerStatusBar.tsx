import type { ExplorerDragPayload, ExplorerEntry } from './explorerUtils';

interface ExplorerStatusBarProps {
  dragging: ExplorerDragPayload | null;
  selectedEntry: ExplorerEntry | null;
  entryCount: number;
  displayPath: string;
}

export function ExplorerStatusBar({
  dragging,
  selectedEntry,
  entryCount,
  displayPath,
}: ExplorerStatusBarProps) {
  return (
    <footer className="flex h-7 shrink-0 items-center justify-between gap-2 border-t border-[var(--craft-divider)] bg-[var(--craft-surface)]/80 px-3 text-[10px] text-[var(--craft-text-muted)]">
      <span className="font-mono-tech truncate">
        {dragging
          ? dragging.kind === 'app' || dragging.kind === 'project'
            ? 'Drop onto any folder to organize, onto DISKS to unfile, or onto TRASH to delete'
            : 'Drop onto PULSAR, SYSTEM, DISKS, another folder, or TRASH'
          : selectedEntry
            ? (
              <>
                <span className="uppercase tracking-wide">{selectedEntry.label}</span>
                {` — ${selectedEntry.subtitle}`}
              </>
            )
            : (
              <>
                {`${entryCount} ${entryCount === 1 ? 'item' : 'items'} in `}
                <span className="uppercase tracking-wide">{displayPath}</span>
                {' · Right-click for options'}
              </>
            )}
      </span>
    </footer>
  );
}
