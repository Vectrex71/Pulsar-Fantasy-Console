import { useState } from 'react';
import { Blocks, Check, Code2, Copy, ChevronDown, ChevronRight } from 'lucide-react';
import { parseBbsRichSegments } from '../../../lib/bbs';
import {
  PULSAR_BLOCK_SNIPPET_LANG,
  formatBlockSnippetText,
  parseBlockSnippet,
  type PulsarBlockSnippetPayload,
} from '../blocks/blockSnippetCodec';

interface BbsRichBodyProps {
  text: string;
  compact?: boolean;
  onInsertBlockSnippet?: (snippet: PulsarBlockSnippetPayload) => void;
}

function BbsBlockSnippetCard({
  snippet,
  rawCode,
  onInsertBlockSnippet,
}: {
  snippet: PulsarBlockSnippetPayload;
  rawCode: string;
  onInsertBlockSnippet?: (snippet: PulsarBlockSnippetPayload) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const handleCopy = () => {
    const fenced = formatBlockSnippetText(snippet);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(fenced).catch(() => undefined);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="my-2 overflow-hidden rounded-lg border border-sky-500/45 bg-[#0F1726] text-[#E6EDF5]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-500/25 bg-[#162338] px-2.5 py-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <Blocks size={12} className="shrink-0 text-sky-400" />
          <span className="font-tracker-mono text-[10px] font-bold uppercase tracking-wider text-sky-300">
            Block Snippet
          </span>
          {snippet.title && (
            <span className="truncate font-tracker-mono text-[10px] font-semibold text-white">
              · {snippet.title}
            </span>
          )}
          <span className="shrink-0 rounded border border-emerald-500/45 bg-emerald-500/15 px-1.5 py-0.5 font-tracker-mono text-[9px] font-bold text-emerald-300">
            {snippet.blockCount} block{snippet.blockCount === 1 ? '' : 's'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded border border-white/20 bg-white/5 px-2 py-0.5 font-tracker-mono text-[9.5px] font-bold text-[#E6EDF5] hover:bg-white/15 cursor-pointer"
          >
            {copied ? <Check size={10} className="text-emerald-400" /> : <Copy size={10} />}
            <span>{copied ? 'COPIED' : 'COPY'}</span>
          </button>
          {onInsertBlockSnippet && (
            <button
              type="button"
              onClick={() => onInsertBlockSnippet(snippet)}
              className="inline-flex items-center gap-1 rounded border border-sky-400/60 bg-sky-500/25 px-2 py-0.5 font-tracker-mono text-[9.5px] font-bold text-sky-100 hover:bg-sky-500/40 cursor-pointer"
            >
              <Blocks size={10} />
              <span>INSERT IN BLOCKS</span>
            </button>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between px-2.5 py-1 text-left font-tracker-mono text-[9.5px] text-slate-300 hover:bg-white/5 cursor-pointer"
      >
        <span className="inline-flex items-center gap-1">
          {expanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
          <span>
            {snippet.stacks.length} stack{snippet.stacks.length === 1 ? '' : 's'} · click to{' '}
            {expanded ? 'hide' : 'inspect'} raw snippet
          </span>
        </span>
        <span className="text-sky-300/80">Ready for Blocks</span>
      </button>

      {expanded && (
        <pre className="craft-scroll max-h-40 overflow-auto border-t border-white/10 bg-[#0B101A] p-2.5 font-tracker-mono text-[10px] leading-relaxed text-slate-300">
          <code>{rawCode}</code>
        </pre>
      )}
    </div>
  );
}

function BbsCodeBlock({ code, lang }: { code: string; lang: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(code).catch(() => undefined);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="my-1.5 overflow-hidden border border-[var(--craft-ink-border)] bg-[#0F141D] text-[#E6EDF5]">
      <div className="flex items-center justify-between border-b border-white/15 bg-[#192130] px-2.5 py-1">
        <span className="inline-flex items-center gap-1 font-tracker-mono text-[9.5px] font-bold uppercase tracking-wider text-[#93C5FD]">
          <Code2 size={10} />
          <span>{lang || 'CODE'}</span>
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 border border-white/20 bg-white/5 px-1.5 py-0.5 font-tracker-mono text-[9px] font-bold text-[#E6EDF5] hover:bg-white/15 cursor-pointer"
        >
          {copied ? <Check size={9} className="text-[#4ADE80]" /> : <Copy size={9} />}
          <span>{copied ? 'COPIED' : 'COPY'}</span>
        </button>
      </div>
      <pre className="craft-scroll overflow-x-auto p-2.5 font-tracker-mono text-[11px] leading-relaxed text-[#E6EDF5]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

/**
 * Renders BBS post/reply bodies safely as React text nodes with framed
 * monospace ```code``` blocks and interactive ```pulsar-blocks``` cards
 * that insert real blocks straight into the PULSAR Blocks Editor.
 */
export function BbsRichBody({ text, compact = false, onInsertBlockSnippet }: BbsRichBodyProps) {
  const segments = parseBbsRichSegments(text);
  const textSize = compact ? 'text-[11.5px]' : 'text-[12px]';

  return (
    <div className={`space-y-1.5 font-mono-tech ${textSize} leading-relaxed text-[var(--craft-text)]`}>
      {segments.map((seg, idx) => {
        if (seg.type === 'code') {
          const parsedSnippet =
            seg.lang === PULSAR_BLOCK_SNIPPET_LANG || seg.content.includes('"pulsar-blocks"')
              ? parseBlockSnippet(seg.content)
              : null;
          if (parsedSnippet) {
            return (
              <BbsBlockSnippetCard
                key={idx}
                snippet={parsedSnippet}
                rawCode={seg.content}
                onInsertBlockSnippet={onInsertBlockSnippet}
              />
            );
          }
          return <BbsCodeBlock key={idx} code={seg.content} lang={seg.lang} />;
        }
        return (
          <p key={idx} className="whitespace-pre-wrap break-words">
            {seg.content}
          </p>
        );
      })}
    </div>
  );
}

interface BbsCodeInsertButtonProps {
  onInsert: (snippet: string) => void;
  disabled?: boolean;
}

export function BbsCodeInsertButton({ onInsert, disabled }: BbsCodeInsertButtonProps) {
  return (
    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        disabled={disabled}
        onClick={() =>
          onInsert(
            `\n\`\`\`${PULSAR_BLOCK_SNIPPET_LANG}\n// Paste copied block snippet from Blocks Editor here\n\`\`\`\n`
          )
        }
        title="Insert a PULSAR Block Snippet frame (copy blocks in Blocks Editor → Paste here)"
        className="neu-btn inline-flex items-center gap-1 px-2 py-0.5 font-tracker-mono text-[9px] font-bold text-sky-400 hover:text-sky-300 disabled:opacity-50 cursor-pointer"
      >
        <Blocks size={10} />
        <span>BLOCKS</span>
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onInsert('\n```\n// paste your snippet here\n```\n')}
        title="Insert a fenced code block (```)"
        className="neu-btn inline-flex items-center gap-1 px-2 py-0.5 font-tracker-mono text-[9px] font-bold text-[var(--craft-text-muted)] hover:text-[var(--craft-accent)] disabled:opacity-50 cursor-pointer"
      >
        <Code2 size={10} />
        <span>CODE</span>
      </button>
    </div>
  );
}
