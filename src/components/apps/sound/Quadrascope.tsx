import { memo, useEffect, useRef } from 'react';
import { proTrackerEngine } from '../../../lib/tracker/proTrackerEngine';
import { TRACKER_CHANNELS } from '../../../lib/tracker/types';

interface QuadrascopeProps {
  muted: boolean[];
  solo: boolean[];
  isPlaying: boolean;
  onToggleMute: (ch: number) => void;
  onToggleSolo: (ch: number) => void;
}

/**
 * Authentic ProTracker 4-channel Quadrascope.
 * Renders real per-channel AudioAnalyser waveforms directly on canvas via rAF
 * with zero React re-renders per frame. Clicking a scope toggles channel mute.
 */
export const Quadrascope = memo(function Quadrascope({
  muted,
  solo,
  isPlaying,
  onToggleMute,
  onToggleSolo,
}: QuadrascopeProps) {
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([null, null, null, null]);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const soloRef = useRef(solo);
  soloRef.current = solo;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  useEffect(() => {
    const sampleBuf = new Uint8Array(128);
    let rafId = 0;

    let screenBg = '#05070B';
    let traceColor = '#F6D854';
    let baselineColor = 'rgba(255,255,255,0.12)';
    let mutedTraceColor = 'rgba(148,163,184,0.32)';

    const syncThemeColors = () => {
      const el = containerRef.current;
      if (!el) return;
      const cs = window.getComputedStyle(el);
      screenBg = cs.getPropertyValue('--craft-bay-screen-bg').trim() || '#05070B';
      traceColor = cs.getPropertyValue('--craft-bay-screen-trace').trim() || '#F6D854';
      const grid = cs.getPropertyValue('--craft-bay-screen-grid').trim();
      baselineColor = grid ? `${grid}29` : 'rgba(255,255,255,0.12)';
      const txt = cs.getPropertyValue('--craft-bay-screen-text').trim();
      mutedTraceColor = txt ? `${txt}40` : 'rgba(148,163,184,0.32)';
    };

    syncThemeColors();
    const themeRoot = containerRef.current?.closest('[data-theme]') ?? document.documentElement;
    const observer = new MutationObserver(syncThemeColors);
    observer.observe(themeRoot, { attributes: true, attributeFilter: ['data-theme'] });

    const draw = () => {
      const anySolo = soloRef.current.some(Boolean);
      for (let ch = 0; ch < TRACKER_CHANNELS; ch += 1) {
        const canvas = canvasRefs.current[ch];
        if (!canvas) continue;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;

        const w = canvas.width;
        const h = canvas.height;
        const midY = h / 2;
        const audible = anySolo
          ? soloRef.current[ch] && !mutedRef.current[ch]
          : !mutedRef.current[ch];

        // Recessed scope background matched to active theme CRT palette
        ctx.fillStyle = screenBg;
        ctx.fillRect(0, 0, w, h);

        // Subtle center baseline
        ctx.fillStyle = baselineColor;
        ctx.fillRect(0, Math.floor(midY), w, 1);

        const analyser = proTrackerEngine.getChannelAnalyser(ch);
        if (analyser && audible) {
          analyser.getByteTimeDomainData(sampleBuf);
        }

        // Theme-matched phosphor waveform (dimmed if muted)
        ctx.strokeStyle = audible ? traceColor : mutedTraceColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        const stepX = w / (sampleBuf.length - 1);
        for (let i = 0; i < sampleBuf.length; i += 1) {
          const x = i * stepX;
          let v = 0;
          if (analyser && audible) {
            v = (sampleBuf[i] - 128) / 128;
          }
          // Subtle gain boost for clear ProTracker bounce
          const y = Math.max(2, Math.min(h - 2, midY + v * (h * 0.9)));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        borderColor: 'var(--craft-ink-border)',
        backgroundColor: 'var(--craft-bay-screen-bg)',
        boxShadow: 'inset 2px 2px 0 rgba(0,0,0,0.72), inset -1px -1px 0 var(--craft-bevel-hi)',
      }}
      className="flex min-h-0 flex-1 flex-col border-2 p-1.5"
    >
      <div className="mb-1 flex items-center justify-between px-0.5 font-pixel text-[9.5px] tracking-wider text-[var(--craft-bay-screen-text)]">
        <span>QUADRASCOPE</span>
        <span
          style={{ color: 'color-mix(in srgb, var(--craft-bay-screen-text) 58%, transparent)' }}
          className="font-tracker-mono text-[9px]"
        >
          CLICK = MUTE · RIGHT-CLICK = SOLO
        </span>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-4 gap-1">
        {Array.from({ length: TRACKER_CHANNELS }, (_, ch) => {
          const isMuted = muted[ch];
          const isSolo = solo[ch];
          const panLabel = ch === 0 || ch === 3 ? 'L' : 'R';
          return (
            <button
              key={ch}
              type="button"
              onClick={() => onToggleMute(ch)}
              onContextMenu={(e) => {
                e.preventDefault();
                onToggleSolo(ch);
              }}
              title={`CH${ch + 1} (${panLabel}) — Click to ${isMuted ? 'unmute' : 'mute'}, Right-click to toggle solo`}
              style={
                !isMuted && !isSolo
                  ? { borderColor: 'color-mix(in srgb, var(--craft-bay-screen-grid) 28%, transparent)' }
                  : undefined
              }
              className={`group relative flex min-h-0 flex-col overflow-hidden border cursor-pointer ${
                isMuted
                  ? 'border-rose-500/70'
                  : isSolo
                    ? 'border-[var(--craft-bay-screen-trace)]'
                    : 'hover:brightness-115'
              }`}
            >
              <canvas
                ref={(el) => {
                  canvasRefs.current[ch] = el;
                }}
                width={140}
                height={52}
                className="h-full w-full block"
              />
              <span
                style={
                  !isMuted && !isSolo
                    ? { color: 'color-mix(in srgb, var(--craft-bay-screen-text) 72%, transparent)' }
                    : isSolo && !isMuted
                      ? { color: 'var(--craft-bay-screen-trace)' }
                      : undefined
                }
                className={`pointer-events-none absolute top-0.5 left-1 font-tracker-mono text-[9px] font-bold leading-none ${
                  isMuted ? 'text-rose-400' : ''
                }`}
              >
                {ch + 1}
              </span>
              <span
                style={{ color: 'color-mix(in srgb, var(--craft-bay-screen-text) 52%, transparent)' }}
                className="pointer-events-none absolute top-0.5 right-1 font-tracker-mono text-[8.5px] leading-none"
              >
                {isMuted ? 'OFF' : isSolo ? 'SOLO' : panLabel}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
});
