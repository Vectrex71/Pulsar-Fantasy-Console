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
    <div className="relative flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full">
      {/* Wound magnetic tape pack */}
      <div
        className="rounded-full border border-black/70 bg-[#18161a]"
        style={{
          width: `${tapeRadius}px`,
          height: `${tapeRadius}px`,
          boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.06)',
        }}
      />
      {/* Spinning toothed hub */}
      <svg
        viewBox="0 0 24 24"
        width={18}
        height={18}
        aria-hidden="true"
        className={`pointer-events-none absolute ${spinning ? spinDurationClass : ''}`}
      >
        <circle cx="12" cy="12" r="9.5" fill="var(--craft-surface)" stroke="var(--craft-ink-border)" strokeWidth="1.5" />
        <circle cx="12" cy="12" r="4.5" fill="var(--craft-bay-screen-bg)" stroke="var(--craft-ink-border)" strokeWidth="1" />
        {/* 6 sprocket teeth */}
        <rect x="11" y="2.8" width="2" height="3.2" fill="var(--craft-ink-border)" />
        <rect x="11" y="18" width="2" height="3.2" fill="var(--craft-ink-border)" />
        <rect x="3.5" y="7" width="3" height="2" fill="var(--craft-ink-border)" transform="rotate(30 5 8)" />
        <rect x="17.5" y="15" width="3" height="2" fill="var(--craft-ink-border)" transform="rotate(30 19 16)" />
        <rect x="17.5" y="7" width="3" height="2" fill="var(--craft-ink-border)" transform="rotate(-30 19 8)" />
        <rect x="3.5" y="15" width="3" height="2" fill="var(--craft-ink-border)" transform="rotate(-30 5 16)" />
        {/* Marker notch so rotation reads immediately */}
        <rect x="11.2" y="4.2" width="1.6" height="2.4" fill="var(--craft-bay-screen-trace)" />
      </svg>
    </div>
  );
}

/**
 * Compact retro cassette transport bay + decorative perforated speaker grille
 * designed to sit beside the compact ProTracker icon keypad.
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
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const leftTape = Math.round(32 - clamped * 10);
  const rightTape = Math.round(22 + clamped * 10);
  const labelText = (title || 'PULSAR16 MOD').trim().slice(0, 16).toUpperCase();

  return (
    <div
      style={{
        borderColor: 'var(--craft-ink-border)',
        backgroundColor: 'var(--craft-bay-screen-bg)',
        boxShadow: 'inset 2px 2px 0 rgba(0,0,0,0.75), inset -1px -1px 0 var(--craft-bevel-hi)',
      }}
      className="hidden h-[59px] min-w-0 flex-1 items-center gap-2 overflow-hidden border-2 px-2 py-1 sm:flex"
    >
      {/* Left micro speaker grille (visible on wider deck) */}
      <div
        aria-hidden="true"
        className="hidden h-[43px] w-[28px] shrink-0 rounded-[2px] border border-[var(--craft-ink-border)] lg:block"
        style={{
          backgroundColor: 'var(--craft-elevated)',
          backgroundImage: 'radial-gradient(var(--craft-ink-border) 1.15px, transparent 1.15px)',
          backgroundSize: '4px 4px',
          backgroundPosition: '1px 1px',
          boxShadow: 'inset 1px 1px 0 var(--craft-bevel-hi), inset -1px -1px 0 var(--craft-bevel-lo)',
        }}
      />

      {/* Cassette shell */}
      <div
        className="relative flex h-[46px] min-w-0 flex-1 flex-col justify-between overflow-hidden rounded-[2px] border border-[var(--craft-ink-border)] px-2 py-[3px]"
        style={{
          backgroundColor: 'var(--craft-topbar)',
          boxShadow: 'inset 1px 1px 0 var(--craft-bevel-hi), inset -1px -1px 0 var(--craft-bevel-lo)',
        }}
      >
        {/* Top label strip */}
        <div className="flex items-center justify-between gap-1.5 border border-[var(--craft-ink-border)] bg-[var(--craft-bay-screen-bg)] px-1.5 py-[1px]">
          <span className="truncate font-pixel text-[8px] font-bold tracking-wider text-[var(--craft-bay-screen-trace)]">
            {labelText}
          </span>
          <div className="flex shrink-0 items-center gap-1.5 font-tracker-mono text-[8px] font-bold leading-none">
            <span
              className="inline-block h-[6px] w-[6px] rounded-full border border-black/60"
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
            <span
              style={{ color: 'color-mix(in srgb, var(--craft-bay-screen-text) 78%, transparent)' }}
              className="tabular-nums"
            >
              {activeOrderHex}:{activePatternHex}
            </span>
          </div>
        </div>

        {/* Translucent reel window */}
        <div
          className="relative mt-[2px] flex h-[27px] items-center justify-between overflow-hidden rounded-[2px] border border-[var(--craft-ink-border)] px-3"
          style={{
            backgroundColor: 'rgba(6, 9, 15, 0.88)',
            boxShadow: 'inset 1px 1px 0 rgba(0,0,0,0.8)',
          }}
        >
          {/* Running magnetic tape guide line */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-2 bottom-[2px] left-2 h-[2px] opacity-65"
            style={{ backgroundColor: '#2f292b' }}
          />
          <ReelWheel
            spinning={isPlaying}
            tapeRadius={leftTape}
            spinDurationClass="animate-[spin_2.2s_linear_infinite]"
          />
          {/* Center tape bridge / playhead readout */}
          <div className="z-10 flex flex-col items-center justify-center px-1 text-center">
            <span className="font-pixel text-[7.5px] font-bold tracking-widest text-[var(--craft-bay-screen-text)] opacity-85">
              {isPlaying ? 'PLAY' : 'C-60'}
            </span>
            <span
              style={{
                color: ledFilter
                  ? 'var(--craft-danger)'
                  : 'color-mix(in srgb, var(--craft-bay-screen-grid) 85%, transparent)',
              }}
              className="font-tracker-mono text-[7px] font-bold leading-none"
            >
              {ledFilter ? 'LED ON' : 'HIFI'}
            </span>
          </div>
          <ReelWheel
            spinning={isPlaying}
            tapeRadius={rightTape}
            spinDurationClass="animate-[spin_2.2s_linear_infinite]"
          />
        </div>
      </div>

      {/* Right micro speaker grille (visible on wider deck) */}
      <div
        aria-hidden="true"
        className="hidden h-[43px] w-[28px] shrink-0 rounded-[2px] border border-[var(--craft-ink-border)] lg:block"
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
