import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Merge,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  getEhbColor,
  getHalfbriteIndex,
} from '../../lib/ehbPalette';
import {
  buildCycledIndexMap,
  fillCycledAbgrLut,
  getActiveCycleColorSet,
  getCycleFrameSignature,
  getCycleIndices,
  hasActiveColorCycle,
} from '../../lib/ehbColorCycle';
import {
  deserializePaintLayers,
  serializePaintLayers,
} from '../../lib/layerCodec';
import { craftBlockRuntime } from '../../lib/blockRuntime';
import {
  clonePaintLayers as cloneLayers,
  nextPaintLayerId as nextLayerId,
} from './paint/paintLayerUtils';
import {
  ASSET_DRAG_MIME,
  LIBRARY_ASSET_DRAG_MIME,
  getDefaultAnimPreset,
  normalizeAnimStateSlug,
  parseLibraryAssetDragData,
  sanitizeSpriteAnimStates,
} from '../../lib/projectAssets';
import { isWallpaperLibraryAsset } from '../../lib/systemAssets';
import type { AssetDraft } from '../../lib/libraryImport';
import { quantizeImageToEhb64 } from '../../os/pulsarZip';
import {
  MAX_SPRITE_ANIM_STATES,
  MAX_SPRITE_FRAMES,
  isValidSpriteSize,
  normalizeSpriteSize,
  type CartridgeBackdrop,
  type ColorCycleRange,
  type CraftCartridge,
  type LibraryAsset,
  type ProjectAsset,
  type SavedPaintLayer,
  type SpriteAnimClip,
  type SpriteSize,
} from '../../types/craft';
import {
  BUILTIN_BRUSHES,
  DEFAULT_TEXT_STYLE,
  EHB_ABGR32,
  MAX_CANVAS_H,
  MAX_CANVAS_W,
  MAX_SPRITE_DIM,
  MIN_CANVAS_DIM,
  applyPixelMode,
  blitBufferToImageData,
  compositeLayersToBuffer,
  createPixelBuffer,
  expandSymmetryPoints,
  flipBufferHorizontal,
  flipBufferVertical,
  floodFillBuffer,
  getEllipsePoints,
  getLinePoints,
  getPolygonFilledPoints,
  getPolygonOutlinePoints,
  getQuadraticCurvePoints,
  getRectFilledPoints,
  getRectOutlinePoints,
  getTextCursorHeight,
  rasterizeStyledText,
  resampleBuffer,
  resizePaintLayers,
  rotateCustomBrush90,
  scaleCustomBrush,
  shiftBuffer,
  sprayAirbrush,
  stampBrushAt,
  toNumberArray,
  updateCompositeDirtyRect,
  type BuiltinBrushId,
  type CustomBrush,
  type PaintDrawMode,
  type PaintLayer,
  type PaintTextStyle,
  type PaintToolId,
  type PixelBuffer,
  type Point,
  type SymmetryMode,
} from './paint/paintEngine';
import { PaintMenuBar } from './paint/PaintMenuBar';
import { PaintAnimationBar } from './paint/PaintAnimationBar';
import {
  PaintNewCanvasModal,
  type NewCanvasOptions,
  type PaintAssetRole,
  type ResizeCanvasOptions,
} from './paint/PaintNewCanvasModal';
import { PaintTextPropertiesPanel } from './paint/PaintTextPropertiesPanel';
import { PaintColorCyclePanel } from './paint/PaintColorCyclePanel';
import { PaintToolboxSidebar } from './paint/PaintToolboxSidebar';

interface CraftPaintAppProps {
  cartridge: CraftCartridge;
  selectedColor: number;
  onSelectColor: (index: number) => void;
  onUpdatePixels: (pixels: number[], size?: SpriteSize, spriteLayers?: SavedPaintLayer[]) => void;
  onUpdateBackdrop: (backdrop: CartridgeBackdrop | undefined) => void;
  onUpdateColorCycles?: (cycles: ColorCycleRange[]) => void;
  targetRequest?: { target: 'sprite' | 'tile' | 'backdrop' | 'cover'; nonce: number } | null;
  assetRequest?: { asset: ProjectAsset; nonce: number } | null;
  onSaveToAssets?: (
    input: Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string }
  ) => ProjectAsset | null;
  onSaveToLibraryFolder?: (draft: AssetDraft) => void;
  onSaveToExplorerLibrary?: (
    draft: AssetDraft,
    options?: { folderId?: string; forceCopy?: boolean }
  ) => LibraryAsset | null;
  onSendTileToStage?: (assetId: string) => void;
  onNotify?: (msg: string) => void;
  isWindowActive?: boolean;
}

interface CurveDraft {
  p0: Point;
  p2: Point;
  isSecondary: boolean;
}

interface TextDraft {
  origin: Point;
  text: string;
  isSecondary: boolean;
}

interface UndoEntry {
  layers: PaintLayer[];
  activeLayerId: string;
}

const ZOOM_STEPS = [0.5, 1, 2, 3, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64] as const;

export function CraftPaintApp({
  cartridge,
  selectedColor,
  onSelectColor,
  onUpdatePixels,
  onUpdateBackdrop,
  onUpdateColorCycles,
  targetRequest,
  assetRequest,
  onSaveToAssets,
  onSaveToLibraryFolder,
  onSaveToExplorerLibrary,
  onSendTileToStage,
  onNotify,
  isWindowActive = true,
}: CraftPaintAppProps) {
  const initialMode: 'sprite' | 'backdrop' | 'studio' =
    targetRequest?.target === 'tile' || targetRequest?.target === 'cover'
      ? 'studio'
      : targetRequest?.target === 'backdrop' && cartridge.backdrop
        ? 'backdrop'
        : 'sprite';

  const initialDoc = useMemo(() => {
    if (targetRequest?.target === 'cover') {
      const coverLayer: PaintLayer = {
        id: nextLayerId(),
        name: 'Cover Art',
        visible: true,
        pixels: createPixelBuffer(48, 36, -1),
      };
      return { w: 48, h: 36, layers: [coverLayer] };
    }
    if (targetRequest?.target === 'tile') {
      const tileLayer: PaintLayer = {
        id: nextLayerId(),
        name: 'Tiles',
        visible: true,
        pixels: createPixelBuffer(64, 64, -1),
      };
      return { w: 64, h: 64, layers: [tileLayer] };
    }
    if (initialMode === 'backdrop' && cartridge.backdrop) {
      const bw = cartridge.backdrop.width;
      const bh = cartridge.backdrop.height;
      const loaded = deserializePaintLayers(cartridge.backdrop.layers, bw, bh);
      return { w: bw, h: bh, layers: loaded };
    }
    const sz = cartridge.spriteSize;
    const loaded = deserializePaintLayers(
      cartridge.spriteLayers,
      sz,
      sz,
      cartridge.spritePixels
    );
    return { w: sz, h: sz, layers: loaded };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Document dimensions & Stage Live sync ('sprite' | 'backdrop' | 'studio')
  const [stageTarget, setStageTarget] = useState<'sprite' | 'backdrop' | 'studio'>(initialMode);
  const [canvasW, setCanvasW] = useState<number>(initialDoc.w);
  const [canvasH, setCanvasH] = useState<number>(initialDoc.h);
  const [layers, setLayers] = useState<PaintLayer[]>(() => initialDoc.layers);
  const [activeLayerId, setActiveLayerId] = useState<string>(
    () => initialDoc.layers[initialDoc.layers.length - 1]?.id ?? 'layer-1'
  );
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [editingLayerName, setEditingLayerName] = useState<string>('');
  const [editingAssetId, setEditingAssetId] = useState<string | undefined>(undefined);
  const [editingAssetName, setEditingAssetName] = useState<string | null>(() =>
    targetRequest?.target === 'cover' ? 'Disk Cover' : null
  );
  const [editingAssetKind, setEditingAssetKind] = useState<PaintAssetRole | null>(() =>
    targetRequest?.target === 'tile'
      ? 'tile'
      : targetRequest?.target === 'backdrop' || targetRequest?.target === 'cover'
        ? 'backdrop'
        : 'sprite'
  );
  const [dragAssetActive, setDragAssetActive] = useState<boolean>(false);
  const [showNewModal, setShowNewModal] = useState<boolean>(false);
  const [showResizeModal, setShowResizeModal] = useState<boolean>(false);
  const [newModalForcedRole, setNewModalForcedRole] = useState<PaintAssetRole | null>(null);
  const [showColorCyclePanel, setShowColorCyclePanel] = useState<boolean>(false);
  const [isColorCyclePlaying, setIsColorCyclePlaying] = useState<boolean>(true);
  const [pickingCycleId, setPickingCycleId] = useState<string | null>(null);
  const importImageInputRef = useRef<HTMLInputElement | null>(null);

  const colorCycles = useMemo<ColorCycleRange[]>(
    () => cartridge.colorCycles ?? [],
    [cartridge.colorCycles]
  );
  const cycledIndices = useMemo(
    () => getActiveCycleColorSet(colorCycles),
    [colorCycles]
  );
  const pickedCycleOrder = useMemo(() => {
    if (!showColorCyclePanel || !pickingCycleId) return undefined;
    const target = colorCycles.find((c) => c.id === pickingCycleId);
    if (!target) return undefined;
    const map = new Map<number, number>();
    getCycleIndices(target).forEach((idx, k) => {
      map.set(idx, k + 1);
    });
    return map;
  }, [showColorCyclePanel, pickingCycleId, colorCycles]);
  const activeCycleCount = useMemo(
    () => colorCycles.filter((c) => c.enabled && getCycleIndices(c).length > 1).length,
    [colorCycles]
  );
  const cycleLutRef = useRef<Uint32Array>(new Uint32Array(EHB_ABGR32));
  const cycleMapRef = useRef<Uint8Array>(new Uint8Array(64));
  const cycleActiveRef = useRef<boolean>(false);
  cycleActiveRef.current = isColorCyclePlaying && hasActiveColorCycle(colorCycles);

  // Sprite Animation States & Frames (named Idle/Walk/Attack/Hit/Death clips with Onion Skin & live preview)
  const [animFrames, setAnimFrames] = useState<PaintLayer[][]>(() => [initialDoc.layers]);
  const [activeFrameIndex, setActiveFrameIndex] = useState<number>(0);
  const [animStates, setAnimStates] = useState<SpriteAnimClip[]>(() => [
    { id: 'idle', name: 'Idle', startFrame: 0, endFrame: 0, fps: 8, loop: true },
  ]);
  const [activeStateId, setActiveStateId] = useState<string>('idle');
  const [animFps, setAnimFps] = useState<number>(8);
  const [isPlayingAnim, setIsPlayingAnim] = useState<boolean>(false);
  const [onionSkin, setOnionSkin] = useState<boolean>(false);
  const onionCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const onionSkinRef = useRef<boolean>(false);
  onionSkinRef.current = onionSkin;
  const isPlayingAnimRef = useRef<boolean>(false);
  isPlayingAnimRef.current = isPlayingAnim;
  const activeFrameIdxRef = useRef<number>(0);
  activeFrameIdxRef.current = activeFrameIndex;

  const activeClip = useMemo(
    () =>
      animStates.find((s) => s.id === activeStateId) ??
      animStates[0] ?? {
        id: 'idle',
        name: 'Idle',
        startFrame: 0,
        endFrame: Math.max(0, animFrames.length - 1),
        fps: animFps,
        loop: true,
      },
    [animStates, activeStateId, animFrames.length, animFps]
  );

  const lastExternalSyncRef = useRef<number>(cartridge.updatedAtMs);
  const lastTargetRequestNonceRef = useRef<number>(targetRequest?.nonce ?? 0);
  const lastAssetRequestNonceRef = useRef<number>(0);
  const localCommitGuardRef = useRef<boolean>(false);

  // Multi-level Undo/Redo history stacks
  const historyRef = useRef<{ past: UndoEntry[]; future: UndoEntry[] }>({
    past: [],
    future: [],
  });
  const [historyCounts, setHistoryCounts] = useState<{ undo: number; redo: number }>({
    undo: 0,
    redo: 0,
  });
  const clearHistory = useCallback(() => {
    historyRef.current = { past: [], future: [] };
    setHistoryCounts({ undo: 0, redo: 0 });
  }, []);

  const hydrateFromCartridge = useCallback(
    (target: 'sprite' | 'backdrop', cart: CraftCartridge) => {
      if (target === 'backdrop') {
        if (cart.backdrop && cart.backdrop.layers.length > 0) {
          const bw = cart.backdrop.width;
          const bh = cart.backdrop.height;
          const loaded = deserializePaintLayers(cart.backdrop.layers, bw, bh);
          setStageTarget('backdrop');
          setEditingAssetKind('backdrop');
          setEditingAssetId(undefined);
          setEditingAssetName(null);
          setCanvasW(bw);
          setCanvasH(bh);
          setLayers(loaded);
          setAnimFrames([loaded]);
          setAnimStates([{ id: 'idle', name: 'Idle', startFrame: 0, endFrame: 0, fps: 8, loop: true }]);
          setActiveStateId('idle');
          setActiveFrameIndex(0);
          setIsPlayingAnim(false);
          setActiveLayerId(loaded[loaded.length - 1]?.id ?? loaded[0].id);
          clearHistory();
          return;
        }
        const bgId = nextLayerId();
        const fgId = nextLayerId();
        const fresh: PaintLayer[] = [
          {
            id: bgId,
            name: 'Background',
            visible: true,
            pixels: createPixelBuffer(320, 240, -1),
          },
          {
            id: fgId,
            name: 'Layer 1',
            visible: true,
            pixels: createPixelBuffer(320, 240, -1),
          },
        ];
        setStageTarget('backdrop');
        setEditingAssetKind('backdrop');
        setEditingAssetId(undefined);
        setEditingAssetName(null);
        setCanvasW(320);
        setCanvasH(240);
        setLayers(fresh);
        setAnimFrames([fresh]);
        setAnimStates([{ id: 'idle', name: 'Idle', startFrame: 0, endFrame: 0, fps: 8, loop: true }]);
        setActiveStateId('idle');
        setActiveFrameIndex(0);
        setIsPlayingAnim(false);
        setActiveLayerId(fgId);
        clearHistory();
        return;
      }

      const sz = cart.spriteSize;
      const loaded = deserializePaintLayers(cart.spriteLayers, sz, sz, cart.spritePixels);
      setStageTarget('sprite');
      setEditingAssetKind('sprite');
      setEditingAssetId(undefined);
      setEditingAssetName(null);
      setCanvasW(sz);
      setCanvasH(sz);
      setLayers(loaded);
      setAnimFrames([loaded]);
      setAnimStates([{ id: 'idle', name: 'Idle', startFrame: 0, endFrame: 0, fps: 8, loop: true }]);
      setActiveStateId('idle');
      setActiveFrameIndex(0);
      setIsPlayingAnim(false);
      setActiveLayerId(loaded[loaded.length - 1]?.id ?? loaded[0].id);
      clearHistory();
    },
    [clearHistory]
  );

  // Hydrate when an external cartridge is loaded (Store Remix, .pulsar.json import, Cloud Sync, Reset)
  useEffect(() => {
    const reqNonce = targetRequest?.nonce ?? 0;
    const hasNewRequest = reqNonce > 0 && reqNonce !== lastTargetRequestNonceRef.current;

    if (hasNewRequest && targetRequest) {
      lastTargetRequestNonceRef.current = reqNonce;
      lastExternalSyncRef.current = cartridge.updatedAtMs;
      localCommitGuardRef.current = false;
      if (targetRequest.target === 'tile') {
        const tileLayerId = nextLayerId();
        const freshTileLayers: PaintLayer[] = [
          {
            id: tileLayerId,
            name: 'Tiles',
            visible: true,
            pixels: createPixelBuffer(64, 64, -1),
          },
        ];
        setStageTarget('studio');
        setEditingAssetKind('tile');
        setEditingAssetId(undefined);
        setEditingAssetName(null);
        setCanvasW(64);
        setCanvasH(64);
        setLayers(freshTileLayers);
        setAnimFrames([freshTileLayers]);
        setAnimStates([{ id: 'idle', name: 'Idle', startFrame: 0, endFrame: 0, fps: 8, loop: true }]);
        setActiveStateId('idle');
        setActiveFrameIndex(0);
        setIsPlayingAnim(false);
        setActiveLayerId(tileLayerId);
        setManualZoom(null);
        panOffsetRef.current = { x: 0, y: 0 };
        clearHistory();
        onNotify?.('New Tile Sheet (4×4 = 16 tiles of 16×16) ready. Paint any tile and save with Ctrl+S.');
        return;
      }
      if (targetRequest.target === 'cover') {
        const coverLayerId = nextLayerId();
        const freshCoverLayers: PaintLayer[] = [
          {
            id: coverLayerId,
            name: 'Cover Art',
            visible: true,
            pixels: createPixelBuffer(48, 36, -1),
          },
        ];
        setStageTarget('studio');
        setEditingAssetKind('backdrop');
        setEditingAssetId(undefined);
        setEditingAssetName('Disk Cover');
        setCanvasW(48);
        setCanvasH(36);
        setLayers(freshCoverLayers);
        setAnimFrames([freshCoverLayers]);
        setAnimStates([{ id: 'idle', name: 'Idle', startFrame: 0, endFrame: 0, fps: 8, loop: true }]);
        setActiveStateId('idle');
        setActiveFrameIndex(0);
        setIsPlayingAnim(false);
        setActiveLayerId(coverLayerId);
        setManualZoom(null);
        panOffsetRef.current = { x: 0, y: 0 };
        clearHistory();
        onNotify?.('Disk Cover mode (48×36 · exact 4:3 floppy label). Save to Assets & assign in Project.');
        return;
      }
      hydrateFromCartridge(targetRequest.target, cartridge);
      return;
    }

    if (localCommitGuardRef.current) {
      localCommitGuardRef.current = false;
      lastExternalSyncRef.current = cartridge.updatedAtMs;
      return;
    }

    if (cartridge.updatedAtMs !== lastExternalSyncRef.current && stageTarget !== 'studio') {
      lastExternalSyncRef.current = cartridge.updatedAtMs;
      hydrateFromCartridge(stageTarget, cartridge);
    }
  }, [cartridge, stageTarget, targetRequest, hydrateFromCartridge, clearHistory, onNotify]);

  // Tool & brush state
  const [tool, setTool] = useState<PaintToolId>('freehand');
  const [prevToolBeforePicker, setPrevToolBeforePicker] = useState<PaintToolId>('freehand');
  const [builtinBrush, setBuiltinBrush] = useState<BuiltinBrushId>('dot-1');
  const [customBrush, setCustomBrush] = useState<CustomBrush | null>(null);
  const [drawMode, setDrawMode] = useState<PaintDrawMode>('color');
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [showCoords, setShowCoords] = useState<boolean>(true);
  const [symmetry, setSymmetry] = useState<SymmetryMode>('off');
  const [textStyle, setTextStyle] = useState<PaintTextStyle>(DEFAULT_TEXT_STYLE);
  const [showTextPanel, setShowTextPanel] = useState<boolean>(false);
  const [showLayersPanel, setShowLayersPanel] = useState<boolean>(false);

  // Viewport, wheel-zoom & Magnify state
  const [magnifyMode, setMagnifyMode] = useState<boolean>(false);
  const [manualZoom, setManualZoom] = useState<number | null>(null);
  const [magZoom, setMagZoom] = useState<number>(12);
  const [stageBox, setStageBox] = useState<{ w: number; h: number }>({ w: 540, h: 440 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [isSpaceHeld, setIsSpaceHeld] = useState<boolean>(false);

  // Interactive drafts
  const [curveDraft, setCurveDraft] = useState<CurveDraft | null>(null);
  const [polyPoints, setPolyPoints] = useState<Point[]>([]);
  const [polySecondary, setPolySecondary] = useState<boolean>(false);
  const [textDraft, setTextDraft] = useState<TextDraft | null>(null);

  // High-frequency mutable refs (ZERO React re-renders during mouse move, brush draw, shape drag, or pan!)
  const paintRootRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const coordSpanRef = useRef<HTMLSpanElement | null>(null);

  // Reusable 1:1 offscreen compositing surface + ImageData + cached checkerboard pattern
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const offImageDataRef = useRef<ImageData | null>(null);
  const offPixels32Ref = useRef<Uint32Array | null>(null);
  const compositeBufRef = useRef<PixelBuffer>(new Int8Array(0));
  const checkerPatternRef = useRef<{ size: number; pattern: CanvasPattern } | null>(null);

  // Live pointer & camera refs
  const panOffsetRef = useRef<Point>({ x: 0, y: 0 });
  const magCenterRef = useRef<Point>({
    x: Math.floor(cartridge.spriteSize / 2),
    y: Math.floor(cartridge.spriteSize / 2),
  });
  const hoverCoordRef = useRef<Point | null>(null);
  const dragStartRef = useRef<Point | null>(null);
  const dragCurrentRef = useRef<Point | null>(null);
  const dragSecondaryRef = useRef<boolean>(false);

  const isDrawingRef = useRef<boolean>(false);
  const isPanningRef = useRef<boolean>(false);
  const panStartRef = useRef<{
    x: number;
    y: number;
    originPanX: number;
    originPanY: number;
    originMagX: number;
    originMagY: number;
    mode: 'normal' | 'magnify';
  } | null>(null);
  const lastStrokePtRef = useRef<Point | null>(null);
  const strokeSecondaryRef = useRef<boolean>(false);
  const replaceTargetRef = useRef<number>(-1);
  const workingBufRef = useRef<PixelBuffer | null>(null);
  const airbrushTimerRef = useRef<number | null>(null);
  const isDraggingOverviewRef = useRef<boolean>(false);
  const rafIdRef = useRef<number | null>(null);
  const liveSyncThrottleRef = useRef<number>(0);
  const caretVisibleRef = useRef<boolean>(true);

  const activeLayerIndex = useMemo(() => {
    const idx = layers.findIndex((l) => l.id === activeLayerId);
    return idx >= 0 ? idx : layers.length - 1;
  }, [layers, activeLayerId]);

  const activeLayer = layers[activeLayerIndex] ?? layers[0];

  // Auto-fit scale supports both tiny 2×2 sprites and full 640×360 backgrounds (snaps 640×360 to exact 2× inside studio frame)
  const autoScale = useMemo(() => {
    const pad = 10;
    const availW = Math.max(80, stageBox.w - pad);
    const availH = Math.max(80, stageBox.h - pad);
    const rawFit = Math.min(availW / canvasW, availH / canvasH);
    if (rawFit >= 1) {
      return Math.max(1, Math.min(64, Math.floor(rawFit)));
    }
    return Math.max(0.25, Math.round(rawFit * 20) / 20);
  }, [stageBox.w, stageBox.h, canvasW, canvasH]);

  const activeScale = magnifyMode ? magZoom : (manualZoom ?? autoScale);

  // Snapshot latest render settings into a ref so rAF paint callback has zero stale closures
  const renderStateRef = useRef({
    canvasW,
    canvasH,
    stageBox,
    activeScale,
    magnifyMode,
    magZoom,
    tool,
    builtinBrush,
    customBrush,
    selectedColor,
    symmetry,
    showGrid,
    showCoords,
    isSpaceHeld,
    curveDraft,
    polyPoints,
    polySecondary,
    textDraft,
    textStyle,
    layers,
    activeLayerIndex,
    editingAssetKind,
  });

  renderStateRef.current = {
    canvasW,
    canvasH,
    stageBox,
    activeScale,
    magnifyMode,
    magZoom,
    tool,
    builtinBrush,
    customBrush,
    selectedColor,
    symmetry,
    showGrid,
    showCoords,
    isSpaceHeld,
    curveDraft,
    polyPoints,
    polySecondary,
    textDraft,
    textStyle,
    layers,
    activeLayerIndex,
    editingAssetKind,
  };

  // Compute exact canvas projection inside the fixed-size viewport canvas
  const getProjection = useCallback(() => {
    const st = renderStateRef.current;
    const s = st.activeScale;
    const vw = Math.max(1, st.stageBox.w);
    const vh = Math.max(1, st.stageBox.h);

    if (st.magnifyMode) {
      const visCols = Math.max(4, Math.min(st.canvasW, Math.floor((vw - 16) / s)));
      const visRows = Math.max(4, Math.min(st.canvasH, Math.floor((vh - 16) / s)));
      const viewX0 = Math.max(
        0,
        Math.min(st.canvasW - visCols, magCenterRef.current.x - Math.floor(visCols / 2))
      );
      const viewY0 = Math.max(
        0,
        Math.min(st.canvasH - visRows, magCenterRef.current.y - Math.floor(visRows / 2))
      );
      const boxW = visCols * s;
      const boxH = visRows * s;
      const boxX = Math.round((vw - boxW) / 2);
      const boxY = Math.round((vh - boxH) / 2);
      return {
        scale: s,
        originX: boxX - viewX0 * s,
        originY: boxY - viewY0 * s,
        clipX: boxX,
        clipY: boxY,
        clipW: boxW,
        clipH: boxH,
        srcX0: viewX0,
        srcY0: viewY0,
        srcX1: viewX0 + visCols,
        srcY1: viewY0 + visRows,
      };
    }

    const dispW = st.canvasW * s;
    const dispH = st.canvasH * s;
    const originX = Math.round((vw - dispW) / 2 + panOffsetRef.current.x);
    const originY = Math.round((vh - dispH) / 2 + panOffsetRef.current.y);
    const srcX0 = Math.max(0, Math.floor((0 - originX) / s));
    const srcY0 = Math.max(0, Math.floor((0 - originY) / s));
    const srcX1 = Math.min(st.canvasW, Math.ceil((vw - originX) / s));
    const srcY1 = Math.min(st.canvasH, Math.ceil((vh - originY) / s));

    return {
      scale: s,
      originX,
      originY,
      clipX: originX,
      clipY: originY,
      clipW: dispW,
      clipH: dispH,
      srcX0,
      srcY0,
      srcX1,
      srcY1,
    };
  }, []);

  // Draw the Split Magnifier Overview Canvas (single GPU drawImage)
  const renderOverviewNow = useCallback(() => {
    const st = renderStateRef.current;
    if (!st.magnifyMode) return;
    const canvas = overviewCanvasRef.current;
    const off = offscreenCanvasRef.current;
    if (!canvas || !off) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const fitScale = Math.min(164 / st.canvasW, 164 / st.canvasH);
    const ovScale = fitScale >= 1 ? Math.floor(fitScale) : fitScale;
    const w = Math.max(16, Math.round(st.canvasW * ovScale));
    const h = Math.max(16, Math.round(st.canvasH * ovScale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#d5dde8';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(off, 0, 0, w, h);

    const visCols = Math.max(4, Math.min(st.canvasW, Math.floor((st.stageBox.w - 16) / st.magZoom)));
    const visRows = Math.max(4, Math.min(st.canvasH, Math.floor((st.stageBox.h - 16) / st.magZoom)));
    const vx0 = Math.max(0, Math.min(st.canvasW - visCols, magCenterRef.current.x - Math.floor(visCols / 2)));
    const vy0 = Math.max(0, Math.min(st.canvasH - visRows, magCenterRef.current.y - Math.floor(visRows / 2)));

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(
      vx0 * ovScale + 1,
      vy0 * ovScale + 1,
      Math.max(4, visCols * ovScale - 2),
      Math.max(4, visRows * ovScale - 2)
    );
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      vx0 * ovScale + 0.5,
      vy0 * ovScale + 0.5,
      Math.max(4, visCols * ovScale - 1),
      Math.max(4, visRows * ovScale - 1)
    );
  }, []);

  // Main Constant-Size Viewport Render (<0.4ms even at 640×360 zoomed to 24×!)
  const renderViewportNow = useCallback(() => {
    rafIdRef.current = null;
    const st = renderStateRef.current;
    const canvas = mainCanvasRef.current;
    const off = offscreenCanvasRef.current;
    if (!canvas || !off) return;

    const vw = Math.max(1, st.stageBox.w);
    const vh = Math.max(1, st.stageBox.h);
    if (canvas.width !== vw || canvas.height !== vh) {
      canvas.width = vw;
      canvas.height = vh;
    }

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    ctx.imageSmoothingEnabled = false;

    // 1. Workspace matte backdrop
    ctx.fillStyle = '#1A1525';
    ctx.fillRect(0, 0, vw, vh);

    const proj = getProjection();
    const { scale: s, originX, originY, srcX0, srcY0, srcX1, srcY1 } = proj;

    if (srcX1 > srcX0 && srcY1 > srcY0) {
      const visDstX = originX + srcX0 * s;
      const visDstY = originY + srcY0 * s;
      const visDstW = (srcX1 - srcX0) * s;
      const visDstH = (srcY1 - srcY0) * s;

      // 2. Cached checkerboard pattern ONLY over visible canvas intersection
      const chk = s >= 8 ? Math.min(12, Math.floor(s / 2)) : 8;
      if (!checkerPatternRef.current || checkerPatternRef.current.size !== chk) {
        const patCanvas = document.createElement('canvas');
        patCanvas.width = chk * 2;
        patCanvas.height = chk * 2;
        const pctx = patCanvas.getContext('2d');
        if (pctx) {
          pctx.fillStyle = '#2A2238';
          pctx.fillRect(0, 0, chk * 2, chk * 2);
          pctx.fillStyle = '#20192D';
          pctx.fillRect(chk, 0, chk, chk);
          pctx.fillRect(0, chk, chk, chk);
          const pattern = ctx.createPattern(patCanvas, 'repeat');
          if (pattern) {
            checkerPatternRef.current = { size: chk, pattern };
          }
        }
      }

      if (checkerPatternRef.current) {
        ctx.save();
        ctx.translate(originX, originY);
        ctx.fillStyle = checkerPatternRef.current.pattern;
        ctx.fillRect(srcX0 * s, srcY0 * s, visDstW, visDstH);
        ctx.restore();
      }

      // 2a. Pre-framed 16×16 Tile Sheet cell checkerboard tint (non-destructive guide)
      if (st.editingAssetKind === 'tile' && st.canvasW >= 16 && st.canvasH >= 16) {
        const tColStart = Math.floor(srcX0 / 16);
        const tColEnd = Math.floor((srcX1 - 1) / 16);
        const tRowStart = Math.floor(srcY0 / 16);
        const tRowEnd = Math.floor((srcY1 - 1) / 16);
        for (let tr = tRowStart; tr <= tRowEnd; tr++) {
          for (let tc = tColStart; tc <= tColEnd; tc++) {
            const x0 = Math.max(srcX0, tc * 16);
            const y0 = Math.max(srcY0, tr * 16);
            const x1 = Math.min(srcX1, (tc + 1) * 16);
            const y1 = Math.min(srcY1, (tr + 1) * 16);
            if (x1 <= x0 || y1 <= y0) continue;
            ctx.fillStyle =
              (tc + tr) % 2 === 0 ? 'rgba(20, 184, 166, 0.08)' : 'rgba(56, 189, 248, 0.03)';
            ctx.fillRect(originX + x0 * s, originY + y0 * s, (x1 - x0) * s, (y1 - y0) * s);
          }
        }
      }

      // 2b. Optional Onion Skin ghost of previous animation frame
      if (
        onionSkinRef.current &&
        !isPlayingAnimRef.current &&
        activeFrameIdxRef.current > 0 &&
        onionCanvasRef.current
      ) {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.drawImage(
          onionCanvasRef.current,
          srcX0,
          srcY0,
          srcX1 - srcX0,
          srcY1 - srcY0,
          visDstX,
          visDstY,
          visDstW,
          visDstH
        );
        ctx.restore();
      }

      // 3. Single clipped GPU drawImage of ONLY visible pixels
      ctx.drawImage(
        off,
        srcX0,
        srcY0,
        srcX1 - srcX0,
        srcY1 - srcY0,
        visDstX,
        visDstY,
        visDstW,
        visDstH
      );

      // 4. Interactive shape / line / curve / polygon / text preview pixels (clipped to visible region)
      const ds = dragStartRef.current;
      const dc = dragCurrentRef.current;
      const hc = hoverCoordRef.current;
      const previewPts: { x: number; y: number; color: number }[] = [];

      const pushPreview = (pts: Point[], color: number, useBrush: boolean) => {
        for (const p of pts) {
          const symPts = expandSymmetryPoints(p.x, p.y, st.canvasW, st.canvasH, st.symmetry);
          if (useBrush && !st.customBrush) {
            const offsets = BUILTIN_BRUSHES[st.builtinBrush].offsets;
            for (const sp of symPts) {
              for (const offPt of offsets) {
                previewPts.push({ x: sp.x + offPt.x, y: sp.y + offPt.y, color });
              }
            }
          } else {
            for (const sp of symPts) {
              previewPts.push({ x: sp.x, y: sp.y, color });
            }
          }
        }
      };

      if (ds && dc) {
        const col = dragSecondaryRef.current ? -1 : st.selectedColor;
        if (st.tool === 'line' || st.tool === 'curve') {
          pushPreview(getLinePoints(ds.x, ds.y, dc.x, dc.y), col, true);
        } else if (st.tool === 'rect') {
          pushPreview(getRectOutlinePoints(ds.x, ds.y, dc.x, dc.y), col, false);
        } else if (st.tool === 'rect-filled') {
          pushPreview(getRectFilledPoints(ds.x, ds.y, dc.x, dc.y), col, false);
        } else if (st.tool === 'circle' || st.tool === 'circle-filled') {
          const r = Math.round(Math.hypot(dc.x - ds.x, dc.y - ds.y));
          pushPreview(getEllipsePoints(ds.x, ds.y, r, r, st.tool === 'circle-filled'), col, false);
        } else if (st.tool === 'ellipse' || st.tool === 'ellipse-filled') {
          const rx = Math.abs(dc.x - ds.x);
          const ry = Math.abs(dc.y - ds.y);
          pushPreview(getEllipsePoints(ds.x, ds.y, rx, ry, st.tool === 'ellipse-filled'), col, false);
        }
      }

      if (st.curveDraft && hc) {
        const col = st.curveDraft.isSecondary ? -1 : st.selectedColor;
        pushPreview(getQuadraticCurvePoints(st.curveDraft.p0, hc, st.curveDraft.p2), col, true);
      }

      if ((st.tool === 'poly' || st.tool === 'poly-filled') && st.polyPoints.length > 0) {
        const col = st.polySecondary ? -1 : st.selectedColor;
        const verts = hc ? [...st.polyPoints, hc] : st.polyPoints;
        const pts =
          st.tool === 'poly-filled' && verts.length >= 3
            ? getPolygonFilledPoints(verts, st.canvasW, st.canvasH)
            : getPolygonOutlinePoints(verts, false);
        pushPreview(pts, col, false);
      }

      if (previewPts.length > 0) {
        const cellSz = Math.max(1, Math.ceil(s));
        for (const p of previewPts) {
          if (p.x < srcX0 || p.y < srcY0 || p.x >= srcX1 || p.y >= srcY1) continue;
          ctx.fillStyle = p.color >= 0 ? getEhbColor(p.color).hex : 'rgba(255, 255, 255, 0.6)';
          ctx.fillRect(originX + p.x * s, originY + p.y * s, cellSz, cellSz);
        }
      }

      // 4b. Active Styled Text Draft + Dashed Frame + Blinking Caret
      if (st.textDraft) {
        const styled = rasterizeStyledText(
          st.textDraft.text,
          st.textDraft.origin.x,
          st.textDraft.origin.y,
          st.textStyle
        );
        const fgInfo = getEhbColor(st.selectedColor);
        const fgHex = st.textDraft.isSecondary
          ? 'rgba(255, 255, 255, 0.72)'
          : fgInfo.hex;
        const shadowIdx = fgInfo.isHalfbrite ? 0 : getHalfbriteIndex(st.selectedColor);
        const shadowHex = st.textDraft.isSecondary
          ? 'rgba(15, 23, 42, 0.45)'
          : getEhbColor(shadowIdx).hex;

        const cellSz = Math.max(1, Math.ceil(s));
        for (const p of styled.pixels) {
          if (p.x < srcX0 || p.y < srcY0 || p.x >= srcX1 || p.y >= srcY1) continue;
          ctx.fillStyle = p.isShadow ? shadowHex : fgHex;
          ctx.fillRect(originX + p.x * s, originY + p.y * s, cellSz, cellSz);
        }

        const bx = originX + st.textDraft.origin.x * s;
        const by = originY + st.textDraft.origin.y * s;
        const boxPixW = Math.max(Math.ceil(styled.bounds.h * 0.6), styled.bounds.w + 2);
        const bw = Math.max(12, boxPixW * s);
        const bh = Math.max(10, styled.bounds.h * s);

        ctx.save();
        // Subtle dashed live text box
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx - 2, by - 2, bw + 4, bh + 4);
        ctx.strokeStyle = '#0284c7';
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 1.25;
        ctx.strokeRect(bx - 2, by - 2, bw + 4, bh + 4);
        ctx.setLineDash([]);

        // High-contrast blinking insertion caret
        if (caretVisibleRef.current) {
          const caretPxX =
            st.textDraft.origin.x + (styled.bounds.w > 0 ? styled.bounds.w + 1 : 0);
          const cx = Math.round(originX + caretPxX * s) + 0.5;
          const cy0 = Math.round(by);
          const cy1 = Math.round(by + bh);
          const barW = Math.max(2, Math.min(4, Math.round(s * 0.35)));
          const tick = 4;

          ctx.fillStyle = '#ffffff';
          ctx.fillRect(cx - barW / 2 - 1, cy0 - 1, barW + 2, bh + 2);
          ctx.fillRect(cx - tick - 1, cy0 - 2, tick * 2 + 2, 3);
          ctx.fillRect(cx - tick - 1, cy1 - 1, tick * 2 + 2, 3);

          ctx.fillStyle = '#0f172a';
          ctx.fillRect(cx - barW / 2, cy0, barW, bh);
          ctx.fillRect(cx - tick, cy0 - 1, tick * 2, 1.5);
          ctx.fillRect(cx - tick, cy1, tick * 2, 1.5);
        }
        ctx.restore();
      }

      // 4c. Hover Ghost I-Beam Cursor + Exact Height Guide BEFORE clicking (Text tool)
      if (
        st.tool === 'text' &&
        !st.textDraft &&
        hc &&
        !st.isSpaceHeld &&
        !isPanningRef.current
      ) {
        const lineH = getTextCursorHeight(st.textStyle);
        const gx = Math.round(originX + hc.x * s);
        const gy = Math.round(originY + hc.y * s);
        const gh = Math.max(10, Math.round(lineH * s));
        const gw = Math.max(8, Math.round(lineH * 0.62 * s));
        const tick = Math.max(4, Math.min(8, Math.round(gh * 0.16)));

        ctx.save();
        // Translucent preview bounding box showing exact font height & first character footprint
        ctx.fillStyle = 'rgba(2, 132, 199, 0.12)';
        ctx.fillRect(gx, gy, gw, gh);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
        ctx.strokeStyle = 'rgba(2, 132, 199, 0.85)';
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1;
        ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);
        ctx.setLineDash([]);

        // High-contrast I-Beam cursor at exact insertion origin (hc.x, hc.y)
        ctx.lineCap = 'square';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(gx - tick, gy);
        ctx.lineTo(gx + tick, gy);
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx, gy + gh);
        ctx.moveTo(gx - tick, gy + gh);
        ctx.lineTo(gx + tick, gy + gh);
        ctx.stroke();

        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        ctx.moveTo(gx - tick, gy);
        ctx.lineTo(gx + tick, gy);
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx, gy + gh);
        ctx.moveTo(gx - tick, gy + gh);
        ctx.lineTo(gx + tick, gy + gh);
        ctx.stroke();

        // Compact floating size pill above cursor so user immediately sees text scale
        const tagText = `A ${st.textStyle.size}px`;
        ctx.font = 'bold 10px "JetBrains Mono", monospace';
        const tw = Math.ceil(ctx.measureText(tagText).width) + 8;
        const tx = Math.max(4, Math.min(vw - tw - 4, gx - 2));
        const ty = gy - 20 >= 4 ? gy - 20 : Math.min(vh - 18, gy + gh + 6);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
        ctx.fillRect(tx, ty, tw, 15);
        ctx.fillStyle = '#f8fafc';
        ctx.textBaseline = 'middle';
        ctx.fillText(tagText, tx + 4, ty + 8);
        ctx.restore();
      }

      // 5. Hover brush footprint / custom brush ghost
      if (
        hc &&
        !ds &&
        !st.curveDraft &&
        !st.textDraft &&
        !st.isSpaceHeld &&
        !isPanningRef.current &&
        (st.tool === 'freehand' || st.tool === 'dotted' || st.tool === 'line' || st.tool === 'curve')
      ) {
        const cellSz = Math.max(1, s);
        if (st.customBrush) {
          const ox = Math.floor(st.customBrush.width / 2);
          const oy = Math.floor(st.customBrush.height / 2);
          ctx.globalAlpha = 0.72;
          for (let by = 0; by < st.customBrush.height; by++) {
            for (let bx = 0; bx < st.customBrush.width; bx++) {
              const val = st.customBrush.pixels[by * st.customBrush.width + bx];
              if (val < 0) continue;
              const px = hc.x + bx - ox;
              const py = hc.y + by - oy;
              if (px >= srcX0 && py >= srcY0 && px < srcX1 && py < srcY1) {
                ctx.fillStyle = getEhbColor(val).hex;
                ctx.fillRect(originX + px * s, originY + py * s, cellSz, cellSz);
              }
            }
          }
          ctx.globalAlpha = 1;
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
          ctx.lineWidth = 1;
          ctx.strokeRect(
            originX + (hc.x - ox) * s + 0.5,
            originY + (hc.y - oy) * s + 0.5,
            Math.max(2, st.customBrush.width * s - 1),
            Math.max(2, st.customBrush.height * s - 1)
          );
        } else {
          const offsets = BUILTIN_BRUSHES[st.builtinBrush].offsets;
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
          ctx.fillStyle = `${getEhbColor(st.selectedColor).hex}66`;
          for (const offPt of offsets) {
            const px = hc.x + offPt.x;
            const py = hc.y + offPt.y;
            if (px >= srcX0 && py >= srcY0 && px < srcX1 && py < srcY1) {
              const rx = originX + px * s;
              const ry = originY + py * s;
              ctx.fillRect(rx, ry, cellSz, cellSz);
              if (s >= 3) {
                ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(1, s - 1), Math.max(1, s - 1));
              }
            }
          }
        }
      }

      // 6. Brush-grab marquee rectangle
      if (st.tool === 'brush-grab' && ds && dc) {
        const minX = Math.min(ds.x, dc.x);
        const maxX = Math.max(ds.x, dc.x);
        const minY = Math.min(ds.y, dc.y);
        const maxY = Math.max(ds.y, dc.y);
        const mx = originX + minX * s;
        const my = originY + minY * s;
        const mw = (maxX - minX + 1) * s;
        const mh = (maxY - minY + 1) * s;
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.strokeRect(mx + 1, my + 1, Math.max(2, mw - 2), Math.max(2, mh - 2));
        ctx.strokeStyle = '#0f172a';
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(mx + 1, my + 1, Math.max(2, mw - 2), Math.max(2, mh - 2));
        ctx.restore();
      }

      // 7. Symmetry guide axes
      if (st.symmetry !== 'off') {
        ctx.save();
        ctx.strokeStyle = 'rgba(2, 132, 199, 0.55)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        if (st.symmetry === 'x' || st.symmetry === 'quad') {
          const mx = originX + (st.canvasW / 2) * s;
          ctx.beginPath();
          ctx.moveTo(mx, visDstY);
          ctx.lineTo(mx, visDstY + visDstH);
          ctx.stroke();
        }
        if (st.symmetry === 'y' || st.symmetry === 'quad') {
          const my = originY + (st.canvasH / 2) * s;
          ctx.beginPath();
          ctx.moveTo(visDstX, my);
          ctx.lineTo(visDstX + visDstW, my);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 8. Crisp Pixel Grid — drawn ONLY across visible cells (max ~40–100 lines, never 1000!)
      if (st.showGrid && s >= 5) {
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = Math.max(1, srcX0); x < srcX1; x++) {
          const gx = Math.round(originX + x * s) + 0.5;
          ctx.moveTo(gx, visDstY);
          ctx.lineTo(gx, visDstY + visDstH);
        }
        for (let y = Math.max(1, srcY0); y < srcY1; y++) {
          const gy = Math.round(originY + y * s) + 0.5;
          ctx.moveTo(visDstX, gy);
          ctx.lineTo(visDstX + visDstW, gy);
        }
        ctx.stroke();
      }

      // 8b. Pre-framed 16×16 Tile Sheet Kachel Grid & Slot Numbers (non-destructive overlay)
      if (st.editingAssetKind === 'tile' && st.canvasW >= 16 && st.canvasH >= 16) {
        const sheetCols = Math.max(1, Math.floor(st.canvasW / 16));
        ctx.save();
        ctx.strokeStyle = 'rgba(45, 212, 191, 0.72)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let tx = 16; tx < st.canvasW; tx += 16) {
          if (tx <= srcX0 || tx >= srcX1) continue;
          const gx = Math.round(originX + tx * s) + 0.5;
          ctx.moveTo(gx, visDstY);
          ctx.lineTo(gx, visDstY + visDstH);
        }
        for (let ty = 16; ty < st.canvasH; ty += 16) {
          if (ty <= srcY0 || ty >= srcY1) continue;
          const gy = Math.round(originY + ty * s) + 0.5;
          ctx.moveTo(visDstX, gy);
          ctx.lineTo(visDstX + visDstW, gy);
        }
        ctx.stroke();

        // Active hovered 16×16 tile highlight & subtle tile index labels
        const tColStart = Math.floor(srcX0 / 16);
        const tColEnd = Math.floor((srcX1 - 1) / 16);
        const tRowStart = Math.floor(srcY0 / 16);
        const tRowEnd = Math.floor((srcY1 - 1) / 16);
        if (s >= 3 && (st.canvasW > 16 || st.canvasH > 16)) {
          ctx.font = 'bold 9px monospace';
          ctx.textBaseline = 'top';
          ctx.fillStyle = 'rgba(153, 246, 228, 0.52)';
          for (let tr = tRowStart; tr <= tRowEnd; tr++) {
            for (let tc = tColStart; tc <= tColEnd; tc++) {
              const px = tc * 16;
              const py = tr * 16;
              if (px >= st.canvasW || py >= st.canvasH) continue;
              const idx = tr * sheetCols + tc + 1;
              ctx.fillText(`#${idx}`, originX + px * s + 3, originY + py * s + 2);
            }
          }
        }
        if (hc && hc.x >= 0 && hc.y >= 0 && hc.x < st.canvasW && hc.y < st.canvasH) {
          const htc = Math.floor(hc.x / 16);
          const htr = Math.floor(hc.y / 16);
          const rx = originX + htc * 16 * s;
          const ry = originY + htr * 16 * s;
          const rw = Math.min(16, st.canvasW - htc * 16) * s;
          const rh = Math.min(16, st.canvasH - htr * 16) * s;
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(rx + 0.75, ry + 0.75, Math.max(1, rw - 1.5), Math.max(1, rh - 1.5));
        }
        ctx.restore();
      }

      // 9. Crisp document border frame
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1;
      ctx.strokeRect(
        proj.clipX - 0.5,
        proj.clipY - 0.5,
        proj.clipW + 1,
        proj.clipH + 1
      );
    }

    if (st.magnifyMode) {
      renderOverviewNow();
    }
  }, [getProjection, renderOverviewNow]);

  // Coalesce rapid pointer/wheel events into a single requestAnimationFrame repaint
  const scheduleRender = useCallback(() => {
    if (rafIdRef.current !== null) return;
    rafIdRef.current = window.requestAnimationFrame(renderViewportNow);
  }, [renderViewportNow]);

  // Clean up rAF on unmount
  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
      }
      if (airbrushTimerRef.current !== null) {
        window.clearInterval(airbrushTimerRef.current);
      }
    };
  }, []);

  // Full 1:1 offscreen composite sync when layers or canvas dimensions change
  useEffect(() => {
    let off = offscreenCanvasRef.current;
    if (!off) {
      off = document.createElement('canvas');
      offscreenCanvasRef.current = off;
    }
    const sizeChanged = off.width !== canvasW || off.height !== canvasH;
    if (sizeChanged) {
      off.width = canvasW;
      off.height = canvasH;
      offImageDataRef.current = null;
      offPixels32Ref.current = null;
      magCenterRef.current = {
        x: Math.floor(canvasW / 2),
        y: Math.floor(canvasH / 2),
      };
    }

    const octx = off.getContext('2d');
    if (!octx) return;

    if (!offImageDataRef.current || !offPixels32Ref.current) {
      const imgData = octx.createImageData(canvasW, canvasH);
      offImageDataRef.current = imgData;
      offPixels32Ref.current = new Uint32Array(imgData.data.buffer);
    }

    const flat = compositeLayersToBuffer(layers, canvasW, canvasH);
    compositeBufRef.current = flat;
    blitBufferToImageData(
      flat,
      offImageDataRef.current,
      cycleActiveRef.current ? cycleLutRef.current : EHB_ABGR32
    );
    octx.putImageData(offImageDataRef.current, 0, 0);
    scheduleRender();
  }, [layers, canvasW, canvasH, scheduleRender]);

  // Real-time zero-rerender Color Cycling preview loop on the offscreen ImageData buffer
  useEffect(() => {
    const active = isColorCyclePlaying && hasActiveColorCycle(colorCycles);
    if (!active) {
      cycleLutRef.current.set(EHB_ABGR32);
      const off = offscreenCanvasRef.current;
      const octx = off?.getContext('2d');
      if (octx && offImageDataRef.current && compositeBufRef.current) {
        blitBufferToImageData(compositeBufRef.current, offImageDataRef.current, EHB_ABGR32);
        octx.putImageData(offImageDataRef.current, 0, 0);
        scheduleRender();
      }
      return;
    }

    let rafId = 0;
    let lastSig = '';
    const startMs = performance.now();

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const elapsedSec = (now - startMs) / 1000;
      const sig = getCycleFrameSignature(colorCycles, elapsedSec);
      if (sig === lastSig) return;
      lastSig = sig;
      buildCycledIndexMap(colorCycles, elapsedSec, cycleMapRef.current);
      fillCycledAbgrLut(EHB_ABGR32, cycleMapRef.current, cycleLutRef.current);
      const off = offscreenCanvasRef.current;
      const octx = off?.getContext('2d');
      if (octx && offImageDataRef.current && compositeBufRef.current) {
        blitBufferToImageData(compositeBufRef.current, offImageDataRef.current, cycleLutRef.current);
        octx.putImageData(offImageDataRef.current, 0, 0);
        scheduleRender();
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [colorCycles, isColorCyclePlaying, scheduleRender]);

  // Repaint viewport whenever UI settings change
  useEffect(() => {
    scheduleRender();
  }, [
    stageBox,
    activeScale,
    magnifyMode,
    magZoom,
    tool,
    builtinBrush,
    customBrush,
    selectedColor,
    symmetry,
    showGrid,
    isSpaceHeld,
    curveDraft,
    polyPoints,
    polySecondary,
    textDraft,
    textStyle,
    editingAssetKind,
    scheduleRender,
  ]);

  // Crisp 500ms caret blink ONLY while typing text (ref-only — ZERO React re-renders!)
  useEffect(() => {
    if (!textDraft) {
      caretVisibleRef.current = true;
      return;
    }
    caretVisibleRef.current = true;
    scheduleRender();
    const id = window.setInterval(() => {
      caretVisibleRef.current = !caretVisibleRef.current;
      scheduleRender();
    }, 500);
    return () => window.clearInterval(id);
  }, [textDraft, scheduleRender]);

  // Measure workspace viewport for crisp viewport-sized canvas
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 20 && rect.height > 20) {
        setStageBox({ w: Math.floor(rect.width), h: Math.floor(rect.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [magnifyMode]);

  const syncStageIfLive = useCallback(
    (
      nextLayers: PaintLayer[],
      w: number,
      h: number,
      target: 'sprite' | 'backdrop' | 'studio'
    ) => {
      if (target === 'sprite' && w === h && isValidSpriteSize(w)) {
        const flat = compositeLayersToBuffer(nextLayers, w, h);
        const savedSpriteLayers = serializePaintLayers(nextLayers, w, h);
        localCommitGuardRef.current = true;
        onUpdatePixels(toNumberArray(flat), w, savedSpriteLayers);
      } else if (target === 'backdrop') {
        const savedBackdropLayers = serializePaintLayers(nextLayers, w, h);
        localCommitGuardRef.current = true;
        onUpdateBackdrop({
          width: w,
          height: h,
          layers: savedBackdropLayers,
        });
      }
    },
    [onUpdatePixels, onUpdateBackdrop]
  );

  const commitLayers = useCallback(
    (nextLayers: PaintLayer[], nextActiveId?: string) => {
      setLayers(nextLayers);
      if (nextActiveId) setActiveLayerId(nextActiveId);
      syncStageIfLive(nextLayers, canvasW, canvasH, stageTarget);
    },
    [canvasW, canvasH, stageTarget, syncStageIfLive]
  );

  const commitActiveLayerPixels = useCallback(
    (nextBuf: PixelBuffer) => {
      const currentLayers = renderStateRef.current.layers;
      const nextLayers = currentLayers.map((l, idx) =>
        idx === activeLayerIndex ? { ...l, pixels: nextBuf } : l
      );
      setLayers(nextLayers);
      syncStageIfLive(nextLayers, canvasW, canvasH, stageTarget);
    },
    [activeLayerIndex, canvasW, canvasH, stageTarget, syncStageIfLive]
  );

  const pushHistory = useCallback(
    (snapshotLayers?: PaintLayer[]) => {
      const cap = canvasW * canvasH > 65536 ? 25 : 50;
      const entry: UndoEntry = {
        layers: cloneLayers(snapshotLayers ?? renderStateRef.current.layers),
        activeLayerId,
      };
      const nextPast = [...historyRef.current.past.slice(-(cap - 1)), entry];
      historyRef.current = { past: nextPast, future: [] };
      setHistoryCounts({ undo: nextPast.length, redo: 0 });
    },
    [activeLayerId, canvasW, canvasH]
  );

  const cancelDrafts = useCallback(() => {
    dragStartRef.current = null;
    dragCurrentRef.current = null;
    setCurveDraft(null);
    setPolyPoints([]);
    setTextDraft(null);
    isDrawingRef.current = false;
    workingBufRef.current = null;
    if (airbrushTimerRef.current !== null) {
      window.clearInterval(airbrushTimerRef.current);
      airbrushTimerRef.current = null;
    }
    scheduleRender();
  }, [scheduleRender]);

  const handleSelectTool = useCallback(
    (nextTool: PaintToolId) => {
      if (nextTool !== tool) {
        cancelDrafts();
      }
      setTool(nextTool);
      setShowTextPanel(nextTool === 'text');
    },
    [tool, cancelDrafts]
  );

  const handleChangeTextStyle = useCallback((patch: Partial<PaintTextStyle>) => {
    setTextStyle((prev) => ({ ...prev, ...patch }));
  }, []);

  const clampPan = useCallback(
    (px: number, py: number, scale: number): Point => {
      const dispW = canvasW * scale;
      const dispH = canvasH * scale;
      const maxX = Math.max(stageBox.w * 0.45, (dispW + stageBox.w) / 2 - 48);
      const maxY = Math.max(stageBox.h * 0.45, (dispH + stageBox.h) / 2 - 48);
      return {
        x: Math.round(Math.max(-maxX, Math.min(maxX, px))),
        y: Math.round(Math.max(-maxY, Math.min(maxY, py))),
      };
    },
    [canvasW, canvasH, stageBox.w, stageBox.h]
  );

  const updatePan = useCallback(
    (px: number, py: number, scale: number) => {
      panOffsetRef.current = clampPan(px, py, scale);
      scheduleRender();
    },
    [clampPan, scheduleRender]
  );

  const resetView = useCallback(() => {
    setManualZoom(null);
    panOffsetRef.current = { x: 0, y: 0 };
    scheduleRender();
  }, [scheduleRender]);

  // Open a Sprite, Tile or Backdrop asset from Project Assets or PULSAR Library into Paint (isolated studio editing)
  const loadAssetIntoPaint = useCallback(
    (asset: ProjectAsset, preserveId = true) => {
      if (asset.kind !== 'sprite' && asset.kind !== 'tile' && asset.kind !== 'backdrop') return;
      const w = Math.max(
        MIN_CANVAS_DIM,
        Math.min(
          asset.kind === 'sprite' ? MAX_SPRITE_DIM : MAX_CANVAS_W,
          Math.round(asset.width ?? (asset.kind === 'backdrop' ? 320 : 16))
        )
      );
      const h = Math.max(
        MIN_CANVAS_DIM,
        Math.min(
          asset.kind === 'sprite' ? MAX_SPRITE_DIM : MAX_CANVAS_H,
          Math.round(asset.height ?? (asset.kind === 'backdrop' ? 240 : 16))
        )
      );
      const loadedFrames: PaintLayer[][] =
        (asset.kind === 'sprite' || asset.kind === 'tile') &&
        Array.isArray(asset.frames) &&
        asset.frames.length > 0
          ? asset.frames.map((fr) => deserializePaintLayers(fr, w, h))
          : [deserializePaintLayers(asset.layers, w, h)];
      const rawStates =
        asset.kind === 'sprite' && Array.isArray(asset.animStates) && asset.animStates.length > 0
          ? sanitizeSpriteAnimStates(asset.animStates, Math.max(0, loadedFrames.length - 1))
          : [];
      const nextStates: SpriteAnimClip[] =
        rawStates.length > 0
          ? rawStates
          : [
              {
                id: 'idle',
                name: 'Idle',
                startFrame: 0,
                endFrame: Math.max(0, loadedFrames.length - 1),
                fps: asset.animFps ?? (asset.kind === 'tile' ? 4 : 8),
                loop: true,
              },
            ];
      const firstClip = nextStates[0];
      const firstFrame = loadedFrames[firstClip.startFrame] ?? loadedFrames[0];
      cancelDrafts();
      clearHistory();
      resetView();
      setStageTarget('studio');
      setEditingAssetKind(asset.kind);
      setCanvasW(w);
      setCanvasH(h);
      setAnimFrames(loadedFrames);
      setAnimStates(nextStates);
      setActiveStateId(firstClip.id);
      setActiveFrameIndex(firstClip.startFrame);
      setAnimFps(firstClip.fps ?? asset.animFps ?? 8);
      setIsPlayingAnim(false);
      setLayers(firstFrame);
      setActiveLayerId(firstFrame[firstFrame.length - 1]?.id ?? firstFrame[0].id);
      setEditingAssetId(preserveId ? asset.id : undefined);
      setEditingAssetName(asset.name);
      onNotify?.(
        nextStates.length > 1
          ? `Loaded "${asset.name}" (${w}×${h}, ${nextStates.length} states · ${loadedFrames.length} frames) into Paint.`
          : loadedFrames.length > 1
            ? `Loaded "${asset.name}" (${w}×${h}, ${loadedFrames.length} frames) into Paint.`
            : `Loaded ${asset.kind} "${asset.name}" (${w}×${h}) into Paint.`
      );
    },
    [cancelDrafts, clearHistory, resetView, onNotify]
  );

  // Import an external PNG/JPG/WebP/GIF file into Paint, quantized cleanly to EHB-64
  const importExternalImageFile = useCallback(
    async (file: File) => {
      try {
        const quantized = await quantizeImageToEhb64(file, {
          maxW: MAX_CANVAS_W,
          maxH: MAX_CANVAS_H,
        });
        const baseName =
          file.name
            .replace(/\.[^.]+$/, '')
            .replace(/[_-]+/g, ' ')
            .trim()
            .slice(0, 48) || 'Imported Image';
        const inferredRole: PaintAssetRole =
          quantized.width <= 64 && quantized.height <= 64 && /\btile/i.test(baseName)
            ? 'tile'
            : quantized.width <= 128 && quantized.height <= 128
              ? 'sprite'
              : 'backdrop';
        const layerId = nextLayerId();
        const freshLayers: PaintLayer[] = [
          {
            id: layerId,
            name: baseName.slice(0, 32),
            visible: true,
            pixels: quantized.pixels,
          },
        ];
        cancelDrafts();
        clearHistory();
        resetView();
        setStageTarget('studio');
        setEditingAssetKind(inferredRole);
        setCanvasW(quantized.width);
        setCanvasH(quantized.height);
        setAnimFrames([freshLayers]);
        setAnimStates([{ id: 'idle', name: 'Idle', startFrame: 0, endFrame: 0, fps: 8, loop: true }]);
        setActiveStateId('idle');
        setActiveFrameIndex(0);
        setIsPlayingAnim(false);
        setLayers(freshLayers);
        setActiveLayerId(layerId);
        setEditingAssetId(undefined);
        setEditingAssetName(baseName);
        onNotify?.(
          `Loaded "${file.name}" (${quantized.width}×${quantized.height}) into Paint. Use File → Save (Ctrl+S) to keep it.`
        );
      } catch {
        onNotify?.(`Could not load "${file.name}". Please use a valid PNG, JPG, WebP or GIF image.`);
      }
    },
    [cancelDrafts, clearHistory, resetView, onNotify]
  );

  // Keep active frame synced inside animFrames whenever layers change
  useEffect(() => {
    setAnimFrames((prev) => {
      if (prev[activeFrameIndex] === layers) return prev;
      const next = [...prev];
      next[activeFrameIndex] = layers;
      return next;
    });
  }, [layers, activeFrameIndex]);

  // Rebuild cached Onion Skin offscreen canvas when previous frame within the active state changes
  useEffect(() => {
    if (!onionSkin || activeFrameIndex <= activeClip.startFrame || !animFrames[activeFrameIndex - 1]) {
      onionCanvasRef.current = null;
      scheduleRender();
      return;
    }
    const prevLayers = animFrames[activeFrameIndex - 1];
    const off = document.createElement('canvas');
    off.width = canvasW;
    off.height = canvasH;
    const octx = off.getContext('2d');
    if (octx) {
      const flat = compositeLayersToBuffer(prevLayers, canvasW, canvasH);
      const img = octx.createImageData(canvasW, canvasH);
      blitBufferToImageData(flat, img);
      octx.putImageData(img, 0, 0);
    }
    onionCanvasRef.current = off;
    scheduleRender();
  }, [onionSkin, activeFrameIndex, activeClip.startFrame, animFrames, canvasW, canvasH, scheduleRender]);

  // Live animation preview playback loop scoped to the active animation state
  useEffect(() => {
    const startIdx = Math.max(0, Math.min(animFrames.length - 1, activeClip.startFrame));
    const endIdx = Math.max(startIdx, Math.min(animFrames.length - 1, activeClip.endFrame));
    if (!isPlayingAnim || endIdx <= startIdx) return;
    const fps = Math.max(1, activeClip.fps || animFps);
    const intervalMs = Math.max(33, Math.round(1000 / fps));
    const id = window.setInterval(() => {
      setActiveFrameIndex((prev) => {
        let nextIdx = prev + 1;
        if (nextIdx > endIdx) {
          if (activeClip.loop) {
            nextIdx = startIdx;
          } else {
            setIsPlayingAnim(false);
            return endIdx;
          }
        }
        const targetLayers = animFrames[nextIdx];
        if (targetLayers) {
          setLayers(targetLayers);
          setActiveLayerId(targetLayers[targetLayers.length - 1]?.id ?? targetLayers[0].id);
        }
        return nextIdx;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isPlayingAnim, activeClip, animFps, animFrames]);

  const handleSelectAnimState = useCallback(
    (stateId: string) => {
      const clip = animStates.find((s) => s.id === stateId);
      if (!clip) return;
      setIsPlayingAnim(false);
      cancelDrafts();
      const committedFrames = animFrames.map((fr, idx) => (idx === activeFrameIndex ? layers : fr));
      setAnimFrames(committedFrames);
      const targetIdx = Math.max(0, Math.min(committedFrames.length - 1, clip.startFrame));
      const targetLayers = committedFrames[targetIdx] ?? layers;
      setActiveStateId(clip.id);
      setActiveFrameIndex(targetIdx);
      setAnimFps(clip.fps);
      setLayers(targetLayers);
      setActiveLayerId(targetLayers[targetLayers.length - 1]?.id ?? targetLayers[0].id);
      clearHistory();
    },
    [animStates, animFrames, activeFrameIndex, layers, cancelDrafts, clearHistory]
  );

  const handleAddAnimState = useCallback(
    (rawName: string) => {
      const name = rawName.trim().slice(0, 24);
      if (!name) return;
      if (animStates.length >= MAX_SPRITE_ANIM_STATES) {
        onNotify?.(`Maximum ${MAX_SPRITE_ANIM_STATES} animation states per sprite reached.`);
        return;
      }
      if (animFrames.length >= MAX_SPRITE_FRAMES) {
        onNotify?.(`Maximum ${MAX_SPRITE_FRAMES} total frames per sprite reached.`);
        return;
      }
      setIsPlayingAnim(false);
      cancelDrafts();
      const committedFrames = animFrames.map((fr, idx) => (idx === activeFrameIndex ? layers : fr));
      const cloned = cloneLayers(layers).map((l) => ({ ...l, id: nextLayerId() }));
      const newFrameIdx = committedFrames.length;
      const nextFrames = [...committedFrames, cloned];

      const existingIds = new Set(animStates.map((s) => s.id.toLowerCase()));
      let id = normalizeAnimStateSlug(name);
      if (existingIds.has(id)) {
        let n = 2;
        while (existingIds.has(`${id.slice(0, 20)}_${n}`)) n += 1;
        id = `${id.slice(0, 20)}_${n}`;
      }
      const preset = getDefaultAnimPreset(name);
      const nextClip: SpriteAnimClip = {
        id,
        name,
        startFrame: newFrameIdx,
        endFrame: newFrameIdx,
        fps: preset.fps,
        loop: preset.loop,
      };
      setAnimFrames(nextFrames);
      setAnimStates((prev) => [...prev, nextClip]);
      setActiveStateId(nextClip.id);
      setActiveFrameIndex(newFrameIdx);
      setAnimFps(nextClip.fps);
      setLayers(cloned);
      setActiveLayerId(cloned[cloned.length - 1]?.id ?? cloned[0].id);
      clearHistory();
      onNotify?.(`Added "${name}" state (${preset.fps} FPS · ${preset.loop ? 'Loop' : 'Once'}).`);
    },
    [animStates, animFrames, activeFrameIndex, layers, cancelDrafts, clearHistory, onNotify]
  );

  const handleAddStarterAnimSet = useCallback(() => {
    const starterNames = ['Idle', 'Walk', 'Attack', 'Hit', 'Death'];
    const existingLower = new Set(animStates.map((s) => s.name.trim().toLowerCase()));
    const toCreate = starterNames.filter((n) => !existingLower.has(n.toLowerCase()));
    if (toCreate.length === 0) {
      onNotify?.('Idle, Walk, Attack, Hit & Death states are already set up.');
      return;
    }
    setIsPlayingAnim(false);
    cancelDrafts();
    const committedFrames = animFrames.map((fr, idx) => (idx === activeFrameIndex ? layers : fr));
    const nextFrames = [...committedFrames];
    const nextStates = [...animStates];
    const existingIds = new Set(nextStates.map((s) => s.id.toLowerCase()));
    let addedCount = 0;

    for (const name of toCreate) {
      if (nextStates.length >= MAX_SPRITE_ANIM_STATES || nextFrames.length >= MAX_SPRITE_FRAMES) {
        break;
      }
      let id = normalizeAnimStateSlug(name);
      if (existingIds.has(id)) {
        let n = 2;
        while (existingIds.has(`${id.slice(0, 20)}_${n}`)) n += 1;
        id = `${id.slice(0, 20)}_${n}`;
      }
      existingIds.add(id);
      const preset = getDefaultAnimPreset(name);
      const cloned = cloneLayers(layers).map((l) => ({ ...l, id: nextLayerId() }));
      const idx = nextFrames.length;
      nextFrames.push(cloned);
      nextStates.push({
        id,
        name,
        startFrame: idx,
        endFrame: idx,
        fps: preset.fps,
        loop: preset.loop,
      });
      addedCount += 1;
    }

    if (addedCount > 0) {
      setAnimFrames(nextFrames);
      setAnimStates(nextStates);
      onNotify?.(`Added ${addedCount} animation states (ready to draw in each tab).`);
    }
  }, [animStates, animFrames, activeFrameIndex, layers, cancelDrafts, onNotify]);

  const handleRenameAnimState = useCallback(
    (stateId: string, rawName: string) => {
      const name = rawName.trim().slice(0, 24);
      if (!name) return;
      setAnimStates((prev) => {
        const existingIds = new Set(
          prev.filter((s) => s.id !== stateId).map((s) => s.id.toLowerCase())
        );
        let nextId = normalizeAnimStateSlug(name);
        if (existingIds.has(nextId)) {
          let n = 2;
          while (existingIds.has(`${nextId.slice(0, 20)}_${n}`)) n += 1;
          nextId = `${nextId.slice(0, 20)}_${n}`;
        }
        if (activeStateId === stateId) {
          setActiveStateId(nextId);
        }
        return prev.map((s) => (s.id === stateId ? { ...s, id: nextId, name } : s));
      });
    },
    [activeStateId]
  );

  const handleUpdateActiveStateMeta = useCallback(
    (patch: { fps?: number; loop?: boolean }) => {
      if (typeof patch.fps === 'number') {
        setAnimFps(patch.fps);
      }
      setAnimStates((prev) =>
        prev.map((s) =>
          s.id === activeClip.id
            ? {
                ...s,
                ...(typeof patch.fps === 'number'
                  ? { fps: Math.max(1, Math.min(30, Math.round(patch.fps))) }
                  : {}),
                ...(typeof patch.loop === 'boolean' ? { loop: patch.loop } : {}),
              }
            : s
        )
      );
    },
    [activeClip.id]
  );

  const handleDeleteAnimState = useCallback(
    (stateId: string) => {
      if (animStates.length <= 1) return;
      const targetIdx = animStates.findIndex((s) => s.id === stateId);
      if (targetIdx < 0) return;
      const target = animStates[targetIdx];
      setIsPlayingAnim(false);
      cancelDrafts();
      const committedFrames = animFrames.map((fr, idx) => (idx === activeFrameIndex ? layers : fr));
      const removeStart = Math.max(0, target.startFrame);
      const removeEnd = Math.max(removeStart, Math.min(committedFrames.length - 1, target.endFrame));
      const removeCount = removeEnd - removeStart + 1;
      const nextFrames = committedFrames.filter((_, i) => i < removeStart || i > removeEnd);
      if (nextFrames.length === 0) return;

      const nextStates = animStates
        .filter((s) => s.id !== stateId)
        .map((s) =>
          s.startFrame > removeEnd
            ? {
                ...s,
                startFrame: s.startFrame - removeCount,
                endFrame: s.endFrame - removeCount,
              }
            : s
        );
      const nextClip = nextStates[Math.max(0, targetIdx - 1)] ?? nextStates[0];
      const nextFrameIdx = Math.max(0, Math.min(nextFrames.length - 1, nextClip.startFrame));
      const nextLayers = nextFrames[nextFrameIdx];
      setAnimFrames(nextFrames);
      setAnimStates(nextStates);
      setActiveStateId(nextClip.id);
      setActiveFrameIndex(nextFrameIdx);
      setAnimFps(nextClip.fps);
      setLayers(nextLayers);
      setActiveLayerId(nextLayers[nextLayers.length - 1]?.id ?? nextLayers[0].id);
      clearHistory();
    },
    [animStates, animFrames, activeFrameIndex, layers, cancelDrafts, clearHistory]
  );

  const handleSelectFrame = useCallback(
    (index: number) => {
      if (index < 0 || index >= animFrames.length) return;
      setIsPlayingAnim(false);
      cancelDrafts();
      const target = animFrames[index];
      setActiveFrameIndex(index);
      setLayers(target);
      setActiveLayerId(target[target.length - 1]?.id ?? target[0].id);
      clearHistory();
    },
    [animFrames, cancelDrafts, clearHistory]
  );

  const handleAddFrame = useCallback(() => {
    if (animFrames.length >= MAX_SPRITE_FRAMES) return;
    setIsPlayingAnim(false);
    cancelDrafts();
    const freshId = nextLayerId();
    const blankFrame: PaintLayer[] = [
      {
        id: freshId,
        name: 'Layer 1',
        visible: true,
        pixels: createPixelBuffer(canvasW, canvasH, -1),
      },
    ];
    const insertAt = Math.min(
      Math.max(activeClip.startFrame, activeFrameIndex) + 1,
      activeClip.endFrame + 1
    );
    const nextFrames = [...animFrames];
    nextFrames[activeFrameIndex] = layers;
    nextFrames.splice(insertAt, 0, blankFrame);
    const oldEnd = activeClip.endFrame;
    setAnimStates((prev) =>
      prev.map((s) => {
        if (s.id === activeClip.id) {
          return { ...s, endFrame: s.endFrame + 1 };
        }
        if (s.startFrame > oldEnd) {
          return { ...s, startFrame: s.startFrame + 1, endFrame: s.endFrame + 1 };
        }
        return s;
      })
    );
    setAnimFrames(nextFrames);
    setActiveFrameIndex(insertAt);
    setLayers(blankFrame);
    setActiveLayerId(freshId);
    clearHistory();
  }, [animFrames, activeFrameIndex, activeClip, layers, canvasW, canvasH, cancelDrafts, clearHistory]);

  const handleDuplicateFrame = useCallback(() => {
    if (animFrames.length >= MAX_SPRITE_FRAMES) return;
    setIsPlayingAnim(false);
    cancelDrafts();
    const cloned = cloneLayers(layers).map((l) => ({ ...l, id: nextLayerId() }));
    const insertAt = Math.min(
      Math.max(activeClip.startFrame, activeFrameIndex) + 1,
      activeClip.endFrame + 1
    );
    const nextFrames = [...animFrames];
    nextFrames[activeFrameIndex] = layers;
    nextFrames.splice(insertAt, 0, cloned);
    const oldEnd = activeClip.endFrame;
    setAnimStates((prev) =>
      prev.map((s) => {
        if (s.id === activeClip.id) {
          return { ...s, endFrame: s.endFrame + 1 };
        }
        if (s.startFrame > oldEnd) {
          return { ...s, startFrame: s.startFrame + 1, endFrame: s.endFrame + 1 };
        }
        return s;
      })
    );
    setAnimFrames(nextFrames);
    setActiveFrameIndex(insertAt);
    setLayers(cloned);
    setActiveLayerId(cloned[cloned.length - 1]?.id ?? cloned[0].id);
    clearHistory();
  }, [animFrames, activeFrameIndex, activeClip, layers, cancelDrafts, clearHistory]);

  const handleDeleteFrame = useCallback(() => {
    if (animFrames.length <= 1 || activeClip.endFrame <= activeClip.startFrame) return;
    setIsPlayingAnim(false);
    cancelDrafts();
    const oldEnd = activeClip.endFrame;
    const nextFrames = animFrames.filter((_, i) => i !== activeFrameIndex);
    const nextStates = animStates.map((s) => {
      if (s.id === activeClip.id) {
        return { ...s, endFrame: Math.max(s.startFrame, s.endFrame - 1) };
      }
      if (s.startFrame > oldEnd) {
        return { ...s, startFrame: s.startFrame - 1, endFrame: s.endFrame - 1 };
      }
      return s;
    });
    const updatedClip = nextStates.find((s) => s.id === activeClip.id) ?? nextStates[0];
    const nextIdx = Math.max(
      updatedClip.startFrame,
      Math.min(activeFrameIndex, updatedClip.endFrame)
    );
    const target = nextFrames[nextIdx];
    setAnimStates(nextStates);
    setAnimFrames(nextFrames);
    setActiveFrameIndex(nextIdx);
    setLayers(target);
    setActiveLayerId(target[target.length - 1]?.id ?? target[0].id);
    clearHistory();
  }, [animFrames, animStates, activeClip, activeFrameIndex, cancelDrafts, clearHistory]);

  useEffect(() => {
    if (!assetRequest || assetRequest.nonce === lastAssetRequestNonceRef.current) return;
    lastAssetRequestNonceRef.current = assetRequest.nonce;
    loadAssetIntoPaint(assetRequest.asset);
  }, [assetRequest, loadAssetIntoPaint]);

  const stepZoom = useCallback(
    (direction: 1 | -1) => {
      if (magnifyMode) {
        setMagZoom((z) => {
          if (direction > 0) {
            return ZOOM_STEPS.find((s) => s > z) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
          }
          return [...ZOOM_STEPS].reverse().find((s) => s < z && s >= 2) ?? 2;
        });
      } else {
        setManualZoom((cur) => {
          const base = cur ?? autoScale;
          const next =
            direction > 0
              ? (ZOOM_STEPS.find((s) => s > base + 0.01) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1])
              : ([...ZOOM_STEPS].reverse().find((s) => s < base - 0.01) ?? ZOOM_STEPS[0]);
          const ratio = next / base;
          panOffsetRef.current = clampPan(
            panOffsetRef.current.x * ratio,
            panOffsetRef.current.y * ratio,
            next
          );
          return next;
        });
      }
    },
    [magnifyMode, autoScale, clampPan]
  );

  const handleZoomIn = useCallback(() => stepZoom(1), [stepZoom]);
  const handleZoomOut = useCallback(() => stepZoom(-1), [stepZoom]);

  // Smooth Mouse-Wheel Zoom anchored to exact pixel under cursor (zero scroll jumps)
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const dir: 1 | -1 = e.deltaY < 0 ? 1 : -1;

      if (magnifyMode) {
        stepZoom(dir);
        return;
      }

      const oldScale = manualZoom ?? autoScale;
      const nextScale =
        dir > 0
          ? (ZOOM_STEPS.find((s) => s > oldScale + 0.01) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1])
          : ([...ZOOM_STEPS].reverse().find((s) => s < oldScale - 0.01) ?? ZOOM_STEPS[0]);

      if (nextScale === oldScale) return;

      const vpRect = vp.getBoundingClientRect();
      const cx = e.clientX - (vpRect.left + vpRect.width / 2);
      const cy = e.clientY - (vpRect.top + vpRect.height / 2);
      const ratio = nextScale / oldScale;
      const curPan = panOffsetRef.current;
      panOffsetRef.current = clampPan(
        cx - (cx - curPan.x) * ratio,
        cy - (cy - curPan.y) * ratio,
        nextScale
      );
      setManualZoom(nextScale);
      scheduleRender();
    };

    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
  }, [magnifyMode, manualZoom, autoScale, stepZoom, clampPan, scheduleRender]);

  // Flush a tiny dirty region directly into offscreen ImageData (<0.05ms — zero React re-renders!)
  const flushDirtyRect = useCallback(
    (x0: number, y0: number, x1: number, y1: number, pad: number) => {
      const off = offscreenCanvasRef.current;
      const imgData = offImageDataRef.current;
      const dst32 = offPixels32Ref.current;
      const activeBuf = workingBufRef.current;
      if (!off || !imgData || !dst32 || !activeBuf) return;
      const octx = off.getContext('2d');
      if (!octx) return;

      const st = renderStateRef.current;
      const boxes: [number, number, number, number][] = [
        [x0 - pad, y0 - pad, x1 + pad, y1 + pad],
      ];
      if (st.symmetry === 'x' || st.symmetry === 'quad') {
        boxes.push([
          st.canvasW - 1 - x1 - pad,
          y0 - pad,
          st.canvasW - 1 - x0 + pad,
          y1 + pad,
        ]);
      }
      if (st.symmetry === 'y' || st.symmetry === 'quad') {
        boxes.push([
          x0 - pad,
          st.canvasH - 1 - y1 - pad,
          x1 + pad,
          st.canvasH - 1 - y0 + pad,
        ]);
      }
      if (st.symmetry === 'quad') {
        boxes.push([
          st.canvasW - 1 - x1 - pad,
          st.canvasH - 1 - y1 - pad,
          st.canvasW - 1 - x0 + pad,
          st.canvasH - 1 - y0 + pad,
        ]);
      }

      for (const [bx0, by0, bx1, by1] of boxes) {
        const dirty = updateCompositeDirtyRect(
          st.layers,
          st.activeLayerIndex,
          activeBuf,
          compositeBufRef.current,
          dst32,
          st.canvasW,
          st.canvasH,
          bx0,
          by0,
          bx1,
          by1,
          cycleActiveRef.current ? cycleLutRef.current : EHB_ABGR32
        );
        if (dirty) {
          octx.putImageData(imgData, 0, 0, dirty.rx, dirty.ry, dirty.rw, dirty.rh);
        }
      }

      // Keep Stage live smoothly for Stage sprites without spamming every mouse pixel
      if (stageTarget === 'sprite' && isValidSpriteSize(st.canvasW) && st.canvasW === st.canvasH) {
        const now = performance.now();
        const throttleMs = st.canvasW >= 64 ? 180 : 90;
        if (now - liveSyncThrottleRef.current > throttleMs) {
          liveSyncThrottleRef.current = now;
          localCommitGuardRef.current = true;
          onUpdatePixels(toNumberArray(compositeBufRef.current), st.canvasW);
        }
      }

      scheduleRender();
    },
    [stageTarget, onUpdatePixels, scheduleRender]
  );

  // Convert pointer event on viewport canvas to exact canvas pixel coordinates
  const getPixelCoord = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>): Point | null => {
      const canvas = mainCanvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const proj = getProjection();
      const localX = e.clientX - rect.left;
      const localY = e.clientY - rect.top;
      const x = Math.floor((localX - proj.originX) / proj.scale);
      const y = Math.floor((localY - proj.originY) / proj.scale);
      const st = renderStateRef.current;
      if (x < 0 || y < 0 || x >= st.canvasW || y >= st.canvasH) return null;
      return { x, y };
    },
    [getProjection]
  );

  const updateCoordReadout = useCallback((pt: Point | null) => {
    const el = coordSpanRef.current;
    if (!el) return;
    if (!renderStateRef.current.showCoords || !pt) {
      el.textContent = '';
    } else {
      el.textContent = `X:${String(pt.x).padStart(3, '0')} Y:${String(pt.y).padStart(3, '0')} ·`;
    }
  }, []);

  const commitPolygon = useCallback(
    (verts: Point[], secondary: boolean) => {
      if (verts.length < 2) {
        setPolyPoints([]);
        return;
      }
      pushHistory();
      const next = new Int8Array(activeLayer.pixels);
      const color = secondary ? -1 : selectedColor;
      const pts =
        tool === 'poly-filled' && verts.length >= 3
          ? getPolygonFilledPoints(verts, canvasW, canvasH)
          : getPolygonOutlinePoints(verts, true);
      for (const p of pts) {
        for (const sp of expandSymmetryPoints(p.x, p.y, canvasW, canvasH, symmetry)) {
          applyPixelMode(next, canvasW, canvasH, sp.x, sp.y, color, replaceTargetRef.current, drawMode, secondary);
        }
      }
      commitActiveLayerPixels(next);
      setPolyPoints([]);
    },
    [activeLayer.pixels, selectedColor, tool, canvasW, canvasH, symmetry, drawMode, pushHistory, commitActiveLayerPixels]
  );

  const commitText = useCallback(
    (draft: TextDraft) => {
      if (draft.text.length > 0) {
        pushHistory();
        const next = new Int8Array(activeLayer.pixels);
        const color = draft.isSecondary ? -1 : selectedColor;
        const fgInfo = getEhbColor(selectedColor);
        const shadowColor = draft.isSecondary
          ? -1
          : fgInfo.isHalfbrite
            ? 0
            : getHalfbriteIndex(selectedColor);
        const styled = rasterizeStyledText(
          draft.text,
          draft.origin.x,
          draft.origin.y,
          textStyle
        );
        for (const p of styled.pixels) {
          applyPixelMode(
            next,
            canvasW,
            canvasH,
            p.x,
            p.y,
            p.isShadow ? shadowColor : color,
            replaceTargetRef.current,
            drawMode,
            draft.isSecondary
          );
        }
        commitActiveLayerPixels(next);
      }
      setTextDraft(null);
    },
    [
      activeLayer.pixels,
      selectedColor,
      textStyle,
      canvasW,
      canvasH,
      drawMode,
      pushHistory,
      commitActiveLayerPixels,
    ]
  );

  // Viewport-wide Middle Mouse Button / Space+Drag 360° Camera Panning
  const startPanning = (e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    isPanningRef.current = true;
    setIsPanning(true);
    panStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      originPanX: panOffsetRef.current.x,
      originPanY: panOffsetRef.current.y,
      originMagX: magCenterRef.current.x,
      originMagY: magCenterRef.current.y,
      mode: magnifyMode ? 'magnify' : 'normal',
    };
    viewportRef.current?.setPointerCapture(e.pointerId);
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPanningRef.current || !panStartRef.current) return;
    const dx = e.clientX - panStartRef.current.x;
    const dy = e.clientY - panStartRef.current.y;
    if (panStartRef.current.mode === 'magnify') {
      const nx = Math.max(
        0,
        Math.min(canvasW - 1, Math.round(panStartRef.current.originMagX - dx / magZoom))
      );
      const ny = Math.max(
        0,
        Math.min(canvasH - 1, Math.round(panStartRef.current.originMagY - dy / magZoom))
      );
      magCenterRef.current = { x: nx, y: ny };
      scheduleRender();
    } else {
      updatePan(
        panStartRef.current.originPanX + dx,
        panStartRef.current.originPanY + dy,
        activeScale
      );
    }
  };

  const stopPanning = (e?: React.PointerEvent<HTMLElement>) => {
    if (!isPanningRef.current) return;
    isPanningRef.current = false;
    setIsPanning(false);
    panStartRef.current = null;
    if (e && viewportRef.current?.hasPointerCapture(e.pointerId)) {
      viewportRef.current.releasePointerCapture(e.pointerId);
    }
  };

  const getBrushPad = () => {
    if (customBrush) {
      return Math.ceil(Math.max(customBrush.width, customBrush.height) / 2) + 1;
    }
    return 4;
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 1 || isSpaceHeld) {
      startPanning(e);
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    const pt = getPixelCoord(e);
    if (!pt) return;

    const isSecondary = e.button === 2;
    const paintColor = isSecondary ? -1 : selectedColor;

    // Alt-click or Picker tool -> Eyedropper
    if (e.altKey || tool === 'picker') {
      const picked = compositeBufRef.current[pt.y * canvasW + pt.x];
      if (picked >= 0) {
        onSelectColor(picked);
      }
      if (tool === 'picker') {
        setTool(prevToolBeforePicker);
      }
      return;
    }

    if (!activeLayer.visible) {
      setLayers((prev) =>
        prev.map((l, idx) => (idx === activeLayerIndex ? { ...l, visible: true } : l))
      );
    }

    replaceTargetRef.current = activeLayer.pixels[pt.y * canvasW + pt.x];

    if (tool === 'text') {
      if (textDraft) {
        commitText(textDraft);
      }
      setTextDraft({ origin: pt, text: '', isSecondary });
      return;
    }

    if (tool === 'curve' && curveDraft) {
      pushHistory();
      const next = new Int8Array(activeLayer.pixels);
      const curveColor = curveDraft.isSecondary ? -1 : selectedColor;
      const pts = getQuadraticCurvePoints(curveDraft.p0, pt, curveDraft.p2);
      for (const p of pts) {
        stampBrushAt(
          next,
          canvasW,
          canvasH,
          p.x,
          p.y,
          curveColor,
          replaceTargetRef.current,
          drawMode,
          symmetry,
          builtinBrush,
          customBrush,
          curveDraft.isSecondary
        );
      }
      commitActiveLayerPixels(next);
      setCurveDraft(null);
      return;
    }

    if (tool === 'poly' || tool === 'poly-filled') {
      if (isSecondary && polyPoints.length >= 2) {
        commitPolygon(polyPoints, polySecondary);
        return;
      }
      if (
        polyPoints.length >= 3 &&
        Math.abs(pt.x - polyPoints[0].x) <= 1 &&
        Math.abs(pt.y - polyPoints[0].y) <= 1
      ) {
        commitPolygon(polyPoints, polySecondary);
        return;
      }
      if (polyPoints.length === 0) {
        setPolySecondary(isSecondary);
      }
      setPolyPoints((prev) => [...prev, pt]);
      return;
    }

    if (tool === 'fill') {
      const next = new Int8Array(activeLayer.pixels);
      if (floodFillBuffer(next, canvasW, canvasH, pt.x, pt.y, paintColor)) {
        pushHistory();
        commitActiveLayerPixels(next);
      }
      return;
    }

    if (tool === 'freehand' || tool === 'dotted') {
      e.currentTarget.setPointerCapture(e.pointerId);
      pushHistory();
      // Allocate working copy ONCE per stroke; all move ticks mutate in-place + dirty-rect blit!
      const buf = new Int8Array(activeLayer.pixels);
      stampBrushAt(
        buf,
        canvasW,
        canvasH,
        pt.x,
        pt.y,
        paintColor,
        replaceTargetRef.current,
        drawMode,
        symmetry,
        builtinBrush,
        customBrush,
        isSecondary
      );
      workingBufRef.current = buf;
      isDrawingRef.current = true;
      lastStrokePtRef.current = pt;
      strokeSecondaryRef.current = isSecondary;
      flushDirtyRect(pt.x, pt.y, pt.x, pt.y, getBrushPad());
      return;
    }

    if (tool === 'airbrush') {
      e.currentTarget.setPointerCapture(e.pointerId);
      pushHistory();
      const buf = new Int8Array(activeLayer.pixels);
      const radius = Math.max(
        2,
        Math.ceil(Math.sqrt(BUILTIN_BRUSHES[builtinBrush].offsets.length) * 1.6)
      );
      sprayAirbrush(
        buf,
        canvasW,
        canvasH,
        pt.x,
        pt.y,
        radius,
        6,
        paintColor,
        replaceTargetRef.current,
        drawMode,
        symmetry,
        isSecondary
      );
      workingBufRef.current = buf;
      isDrawingRef.current = true;
      lastStrokePtRef.current = pt;
      strokeSecondaryRef.current = isSecondary;
      flushDirtyRect(pt.x, pt.y, pt.x, pt.y, radius + 1);

      if (airbrushTimerRef.current !== null) {
        window.clearInterval(airbrushTimerRef.current);
      }
      airbrushTimerRef.current = window.setInterval(() => {
        if (!isDrawingRef.current || !workingBufRef.current || !lastStrokePtRef.current) return;
        const cur = lastStrokePtRef.current;
        const sec = strokeSecondaryRef.current;
        const col = sec ? -1 : renderStateRef.current.selectedColor;
        sprayAirbrush(
          workingBufRef.current,
          canvasW,
          canvasH,
          cur.x,
          cur.y,
          radius,
          5,
          col,
          replaceTargetRef.current,
          drawMode,
          symmetry,
          sec
        );
        flushDirtyRect(cur.x, cur.y, cur.x, cur.y, radius + 1);
      }, 48);
      return;
    }

    // Drag-based tools (Line, Curve step 1, Rect, Circle, Ellipse, Brush-Grab) — ref-only until release!
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = pt;
    dragCurrentRef.current = pt;
    dragSecondaryRef.current = isSecondary;
    scheduleRender();
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isPanningRef.current) return;

    const pt = getPixelCoord(e);
    hoverCoordRef.current = pt;
    updateCoordReadout(pt);

    if (!pt) {
      scheduleRender();
      return;
    }

    if (dragStartRef.current) {
      dragCurrentRef.current = pt;
      scheduleRender();
      return;
    }

    if (!isDrawingRef.current || !workingBufRef.current) {
      scheduleRender();
      return;
    }

    if (tool === 'airbrush') {
      lastStrokePtRef.current = pt;
      return;
    }

    const prev = lastStrokePtRef.current;
    if (prev && prev.x === pt.x && prev.y === pt.y) return;

    const sec = strokeSecondaryRef.current;
    const paintColor = sec ? -1 : selectedColor;
    const buf = workingBufRef.current;

    if (tool === 'freehand' && prev) {
      const pts = getLinePoints(prev.x, prev.y, pt.x, pt.y);
      for (const p of pts) {
        stampBrushAt(
          buf,
          canvasW,
          canvasH,
          p.x,
          p.y,
          paintColor,
          replaceTargetRef.current,
          drawMode,
          symmetry,
          builtinBrush,
          customBrush,
          sec
        );
      }
      flushDirtyRect(prev.x, prev.y, pt.x, pt.y, getBrushPad());
    } else if (tool === 'dotted') {
      stampBrushAt(
        buf,
        canvasW,
        canvasH,
        pt.x,
        pt.y,
        paintColor,
        replaceTargetRef.current,
        drawMode,
        symmetry,
        builtinBrush,
        customBrush,
        sec
      );
      flushDirtyRect(pt.x, pt.y, pt.x, pt.y, getBrushPad());
    }

    lastStrokePtRef.current = pt;
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isPanningRef.current) {
      stopPanning(e);
      return;
    }

    if (airbrushTimerRef.current !== null) {
      window.clearInterval(airbrushTimerRef.current);
      airbrushTimerRef.current = null;
    }

    if (isDrawingRef.current) {
      const finished = workingBufRef.current;
      isDrawingRef.current = false;
      lastStrokePtRef.current = null;
      workingBufRef.current = null;
      // Single React state commit at end of stroke!
      if (finished) {
        commitActiveLayerPixels(finished);
      }
      return;
    }

    const ds = dragStartRef.current;
    if (!ds) return;
    const endPt = getPixelCoord(e) ?? dragCurrentRef.current ?? ds;
    const sec = dragSecondaryRef.current;
    const paintColor = sec ? -1 : selectedColor;

    dragStartRef.current = null;
    dragCurrentRef.current = null;

    if (tool === 'curve') {
      setCurveDraft({ p0: ds, p2: endPt, isSecondary: sec });
      return;
    }

    if (tool === 'brush-grab') {
      const minX = Math.min(ds.x, endPt.x);
      const maxX = Math.max(ds.x, endPt.x);
      const minY = Math.min(ds.y, endPt.y);
      const maxY = Math.max(ds.y, endPt.y);
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const bPixels = new Int8Array(bw * bh);
      bPixels.fill(-1);
      for (let y = 0; y < bh; y++) {
        for (let x = 0; x < bw; x++) {
          bPixels[y * bw + x] = activeLayer.pixels[(minY + y) * canvasW + (minX + x)];
        }
      }
      if (sec) {
        pushHistory();
        const next = new Int8Array(activeLayer.pixels);
        for (let y = minY; y <= maxY; y++) {
          for (let x = minX; x <= maxX; x++) {
            next[y * canvasW + x] = -1;
          }
        }
        commitActiveLayerPixels(next);
      }
      setCustomBrush({ width: bw, height: bh, pixels: bPixels });
      setTool('freehand');
      return;
    }

    pushHistory();
    const next = new Int8Array(activeLayer.pixels);

    if (tool === 'line') {
      const pts = getLinePoints(ds.x, ds.y, endPt.x, endPt.y);
      for (const p of pts) {
        stampBrushAt(
          next,
          canvasW,
          canvasH,
          p.x,
          p.y,
          paintColor,
          replaceTargetRef.current,
          drawMode,
          symmetry,
          builtinBrush,
          customBrush,
          sec
        );
      }
    } else if (tool === 'rect' || tool === 'rect-filled') {
      const pts =
        tool === 'rect-filled'
          ? getRectFilledPoints(ds.x, ds.y, endPt.x, endPt.y)
          : getRectOutlinePoints(ds.x, ds.y, endPt.x, endPt.y);
      for (const p of pts) {
        for (const sp of expandSymmetryPoints(p.x, p.y, canvasW, canvasH, symmetry)) {
          applyPixelMode(next, canvasW, canvasH, sp.x, sp.y, paintColor, replaceTargetRef.current, drawMode, sec);
        }
      }
    } else if (tool === 'circle' || tool === 'circle-filled') {
      const r = Math.round(Math.hypot(endPt.x - ds.x, endPt.y - ds.y));
      const pts = getEllipsePoints(ds.x, ds.y, r, r, tool === 'circle-filled');
      for (const p of pts) {
        for (const sp of expandSymmetryPoints(p.x, p.y, canvasW, canvasH, symmetry)) {
          applyPixelMode(next, canvasW, canvasH, sp.x, sp.y, paintColor, replaceTargetRef.current, drawMode, sec);
        }
      }
    } else if (tool === 'ellipse' || tool === 'ellipse-filled') {
      const rx = Math.abs(endPt.x - ds.x);
      const ry = Math.abs(endPt.y - ds.y);
      const pts = getEllipsePoints(ds.x, ds.y, rx, ry, tool === 'ellipse-filled');
      for (const p of pts) {
        for (const sp of expandSymmetryPoints(p.x, p.y, canvasW, canvasH, symmetry)) {
          applyPixelMode(next, canvasW, canvasH, sp.x, sp.y, paintColor, replaceTargetRef.current, drawMode, sec);
        }
      }
    }

    commitActiveLayerPixels(next);
  };

  // Multi-level Undo, Redo & Clear Active Layer
  const handleUndo = useCallback(() => {
    const { past, future } = historyRef.current;
    if (past.length === 0) return;
    const prevEntry = past[past.length - 1];
    const nextPast = past.slice(0, -1);
    const cap = canvasW * canvasH > 65536 ? 25 : 50;

    if (prevEntry.layers[0]?.pixels.length !== canvasW * canvasH) {
      historyRef.current = { past: nextPast, future };
      setHistoryCounts({ undo: nextPast.length, redo: future.length });
      return;
    }

    const currentSnapshot: UndoEntry = {
      layers: cloneLayers(renderStateRef.current.layers),
      activeLayerId,
    };
    const nextFuture = [...future.slice(-(cap - 1)), currentSnapshot];
    historyRef.current = { past: nextPast, future: nextFuture };
    setHistoryCounts({ undo: nextPast.length, redo: nextFuture.length });
    commitLayers(cloneLayers(prevEntry.layers), prevEntry.activeLayerId);
  }, [activeLayerId, canvasW, canvasH, commitLayers]);

  const handleRedo = useCallback(() => {
    const { past, future } = historyRef.current;
    if (future.length === 0) return;
    const nextEntry = future[future.length - 1];
    const nextFuture = future.slice(0, -1);
    const cap = canvasW * canvasH > 65536 ? 25 : 50;

    if (nextEntry.layers[0]?.pixels.length !== canvasW * canvasH) {
      historyRef.current = { past, future: nextFuture };
      setHistoryCounts({ undo: past.length, redo: nextFuture.length });
      return;
    }

    const currentSnapshot: UndoEntry = {
      layers: cloneLayers(renderStateRef.current.layers),
      activeLayerId,
    };
    const nextPast = [...past.slice(-(cap - 1)), currentSnapshot];
    historyRef.current = { past: nextPast, future: nextFuture };
    setHistoryCounts({ undo: nextPast.length, redo: nextFuture.length });
    commitLayers(cloneLayers(nextEntry.layers), nextEntry.activeLayerId);
  }, [activeLayerId, canvasW, canvasH, commitLayers]);

  const handleClearLayer = useCallback(() => {
    cancelDrafts();
    pushHistory();
    commitActiveLayerPixels(createPixelBuffer(canvasW, canvasH, -1));
  }, [cancelDrafts, pushHistory, commitActiveLayerPixels, canvasW, canvasH]);

  // Layer Management Operations
  const handleAddLayer = useCallback(() => {
    pushHistory();
    const id = nextLayerId();
    const newLayer: PaintLayer = {
      id,
      name: `Layer ${layers.length + 1}`,
      visible: true,
      pixels: createPixelBuffer(canvasW, canvasH, -1),
    };
    const nextLayers = [
      ...layers.slice(0, activeLayerIndex + 1),
      newLayer,
      ...layers.slice(activeLayerIndex + 1),
    ];
    commitLayers(nextLayers, id);
  }, [pushHistory, layers, canvasW, canvasH, activeLayerIndex, commitLayers]);

  const handleDuplicateLayer = useCallback(() => {
    pushHistory();
    const id = nextLayerId();
    const dup: PaintLayer = {
      id,
      name: `${activeLayer.name} Copy`,
      visible: true,
      pixels: new Int8Array(activeLayer.pixels),
    };
    const nextLayers = [
      ...layers.slice(0, activeLayerIndex + 1),
      dup,
      ...layers.slice(activeLayerIndex + 1),
    ];
    commitLayers(nextLayers, id);
  }, [pushHistory, activeLayer, layers, activeLayerIndex, commitLayers]);

  const handleToggleLayerVisibility = (id: string) => {
    const nextLayers = layers.map((l) =>
      l.id === id ? { ...l, visible: !l.visible } : l
    );
    commitLayers(nextLayers);
  };

  const handleMoveLayer = (dir: 1 | -1) => {
    const targetIdx = activeLayerIndex + dir;
    if (targetIdx < 0 || targetIdx >= layers.length) return;
    pushHistory();
    const next = [...layers];
    const [moved] = next.splice(activeLayerIndex, 1);
    next.splice(targetIdx, 0, moved);
    commitLayers(next);
  };

  const handleMergeLayerDown = () => {
    if (activeLayerIndex <= 0) return;
    pushHistory();
    const upper = layers[activeLayerIndex];
    const lower = layers[activeLayerIndex - 1];
    const merged = new Int8Array(lower.pixels);
    for (let i = 0; i < merged.length; i++) {
      if (upper.pixels[i] >= 0) merged[i] = upper.pixels[i];
    }
    const next = layers
      .filter((_, idx) => idx !== activeLayerIndex)
      .map((l, idx) => (idx === activeLayerIndex - 1 ? { ...l, pixels: merged } : l));
    commitLayers(next, lower.id);
  };

  const handleFlattenLayers = () => {
    if (layers.length <= 1) return;
    pushHistory();
    const id = nextLayerId();
    const flat: PaintLayer = {
      id,
      name: 'Flattened',
      visible: true,
      pixels: compositeLayersToBuffer(layers, canvasW, canvasH),
    };
    commitLayers([flat], id);
  };

  const handleDeleteLayer = (idToDelete?: string) => {
    if (layers.length <= 1) return;
    const targetId = idToDelete ?? activeLayer.id;
    const idx = layers.findIndex((l) => l.id === targetId);
    if (idx < 0) return;
    pushHistory();
    const next = layers.filter((l) => l.id !== targetId);
    const nextActive = next[Math.max(0, idx - 1)]?.id ?? next[0].id;
    commitLayers(next, nextActive);
  };

  const handleCreateNewCanvas = (opts: NewCanvasOptions) => {
    cancelDrafts();
    setShowNewModal(false);
    setNewModalForcedRole(null);
    clearHistory();
    resetView();

    const fillVal = opts.fillMode === 'active-color' ? selectedColor : -1;
    const bgId = nextLayerId();
    const fgId = nextLayerId();

    let nextLayers: PaintLayer[];
    let nextActive: string;

    if (opts.includeBackgroundLayer) {
      nextLayers = [
        {
          id: bgId,
          name: 'Background',
          visible: true,
          pixels: createPixelBuffer(opts.width, opts.height, fillVal),
        },
        {
          id: fgId,
          name: 'Layer 1',
          visible: true,
          pixels: createPixelBuffer(opts.width, opts.height, -1),
        },
      ];
      nextActive = fgId;
    } else {
      nextLayers = [
        {
          id: fgId,
          name: 'Layer 1',
          visible: true,
          pixels: createPixelBuffer(opts.width, opts.height, fillVal),
        },
      ];
      nextActive = fgId;
    }

    const nextTarget: 'sprite' | 'backdrop' | 'studio' =
      opts.assetRole === 'sprite' &&
      opts.syncToStage &&
      opts.width === opts.height &&
      isValidSpriteSize(opts.width)
        ? 'sprite'
        : opts.assetRole === 'backdrop' &&
            opts.width >= 256 &&
            opts.height >= 192 &&
            opts.width <= MAX_CANVAS_W &&
            opts.height <= MAX_CANVAS_H
          ? 'backdrop'
          : 'studio';

    setStageTarget(nextTarget);
    setEditingAssetKind(opts.assetRole);
    setCanvasW(opts.width);
    setCanvasH(opts.height);
    setLayers(nextLayers);
    setAnimFrames([nextLayers]);
    setAnimStates([{ id: 'idle', name: 'Idle', startFrame: 0, endFrame: 0, fps: 8, loop: true }]);
    setActiveStateId('idle');
    setActiveFrameIndex(0);
    setIsPlayingAnim(false);
    setActiveLayerId(nextActive);
    setEditingAssetId(undefined);
    setEditingAssetName(null);
    syncStageIfLive(nextLayers, opts.width, opts.height, nextTarget);
  };

  const handleResizeCanvas = (
    targetW: number,
    targetH: number,
    assetRole?: PaintAssetRole
  ) => {
    const maxAllowedW = assetRole === 'sprite' ? MAX_SPRITE_DIM : MAX_CANVAS_W;
    const maxAllowedH = assetRole === 'sprite' ? MAX_SPRITE_DIM : MAX_CANVAS_H;
    const nextW = Math.max(MIN_CANVAS_DIM, Math.min(maxAllowedW, Math.round(targetW)));
    const nextH = Math.max(MIN_CANVAS_DIM, Math.min(maxAllowedH, Math.round(targetH)));
    const nextRole: PaintAssetRole =
      assetRole ??
      editingAssetKind ??
      (nextW <= MAX_SPRITE_DIM && nextH <= MAX_SPRITE_DIM ? 'sprite' : 'backdrop');

    if (nextW === canvasW && nextH === canvasH && nextRole === editingAssetKind) {
      setShowResizeModal(false);
      return;
    }

    cancelDrafts();
    setShowResizeModal(false);
    clearHistory();
    resetView();

    const syncedFrames = animFrames.map((fr, idx) => (idx === activeFrameIndex ? layers : fr));
    const resizedFrames = syncedFrames.map((fr) =>
      resizePaintLayers(fr, canvasW, canvasH, nextW, nextH)
    );
    const nextLayers =
      resizedFrames[activeFrameIndex] ??
      resizePaintLayers(layers, canvasW, canvasH, nextW, nextH);

    const nextTarget: 'sprite' | 'backdrop' | 'studio' =
      nextRole === 'sprite' &&
      nextW === nextH &&
      isValidSpriteSize(nextW) &&
      stageTarget === 'sprite'
        ? 'sprite'
        : nextRole === 'backdrop' &&
            nextW >= 256 &&
            nextH >= 192 &&
            nextW <= MAX_CANVAS_W &&
            nextH <= MAX_CANVAS_H &&
            stageTarget === 'backdrop'
          ? 'backdrop'
          : 'studio';

    setStageTarget(nextTarget);
    setEditingAssetKind(nextRole);
    setCanvasW(nextW);
    setCanvasH(nextH);
    setLayers(nextLayers);
    setAnimFrames(resizedFrames);
    syncStageIfLive(nextLayers, nextW, nextH, nextTarget);

    if (nextRole === 'tile') {
      const cols = Math.max(1, Math.floor(nextW / 16));
      const rows = Math.max(1, Math.floor(nextH / 16));
      onNotify?.(
        `Tile Sheet resized to ${nextW}×${nextH} (${cols}×${rows} = ${cols * rows} tiles of 16×16).`
      );
    } else {
      onNotify?.(`Canvas resized to ${nextW}×${nextH} (existing artwork preserved).`);
    }
  };

  const handleExpandTileCol = () => {
    if (canvasW + 16 > MAX_CANVAS_W) {
      onNotify?.(`Maximum canvas width (${MAX_CANVAS_W}px) reached.`);
      return;
    }
    handleResizeCanvas(canvasW + 16, canvasH, 'tile');
  };

  const handleExpandTileRow = () => {
    if (canvasH + 16 > MAX_CANVAS_H) {
      onNotify?.(`Maximum canvas height (${MAX_CANVAS_H}px) reached.`);
      return;
    }
    handleResizeCanvas(canvasW, canvasH + 16, 'tile');
  };

  // Keyboard shortcuts, Space pan, and Bitmap Text typing (only when Paint window is focused)
  useEffect(() => {
    if (!isWindowActive) {
      setIsSpaceHeld(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (tag === 'CANVAS' && !viewportRef.current?.contains(e.target as Node | null)) return;

      if (e.code === 'Space' && !textDraft && !showNewModal && !showResizeModal) {
        e.preventDefault();
        setIsSpaceHeld(true);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setNewModalForcedRole(null);
        setShowNewModal(true);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveToProjectRef.current?.();
        return;
      }

      if (showNewModal || showResizeModal) return;

      if (textDraft) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setTextDraft(null);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          commitText(textDraft);
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          setTextDraft((d) => (d ? { ...d, text: d.text.slice(0, -1) } : null));
        } else if (
          e.key === 'ArrowUp' ||
          e.key === 'ArrowDown' ||
          e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight'
        ) {
          e.preventDefault();
          const step = e.shiftKey ? 4 : 1;
          const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
          const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
          setTextDraft((d) =>
            d
              ? {
                  ...d,
                  origin: {
                    x: Math.max(0, Math.min(canvasW - 1, d.origin.x + dx)),
                    y: Math.max(0, Math.min(canvasH - 1, d.origin.y + dy)),
                  },
                }
              : null
          );
        } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          setTextDraft((d) =>
            d && d.text.length < 64 ? { ...d, text: d.text + e.key } : d
          );
        }
        return;
      }

      if (polyPoints.length > 0) {
        if (e.key === 'Enter') {
          e.preventDefault();
          commitPolygon(polyPoints, polySecondary);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setPolyPoints([]);
          return;
        }
      }

      if (e.key === 'Escape') {
        cancelDrafts();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        e.preventDefault();
        if (magnifyMode) {
          const baseMagStep = magZoom >= 12 ? 1 : magZoom >= 6 ? 2 : 4;
          const stepArt = e.shiftKey ? baseMagStep * 3 : baseMagStep;
          const dx = e.key === 'ArrowLeft' ? -stepArt : e.key === 'ArrowRight' ? stepArt : 0;
          const dy = e.key === 'ArrowUp' ? stepArt : e.key === 'ArrowDown' ? -stepArt : 0;
          magCenterRef.current = {
            x: Math.max(0, Math.min(canvasW - 1, magCenterRef.current.x + dx)),
            y: Math.max(0, Math.min(canvasH - 1, magCenterRef.current.y + dy)),
          };
          scheduleRender();
        } else {
          // Gentle, zoom-proportional camera pan (1 art px at high zoom, smooth glide at low zoom)
          const artPxPerStep =
            activeScale >= 16
              ? 1
              : activeScale >= 8
                ? 2
                : activeScale >= 4
                  ? 4
                  : Math.max(8, Math.round(24 / Math.max(0.25, activeScale)));
          const stepArt = e.shiftKey ? artPxPerStep * 3 : artPxPerStep;
          const stepScreen = Math.max(12, Math.round(stepArt * activeScale));
          const dx = e.key === 'ArrowLeft' ? stepScreen : e.key === 'ArrowRight' ? -stepScreen : 0;
          const dy = e.key === 'ArrowUp' ? -stepScreen : e.key === 'ArrowDown' ? stepScreen : 0;
          updatePan(
            panOffsetRef.current.x + dx,
            panOffsetRef.current.y + dy,
            activeScale
          );
        }
        return;
      }

      switch (e.key.toLowerCase()) {
        case 'u':
          handleUndo();
          break;
        case 'd':
          handleSelectTool('freehand');
          break;
        case 'v':
          handleSelectTool('line');
          break;
        case 'f':
          handleSelectTool('fill');
          break;
        case 'b':
          handleSelectTool('brush-grab');
          break;
        case 't':
          handleSelectTool('text');
          break;
        case 'g':
          setShowGrid((v) => !v);
          break;
        case 'm':
          setMagnifyMode((v) => !v);
          break;
        case '0':
          resetView();
          break;
        case '.':
          setCustomBrush(null);
          setBuiltinBrush('dot-1');
          break;
        case '+':
        case '=':
          handleZoomIn();
          break;
        case '-':
          handleZoomOut();
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpaceHeld(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    textDraft,
    showNewModal,
    showResizeModal,
    commitText,
    polyPoints,
    polySecondary,
    commitPolygon,
    cancelDrafts,
    handleUndo,
    handleRedo,
    handleSelectTool,
    handleZoomIn,
    handleZoomOut,
    resetView,
    canvasW,
    canvasH,
    magnifyMode,
    magZoom,
    activeScale,
    updatePan,
    scheduleRender,
    isWindowActive,
  ]);

  // Project Assets & Export Actions
  const saveToProjectRef = useRef<(() => void) | null>(null);

  const getSerializableSpriteAnimPayload = (
    frameCount: number
  ): { animStates?: SpriteAnimClip[]; animFps?: number } => {
    const cleanStates = sanitizeSpriteAnimStates(animStates, Math.max(0, frameCount - 1));
    const hasCustomStates =
      cleanStates.length > 1 ||
      (cleanStates.length === 1 &&
        (cleanStates[0].id !== 'idle' ||
          cleanStates[0].fps !== 8 ||
          cleanStates[0].loop === false ||
          frameCount > 1));
    return {
      ...(frameCount > 1 || hasCustomStates ? { animFps: cleanStates[0]?.fps ?? animFps } : {}),
      ...(hasCustomStates ? { animStates: cleanStates } : {}),
    };
  };

  const buildCurrentPaintAssetDraft = (): AssetDraft => {
    const inferredKind: PaintAssetRole =
      editingAssetKind ?? (canvasW <= 128 && canvasH <= 128 ? 'sprite' : 'backdrop');
    const allFrames = animFrames.map((fr, idx) => (idx === activeFrameIndex ? layers : fr));
    const serializedFrames = allFrames.map((fr) => serializePaintLayers(fr, canvasW, canvasH));
    const savedLayers = serializedFrames[0] ?? serializePaintLayers(layers, canvasW, canvasH);
    const defaultLabel =
      inferredKind === 'tile'
        ? activeLayer.name &&
          activeLayer.name !== 'Layer 1' &&
          activeLayer.name !== 'Tile 1' &&
          activeLayer.name !== 'Tiles'
          ? activeLayer.name
          : canvasW > 16 || canvasH > 16
            ? `Tilesheet ${canvasW}×${canvasH}`
            : `Tile ${canvasW}×${canvasH}`
        : inferredKind === 'sprite'
          ? activeLayer.name && activeLayer.name !== 'Layer 1'
            ? activeLayer.name
            : `Sprite ${canvasW}×${canvasH}`
          : `Backdrop ${canvasW}×${canvasH}`;
    const animMeta =
      inferredKind === 'sprite'
        ? getSerializableSpriteAnimPayload(serializedFrames.length)
        : inferredKind === 'tile' && serializedFrames.length > 1
          ? { animFps: animStates[0]?.fps ?? animFps }
          : {};
    const supportsFrames = inferredKind === 'sprite' || inferredKind === 'tile';
    const existingProjectAsset = editingAssetId
      ? cartridge.assets?.find((a) => a.id === editingAssetId)
      : undefined;
    const preservedMeta =
      existingProjectAsset &&
      (existingProjectAsset.kind === 'sprite' || existingProjectAsset.kind === 'tile') &&
      existingProjectAsset.kind === inferredKind
        ? {
            ...(existingProjectAsset.hitbox ? { hitbox: existingProjectAsset.hitbox } : {}),
            ...(existingProjectAsset.tileHitboxes
              ? { tileHitboxes: existingProjectAsset.tileHitboxes }
              : {}),
            ...(existingProjectAsset.anchor ? { anchor: existingProjectAsset.anchor } : {}),
          }
        : {};
    return {
      kind: inferredKind,
      name: editingAssetName || defaultLabel,
      width: canvasW,
      height: canvasH,
      layers: savedLayers,
      ...(supportsFrames && serializedFrames.length > 1 ? { frames: serializedFrames } : {}),
      ...animMeta,
      ...preservedMeta,
    };
  };

  const handleSaveToExplorer = (forceCopy = false) => {
    if (onSaveToExplorerLibrary) {
      const saved = onSaveToExplorerLibrary(buildCurrentPaintAssetDraft(), {
        forceCopy,
      });
      if (saved) {
        setEditingAssetName(saved.name);
        if (saved.kind === 'sprite' || saved.kind === 'tile' || saved.kind === 'backdrop') {
          setEditingAssetKind(saved.kind);
        }
      }
      return;
    }
    saveCanvasToAssets(forceCopy);
  };

  const saveCanvasToAssets = (
    asNew = false,
    forceKind?: PaintAssetRole,
    silent = false
  ): ProjectAsset | null => {
    if (!onSaveToAssets) return null;
    const inferredKind: PaintAssetRole =
      forceKind ?? editingAssetKind ?? (canvasW <= 128 && canvasH <= 128 ? 'sprite' : 'backdrop');
    const allFrames = animFrames.map((fr, idx) => (idx === activeFrameIndex ? layers : fr));
    const serializedFrames = allFrames.map((fr) => serializePaintLayers(fr, canvasW, canvasH));
    const savedLayers = serializedFrames[0] ?? serializePaintLayers(layers, canvasW, canvasH);
    const defaultLabel =
      inferredKind === 'tile'
        ? activeLayer.name &&
          activeLayer.name !== 'Layer 1' &&
          activeLayer.name !== 'Tile 1' &&
          activeLayer.name !== 'Tiles'
          ? activeLayer.name
          : canvasW > 16 || canvasH > 16
            ? `Tilesheet ${canvasW}×${canvasH}`
            : `Tile ${canvasW}×${canvasH}`
        : inferredKind === 'sprite'
          ? activeLayer.name && activeLayer.name !== 'Layer 1'
            ? activeLayer.name
            : `Sprite ${canvasW}×${canvasH}`
          : `Backdrop ${canvasW}×${canvasH}`;
    const kindChanged = Boolean(forceKind && editingAssetKind && forceKind !== editingAssetKind);
    const name = !asNew && !kindChanged && editingAssetName ? editingAssetName : defaultLabel;
    const animMeta =
      inferredKind === 'sprite'
        ? getSerializableSpriteAnimPayload(serializedFrames.length)
        : inferredKind === 'tile' && serializedFrames.length > 1
          ? { animFps: animStates[0]?.fps ?? animFps }
          : {};
    const supportsFrames = inferredKind === 'sprite' || inferredKind === 'tile';

    localCommitGuardRef.current = true;
    const saved = onSaveToAssets({
      id: asNew || kindChanged ? undefined : editingAssetId,
      kind: inferredKind,
      name,
      width: canvasW,
      height: canvasH,
      layers: savedLayers,
      ...(supportsFrames && serializedFrames.length > 1 ? { frames: serializedFrames } : {}),
      ...animMeta,
    });
    if (saved) {
      setEditingAssetId(saved.id);
      setEditingAssetName(saved.name);
      setEditingAssetKind(inferredKind);
      if (!silent) {
        const stateCount = 'animStates' in animMeta ? (animMeta.animStates?.length ?? 0) : 0;
        const frameNote =
          supportsFrames && (serializedFrames.length > 1 || stateCount > 1)
            ? ` (${stateCount > 1 ? `${stateCount} states · ` : ''}${serializedFrames.length} frames)`
            : '';
        onNotify?.(
          asNew || kindChanged
            ? `Saved new ${inferredKind} "${saved.name}"${frameNote} to Project Assets.`
            : `Saved "${saved.name}"${frameNote} to Project Assets.`
        );
      }
    }
    return saved;
  };

  const handleSendAsBackdrop = () => {
    const saved = serializePaintLayers(layers, canvasW, canvasH);
    setStageTarget('backdrop');
    localCommitGuardRef.current = true;
    onUpdateBackdrop({
      width: canvasW,
      height: canvasH,
      layers: saved,
    });
    saveCanvasToAssets(false, 'backdrop', true);
    onNotify?.(
      `Backdrop sent to Stage & Project Assets (${canvasW}×${canvasH} · ${saved.length} ${saved.length === 1 ? 'layer' : 'layers'}).`
    );
  };

  const handleClearStageBackdrop = () => {
    localCommitGuardRef.current = true;
    onUpdateBackdrop(undefined);
    if (stageTarget === 'backdrop') {
      setStageTarget('studio');
    }
    onNotify?.('Stage backdrop cleared.');
  };

  const handleSendToStage = (targetSize: SpriteSize) => {
    const resampled = resampleBuffer(compositeBufRef.current, canvasW, canvasH, targetSize, targetSize);
    const savedSpriteLayers: SavedPaintLayer[] =
      canvasW === targetSize && canvasH === targetSize
        ? serializePaintLayers(layers, targetSize, targetSize)
        : [
            {
              id: 'layer-1',
              name: 'Layer 1',
              visible: true,
              pixelsRle: serializePaintLayers(
                [{ id: 'layer-1', name: 'Layer 1', visible: true, pixels: resampled }],
                targetSize,
                targetSize
              )[0].pixelsRle,
            },
          ];
    const pixelsArr = toNumberArray(resampled);
    localCommitGuardRef.current = true;
    onUpdatePixels(pixelsArr, targetSize, savedSpriteLayers);
    if (onSaveToAssets) {
      const allFrames = animFrames.map((fr, idx) => (idx === activeFrameIndex ? layers : fr));
      const serializedFrames =
        allFrames.length > 1
          ? allFrames.map((fr) => {
              if (canvasW === targetSize && canvasH === targetSize) {
                return serializePaintLayers(fr, targetSize, targetSize);
              }
              const flatFr = compositeLayersToBuffer(fr, canvasW, canvasH);
              const resampledFr = resampleBuffer(flatFr, canvasW, canvasH, targetSize, targetSize);
              return serializePaintLayers(
                [{ id: 'layer-1', name: 'Layer 1', visible: true, pixels: resampledFr }],
                targetSize,
                targetSize
              );
            })
          : undefined;
      const animMeta = getSerializableSpriteAnimPayload(serializedFrames?.length ?? 1);
      localCommitGuardRef.current = true;
      const saved = onSaveToAssets({
        id: canvasW === targetSize && canvasH === targetSize ? editingAssetId : undefined,
        kind: 'sprite',
        name: editingAssetName || `Sprite ${targetSize}×${targetSize}`,
        width: targetSize,
        height: targetSize,
        layers: serializedFrames ? serializedFrames[0] : savedSpriteLayers,
        ...(serializedFrames ? { frames: serializedFrames } : {}),
        ...animMeta,
      });
      if (saved) {
        setEditingAssetId(saved.id);
        setEditingAssetName(saved.name);
        craftBlockRuntime.spawnSpriteAsset(saved.id, saved.name, undefined, undefined, targetSize);
      }
    }
    onNotify?.(`Sent ${targetSize}×${targetSize} sprite to Stage & Project Assets.`);
  };

  const handleSendCurrentToStage = () => {
    if (editingAssetKind === 'tile') {
      const saved = saveCanvasToAssets(false, 'tile', true);
      if (saved) {
        if (canvasW > 16 || canvasH > 16) {
          const cols = Math.max(1, Math.floor(canvasW / 16));
          const rows = Math.max(1, Math.floor(canvasH / 16));
          const buf = compositeBufRef.current;
          let firstTileIdx = 0;
          outer: for (let tr = 0; tr < rows; tr++) {
            for (let tc = 0; tc < cols; tc++) {
              for (let py = 0; py < 16; py++) {
                for (let px = 0; px < 16; px++) {
                  const idx = (tr * 16 + py) * canvasW + (tc * 16 + px);
                  if (buf[idx] >= 0) {
                    firstTileIdx = tr * cols + tc;
                    break outer;
                  }
                }
              }
            }
          }
          onSendTileToStage?.(`${saved.id}__t${firstTileIdx}`);
          onNotify?.(`Tile Sheet "${saved.name}" saved & loaded into Stage Tile Brush.`);
        } else {
          onSendTileToStage?.(saved.id);
          onNotify?.(`Tile "${saved.name}" saved & selected in Stage Tile Brush.`);
        }
      }
      return;
    }
    if (canvasW === canvasH && isValidSpriteSize(canvasW)) {
      handleSendToStage(canvasW);
    } else if (canvasW <= 128 && canvasH <= 128) {
      handleSendToStage(normalizeSpriteSize(Math.max(canvasW, canvasH)));
    } else {
      handleSendAsBackdrop();
    }
  };

  saveToProjectRef.current = () => handleSaveToExplorer(false);

  const handleExportPng = (nativeScale: boolean) => {
    const out = document.createElement('canvas');
    const mult = nativeScale ? 1 : canvasW <= 32 ? 8 : canvasW <= 128 ? 4 : 2;
    out.width = canvasW * mult;
    out.height = canvasH * mult;
    const ctx = out.getContext('2d');
    const off = offscreenCanvasRef.current;
    if (!ctx || !off) return;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, 0, 0, out.width, out.height);
    const link = document.createElement('a');
    link.download = `${cartridge.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${canvasW}x${canvasH}.png`;
    link.href = out.toDataURL('image/png');
    link.click();
  };

  const updateOverviewPan = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    magCenterRef.current = {
      x: Math.floor(rx * canvasW),
      y: Math.floor(ry * canvasH),
    };
    scheduleRender();
  };

  const statusRight = useMemo(() => {
    if (curveDraft) return 'CURVE: Move & click to bend';
    if (textDraft) return `TEXT: "${textDraft.text}" (Enter to stamp)`;
    if (polyPoints.length > 0) return `POLY: ${polyPoints.length} pts (Dbl-click/Enter)`;
    if (tool === 'brush-grab') return 'BRUSH: Drag copy · R-Drag cut';
    if (tool === 'picker') return 'EYEDROPPER: Click canvas';
    const zoomLabel =
      activeScale >= 1
        ? `${Math.round(activeScale * 10) / 10}×`
        : `${Math.round(activeScale * 100)}%`;
    return zoomLabel;
  }, [curveDraft, textDraft, polyPoints.length, tool, activeScale]);

  return (
    <div
      ref={paintRootRef}
      data-esc-local={textDraft !== null || polyPoints.length > 0 ? 'true' : undefined}
      className="relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#221C2E] text-[#F2EDE4]"
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {/* KISS Top Menu Bar */}
      <PaintMenuBar
        canvasW={canvasW}
        canvasH={canvasH}
        hasStageBackdrop={Boolean(cartridge.backdrop && cartridge.backdrop.layers.length > 0)}
        editingAssetName={editingAssetName}
        editingAssetKind={editingAssetKind}
        onSaveToAssetsOnly={() => handleSaveToExplorer(false)}
        onSaveAsNewAsset={() => handleSaveToExplorer(true)}
        onSaveToLibraryFolder={
          !onSaveToExplorerLibrary && onSaveToLibraryFolder
            ? () => onSaveToLibraryFolder(buildCurrentPaintAssetDraft())
            : undefined
        }
        onSendCurrentToStage={handleSendCurrentToStage}
        onClearStageBackdrop={handleClearStageBackdrop}
        layerCount={layers.length}
        undoCount={historyCounts.undo}
        redoCount={historyCounts.redo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canMoveLayerUp={activeLayerIndex < layers.length - 1}
        canMoveLayerDown={activeLayerIndex > 0}
        canMergeDown={activeLayerIndex > 0}
        drawMode={drawMode}
        onChangeDrawMode={setDrawMode}
        showGrid={showGrid}
        onToggleGrid={() => setShowGrid((v) => !v)}
        showCoords={showCoords}
        onToggleCoords={() => {
          setShowCoords((v) => {
            if (v && coordSpanRef.current) coordSpanRef.current.textContent = '';
            return !v;
          });
        }}
        symmetry={symmetry}
        onSetSymmetry={setSymmetry}
        showTextPanel={showTextPanel}
        onToggleTextPanel={() => {
          setShowTextPanel((cur) => {
            const next = !cur;
            if (next && tool !== 'text') {
              cancelDrafts();
              setTool('text');
            }
            return next;
          });
        }}
        customBrush={customBrush}
        onOpenNewCanvas={() => {
          setNewModalForcedRole(null);
          setShowNewModal(true);
        }}
        onOpenNewTileSheet={() => {
          setNewModalForcedRole('tile');
          setShowNewModal(true);
        }}
        onOpenResizeCanvas={() => setShowResizeModal(true)}
        onExpandTileCol={handleExpandTileCol}
        onExpandTileRow={handleExpandTileRow}
        onImportImage={() => importImageInputRef.current?.click()}
        onFitZoom={resetView}
        onExportPng={handleExportPng}
        onFlipH={() => {
          pushHistory();
          commitActiveLayerPixels(flipBufferHorizontal(activeLayer.pixels, canvasW, canvasH));
        }}
        onFlipV={() => {
          pushHistory();
          commitActiveLayerPixels(flipBufferVertical(activeLayer.pixels, canvasW, canvasH));
        }}
        onShift={(dx, dy) => {
          pushHistory();
          commitActiveLayerPixels(shiftBuffer(activeLayer.pixels, canvasW, canvasH, dx, dy));
        }}
        onClearLayer={handleClearLayer}
        onAddLayer={handleAddLayer}
        onDuplicateLayer={handleDuplicateLayer}
        onMoveLayerUp={() => handleMoveLayer(1)}
        onMoveLayerDown={() => handleMoveLayer(-1)}
        onMergeLayerDown={handleMergeLayerDown}
        onFlattenLayers={handleFlattenLayers}
        onDeleteLayer={() => handleDeleteLayer()}
        onRestoreBrush={() => {
          setCustomBrush(null);
          setBuiltinBrush('dot-1');
        }}
        onFlipBrushH={() => {
          if (!customBrush) return;
          setCustomBrush({
            ...customBrush,
            pixels: flipBufferHorizontal(customBrush.pixels, customBrush.width, customBrush.height),
          });
        }}
        onFlipBrushV={() => {
          if (!customBrush) return;
          setCustomBrush({
            ...customBrush,
            pixels: flipBufferVertical(customBrush.pixels, customBrush.width, customBrush.height),
          });
        }}
        onRotateBrush90={() => {
          if (!customBrush) return;
          setCustomBrush(rotateCustomBrush90(customBrush));
        }}
        onScaleBrush={(factor) => {
          if (!customBrush) return;
          setCustomBrush(scaleCustomBrush(customBrush, factor));
        }}
        onToggleHalfbriteFg={() => {
          const cur = getEhbColor(selectedColor);
          onSelectColor(cur.isHalfbrite ? cur.masterIndex : getHalfbriteIndex(cur.index));
        }}
        onPickEyedropper={() => {
          setPrevToolBeforePicker(tool === 'picker' ? 'freehand' : tool);
          handleSelectTool('picker');
        }}
        statusRight={statusRight}
        coordSpanRef={coordSpanRef}
      />

      {/* Main Studio Body: Left Workspace (+ Slide-out Layers Drawer) + Right Classic Equal-Square Toolbox */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Column: Full-Height Constant-Size Viewport Canvas + Slide-Out Layers Panel */}
        <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden bg-[#1A1525]">
          {/* Optional Split Magnifier Overview Column */}
          {magnifyMode && (
            <div className="flex w-[184px] shrink-0 flex-col items-center justify-center gap-2 border-r-2 border-[#120E1B] bg-[#2C253B] p-2.5">
              <div className="font-pixel text-[9px] font-bold uppercase tracking-wider text-[#F5C445]">
                OVERVIEW ({canvasW}X{canvasH})
              </div>
              <canvas
                ref={overviewCanvasRef}
                onPointerDown={(e) => {
                  e.preventDefault();
                  isDraggingOverviewRef.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  updateOverviewPan(e);
                }}
                onPointerMove={(e) => {
                  if (isDraggingOverviewRef.current) {
                    updateOverviewPan(e);
                  }
                }}
                onPointerUp={() => {
                  isDraggingOverviewRef.current = false;
                }}
                style={{ imageRendering: 'pixelated' }}
                className="cursor-move border-2 border-[#120E1B] touch-none"
              />
              <div className="text-center font-pixel text-[8px] text-[#B0A5C6]">
                DRAG RETICLE · WHEEL ZOOM
              </div>
            </div>
          )}

          {/* Primary Viewport-Sized Drawing Stage (Constant GPU Footprint even at 24× on 640×360!) */}
          <div
            ref={viewportRef}
            onMouseDown={(e) => {
              if (e.button === 1) e.preventDefault();
            }}
            onAuxClick={(e) => {
              if (e.button === 1) e.preventDefault();
            }}
            onDragOver={(e) => {
              const hasAsset =
                e.dataTransfer.types.includes(ASSET_DRAG_MIME) ||
                e.dataTransfer.types.includes(LIBRARY_ASSET_DRAG_MIME);
              const hasFile = e.dataTransfer.types.includes('Files');
              if (hasAsset || hasFile) {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
                if (!dragAssetActive) setDragAssetActive(true);
              }
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setDragAssetActive(false);
              }
            }}
            onDrop={(e) => {
              setDragAssetActive(false);
              const libPayload = parseLibraryAssetDragData(e.dataTransfer);
              if (libPayload) {
                e.preventDefault();
                if (isWallpaperLibraryAsset(libPayload.asset)) {
                  onNotify?.('Wallpapers cannot be opened in Paint.');
                  return;
                }
                if (
                  libPayload.asset.kind === 'sprite' ||
                  libPayload.asset.kind === 'tile' ||
                  libPayload.asset.kind === 'backdrop'
                ) {
                  loadAssetIntoPaint(libPayload.asset, libPayload.source === 'project');
                } else {
                  onNotify?.(`"${libPayload.asset.name}" is not a visual Sprite, Tile, or Backdrop.`);
                }
                return;
              }
              const assetId = e.dataTransfer.getData(ASSET_DRAG_MIME);
              if (assetId) {
                e.preventDefault();
                const found = (cartridge.assets ?? []).find((a) => a.id === assetId);
                if (
                  found &&
                  (found.kind === 'sprite' || found.kind === 'tile' || found.kind === 'backdrop')
                ) {
                  loadAssetIntoPaint(found);
                } else if (found) {
                  onNotify?.(`"${found.name}" is not a visual Sprite, Tile, or Backdrop.`);
                }
                return;
              }
              if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                const imgFile = Array.from(e.dataTransfer.files).find(
                  (f) =>
                    f.type.startsWith('image/') ||
                    /\.(png|jpe?g|webp|gif)$/i.test(f.name)
                );
                if (imgFile) {
                  e.preventDefault();
                  void importExternalImageFile(imgFile);
                }
              }
            }}
            onPointerMove={handleViewportPointerMove}
            onPointerUp={stopPanning}
            onPointerCancel={stopPanning}
            className="relative min-h-0 min-w-0 flex-1 overflow-hidden select-none"
          >
            <canvas
              ref={mainCanvasRef}
              onMouseDown={(e) => {
                if (e.button === 1) e.preventDefault();
              }}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerLeave={() => {
                hoverCoordRef.current = null;
                updateCoordReadout(null);
                scheduleRender();
              }}
              onDoubleClick={(e) => {
                if ((tool === 'poly' || tool === 'poly-filled') && polyPoints.length >= 2) {
                  e.preventDefault();
                  commitPolygon(polyPoints, polySecondary);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              style={{ imageRendering: 'pixelated' }}
              className={`block h-full w-full touch-none ${
                isPanning
                  ? 'cursor-grabbing'
                  : isSpaceHeld
                    ? 'cursor-grab'
                    : tool === 'text'
                      ? 'cursor-text'
                      : 'cursor-crosshair'
              }`}
            />
            {dragAssetActive && (
              <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-teal-950/35 backdrop-blur-[1px]">
                <div className="flex items-center gap-2 rounded-xl border-2 border-dashed border-teal-300 bg-slate-900/90 px-4 py-2.5 text-xs font-semibold text-teal-100 shadow-lg">
                  <Archive size={15} className="text-teal-300" />
                  <span>Drop Sprite, Tile, Backdrop, or PNG image to edit in Paint</span>
                </div>
              </div>
            )}
          </div>

          {/* Slide-Out Layers Drawer (slides smoothly to the left from the toolbox Layers button) */}
          <AnimatePresence>
            {showLayersPanel && (
              <motion.aside
                initial={{ x: 224, opacity: 0.5 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: 224, opacity: 0 }}
                transition={{ duration: 0.14 }}
                aria-label="Layers Panel"
                className="absolute right-0 top-0 bottom-0 z-20 flex w-[224px] flex-col border-l-2 border-[var(--craft-ink-border)] bg-[var(--craft-elevated)] text-[var(--craft-text)] select-none"
              >
                {/* Drawer Header */}
                <div className="flex h-9 shrink-0 items-center justify-between border-b-2 border-[var(--craft-ink-border)] bg-[var(--craft-titlebar-active)] px-2.5">
                  <div className="flex items-center gap-1.5 font-pixel text-[10px] font-bold text-white">
                    <Layers size={12} />
                    <span>LAYERS</span>
                    <span className="text-white/80">({layers.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowLayersPanel(false)}
                    title="Close Layers Panel"
                    aria-label="Close Layers Panel"
                    className="neu-btn flex h-5 w-5 items-center justify-center cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                </div>

                {/* Vertical Layer Stack (Foreground at top, Background at bottom) */}
                <div className="craft-scroll flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2 bg-[var(--craft-inset-bg)]">
                  {[...layers].reverse().map((layer, revIdx) => {
                    const realIdx = layers.length - 1 - revIdx;
                    const isActive = layer.id === activeLayer.id;
                    const isEditing = editingLayerId === layer.id;
                    return (
                      <div
                        key={layer.id}
                        onClick={() => setActiveLayerId(layer.id)}
                        onDoubleClick={() => {
                          setEditingLayerId(layer.id);
                          setEditingLayerName(layer.name);
                        }}
                        className={`flex items-center gap-1.5 border-[1.5px] border-[var(--craft-ink-border)] px-2 py-1.5 text-[11px] cursor-pointer transition-colors ${
                          isActive
                            ? 'bg-[var(--craft-accent)] text-white font-bold'
                            : 'bg-[var(--craft-elevated)] text-[var(--craft-text)] hover:bg-[var(--craft-bevel-hi)]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleLayerVisibility(layer.id);
                          }}
                          title={layer.visible ? 'Hide Layer' : 'Show Layer'}
                          aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                          className={`flex h-5 w-5 shrink-0 items-center justify-center transition-opacity cursor-pointer ${
                            layer.visible ? 'opacity-95 hover:opacity-100' : 'opacity-40 hover:opacity-80'
                          }`}
                        >
                          {layer.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                        </button>

                        {isEditing ? (
                          <input
                            autoFocus
                            data-esc-local="true"
                            value={editingLayerName}
                            onChange={(e) => setEditingLayerName(e.target.value)}
                            onBlur={() => {
                              const trimmed = editingLayerName.trim();
                              if (trimmed) {
                                const nextLayers = layers.map((l) =>
                                  l.id === layer.id ? { ...l, name: trimmed.slice(0, 32) } : l
                                );
                                commitLayers(nextLayers);
                              }
                              setEditingLayerId(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.currentTarget.blur();
                              } else if (e.key === 'Escape') {
                                e.stopPropagation();
                                setEditingLayerId(null);
                              }
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className="neu-inset-sm min-w-0 flex-1 px-1.5 py-0.5 font-mono-tech text-[10px] text-[var(--craft-text)]"
                          />
                        ) : (
                          <span
                            className={`min-w-0 flex-1 truncate font-pixel text-[9px] ${
                              !layer.visible ? 'line-through opacity-60' : ''
                            }`}
                          >
                            {layer.name.toUpperCase()}
                          </span>
                        )}

                        <span
                          className={`font-pixel shrink-0 text-[8px] ${
                            isActive ? 'text-white/85' : 'text-[var(--craft-text-muted)]'
                          }`}
                        >
                          #{realIdx + 1}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Drawer Footer Actions */}
                <div className="shrink-0 border-t border-[var(--craft-divider)] p-2 space-y-1.5">
                  <div className="grid grid-cols-6 gap-1">
                    <button
                      type="button"
                      onClick={handleAddLayer}
                      title="Add New Layer"
                      aria-label="Add New Layer"
                      className="flex h-6 items-center justify-center rounded-md border border-[var(--craft-divider)] bg-[var(--craft-surface)] text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)] hover:text-[var(--craft-accent)] transition-colors cursor-pointer"
                    >
                      <Plus size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={handleDuplicateLayer}
                      title="Duplicate Active Layer"
                      aria-label="Duplicate Active Layer"
                      className="flex h-6 items-center justify-center rounded-md border border-[var(--craft-divider)] bg-[var(--craft-surface)] text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)] hover:text-[var(--craft-accent)] transition-colors cursor-pointer"
                    >
                      <Copy size={11} />
                    </button>
                    <button
                      type="button"
                      disabled={activeLayerIndex >= layers.length - 1}
                      onClick={() => handleMoveLayer(1)}
                      title="Move Layer Up (Foreground)"
                      aria-label="Move Layer Up"
                      className="flex h-6 items-center justify-center rounded-md border border-[var(--craft-divider)] bg-[var(--craft-surface)] text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)] hover:text-[var(--craft-accent)] disabled:opacity-35 transition-colors cursor-pointer"
                    >
                      <ArrowUp size={11} />
                    </button>
                    <button
                      type="button"
                      disabled={activeLayerIndex <= 0}
                      onClick={() => handleMoveLayer(-1)}
                      title="Move Layer Down (Background)"
                      aria-label="Move Layer Down"
                      className="flex h-6 items-center justify-center rounded-md border border-[var(--craft-divider)] bg-[var(--craft-surface)] text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)] hover:text-[var(--craft-accent)] disabled:opacity-35 transition-colors cursor-pointer"
                    >
                      <ArrowDown size={11} />
                    </button>
                    <button
                      type="button"
                      disabled={activeLayerIndex <= 0}
                      onClick={handleMergeLayerDown}
                      title="Merge Active Layer Down"
                      aria-label="Merge Layer Down"
                      className="flex h-6 items-center justify-center rounded-md border border-[var(--craft-divider)] bg-[var(--craft-surface)] text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)] hover:text-[var(--craft-accent)] disabled:opacity-35 transition-colors cursor-pointer"
                    >
                      <Merge size={11} />
                    </button>
                    <button
                      type="button"
                      disabled={layers.length <= 1}
                      onClick={() => handleDeleteLayer()}
                      title="Delete Active Layer"
                      aria-label="Delete Active Layer"
                      className="flex h-6 items-center justify-center rounded-md border border-[var(--craft-divider)] bg-[var(--craft-surface)] text-[var(--craft-text)] hover:bg-rose-500/15 hover:text-rose-700 disabled:opacity-35 transition-colors cursor-pointer"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                  <p className="text-center font-mono-tech text-[9px] text-[var(--craft-text-muted)]">
                    Double-click layer to rename
                  </p>
                </div>
              </motion.aside>
            )}
          </AnimatePresence>
        </div>

        {/* Right Docked Classic Equal-Square Toolbox */}
        <PaintToolboxSidebar
          tool={tool}
          onSelectTool={handleSelectTool}
          builtinBrush={builtinBrush}
          customBrush={customBrush}
          onSelectBuiltinBrush={(b) => {
            setCustomBrush(null);
            setBuiltinBrush(b);
          }}
          onClearCustomBrush={() => setCustomBrush(null)}
          showGrid={showGrid}
          onToggleGrid={() => setShowGrid((v) => !v)}
          symmetry={symmetry}
          onCycleSymmetry={() =>
            setSymmetry((s) =>
              s === 'off' ? 'x' : s === 'x' ? 'y' : s === 'y' ? 'quad' : 'off'
            )
          }
          magnifyMode={magnifyMode}
          onToggleMagnify={() => setMagnifyMode((v) => !v)}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          layersOpen={showLayersPanel}
          layerCount={layers.length}
          onToggleLayers={() => setShowLayersPanel((v) => !v)}
          onClear={handleClearLayer}
          fgColor={selectedColor}
          onSelectFg={(idx) => {
            if (showColorCyclePanel && pickingCycleId) {
              const target = colorCycles.find((c) => c.id === pickingCycleId);
              if (target) {
                const cur = getCycleIndices(target);
                const nextSeq = cur.includes(idx)
                  ? cur.filter((x) => x !== idx)
                  : [...cur, idx];
                onUpdateColorCycles?.(
                  colorCycles.map((c) =>
                    c.id === pickingCycleId
                      ? {
                          ...c,
                          indices: nextSeq,
                          start: nextSeq[0] ?? c.start,
                          end: nextSeq[nextSeq.length - 1] ?? c.end,
                        }
                      : c
                  )
                );
                return;
              }
            }
            onSelectColor(idx);
            if (drawMode === 'erase') setDrawMode('color');
          }}
          onToggleHalfbrite={() => {
            const cur = getEhbColor(selectedColor);
            onSelectColor(cur.isHalfbrite ? cur.masterIndex : getHalfbriteIndex(cur.index));
          }}
          colorCycleOpen={showColorCyclePanel}
          colorCyclePlaying={isColorCyclePlaying}
          activeCycleCount={activeCycleCount}
          cycledIndices={cycledIndices}
          pickedCycleOrder={pickedCycleOrder}
          onToggleColorCycle={() =>
            setShowColorCyclePanel((v) => {
              if (v) setPickingCycleId(null);
              return !v;
            })
          }
        />
      </div>

      {/* Animation Timeline (Sprites <= 128×128 with States, or Animated Tiles / Tile Sheets <= 256×128) */}
      {((canvasW <= 128 && canvasH <= 128 && editingAssetKind !== 'backdrop') ||
        (editingAssetKind === 'tile' && canvasW <= 256 && canvasH <= 128)) && (
        <PaintAnimationBar
          mode={editingAssetKind === 'tile' ? 'tile' : 'sprite'}
          frames={animFrames}
          activeFrameIndex={activeFrameIndex}
          animStates={animStates}
          activeStateId={activeClip.id}
          canvasW={canvasW}
          canvasH={canvasH}
          isPlaying={isPlayingAnim}
          onionSkin={onionSkin}
          onSelectState={handleSelectAnimState}
          onAddState={handleAddAnimState}
          onAddStarterSet={handleAddStarterAnimSet}
          onRenameState={handleRenameAnimState}
          onDeleteState={handleDeleteAnimState}
          onUpdateActiveStateMeta={handleUpdateActiveStateMeta}
          onSelectFrame={handleSelectFrame}
          onAddFrame={handleAddFrame}
          onDuplicateFrame={handleDuplicateFrame}
          onDeleteFrame={handleDeleteFrame}
          onTogglePlay={() => setIsPlayingAnim((v) => !v)}
          onToggleOnionSkin={() => setOnionSkin((v) => !v)}
        />
      )}

      {/* Docked Tile Sheet Controls (expand tile slots or rows non-destructively) */}
      {editingAssetKind === 'tile' && (
        <div className="neu-bar flex h-[34px] shrink-0 items-center justify-between gap-2 border-t-2 px-2.5 select-none">
          <div className="flex items-center gap-2 font-mono-tech text-[10px] text-[var(--craft-text-muted)] tabular-nums">
            <span className="font-pixel text-[9px] uppercase tracking-wide text-[var(--craft-text)]">
              Tile Sheet
            </span>
            <span>
              {Math.max(1, Math.floor(canvasW / 16))}×{Math.max(1, Math.floor(canvasH / 16))} grid ({Math.max(1, Math.floor(canvasW / 16)) * Math.max(1, Math.floor(canvasH / 16))} tiles · {canvasW}×{canvasH})
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={canvasW + 16 > MAX_CANVAS_W}
              onClick={handleExpandTileCol}
              title="Add one 16px tile column on the right without losing existing tiles"
              className="neu-btn px-2 py-1 font-mono-tech text-[10px] font-bold cursor-pointer disabled:opacity-40"
            >
              + Tile (+16W)
            </button>
            <button
              type="button"
              disabled={canvasH + 16 > MAX_CANVAS_H}
              onClick={handleExpandTileRow}
              title="Add one 16px tile row at the bottom without shifting existing tile indices"
              className="neu-btn px-2 py-1 font-mono-tech text-[10px] font-bold cursor-pointer disabled:opacity-40"
            >
              + Row (+16H)
            </button>
            <button
              type="button"
              onClick={() => setShowResizeModal(true)}
              title="Set exact tile sheet or canvas dimensions while keeping artwork"
              className="neu-btn px-2 py-1 font-mono-tech text-[10px] font-bold cursor-pointer"
            >
              Resize...
            </button>
            <button
              type="button"
              onClick={handleSendCurrentToStage}
              title="Save tile sheet and open in Stage Map Editor"
              className="neu-btn-active px-2.5 py-1 font-mono-tech text-[10px] font-bold cursor-pointer"
            >
              Use in Stage
            </button>
          </div>
        </div>
      )}

      {/* Draggable Floating Text Properties Panel (starts inside Paint, drags anywhere on desktop) */}
      <PaintTextPropertiesPanel
        open={showTextPanel}
        anchorRef={paintRootRef}
        style={textStyle}
        onChangeStyle={handleChangeTextStyle}
        draftText={textDraft?.text ?? null}
        hasPlacement={textDraft !== null}
        onChangeDraftText={(nextText) =>
          setTextDraft((d) => (d ? { ...d, text: nextText.slice(0, 64) } : null))
        }
        onStamp={() => {
          if (textDraft) commitText(textDraft);
        }}
        onCancelDraft={() => setTextDraft(null)}
        onClose={() => setShowTextPanel(false)}
      />

      {/* Draggable Floating Color Cycling Panel */}
      <PaintColorCyclePanel
        open={showColorCyclePanel}
        anchorRef={paintRootRef}
        cycles={colorCycles}
        isPlaying={isColorCyclePlaying}
        pickingCycleId={pickingCycleId}
        onChangePickingCycleId={setPickingCycleId}
        onTogglePlaying={() => setIsColorCyclePlaying((v) => !v)}
        onChangeCycles={(next) => onUpdateColorCycles?.(next)}
        onSelectColor={(idx) => {
          onSelectColor(idx);
          if (drawMode === 'erase') setDrawMode('color');
        }}
        onClose={() => {
          setPickingCycleId(null);
          setShowColorCyclePanel(false);
        }}
      />

      {/* Bouncy In-Window New Canvas Dialog (2×2 to 512×384) */}
      <PaintNewCanvasModal
        open={showNewModal}
        currentWidth={canvasW}
        currentHeight={canvasH}
        currentAssetRole={
          editingAssetKind ?? (canvasW <= 128 && canvasH <= 128 ? 'sprite' : 'backdrop')
        }
        forcedRole={newModalForcedRole}
        onClose={() => {
          setShowNewModal(false);
          setNewModalForcedRole(null);
        }}
        onCreate={handleCreateNewCanvas}
      />

      {/* Non-destructive Resize Canvas / Tile Sheet Dialog */}
      <PaintNewCanvasModal
        mode="resize"
        open={showResizeModal}
        currentWidth={canvasW}
        currentHeight={canvasH}
        currentAssetRole={
          editingAssetKind ?? (canvasW <= 128 && canvasH <= 128 ? 'sprite' : 'backdrop')
        }
        onClose={() => setShowResizeModal(false)}
        onCreate={handleCreateNewCanvas}
        onResize={(opts: ResizeCanvasOptions) =>
          handleResizeCanvas(opts.width, opts.height, opts.assetRole)
        }
      />

      <input
        ref={importImageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            void importExternalImageFile(file);
          }
          e.target.value = '';
        }}
      />
    </div>
  );
}
