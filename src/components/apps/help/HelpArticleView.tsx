import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Info, Lightbulb, Mail, Radio, Sparkles, X } from 'lucide-react';
import { getAppColorIdentity } from '../../../lib/appColorIdentity';
import { BUILTIN_RADIO_STATIONS } from '../../../lib/radioStations';
import type { AppId } from '../../../types/craft';
import { PulsarLogo } from '../../os/PulsarLogo';
import { HelpAppIcon } from './HelpAppIcon';
import type { HelpChapter, HelpContentBlock } from './types';

interface HelpArticleViewProps {
  chapter: HelpChapter;
  targetSectionId?: string | null;
  onOpenApp?: (id: AppId) => void;
}

const RADIO_STATION_HOMEPAGES: Record<string, string> = {
  'radio-paralax': 'https://www.radio-paralax.de',
  'videogames-classic': 'https://www.classic-videogames.de/radio',
};

function GitHubMark({ size = 13 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d="M12 .5C5.649.5.5 5.649.5 12c0 5.084 3.292 9.395 7.86 10.916.575.106.785-.25.785-.555 0-.274-.01-1-.016-1.963-3.197.695-3.872-1.54-3.872-1.54-.523-1.328-1.277-1.681-1.277-1.681-1.044-.714.079-.699.079-.699 1.154.081 1.761 1.185 1.761 1.185 1.026 1.758 2.692 1.25 3.347.956.104-.743.402-1.25.73-1.537-2.552-.29-5.235-1.276-5.235-5.68 0-1.255.448-2.281 1.184-3.085-.119-.29-.513-1.459.112-3.042 0 0 .966-.309 3.164 1.178a11.01 11.01 0 0 1 2.88-.387c.977.005 1.961.132 2.88.387 2.196-1.487 3.16-1.178 3.16-1.178.627 1.583.233 2.752.114 3.042.738.804 1.183 1.83 1.183 3.085 0 4.415-2.688 5.387-5.248 5.671.413.356.781 1.057.781 2.131 0 1.539-.014 2.78-.014 3.158 0 .308.207.667.791.554C20.213 21.391 23.5 17.082 23.5 12 23.5 5.649 18.351.5 12 .5Z" />
    </svg>
  );
}

const RADIO_STATION_HANDBOOK_LOGOS: Record<string, string> = {
  'radio-paralax': '/assets/aistudio/paralaxLOGO4Handbook_d1c3b517.jpg',
  'videogames-classic': '/assets/aistudio/ClassicVideoGamesRadioLogoManual_3daf4408.jpg',
};

interface PreviewImage {
  src: string;
  alt: string;
  caption?: string;
}

function renderBlock(
  block: HelpContentBlock,
  key: string,
  onOpenApp?: (id: AppId) => void,
  onPreviewImage?: (image: PreviewImage) => void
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
                <div className="font-mono-tech text-[11.5px] font-semibold text-[var(--craft-text)]">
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

    case 'radioCards':
      return (
        <div key={key} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {BUILTIN_RADIO_STATIONS.map((station) => {
            const homepage = RADIO_STATION_HOMEPAGES[station.id];
            const logoUrl = RADIO_STATION_HANDBOOK_LOGOS[station.id] ?? station.artworkUrl;
            return (
              <a
                key={station.id}
                href={homepage}
                target="_blank"
                rel="noopener noreferrer"
                style={{ borderTopColor: station.accentColor }}
                className="neu-inset-sm group flex items-center gap-3 border-t-[3px] p-3 transition-colors hover:bg-[var(--craft-elevated)]/80 cursor-pointer"
              >
                <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden border border-[var(--craft-ink-border)] bg-black">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={station.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Radio size={24} className="text-[var(--craft-text-muted)]" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-pixel text-[10.5px] font-bold text-[var(--craft-text)]">
                      {station.name}
                    </span>
                    <ExternalLink
                      size={12}
                      className="shrink-0 text-[var(--craft-text-muted)] group-hover:text-[var(--craft-text)]"
                    />
                  </div>
                  <div className="font-mono-tech text-[10.5px] font-semibold text-[var(--craft-accent-ink)]">
                    {station.bandLabel} · {station.genre}
                  </div>
                  <div className="truncate font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                    {homepage?.replace(/^https?:\/\//, '')}
                  </div>
                </div>
              </a>
            );
          })}
        </div>
      );

    case 'image':
      return (
        <figure key={key} className="neu-inset-sm overflow-hidden p-1.5 space-y-1.5">
          <button
            type="button"
            onClick={() => onPreviewImage?.({ src: block.src, alt: block.alt, caption: block.caption })}
            className="group relative block aspect-[16/10] max-h-[400px] w-full cursor-zoom-in overflow-hidden border border-[var(--craft-ink-border)]"
            title="Click to enlarge"
          >
            <img
              src={block.src}
              alt={block.alt}
              loading="lazy"
              className="block h-full w-full object-cover object-top transition-transform duration-150 group-hover:scale-[1.015]"
            />
          </button>
          {block.caption && (
            <figcaption className="text-center font-mono-tech text-[10.5px] text-[var(--craft-text-muted)]">
              {block.caption}
            </figcaption>
          )}
        </figure>
      );

    case 'callout': {
      const Icon = block.tone === 'tip' ? Lightbulb : Info;
      return (
        <div
          key={key}
          className="neu-inset-sm flex items-start gap-2.5 border-l-4 border-[#9C8A68] bg-[#D8C8A8]/12 px-3 py-2.5"
        >
          <Icon size={14} className="mt-0.5 shrink-0 text-[#9C8A68]" />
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
              <kbd className="rounded border border-[#9C8A68]/60 bg-[#D8C8A8]/20 px-2 py-0.5 font-mono-tech text-[10.5px] font-bold text-[var(--craft-text)]">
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
              (() => {
                const isMailto = link.href.startsWith('mailto:');
                const isGitHub = /^https:\/\/github\.com(\/|$)/i.test(link.href);
                return (
                  <a
                    key={idx}
                    href={link.href}
                    {...(isMailto ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
                    className="neu-btn inline-flex items-center gap-1.5 px-2.5 py-1 font-mono-tech text-[11px] font-semibold text-[var(--craft-accent-ink)] cursor-pointer"
                  >
                    {isGitHub && <GitHubMark size={13} />}
                    <span>{link.label}</span>
                    {isMailto ? <Mail size={12} /> : <ExternalLink size={12} />}
                  </a>
                );
              })()
            ) : link.appId && onOpenApp ? (
              <button
                key={idx}
                type="button"
                onClick={() => onOpenApp(link.appId!)}
                className="neu-btn inline-flex items-center gap-2 px-2.5 py-1 font-mono-tech text-[11px] font-semibold text-[var(--craft-text)] hover:text-[var(--craft-accent-ink)] cursor-pointer"
              >
                <HelpAppIcon appId={link.appId} size="xs" />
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
  const [previewImage, setPreviewImage] = useState<PreviewImage | null>(null);
  const accentStrip = chapter.appId ? getAppColorIdentity(chapter.appId).strip : '#C8B28B';

  useEffect(() => {
    if (!previewImage) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setPreviewImage(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [previewImage]);

  useEffect(() => {
    setPreviewImage(null);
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

  const renderHeroBadge = () => {
    if (chapter.heroLogo === 'pulsar') {
      return (
        <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-[var(--craft-ink-border)] bg-[#0f172a] shadow-[2px_2px_0_rgba(0,0,0,0.4)]">
          <PulsarLogo size={34} pulse="idle" />
        </div>
      );
    }
    if (chapter.appId) {
      return (
        <div className="flex h-12 w-12 shrink-0 items-center justify-center">
          <HelpAppIcon appId={chapter.appId} size="sm" />
        </div>
      );
    }
    if (chapter.id === 'live-radio') {
      return (
        <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-[var(--craft-ink-border)] bg-[#1e293b] shadow-[2px_2px_0_rgba(0,0,0,0.4)]">
          <Radio size={26} className="text-[#F59E0B]" />
        </div>
      );
    }
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-[var(--craft-ink-border)] bg-[#3B2F20] shadow-[2px_2px_0_rgba(0,0,0,0.4)]">
        <Sparkles size={24} className="text-[#E5D7BA]" />
      </div>
    );
  };

  return (
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
      <header
        style={{ borderLeftColor: accentStrip }}
        className="neu-inset-sm flex items-center gap-3.5 border-l-4 px-3.5 py-3"
      >
        {renderHeroBadge()}
        <div className="min-w-0">
          <h1 className="font-pixel text-[14px] font-bold tracking-wide text-[var(--craft-text)]">
            {chapter.title}
          </h1>
          <p className="mt-0.5 font-mono-tech text-[11.5px] text-[var(--craft-text-muted)]">
            {chapter.subtitle}
          </p>
        </div>
      </header>

      <div className="space-y-5">
        {chapter.sections.map((section) => {
          const sectionAccent = section.appId ? getAppColorIdentity(section.appId).strip : null;
          return (
            <section
              key={section.id}
              data-help-section={section.id}
              className="space-y-2.5 scroll-mt-4"
            >
              <div
                style={{ borderBottomColor: sectionAccent ?? '#C8B28B' }}
                className="flex items-center gap-2 border-b-2 pb-1.5"
              >
                {section.appId && <HelpAppIcon appId={section.appId} size="xs" />}
                <h2 className="font-pixel text-[11.5px] font-bold text-[var(--craft-text)]">
                  {section.title}
                </h2>
              </div>
              <div className="space-y-2.5">
                {section.blocks.map((block, idx) =>
                  renderBlock(block, `${section.id}-b-${idx}`, onOpenApp, setPreviewImage)
                )}
              </div>
            </section>
          );
        })}
      </div>

      {previewImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewImage.alt}
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/82 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="relative flex max-h-[92vh] max-w-[94vw] flex-col overflow-hidden border-2 border-[#9C8A68] bg-[#0f172a] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#1a1814] px-3 py-2">
              <span className="truncate font-mono-tech text-[11px] font-semibold text-[#E5D7BA]">
                {previewImage.caption ?? previewImage.alt}
              </span>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                aria-label="Close preview"
                className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center border border-[#9C8A68]/60 bg-[#2a251c] text-[#E5D7BA] hover:bg-[#3b3326]"
              >
                <X size={14} />
              </button>
            </div>
            <div className="overflow-auto p-2">
              <img
                src={previewImage.src}
                alt={previewImage.alt}
                className="max-h-[80vh] w-auto max-w-full object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
