import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { AppId } from '../../types/craft';
import { CraftAppIcon } from '../os/CraftIcons';
import { HELP_CHAPTERS } from './help/content';
import { searchHelpContent } from './help/helpSearch';
import { HelpSidebar } from './help/HelpSidebar';
import { HelpArticleView } from './help/HelpArticleView';
import { HelpTutorialView } from './help/HelpTutorialView';
import { HelpIndexView } from './help/HelpIndexView';
import type { HelpKeywordEntry, HelpSearchResult, HelpViewMode } from './help/types';

interface CraftHelpAppProps {
  onOpenApp?: (id: AppId) => void;
}

export function CraftHelpApp({ onOpenApp }: CraftHelpAppProps) {
  const [mode, setMode] = useState<HelpViewMode>('manual');
  const [activeChapterId, setActiveChapterId] = useState<string>(HELP_CHAPTERS[0].id);
  const [targetSectionId, setTargetSectionId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const activeChapter = useMemo(
    () => HELP_CHAPTERS.find((c) => c.id === activeChapterId) ?? HELP_CHAPTERS[0],
    [activeChapterId]
  );

  const searchResults = useMemo(() => searchHelpContent(searchQuery), [searchQuery]);
  const isSearching = searchQuery.trim().length > 0;

  const handleSelectChapter = (chapterId: string, sectionId?: string) => {
    setMode('manual');
    setActiveChapterId(chapterId);
    setTargetSectionId(sectionId ?? null);
    setSearchQuery('');
  };

  const handleSelectSearchResult = (res: HelpSearchResult) => {
    if (res.targetMode === 'tutorial') {
      setMode('tutorial');
      setSearchQuery('');
      return;
    }
    if (res.chapterId) {
      handleSelectChapter(res.chapterId, res.sectionId);
    }
  };

  const handleSelectKeyword = (entry: HelpKeywordEntry) => {
    if (entry.targetMode === 'tutorial') {
      setMode('tutorial');
      return;
    }
    handleSelectChapter(entry.chapterId, entry.sectionId);
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--craft-surface)] text-[var(--craft-text)]">
      {/* Top Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#CBB792]/55 bg-[var(--craft-surface-alt)] px-3 py-2">
        <div className="flex items-center gap-2">
          <CraftAppIcon iconKey="help" size={18} />
          <span className="font-pixel text-[11px] font-bold tracking-wide">
            PULSAR MANUAL &amp; HELP
          </span>
        </div>

        <div className="relative flex w-full max-w-xs items-center">
          <Search
            size={13}
            className="pointer-events-none absolute left-2.5 text-[var(--craft-text-muted)]"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search manual, tools, ST-00, DH0:…"
            className="neu-inset-sm w-full py-1 pl-8 pr-7 font-mono-tech text-[11px] text-[var(--craft-text)] outline-none placeholder:text-[var(--craft-text-muted)]"
          />
          {isSearching && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2 text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Main Split Pane */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <HelpSidebar
          mode={mode}
          activeChapterId={activeChapter.id}
          onChangeMode={(nextMode) => {
            setMode(nextMode);
            setTargetSectionId(null);
            setSearchQuery('');
          }}
          onSelectChapter={(chapterId) => handleSelectChapter(chapterId)}
        />

        {isSearching ? (
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
            <h2 className="font-pixel text-[11.5px] font-bold text-[var(--craft-accent)]">
              Search Results ({searchResults.length})
            </h2>
            {searchResults.length === 0 ? (
              <div className="neu-inset-sm p-4 font-mono-tech text-[11.5px] text-[var(--craft-text-muted)]">
                No topics found for &ldquo;{searchQuery}&rdquo;. Try searching for &ldquo;DH0:&rdquo;,
                &ldquo;ST-115&rdquo;, &ldquo;Radio&rdquo;, &ldquo;EHB&rdquo;, or &ldquo;BBS&rdquo;.
              </div>
            ) : (
              <div className="space-y-2">
                {searchResults.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => handleSelectSearchResult(res)}
                    className="neu-btn block w-full px-3 py-2 text-left cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tech text-[11.5px] font-bold text-[var(--craft-text)]">
                        {res.title}
                      </span>
                      <span className="shrink-0 rounded bg-[var(--craft-surface-alt)] px-1.5 py-0.5 font-mono-tech text-[9.5px] uppercase text-[var(--craft-accent)]">
                        {res.kind}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono-tech text-[10.5px] text-[var(--craft-text-muted)]">
                      {res.subtitle}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : mode === 'tutorial' ? (
          <HelpTutorialView onOpenApp={onOpenApp} />
        ) : mode === 'index' ? (
          <HelpIndexView onSelectEntry={handleSelectKeyword} />
        ) : (
          <HelpArticleView
            chapter={activeChapter}
            targetSectionId={targetSectionId}
            onOpenApp={onOpenApp}
          />
        )}
      </div>
    </div>
  );
}
