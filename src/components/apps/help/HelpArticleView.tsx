import { useEffect, useRef } from 'react';
import { ExternalLink, Info, Lightbulb, Play } from 'lucide-react';
import type { AppId } from '../../../types/craft';
import type { HelpChapter, HelpContentBlock } from './types';

interface HelpArticleViewProps {
  chapter: HelpChapter;
  targetSectionId?: string | null;
  onOpenApp?: (id: AppId) => void;
}

function renderBlock(
  block: HelpContentBlock,
  key: string,
  onOpenApp?: (id: AppId) => void
) {
  switch (block.type) {
    case 'paragraph':
      return (
        <p key={key} className="font-mono-tech text-[12px] leading-relaxed text-[var(--craft-text)]">
          {block.text}
        </p>
      );

    case 'list': {
      const ListTag = block.ordered ? 'ol' : 'ul';
      return (
        <ListTag
          key={key}
          className={`space-y-1.5 pl-5 font-mono-tech text-[11.5px] leading-relaxed text-[var(--craft-text)] ${
            block.ordered ? 'list-decimal' : 'list-disc'
          }`}
        >
          {block.items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ListTag>
      );
    }

    case 'specs':
      return (
        <div
          key={key}
          className="neu-inset-sm overflow-hidden divide-y divide-[var(--craft-divider)]"
        >
          {block.rows.map((row, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 gap-0.5 px-3 py-2 sm:grid-cols-[180px_1fr] sm:items-baseline sm:gap-3"
            >
              <span className="font-pixel text-[10px] font-bold text-[var(--craft-text)]">
                {row.label}
              </span>
              <div className="min-w-0">
                <div className="font-mono-tech text-[11.5px] font-semibold text-[var(--craft-accent)]">
                  {row.value}
                </div>
                {row.detail && (
                  <div className="font-mono-tech text-[10.5px] text-[var(--craft-text-muted)] break-all">
                    {row.detail}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      );

    case 'callout': {
      const Icon = block.tone === 'tip' ? Lightbulb : Info;
      return (
        <div
          key={key}
          className="neu-inset-sm flex items-start gap-2.5 border-l-4 border-[var(--craft-accent)] px-3 py-2.5"
        >
          <Icon size={14} className="mt-0.5 shrink-0 text-[var(--craft-accent)]" />
          <div className="space-y-0.5">
            <div className="font-pixel text-[10px] font-bold text-[var(--craft-text)]">
              {block.title}
            </div>
            <p className="font-mono-tech text-[11.5px] leading-relaxed text-[var(--craft-text-muted)]">
              {block.text}
            </p>
          </div>
        </div>
      );
    }

    case 'shortcuts':
      return (
        <div
          key={key}
          className="neu-inset-sm divide-y divide-[var(--craft-divider)] overflow-hidden"
        >
          {block.items.map((item, idx) => (
            <div
              key={idx}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5"
            >
              <kbd className="rounded border border-[var(--craft-divider)] bg-[var(--craft-surface)] px-2 py-0.5 font-mono-tech text-[10.5px] font-bold text-[var(--craft-text)]">
                {item.keys}
              </kbd>
              <span className="font-mono-tech text-[11px] text-[var(--craft-text-muted)]">
                {item.description}
              </span>
            </div>
          ))}
        </div>
      );

    case 'actions':
      return (
        <div key={key} className="flex flex-wrap items-center gap-2 pt-0.5">
          {block.links.map((link, idx) =>
            link.href ? (
              <a
                key={idx}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="neu-btn inline-flex items-center gap-1.5 px-2.5 py-1 font-mono-tech text-[11px] font-semibold text-[var(--craft-accent)] cursor-pointer"
              >
                <span>{link.label}</span>
                <ExternalLink size={12} />
              </a>
            ) : link.appId && onOpenApp ? (
              <button
                key={idx}
                type="button"
                onClick={() => onOpenApp(link.appId!)}
                className="neu-btn inline-flex items-center gap-1.5 px-2.5 py-1 font-mono-tech text-[11px] font-semibold text-[var(--craft-text)] hover:text-[var(--craft-accent)] cursor-pointer"
              >
                <Play size={11} className="text-[var(--craft-accent)]" />
                <span>{link.label}</span>
              </button>
            ) : null
          )}
        </div>
      );
  }
}

export function HelpArticleView({
  chapter,
  targetSectionId,
  onOpenApp,
}: HelpArticleViewProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!targetSectionId) {
      scrollRef.current?.scrollTo({ top: 0 });
      return;
    }
    const el = scrollRef.current?.querySelector<HTMLElement>(
      `[data-help-section="${targetSectionId}"]`
    );
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [chapter.id, targetSectionId]);

  return (
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
      <header className="border-b border-[var(--craft-divider)] pb-3">
        <h1 className="font-pixel text-[14px] font-bold tracking-wide text-[var(--craft-text)]">
          {chapter.title}
        </h1>
        <p className="mt-1 font-mono-tech text-[11.5px] text-[var(--craft-text-muted)]">
          {chapter.subtitle}
        </p>
      </header>

      <div className="space-y-5">
        {chapter.sections.map((section) => (
          <section
            key={section.id}
            data-help-section={section.id}
            className="space-y-2.5 scroll-mt-4"
          >
            <h2 className="font-pixel text-[11.5px] font-bold text-[var(--craft-accent)]">
              {section.title}
            </h2>
            <div className="space-y-2.5">
              {section.blocks.map((block, idx) =>
                renderBlock(block, `${section.id}-b-${idx}`, onOpenApp)
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
