import { memo } from 'react';

interface CassetteDeckProps {
  title: string;
  isPlaying: boolean;
  progress: number; // 0..1 across song order
  ledFilter: boolean;
  editMode: boolean;
  activePatternHex: string;
  activeOrderHex: string;
}

function ReelWheel({
  spinning,
  tapeRadius,
  spinDurationClass,
}: {
  spinning: boolean;
  tapeRadius: number;
  spinDurationClass: string;
}) {
  return (
    <div className="relative flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full">
      {/* Wound magnetic tape pack */}
      <div
        className="rounded-full border border-black/80 bg-[#171316]"
        style={{
          width: `${Math.round(tapeRadius)}px`,
          height: `${Math.round(tapeRadius)}px`,
          boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.06), 0 0 0 1px rgba(0,0,0,0.65)',
        }}
      />
      {/* Spinning toothed hub */}
      <svg
        viewBox="0 0 24 24"
        width={20}
        height={20}
        aria-hidden="true"
        className={`pointer-events-none absolute ${spinning ? spinDurationClass : ''}`}
      >
        <circle
          cx="12"
          cy="12"
          r="9.5"
          fill="var(--craft-surface)"
          stroke="var(--craft-ink-border)"
          strokeWidth="1.5"
        />
        <circle
          cx="12"
          cy="12"
          r="4.5"
          fill="var(--craft-bay-screen-bg)"
          stroke="var(--craft-ink-border)"
          strokeWidth="1"
        />
        {/* 6 sprocket teeth */}
        <rect x="11" y="2.8" width="2" height="3.2" fill="var(--craft-ink-border)" />
        <rect x="11" y="18" width="2" height="3.2" fill="var(--craft-ink-border)" />
        <rect x="3.5" y="7" width="3" height="2" fill="var(--craft-ink-border)" transform="rotate(30 5 8)" />
        <rect x="17.5" y="15" width="3" height="2" fill="var(--craft-ink-border)" transform="rotate(30 19 16)" />
        <rect x="17.5" y="7" width="3" height="2" fill="var(--craft-ink-border)" transform="rotate(-30 19 8)" />
        <rect x="3.5" y="15" width="3" height="2" fill="var(--craft-ink-border)" transform="rotate(-30 5 16)" />
        {/* Marker notch so rotation reads immediately */}
        <rect x="11" y="3.8" width="2" height="2.8" fill="var(--craft-bay-screen-trace)" />
      </svg>
    </div>
  );
}

/**
 * Authentic retro C-60 cassette bay placed beside the 4-channel Quadrascope.
 * Keeps a true compact-cassette aspect ratio (~1.6:1) at any window width.
 */
export const CassetteDeck = memo(function CassetteDeck({
  title,
  isPlaying,
  progress,
  ledFilter,
  editMode,
  activePatternHex,
  activeOrderHex,
}: CassetteDeckProps) {
  const leftTape = 36;
  const rightTape = 36;
  const labelText = (title || 'PULSAR MOD').trim().slice(0, 16).toUpperCase();

  return (
    <div
      style={{
        borderColor: 'var(--craft-ink-border)',
        backgroundColor: 'var(--craft-bay-screen-bg)',
        boxShadow: 'inset 2px 2px 0 rgba(0,0,0,0.75), inset -1px -1px 0 var(--craft-bevel-hi)',
      }}
      className="hidden h-full shrink-0 items-center justify-center gap-2 overflow-hidden border-2 px-2 py-1.5 sm:flex"
    >
      {/* Left micro speaker grille (visible on wide windows) */}
      <div
        aria-hidden="true"
        className="hidden h-[98px] w-[18px] shrink-0 rounded-[2px] border border-[var(--craft-ink-border)] xl:block"
        style={{
          backgroundColor: 'var(--craft-elevated)',
          backgroundImage: 'radial-gradient(var(--craft-ink-border) 1.15px, transparent 1.15px)',
          backgroundSize: '4px 4px',
          backgroundPosition: '1px 1px',
          boxShadow: 'inset 1px 1px 0 var(--craft-bevel-hi), inset -1px -1px 0 var(--craft-bevel-lo)',
        }}
      />

      {/* True-proportion Compact Cassette shell (~164×102px, ~1.6:1) */}
      <div
        className="relative flex h-[104px] w-[164px] shrink-0 flex-col justify-between overflow-hidden rounded-[4px] border-2 border-[var(--craft-ink-border)] px-2 pt-2 pb-1.5"
        style={{
          backgroundColor: 'var(--craft-topbar)',
          boxShadow:
            'inset 1.5px 1.5px 0 var(--craft-bevel-hi), inset -1.5px -1.5px 0 var(--craft-bevel-lo), 0 2px 6px rgba(0,0,0,0.45)',
        }}
      >
        {/* 4 tiny corner screw heads */}
        <span
          aria-hidden="true"
          className="absolute top-[3px] left-[3px] h-[4px] w-[4px] rounded-full border border-black/70 bg-[var(--craft-inset-bg)]"
        />
        <span
          aria-hidden="true"
          className="absolute top-[3px] right-[3px] h-[4px] w-[4px] rounded-full border border-black/70 bg-[var(--craft-inset-bg)]"
        />
        <span
          aria-hidden="true"
          className="absolute bottom-[3px] left-[3px] h-[4px] w-[4px] rounded-full border border-black/70 bg-[var(--craft-inset-bg)]"
        />
        <span
          aria-hidden="true"
          className="absolute right-[3px] bottom-[3px] h-[4px] w-[4px] rounded-full border border-black/70 bg-[var(--craft-inset-bg)]"
        />

        {/* Printed cassette label strip */}
        <div
          className="flex flex-col gap-[1px] rounded-[2px] border border-[var(--craft-ink-border)] px-1.5 py-[2px]"
          style={{ backgroundColor: 'var(--craft-bay-screen-bg)' }}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="truncate font-pixel text-[7.5px] font-bold tracking-wider text-[var(--craft-bay-screen-trace)]">
              {labelText}
            </span>
            <span
              className="inline-block h-[6px] w-[6px] shrink-0 rounded-full border border-black/70"
              style={{
                backgroundColor: editMode
                  ? 'var(--craft-danger)'
                  : isPlaying
                    ? 'var(--craft-bay-screen-trace)'
                    : 'var(--craft-bevel-lo)',
                boxShadow: editMode
                  ? '0 0 5px var(--craft-danger)'
                  : isPlaying
                    ? '0 0 5px var(--craft-bay-screen-trace)'
                    : 'none',
              }}
              title={editMode ? 'REC armed' : isPlaying ? 'Tape running' : 'Tape stopped'}
            />
          </div>
          <div className="flex items-center justify-between font-tracker-mono text-[6.5px] font-bold leading-none opacity-80">
            <span style={{ color: 'var(--craft-bay-screen-text)' }}>
              {isPlaying ? 'PLAYING' : 'C-60 CHROME'}
            </span>
            <span
              className="tabular-nums"
              style={{
                color: ledFilter ? 'var(--craft-danger)' : 'var(--craft-bay-screen-grid)',
              }}
            >
              {ledFilter ? 'LED · ' : ''}
              {activeOrderHex}:{activePatternHex}
            </span>
          </div>
        </div>

        {/* Translucent reel window */}
        <div
          className="relative flex h-[48px] items-center justify-between overflow-hidden rounded-[3px] border border-[var(--craft-ink-border)] px-3"
          style={{
            backgroundColor: 'rgba(6, 9, 15, 0.92)',
            boxShadow: 'inset 1px 1px 0 rgba(0,0,0,0.85)',
          }}
        >
          {/* Subtle glass reflection band */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[10px] bg-white/[0.04]"
          />
          <ReelWheel
            spinning={isPlaying}
            tapeRadius={leftTape}
            spinDurationClass="animate-[spin_2.2s_linear_infinite]"
          />
          {/* Center tape bridge window */}
          <div
            className="z-10 flex h-[18px] w-[26px] items-center justify-center rounded-[2px] border border-white/15 bg-black/50"
            aria-hidden="true"
          >
            <div className="h-[1px] w-[16px] bg-white/30" />
          </div>
          <ReelWheel
            spinning={isPlaying}
            tapeRadius={rightTape}
            spinDurationClass="animate-[spin_2.2s_linear_infinite]"
          />
        </div>

        {/* Bottom angled tape-head guide trapezoid */}
        <div className="mx-auto flex h-[14px] w-[108px] items-center justify-between border-t border-x border-[var(--craft-ink-border)] bg-[var(--craft-inset-bg)] px-2.5 [clip-path:polygon(8%_0%,92%_0%,100%_100%,0%_100%)]">
          <span className="h-[4px] w-[4px] rounded-full border border-black/70 bg-[var(--craft-bay-screen-bg)]" />
          <span className="font-tracker-mono text-[6.5px] font-bold tracking-widest text-[var(--craft-text-muted)]">
            {ledFilter ? 'LED ON' : 'HIFI'}
          </span>
          <span className="h-[4px] w-[4px] rounded-full border border-black/70 bg-[var(--craft-bay-screen-bg)]" />
        </div>
      </div>

      {/* Right micro speaker grille (visible on wide windows) */}
      <div
        aria-hidden="true"
        className="hidden h-[98px] w-[18px] shrink-0 rounded-[2px] border border-[var(--craft-ink-border)] xl:block"
        style={{
          backgroundColor: 'var(--craft-elevated)',
          backgroundImage: 'radial-gradient(var(--craft-ink-border) 1.15px, transparent 1.15px)',
          backgroundSize: '4px 4px',
          backgroundPosition: '1px 1px',
          boxShadow: 'inset 1px 1px 0 var(--craft-bevel-hi), inset -1px -1px 0 var(--craft-bevel-lo)',
        }}
      />
    </div>
  );
});
