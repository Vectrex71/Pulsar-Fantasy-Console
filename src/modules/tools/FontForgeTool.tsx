import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Clipboard,
  Copy,
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  FolderPlus,
  Contrast,
  RotateCcw,
} from 'lucide-react';
import { EHB_PALETTE, getEhbColor, getHalfbriteIndex } from '../../lib/ehbPalette';
import {
  LIBRARY_ASSET_DRAG_MIME,
  parseLibraryAssetDragData,
} from '../../lib/projectAssets';
import type { AssetDraft } from '../../lib/libraryImport';
import type { ProjectAsset } from '../../types/craft';
import {
  BITMAP_FONT_CHARSET,
  buildPresetFontGlyphs,
  createEmptyGlyph,
  DEFAULT_FONT_H,
  DEFAULT_FONT_W,
  flipGlyphHorizontal,
  flipGlyphVertical,
  getDefaultGlyphBits,
  invertGlyphBits,
  measureBitmapText,
  renderBitmapTextToCanvas,
  resizeGlyphBits,
  setGlyphPixel,
  shiftGlyphBits,
  type BitmapFontPresetId,
} from '../../lib/bitmapFont';

interface FontForgeToolProps {
  assetRequest?: { asset: ProjectAsset; nonce: number } | null;
  onSaveToAssets?: (
    input: Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string }
  ) => void;
  onSaveToLibraryFolder?: (draft: AssetDraft) => void;
  onSaveToExplorerLibrary?: (
    draft: AssetDraft,
    options?: { folderId?: string; forceCopy?: boolean }
  ) => unknown;
  onNotify?: (msg: string) => void;
}

function MiniGlyphThumb({
  bits,
  w,
  h,
  colorHex,
}: {
  bits: string;
  w: number;
  h: number;
  colorHex: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = colorHex;
    for (let y = 0; y < h; y += 1) {
      const row = y * w;
      for (let x = 0; x < w; x += 1) {
        if (bits[row + x] === '1') {
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }, [bits, w, h, colorHex]);

  return (
    <canvas
      ref={canvasRef}
      className="h-4 w-4 [image-rendering:pixelated]"
    />
  );
}

export default function FontForgeTool({
  assetRequest,
  onSaveToAssets,
  onSaveToLibraryFolder: _onSaveToLibraryFolder,
  onSaveToExplorerLibrary,
  onNotify,
}: FontForgeToolProps) {
  const [fontName, setFontName] = useState('PULSAR PIXEL 8X8');
  const [previewText, setPreviewText] = useState('PULSAR 16\nSCORE 01250');
  const [fontColor, setFontColor] = useState(5);
  const [useShadow, setUseShadow] = useState(true);
  const [previewScale, setPreviewScale] = useState<1 | 2 | 3>(2);
  const [glyphW, setGlyphW] = useState<number>(DEFAULT_FONT_W);
  const [glyphH, setGlyphH] = useState<number>(DEFAULT_FONT_H);
  const [glyphs, setGlyphs] = useState<Record<string, string>>(() =>
    buildPresetFontGlyphs('classic', DEFAULT_FONT_W, DEFAULT_FONT_H)
  );
  const [activeChar, setActiveChar] = useState<string>('A');
  const [copiedGlyph, setCopiedGlyph] = useState<string | null>(null);
  const [editingAssetId, setEditingAssetId] = useState<string | undefined>(undefined);
  const [savedFlash, setSavedFlash] = useState(false);

  const lastNonceRef = useRef<number>(0);
  const paintModeRef = useRef<boolean | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const loadFromAsset = useCallback((asset: ProjectAsset, preserveId: boolean) => {
    const nextW = asset.fontGlyphW ?? DEFAULT_FONT_W;
    const nextH = asset.fontGlyphH ?? DEFAULT_FONT_H;
    const base = buildPresetFontGlyphs('classic', nextW, nextH);
    const merged: Record<string, string> = { ...base };
    if (asset.fontGlyphs) {
      for (const [k, v] of Object.entries(asset.fontGlyphs)) {
        if (v.length === nextW * nextH) merged[k] = v;
      }
    }
    setFontName(asset.name || 'BITMAP FONT');
    setPreviewText(asset.fontText || asset.name || 'PULSAR 16');
    setFontColor(asset.fontColorIndex ?? 5);
    setUseShadow(asset.fontShadow ?? true);
    setGlyphW(nextW);
    setGlyphH(nextH);
    setGlyphs(merged);
    setEditingAssetId(preserveId ? asset.id : undefined);
  }, []);

  useEffect(() => {
    if (!assetRequest || assetRequest.nonce === lastNonceRef.current) return;
    lastNonceRef.current = assetRequest.nonce;
    if (assetRequest.asset.kind === 'font') {
      loadFromAsset(assetRequest.asset, true);
    }
  }, [assetRequest, loadFromAsset]);

  // Stop painting when pointer lifts anywhere
  useEffect(() => {
    const onUp = () => {
      paintModeRef.current = null;
    };
    window.addEventListener('pointerup', onUp);
    return () => window.removeEventListener('pointerup', onUp);
  }, []);

  const activeBits = useMemo(
    () => glyphs[activeChar] ?? getDefaultGlyphBits(activeChar, glyphW, glyphH, 'classic'),
    [glyphs, activeChar, glyphW, glyphH]
  );

  const updateActiveBits = useCallback(
    (nextBits: string) => {
      setGlyphs((prev) => ({
        ...prev,
        [activeChar]: nextBits,
      }));
    },
    [activeChar]
  );

  const handleCellSizeChange = (nextH: 8 | 12) => {
    if (nextH === glyphH) return;
    const nextMap: Record<string, string> = {};
    for (const ch of BITMAP_FONT_CHARSET) {
      const cur = glyphs[ch] ?? getDefaultGlyphBits(ch, glyphW, glyphH, 'classic');
      nextMap[ch] = resizeGlyphBits(cur, glyphW, glyphH, glyphW, nextH);
    }
    setGlyphH(nextH);
    setGlyphs(nextMap);
    setCopiedGlyph(null);
  };

  const applyPreset = (preset: BitmapFontPresetId) => {
    setGlyphs(buildPresetFontGlyphs(preset, glyphW, glyphH));
    onNotify?.(`Loaded "${preset}" bitmap font preset.`);
  };

  const fg = getEhbColor(fontColor);
  const sh = getEhbColor(getHalfbriteIndex(fontColor));

  // Render live specimen canvas whenever glyphs, text, color, shadow, or scale changes
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const sample = previewText || 'PULSAR 16';
    const metrics = measureBitmapText(sample, {
      glyphW,
      glyphH,
      scale: previewScale,
      letterSpacing: 1,
    });
    const padX = 12;
    const padY = 12;
    canvas.width = Math.max(220, metrics.width + padX * 2 + previewScale);
    canvas.height = Math.max(54, metrics.height + padY * 2 + previewScale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0D1320';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle retro scanlines
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 0; y < canvas.height; y += 2) {
      ctx.fillRect(0, y, canvas.width, 1);
    }

    renderBitmapTextToCanvas(ctx, sample, padX, padY, {
      glyphs,
      glyphW,
      glyphH,
      scale: previewScale,
      letterSpacing: 1,
      colorIndex: fontColor,
      shadow: useShadow,
    });
  }, [glyphs, previewText, glyphW, glyphH, previewScale, fontColor, useShadow]);

  const buildAssetPayload = (): Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string } => ({
    id: editingAssetId,
    kind: 'font',
    name: fontName.trim() || 'Bitmap Font',
    fontText: previewText.split('\n')[0]?.trim().slice(0, 48) || fontName.trim() || 'PULSAR 16',
    fontColorIndex: fontColor,
    fontGlyphW: glyphW,
    fontGlyphH: glyphH,
    fontGlyphs: glyphs,
    fontShadow: useShadow,
  });

  const handleSaveProject = () => {
    if (!onSaveToAssets) return;
    onSaveToAssets(buildAssetPayload());
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 900);
  };

  const handleSaveLibrary = () => {
    const payload = buildAssetPayload();
    if (onSaveToExplorerLibrary) {
      onSaveToExplorerLibrary({
        kind: 'font',
        name: payload.name,
        fontText: payload.fontText,
        fontColorIndex: payload.fontColorIndex,
        fontGlyphW: payload.fontGlyphW,
        fontGlyphH: payload.fontGlyphH,
        fontGlyphs: payload.fontGlyphs,
        fontShadow: payload.fontShadow,
      });
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 900);
      return;
    }
    if (onSaveToAssets) {
      onSaveToAssets(payload);
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 900);
    }
  };

  const cellPx = glyphH > 8 ? 22 : 28;

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(LIBRARY_ASSET_DRAG_MIME)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(e) => {
        const payload = parseLibraryAssetDragData(e.dataTransfer);
        if (!payload || payload.asset.kind !== 'font') return;
        e.preventDefault();
        loadFromAsset(payload.asset, payload.source === 'project');
        onNotify?.(`Loaded bitmap font "${payload.asset.name}".`);
      }}
      className="flex h-full flex-col overflow-hidden bg-[var(--craft-surface)] text-[var(--craft-text)] select-none"
    >
      {/* Top Studio Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--craft-divider)] bg-[var(--craft-elevated)] px-2.5 py-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <input
            type="text"
            value={fontName}
            maxLength={32}
            onChange={(e) => setFontName(e.target.value)}
            aria-label="Font Name"
            className="neu-inset-sm h-7 w-40 px-2 font-pixel text-[9px] font-bold uppercase text-[var(--craft-text)] outline-none"
          />
          <div className="flex items-center gap-0.5 rounded bg-[var(--craft-surface)] p-0.5 border border-[var(--craft-divider)]">
            {([8, 12] as const).map((hOpt) => (
              <button
                key={hOpt}
                type="button"
                onClick={() => handleCellSizeChange(hOpt)}
                className={`px-1.5 py-0.5 font-mono-tech text-[9.5px] font-bold cursor-pointer ${
                  glyphH === hOpt
                    ? 'bg-pink-600 text-white'
                    : 'text-[var(--craft-text-muted)] hover:text-[var(--craft-text)]'
                }`}
              >
                8×{hOpt}
              </button>
            ))}
          </div>
          <select
            aria-label="Load Preset"
            defaultValue=""
            onChange={(e) => {
              const val = e.target.value as BitmapFontPresetId | '';
              if (val) {
                applyPreset(val);
                e.target.value = '';
              }
            }}
            className="neu-btn h-7 px-1.5 font-mono-tech text-[10px] font-bold text-[var(--craft-text)] outline-none cursor-pointer"
          >
            <option value="" disabled>
              Presets…
            </option>
            <option value="classic">Classic 16-Bit</option>
            <option value="bold">Bold Arcade</option>
            <option value="slim">Slim Pixel</option>
            <option value="blank">Clear All</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          {(onSaveToExplorerLibrary || onSaveToAssets) && (
            <button
              type="button"
              onClick={handleSaveLibrary}
              title="Save Font to Explorer → SYSTEM / ASSETS / Fonts"
              className={`flex h-7 items-center gap-1 px-2.5 font-pixel text-[9px] font-bold cursor-pointer transition-colors ${
                savedFlash
                  ? 'bg-emerald-600 text-white'
                  : 'bg-pink-600 text-white hover:bg-pink-500'
              }`}
            >
              {savedFlash ? <Check size={11} /> : <Archive size={11} />}
              <span>{savedFlash ? 'Saved' : 'Save'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main 3-Column Editor */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left: Character Map */}
        <div className="flex w-[206px] shrink-0 flex-col border-r border-[var(--craft-divider)] bg-[var(--craft-elevated)]/65">
          <div className="flex items-center justify-between border-b border-[var(--craft-divider)] px-2.5 py-1.5">
            <span className="font-pixel text-[8px] font-bold uppercase tracking-wider text-[var(--craft-text-muted)]">
              Glyph Map
            </span>
            <span className="font-mono-tech text-[9px] text-pink-400 font-bold">
              {activeChar === ' ' ? 'SPACE' : `"${activeChar}"`}
            </span>
          </div>
          <div className="grid flex-1 grid-cols-6 content-start gap-1 overflow-y-auto p-1.5">
            {BITMAP_FONT_CHARSET.map((ch) => {
              const isSelected = ch === activeChar;
              const bits = glyphs[ch] ?? getDefaultGlyphBits(ch, glyphW, glyphH, 'classic');
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setActiveChar(ch)}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-[4px] border p-1 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-pink-400 bg-pink-600/25 shadow-xs'
                      : 'border-[var(--craft-divider)] bg-[#101624] hover:border-slate-500'
                  }`}
                >
                  <MiniGlyphThumb bits={bits} w={glyphW} h={glyphH} colorHex={fg.hex} />
                  <span className="font-mono-tech text-[8px] leading-none text-slate-400">
                    {ch === ' ' ? 'SP' : ch}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Center: Pixel Glyph Canvas + Transform Keypad */}
        <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-2.5 overflow-auto bg-[#0D1320] p-3">
          <div className="flex items-center gap-2 font-mono-tech text-[10px] text-slate-300">
            <span className="font-bold text-pink-300">
              Glyph {activeChar === ' ' ? 'SPACE' : `'${activeChar}'`}
            </span>
            <span className="text-slate-500">·</span>
            <span>
              {glyphW}×{glyphH}px
            </span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-400">L-Click Draw · R-Click Erase</span>
          </div>

          {/* Interactive Pixel Grid */}
          <div
            onContextMenu={(e) => e.preventDefault()}
            style={{
              width: glyphW * cellPx,
              height: glyphH * cellPx,
              gridTemplateColumns: `repeat(${glyphW}, ${cellPx}px)`,
            }}
            className="grid shrink-0 border-2 border-slate-600 bg-[#121A2A] shadow-[0_8px_28px_rgba(0,0,0,0.5)]"
          >
            {Array.from({ length: glyphW * glyphH }, (_, idx) => {
              const x = idx % glyphW;
              const y = Math.floor(idx / glyphW);
              const on = activeBits[idx] === '1';
              const isBaseline = y === glyphH - 2;
              return (
                <div
                  key={idx}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    const drawVal = e.button === 2 ? false : !on;
                    paintModeRef.current = drawVal;
                    updateActiveBits(setGlyphPixel(activeBits, glyphW, glyphH, x, y, drawVal));
                  }}
                  onPointerEnter={() => {
                    if (paintModeRef.current === null) return;
                    updateActiveBits(
                      setGlyphPixel(activeBits, glyphW, glyphH, x, y, paintModeRef.current)
                    );
                  }}
                  style={{
                    width: cellPx,
                    height: cellPx,
                    backgroundColor: on ? fg.hex : 'transparent',
                    boxShadow: on && useShadow ? `inset -2px -2px 0 ${sh.hex}` : undefined,
                  }}
                  className={`border-r border-b border-slate-700/55 cursor-crosshair transition-colors ${
                    isBaseline ? 'border-b-pink-500/45' : ''
                  } ${!on ? 'hover:bg-white/10' : ''}`}
                />
              );
            })}
          </div>

          {/* Compact Icon Glyph Tools */}
          <div className="flex flex-wrap items-center justify-center gap-1">
            <button
              type="button"
              title="Shift Left"
              onClick={() => updateActiveBits(shiftGlyphBits(activeBits, glyphW, glyphH, -1, 0))}
              className="neu-btn flex h-7 w-7 items-center justify-center cursor-pointer"
            >
              <ArrowLeft size={12} />
            </button>
            <button
              type="button"
              title="Shift Up"
              onClick={() => updateActiveBits(shiftGlyphBits(activeBits, glyphW, glyphH, 0, -1))}
              className="neu-btn flex h-7 w-7 items-center justify-center cursor-pointer"
            >
              <ArrowUp size={12} />
            </button>
            <button
              type="button"
              title="Shift Down"
              onClick={() => updateActiveBits(shiftGlyphBits(activeBits, glyphW, glyphH, 0, 1))}
              className="neu-btn flex h-7 w-7 items-center justify-center cursor-pointer"
            >
              <ArrowDown size={12} />
            </button>
            <button
              type="button"
              title="Shift Right"
              onClick={() => updateActiveBits(shiftGlyphBits(activeBits, glyphW, glyphH, 1, 0))}
              className="neu-btn flex h-7 w-7 items-center justify-center cursor-pointer"
            >
              <ArrowRight size={12} />
            </button>

            <span className="mx-0.5 h-5 w-px bg-slate-700" />

            <button
              type="button"
              title="Flip Horizontal"
              onClick={() => updateActiveBits(flipGlyphHorizontal(activeBits, glyphW, glyphH))}
              className="neu-btn flex h-7 w-7 items-center justify-center cursor-pointer"
            >
              <FlipHorizontal2 size={12} />
            </button>
            <button
              type="button"
              title="Flip Vertical"
              onClick={() => updateActiveBits(flipGlyphVertical(activeBits, glyphW, glyphH))}
              className="neu-btn flex h-7 w-7 items-center justify-center cursor-pointer"
            >
              <FlipVertical2 size={12} />
            </button>
            <button
              type="button"
              title="Invert Pixels"
              onClick={() => updateActiveBits(invertGlyphBits(activeBits))}
              className="neu-btn flex h-7 w-7 items-center justify-center cursor-pointer"
            >
              <Contrast size={12} />
            </button>

            <span className="mx-0.5 h-5 w-px bg-slate-700" />

            <button
              type="button"
              title="Copy Glyph"
              onClick={() => {
                setCopiedGlyph(activeBits);
                onNotify?.(`Copied glyph "${activeChar}".`);
              }}
              className="neu-btn flex h-7 w-7 items-center justify-center cursor-pointer"
            >
              <Copy size={12} />
            </button>
            <button
              type="button"
              title="Paste Glyph"
              disabled={!copiedGlyph}
              onClick={() => {
                if (copiedGlyph && copiedGlyph.length === glyphW * glyphH) {
                  updateActiveBits(copiedGlyph);
                }
              }}
              className="neu-btn flex h-7 w-7 items-center justify-center cursor-pointer disabled:opacity-35"
            >
              <Clipboard size={12} />
            </button>
            <button
              type="button"
              title="Reset Glyph to Classic Default"
              onClick={() =>
                updateActiveBits(getDefaultGlyphBits(activeChar, glyphW, glyphH, 'classic'))
              }
              className="neu-btn flex h-7 w-7 items-center justify-center cursor-pointer"
            >
              <RotateCcw size={12} />
            </button>
            <button
              type="button"
              title="Clear Glyph"
              onClick={() => updateActiveBits(createEmptyGlyph(glyphW, glyphH))}
              className="neu-btn flex h-7 w-7 items-center justify-center text-rose-400 cursor-pointer"
            >
              <Eraser size={12} />
            </button>
          </div>
        </div>

        {/* Right: EHB Color, Shadow & Live Specimen Preview */}
        <div className="flex w-[224px] shrink-0 flex-col gap-2.5 overflow-y-auto border-l border-[var(--craft-divider)] bg-[var(--craft-elevated)]/70 p-2.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-pixel text-[8px] font-bold uppercase tracking-wider text-[var(--craft-text-muted)]">
                Live Preview
              </span>
              <div className="flex items-center gap-0.5">
                {([1, 2, 3] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setPreviewScale(s)}
                    className={`px-1 py-0.5 font-mono-tech text-[8.5px] font-bold cursor-pointer ${
                      previewScale === s
                        ? 'bg-pink-600 text-white'
                        : 'bg-[var(--craft-surface)] text-[var(--craft-text-muted)]'
                    }`}
                  >
                    {s}×
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-center overflow-x-auto rounded border border-slate-700 bg-[#0D1320] p-1">
              <canvas
                ref={previewCanvasRef}
                className="max-w-full [image-rendering:pixelated]"
              />
            </div>

            <textarea
              rows={2}
              value={previewText}
              maxLength={64}
              onChange={(e) => setPreviewText(e.target.value)}
              aria-label="Specimen Preview Text"
              className="neu-inset-sm w-full resize-none px-2 py-1 font-mono-tech text-[10.5px] font-bold uppercase text-[var(--craft-text)] outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-pixel text-[8px] font-bold uppercase tracking-wider text-[var(--craft-text-muted)]">
                Ink #{String(fontColor).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => setUseShadow((v) => !v)}
                className={`rounded px-1.5 py-0.5 font-pixel text-[7.5px] font-bold cursor-pointer ${
                  useShadow
                    ? 'bg-pink-600 text-white'
                    : 'bg-[var(--craft-surface)] text-[var(--craft-text-muted)]'
                }`}
              >
                Shadow {useShadow ? 'ON' : 'OFF'}
              </button>
            </div>
            <div className="grid grid-cols-8 gap-1">
              {EHB_PALETTE.slice(0, 32).map((c) => (
                <button
                  key={c.index}
                  type="button"
                  onClick={() => setFontColor(c.index)}
                  title={`${c.name} (#${String(c.index).padStart(2, '0')})`}
                  style={{ backgroundColor: c.hex }}
                  className={`h-5 rounded-[3px] border cursor-pointer transition-transform ${
                    fontColor === c.index
                      ? 'scale-110 border-white ring-2 ring-pink-400'
                      : 'border-black/40 hover:scale-105'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="mt-auto rounded border border-[var(--craft-divider)] bg-[var(--craft-surface)] p-2 font-mono-tech text-[9px] leading-relaxed text-[var(--craft-text-muted)]">
            Saved Bitmap Fonts automatically style <span className="font-bold text-[var(--craft-text)]">Draw Text</span> blocks on Stage and show live pixel previews in Explorer &amp; Assets.
          </div>
        </div>
      </div>
    </div>
  );
}
