import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square } from 'lucide-react';
import { getEhbColor, getHalfbriteIndex } from '../../lib/ehbPalette';
import { deserializePaintLayers } from '../../lib/layerCodec';
import {
  decodeTrackerStepFreq,
  patternRowsToCharGrid,
  patternRowsToGrid,
} from '../../lib/projectAssets';
import { soundEngine } from '../../lib/soundEngine';
import { isModMusicAsset, modDataUrlToArrayBuffer } from '../../lib/tracker/modAssetUtils';
import { parseMODFile } from '../../lib/tracker/modCodec';
import { proTrackerEngine } from '../../lib/tracker/proTrackerEngine';
import {
  blitBufferToImageData,
  compositeLayersToBuffer,
} from '../apps/paint/paintEngine';
import {
  DEFAULT_FONT_H,
  DEFAULT_FONT_W,
  measureBitmapText,
  renderBitmapTextToCanvas,
} from '../../lib/bitmapFont';
import type { ProjectAsset, ProjectAssetWaveform } from '../../types/craft';

function BitmapFontThumb({ asset }: { asset: ProjectAsset }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sample = (asset.fontText || asset.name || 'Aa 01').slice(0, 14);
  const gw = asset.fontGlyphW ?? DEFAULT_FONT_W;
  const gh = asset.fontGlyphH ?? DEFAULT_FONT_H;
  const idx = asset.fontColorIndex ?? 9;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const scale = 2;
    const metrics = measureBitmapText(sample, {
      glyphW: gw,
      glyphH: gh,
      scale,
      letterSpacing: 1,
    });
    canvas.width = Math.max(48, metrics.width + 8);
    canvas.height = Math.max(20, metrics.height + 6);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    renderBitmapTextToCanvas(ctx, sample, 4, 3, {
      glyphs: asset.fontGlyphs,
      glyphW: gw,
      glyphH: gh,
      scale,
      letterSpacing: 1,
      colorIndex: idx,
      shadow: asset.fontShadow ?? true,
    });
  }, [asset.fontGlyphs, asset.fontShadow, sample, gw, gh, idx]);

  return (
    <canvas
      ref={canvasRef}
      className="max-h-[34px] max-w-full object-contain [image-rendering:pixelated]"
    />
  );
}

interface PixelThumbProps {
  asset: ProjectAsset;
  sizeVariant: 'card' | 'tile' | 'compact';
}

function PixelThumb({ asset, sizeVariant }: PixelThumbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hovered, setHovered] = useState(false);
  const [frameIdx, setFrameIdx] = useState(0);

  const w = asset.width ?? (asset.kind === 'backdrop' ? 640 : 16);
  const h = asset.height ?? (asset.kind === 'backdrop' ? 360 : 16);

  const frameCount = asset.kind === 'sprite' && asset.frames ? asset.frames.length : 0;
  const isAnimatedSprite = frameCount > 1;
  const fps = Math.max(1, Math.min(24, asset.animFps ?? 8));

  // Animate multi-frame sprites cleanly when hovered
  useEffect(() => {
    if (!hovered || !isAnimatedSprite || sizeVariant === 'compact') {
      setFrameIdx(0);
      return;
    }
    const timer = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % frameCount);
    }, Math.round(1000 / fps));
    return () => window.clearInterval(timer);
  }, [hovered, isAnimatedSprite, frameCount, fps, sizeVariant]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const activeLayers =
      isAnimatedSprite && asset.frames?.[frameIdx]
        ? asset.frames[frameIdx]
        : asset.layers;
    const layers = deserializePaintLayers(activeLayers, w, h);
    const flat = compositeLayersToBuffer(layers, w, h);

    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(w, h);
    blitBufferToImageData(flat, img);
    ctx.putImageData(img, 0, 0);
  }, [asset.layers, asset.frames, frameIdx, isAnimatedSprite, w, h]);

  const heightClass =
    sizeVariant === 'card'
      ? 'h-20 w-full'
      : sizeVariant === 'tile'
        ? 'h-[62px] w-full'
        : 'h-7 w-7 shrink-0';

  const isBackdrop = asset.kind === 'backdrop';
  const isTile = asset.kind === 'tile';

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`relative flex items-center justify-center overflow-hidden rounded-md border border-[var(--craft-divider)] ${heightClass}`}
      style={{
        backgroundImage: isBackdrop
          ? undefined
          : 'linear-gradient(45deg, #2A2238 25%, transparent 25%), linear-gradient(-45deg, #2A2238 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #2A2238 75%), linear-gradient(-45deg, transparent 75%, #2A2238 75%)',
        backgroundSize: sizeVariant === 'compact' ? '6px 6px' : '10px 10px',
        backgroundPosition:
          sizeVariant === 'compact'
            ? '0 0, 0 3px, 3px -3px, -3px 0px'
            : '0 0, 0 5px, 5px -5px, -5px 0px',
        backgroundColor: '#181E2B',
      }}
    >
      <canvas
        ref={canvasRef}
        style={{ imageRendering: 'pixelated' }}
        className={
          isBackdrop
            ? 'h-full w-full object-cover'
            : sizeVariant === 'compact'
              ? 'h-6 w-6 object-contain'
              : isTile
                ? 'h-full w-full p-1 object-contain'
                : sizeVariant === 'tile'
                  ? 'max-h-[54px] max-w-[54px] h-full w-auto object-contain'
                  : 'max-h-[68px] max-w-[68px] h-full w-auto object-contain'
        }
      />
      {sizeVariant !== 'compact' && (
        <span className="pointer-events-none absolute bottom-1 right-1 rounded bg-[#0F1420]/80 px-1 py-[1px] font-mono-tech text-[7.5px] font-bold leading-none text-slate-200">
          {isAnimatedSprite ? `${frameCount}F` : `${w}×${h}`}
        </span>
      )}
    </div>
  );
}

/** Generate a stylized SVG waveform polyline for SFX thumbnails. */
function buildSfxWavePoints(kind?: string): string {
  const k = (kind ?? 'jump').toLowerCase();
  const pts: string[] = [];
  const count = 24;
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const x = Math.round((t * 88 + 2) * 10) / 10;
    let amp = 0;
    if (k.includes('explo') || k.includes('boom') || k.includes('hit')) {
      const env = Math.max(0, 1 - t * 0.92);
      amp = Math.sin(i * 2.7) * env * 13 * (i % 2 === 0 ? 1 : 0.65);
    } else if (k.includes('laser') || k.includes('zap') || k.includes('shoot')) {
      const freq = 18 - t * 12;
      amp = Math.sin(t * freq * Math.PI) * (1 - t * 0.45) * 12;
    } else if (k.includes('coin') || k.includes('pickup') || k.includes('chime')) {
      const env = t < 0.25 ? 1 : Math.max(0.15, 1 - (t - 0.25) * 1.1);
      amp = (t < 0.35 ? Math.sin(t * 28) : Math.sin(t * 42)) * env * 11;
    } else if (k.includes('power') || k.includes('up')) {
      const env = Math.sin(t * Math.PI);
      amp = Math.sin(t * (10 + t * 22)) * env * 12;
    } else if (k.includes('bounce') || k.includes('boing')) {
      amp = Math.sin(t * 18) * Math.pow(1 - t, 0.7) * 13;
    } else {
      // jump / default rising chirp
      const env = Math.sin(Math.min(1, t * 1.15) * Math.PI);
      amp = Math.sin(t * (8 + t * 16)) * env * 12;
    }
    const y = Math.round((16 - amp) * 10) / 10;
    pts.push(`${x},${y}`);
  }
  return pts.join(' ');
}

/** Generate an accurate SVG waveform trace for raw oscillator/sample thumbnails. */
function buildSampleWavePoints(waveform: ProjectAssetWaveform): string {
  const pts: string[] = [];
  const count = 28;
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const x = Math.round((t * 88 + 2) * 10) / 10;
    const phase = (t * 2.5) % 1;
    let val = 0;
    if (waveform === 'square') {
      val = phase < 0.5 ? 1 : -1;
    } else if (waveform === 'triangle') {
      val = phase < 0.25 ? phase * 4 : phase < 0.75 ? 2 - phase * 4 : phase * 4 - 4;
    } else if (waveform === 'sawtooth') {
      val = phase * 2 - 1;
    } else {
      // Deterministic pseudo-noise so the mini-trace never flickers on re-render
      val = Math.sin(i * 12.9898) * 43758.5453;
      val = (val - Math.floor(val)) * 2 - 1;
    }
    const y = Math.round((16 - val * 10.5) * 10) / 10;
    pts.push(`${x},${y}`);
  }
  return pts.join(' ');
}

interface AssetPreviewThumbProps {
  asset: ProjectAsset;
  sizeVariant?: 'card' | 'tile' | 'compact';
  interactiveAudio?: boolean;
}

export function AssetPreviewThumb({
  asset,
  sizeVariant = 'tile',
  interactiveAudio = true,
}: AssetPreviewThumbProps) {
  const [isPlayingMusic, setIsPlayingMusic] = useState(false);
  const [sfxPulse, setSfxPulse] = useState(false);
  const [musicStep, setMusicStep] = useState(0);
  const [modLevels, setModLevels] = useState<[number, number, number, number]>([0, 0, 0, 0]);

  const isMod = isModMusicAsset(asset);
  const sfxWavePoints = useMemo(
    () => (asset.kind === 'sfx' ? buildSfxWavePoints(asset.sfxKind) : ''),
    [asset.kind, asset.sfxKind]
  );
  const sampleWavePoints = useMemo(
    () =>
      asset.kind === 'sample'
        ? buildSampleWavePoints(asset.sampleWaveform ?? 'square')
        : '',
    [asset.kind, asset.sampleWaveform]
  );

  useEffect(() => {
    if (!sfxPulse) return;
    const t = window.setTimeout(() => setSfxPulse(false), 380);
    return () => window.clearTimeout(t);
  }, [sfxPulse]);

  useEffect(() => {
    if (!isPlayingMusic || !isMod) {
      setModLevels([0, 0, 0, 0]);
      return;
    }
    const sampleBuf = new Uint8Array(256);
    const smooth: [number, number, number, number] = [0, 0, 0, 0];
    let lastLit: [number, number, number, number] = [-1, -1, -1, -1];
    let rafId = 0;

    const tick = () => {
      const nextLit: [number, number, number, number] = [0, 0, 0, 0];
      let changed = false;

      for (let ch = 0; ch < 4; ch += 1) {
        const analyser = proTrackerEngine.getChannelAnalyser(ch);
        let raw = 0;
        if (analyser) {
          if (analyser.fftSize !== sampleBuf.length) {
            const tmp = new Uint8Array(analyser.fftSize);
            analyser.getByteTimeDomainData(tmp);
            let sumSq = 0;
            for (let i = 0; i < tmp.length; i += 1) {
              const v = (tmp[i] - 128) / 128;
              sumSq += v * v;
            }
            const rms = Math.sqrt(sumSq / tmp.length);
            raw = rms > 0.002 ? Math.min(1, Math.pow(rms * 5.2, 0.72)) : 0;
          } else {
            analyser.getByteTimeDomainData(sampleBuf);
            let sumSq = 0;
            for (let i = 0; i < sampleBuf.length; i += 1) {
              const v = (sampleBuf[i] - 128) / 128;
              sumSq += v * v;
            }
            const rms = Math.sqrt(sumSq / sampleBuf.length);
            raw = rms > 0.002 ? Math.min(1, Math.pow(rms * 5.2, 0.72)) : 0;
          }
        }
        const prev = smooth[ch];
        const next = raw > prev ? prev * 0.35 + raw * 0.65 : prev * 0.86;
        smooth[ch] = next;
        const bars = next > 0.04 ? Math.max(1, Math.min(6, Math.round(next * 6))) : 0;
        nextLit[ch] = bars;
        if (bars !== lastLit[ch]) changed = true;
      }

      if (changed) {
        lastLit = nextLit;
        setModLevels(nextLit);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isPlayingMusic, isMod]);

  useEffect(() => {
    if (!isPlayingMusic || asset.kind !== 'music') return;
    if (isMod && asset.audioDataUrl) {
      const buf = modDataUrlToArrayBuffer(asset.audioDataUrl);
      if (!buf) {
        setIsPlayingMusic(false);
        return;
      }
      try {
        const ctx = proTrackerEngine.ensureContext();
        const song = parseMODFile(ctx, buf);
        proTrackerEngine.setSongLoop(true);
        proTrackerEngine.start(song, 0, 0);
      } catch {
        setIsPlayingMusic(false);
        return;
      }
      return () => {
        proTrackerEngine.stop();
      };
    }
    const charGrid = patternRowsToCharGrid(asset.patternRows);
    const bpm = asset.bpm ?? 124;
    const msPerStep = (60 / bpm / 4) * 1000;
    const timer = window.setInterval(() => {
      setMusicStep((prev) => {
        const next = (prev + 1) % 16;
        for (let chIdx = 0; chIdx < 4; chIdx += 1) {
          const chChar = charGrid[chIdx]?.[next] ?? '0';
          if (chChar !== '0') {
            soundEngine.playTrackerNote(chIdx, decodeTrackerStepFreq(chChar, chIdx, next), 0.11);
          }
        }
        return next;
      });
    }, msPerStep);
    return () => window.clearInterval(timer);
  }, [isPlayingMusic, asset.kind, asset.patternRows, asset.bpm, asset.audioDataUrl, isMod]);

  if (asset.kind === 'sprite' || asset.kind === 'tile' || asset.kind === 'backdrop') {
    if (asset.imageDataUrl) {
      return (
        <div
          className={`${
            sizeVariant === 'compact' ? 'h-7 w-7 shrink-0 rounded' : 'h-12 w-full rounded'
          } overflow-hidden border border-[var(--craft-divider)] bg-black/30`}
        >
          <img
            src={asset.imageDataUrl}
            alt={asset.name}
            className="h-full w-full object-cover"
          />
        </div>
      );
    }
    return <PixelThumb asset={asset} sizeVariant={sizeVariant} />;
  }

  if (sizeVariant === 'compact') {
    const tagMap: Record<string, { label: string; cls: string }> = {
      sfx: { label: 'SFX', cls: 'bg-[#2A1812] text-[#FF8C42]' },
      music: { label: isMod ? 'MOD' : 'MUS', cls: 'bg-[#12202B] text-cyan-300' },
      font: { label: 'FNT', cls: 'bg-[#141726] text-amber-300' },
      code: { label: 'BLK', cls: 'bg-[#141C2B] text-violet-300' },
      sample: { label: 'SMP', cls: 'bg-[#122226] text-emerald-300' },
      text: { label: 'TXT', cls: 'bg-[#24231F] text-slate-200' },
    };
    const meta = tagMap[asset.kind] ?? tagMap.text;
    return (
      <div
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[var(--craft-divider)] font-mono-tech text-[8px] font-bold ${meta.cls}`}
      >
        {meta.label}
      </div>
    );
  }

  const boxHeight = sizeVariant === 'card' ? 'h-20' : 'h-[62px]';

  if (asset.kind === 'sfx') {
    return (
      <div
        className={`relative flex ${boxHeight} w-full flex-col justify-between rounded-md border p-1.5 transition-colors ${
          sfxPulse
            ? 'border-[#FF8C42] bg-[#2B1911]'
            : 'border-[var(--craft-divider)] bg-[#141923]'
        }`}
      >
        <div className="flex flex-1 items-center justify-center overflow-hidden">
          {asset.audioDataUrl && (
            <span className="pointer-events-none absolute right-1 top-1 rounded-[3px] border border-amber-500/40 bg-amber-500/20 px-1 py-[1px] font-mono-tech text-[7.5px] font-bold text-amber-300">
              WAV
            </span>
          )}
          <svg viewBox="0 0 92 32" className="h-full w-full" aria-hidden="true">
            <line x1="0" y1="16" x2="92" y2="16" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
            <polyline
              fill="none"
              stroke={sfxPulse ? '#FFD08A' : '#FF8C42'}
              strokeWidth="2"
              strokeLinecap="square"
              strokeLinejoin="miter"
              points={sfxWavePoints}
            />
          </svg>
        </div>
        <div className="flex items-center justify-between">
          <span className="truncate font-mono-tech text-[8px] font-bold uppercase tracking-wider text-orange-300/85">
            {asset.sfxKind || 'SFX'}
          </span>
          {interactiveAudio && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSfxPulse(true);
                if (asset.audioDataUrl && soundEngine.playAudioDataUrl(asset.audioDataUrl, asset.name)) {
                  return;
                }
                if (asset.sfxParams) {
                  soundEngine.playSfxParams(asset.sfxParams, asset.name);
                  return;
                }
                soundEngine.playGameSfx(asset.sfxKind ?? 'jump');
              }}
              title="Play SFX"
              aria-label="Play SFX"
              className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded bg-[#D95D11] text-white hover:bg-[#F06E1E] active:scale-95 transition-all cursor-pointer"
            >
              <Play size={8} fill="currentColor" className="ml-[1px]" />
            </button>
          )}
        </div>
      </div>
    );
  }

  if (asset.kind === 'music') {
    const grid = patternRowsToGrid(asset.patternRows);
    return (
      <div
        className={`relative flex ${boxHeight} w-full flex-col justify-between rounded-md border border-[var(--craft-divider)] bg-[#131A26] p-1.5`}
      >
        {isMod ? (
          <div className="grid flex-1 grid-cols-4 items-end gap-1.5 px-1 pb-1 pt-0.5">
            {([0, 1, 2, 3] as const).map((ch) => {
              const idleLevels = [2, 4, 3, 1];
              const litCount = isPlayingMusic ? modLevels[ch] : idleLevels[ch];
              return (
                <div key={ch} className="flex flex-col-reverse gap-[2px]">
                  {([0, 1, 2, 3, 4, 5] as const).map((seg) => {
                    const isLit = seg < litCount;
                    const colorClass = !isLit
                      ? 'bg-white/10'
                      : isPlayingMusic
                        ? seg === 5
                          ? 'bg-amber-300'
                          : seg >= 3
                            ? 'bg-emerald-300'
                            : 'bg-cyan-400'
                        : 'bg-cyan-500/45';
                    return (
                      <span
                        key={seg}
                        className={`h-[3.5px] w-full rounded-[1px] transition-colors duration-75 ${colorClass}`}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col gap-[2px]">
            {grid.map((row, rIdx) => (
              <div key={rIdx} className="grid grid-cols-16 gap-[1.5px]">
                {row.map((on, sIdx) => (
                  <span
                    key={sIdx}
                    className={`h-1.5 rounded-[1px] ${
                      on
                        ? isPlayingMusic && musicStep === sIdx
                          ? 'bg-amber-300'
                          : 'bg-emerald-400'
                        : 'bg-white/10'
                    }`}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between">
          <span
            className={`font-mono-tech text-[8px] font-bold tracking-wider ${
              isMod ? 'text-slate-400' : 'text-emerald-300'
            }`}
          >
            {isMod ? '.MOD' : `${asset.bpm ?? 124} BPM`}
          </span>
          {interactiveAudio && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsPlayingMusic((v) => !v);
              }}
              title={isPlayingMusic ? 'Stop' : 'Play'}
              aria-label={isPlayingMusic ? 'Stop preview' : 'Play preview'}
              className={`flex h-[18px] w-[18px] items-center justify-center rounded cursor-pointer transition-colors ${
                isPlayingMusic
                  ? 'bg-rose-500 text-white hover:bg-rose-400'
                  : 'bg-emerald-600 text-white hover:bg-emerald-500'
              }`}
            >
              {isPlayingMusic ? (
                <Square size={8} fill="currentColor" />
              ) : (
                <Play size={8} fill="currentColor" className="ml-[1px]" />
              )}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (asset.kind === 'font') {
    const idx = asset.fontColorIndex ?? 9;
    const fg = getEhbColor(idx);
    const sh = getEhbColor(getHalfbriteIndex(idx));
    return (
      <div
        className={`relative flex ${boxHeight} w-full flex-col items-center justify-center overflow-hidden rounded-md border border-[var(--craft-divider)] bg-[#10141F] px-1.5`}
      >
        {asset.fontGlyphs ? (
          <BitmapFontThumb asset={asset} />
        ) : (
          <span
            style={{
              color: fg.hex,
              textShadow: `2px 2px 0px ${sh.hex}`,
            }}
            className="max-w-full truncate font-pixel text-[11px] font-bold tracking-wider uppercase"
          >
            {asset.fontText || 'Aa 01'}
          </span>
        )}
        <span className="pointer-events-none absolute bottom-1 right-1 font-mono-tech text-[7.5px] font-bold text-slate-400">
          {asset.fontGlyphs
            ? `${asset.fontGlyphW ?? 8}×${asset.fontGlyphH ?? 8}`
            : `#${String(idx).padStart(2, '0')}`}
        </span>
      </div>
    );
  }

  if (asset.kind === 'code') {
    const isBlockly = Boolean(asset.blocklyJson) && !asset.textBody;
    if (isBlockly) {
      return (
        <div
          className={`relative flex ${boxHeight} w-full flex-col justify-center gap-[3px] overflow-hidden rounded-md border border-[var(--craft-divider)] bg-[#141C2B] p-2`}
        >
          <div className="flex items-center gap-1">
            <span className="h-2.5 w-11 rounded-[2px] bg-[#2C7FE0] shadow-[inset_0_-1px_0_rgba(0,0,0,0.3)]" />
            <span className="h-2 w-4 rounded-[2px] bg-[#F5B041]" />
          </div>
          <div className="ml-2 flex items-center gap-1">
            <span className="h-2.5 w-9 rounded-[2px] bg-[#8E44AD] shadow-[inset_0_-1px_0_rgba(0,0,0,0.3)]" />
            <span className="h-2 w-5 rounded-[2px] bg-[#27AE60]" />
          </div>
          <div className="ml-2 h-2.5 w-14 rounded-[2px] bg-[#27AE60] shadow-[inset_0_-1px_0_rgba(0,0,0,0.3)]" />
          <span className="pointer-events-none absolute bottom-1 right-1 font-mono-tech text-[7.5px] font-bold text-slate-400">
            BLK
          </span>
        </div>
      );
    }
    return (
      <div
        className={`relative ${boxHeight} w-full overflow-hidden rounded-md border border-[var(--craft-divider)] bg-[#141C2B] p-1.5 text-left`}
      >
        <pre className="font-mono-tech text-[8px] leading-snug text-amber-200/95">
          {asset.textBody || 'on_vblank():\n  pass'}
        </pre>
      </div>
    );
  }

  if (asset.kind === 'sample') {
    const wf = asset.sampleWaveform ?? 'square';
    const freq = asset.sampleFreq ?? 440;
    const dur = asset.sampleDurationMs ?? 180;
    return (
      <div
        className={`relative flex ${boxHeight} w-full flex-col justify-between rounded-md border p-1.5 transition-colors ${
          sfxPulse
            ? 'border-cyan-400 bg-[#122634]'
            : 'border-[var(--craft-divider)] bg-[#131A26]'
        }`}
      >
        <div className="flex flex-1 items-center justify-center overflow-hidden">
          <svg viewBox="0 0 92 32" className="h-full w-full" aria-hidden="true">
            <line x1="0" y1="16" x2="92" y2="16" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
            <polyline
              fill="none"
              stroke={sfxPulse ? '#A5F3FC' : '#38BDF8'}
              strokeWidth="1.8"
              strokeLinecap="square"
              strokeLinejoin="miter"
              points={sampleWavePoints}
            />
          </svg>
        </div>
        <div className="flex items-center justify-between">
          <span className="font-mono-tech text-[8px] font-bold uppercase tracking-wider text-cyan-300/85">
            {freq}Hz
          </span>
          {interactiveAudio && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSfxPulse(true);
                soundEngine.playSample(wf, freq, dur);
              }}
              title={`Play ${wf} sample`}
              aria-label="Play sample"
              className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded bg-cyan-600 text-white hover:bg-cyan-500 active:scale-95 transition-all cursor-pointer"
            >
              <Play size={8} fill="currentColor" className="ml-[1px]" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // Text / Notes — crisp retro lined notepad card
  return (
    <div
      className={`relative flex ${boxHeight} w-full flex-col overflow-hidden rounded-md border border-[var(--craft-divider)] bg-[#F7F1DC] text-left`}
    >
      <div className="h-2 w-full shrink-0 bg-[#D9820B]/85" />
      <p className="line-clamp-3 flex-1 whitespace-pre-wrap px-1.5 py-1 font-mono-tech text-[8.5px] leading-[1.35] text-slate-800">
        {asset.textBody || 'Empty note...'}
      </p>
    </div>
  );
}
