import { useState } from 'react';
import { Check, Code2, Copy } from 'lucide-react';
import { parseBbsRichSegments } from '../../../lib/bbs';

interface BbsRichBodyProps {
  text: string;
  compact?: boolean;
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
        <span className="inline-flex items-center gap-1 font-pixel text-[7.5px] uppercase tracking-wider text-[#93C5FD]">
          <Code2 size={10} />
          <span>{lang || 'CODE'}</span>
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 border border-white/20 bg-white/5 px-1.5 py-0.5 font-mono-tech text-[9px] text-[#E6EDF5] hover:bg-white/15 cursor-pointer"
        >
          {copied ? <Check size={9} className="text-[#4ADE80]" /> : <Copy size={9} />}
          <span>{copied ? 'COPIED' : 'COPY'}</span>
        </button>
      </div>
      <pre className="craft-scroll overflow-x-auto p-2.5 font-mono-tech text-[11px] leading-relaxed text-[#E6EDF5]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

/**
 * Renders BBS post/reply bodies safely as React text nodes with framed
 * monospace ```code``` blocks and one-click Copy buttons.
 */
export function BbsRichBody({ text, compact = false }: BbsRichBodyProps) {
  const segments = parseBbsRichSegments(text);
  const textSize = compact ? 'text-[11.5px]' : 'text-[12px]';

  return (
    <div className={`space-y-1.5 font-mono-tech ${textSize} leading-relaxed text-[var(--craft-text)]`}>
      {segments.map((seg, idx) =>
        seg.type === 'code' ? (
          <BbsCodeBlock key={idx} code={seg.content} lang={seg.lang} />
        ) : (
          <p key={idx} className="whitespace-pre-wrap break-words">
            {seg.content}
          </p>
        )
      )}
    </div>
  );
}

interface BbsCodeInsertButtonProps {
  onInsert: (snippet: string) => void;
  disabled?: boolean;
}

export function BbsCodeInsertButton({ onInsert, disabled }: BbsCodeInsertButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onInsert('\n```\n// paste your snippet here\n```\n')}
      title="Insert a fenced code block (```)"
      className="neu-btn inline-flex items-center gap-1 px-2 py-0.5 font-pixel text-[8px] font-bold text-[var(--craft-text-muted)] hover:text-[var(--craft-accent)] disabled:opacity-50 cursor-pointer"
    >
      <Code2 size={10} />
      <span>CODE</span>
    </button>
  );
}
