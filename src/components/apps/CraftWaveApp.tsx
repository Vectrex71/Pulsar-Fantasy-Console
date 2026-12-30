import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Play,
  Save,
  Scissors,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  SFX_PRESETS,
  SFX_SAMPLE_RATE,
  bitCrushPcm,
  decodeAudioFileToMonoPcm,
  fadePcm,
  gainScalePcm,
  normalizePcm,
  pcmFloatToWavBytes,
  pcmFloatToWavDataUrl,
  renderSfxToPcmFloat,
  reversePcm,
  trimPcm,
  wavDataUrlToPcmFloat,
  type SfxSynthParams,
} from '../../lib/sfxSynth';
import { soundEngine } from '../../lib/soundEngine';
import type { AssetDraft } from '../../lib/libraryImport';
import type { LibraryAsset, ProjectAsset, ProjectAssetSfxKind } from '../../types/craft';
import { SfxSlotSelect } from './sound/SfxSlotSelect';
import { WaveScopeCanvas } from './sound/WaveScopeCanvas';

export interface WaveEditorRequest {
  nonce: number;
  asset?: ProjectAsset;
  handoff?: {
    name: string;
    sfxKind: string;
    samples: Float32Array;
    sampleRate: number;
    params?: SfxSynthParams;
    assetId?: string;
  };
  openUpload?: boolean;
}

interface CraftWaveAppProps {
  assets: ProjectAsset[];
  request?: WaveEditorRequest | null;
  onSaveToAssets: (input: Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string }) => ProjectAsset | null;
  onSaveToExplorerLibrary?: (
    draft: AssetDraft,
    options?: { folderId?: string; forceCopy?: boolean }
  ) => LibraryAsset | null;
  onNotify?: (msg: string) => void;
}

const BUILTIN_SFX_SET = new Set<string>(['jump', 'coin', 'laser', 'explosion', 'powerup', 'bounce']);

export function CraftWaveApp({
  assets,
  request,
  onSaveToAssets,
  onSaveToExplorerLibrary,
  onNotify,
}: CraftWaveAppProps) {
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState<string>('Custom Wave');
  const [targetSlot, setTargetSlot] = useState<string>('sample');
  const [waveData, setWaveData] = useState<{ samples: Float32Array; sampleRate: number }>(() => ({
    samples: renderSfxToPcmFloat(SFX_PRESETS.coin, SFX_SAMPLE_RATE),
    sampleRate: SFX_SAMPLE_RATE,
  }));
  const [undoStack, setUndoStack] = useState<{ samples: Float32Array; sampleRate: number }[]>([]);
  const [selStart, setSelStart] = useState<number>(0);
  const [selEnd, setSelEnd] = useState<number>(1);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!request) return;
    setStatusError(null);
    if (request.handoff) {
      setEditingId(request.handoff.assetId);
      setName(request.handoff.name);
      setTargetSlot(request.handoff.sfxKind);
      setWaveData({
        samples: new Float32Array(request.handoff.samples),
        sampleRate: request.handoff.sampleRate,
      });
      setUndoStack([]);
      setSelStart(0);
      setSelEnd(1);
      return;
    }
    if (request.asset) {
      const a = request.asset;
      setEditingId(a.id);
      setName(a.name);
      setTargetSlot(a.kind === 'sfx' && a.sfxKind ? a.sfxKind : 'sample');
      if (a.audioDataUrl) {
        const decoded = wavDataUrlToPcmFloat(a.audioDataUrl);
        if (decoded) {
          setWaveData(decoded);
        }
      } else if (a.sfxParams) {
        setWaveData({
          samples: renderSfxToPcmFloat(a.sfxParams, SFX_SAMPLE_RATE),
          sampleRate: SFX_SAMPLE_RATE,
        });
      } else if (a.kind === 'sfx' && a.sfxKind) {
        const presetKey: ProjectAssetSfxKind = BUILTIN_SFX_SET.has(a.sfxKind)
          ? (a.sfxKind as ProjectAssetSfxKind)
          : 'jump';
        setWaveData({
          samples: renderSfxToPcmFloat(SFX_PRESETS[presetKey], SFX_SAMPLE_RATE),
          sampleRate: SFX_SAMPLE_RATE,
        });
      } else {
        setWaveData({
          samples: renderSfxToPcmFloat(
            {
              ...SFX_PRESETS.jump,
              waveform: a.sampleWaveform ?? 'square',
              baseFreq: a.sampleFreq ?? 440,
              freqEnd: a.sampleFreq ?? 440,
              decayMs: Math.max(40, Math.min(1200, a.sampleDurationMs ?? 180)),
            },
            SFX_SAMPLE_RATE
          ),
          sampleRate: SFX_SAMPLE_RATE,
        });
      }
      setUndoStack([]);
      setSelStart(0);
      setSelEnd(1);
      return;
    }
    if (request.openUpload) {
      window.setTimeout(() => fileInputRef.current?.click(), 80);
    }
  }, [request]);

  const pushUndo = useCallback(() => {
    setUndoStack((prev) => [
      ...prev.slice(-9),
      { samples: new Float32Array(waveData.samples), sampleRate: waveData.sampleRate },
    ]);
  }, [waveData]);

  const applyOp = (op: (s: Float32Array) => Float32Array, resetSelection = false) => {
    pushUndo();
    const nextSamples = op(waveData.samples);
    setWaveData({ samples: nextSamples, sampleRate: waveData.sampleRate });
    if (resetSelection) {
      setSelStart(0);
      setSelEnd(1);
    }
    soundEngine.playPcmFloat(nextSamples, waveData.sampleRate, name || 'WAVE');
  };

  const handleUndo = () => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setWaveData(last);
      setSelStart(0);
      setSelEnd(1);
      return prev.slice(0, -1);
    });
  };

  const handlePlay = () => {
    const slice =
      selStart > 0.01 || selEnd < 0.99
        ? trimPcm(waveData.samples, selStart, selEnd)
        : waveData.samples;
    soundEngine.playPcmFloat(slice, waveData.sampleRate, name || 'WAVE');
  };

  const handleUploadFile = async (file: File) => {
    try {
      setStatusError(null);
      pushUndo();
      const decoded = await decodeAudioFileToMonoPcm(file, SFX_SAMPLE_RATE);
      setWaveData(decoded);
      setSelStart(0);
      setSelEnd(1);
      const cleanTitle = file.name.replace(/\.[^.]+$/, '').slice(0, 48);
      if (cleanTitle) setName(cleanTitle);
      soundEngine.playPcmFloat(decoded.samples, decoded.sampleRate, cleanTitle || 'WAV');
    } catch {
      setStatusError('Could not decode audio file (use WAV, MP3, OGG, or AIFF).');
    }
  };

  const handleExportWav = () => {
    const slice =
      selStart > 0.01 || selEnd < 0.99
        ? trimPcm(waveData.samples, selStart, selEnd)
        : waveData.samples;
    const bytes = pcmFloatToWavBytes(slice, waveData.sampleRate);
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(name.trim() || 'pulsar-wave').replace(/[^a-zA-Z0-9_-]+/g, '_')}.wav`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSave = () => {
    const slice =
      selStart > 0.01 || selEnd < 0.99
        ? trimPcm(waveData.samples, selStart, selEnd)
        : waveData.samples;
    const encoded = pcmFloatToWavDataUrl(slice, waveData.sampleRate);
    const durMs = Math.max(
      30,
      Math.min(2000, Math.round((slice.length / waveData.sampleRate) * 1000))
    );
    const cleanName = name.trim() || 'Custom Wave';
    const isSfx = targetSlot !== 'sample';
    if (onSaveToExplorerLibrary) {
      onSaveToExplorerLibrary({
        kind: isSfx ? 'sfx' : 'sample',
        name: cleanName,
        audioDataUrl: encoded.dataUrl,
        ...(isSfx
          ? { sfxKind: targetSlot }
          : { sampleWaveform: 'square', sampleFreq: 440, sampleDurationMs: durMs }),
      });
      return;
    }
    const saved = onSaveToAssets({
      id: editingId,
      kind: isSfx ? 'sfx' : 'sample',
      name: cleanName,
      audioDataUrl: encoded.dataUrl,
      ...(isSfx
        ? { sfxKind: targetSlot }
        : { sampleWaveform: 'square', sampleFreq: 440, sampleDurationMs: durMs }),
    });
    if (saved) {
      setEditingId(saved.id);
      onNotify?.(`Saved WAV "${saved.name}" to Assets.`);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleUploadFile(file);
  };

  const totalMs = Math.round((waveData.samples.length / waveData.sampleRate) * 1000);
  const selMs = Math.round(totalMs * (selEnd - selStart));
  const hasSelection = selStart > 0.01 || selEnd < 0.99;

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          if (!dragOver) setDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (dragOver && !e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setDragOver(false);
        }
      }}
      onDrop={handleDrop}
      className={`flex h-full min-h-0 w-full flex-col gap-2.5 bg-[var(--craft-bg)] p-3 text-[var(--craft-text)] select-none ${
        dragOver ? 'ring-2 ring-inset ring-[var(--craft-accent)]' : ''
      }`}
    >
      {/* Top Name + Target Slot */}
      <div className="flex shrink-0 items-center gap-2">
        <input
          type="text"
          maxLength={48}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Wave name..."
          className="neu-inset-sm h-8 min-w-0 flex-1 px-2.5 text-xs font-semibold outline-none"
        />
        <SfxSlotSelect
          value={targetSlot}
          assets={assets}
          includeSampleOption
          onChange={(nextSlot) => setTargetSlot(nextSlot)}
        />
        {editingId && (
          <button
            type="button"
            onClick={() => {
              setEditingId(undefined);
              setName('New Wave');
            }}
            className="neu-btn h-8 px-2 text-[10px] font-bold cursor-pointer"
          >
            New
          </button>
        )}
      </div>

      {/* Upload Drop Row */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".wav,.mp3,.ogg,.aiff,.aif,audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadFile(f);
          e.target.value = '';
        }}
      />
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        title="Import an audio file from DH0: (your computer)"
        className="neu-btn flex h-8 shrink-0 w-full items-center justify-center gap-1.5 text-[11px] font-bold cursor-pointer"
      >
        <Upload size={12} />
        <span>Import Audio (.WAV / .MP3 / .OGG / .AIFF) or drop here</span>
      </button>

      {/* Interactive Waveform Scope */}
      <div className="flex min-h-0 flex-1 flex-col justify-center rounded-lg border border-[color-mix(in_srgb,var(--craft-ink-border)_72%,transparent)] bg-[var(--craft-bay-screen-bg)] p-2.5">
        <WaveScopeCanvas
          samples={waveData.samples}
          selStart={selStart}
          selEnd={selEnd}
          interactive
          height={108}
          title="Drag yellow handles or sweep across waveform to select region"
          onChangeSelection={(s, e) => {
            setSelStart(s);
            setSelEnd(e);
          }}
        />
        <div className="mt-2 flex items-center justify-between gap-2 font-mono-tech text-[10px] text-[var(--craft-bay-screen-text)]/80">
          <span>
            {waveData.sampleRate} Hz · {totalMs} ms · {Math.round(waveData.samples.length / 102.4) / 10} KB WAV
            {hasSelection ? ` · sel ${selMs} ms` : ''}
          </span>
          <div className="flex items-center gap-1.5">
            {hasSelection && (
              <button
                type="button"
                onClick={() => {
                  setSelStart(0);
                  setSelEnd(1);
                }}
                className="h-6 rounded-[4px] border border-white/15 bg-white/5 px-2 text-[9.5px] font-bold hover:bg-white/15 cursor-pointer"
              >
                All
              </button>
            )}
            <button
              type="button"
              onClick={handlePlay}
              className="flex h-6 items-center gap-1 rounded-[4px] bg-[var(--craft-accent)] px-2.5 text-[9.5px] font-bold text-white hover:brightness-110 cursor-pointer"
            >
              <Play size={10} />
              <span>{hasSelection ? 'Play Sel' : 'Play'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportWav}
              title="Export edited .WAV file to DH0: (your computer)"
              className="flex h-6 items-center gap-1 rounded-[4px] border border-white/20 bg-white/10 px-2 text-[9.5px] font-bold hover:bg-white/20 cursor-pointer"
            >
              <Download size={10} />
              <span>Export .WAV</span>
            </button>
          </div>
        </div>
      </div>

      {statusError && (
        <p className="shrink-0 rounded-[6px] border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[10.5px] font-semibold text-rose-300">
          {statusError}
        </p>
      )}

      {/* Compact DSP Edit Toolbar */}
      <div className="grid shrink-0 grid-cols-3 gap-1.5 sm:grid-cols-5">
        <button
          type="button"
          onClick={() => applyOp((s) => trimPcm(s, selStart, selEnd), true)}
          disabled={!hasSelection}
          className="neu-btn flex h-7 items-center justify-center gap-1 text-[10px] font-bold cursor-pointer disabled:opacity-40"
        >
          <Scissors size={10} />
          <span>Trim</span>
        </button>
        <button
          type="button"
          onClick={() => applyOp((s) => normalizePcm(s, 0.94))}
          className="neu-btn h-7 text-[10px] font-bold cursor-pointer"
        >
          Normalize
        </button>
        <button
          type="button"
          onClick={() => applyOp((s) => reversePcm(s))}
          className="neu-btn h-7 text-[10px] font-bold cursor-pointer"
        >
          Reverse
        </button>
        <button
          type="button"
          onClick={() => applyOp((s) => fadePcm(s, 'in', 0.28))}
          className="neu-btn h-7 text-[10px] font-bold cursor-pointer"
        >
          Fade In
        </button>
        <button
          type="button"
          onClick={() => applyOp((s) => fadePcm(s, 'out', 0.35))}
          className="neu-btn h-7 text-[10px] font-bold cursor-pointer"
        >
          Fade Out
        </button>
        <button
          type="button"
          onClick={() => applyOp((s) => bitCrushPcm(s, 10, 2))}
          className="neu-btn h-7 text-[10px] font-bold cursor-pointer"
        >
          8-Bit Crunch
        </button>
        <button
          type="button"
          onClick={() => applyOp((s) => gainScalePcm(s, 0.78))}
          className="neu-btn h-7 text-[10px] font-bold cursor-pointer"
        >
          Vol −20%
        </button>
        <button
          type="button"
          onClick={() => applyOp((s) => gainScalePcm(s, 1.25))}
          className="neu-btn h-7 text-[10px] font-bold cursor-pointer"
        >
          Vol +25%
        </button>
        <button
          type="button"
          onClick={handleUndo}
          disabled={undoStack.length === 0}
          className="neu-btn col-span-1 flex h-7 items-center justify-center gap-1 text-[10px] font-bold cursor-pointer disabled:opacity-40 sm:col-span-2"
        >
          <Undo2 size={10} />
          <span>Undo ({undoStack.length})</span>
        </button>
      </div>

      {/* Footer Save Action */}
      <div className="flex shrink-0 items-center justify-between gap-2 pt-0.5">
        <span className="font-mono-tech text-[9.5px] text-[var(--craft-text-muted)]">
          Drag waveform to trim · saved as compact 16 kHz mono WAV
        </span>
        <button
          type="button"
          onClick={handleSave}
          title="Save WAV to Explorer → SYSTEM / ASSETS (SoundFX or Samples)"
          className="flex h-8 shrink-0 items-center gap-1.5 rounded-[6px] border border-[color-mix(in_srgb,var(--craft-ink-border)_72%,transparent)] bg-[var(--craft-accent)] px-3.5 text-[11px] font-bold text-white hover:brightness-110 cursor-pointer"
        >
          <Save size={12} />
          <span>Save</span>
        </button>
      </div>
    </div>
  );
}
