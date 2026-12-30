import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  Crosshair,
  FileText,
  FolderPlus,
  Grid2x2,
  Image as ImageIcon,
  Layers,
  Map as MapIcon,
  Music4,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  Type,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { AssetPreviewThumb } from '../os/AssetPreviewThumb';
import { getEhbColor, getHalfbriteIndex } from '../../lib/ehbPalette';
import { deserializePaintLayers } from '../../lib/layerCodec';
import {
  ASSET_DRAG_MIME,
  LIBRARY_ASSET_DRAG_MIME,
  decodeTrackerStepFreq,
  parseLibraryAssetDragData,
  patternRowsToCharGrid,
  patternRowsToGrid,
  serializeLibraryAssetDragData,
} from '../../lib/projectAssets';
import { isWallpaperLibraryAsset } from '../../lib/systemAssets';
import { isModMusicAsset, modDataUrlToArrayBuffer } from '../../lib/tracker/modAssetUtils';
import { parseMODFile } from '../../lib/tracker/modCodec';
import { proTrackerEngine } from '../../lib/tracker/proTrackerEngine';
import type { AssetDraft } from '../../lib/libraryImport';
import { soundEngine } from '../../lib/soundEngine';
import {
  blitBufferToImageData,
  compositeLayersToBuffer,
} from './paint/paintEngine';
import {
  DEFAULT_FONT_H,
  DEFAULT_FONT_W,
  measureBitmapText,
  renderBitmapTextToCanvas,
} from '../../lib/bitmapFont';
import type {
  LibraryAsset,
  ProjectAsset,
  ProjectAssetKind,
} from '../../types/craft';

interface CraftAssetsAppProps {
  projectTitle: string;
  assets: ProjectAsset[];
  libraryAssets?: LibraryAsset[];
  confirmAssetOverwrite?: boolean;
  onToggleConfirmAssetOverwrite?: () => void;
  coverAssetId?: string;
  onUpsertAsset: (
    input: Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string }
  ) => ProjectAsset | null;
  onDeleteAsset: (assetId: string) => void;
  onRenameAsset: (assetId: string, nextName: string) => void;
  onDuplicateAsset: (assetId: string) => void;
  onApplyToStage: (asset: ProjectAsset) => void;
  onEditInTool: (asset: ProjectAsset) => void;
  onEditHitbox?: (asset: ProjectAsset) => void;
  onCreateInPaint?: (kind: 'sprite' | 'tile' | 'backdrop') => void;
  onOpenMapTool?: () => void;
  onOpenMusicTool?: () => void;
  onOpenSfxTool?: () => void;
  onOpenWaveTool?: (openUpload?: boolean) => void;
  onSaveToLibraryFolder?: (draft: AssetDraft) => void;
  onNotify?: (msg: string) => void;
}

type CategoryFilter = 'all' | ProjectAssetKind;

const CATEGORIES: {
  id: CategoryFilter;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  accentClass: string;
}[] = [
  { id: 'all', label: 'All', icon: Layers, accentClass: 'text-[var(--craft-accent-ink)]' },
  { id: 'sprite', label: 'Sprites', icon: Sparkles, accentClass: 'text-[#F06E1E]' },
  { id: 'tile', label: 'Tiles', icon: Grid2x2, accentClass: 'text-[#14B8A6]' },
  { id: 'backdrop', label: 'Backdrops', icon: ImageIcon, accentClass: 'text-[#38BDF8]' },
  { id: 'sfx', label: 'SFX', icon: Zap, accentClass: 'text-[#F59E0B]' },
  { id: 'music', label: 'Music', icon: Music4, accentClass: 'text-[#22C55E]' },
  { id: 'font', label: 'Fonts', icon: Type, accentClass: 'text-[#EC4899]' },
  { id: 'code', label: 'Code', icon: Code2, accentClass: 'text-[#FB923C]' },
  { id: 'text', label: 'Text', icon: FileText, accentClass: 'text-[var(--craft-text)]' },
  { id: 'sample', label: 'Samples', icon: Waves, accentClass: 'text-[#A78BFA]' },
];



function PixelAssetThumb({ asset }: { asset: ProjectAsset }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hovered, setHovered] = useState(false);
  const [frameOffset, setFrameOffset] = useState(0);
  const [stateIdx, setStateIdx] = useState(0);

  const w = asset.width ?? (asset.kind === 'backdrop' ? 640 : 16);
  const h = asset.height ?? (asset.kind === 'backdrop' ? 360 : 16);

  const totalFrames = asset.kind === 'sprite' && asset.frames ? asset.frames.length : 0;
  const states = asset.kind === 'sprite' ? asset.animStates ?? [] : [];
  const hasMultiStates = states.length > 1;
  const safeStateIdx = states.length > 0 ? Math.min(stateIdx, states.length - 1) : 0;
  const activeState = states[safeStateIdx];

  const rangeStart = activeState
    ? Math.max(0, Math.min(Math.max(0, totalFrames - 1), activeState.startFrame))
    : 0;
  const rangeEnd = activeState
    ? Math.max(rangeStart, Math.min(Math.max(0, totalFrames - 1), activeState.endFrame))
    : Math.max(0, totalFrames - 1);
  const clipFrameCount = totalFrames > 0 ? rangeEnd - rangeStart + 1 : 0;
  const isAnimatedSprite = clipFrameCount > 1;
  const fps = Math.max(1, Math.min(24, activeState?.fps ?? asset.animFps ?? 8));
  const activeFrameIdx = totalFrames > 0 ? rangeStart + (frameOffset % clipFrameCount) : 0;

  useEffect(() => {
    setFrameOffset(0);
  }, [safeStateIdx, asset.id]);

  useEffect(() => {
    if (!hovered || !isAnimatedSprite) {
      setFrameOffset(0);
      return;
    }
    const timer = window.setInterval(() => {
      setFrameOffset((prev) => (prev + 1) % clipFrameCount);
    }, Math.round(1000 / fps));
    return () => window.clearInterval(timer);
  }, [hovered, isAnimatedSprite, clipFrameCount, fps]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const activeLayers =
      totalFrames > 0 && asset.frames?.[activeFrameIdx]
        ? asset.frames[activeFrameIdx]
        : asset.layers;
    const layers = deserializePaintLayers(activeLayers, w, h);
    const flat = compositeLayersToBuffer(layers, w, h);
    const img = ctx.createImageData(w, h);
    blitBufferToImageData(flat, img);
    ctx.putImageData(img, 0, 0);
  }, [asset.layers, asset.frames, activeFrameIdx, totalFrames, w, h]);

  const cycleState = (delta: number, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (states.length <= 1) return;
    setStateIdx((prev) => (prev + delta + states.length) % states.length);
  };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative flex h-20 w-full items-center justify-center overflow-hidden rounded-lg border border-[var(--craft-divider)]"
      style={{
        backgroundImage:
          'linear-gradient(45deg, #2A2238 25%, transparent 25%), linear-gradient(-45deg, #2A2238 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #2A2238 75%), linear-gradient(-45deg, transparent 75%, #2A2238 75%)',
        backgroundSize: '10px 10px',
        backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0px',
        backgroundColor: '#20192D',
      }}
    >
      <canvas
        ref={canvasRef}
        style={{ imageRendering: 'pixelated' }}
        className={
          asset.kind === 'backdrop'
            ? 'h-full w-full object-contain'
            : 'max-h-[68px] max-w-[68px] h-full w-auto object-contain'
        }
      />
      {hasMultiStates && (
        <>
          <button
            type="button"
            onClick={(e) => cycleState(-1, e)}
            onDoubleClick={(e) => e.stopPropagation()}
            title="Previous animation state"
            aria-label="Previous animation state"
            className="absolute left-1 top-1/2 -translate-y-1/2 flex h-5 w-4 items-center justify-center rounded bg-[#10141F]/80 text-slate-200 hover:bg-[var(--craft-accent)] hover:text-white transition-colors cursor-pointer"
          >
            <ChevronLeft size={10} />
          </button>
          <button
            type="button"
            onClick={(e) => cycleState(1, e)}
            onDoubleClick={(e) => e.stopPropagation()}
            title="Next animation state"
            aria-label="Next animation state"
            className="absolute right-1 top-1/2 -translate-y-1/2 flex h-5 w-4 items-center justify-center rounded bg-[#10141F]/80 text-slate-200 hover:bg-[var(--craft-accent)] hover:text-white transition-colors cursor-pointer"
          >
            <ChevronRight size={10} />
          </button>
          <span className="pointer-events-none absolute bottom-1 left-1 max-w-[54%] truncate rounded bg-[#10141F]/80 px-1 py-[1px] font-mono-tech text-[8px] font-semibold uppercase text-cyan-200">
            {activeState?.name || `ST ${safeStateIdx + 1}`}
          </span>
        </>
      )}
      <span className="pointer-events-none absolute bottom-1 right-1 rounded bg-[#10141F]/80 px-1 py-[1px] font-mono-tech text-[9px] font-semibold text-slate-100">
        {isAnimatedSprite && hovered
          ? `F${(frameOffset % clipFrameCount) + 1}/${clipFrameCount}`
          : (
              <>
                {w}×{h}
                {!hasMultiStates && states.length === 1
                  ? ` · 1 st`
                  : !hasMultiStates && totalFrames > 1
                    ? ` · ${totalFrames}f`
                    : ''}
              </>
            )}
      </span>
    </div>
  );
}

interface InlineEditorDraft {
  id?: string;
  kind: 'text' | 'code';
  name: string;
  textBody: string;
}

function BitmapFontCardPreview({ asset }: { asset: ProjectAsset }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sample = (asset.fontText || asset.name || 'PULSAR 16').slice(0, 16);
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
    canvas.width = Math.max(56, metrics.width + 8);
    canvas.height = Math.max(22, metrics.height + 6);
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
      className="max-h-[42px] max-w-full object-contain [image-rendering:pixelated]"
    />
  );
}

export function CraftAssetsApp({
  projectTitle,
  assets,
  libraryAssets,
  confirmAssetOverwrite = true,
  onToggleConfirmAssetOverwrite,
  coverAssetId,
  onUpsertAsset,
  onDeleteAsset,
  onRenameAsset,
  onDuplicateAsset,
  onApplyToStage,
  onEditInTool,
  onEditHitbox,
  onCreateInPaint,
  onOpenMapTool,
  onOpenMusicTool,
  onOpenSfxTool,
  onOpenWaveTool,
  onSaveToLibraryFolder,
  onNotify,
}: CraftAssetsAppProps) {
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [playingMusicId, setPlayingMusicId] = useState<string | null>(null);
  const [musicStep, setMusicStep] = useState(0);
  const [inlineDraft, setInlineDraft] = useState<InlineEditorDraft | null>(null);
  const [replaceTargetAsset, setReplaceTargetAsset] = useState<ProjectAsset | null>(null);
  const [pendingDropOverwrite, setPendingDropOverwrite] = useState<{
    existing: ProjectAsset;
    incoming: LibraryAsset;
  } | null>(null);
  const [dropDontAskAgain, setDropDontAskAgain] = useState(false);
  const [showCreateMenu, setShowCreateMenu] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const createMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showCreateMenu) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (createMenuRef.current && !createMenuRef.current.contains(e.target as Node)) {
        setShowCreateMenu(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setShowCreateMenu(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showCreateMenu]);

  useEffect(() => {
    if (!inlineDraft) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setInlineDraft(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [inlineDraft]);

  const playingMusicAsset = useMemo(
    () => (playingMusicId ? assets.find((a) => a.id === playingMusicId) ?? null : null),
    [assets, playingMusicId]
  );

  // Audition a saved 4-Ch Music Loop (or full Amiga .MOD) directly inside the Asset Container
  useEffect(() => {
    if (!playingMusicAsset || playingMusicAsset.kind !== 'music') return;
    if (isModMusicAsset(playingMusicAsset) && playingMusicAsset.audioDataUrl) {
      const buf = modDataUrlToArrayBuffer(playingMusicAsset.audioDataUrl);
      if (buf) {
        try {
          const ctx = proTrackerEngine.ensureContext();
          const parsed = parseMODFile(ctx, buf);
          proTrackerEngine.setSongLoop(true);
          proTrackerEngine.start(parsed, 0, 0);
          return () => {
            proTrackerEngine.stop();
          };
        } catch {
          // fall through to 16-step preview if invalid MOD
        }
      }
    }
    const charGrid = patternRowsToCharGrid(playingMusicAsset.patternRows);
    const bpm = playingMusicAsset.bpm ?? 124;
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
  }, [playingMusicAsset]);

  const counts = useMemo(() => {
    const map: Record<CategoryFilter, number> = {
      all: assets.length,
      sprite: 0,
      tile: 0,
      backdrop: 0,
      sfx: 0,
      music: 0,
      font: 0,
      code: 0,
      text: 0,
      sample: 0,
    };
    for (const a of assets) {
      map[a.kind] = (map[a.kind] ?? 0) + 1;
    }
    return map;
  }, [assets]);

  const filteredAssets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets.filter((a) => {
      if (category !== 'all' && a.kind !== category) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.kind.toLowerCase().includes(q) ||
        (a.fontText && a.fontText.toLowerCase().includes(q)) ||
        (a.textBody && a.textBody.toLowerCase().includes(q))
      );
    });
  }, [assets, category, query]);

  const handleDragStart = (asset: ProjectAsset, e: React.DragEvent<HTMLDivElement>) => {
    e.dataTransfer.setData(
      ASSET_DRAG_MIME,
      JSON.stringify({ assetId: asset.id, kind: asset.kind, name: asset.name })
    );
    e.dataTransfer.setData(
      LIBRARY_ASSET_DRAG_MIME,
      serializeLibraryAssetDragData({ source: 'project', asset })
    );
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleOpenAsset = (asset: ProjectAsset) => {
    if (asset.kind === 'code' && !asset.stageConfig && !asset.blocklyJson) {
      setInlineDraft({
        id: asset.id,
        kind: 'code',
        name: asset.name,
        textBody: asset.textBody ?? '',
      });
      return;
    }
    onEditInTool(asset);
  };

  const startCreateInline = (kind: 'text' | 'code') => {
    setShowCreateMenu(false);
    setInlineDraft({
      kind,
      name: kind === 'text' ? `Note ${counts.text + 1}` : `Snippet ${counts.code + 1}`,
      textBody:
        kind === 'code'
          ? 'on_vblank_60hz():\n  # Custom script note\n  sprite.speed = 5'
          : '',
    });
  };

  const saveInlineDraft = () => {
    if (!inlineDraft) return;
    const name = inlineDraft.name.trim() || 'Untitled Asset';
    onUpsertAsset({
      id: inlineDraft.id,
      kind: inlineDraft.kind,
      name,
      textBody: inlineDraft.textBody,
    });
    setInlineDraft(null);
  };

  const playAssetAudio = (asset: ProjectAsset) => {
    if (asset.audioDataUrl && soundEngine.playAudioDataUrl(asset.audioDataUrl, asset.name)) {
      return;
    }
    if (asset.sfxParams) {
      soundEngine.playSfxParams(asset.sfxParams, asset.name);
      return;
    }
    if (asset.kind === 'sfx') {
      soundEngine.playGameSfx(asset.sfxKind ?? 'jump');
    } else {
      soundEngine.playSample(
        asset.sampleWaveform ?? 'square',
        asset.sampleFreq ?? 440,
        asset.sampleDurationMs ?? 180
      );
    }
  };

  const renderAssetPreview = (asset: ProjectAsset) => {
    if (asset.kind === 'sprite' || asset.kind === 'backdrop') {
      return <PixelAssetThumb asset={asset} />;
    }

    if (asset.kind === 'tile' || asset.kind === 'sfx' || asset.kind === 'code') {
      return <AssetPreviewThumb asset={asset} sizeVariant="card" />;
    }

    if (asset.kind === 'music') {
      const isMod = isModMusicAsset(asset);
      const grid = patternRowsToGrid(asset.patternRows);
      const isPlaying = playingMusicId === asset.id;
      return (
        <div className="relative flex h-20 w-full flex-col justify-between rounded-lg border border-[var(--craft-divider)] bg-[#131A26] p-2">
          {isMod ? (
            <div className="flex items-center justify-between gap-1 pt-0.5">
              <div className="flex items-center gap-1.5 text-emerald-300">
                <Music4 size={16} className={isPlaying ? 'animate-pulse text-amber-300' : ''} />
                <span className="font-mono-tech text-[9px] font-bold uppercase tracking-wider text-emerald-200">
                  Amiga Module
                </span>
              </div>
              <span className="rounded-[3px] border border-emerald-400/50 bg-emerald-500/20 px-1 py-[1px] font-mono-tech text-[8px] font-bold text-emerald-300">
                .MOD
              </span>
            </div>
          ) : (
            <div className="flex flex-col gap-[3px]">
              {grid.map((row, rIdx) => (
                <div key={rIdx} className="grid grid-cols-16 gap-[2px]">
                  {row.map((on, sIdx) => (
                    <span
                      key={sIdx}
                      className={`h-2 rounded-[1px] ${
                        on
                          ? isPlaying && musicStep === sIdx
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
            <span className="font-mono-tech text-[9px] font-semibold text-emerald-300">
              {isMod ? `${asset.bpm ?? 125} BPM · 4-CH MOD` : `${asset.bpm ?? 124} BPM · 4-CH`}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPlayingMusicId((cur) => (cur === asset.id ? null : asset.id));
              }}
              className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-bold cursor-pointer ${
                isPlaying
                  ? 'bg-rose-500 text-white'
                  : 'bg-emerald-600 text-white hover:bg-emerald-500'
              }`}
            >
              {isPlaying ? <Square size={8} /> : <Play size={8} />}
              <span>{isPlaying ? 'Stop' : 'Play'}</span>
            </button>
          </div>
        </div>
      );
    }

    if (asset.kind === 'font') {
      const idx = asset.fontColorIndex ?? 9;
      const fg = getEhbColor(idx);
      const sh = getEhbColor(getHalfbriteIndex(idx));
      return (
        <div className="flex h-20 w-full flex-col items-center justify-center overflow-hidden rounded-lg border border-[var(--craft-divider)] bg-[#10141F] px-2">
          {asset.fontGlyphs ? (
            <BitmapFontCardPreview asset={asset} />
          ) : (
            <span
              style={{
                color: fg.hex,
                textShadow: `2px 2px 0px ${sh.hex}`,
              }}
              className="max-w-full truncate font-mono-tech text-sm font-extrabold tracking-wider uppercase"
            >
              {asset.fontText || asset.name}
            </span>
          )}
          <span className="mt-1 font-mono-tech text-[9px] text-slate-400">
            {asset.fontGlyphs
              ? `Bitmap ${asset.fontGlyphW ?? 8}×${asset.fontGlyphH ?? 8} · #${String(idx).padStart(2, '0')}`
              : `EHB #${String(idx).padStart(2, '0')}`}
          </span>
        </div>
      );
    }

    if (asset.kind === 'sample') {
      const wf = asset.sampleWaveform ?? 'square';
      const freq = asset.sampleFreq ?? 440;
      const dur = asset.sampleDurationMs ?? 180;
      return (
        <div className="relative flex h-20 w-full flex-col items-center justify-center gap-1 rounded-lg border border-[var(--craft-divider)] bg-[var(--craft-elevated)]/70">
          {asset.audioDataUrl && (
            <span className="pointer-events-none absolute right-1 top-1 rounded-[3px] border border-sky-500/40 bg-sky-500/20 px-1 py-[1px] font-mono-tech text-[8px] font-bold text-sky-300">
              WAV
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              playAssetAudio(asset);
            }}
            className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[color-mix(in_srgb,var(--craft-ink-border)_68%,transparent)] bg-[var(--craft-accent-soft)] text-[var(--craft-accent-ink)] hover:brightness-110 active:scale-95 transition-all cursor-pointer"
            title="Play Sample"
          >
            <Waves size={15} />
          </button>
          <span className="font-mono-tech text-[9px] font-semibold uppercase text-[var(--craft-text-muted)]">
            {asset.audioDataUrl ? `WAV · ${dur}ms` : `${wf} · ${freq}Hz · ${dur}ms`}
          </span>
        </div>
      );
    }

    // Text / Notes
    return (
      <div className="h-20 w-full overflow-hidden rounded-lg border border-[var(--craft-divider)] bg-[var(--craft-surface)] p-2 text-[10px] leading-snug text-[var(--craft-text-muted)]">
        <p className="line-clamp-4 whitespace-pre-wrap">
          {asset.textBody || 'Empty text note...'}
        </p>
      </div>
    );
  };

  return (
    <div className="relative flex h-full min-h-0 w-full overflow-hidden bg-[var(--craft-bg)] text-[var(--craft-text)] select-none">
      {/* Left Icon-Separated Category Rail */}
      <aside className="flex w-[132px] shrink-0 flex-col border-r border-[var(--craft-divider)] bg-[var(--craft-surface)]/80 p-2">
        <div className="mb-2 px-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-tight text-[var(--craft-text)]">
            <Archive size={13} className="text-[var(--craft-accent-ink)] shrink-0" />
            <span className="truncate">{projectTitle}</span>
          </div>
          <p className="font-mono-tech text-[9px] text-[var(--craft-text-muted)]">
            {assets.length} / 48 assets
          </p>
        </div>

        <nav className="craft-scroll flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = category === cat.id;
            const count = counts[cat.id];
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-left text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--craft-accent)] text-white shadow-xs'
                    : 'text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)]'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <Icon
                    size={13}
                    className={active ? 'text-white shrink-0' : `${cat.accentClass} shrink-0`}
                  />
                  <span className="truncate">{cat.label}</span>
                </span>
                <span
                  className={`font-mono-tech text-[10px] ${
                    active ? 'text-white/80' : 'text-[var(--craft-text-muted)]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Asset Bin Workspace */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Top Toolbar */}
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--craft-divider)] bg-[var(--craft-topbar)] px-3 py-2">
          <div className="neu-inset-sm flex min-w-0 flex-1 max-w-[260px] items-center gap-1.5 px-2 py-1">
            <Search size={12} className="text-[var(--craft-text-muted)] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter assets..."
              className="w-full bg-transparent text-[11px] text-[var(--craft-text)] placeholder:text-[var(--craft-text-muted)] outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
              >
                <X size={11} />
              </button>
            )}
          </div>

          <div ref={createMenuRef} className="relative flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowCreateMenu((v) => !v)}
              className="neu-btn flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[var(--craft-text)] cursor-pointer"
            >
              <Plus size={12} className="text-[var(--craft-accent-ink)]" />
              <span>Add</span>
            </button>

            {showCreateMenu && (
              <div
                data-esc-local="true"
                className="neu-window absolute right-0 top-8 z-30 w-48 p-1"
              >
                {onCreateInPaint && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCreateMenu(false);
                        onCreateInPaint('sprite');
                      }}
                      className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px] font-semibold hover:bg-[var(--craft-accent-soft)] cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles size={12} className="shrink-0 text-[#F06E1E]" />
                      <span>New Sprite</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCreateMenu(false);
                        onCreateInPaint('tile');
                      }}
                      className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px] hover:bg-[var(--craft-accent-soft)] cursor-pointer whitespace-nowrap"
                    >
                      <Grid2x2 size={12} className="shrink-0 text-[#14B8A6]" />
                      <span>New Tile Sheet</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCreateMenu(false);
                        onCreateInPaint('backdrop');
                      }}
                      className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px] hover:bg-[var(--craft-accent-soft)] cursor-pointer whitespace-nowrap"
                    >
                      <ImageIcon size={12} className="shrink-0 text-[#38BDF8]" />
                      <span>New Backdrop</span>
                    </button>
                  </>
                )}
                {onOpenMapTool && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateMenu(false);
                      onOpenMapTool();
                    }}
                    className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px] hover:bg-[var(--craft-accent-soft)] cursor-pointer whitespace-nowrap"
                  >
                    <MapIcon size={12} className="shrink-0 text-[#D97706]" />
                    <span>New Map</span>
                  </button>
                )}
                {(onCreateInPaint || onOpenMapTool) && (
                  <div className="my-1 h-px bg-[var(--craft-divider)]" />
                )}
                {onOpenMusicTool && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateMenu(false);
                      onOpenMusicTool();
                    }}
                    className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px] hover:bg-[var(--craft-accent-soft)] cursor-pointer whitespace-nowrap"
                  >
                    <Music4 size={12} className="shrink-0 text-[#22C55E]" />
                    <span>New Music</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateMenu(false);
                    onOpenSfxTool?.();
                  }}
                  className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px] font-semibold hover:bg-[var(--craft-accent-soft)] cursor-pointer whitespace-nowrap"
                >
                  <Zap size={12} className="shrink-0 text-[#F59E0B]" />
                  <span>New SFX</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateMenu(false);
                    onOpenWaveTool?.(false);
                  }}
                  className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px] hover:bg-[var(--craft-accent-soft)] cursor-pointer whitespace-nowrap"
                >
                  <Waves size={12} className="shrink-0 text-[#38BDF8]" />
                  <span>New Wave</span>
                </button>
                <div className="my-1 h-px bg-[var(--craft-divider)]" />
                <button
                  type="button"
                  onClick={() => startCreateInline('text')}
                  className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px] hover:bg-[var(--craft-accent-soft)] cursor-pointer whitespace-nowrap"
                >
                  <FileText size={12} className="shrink-0 text-[var(--craft-text)]" />
                  <span>New Text / Note</span>
                </button>
                <button
                  type="button"
                  onClick={() => startCreateInline('code')}
                  className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px] hover:bg-[var(--craft-accent-soft)] cursor-pointer whitespace-nowrap"
                >
                  <Code2 size={12} className="shrink-0 text-[#F06E1E]" />
                  <span>New Code Block</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Asset Cards Grid (accepts drops from PULSAR Folders / Explorer) */}
        <div
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes(LIBRARY_ASSET_DRAG_MIME)) {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
              if (!dropActive) setDropActive(true);
            }
          }}
          onDragLeave={(e) => {
            if (dropActive && !e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setDropActive(false);
            }
          }}
          onDrop={(e) => {
            setDropActive(false);
            const payload = parseLibraryAssetDragData(e.dataTransfer);
            if (!payload || payload.source !== 'library') return;
            e.preventDefault();
            if (isWallpaperLibraryAsset(payload.asset)) {
              onNotify?.('Wallpapers cannot be copied to project Assets (wrong resolution).');
              return;
            }
            const norm = (n: string) => n.trim().replace(/\.mod$/i, '').toLowerCase();
            const existing = assets.find(
              (a) => a.kind === payload.asset.kind && norm(a.name) === norm(payload.asset.name)
            );
            if (existing) {
              if (confirmAssetOverwrite) {
                setDropDontAskAgain(false);
                setPendingDropOverwrite({ existing, incoming: payload.asset });
                return;
              }
              const { id: _id, updatedAtMs: _ts, ...rest } = payload.asset;
              const replaced = onUpsertAsset({ ...rest, id: existing.id });
              if (replaced) {
                onNotify?.(`Replaced "${replaced.name}" in "${projectTitle}" Assets.`);
              }
              return;
            }
            const saved = onUpsertAsset({ ...payload.asset, id: undefined });
            if (saved) {
              onNotify?.(`Added "${saved.name}" to "${projectTitle}" Assets.`);
            }
          }}
          className={`craft-scroll min-h-0 flex-1 overflow-y-auto p-3 transition-colors ${
            dropActive ? 'ring-2 ring-inset ring-[var(--craft-accent)] bg-[var(--craft-drop-bg)]' : ''
          }`}
        >
          {filteredAssets.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
              <Archive size={28} className="text-[var(--craft-text-muted)] opacity-50" />
              <p className="text-xs font-semibold text-[var(--craft-text)]">
                {category === 'tile'
                  ? 'No Tile Sheets yet'
                  : 'No assets in this category yet'}
              </p>
              <p className="max-w-[280px] text-[11px] text-[var(--craft-text-muted)]">
                {category === 'tile'
                  ? 'Paint pre-framed 16×16 Tile Sheets in Paint and save them as one TILE asset for Stage Tilemaps.'
                  : 'Send sprites, tiles, backdrops, loops, fonts or scripts from Paint, Music, Fonts or Blocks directly into this project container.'}
              </p>
              {onCreateInPaint &&
                (category === 'tile' || category === 'sprite' || category === 'backdrop') && (
                  <button
                    type="button"
                    onClick={() => onCreateInPaint(category)}
                    className="mt-1 flex items-center gap-1.5 rounded-lg bg-[var(--craft-accent)] px-3 py-1.5 text-xs font-semibold text-white hover:brightness-110 cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>
                      {category === 'tile'
                        ? 'Draw New Tile Sheet in Paint'
                        : category === 'sprite'
                          ? 'Draw New Sprite in Paint'
                          : 'Draw New Backdrop in Paint'}
                    </span>
                  </button>
                )}
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(172px,1fr))] gap-2.5">
              {filteredAssets.map((asset) => {
                const isRenaming = renamingId === asset.id;
                const canSendToStage = asset.kind !== 'text';
                const isDiskCover =
                  (asset.kind === 'sprite' || asset.kind === 'tile' || asset.kind === 'backdrop') &&
                  coverAssetId === asset.id;
                return (
                  <div
                    key={asset.id}
                    draggable={!isRenaming}
                    onDragStart={(e) => {
                      if (isRenaming) {
                        e.preventDefault();
                        return;
                      }
                      handleDragStart(asset, e);
                    }}
                    onDoubleClick={() => {
                      if (!isRenaming) handleOpenAsset(asset);
                    }}
                    className={`group neu-panel flex flex-col gap-1.5 p-2 transition-transform ${
                      isDiskCover ? 'ring-2 ring-amber-400/80' : ''
                    } ${
                      isRenaming ? 'cursor-default' : 'hover:-translate-y-0.5 cursor-grab active:cursor-grabbing'
                    }`}
                  >
                    <div className="relative">
                      {renderAssetPreview(asset)}
                      {isDiskCover && (
                        <span className="pointer-events-none absolute left-1 top-1 border border-[var(--craft-ink-border)] bg-amber-400 px-1 py-[1px] font-pixel text-[7px] font-bold leading-none text-slate-950 shadow-xs">
                          DISK COVER
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-1 min-w-0">
                      {isRenaming ? (
                        <input
                          autoFocus
                          data-esc-local="true"
                          value={renameText}
                          onChange={(e) => setRenameText(e.target.value)}
                          onBlur={() => {
                            if (renameText.trim()) {
                              onRenameAsset(asset.id, renameText);
                            }
                            setRenamingId(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') e.currentTarget.blur();
                            if (e.key === 'Escape') {
                              e.stopPropagation();
                              setRenamingId(null);
                            }
                          }}
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => e.stopPropagation()}
                          className="neu-inset-sm min-w-0 flex-1 px-1.5 py-0.5 text-[11px] font-semibold outline-none"
                        />
                      ) : (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            setRenamingId(asset.id);
                            setRenameText(asset.name);
                          }}
                          title="Click to rename"
                          className="min-w-0 flex-1 truncate text-[11px] font-bold text-[var(--craft-text)] hover:text-[var(--craft-accent)] cursor-text"
                        >
                          {asset.name}
                        </span>
                      )}
                      <span className="shrink-0 font-mono-tech text-[9px] uppercase text-[var(--craft-text-muted)]">
                        {asset.kind}
                      </span>
                    </div>

                    {/* Compact Card Actions: Stage & Edit side-by-side, utility icons below */}
                    <div className="flex flex-col gap-1 pt-0.5">
                      <div className="flex items-center gap-1">
                        {canSendToStage && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onApplyToStage(asset);
                            }}
                            title="Apply / Trigger on Stage"
                            className="flex flex-1 items-center justify-center gap-1 rounded-md bg-[var(--craft-accent)] px-1.5 py-0.5 text-[10px] font-semibold text-white hover:brightness-110 active:scale-95 transition-all cursor-pointer"
                          >
                            <Send size={9} />
                            <span>Stage</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenAsset(asset);
                          }}
                          title="Open / Edit in Tool"
                          className="flex flex-1 items-center justify-center gap-1 rounded-md border border-[var(--craft-divider)] bg-[var(--craft-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)] hover:text-[var(--craft-accent)] cursor-pointer"
                        >
                          <Pencil size={9} />
                          <span>Edit</span>
                        </button>
                      </div>

                      <div className="flex items-center justify-end gap-1 pt-0.5 border-t border-[var(--craft-divider)]/60">
                        {libraryAssets && libraryAssets.length > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setReplaceTargetAsset(asset);
                            }}
                            title="Change / Replace from Explorer Assets"
                            aria-label={`Replace ${asset.name} from Explorer`}
                            className="flex h-5 items-center gap-0.5 rounded px-1 text-[9px] font-semibold text-[var(--craft-accent-ink)] hover:bg-[var(--craft-accent-soft)] cursor-pointer mr-auto"
                          >
                            <RefreshCw size={9} />
                            <span>Change</span>
                          </button>
                        )}
                        {onEditHitbox && (asset.kind === 'sprite' || asset.kind === 'tile') && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditHitbox(asset);
                            }}
                            title="Edit Collision Hitbox"
                            aria-label={`Edit hitbox for ${asset.name}`}
                            className="flex h-5 w-5 items-center justify-center rounded text-cyan-500 hover:bg-cyan-500/15 hover:text-cyan-400 cursor-pointer"
                          >
                            <Crosshair size={10} />
                          </button>
                        )}
                        {onSaveToLibraryFolder && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const { id: _ignoreId, updatedAtMs: _ignoreTs, ...draft } = asset;
                              onSaveToLibraryFolder(draft);
                            }}
                            title="Save to PULSAR Folder (reusable across projects)"
                            aria-label={`Save ${asset.name} to PULSAR Folder`}
                            className="flex h-5 w-5 items-center justify-center rounded text-[var(--craft-text-muted)] hover:bg-[var(--craft-accent-soft)] hover:text-[var(--craft-accent)] cursor-pointer"
                          >
                            <FolderPlus size={10} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicateAsset(asset.id);
                          }}
                          title="Duplicate Asset"
                          aria-label={`Duplicate ${asset.name}`}
                          className="flex h-5 w-5 items-center justify-center rounded text-[var(--craft-text-muted)] hover:bg-[var(--craft-accent-soft)] hover:text-[var(--craft-accent)] cursor-pointer"
                        >
                          <Copy size={10} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (playingMusicId === asset.id) setPlayingMusicId(null);
                            onDeleteAsset(asset.id);
                          }}
                          title="Delete Asset"
                          aria-label={`Delete ${asset.name}`}
                          className="flex h-5 w-5 items-center justify-center text-[var(--craft-text-muted)] hover:bg-rose-500/15 hover:text-[var(--craft-danger)] cursor-pointer"
                        >
                          <Trash2 size={10} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Subtle Drag & Drop Hint Footer */}
        <footer className="flex shrink-0 items-center justify-between border-t border-[var(--craft-divider)] bg-[var(--craft-topbar)]/80 px-3 py-1 font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
          <span>Drag onto Stage, Paint, or PULSAR Folders · Double-click to edit</span>
          <span>{filteredAssets.length} shown</span>
        </footer>
      </div>

      {/* Inline Editor Modal for Text / Code assets */}
      {inlineDraft && (
        <div
          data-esc-local="true"
          className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-[1px]"
          onClick={() => setInlineDraft(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="neu-window w-full max-w-[400px] overflow-hidden"
          >
            <div className="craft-titlebar-active flex items-center justify-between px-3 py-2">
              <span className="text-xs font-bold text-slate-100">
                {inlineDraft.id ? 'Edit' : 'New'}{' '}
                {inlineDraft.kind === 'text' ? 'Text / Note' : 'Code Block'}
              </span>
              <button
                type="button"
                onClick={() => setInlineDraft(null)}
                className="flex h-5 w-5 items-center justify-center rounded text-slate-300 hover:text-white cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>

            <div className="space-y-3 p-3.5">
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase text-[var(--craft-text-muted)]">
                  Asset Name
                </label>
                <input
                  type="text"
                  maxLength={48}
                  value={inlineDraft.name}
                  onChange={(e) =>
                    setInlineDraft({ ...inlineDraft, name: e.target.value })
                  }
                  className="neu-inset-sm w-full px-2.5 py-1.5 text-xs font-semibold outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase text-[var(--craft-text-muted)]">
                  {inlineDraft.kind === 'code' ? 'Script / Code' : 'Content'}
                </label>
                <textarea
                  rows={6}
                  maxLength={4000}
                  value={inlineDraft.textBody}
                  onChange={(e) =>
                    setInlineDraft({ ...inlineDraft, textBody: e.target.value })
                  }
                  className="neu-inset-sm w-full resize-none p-2 font-mono-tech text-[11px] outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setInlineDraft(null)}
                  className="neu-btn px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveInlineDraft}
                  className="rounded-[6px] bg-[var(--craft-accent)] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Save to Project
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Replace / Change Project Asset from Explorer Library */}
      {replaceTargetAsset && (
        <div
          data-esc-local="true"
          className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[1px]"
          onClick={() => setReplaceTargetAsset(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="neu-window flex max-h-[82%] w-full max-w-[420px] flex-col overflow-hidden"
          >
            <div className="craft-titlebar-active flex items-center justify-between px-3 py-2">
              <span className="truncate text-xs font-bold text-slate-100">
                Change &quot;{replaceTargetAsset.name}&quot; ({replaceTargetAsset.kind})
              </span>
              <button
                type="button"
                onClick={() => setReplaceTargetAsset(null)}
                className="flex h-5 w-5 items-center justify-center rounded text-slate-300 hover:text-white cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>
            <div className="craft-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
              {(() => {
                const candidates = (libraryAssets ?? [])
                  .filter(
                    (la) =>
                      la.kind === replaceTargetAsset.kind && !isWallpaperLibraryAsset(la)
                  )
                  .sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
                if (candidates.length === 0) {
                  return (
                    <p className="py-6 text-center text-xs text-[var(--craft-text-muted)]">
                      No matching {replaceTargetAsset.kind} assets found in Explorer &gt; ASSETS.
                    </p>
                  );
                }
                return candidates.map((cand) => (
                  <button
                    key={cand.id}
                    type="button"
                    onClick={() => {
                      const { id: _id, updatedAtMs: _ts, folderId: _fid, ...rest } = cand;
                      const updated = onUpsertAsset({ ...rest, id: replaceTargetAsset.id });
                      if (updated) {
                        onNotify?.(
                          `Updated "${replaceTargetAsset.name}" from Explorer ("${cand.name}").`
                        );
                      }
                      setReplaceTargetAsset(null);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-md border border-[var(--craft-divider)] bg-[var(--craft-surface)] px-2.5 py-2 text-left hover:border-[var(--craft-accent)] hover:bg-[var(--craft-accent-soft)] cursor-pointer"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <RefreshCw size={11} className="shrink-0 text-[var(--craft-accent)]" />
                      <span className="truncate text-xs font-semibold text-[var(--craft-text)]">
                        {cand.name}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono-tech text-[9.5px] text-[var(--craft-text-muted)]">
                      {cand.bpm ? `${cand.bpm} BPM` : cand.width && cand.height ? `${cand.width}×${cand.height}` : cand.kind.toUpperCase()}
                    </span>
                  </button>
                ));
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Drag & drop same-name overwrite confirmation */}
      {pendingDropOverwrite && (
        <div
          data-esc-local="true"
          className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[1px]"
          onClick={() => setPendingDropOverwrite(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="neu-window w-full max-w-[380px] overflow-hidden"
          >
            <div className="craft-titlebar-active flex items-center justify-between px-3 py-2">
              <span className="text-xs font-bold text-slate-100">Asset Already Exists</span>
              <button
                type="button"
                onClick={() => setPendingDropOverwrite(null)}
                className="flex h-5 w-5 items-center justify-center rounded text-slate-300 hover:text-white cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>
            <div className="space-y-3 p-3.5">
              <p className="text-xs leading-relaxed text-[var(--craft-text)]">
                <strong>&quot;{pendingDropOverwrite.existing.name}&quot;</strong> is already in{' '}
                <strong>{projectTitle}</strong>. Replace it with the version from Explorer?
              </p>
              <label className="inline-flex items-center gap-2 font-mono-tech text-[10px] text-[var(--craft-text-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={dropDontAskAgain}
                  onChange={(e) => setDropDontAskAgain(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--craft-accent)]"
                />
                <span>Don&apos;t ask again (re-enable in Preferences)</span>
              </label>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPendingDropOverwrite(null)}
                  className="neu-btn px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const saved = onUpsertAsset({ ...pendingDropOverwrite.incoming, id: undefined });
                    if (saved) {
                      onNotify?.(`Added copy "${saved.name}" to "${projectTitle}" Assets.`);
                    }
                    setPendingDropOverwrite(null);
                  }}
                  className="neu-btn px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  Add Copy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (dropDontAskAgain && confirmAssetOverwrite && onToggleConfirmAssetOverwrite) {
                      onToggleConfirmAssetOverwrite();
                    }
                    const { id: _id, updatedAtMs: _ts, folderId: _fid, ...rest } =
                      pendingDropOverwrite.incoming;
                    const replaced = onUpsertAsset({
                      ...rest,
                      id: pendingDropOverwrite.existing.id,
                    });
                    if (replaced) {
                      onNotify?.(`Replaced "${replaced.name}" in "${projectTitle}" Assets.`);
                    }
                    setPendingDropOverwrite(null);
                  }}
                  className="rounded-[6px] bg-[var(--craft-accent)] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Replace
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
