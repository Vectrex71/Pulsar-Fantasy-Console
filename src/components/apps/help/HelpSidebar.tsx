import { BookOpen, Compass, ListOrdered } from 'lucide-react';
import {
  HELP_CATEGORY_LABELS,
  HELP_CATEGORY_ORDER,
  HELP_CHAPTERS,
} from './content';
import type { HelpViewMode } from './types';

interface HelpSidebarProps {
  mode: HelpViewMode;
  activeChapterId: string;
  onChangeMode: (mode: HelpViewMode) => void;
  onSelectChapter: (chapterId: string) => void;
}

export function HelpSidebar({
  mode,
  activeChapterId,
  onChangeMode,
  onSelectChapter,
}: HelpSidebarProps) {
  const modeButtons: Array<{ id: HelpViewMode; label: string; icon: typeof BookOpen }> = [
    { id: 'manual', label: 'Manual', icon: BookOpen },
    { id: 'tutorial', label: 'Tutorial', icon: Compass },
    { id: 'index', label: 'A–Z Index', icon: ListOrdered },
  ];

  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-[var(--craft-divider)] bg-[var(--craft-surface-alt)]/55">
      <div className="grid grid-cols-1 gap-1 border-b border-[var(--craft-divider)] p-2">
        {modeButtons.map((btn) => {
          const Icon = btn.icon;
          const active = mode === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => onChangeMode(btn.id)}
              className={`flex items-center gap-2 rounded px-2.5 py-1.5 text-left font-mono-tech text-[11px] font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--craft-accent)] text-white'
                  : 'text-[var(--craft-text)] hover:bg-[var(--craft-surface)]'
              }`}
            >
              <Icon size={13} className="shrink-0" />
              <span>{btn.label}</span>
            </button>
          );
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2 space-y-3">
        {HELP_CATEGORY_ORDER.map((cat) => {
          const chapters = HELP_CHAPTERS.filter((c) => c.category === cat);
          if (chapters.length === 0) return null;
          return (
            <div key={cat} className="space-y-0.5">
              <div className="px-2 pb-0.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-wider text-[var(--craft-text-muted)]">
                {HELP_CATEGORY_LABELS[cat]}
              </div>
              {chapters.map((chapter) => {
                const isActive = mode === 'manual' && activeChapterId === chapter.id;
                return (
                  <button
                    key={chapter.id}
                    type="button"
                    onClick={() => {
                      onChangeMode('manual');
                      onSelectChapter(chapter.id);
                    }}
                    className={`block w-full rounded px-2 py-1 text-left font-mono-tech text-[11px] leading-snug transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--craft-surface)] font-bold text-[var(--craft-accent)] ring-1 ring-[var(--craft-accent)]/40'
                        : 'text-[var(--craft-text)] hover:bg-[var(--craft-surface)]/80'
                    }`}
                  >
                    {chapter.title}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
