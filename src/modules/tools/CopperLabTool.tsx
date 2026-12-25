import { useState } from 'react';
import { getEhbColor } from '../../lib/ehbPalette';
import { soundEngine } from '../../lib/soundEngine';

export interface CopperLabToolProps {
  copperStops: number[];
  onApplyCopperStops: (stops: number[]) => void;
}

const PRESETS: { label: string; stops: number[] }[] = [
  { label: 'Deep Ocean', stops: [1, 10, 9, 27, 1 + 32] },
  { label: 'Sunset Copper', stops: [11, 13, 3, 4, 5] },
  { label: 'Emerald Night', stops: [0, 24 + 32, 24, 7, 8 + 32] },
  { label: 'Shadow Chrome', stops: [19, 18, 17, 18 + 32, 19 + 32] },
];

export default function CopperLabTool({ copperStops, onApplyCopperStops }: CopperLabToolProps) {
  const [localCopper, setLocalCopper] = useState<number[]>(copperStops);

  return (
    <div className="space-y-3">
      <p className="text-xs text-[var(--craft-text-muted)]">
        Design classic retro Copper sky bands and push them straight to PULSAR 16 Stage.
      </p>

      <div className="neu-inset overflow-hidden rounded-lg p-1">
        {localCopper.map((idx, band) => (
          <div
            key={band}
            style={{ backgroundColor: getEhbColor(idx).hex }}
            className="flex h-7 items-center justify-between px-2.5 font-mono-tech text-[10px] font-bold text-white"
          >
            <span>
              BAND 0{band + 1} · #{idx}
            </span>
            <button
              type="button"
              onClick={() => {
                const next = [...localCopper];
                next[band] = (next[band] + 1) % 32;
                setLocalCopper(next);
              }}
              className="rounded bg-black/30 px-1.5 py-0.5 text-[10px] hover:bg-black/50 cursor-pointer"
            >
              Cycle Color
            </button>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setLocalCopper(p.stops)}
              className="neu-btn px-2 py-1 text-[11px] font-medium cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            onApplyCopperStops(localCopper);
            soundEngine.playSfx('powerup');
          }}
          className="rounded-lg bg-[var(--craft-accent)] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
        >
          Apply to Stage
        </button>
      </div>
    </div>
  );
}
