import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Download,
  Play,
  Save,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { SFX_PRESETS, SFX_SAMPLE_RATE, SFX_WAVEFORMS, mutateSfxParams, pcmFloatToWavBytes, randomizeSfxParams, renderSfxToPcmFloat, type SfxSynthParams } from '../../lib/sfxSynth';
import { soundEngine } from '../../lib/soundEngine';
import type { AssetDraft } from '../../lib/libraryImport';
import type { LibraryAsset, ProjectAsset, ProjectAssetSfxKind } from '../../types/craft';
import { SfxSlotSelect } from './sound/SfxSlotSelect';
import { WaveScopeCanvas } from './sound/WaveScopeCanvas';

interface CraftSfxAppProps {
  assets: ProjectAsset[];
  assetRequest?: { asset: ProjectAsset; nonce: number } | null;
  onSaveToAssets: (input: Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string }) => ProjectAsset | null;
  onSaveToExplorerLibrary?: (
    draft: AssetDraft,
    options?: { folderId?: string; forceCopy?: boolean }
  ) => LibraryAsset | null;
  onSendToWaveEditor: (payload: {
    name: string;
    sfxKind: string;
    samples: Float32Array;
    sampleRate: number;
    params: SfxSynthParams;
    assetId?: string;
  }) => void;
  onNotify?: (msg: string) => void;
}

const SFX_KIND_OPTIONS: ProjectAssetSfxKind[] = [
  'jump',
  'coin',
  'laser',
  'explosion',
  'powerup',
  'bounce',
];

const EXTRA_ACTION_PRESETS: Array<{ id: string; label: string; params: SfxSynthParams }> = [
  {
    id: 'hit',
    label: 'Hit',
    params: {
      waveform: 'noise',
      baseFreq: 640,
      freqEnd: 110,
      attackMs: 0,
      decayMs: 95,
      punch: 0.75,
      vibratoDepth: 0,
      vibratoHz: 10,
      bitCrush: 0.55,
      lowpassHz: 3200,
    },
  },
  {
    id: 'rapid',
    label: 'Rapid',
    params: {
      waveform: 'square',
      baseFreq: 1380,
      freqEnd: 240,
      attackMs: 0,
      decayMs: 75,
      punch: 0.5,
      vibratoDepth: 0.15,
      vibratoHz: 22,
      bitCrush: 0.2,
      lowpassHz: 6800,
    },
  },
  {
    id: 'shield',
    label: 'Shield',
    params: {
      waveform: 'sine',
      baseFreq: 260,
      freqEnd: 520,
      attackMs: 14,
      decayMs: 260,
      punch: 0.15,
      vibratoDepth: 0.55,
      vibratoHz: 16,
      bitCrush: 0.1,
      lowpassHz: 4200,
    },
  },
  {
    id: 'boss_die',
    label: 'Boss FX',
    params: {
      waveform: 'noise',
      baseFreq: 420,
      freqEnd: 40,
      attackMs: 4,
      decayMs: 980,
      punch: 0.85,
      vibratoDepth: 0.3,
      vibratoHz: 9,
      bitCrush: 0.65,
      lowpassHz: 1200,
    },
  },
];

const PRESET_LABEL_SET = new Set([
  ...SFX_KIND_OPTIONS.map((k) => k.toLowerCase()),
  ...EXTRA_ACTION_PRESETS.map((p) => p.label.toLowerCase()),
]);

const BUILTIN_KIND_SET = new Set(SFX_KIND_OPTIONS.map((k) => k.toLowerCase()));

function isBuiltinSfxKind(slot: string): slot is ProjectAssetSfxKind {
  return BUILTIN_KIND_SET.has(slot.toLowerCase());
}

export function CraftSfxApp({
  assets,
  assetRequest,
  onSaveToAssets,
  onSaveToExplorerLibrary,
  onSendToWaveEditor,
  onNotify,
}: CraftSfxAppProps) {
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState<string>('Jump');
  const [sfxKind, setSfxKind] = useState<string>('jump');
  const [params, setParams] = useState<SfxSynthParams>(() => ({ ...SFX_PRESETS.jump }));
  const [autoPreview, setAutoPreview] = useState<boolean>(false);

  // Load incoming SFX asset when opened from Assets
  useEffect(() => {
    if (!assetRequest?.asset) return;
    const a = assetRequest.asset;
    setEditingId(a.id);
    setName(a.name);
    const k = a.sfxKind ?? 'jump';
    setSfxKind(k);
    const fallbackPreset: ProjectAssetSfxKind = isBuiltinSfxKind(k) ? k : 'jump';
    setParams(a.sfxParams ? { ...a.sfxParams } : { ...SFX_PRESETS[fallbackPreset] });
  }, [assetRequest]);

  const pcm = useMemo(() => renderSfxToPcmFloat(params, SFX_SAMPLE_RATE), [params]);
  const totalMs = Math.round((pcm.length / SFX_SAMPLE_RATE) * 1000);

  const updateParams = useCallback(
    (next: SfxSynthParams, playNow = false) => {
      setParams(next);
      if (playNow || autoPreview) {
        const rendered = renderSfxToPcmFloat(next, SFX_SAMPLE_RATE);
        soundEngine.playPcmFloat(rendered, SFX_SAMPLE_RATE, sfxKind);
      }
    },
    [autoPreview, sfxKind]
  );

  const handlePlay = () => {
    soundEngine.playPcmFloat(pcm, SFX_SAMPLE_RATE, name || sfxKind);
  };

  const handleExportWav = () => {
    const bytes = pcmFloatToWavBytes(pcm, SFX_SAMPLE_RATE);
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(name.trim() || 'pulsar-sfx').replace(/[^a-zA-Z0-9_-]+/g, '_')}.wav`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSave = () => {
    const cleanName = name.trim() || `SFX ${sfxKind.toUpperCase()}`;
    if (onSaveToExplorerLibrary) {
      onSaveToExplorerLibrary({
        kind: 'sfx',
        name: cleanName,
        sfxKind,
        sfxParams: params,
      });
      return;
    }
    const saved = onSaveToAssets({
      id: editingId,
      kind: 'sfx',
      name: cleanName,
      sfxKind,
      sfxParams: params,
    });
    if (saved) {
      setEditingId(saved.id);
      onNotify?.(`Saved SFX "${saved.name}" to Assets.`);
    }
  };

  const handleSendToWave = () => {
    onSendToWaveEditor({
      name: name.trim() || `SFX ${sfxKind.toUpperCase()}`,
      sfxKind,
      samples: new Float32Array(pcm),
      sampleRate: SFX_SAMPLE_RATE,
      params,
      assetId: editingId,
    });
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-2.5 bg-[var(--craft-bg)] p-3 text-[var(--craft-text)] select-none">
      {/* Top Name + Slot Row */}
      <div className="flex shrink-0 items-center gap-2">
        <input
          type="text"
          maxLength={48}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="SFX name..."
          className="neu-inset-sm h-8 min-w-0 flex-1 px-2.5 text-xs font-semibold outline-none"
        />
        <SfxSlotSelect
          value={sfxKind}
          assets={assets}
          onChange={(nextSlot) => {
            setSfxKind(nextSlot);
            if (!editingId && (!name.trim() || PRESET_LABEL_SET.has(name.trim().toLowerCase()))) {
              setName(nextSlot.charAt(0).toUpperCase() + nextSlot.slice(1));
            }
          }}
        />
        {editingId && (
          <button
            type="button"
            onClick={() => {
              setEditingId(undefined);
              setName(`New ${sfxKind}`);
            }}
            title="Start a new SFX asset instead of overwriting"
            className="neu-btn h-8 px-2 text-[10px] font-bold cursor-pointer"
          >
            New
          </button>
        )}
      </div>

      {/* Live Waveform Scope */}
      <div className="shrink-0 rounded-lg border border-[color-mix(in_srgb,var(--craft-ink-border)_72%,transparent)] bg-[var(--craft-bay-screen-bg)] p-2">
        <WaveScopeCanvas samples={pcm} height={74} />
        <div className="mt-1.5 flex items-center justify-between gap-2 font-mono-tech text-[9.5px] text-[var(--craft-bay-screen-text)]/80">
          <span>
            {params.waveform.toUpperCase()} · {SFX_SAMPLE_RATE} Hz · {totalMs} ms
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePlay}
              className="flex h-6 items-center gap-1 rounded-[4px] bg-[var(--craft-accent)] px-2.5 text-[9.5px] font-bold text-white hover:brightness-110 cursor-pointer"
            >
              <Play size={10} />
              <span>Play</span>
            </button>
            <button
              type="button"
              onClick={handleExportWav}
              title="Export .WAV file to DH0: (your computer)"
              className="flex h-6 items-center gap-1 rounded-[4px] border border-white/20 bg-white/10 px-2 text-[9.5px] font-bold hover:bg-white/20 cursor-pointer"
            >
              <Download size={10} />
              <span>Export .WAV</span>
            </button>
          </div>
        </div>
      </div>

      {/* Presets + Mutate + Random */}
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto">
        {SFX_KIND_OPTIONS.map((presetKey) => {
          const isSelected = sfxKind === presetKey;
          return (
            <button
              key={presetKey}
              type="button"
              onClick={() => {
                // Keep a custom slot selected (e.g. "whistle") while auditioning presets; only switch default preset name when still on a preset name
                if (!editingId && (!name.trim() || PRESET_LABEL_SET.has(name.trim().toLowerCase()))) {
                  setName(presetKey.charAt(0).toUpperCase() + presetKey.slice(1));
                }
                if (isBuiltinSfxKind(sfxKind)) {
                  setSfxKind(presetKey);
                }
                updateParams({ ...SFX_PRESETS[presetKey] }, true);
              }}
              className={`${
                isSelected ? 'neu-btn-active text-[var(--craft-accent)]' : 'neu-btn'
              } h-6 shrink-0 px-1.5 text-[9px] font-bold uppercase cursor-pointer`}
            >
              {presetKey}
            </button>
          );
        })}
        {EXTRA_ACTION_PRESETS.map((preset) => {
          const isSelected = sfxKind === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                if (!editingId && (!name.trim() || PRESET_LABEL_SET.has(name.trim().toLowerCase()))) {
                  setName(preset.label);
                }
                setSfxKind(preset.id);
                updateParams({ ...preset.params }, true);
              }}
              className={`${
                isSelected ? 'neu-btn-active text-[var(--craft-accent)]' : 'neu-btn'
              } h-6 shrink-0 px-1.5 text-[9px] font-bold uppercase cursor-pointer`}
            >
              {preset.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => updateParams(mutateSfxParams(params), true)}
          title="Slightly mutate current sound"
          className="neu-btn ml-auto flex h-6 shrink-0 items-center gap-1 px-1.5 text-[9px] font-bold text-[var(--craft-accent-ink)] cursor-pointer"
        >
          <Sparkles size={10} />
          <span>Mutate</span>
        </button>
        <button
          type="button"
          onClick={() => updateParams(randomizeSfxParams(), true)}
          title="Random retro SFX"
          className="neu-btn flex h-6 shrink-0 items-center gap-1 px-1.5 text-[9px] font-bold cursor-pointer"
        >
          <Shuffle size={10} />
          <span>Random</span>
        </button>
      </div>

      {/* Waveform Selector */}
      <div className="grid shrink-0 grid-cols-5 gap-1">
        {SFX_WAVEFORMS.map((wf) => {
          const active = params.waveform === wf.id;
          return (
            <button
              key={wf.id}
              type="button"
              onClick={() => updateParams({ ...params, waveform: wf.id }, true)}
              className={`${
                active ? 'neu-btn-active text-[var(--craft-accent)]' : 'neu-btn text-[var(--craft-text)]'
              } h-7 text-[10px] font-bold uppercase cursor-pointer`}
            >
              {wf.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Parameter Sliders */}
      <div className="craft-scroll min-h-0 flex-1 overflow-y-auto rounded-lg border border-[color-mix(in_srgb,var(--craft-ink-border)_55%,transparent)] bg-[var(--craft-surface)]/55 p-2.5">
        <div className="grid grid-cols-2 gap-x-3.5 gap-y-2.5 text-[10px]">
          <SfxSlider label="Start Hz" value={params.baseFreq} min={40} max={2200} step={10} suffix="Hz"
            onChange={(v) => updateParams({ ...params, baseFreq: v })} />
          <SfxSlider label="End Hz" value={params.freqEnd} min={40} max={2200} step={10} suffix="Hz"
            onChange={(v) => updateParams({ ...params, freqEnd: v })} />
          <SfxSlider label="Attack" value={params.attackMs} min={0} max={200} step={2} suffix="ms"
            onChange={(v) => updateParams({ ...params, attackMs: v })} />
          <SfxSlider label="Decay" value={params.decayMs} min={30} max={1200} step={10} suffix="ms"
            onChange={(v) => updateParams({ ...params, decayMs: v })} />
          <SfxSlider label="Punch" value={Math.round(params.punch * 100)} min={0} max={100} step={5} suffix="%"
            onChange={(v) => updateParams({ ...params, punch: v / 100 })} />
          <SfxSlider label="Vibrato" value={Math.round(params.vibratoDepth * 100)} min={0} max={100} step={5} suffix="%"
            onChange={(v) => updateParams({ ...params, vibratoDepth: v / 100 })} />
          <SfxSlider label="Crunch" value={Math.round(params.bitCrush * 100)} min={0} max={100} step={5} suffix="%"
            onChange={(v) => updateParams({ ...params, bitCrush: v / 100 })} />
          <SfxSlider label="Filter" value={params.lowpassHz} min={300} max={12000} step={100} suffix="Hz"
            onChange={(v) => updateParams({ ...params, lowpassHz: v })} />
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex shrink-0 items-center justify-between gap-2 pt-0.5">
        <label className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--craft-text-muted)] cursor-pointer">
          <input
            type="checkbox"
            checked={autoPreview}
            onChange={(e) => setAutoPreview(e.target.checked)}
            className="accent-[var(--craft-accent)]"
          />
          <span>Auto-preview</span>
        </label>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleSendToWave}
            title="Open generated waveform in Wave Editor"
            className="neu-btn flex h-8 items-center gap-1 px-2.5 text-[10.5px] font-bold cursor-pointer"
          >
            <span>Wave Editor</span>
            <ArrowRight size={11} />
          </button>
          <button
            type="button"
            onClick={handleSave}
            title="Save SFX to Explorer → SYSTEM / ASSETS / SoundFX"
            className="flex h-8 items-center gap-1.5 rounded-[6px] border border-[color-mix(in_srgb,var(--craft-ink-border)_72%,transparent)] bg-[var(--craft-accent)] px-3.5 text-[11px] font-bold text-white hover:brightness-110 cursor-pointer"
          >
            <Save size={12} />
            <span>Save</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function SfxSlider({
  label,
  value,
  min,
  max,
  step,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix: string;
  onChange: (val: number) => void;
}) {
  return (
    <label className="flex flex-col gap-0.5">
      <span className="flex justify-between">
        <span className="font-semibold text-[var(--craft-text)]">{label}</span>
        <span className="font-mono-tech text-[var(--craft-text-muted)]">
          {value} {suffix}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--craft-accent)] cursor-pointer"
      />
    </label>
  );
}
