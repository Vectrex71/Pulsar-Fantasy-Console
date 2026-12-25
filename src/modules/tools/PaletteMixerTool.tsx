import { useState } from 'react';
import { EHB_PALETTE, getEhbColor, getHalfbriteIndex } from '../../lib/ehbPalette';
import { soundEngine } from '../../lib/soundEngine';

export interface PaletteMixerToolProps {
  onSendColorToPaint: (colorIndex: number) => void;
}

export default function PaletteMixerTool({ onSendColorToPaint }: PaletteMixerToolProps) {
  const [colorA, setColorA] = useState(9);
  const [colorB, setColorB] = useState(13);

  const a = getEhbColor(colorA);
  const b = getEhbColor(colorB);
  const mixR = Math.round((a.r + b.r) / 2);
  const mixG = Math.round((a.g + b.g) / 2);
  const mixB = Math.round((a.b + b.b) / 2);

  let closest = EHB_PALETTE[0];
  let bestDist = Infinity;
  for (const c of EHB_PALETTE) {
    const d = (c.r - mixR) ** 2 + (c.g - mixG) ** 2 + (c.b - mixB) ** 2;
    if (d < bestDist) {
      bestDist = d;
      closest = c;
    }
  }

  const halfClosest = getEhbColor(getHalfbriteIndex(closest.index));

  return (
    <div className="space-y-3">
      <p className="text-xs text-[var(--craft-text-muted)]">
        Pick two EHB master colors to find their closest 64-color blend and 50% Halfbrite shadow.
      </p>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="neu-inset-sm space-y-1.5 p-2.5">
          <p className="text-[11px] font-semibold">Color A · {a.name}</p>
          <div className="grid grid-cols-8 gap-1">
            {EHB_PALETTE.slice(0, 16).map((c) => (
              <button
                key={c.index}
                type="button"
                onClick={() => setColorA(c.index)}
                style={{ backgroundColor: c.hex }}
                className={`aspect-square rounded-[3px] cursor-pointer ${
                  colorA === c.index ? 'ring-2 ring-[var(--craft-accent)]' : ''
                }`}
              />
            ))}
          </div>
        </div>

        <div className="neu-inset-sm space-y-1.5 p-2.5">
          <p className="text-[11px] font-semibold">Color B · {b.name}</p>
          <div className="grid grid-cols-8 gap-1">
            {EHB_PALETTE.slice(0, 16).map((c) => (
              <button
                key={c.index}
                type="button"
                onClick={() => setColorB(c.index)}
                style={{ backgroundColor: c.hex }}
                className={`aspect-square rounded-[3px] cursor-pointer ${
                  colorB === c.index ? 'ring-2 ring-[var(--craft-accent)]' : ''
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="neu-inset-sm flex items-center justify-between gap-3 p-3">
        <div className="flex items-center gap-2.5">
          <div
            style={{ backgroundColor: closest.hex }}
            className="h-10 w-10 rounded-lg border border-white/50"
          />
          <div
            style={{ backgroundColor: halfClosest.hex }}
            className="h-10 w-10 rounded-lg border border-white/50"
          />
          <div>
            <p className="text-xs font-bold">{closest.name}</p>
            <p className="font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
              #{closest.index} {closest.hex} → EHB #{halfClosest.index} {halfClosest.hex}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            onSendColorToPaint(closest.index);
            soundEngine.playSfx('coin');
          }}
          className="rounded-lg bg-[var(--craft-accent)] px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
        >
          Use in Paint
        </button>
      </div>
    </div>
  );
}
