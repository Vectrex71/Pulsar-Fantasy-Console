import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crosshair,
  Grid2x2,
  Layers,
  Maximize2,
  RotateCcw,
  Save,
  Scan,
  Sparkles,
} from 'lucide-react';
import type { PixelHitbox, PixelPoint, ProjectAsset } from '../../types/craft';
import {
  computeAlphaTrimHitbox,
  getFullHitbox,
  isFullHitbox,
  sanitizePixelHitbox,
  sanitizePixelPoint,
} from '../../lib/hitboxUtils';
import { TILE_SIZE } from '../../lib/tilemapCodec';
import { deserializePaintLayers } from '../../lib/layerCodec';
import {
  blitBufferToImageData,
  compositeLayersToBuffer,
} from './paint/paintEngine';
import {
  extractTileBrushEntries,
  type TileBrushEntry,
} from './map/tilemapEditorUtils';

interface CraftHitboxAppProps {
  assets: ProjectAsset[];
  assetRequest?: { asset: ProjectAsset; nonce: number } | null;
  onUpsertAsset: (
    input: Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string }
  ) => ProjectAsset | null;
  onNotify?: (msg: string) => void;
}

type HitboxTab = 'sprites' | 'tiles';
type DragHandle =
  | 'move'
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w';

function MiniTilePreview({
  asset,
  tileIndex,
  hitbox,
}: {
  asset: ProjectAsset;
  tileIndex: number | null;
  hitbox?: PixelHitbox;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const srcW = asset.width ?? TILE_SIZE;
  const srcH = asset.height ?? TILE_SIZE;
  const drawW = tileIndex !== null ? TILE_SIZE : srcW;
  const drawH = tileIndex !== null ? TILE_SIZE : srcH;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = drawW;
    canvas.height = drawH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, drawW, drawH);

    const frameLayers = asset.frames?.[0] ?? asset.layers;
    const layers = deserializePaintLayers(frameLayers, srcW, srcH);
    const flat = compositeLayersToBuffer(layers, srcW, srcH);

    const off = document.createElement('canvas');
    off.width = srcW;
    off.height = srcH;
    const octx = off.getContext('2d');
    if (octx) {
      const img = octx.createImageData(srcW, srcH);
      blitBufferToImageData(flat, img);
      octx.putImageData(img, 0, 0);
      if (tileIndex !== null) {
        const cols = Math.max(1, Math.floor(srcW / TILE_SIZE));
        const sx = (tileIndex % cols) * TILE_SIZE;
        const sy = Math.floor(tileIndex / cols) * TILE_SIZE;
        ctx.drawImage(off, sx, sy, TILE_SIZE, TILE_SIZE, 0, 0, TILE_SIZE, TILE_SIZE);
      } else {
        ctx.drawImage(off, 0, 0);
      }
    }

    if (hitbox && !isFullHitbox(hitbox, drawW, drawH)) {
      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = Math.max(1, Math.round(drawW / 16));
      ctx.strokeRect(
        hitbox.x + 0.5,
        hitbox.y + 0.5,
        Math.max(1, hitbox.w - 1),
        Math.max(1, hitbox.h - 1)
      );
    }
  }, [asset, tileIndex, drawW, drawH, srcW, srcH, hitbox]);

  return (
    <canvas
      ref={canvasRef}
      className="h-8 w-8 shrink-0 rounded-[4px] border border-[var(--craft-divider)] bg-[#0F172A] object-contain [image-rendering:pixelated]"
    />
  );
}

export const CraftHitboxApp: React.FC<CraftHitboxAppProps> = ({
  assets,
  assetRequest,
  onUpsertAsset,
  onNotify,
}) => {
  const sprites = useMemo(
    () => assets.filter((a) => a.kind === 'sprite'),
    [assets]
  );
  const tileAssets = useMemo(
    () => assets.filter((a) => a.kind === 'tile'),
    [assets]
  );
  const tileEntries = useMemo(
    () => extractTileBrushEntries(tileAssets),
    [tileAssets]
  );

  const [tab, setTab] = useState<HitboxTab>('sprites');
  const [selectedSpriteId, setSelectedSpriteId] = useState<string>(
    () => sprites[0]?.id ?? ''
  );
  const [selectedTileKey, setSelectedTileKey] = useState<string>(
    () => tileEntries[0]?.key ?? ''
  );
  const [activeFrameIdx, setActiveFrameIdx] = useState(0);
  const [showOnionFrames, setShowOnionFrames] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [draft, setDraft] = useState<PixelHitbox>({ x: 0, y: 0, w: 16, h: 16 });
  const [editMode, setEditMode] = useState<'box' | 'muzzle'>('box');
  const [anchorDraft, setAnchorDraft] = useState<PixelPoint | undefined>(undefined);
  const [copiedBox, setCopiedBox] = useState<PixelHitbox | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);

  const lastNonceRef = useRef<number>(0);

  // Incoming asset request from Assets / Explorer
  useEffect(() => {
    if (!assetRequest || assetRequest.nonce === lastNonceRef.current) return;
    lastNonceRef.current = assetRequest.nonce;
    const { asset } = assetRequest;
    if (asset.kind === 'sprite') {
      setTab('sprites');
      setSelectedSpriteId(asset.id);
    } else if (asset.kind === 'tile') {
      setTab('tiles');
      const match = tileEntries.find((t) => t.asset.id === asset.id);
      if (match) setSelectedTileKey(match.key);
    }
  }, [assetRequest, tileEntries]);

  // Keep selections valid when project changes
  useEffect(() => {
    if (sprites.length > 0 && !sprites.some((s) => s.id === selectedSpriteId)) {
      setSelectedSpriteId(sprites[0].id);
    }
  }, [sprites, selectedSpriteId]);

  useEffect(() => {
    if (tileEntries.length > 0 && !tileEntries.some((t) => t.key === selectedTileKey)) {
      setSelectedTileKey(tileEntries[0].key);
    }
  }, [tileEntries, selectedTileKey]);

  const activeSprite = useMemo(
    () => sprites.find((s) => s.id === selectedSpriteId) ?? null,
    [sprites, selectedSpriteId]
  );

  const activeTileEntry: TileBrushEntry | null = useMemo(
    () => tileEntries.find((t) => t.key === selectedTileKey) ?? null,
    [tileEntries, selectedTileKey]
  );

  const boundsW = tab === 'sprites' ? activeSprite?.width ?? 16 : TILE_SIZE;
  const boundsH = tab === 'sprites' ? activeSprite?.height ?? 16 : TILE_SIZE;

  const savedHitbox = useMemo<PixelHitbox>(() => {
    if (tab === 'sprites') {
      if (!activeSprite) return getFullHitbox(16, 16);
      return activeSprite.hitbox ?? getFullHitbox(boundsW, boundsH);
    }
    if (!activeTileEntry) return getFullHitbox(TILE_SIZE, TILE_SIZE);
    if (activeTileEntry.tileIndex !== null) {
      return (
        activeTileEntry.asset.tileHitboxes?.[activeTileEntry.tileIndex] ??
        getFullHitbox(TILE_SIZE, TILE_SIZE)
      );
    }
    return activeTileEntry.asset.hitbox ?? getFullHitbox(TILE_SIZE, TILE_SIZE);
  }, [tab, activeSprite, activeTileEntry, boundsW, boundsH]);

  const selectionSignature =
    tab === 'sprites' ? `s:${activeSprite?.id ?? ''}` : `t:${activeTileEntry?.key ?? ''}`;

  const savedAnchor = useMemo<PixelPoint | undefined>(() => {
    if (tab !== 'sprites' || !activeSprite?.anchor) return undefined;
    return sanitizePixelPoint(activeSprite.anchor, boundsW, boundsH);
  }, [tab, activeSprite, boundsW, boundsH]);

  // Sync draft whenever selection or savedHitbox/savedAnchor changes
  useEffect(() => {
    setDraft(savedHitbox);
    setAnchorDraft(savedAnchor);
    setActiveFrameIdx(0);
    if (tab === 'tiles') setEditMode('box');
  }, [
    tab,
    selectionSignature,
    savedHitbox.x,
    savedHitbox.y,
    savedHitbox.w,
    savedHitbox.h,
    savedAnchor?.x,
    savedAnchor?.y,
  ]);

  const isDirty =
    draft.x !== savedHitbox.x ||
    draft.y !== savedHitbox.y ||
    draft.w !== savedHitbox.w ||
    draft.h !== savedHitbox.h ||
    (tab === 'sprites' &&
      (anchorDraft?.x !== savedAnchor?.x || anchorDraft?.y !== savedAnchor?.y));

  // Compute composited pixel buffers for the active sprite (all frames) or active tile
  const pixelBuffers = useMemo<Int8Array[]>(() => {
    if (tab === 'sprites') {
      if (!activeSprite) return [];
      const w = activeSprite.width ?? 16;
      const h = activeSprite.height ?? 16;
      const frames =
        activeSprite.frames && activeSprite.frames.length > 0
          ? activeSprite.frames
          : [activeSprite.layers];
      return frames.map((fl) => {
        const layers = deserializePaintLayers(fl, w, h);
        return compositeLayersToBuffer(layers, w, h);
      });
    }
    if (!activeTileEntry) return [];
    const { asset, tileIndex } = activeTileEntry;
    const srcW = asset.width ?? TILE_SIZE;
    const srcH = asset.height ?? TILE_SIZE;
    const layers = deserializePaintLayers(asset.frames?.[0] ?? asset.layers, srcW, srcH);
    const fullBuf = compositeLayersToBuffer(layers, srcW, srcH);
    if (tileIndex === null) return [fullBuf];

    const cols = Math.max(1, Math.floor(srcW / TILE_SIZE));
    const sx = (tileIndex % cols) * TILE_SIZE;
    const sy = Math.floor(tileIndex / cols) * TILE_SIZE;
    const tileBuf = new Int8Array(TILE_SIZE * TILE_SIZE).fill(-1);
    for (let y = 0; y < TILE_SIZE; y += 1) {
      for (let x = 0; x < TILE_SIZE; x += 1) {
        tileBuf[y * TILE_SIZE + x] = fullBuf[(sy + y) * srcW + (sx + x)] ?? -1;
      }
    }
    return [tileBuf];
  }, [tab, activeSprite, activeTileEntry]);

  // Render zoomed pixel artwork onto the center canvas
  const artCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const displayZoom = useMemo(() => {
    const maxDim = Math.max(boundsW, boundsH);
    if (maxDim <= 16) return 16;
    if (maxDim <= 24) return 11;
    if (maxDim <= 32) return 9;
    if (maxDim <= 48) return 6;
    return 4;
  }, [boundsW, boundsH]);

  const canvasPxW = boundsW * displayZoom;
  const canvasPxH = boundsH * displayZoom;

  useEffect(() => {
    const canvas = artCanvasRef.current;
    if (!canvas) return;
    canvas.width = boundsW;
    canvas.height = boundsH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, boundsW, boundsH);
    if (pixelBuffers.length === 0) return;

    const safeIdx = Math.min(activeFrameIdx, pixelBuffers.length - 1);
    // Optional onion overlay of all other frames so user can size hitbox for whole animation
    if (tab === 'sprites' && showOnionFrames && pixelBuffers.length > 1) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      for (let i = 0; i < pixelBuffers.length; i += 1) {
        if (i === safeIdx) continue;
        const off = document.createElement('canvas');
        off.width = boundsW;
        off.height = boundsH;
        const octx = off.getContext('2d');
        if (octx) {
          const img = octx.createImageData(boundsW, boundsH);
          blitBufferToImageData(pixelBuffers[i], img);
          octx.putImageData(img, 0, 0);
          ctx.drawImage(off, 0, 0);
        }
      }
      ctx.restore();
    }

    const off = document.createElement('canvas');
    off.width = boundsW;
    off.height = boundsH;
    const octx = off.getContext('2d');
    if (octx) {
      const img = octx.createImageData(boundsW, boundsH);
      blitBufferToImageData(pixelBuffers[safeIdx], img);
      octx.putImageData(img, 0, 0);
      ctx.drawImage(off, 0, 0);
    }
  }, [pixelBuffers, activeFrameIdx, showOnionFrames, tab, boundsW, boundsH]);

  // Interactive pointer drag for moving or resizing the hitbox
  const dragStateRef = useRef<{
    handle: DragHandle;
    startClientX: number;
    startClientY: number;
    orig: PixelHitbox;
  } | null>(null);

  const stageOverlayRef = useRef<HTMLDivElement | null>(null);

  const startDrag = (handle: DragHandle, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragStateRef.current = {
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      orig: { ...draft },
    };
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds) return;
      const dx = Math.round((e.clientX - ds.startClientX) / displayZoom);
      const dy = Math.round((e.clientY - ds.startClientY) / displayZoom);
      const { orig, handle } = ds;

      let nx = orig.x;
      let ny = orig.y;
      let nw = orig.w;
      let nh = orig.h;

      if (handle === 'move') {
        nx = Math.max(0, Math.min(boundsW - orig.w, orig.x + dx));
        ny = Math.max(0, Math.min(boundsH - orig.h, orig.y + dy));
      } else {
        if (handle.includes('w')) {
          const right = orig.x + orig.w;
          nx = Math.max(0, Math.min(right - 1, orig.x + dx));
          nw = right - nx;
        }
        if (handle.includes('e')) {
          nw = Math.max(1, Math.min(boundsW - orig.x, orig.w + dx));
        }
        if (handle.includes('n')) {
          const bottom = orig.y + orig.h;
          ny = Math.max(0, Math.min(bottom - 1, orig.y + dy));
          nh = bottom - ny;
        }
        if (handle.includes('s')) {
          nh = Math.max(1, Math.min(boundsH - orig.y, orig.h + dy));
        }
      }

      setDraft({ x: nx, y: ny, w: nw, h: nh });
    };

    const onUp = () => {
      dragStateRef.current = null;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [displayZoom, boundsW, boundsH]);

  const updateNumeric = (field: keyof PixelHitbox, value: number) => {
    if (!Number.isFinite(value)) return;
    const next = { ...draft, [field]: Math.round(value) };
    const clean = sanitizePixelHitbox(next, boundsW, boundsH);
    if (clean) setDraft(clean);
  };

  const handleSave = useCallback(() => {
    const clean = sanitizePixelHitbox(draft, boundsW, boundsH) ?? getFullHitbox(boundsW, boundsH);
    const full = isFullHitbox(clean, boundsW, boundsH);

    if (tab === 'sprites' && activeSprite) {
      const cleanAnchor = anchorDraft
        ? sanitizePixelPoint(anchorDraft, boundsW, boundsH)
        : undefined;
      const next: Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string } = {
        ...activeSprite,
        hitbox: full ? undefined : clean,
        anchor: cleanAnchor,
      };
      onUpsertAsset(next);
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 900);
      const muzzleNote = cleanAnchor ? ` · muzzle @ ${cleanAnchor.x},${cleanAnchor.y}` : '';
      onNotify?.(
        full
          ? `Saved "${activeSprite.name}" (full bounds${muzzleNote}).`
          : `Saved hitbox for "${activeSprite.name}" (${clean.w}×${clean.h} @ ${clean.x},${clean.y}${muzzleNote}).`
      );
      return;
    }

    if (tab === 'tiles' && activeTileEntry) {
      const { asset, tileIndex } = activeTileEntry;
      if (tileIndex !== null) {
        const nextMap: Record<number, PixelHitbox> = { ...(asset.tileHitboxes ?? {}) };
        if (full) {
          delete nextMap[tileIndex];
        } else {
          nextMap[tileIndex] = clean;
        }
        onUpsertAsset({
          ...asset,
          tileHitboxes: Object.keys(nextMap).length > 0 ? nextMap : undefined,
        });
      } else {
        onUpsertAsset({
          ...asset,
          hitbox: full ? undefined : clean,
        });
      }
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 900);
      onNotify?.(
        full
          ? `Reset hitbox of "${activeTileEntry.label}" to full 16×16.`
          : `Saved tile hitbox for "${activeTileEntry.label}" (${clean.w}×${clean.h} @ ${clean.x},${clean.y}).`
      );
    }
  }, [draft, anchorDraft, boundsW, boundsH, tab, activeSprite, activeTileEntry, onUpsertAsset, onNotify]);

  const handleAutoTrim = () => {
    if (pixelBuffers.length === 0) return;
    const bufs =
      tab === 'sprites' && showOnionFrames
        ? pixelBuffers
        : [pixelBuffers[Math.min(activeFrameIdx, pixelBuffers.length - 1)]];
    const trimmed = computeAlphaTrimHitbox(bufs, boundsW, boundsH);
    setDraft(trimmed);
  };

  const applyPreset = (preset: 'full' | 'feet' | 'core' | 'top' | 'bottom' | 'left' | 'right') => {
    if (preset === 'full') {
      setDraft(getFullHitbox(boundsW, boundsH));
    } else if (preset === 'feet') {
      const marginX = Math.max(1, Math.round(boundsW * 0.2));
      const h = Math.max(4, Math.round(boundsH * 0.65));
      setDraft({ x: marginX, y: boundsH - h, w: Math.max(2, boundsW - marginX * 2), h });
    } else if (preset === 'core') {
      const mx = Math.max(1, Math.round(boundsW * 0.18));
      const my = Math.max(1, Math.round(boundsH * 0.18));
      setDraft({ x: mx, y: my, w: Math.max(2, boundsW - mx * 2), h: Math.max(2, boundsH - my * 2) });
    } else if (preset === 'top') {
      setDraft({ x: 0, y: 0, w: boundsW, h: Math.max(2, Math.floor(boundsH / 2)) });
    } else if (preset === 'bottom') {
      const half = Math.max(2, Math.floor(boundsH / 2));
      setDraft({ x: 0, y: boundsH - half, w: boundsW, h: half });
    } else if (preset === 'left') {
      setDraft({ x: 0, y: 0, w: Math.max(2, Math.floor(boundsW / 2)), h: boundsH });
    } else if (preset === 'right') {
      const half = Math.max(2, Math.floor(boundsW / 2));
      setDraft({ x: boundsW - half, y: 0, w: half, h: boundsH });
    }
  };

  const centerOffX = Math.round((draft.x + draft.w / 2 - boundsW / 2) * 10) / 10;
  const centerOffY = Math.round((draft.y + draft.h / 2 - boundsH / 2) * 10) / 10;

  const hasSelection = (tab === 'sprites' && activeSprite) || (tab === 'tiles' && activeTileEntry);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--craft-surface)] text-[var(--craft-text)] select-none">
      {/* Top Studio Bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--craft-divider)] bg-[var(--craft-elevated)] px-2.5 py-1.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab('sprites')}
            className={`flex items-center gap-1.5 px-2.5 py-1 font-pixel text-[9px] font-bold transition-all cursor-pointer ${
              tab === 'sprites'
                ? 'neu-btn-active text-white'
                : 'neu-btn text-[var(--craft-text)]'
            }`}
          >
            <Sparkles size={11} />
            <span>Sprites ({sprites.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('tiles')}
            className={`flex items-center gap-1.5 px-2.5 py-1 font-pixel text-[9px] font-bold transition-all cursor-pointer ${
              tab === 'tiles'
                ? 'neu-btn-active text-white'
                : 'neu-btn text-[var(--craft-text)]'
            }`}
          >
            <Grid2x2 size={11} />
            <span>Tiles ({tileEntries.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {tab === 'sprites' && (
            <button
              type="button"
              onClick={() => setEditMode((m) => (m === 'muzzle' ? 'box' : 'muzzle'))}
              title="Toggle Muzzle / Spawn Anchor placement mode (for lasers, bullets & sparks)"
              className={`flex h-7 items-center gap-1 px-2 font-pixel text-[9px] font-bold cursor-pointer ${
                editMode === 'muzzle'
                  ? 'border border-amber-400 bg-amber-600 text-white'
                  : 'neu-btn text-amber-500'
              }`}
            >
              <Crosshair size={11} />
              <span>Muzzle</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            title="Toggle 1px Pixel Grid"
            className={`flex h-7 items-center gap-1 px-2 font-pixel text-[9px] font-bold cursor-pointer ${
              showGrid ? 'neu-btn-active text-white' : 'neu-btn text-[var(--craft-text)]'
            }`}
          >
            <Grid2x2 size={11} />
            <span>Grid</span>
          </button>
          <button
            type="button"
            disabled={!hasSelection}
            onClick={handleAutoTrim}
            title="Auto-fit hitbox tightly to non-transparent pixels"
            className="neu-btn flex h-7 items-center gap-1 px-2 font-pixel text-[9px] font-bold text-cyan-500 cursor-pointer disabled:opacity-40"
          >
            <Scan size={11} />
            <span>Auto-Fit</span>
          </button>
          <button
            type="button"
            disabled={!hasSelection}
            onClick={handleSave}
            className={`flex h-7 items-center gap-1.5 px-2.5 font-pixel text-[9px] font-bold transition-all cursor-pointer disabled:opacity-40 ${
              savedFlash
                ? 'bg-emerald-600 text-white'
                : isDirty
                  ? 'bg-cyan-600 text-white hover:bg-cyan-500'
                  : 'neu-btn text-[var(--craft-text)]'
            }`}
          >
            {savedFlash ? <Check size={11} /> : <Save size={11} />}
            <span>{savedFlash ? 'Saved' : isDirty ? 'Save Hitbox*' : 'Save Hitbox'}</span>
          </button>
        </div>
      </div>

      {/* Main 3-Column Studio Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Asset Browser */}
        <div className="flex w-[184px] shrink-0 flex-col border-r border-[var(--craft-divider)] bg-[var(--craft-elevated)]/65">
          <div className="border-b border-[var(--craft-divider)] px-2.5 py-1.5 font-pixel text-[8px] font-bold uppercase tracking-wider text-[var(--craft-text-muted)]">
            {tab === 'sprites' ? 'Project Sprites' : 'Project Tiles (16×16)'}
          </div>
          <div className="flex-1 space-y-1 overflow-y-auto p-1.5">
            {tab === 'sprites' ? (
              sprites.length === 0 ? (
                <p className="p-2 font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                  No sprites in current project yet. Draw one in Paint first.
                </p>
              ) : (
                sprites.map((sp) => {
                  const selected = sp.id === activeSprite?.id;
                  const custom = Boolean(sp.hitbox && !isFullHitbox(sp.hitbox, sp.width ?? 16, sp.height ?? 16));
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => setSelectedSpriteId(sp.id)}
                      className={`flex w-full items-center gap-2 rounded-[5px] border px-1.5 py-1 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-cyan-500 bg-cyan-600/20 text-[var(--craft-text)]'
                          : 'border-transparent hover:bg-[var(--craft-surface)]'
                      }`}
                    >
                      <MiniTilePreview asset={sp} tileIndex={null} hitbox={sp.hitbox} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-mono-tech text-[10.5px] font-bold">
                          {sp.name}
                        </div>
                        <div className="flex items-center gap-1 font-mono-tech text-[8.5px] text-[var(--craft-text-muted)]">
                          <span>
                            {sp.width ?? 16}×{sp.height ?? 16}
                          </span>
                          {custom && (
                            <span className="rounded bg-cyan-500/20 px-1 font-bold text-cyan-400">
                              CUSTOM
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )
            ) : tileEntries.length === 0 ? (
              <p className="p-2 font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                No tiles in current project yet. Create a Tile Sheet in Paint first.
              </p>
            ) : (
              tileEntries.map((entry) => {
                const selected = entry.key === activeTileEntry?.key;
                const hb =
                  entry.tileIndex !== null
                    ? entry.asset.tileHitboxes?.[entry.tileIndex]
                    : entry.asset.hitbox;
                const custom = Boolean(hb && !isFullHitbox(hb, TILE_SIZE, TILE_SIZE));
                return (
                  <button
                    key={entry.key}
                    type="button"
                    onClick={() => setSelectedTileKey(entry.key)}
                    className={`flex w-full items-center gap-2 rounded-[5px] border px-1.5 py-1 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-cyan-500 bg-cyan-600/20 text-[var(--craft-text)]'
                        : 'border-transparent hover:bg-[var(--craft-surface)]'
                    }`}
                  >
                    <MiniTilePreview
                      asset={entry.asset}
                      tileIndex={entry.tileIndex}
                      hitbox={hb}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-mono-tech text-[10.5px] font-bold">
                        {entry.label}
                      </div>
                      <div className="flex items-center gap-1 font-mono-tech text-[8.5px] text-[var(--craft-text-muted)]">
                        <span>16×16</span>
                        {custom && (
                          <span className="rounded bg-cyan-500/20 px-1 font-bold text-cyan-400">
                            CUSTOM
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Center Interactive Hitbox Canvas */}
        <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-2.5 overflow-auto bg-[#0C121D] p-3">
          {!hasSelection ? (
            <div className="flex flex-col items-center gap-2 text-center text-slate-400">
              <Crosshair size={28} className="text-cyan-400/70" />
              <p className="font-pixel text-[10px]">Select a Sprite or Tile</p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 font-mono-tech text-[10px] text-slate-300">
                <span className="font-bold text-cyan-300">
                  {tab === 'sprites' ? activeSprite?.name : activeTileEntry?.label}
                </span>
                <span className="text-slate-500">·</span>
                <span>
                  Canvas {boundsW}×{boundsH}px
                </span>
                <span className="text-slate-500">·</span>
                <span className="text-emerald-300">
                  Box {draft.w}×{draft.h}px @ ({draft.x}, {draft.y})
                </span>
              </div>

              {/* Zoomed Pixel Stage + Draggable Hitbox Overlay */}
              <div
                ref={stageOverlayRef}
                style={{ width: canvasPxW, height: canvasPxH }}
                className="relative shrink-0 overflow-visible border-2 border-slate-600 shadow-[0_8px_28px_rgba(0,0,0,0.55)]"
              >
                {/* Checkerboard background */}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    backgroundImage:
                      'linear-gradient(45deg, #1A2334 25%, transparent 25%), linear-gradient(-45deg, #1A2334 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1A2334 75%), linear-gradient(-45deg, transparent 75%, #1A2334 75%)',
                    backgroundSize: `${displayZoom * 2}px ${displayZoom * 2}px`,
                    backgroundPosition: `0 0, 0 ${displayZoom}px, ${displayZoom}px -${displayZoom}px, -${displayZoom}px 0px`,
                    backgroundColor: '#121927',
                  }}
                />

                {/* Sprite/Tile pixel art */}
                <canvas
                  ref={artCanvasRef}
                  style={{ width: canvasPxW, height: canvasPxH }}
                  className="pointer-events-none absolute inset-0 [image-rendering:pixelated]"
                />

                {/* Optional 1px grid overlay */}
                {showGrid && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundImage:
                        'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
                      backgroundSize: `${displayZoom}px ${displayZoom}px`,
                    }}
                  />
                )}

                {/* Click-to-place Muzzle / Anchor catcher when in Muzzle mode */}
                {tab === 'sprites' && editMode === 'muzzle' && (
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const rect = e.currentTarget.getBoundingClientRect();
                      const px = Math.max(0, Math.min(boundsW, Math.round((e.clientX - rect.left) / displayZoom)));
                      const py = Math.max(0, Math.min(boundsH, Math.round((e.clientY - rect.top) / displayZoom)));
                      setAnchorDraft({ x: px, y: py });
                    }}
                    className="absolute inset-0 z-20 cursor-crosshair"
                  />
                )}

                {/* Amber Muzzle / Spawn Anchor Reticle */}
                {tab === 'sprites' && anchorDraft && (
                  <div
                    style={{
                      left: anchorDraft.x * displayZoom,
                      top: anchorDraft.y * displayZoom,
                    }}
                    className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
                  >
                    <div className="h-4 w-4 rounded-full border-2 border-amber-400 bg-amber-400/20 shadow-[0_0_0_1px_rgba(0,0,0,0.8)]" />
                    <div className="absolute left-1/2 -top-1.5 h-7 w-px -translate-x-1/2 bg-amber-300" />
                    <div className="absolute -left-1.5 top-1/2 h-px w-7 -translate-y-1/2 bg-amber-300" />
                  </div>
                )}

                {/* Interactive Hitbox Rectangle */}
                <div
                  onPointerDown={(e) => {
                    if (editMode === 'muzzle') return;
                    startDrag('move', e);
                  }}
                  style={{
                    left: draft.x * displayZoom,
                    top: draft.y * displayZoom,
                    width: draft.w * displayZoom,
                    height: draft.h * displayZoom,
                  }}
                  className={`absolute border-2 border-cyan-300 bg-cyan-400/20 shadow-[0_0_0_1px_rgba(6,182,212,0.75)] ${
                    editMode === 'muzzle' ? 'pointer-events-none opacity-55' : 'cursor-move'
                  }`}
                >
                  {/* Center crosshair */}
                  <div className="pointer-events-none absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2">
                    <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-cyan-200/80" />
                    <div className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-cyan-200/80" />
                  </div>

                  {/* 8 Resize Handles */}
                  {(
                    [
                      { id: 'nw', cls: '-left-1.5 -top-1.5 cursor-nwse-resize' },
                      { id: 'n', cls: 'left-1/2 -top-1.5 -translate-x-1/2 cursor-ns-resize' },
                      { id: 'ne', cls: '-right-1.5 -top-1.5 cursor-nesw-resize' },
                      { id: 'e', cls: '-right-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize' },
                      { id: 'se', cls: '-right-1.5 -bottom-1.5 cursor-nwse-resize' },
                      { id: 's', cls: 'left-1/2 -bottom-1.5 -translate-x-1/2 cursor-ns-resize' },
                      { id: 'sw', cls: '-left-1.5 -bottom-1.5 cursor-nesw-resize' },
                      { id: 'w', cls: '-left-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize' },
                    ] as const
                  ).map((h) => (
                    <div
                      key={h.id}
                      onPointerDown={(e) => startDrag(h.id, e)}
                      className={`absolute h-3 w-3 rounded-[2px] border border-slate-950 bg-cyan-300 hover:scale-125 hover:bg-white transition-transform ${h.cls}`}
                    />
                  ))}
                </div>
              </div>

              {/* Multi-frame sprite scrubber */}
              {tab === 'sprites' && pixelBuffers.length > 1 && (
                <div className="flex items-center gap-2 rounded border border-slate-700 bg-slate-900/90 px-2.5 py-1 text-[10px] text-slate-300">
                  <span className="font-mono-tech text-[9px] text-slate-400">
                    Frame {activeFrameIdx + 1}/{pixelBuffers.length}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={pixelBuffers.length - 1}
                    value={activeFrameIdx}
                    onChange={(e) => setActiveFrameIdx(Number(e.target.value))}
                    className="w-24 accent-cyan-400 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOnionFrames((v) => !v)}
                    className={`flex items-center gap-1 rounded px-1.5 py-0.5 font-mono-tech text-[9px] font-bold cursor-pointer ${
                      showOnionFrames
                        ? 'bg-cyan-600 text-white'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Layers size={10} />
                    <span>All Frames</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Right Inspector & Presets */}
        <div className="flex w-[204px] shrink-0 flex-col gap-2.5 overflow-y-auto border-l border-[var(--craft-divider)] bg-[var(--craft-elevated)]/70 p-2.5">
          <div className="space-y-1.5">
            <div className="font-pixel text-[8px] font-bold uppercase tracking-wider text-[var(--craft-text-muted)]">
              Pixel Bounds
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { key: 'x', label: 'X', min: 0, max: boundsW - 1 },
                  { key: 'y', label: 'Y', min: 0, max: boundsH - 1 },
                  { key: 'w', label: 'W', min: 1, max: boundsW - draft.x },
                  { key: 'h', label: 'H', min: 1, max: boundsH - draft.y },
                ] as const
              ).map((field) => (
                <label
                  key={field.key}
                  className="neu-inset-sm flex items-center justify-between gap-1 px-1.5 py-1"
                >
                  <span className="font-pixel text-[8.5px] font-bold text-cyan-500">
                    {field.label}
                  </span>
                  <input
                    type="number"
                    min={field.min}
                    max={field.max}
                    value={draft[field.key]}
                    disabled={!hasSelection}
                    onChange={(e) => updateNumeric(field.key, Number(e.target.value))}
                    className="w-11 bg-transparent text-right font-mono-tech text-[11px] font-bold outline-none"
                  />
                </label>
              ))}
            </div>
            {tab === 'sprites' && (
              <div className="space-y-1.5 border-t border-[var(--craft-divider)] pt-2">
                <div className="flex items-center justify-between">
                  <span className="font-pixel text-[8px] font-bold uppercase tracking-wider text-amber-500">
                    Muzzle / Anchor
                  </span>
                  {anchorDraft && (
                    <button
                      type="button"
                      onClick={() => setAnchorDraft(undefined)}
                      className="font-pixel text-[7.5px] font-bold text-[var(--craft-text-muted)] hover:text-rose-400 cursor-pointer"
                    >
                      CLEAR
                    </button>
                  )}
                </div>
                {anchorDraft ? (
                  <div className="neu-inset-sm flex items-center justify-between px-2 py-1 font-mono-tech text-[10px] text-amber-400 tabular-nums">
                    <span>
                      {anchorDraft.x}, {anchorDraft.y} px
                    </span>
                    <span className="text-[9px] text-[var(--craft-text-muted)]">
                      Δ {Math.round((anchorDraft.x - boundsW / 2) * 10) / 10},{' '}
                      {Math.round((anchorDraft.y - boundsH / 2) * 10) / 10}
                    </span>
                  </div>
                ) : (
                  <p className="font-mono-tech text-[9.5px] text-[var(--craft-text-muted)]">
                    Click <b>Muzzle</b> then tap the gun barrel / spawn pixel.
                  </p>
                )}
              </div>
            )}
            <div className="flex items-center justify-between rounded bg-[var(--craft-surface)] px-2 py-1 font-mono-tech text-[9.5px] text-[var(--craft-text-muted)]">
              <span>Center Offset</span>
              <span className="font-bold text-[var(--craft-text)]">
                {centerOffX >= 0 ? `+${centerOffX}` : centerOffX},{' '}
                {centerOffY >= 0 ? `+${centerOffY}` : centerOffY}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="font-pixel text-[8px] font-bold uppercase tracking-wider text-[var(--craft-text-muted)]">
              Quick Presets
            </div>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                disabled={!hasSelection}
                onClick={handleAutoTrim}
                className="neu-btn flex items-center justify-center gap-1 px-1.5 py-1 font-pixel text-[8px] font-bold text-cyan-500 cursor-pointer disabled:opacity-40"
              >
                <Scan size={10} />
                <span>Auto-Fit</span>
              </button>
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => applyPreset('full')}
                className="neu-btn flex items-center justify-center gap-1 px-1.5 py-1 font-pixel text-[8px] font-bold cursor-pointer disabled:opacity-40"
              >
                <Maximize2 size={10} />
                <span>Full</span>
              </button>
              {tab === 'sprites' ? (
                <>
                  <button
                    type="button"
                    disabled={!hasSelection}
                    onClick={() => applyPreset('feet')}
                    className="neu-btn px-1.5 py-1 font-pixel text-[8px] font-bold cursor-pointer disabled:opacity-40"
                  >
                    Feet 65%
                  </button>
                  <button
                    type="button"
                    disabled={!hasSelection}
                    onClick={() => applyPreset('core')}
                    className="neu-btn px-1.5 py-1 font-pixel text-[8px] font-bold cursor-pointer disabled:opacity-40"
                  >
                    Core 65%
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!hasSelection}
                    onClick={() => applyPreset('top')}
                    className="neu-btn px-1.5 py-1 font-pixel text-[8px] font-bold cursor-pointer disabled:opacity-40"
                  >
                    Top Half
                  </button>
                  <button
                    type="button"
                    disabled={!hasSelection}
                    onClick={() => applyPreset('bottom')}
                    className="neu-btn px-1.5 py-1 font-pixel text-[8px] font-bold cursor-pointer disabled:opacity-40"
                  >
                    Bot Half
                  </button>
                  <button
                    type="button"
                    disabled={!hasSelection}
                    onClick={() => applyPreset('left')}
                    className="neu-btn px-1.5 py-1 font-pixel text-[8px] font-bold cursor-pointer disabled:opacity-40"
                  >
                    Left Half
                  </button>
                  <button
                    type="button"
                    disabled={!hasSelection}
                    onClick={() => applyPreset('right')}
                    className="neu-btn px-1.5 py-1 font-pixel text-[8px] font-bold cursor-pointer disabled:opacity-40"
                  >
                    Right Half
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="font-pixel text-[8px] font-bold uppercase tracking-wider text-[var(--craft-text-muted)]">
              Copy / Reset
            </div>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                disabled={!hasSelection}
                onClick={() => {
                  setCopiedBox({ ...draft });
                  onNotify?.(`Copied hitbox (${draft.w}×${draft.h}).`);
                }}
                className="neu-btn flex items-center justify-center gap-1 px-1.5 py-1 font-pixel text-[8px] font-bold cursor-pointer disabled:opacity-40"
              >
                <Copy size={10} />
                <span>Copy</span>
              </button>
              <button
                type="button"
                disabled={!hasSelection || !copiedBox}
                onClick={() => {
                  if (!copiedBox) return;
                  const clean = sanitizePixelHitbox(copiedBox, boundsW, boundsH);
                  if (clean) setDraft(clean);
                }}
                className="neu-btn px-1.5 py-1 font-pixel text-[8px] font-bold cursor-pointer disabled:opacity-40"
              >
                Paste
              </button>
            </div>
            <button
              type="button"
              disabled={!hasSelection}
              onClick={() => setDraft(getFullHitbox(boundsW, boundsH))}
              className="neu-btn flex w-full items-center justify-center gap-1 px-2 py-1 font-pixel text-[8px] font-bold text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer disabled:opacity-40"
            >
              <RotateCcw size={10} />
              <span>Reset to Full Bounds</span>
            </button>
          </div>

          <div className="mt-auto rounded border border-[var(--craft-divider)] bg-[var(--craft-surface)] p-2 font-mono-tech text-[9px] leading-relaxed text-[var(--craft-text-muted)]">
            {tab === 'sprites'
              ? 'Sprite hitboxes are applied automatically when actors spawn on Stage.'
              : 'Tile hitboxes refine solid walls & one-way platforms in the live Stage physics engine.'}
          </div>
        </div>
      </div>
    </div>
  );
};
