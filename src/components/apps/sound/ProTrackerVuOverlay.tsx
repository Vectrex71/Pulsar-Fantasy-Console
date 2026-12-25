import { memo, useEffect, useRef } from 'react';
import { proTrackerEngine } from '../../../lib/tracker/proTrackerEngine';
import { TRACKER_CHANNELS } from '../../../lib/tracker/types';

interface ProTrackerVuOverlayProps {
  muted: boolean[];
  solo: boolean[];
}

/**
 * Classic Amiga ProTracker vertical green -> yellow -> red segmented LED VU bars
 * anchored directly above the centered playhead row in each of the 4 channels.
 * Driven purely via requestAnimationFrame against the 4 real AnalyserNodes so there
 * are zero React re-renders per animation frame.
 */
export const ProTrackerVuOverlay = memo(function ProTrackerVuOverlay({
  muted,
  solo,
}: ProTrackerVuOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const soloRef = useRef(solo);
  soloRef.current = solo;

  useEffect(() => {
    const sampleBuf = new Uint8Array(128);
    const smoothLevels = [0, 0, 0, 0];
    let rafId = 0;

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const targetW = Math.max(1, Math.round(rect.width * dpr));
        const targetH = Math.max(1, Math.round(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const w = rect.width;
          const h = rect.height;
          ctx.clearRect(0, 0, w, h);

          // Align with grid-cols-[36px_repeat(4,minmax(0,1fr))] + px-1
          const gutterW = 36 + 4;
          const innerW = Math.max(4, w - gutterW - 4);
          const colGap = 4;
          const colW = (innerW - colGap * (TRACKER_CHANNELS - 1)) / TRACKER_CHANNELS;
          const anySolo = soloRef.current.some(Boolean);

          const maxBarH = Math.max(24, h - 6);
          const segH = 3;
          const segGap = 1;
          const segStep = segH + segGap;
          const totalSegs = Math.max(6, Math.floor(maxBarH / segStep));

          for (let ch = 0; ch < TRACKER_CHANNELS; ch += 1) {
            const audible = anySolo
              ? soloRef.current[ch] && !mutedRef.current[ch]
              : !mutedRef.current[ch];
            const analyser = proTrackerEngine.getChannelAnalyser(ch);
            let peak = 0;
            if (analyser && audible) {
              analyser.getByteTimeDomainData(sampleBuf);
              for (let i = 0; i < sampleBuf.length; i += 1) {
                const amp = Math.abs(sampleBuf[i] - 128) / 128;
                if (amp > peak) peak = amp;
              }
              // Gentle curve so quiet Amiga samples read vibrantly
              peak = Math.min(1, Math.pow(peak * 1.45, 0.78));
            }
            // Instant attack, smooth ProTracker-like gravity decay
            if (peak >= smoothLevels[ch]) {
              smoothLevels[ch] = peak;
            } else {
              smoothLevels[ch] = Math.max(0, smoothLevels[ch] * 0.86 - 0.008);
            }

            const level = smoothLevels[ch];
            if (level < 0.02) continue;

            const litSegs = Math.min(totalSegs, Math.ceil(level * totalSegs));
            const barW = Math.min(28, Math.max(14, colW * 0.19));
            const colX = gutterW + ch * (colW + colGap);
            const barX = Math.round(colX + (colW - barW) / 2);

            // Subtle dark housing strip behind lit portion for crisp readability over scrolling notes
            const totalBarH = litSegs * segStep;
            ctx.fillStyle = 'rgba(2, 4, 8, 0.72)';
            ctx.fillRect(barX - 2, h - totalBarH - 2, barW + 4, totalBarH + 2);

            for (let s = 0; s < litSegs; s += 1) {
              const frac = s / Math.max(1, totalSegs - 1);
              let color = '#22D644'; // vivid Amiga green
              if (frac > 0.78) {
                color = '#F43F3F'; // top peak red
              } else if (frac > 0.56) {
                color = '#FACC15'; // warm yellow-amber
              } else if (frac > 0.42) {
                color = '#A3E635'; // lime transition
              }
              const segY = h - (s + 1) * segStep + segGap;
              ctx.fillStyle = color;
              ctx.fillRect(barX, segY, barW, segH);
            }
          }
        }
      }
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 z-20 block w-full"
      style={{ height: '100%' }}
    />
  );
});
