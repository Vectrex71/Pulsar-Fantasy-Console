import { memo, useEffect, useRef, useState } from 'react';
import {
  PixelPlayIcon,
  PixelTrashIcon,
  PixelUploadIcon,
} from '../../os/PixelChromeIcons';
import type { TrackerSample } from '../../../lib/tracker/types';
import { proTrackerEngine } from '../../../lib/tracker/proTrackerEngine';
import { pcm8ToAudioBuffer } from '../../../lib/tracker/audioDecoder';

interface SampleInspectorProps {
  samples: TrackerSample[];
  activeSlot: number; // 1..31
  previewOctave: number;
  onSelectSlot: (slot: number) => void;
  onUpdateSample: (slot: number, updater: (prev: TrackerSample) => TrackerSample) => void;
  onUploadFile: (file: File) => void;
  onClearSlot: (slot: number) => void;
}

export const SampleInspector = memo(function SampleInspector({
  samples,
  activeSlot,
  previewOctave,
  onSelectSlot,
  onUpdateSample,
  onUploadFile,
  onClearSlot,
}: SampleInspectorProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [themeNonce, setThemeNonce] = useState(0);
  const current = samples[activeSlot - 1];

  // Re-render waveform canvas whenever the OS theme changes
  useEffect(() => {
    const root = canvasRef.current?.closest('[data-theme]') ?? document.documentElement;
    const observer = new MutationObserver(() => setThemeNonce((n) => n + 1));
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  // Draw crisp theme-matched waveform preview with loop overlay
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const styles = getComputedStyle(canvas);
    const bgColor = styles.getPropertyValue('--craft-bay-screen-bg').trim() || '#0f1826';
    const traceColor = styles.getPropertyValue('--craft-bay-screen-trace').trim() || '#38bdf8';
    const gridColor = styles.getPropertyValue('--craft-bay-screen-grid').trim() || '#38bdf8';
    const fillColor = styles.getPropertyValue('--craft-bay-screen-fill').trim() || 'rgba(56,189,248,0.2)';
    const textColor = styles.getPropertyValue('--craft-bay-screen-text').trim() || '#bae6fd';

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, w, h);

    // Subtle center line
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (!current?.pcm8 || current.pcm8.length === 0) {
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = textColor;
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('EMPTY SLOT', w / 2, h / 2 + 4);
      ctx.globalAlpha = 1;
      return;
    }

    const pcm = current.pcm8;
    if (current.loopEnabled && current.loopLength > 2) {
      const lx = (current.loopStart / pcm.length) * w;
      const lw = Math.max(2, (current.loopLength / pcm.length) * w);
      ctx.fillStyle = fillColor;
      ctx.fillRect(lx, 0, lw, h);
      ctx.strokeStyle = gridColor;
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, h);
      ctx.moveTo(lx + lw, 0);
      ctx.lineTo(lx + lw, h);
      ctx.stroke();
    }

    ctx.strokeStyle = traceColor;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    const step = pcm.length / w;
    for (let x = 0; x < w; x += 1) {
      const start = Math.floor(x * step);
      const end = Math.max(start + 1, Math.floor((x + 1) * step));
      let min = 127;
      let max = -128;
      for (let i = start; i < end && i < pcm.length; i += 1) {
        if (pcm[i] < min) min = pcm[i];
        if (pcm[i] > max) max = pcm[i];
      }
      const y1 = h / 2 - (max / 128) * (h * 0.44);
      const y2 = h / 2 - (min / 128) * (h * 0.44);
      ctx.moveTo(x + 0.5, y1);
      ctx.lineTo(x + 0.5, y2 === y1 ? y1 + 1 : y2);
    }
    ctx.stroke();
  }, [current, themeNonce]);

  const applyPcmTransform = (transform: (pcm: Int8Array) => Int8Array) => {
    if (!current?.pcm8 || current.pcm8.length === 0) return;
    const nextPcm = transform(new Int8Array(current.pcm8));
    const audioCtx = proTrackerEngine.ensureContext();
    const rate = current.buffer?.sampleRate ?? 16574;
    const nextBuf = pcm8ToAudioBuffer(audioCtx, nextPcm, rate);
    onUpdateSample(activeSlot, (prev) => ({
      ...prev,
      pcm8: nextPcm,
      buffer: nextBuf,
      length: nextPcm.length,
    }));
  };

  const handleNormalize = () =>
    applyPcmTransform((pcm) => {
      let peak = 1;
      for (let i = 0; i < pcm.length; i += 1) {
        const a = Math.abs(pcm[i]);
        if (a > peak) peak = a;
      }
      const scale = 126 / peak;
      for (let i = 0; i < pcm.length; i += 1) {
        pcm[i] = Math.max(-128, Math.min(127, Math.round(pcm[i] * scale)));
      }
      return pcm;
    });

  const handleReverse = () =>
    applyPcmTransform((pcm) => {
      pcm.reverse();
      return pcm;
    });

  const handleCrunch = () =>
    applyPcmTransform((pcm) => {
      for (let i = 0; i < pcm.length; i += 1) {
        pcm[i] = Math.round(pcm[i] / 12) * 12;
      }
      return pcm;
    });

  const slotHex = activeSlot.toString(16).toUpperCase().padStart(2, '0');

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {/* Local upload button */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".wav,.aiff,.aif,.iff,.8svx,.mp3,.ogg,audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadFile(f);
          e.target.value = '';
        }}
      />
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        title="Import an audio sample from DH0: (your computer)"
        className="flex h-7 shrink-0 items-center justify-center gap-1.5 border-2 border-[var(--craft-ink-border)] bg-[var(--craft-elevated)] font-tracker-mono text-[10px] font-bold text-[var(--craft-text)] shadow-[inset_1px_1px_0_var(--craft-bevel-hi),inset_-1px_-1px_0_var(--craft-bevel-lo)] transition-colors hover:brightness-110 active:translate-x-[1px] active:translate-y-[1px] cursor-pointer"
      >
        <PixelUploadIcon size={10} />
        <span>Import Sample (.WAV / .AIFF / .IFF)</span>
      </button>

      {/* 31-slot compact grid (1..1F) */}
      <div className="grid max-h-[170px] shrink-0 grid-cols-4 gap-1 overflow-y-auto pr-0.5">
        {samples.slice(0, 31).map((s) => {
          const isSelected = s.index === activeSlot;
          const hex = s.index.toString(16).toUpperCase().padStart(2, '0');
          const hasData = Boolean(s.buffer && s.length > 0);
          return (
            <button
              key={s.index}
              type="button"
              onClick={() => onSelectSlot(s.index)}
              style={
                isSelected
                  ? {
                      borderColor: 'var(--craft-accent-bright)',
                      backgroundColor: 'var(--craft-bay-screen-bg)',
                      color: 'var(--craft-bay-screen-text)',
                    }
                  : undefined
              }
              className={`flex flex-col items-start border px-1.5 py-1 text-left cursor-pointer transition-colors ${
                isSelected
                  ? ''
                  : hasData
                    ? 'border-[var(--craft-ink-border)] bg-[var(--craft-elevated)] text-[var(--craft-text)] hover:border-[var(--craft-accent-bright)]'
                    : 'border-[var(--craft-divider)] bg-[var(--craft-inset-bg)] text-[var(--craft-text-muted)] opacity-75 hover:opacity-100'
              }`}
              title={`#${hex} ${s.name || 'Empty'}`}
            >
              <div className="flex w-full items-center justify-between">
                <span className="font-mono-tech text-[8px] font-bold">{hex}</span>
                {hasData && (
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: 'var(--craft-accent-bright)' }}
                  />
                )}
              </div>
              <span className="w-full truncate font-mono-tech text-[8px]">
                {s.name || 'Empty'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Sample Inspector */}
      {current && (
        <div
          style={{
            backgroundColor: 'var(--craft-bay-screen-bg)',
            color: 'var(--craft-bay-screen-text)',
            boxShadow: 'inset 2px 2px 0 rgba(0, 0, 0, 0.65)',
          }}
          className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto border-2 border-[var(--craft-ink-border)] p-2"
        >
          <div className="flex items-center gap-1.5">
            <span
              style={{
                borderColor: 'var(--craft-bay-screen-grid)',
                backgroundColor: 'var(--craft-bay-screen-fill)',
                color: 'var(--craft-bay-screen-text)',
              }}
              className="shrink-0 border px-1.5 py-0.5 font-mono-tech text-[9px] font-bold"
            >
              #{slotHex}
            </span>
            <input
              type="text"
              value={current.name}
              maxLength={22}
              placeholder="Sample name..."
              onChange={(e) =>
                onUpdateSample(activeSlot, (prev) => ({ ...prev, name: e.target.value }))
              }
              style={{
                borderColor: 'rgba(255,255,255,0.16)',
                color: 'var(--craft-bay-screen-text)',
              }}
              className="h-6 min-w-0 flex-1 border bg-black/30 px-1.5 font-mono-tech text-[10px] outline-none"
            />
            <button
              type="button"
              onClick={() =>
                proTrackerEngine.previewSample(
                  current,
                  Math.max(1, Math.min(36, previewOctave * 12 + 1)),
                  (activeSlot - 1) % 4
                )
              }
              disabled={!current.buffer}
              style={{
                backgroundColor: 'var(--craft-accent)',
                color: '#FFFFFF',
                borderColor: 'var(--craft-bay-screen-grid)',
              }}
              className="flex h-6 items-center gap-1 border px-2 font-pixel text-[8px] font-bold cursor-pointer disabled:opacity-40"
            >
              <PixelPlayIcon size={9} />
            </button>
            <button
              type="button"
              onClick={() => onClearSlot(activeSlot)}
              disabled={!current.buffer}
              title="Clear slot"
              className="flex h-6 w-6 items-center justify-center border border-white/15 bg-white/5 opacity-80 hover:opacity-100 hover:text-rose-400 cursor-pointer disabled:opacity-35"
            >
              <PixelTrashIcon size={10} />
            </button>
          </div>

          <canvas
            ref={canvasRef}
            width={240}
            height={56}
            style={{ borderColor: 'rgba(255,255,255,0.14)' }}
            className="h-[56px] w-full border"
          />

          {/* Quick transforms */}
          <div className="grid grid-cols-3 gap-1">
            {(['Normalize', 'Reverse', '8-Bit'] as const).map((label) => (
              <button
                key={label}
                type="button"
                onClick={
                  label === 'Normalize'
                    ? handleNormalize
                    : label === 'Reverse'
                      ? handleReverse
                      : handleCrunch
                }
                disabled={!current.pcm8}
                style={{
                  borderColor: 'rgba(255,255,255,0.16)',
                  color:
                    label === '8-Bit'
                      ? 'var(--craft-bay-screen-grid)'
                      : 'var(--craft-bay-screen-trace)',
                }}
                className="border bg-white/5 py-1 font-mono-tech text-[9px] font-semibold transition-colors hover:bg-white/12 cursor-pointer disabled:opacity-40"
              >
                {label}
              </button>
            ))}
          </div>

          {/* Volume / Panning / Finetune / Loop */}
          <div className="flex flex-col gap-1.5 font-mono-tech text-[9px]">
            <label className="flex flex-col gap-0.5">
              <span className="flex justify-between opacity-80">
                <span>VOLUME</span>
                <span style={{ color: 'var(--craft-bay-screen-trace)' }}>
                  {current.volume} / 64
                </span>
              </span>
              <input
                type="range"
                min={0}
                max={64}
                value={current.volume}
                onChange={(e) =>
                  onUpdateSample(activeSlot, (prev) => ({
                    ...prev,
                    volume: Number(e.target.value),
                  }))
                }
                style={{ accentColor: 'var(--craft-bay-screen-trace)' }}
                className="cursor-pointer"
              />
            </label>

            <label className="flex flex-col gap-0.5">
              <span className="flex justify-between opacity-80">
                <span>PANNING</span>
                <span style={{ color: 'var(--craft-bay-screen-trace)' }}>
                  {current.panning === 0
                    ? 'Center'
                    : current.panning < 0
                      ? `L ${Math.round(-current.panning * 100)}%`
                      : `R ${Math.round(current.panning * 100)}%`}
                </span>
              </span>
              <input
                type="range"
                min={-100}
                max={100}
                value={Math.round(current.panning * 100)}
                onChange={(e) =>
                  onUpdateSample(activeSlot, (prev) => ({
                    ...prev,
                    panning: Number(e.target.value) / 100,
                  }))
                }
                style={{ accentColor: 'var(--craft-bay-screen-trace)' }}
                className="cursor-pointer"
              />
            </label>

            <label className="flex flex-col gap-0.5">
              <span className="flex justify-between opacity-80">
                <span>FINETUNE</span>
                <span style={{ color: 'var(--craft-bay-screen-grid)' }}>
                  {current.finetune > 0 ? `+${current.finetune}` : current.finetune}
                </span>
              </span>
              <input
                type="range"
                min={-8}
                max={7}
                value={current.finetune}
                onChange={(e) =>
                  onUpdateSample(activeSlot, (prev) => ({
                    ...prev,
                    finetune: Number(e.target.value),
                  }))
                }
                style={{ accentColor: 'var(--craft-bay-screen-grid)' }}
                className="cursor-pointer"
              />
            </label>

            <div className="flex items-center justify-between pt-0.5">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={current.loopEnabled}
                  onChange={(e) =>
                    onUpdateSample(activeSlot, (prev) => ({
                      ...prev,
                      loopEnabled: e.target.checked,
                      loopLength:
                        e.target.checked && prev.loopLength <= 2
                          ? Math.max(2, prev.length - prev.loopStart)
                          : prev.loopLength,
                    }))
                  }
                  style={{ accentColor: 'var(--craft-bay-screen-grid)' }}
                />
                <span>LOOP</span>
              </label>
              <span className="opacity-55">
                {current.length.toLocaleString()} bytes
              </span>
            </div>

            {current.loopEnabled && (
              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex flex-col gap-0.5">
                  <span className="text-[8px] opacity-60">START</span>
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, current.length - 2)}
                    value={current.loopStart}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(current.length - 2, Number(e.target.value) || 0));
                      onUpdateSample(activeSlot, (prev) => ({
                        ...prev,
                        loopStart: val,
                        loopLength: Math.min(prev.loopLength, Math.max(2, prev.length - val)),
                      }));
                    }}
                    style={{
                      borderColor: 'rgba(255,255,255,0.16)',
                      color: 'var(--craft-bay-screen-text)',
                    }}
                    className="h-6 border bg-black/30 px-1.5 text-[10px] outline-none"
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  <span className="text-[8px] opacity-60">LENGTH</span>
                  <input
                    type="number"
                    min={2}
                    max={Math.max(2, current.length - current.loopStart)}
                    value={current.loopLength}
                    onChange={(e) => {
                      const val = Math.max(
                        2,
                        Math.min(current.length - current.loopStart, Number(e.target.value) || 2)
                      );
                      onUpdateSample(activeSlot, (prev) => ({
                        ...prev,
                        loopLength: val,
                      }));
                    }}
                    style={{
                      borderColor: 'rgba(255,255,255,0.16)',
                      color: 'var(--craft-bay-screen-text)',
                    }}
                    className="h-6 border bg-black/30 px-1.5 text-[10px] outline-none"
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
});
