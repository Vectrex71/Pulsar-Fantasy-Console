import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Copy,
  Eraser,
  Flag,
  Footprints,
  Grid2x2,
  Home,
  Layers,
  MapPin,
  Monitor,
  MoveDownRight,
  MoveUpRight,
  Paintbrush,
  PaintBucket,
  Play,
  Redo2,
  Shield,
  Square,
  Trash2,
  Undo2,
  Waves,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getEhbColor } from '../../lib/ehbPalette';
import { compositeBackdropToCanvas } from '../../lib/layerCodec';
import { soundEngine } from '../../lib/soundEngine';
import {
  ASSET_DRAG_MIME,
  LIBRARY_ASSET_DRAG_MIME,
  parseLibraryAssetDragData,
} from '../../lib/projectAssets';
import type { AssetDraft } from '../../lib/libraryImport';
import {
  MAX_SCENE_OBJECTS,
  MAX_SCENE_TRIGGERS,
  MAX_TILEMAP_COLS,
  MAX_TILEMAP_PALETTE,
  MAX_TILEMAP_ROWS,
  TILE_SIZE,
  decodeSceneTilemap,
  encodeSceneTilemap,
  getTilemapGridDims,
  resizeDecodedTilemap,
  tileZoneToCode,
  type DecodedSceneTilemap,
  type TileZoneKind,
} from '../../lib/tilemapCodec';
import {
  DEFAULT_STAGE_H,
  DEFAULT_STAGE_W,
  clampStageResolution,
  createDefaultScene,
  type ProjectScene,
} from '../../lib/projectProperties';
import {
  renderLayersToCanvas,
  renderSpriteAssetFrames,
  toActorSlug,
} from './stage/stageRuntimeUtils';
import type {
  AppId,
  CraftCartridge,
  ProjectAsset,
  SceneObjectPlacement,
  SceneTilemap,
  SceneTriggerZone,
  SceneTriggerZoneKind,
} from '../../types/craft';
import { TileSpritePreview } from './map/TileSpritePreview';
import { MapMinimap } from './map/MapMinimap';
import {
  MAP_ZONE_META,
  buildUniqueObjectName,
  defaultTagForSpriteName,
  extractTileBrushEntries,
  parseTilePaletteKey,
  renderZoneOverlay,
  snapObjectPosition,
  type MapEditorTool,
} from './map/tilemapEditorUtils';
import { applyAutotileAroundRegion, resolveAutotileBlock } from './map/autotile';

export interface CraftMapAppProps {
  cartridge: CraftCartridge;
  stageWidth?: number;
  stageHeight?: number;
  scenes?: ProjectScene[];
  activeSceneId?: string;
  onActiveSceneChange?: (sceneId: string) => void;
  onUpdateSceneTilemap: (sceneId: string, tilemap: SceneTilemap | null) => void;
  onOpenApp?: (id: AppId) => void;
  onImportAndApplyLibraryAsset?: (draft: AssetDraft) => void;
  onPlayFromHere?: (sceneId: string, worldX: number, worldY: number) => void;
  tileSelectRequest?: { assetId: string; nonce: number } | null;
  isWindowActive?: boolean;
}

const NUMERIC_ZOOM_STEPS: readonly (1 | 2 | 3 | 4 | 5 | 6)[] = [1, 2, 3, 4, 5, 6];

export function CraftMapApp({
  cartridge,
  stageWidth: rawStageWidth = DEFAULT_STAGE_W,
  stageHeight: rawStageHeight = DEFAULT_STAGE_H,
  scenes: propScenes,
  activeSceneId: propActiveSceneId,
  onActiveSceneChange,
  onUpdateSceneTilemap,
  onOpenApp,
  onImportAndApplyLibraryAsset,
  onPlayFromHere,
  tileSelectRequest,
  isWindowActive = true,
}: CraftMapAppProps) {
  const { stageWidth, stageHeight } = clampStageResolution(rawStageWidth, rawStageHeight);
  const resolvedScenes = useMemo(
    () => (propScenes && propScenes.length > 0 ? propScenes : [createDefaultScene()]),
    [propScenes]
  );
  const activeScene =
    resolvedScenes.find((s) => s.id === propActiveSceneId) ?? resolvedScenes[0];
  const currentSceneId = activeScene.id;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const zoomScrollRef = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<MapEditorTool>('brush');
  const [tileLayer, setTileLayer] = useState<'bg' | 'fg'>('bg');
  const [autoTileEnabled, setAutoTileEnabled] = useState<boolean>(false);
  const [tileZone, setTileZone] = useState<TileZoneKind>('walk');
  const [showZones, setShowZones] = useState<boolean>(true);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [selectedTileKey, setSelectedTileKey] = useState<string>('');
  const [selectedObjectAssetId, setSelectedObjectAssetId] = useState<string>('');
  const [objectTag, setObjectTag] = useState<string>('');
  const [objectSnapGrid, setObjectSnapGrid] = useState<boolean>(true);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [selectedTriggerId, setSelectedTriggerId] = useState<string | null>(null);
  const [triggerKindDraft, setTriggerKindDraft] = useState<SceneTriggerZoneKind>('broadcast');
  const [showMinimap, setShowMinimap] = useState<boolean>(true);
  const [stampClip, setStampClip] = useState<{
    w: number;
    h: number;
    tiles: number[];
    fgTiles: number[];
    solid: number[];
  } | null>(null);
  const stampStartRef = useRef<{ col: number; row: number } | null>(null);
  const triggerStartRef = useRef<{ col: number; row: number } | null>(null);
  const draggingPatrolRef = useRef<{ id: string; moved: boolean } | null>(null);
  const [dragAssetActive, setDragAssetActive] = useState<boolean>(false);
  const [revision, setRevision] = useState<number>(0);
  const [mapZoom, setMapZoom] = useState<'fit' | 1 | 2 | 3 | 4 | 5 | 6>('fit');
  const [viewportBox, setViewportBox] = useState<{ w: number; h: number }>({
    w: stageWidth,
    h: stageHeight,
  });
  const [tilemapDims, setTilemapDims] = useState<{ cols: number; rows: number }>(() =>
    getTilemapGridDims(stageWidth, stageHeight)
  );
  const [cam, setCam] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const tilemapRef = useRef<DecodedSceneTilemap>(
    decodeSceneTilemap(cartridge.tilemaps?.[currentSceneId], stageWidth, stageHeight)
  );
  const camRef = useRef(cam);
  camRef.current = cam;
  const viewDimsRef = useRef<{ w: number; h: number }>({ w: stageWidth, h: stageHeight });
  const hoverPosRef = useRef<{ x: number; y: number; inside: boolean }>({
    x: -1,
    y: -1,
    inside: false,
  });
  const paintingStrokeRef = useRef<'paint' | 'zone' | 'erase' | null>(null);
  const lastPaintedCellRef = useRef<string | null>(null);
  const rectStartRef = useRef<{ col: number; row: number; erase: boolean } | null>(null);
  const undoStackRef = useRef<DecodedSceneTilemap[]>([]);
  const redoStackRef = useRef<DecodedSceneTilemap[]>([]);
  const cloneDecoded = (src: DecodedSceneTilemap): DecodedSceneTilemap => ({
    cols: src.cols,
    rows: src.rows,
    palette: [...src.palette],
    tiles: [...src.tiles],
    fgTiles: [...(src.fgTiles ?? new Array<number>(src.cols * src.rows).fill(0))],
    solid: [...src.solid],
    objects: src.objects.map((o) => ({ ...o })),
    triggers: (src.triggers ?? []).map((t) => ({ ...t })),
  });
  const pushUndoSnapshot = useCallback(() => {
    undoStackRef.current.push(cloneDecoded(tilemapRef.current));
    if (undoStackRef.current.length > 30) undoStackRef.current.shift();
    redoStackRef.current = [];
  }, []);
  const draggingObjRef = useRef<{
    id: string;
    offsetX: number;
    offsetY: number;
    moved: boolean;
  } | null>(null);
  const panDragRef = useRef<{
    startClientX: number;
    startClientY: number;
    startCamX: number;
    startCamY: number;
  } | null>(null);
  const scrollPanDragRef = useRef<{
    startClientX: number;
    startClientY: number;
    startScrollLeft: number;
    startScrollTop: number;
  } | null>(null);
  const spacePanHeldRef = useRef(false);

  const tileFrameCacheRef = useRef<Map<string, { sig: string; canvas: HTMLCanvasElement }>>(
    new Map()
  );
  const spriteFrameCacheRef = useRef<Map<string, { sig: string; canvas: HTMLCanvasElement | null }>>(
    new Map()
  );
  const backdropCanvasRef = useRef<{ sig: string; canvas: HTMLCanvasElement | null }>({
    sig: '',
    canvas: null,
  });

  const tileAssets = useMemo(
    () => (cartridge.assets ?? []).filter((a) => a.kind === 'tile'),
    [cartridge.assets]
  );
  const spriteAssets = useMemo(
    () => (cartridge.assets ?? []).filter((a) => a.kind === 'sprite'),
    [cartridge.assets]
  );
  const tileBrushEntries = useMemo(() => extractTileBrushEntries(tileAssets), [tileAssets]);
  const activeAutotileBlock = useMemo(
    () => resolveAutotileBlock(tileBrushEntries, selectedTileKey),
    [tileBrushEntries, selectedTileKey]
  );

  const getSpriteAsset = useCallback(
    (id: string): ProjectAsset | undefined => spriteAssets.find((a) => a.id === id),
    [spriteAssets]
  );

  const getTileCanvas = useCallback(
    (paletteKey: string): HTMLCanvasElement | null => {
      const { assetId, tileIndex } = parseTilePaletteKey(paletteKey);
      const asset = tileAssets.find((a) => a.id === assetId);
      if (!asset) return null;
      const sig = `${asset.updatedAtMs}:${tileIndex ?? 'full'}`;
      const cached = tileFrameCacheRef.current.get(paletteKey);
      if (cached && cached.sig === sig) return cached.canvas;
      const w = asset.width ?? TILE_SIZE;
      const h = asset.height ?? TILE_SIZE;
      const sheet = renderLayersToCanvas(asset.frames?.[0] ?? asset.layers, w, h);
      const out = document.createElement('canvas');
      out.width = TILE_SIZE;
      out.height = TILE_SIZE;
      const octx = out.getContext('2d');
      if (octx) {
        octx.imageSmoothingEnabled = false;
        if (tileIndex !== null || w > TILE_SIZE || h > TILE_SIZE) {
          const cols = Math.max(1, Math.floor(w / TILE_SIZE));
          const idx = Math.max(0, tileIndex ?? 0);
          const sx = (idx % cols) * TILE_SIZE;
          const sy = Math.floor(idx / cols) * TILE_SIZE;
          octx.drawImage(sheet, sx, sy, TILE_SIZE, TILE_SIZE, 0, 0, TILE_SIZE, TILE_SIZE);
        } else {
          octx.drawImage(sheet, 0, 0, TILE_SIZE, TILE_SIZE);
        }
      }
      tileFrameCacheRef.current.set(paletteKey, { sig, canvas: out });
      return out;
    },
    [tileAssets]
  );

  const getSpriteCanvas = useCallback(
    (assetId: string): HTMLCanvasElement | null => {
      const asset = spriteAssets.find((a) => a.id === assetId);
      if (!asset) return null;
      const sig = `${asset.updatedAtMs}`;
      const cached = spriteFrameCacheRef.current.get(assetId);
      if (cached && cached.sig === sig) return cached.canvas;
      const frames = renderSpriteAssetFrames(asset);
      const first = frames[0] ?? null;
      spriteFrameCacheRef.current.set(assetId, { sig, canvas: first });
      return first;
    },
    [spriteAssets]
  );

  const worldW = tilemapDims.cols * TILE_SIZE;
  const worldH = tilemapDims.rows * TILE_SIZE;
  const baseFitScale = Math.max(
    0.25,
    Math.min(viewportBox.w / stageWidth, viewportBox.h / stageHeight)
  );
  // In FIT mode, expand the editable viewport up to full map bounds to fill the window with square pixels
  const viewW =
    mapZoom === 'fit'
      ? Math.max(Math.min(worldW, stageWidth), Math.min(worldW, Math.round(viewportBox.w / baseFitScale)))
      : Math.min(worldW, stageWidth);
  const viewH =
    mapZoom === 'fit'
      ? Math.max(Math.min(worldH, stageHeight), Math.min(worldH, Math.round(viewportBox.h / baseFitScale)))
      : Math.min(worldH, stageHeight);
  viewDimsRef.current = { w: viewW, h: viewH };

  const syncCam = useCallback(
    (nx: number, ny: number) => {
      const tm = tilemapRef.current;
      const vw = viewDimsRef.current.w;
      const vh = viewDimsRef.current.h;
      const maxX = Math.max(0, tm.cols * TILE_SIZE - vw);
      const maxY = Math.max(0, tm.rows * TILE_SIZE - vh);
      const clampedX = Math.max(0, Math.min(maxX, Math.round(nx)));
      const clampedY = Math.max(0, Math.min(maxY, Math.round(ny)));
      camRef.current = { x: clampedX, y: clampedY };
      setCam((prev) =>
        prev.x === clampedX && prev.y === clampedY ? prev : { x: clampedX, y: clampedY }
      );
    },
    []
  );

  useEffect(() => {
    syncCam(camRef.current.x, camRef.current.y);
  }, [viewW, viewH, syncCam]);

  // Sync decoded tilemap when scene, cartridge, resolution, or saved tilemap changes
  const savedTilemap = cartridge.tilemaps?.[currentSceneId];
  const lastUndoResetKeyRef = useRef<string>(`${cartridge.id}::${currentSceneId}`);
  useEffect(() => {
    const resetKey = `${cartridge.id}::${currentSceneId}`;
    if (lastUndoResetKeyRef.current !== resetKey) {
      undoStackRef.current = [];
      redoStackRef.current = [];
      lastUndoResetKeyRef.current = resetKey;
    }
    const decoded = decodeSceneTilemap(savedTilemap, stageWidth, stageHeight);
    tilemapRef.current = decoded;
    setTilemapDims({ cols: decoded.cols, rows: decoded.rows });
    setSelectedObjectId((prev) =>
      prev && decoded.objects.some((o) => o.id === prev) ? prev : null
    );
    setSelectedTriggerId((prev) =>
      prev && decoded.triggers.some((t) => t.id === prev) ? prev : null
    );
    syncCam(camRef.current.x, camRef.current.y);
    setRevision((r) => r + 1);
  }, [cartridge.id, currentSceneId, savedTilemap, stageWidth, stageHeight, syncCam]);

  useEffect(() => {
    if (tileBrushEntries.length === 0) {
      if (selectedTileKey) setSelectedTileKey('');
      return;
    }
    if (!selectedTileKey || !tileBrushEntries.some((e) => e.key === selectedTileKey)) {
      setSelectedTileKey(tileBrushEntries[0].key);
    }
  }, [tileBrushEntries, selectedTileKey]);

  useEffect(() => {
    if (spriteAssets.length === 0) {
      if (selectedObjectAssetId) setSelectedObjectAssetId('');
      return;
    }
    if (!spriteAssets.some((a) => a.id === selectedObjectAssetId)) {
      const first = spriteAssets[0];
      setSelectedObjectAssetId(first.id);
      setObjectTag(defaultTagForSpriteName(first.name));
    }
  }, [spriteAssets, selectedObjectAssetId]);

  const lastTileSelectNonceRef = useRef(0);
  useEffect(() => {
    if (!tileSelectRequest || tileSelectRequest.nonce === lastTileSelectNonceRef.current) return;
    lastTileSelectNonceRef.current = tileSelectRequest.nonce;
    const matched = tileBrushEntries.find(
      (e) => e.key === tileSelectRequest.assetId || e.asset.id === tileSelectRequest.assetId
    );
    setSelectedTileKey(matched?.key ?? tileSelectRequest.assetId);
    setTool('brush');
  }, [tileSelectRequest, tileBrushEntries]);

  useEffect(() => {
    if (!isWindowActive) {
      spacePanHeldRef.current = false;
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          spacePanHeldRef.current = true;
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spacePanHeldRef.current = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [isWindowActive]);

  useEffect(() => {
    const el = zoomScrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const w = Math.max(120, Math.floor(el.clientWidth));
      const h = Math.max(90, Math.floor(el.clientHeight));
      setViewportBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const commitTilemap = useCallback(() => {
    const tm = tilemapRef.current;
    const encoded = encodeSceneTilemap(
      tm.cols,
      tm.rows,
      tm.palette,
      tm.tiles,
      tm.solid,
      tm.objects,
      tm.fgTiles,
      tm.triggers
    );
    onUpdateSceneTilemap(currentSceneId, encoded);
  }, [currentSceneId, onUpdateSceneTilemap]);

  const handleUndo = useCallback(() => {
    const prev = undoStackRef.current.pop();
    if (!prev) return;
    redoStackRef.current.push(cloneDecoded(tilemapRef.current));
    tilemapRef.current = prev;
    setTilemapDims({ cols: prev.cols, rows: prev.rows });
    setRevision((r) => r + 1);
    commitTilemap();
  }, [commitTilemap]);

  const handleRedo = useCallback(() => {
    const next = redoStackRef.current.pop();
    if (!next) return;
    undoStackRef.current.push(cloneDecoded(tilemapRef.current));
    tilemapRef.current = next;
    setTilemapDims({ cols: next.cols, rows: next.rows });
    setRevision((r) => r + 1);
    commitTilemap();
  }, [commitTilemap]);

  useEffect(() => {
    if (!isWindowActive) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))
      ) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo, handleRedo, isWindowActive]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const tm = tilemapRef.current;
    const worldW = tm.cols * TILE_SIZE;
    const worldH = tm.rows * TILE_SIZE;
    const vw = viewDimsRef.current.w;
    const vh = viewDimsRef.current.h;
    const viewCamX = camRef.current.x;
    const viewCamY = camRef.current.y;

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = getEhbColor(cartridge.stageConfig.bgColorIndex ?? 0).hex;
    ctx.fillRect(0, 0, vw, vh);

    // Subtle scene backdrop preview tiled cleanly across expanded viewports (no stretching)
    const bdAsset = activeScene.backdropAssetId
      ? (cartridge.assets ?? []).find(
          (a) => a.id === activeScene.backdropAssetId && a.kind === 'backdrop'
        )
      : undefined;
    const bdSig = bdAsset
      ? `asset:${bdAsset.id}:${bdAsset.updatedAtMs}`
      : cartridge.backdrop
        ? `cart:${cartridge.backdrop.width}x${cartridge.backdrop.height}:${cartridge.backdrop.layers.length}`
        : 'none';
    if (backdropCanvasRef.current.sig !== bdSig) {
      let nextCanvas: HTMLCanvasElement | null = null;
      if (bdAsset) {
        nextCanvas = renderLayersToCanvas(
          bdAsset.frames?.[0] ?? bdAsset.layers,
          bdAsset.width ?? stageWidth,
          bdAsset.height ?? stageHeight
        );
      } else if (cartridge.backdrop && cartridge.backdrop.layers.length > 0) {
        nextCanvas = compositeBackdropToCanvas(cartridge.backdrop);
      }
      backdropCanvasRef.current = { sig: bdSig, canvas: nextCanvas };
    }
    if (backdropCanvasRef.current.canvas) {
      ctx.save();
      ctx.globalAlpha = 0.72;
      for (let bx = 0; bx < vw; bx += stageWidth) {
        for (let by = 0; by < vh; by += stageHeight) {
          ctx.drawImage(backdropCanvasRef.current.canvas, bx, by, stageWidth, stageHeight);
        }
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(-viewCamX, -viewCamY);

    // 16×16 grid + multi-screen page dividers
    if (showGrid) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const gxStart = Math.max(TILE_SIZE, Math.floor(viewCamX / TILE_SIZE) * TILE_SIZE);
      const gxEnd = Math.min(worldW, viewCamX + vw);
      for (let x = gxStart; x < gxEnd; x += TILE_SIZE) {
        ctx.moveTo(x + 0.5, viewCamY);
        ctx.lineTo(x + 0.5, Math.min(worldH, viewCamY + vh));
      }
      const gyStart = Math.max(TILE_SIZE, Math.floor(viewCamY / TILE_SIZE) * TILE_SIZE);
      const gyEnd = Math.min(worldH, viewCamY + vh);
      for (let y = gyStart; y < gyEnd; y += TILE_SIZE) {
        ctx.moveTo(viewCamX, y + 0.5);
        ctx.lineTo(Math.min(worldW, viewCamX + vw), y + 0.5);
      }
      ctx.stroke();

      if (worldW > stageWidth || worldH > stageHeight) {
        ctx.save();
        ctx.strokeStyle = 'rgba(245, 196, 69, 0.48)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        for (let sx = stageWidth; sx < worldW; sx += stageWidth) {
          if (sx >= viewCamX && sx <= viewCamX + vw) {
            ctx.moveTo(sx + 0.5, viewCamY);
            ctx.lineTo(sx + 0.5, viewCamY + vh);
          }
        }
        for (let sy = stageHeight; sy < worldH; sy += stageHeight) {
          if (sy >= viewCamY && sy <= viewCamY + vh) {
            ctx.moveTo(viewCamX, sy + 0.5);
            ctx.lineTo(viewCamX + vw, sy + 0.5);
          }
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // Tiles & collision zone overlays
    const startCol = Math.max(0, Math.floor(viewCamX / TILE_SIZE));
    const endCol = Math.min(tm.cols - 1, Math.floor((viewCamX + vw) / TILE_SIZE));
    const startRow = Math.max(0, Math.floor(viewCamY / TILE_SIZE));
    const endRow = Math.min(tm.rows - 1, Math.floor((viewCamY + vh) / TILE_SIZE));
    for (let r = startRow; r <= endRow; r += 1) {
      for (let c = startCol; c <= endCol; c += 1) {
        const idx = r * tm.cols + c;
        const tileVal = tm.tiles[idx];
        const fgVal = tm.fgTiles?.[idx] ?? 0;
        const zoneVal = tm.solid[idx] ?? 0;
        const tx = c * TILE_SIZE;
        const ty = r * TILE_SIZE;
        if (tileVal > 0) {
          const key = tm.palette[tileVal - 1];
          const frame = key ? getTileCanvas(key) : null;
          if (frame) {
            ctx.drawImage(frame, tx, ty, TILE_SIZE, TILE_SIZE);
          }
        }
        if (fgVal > 0) {
          const key = tm.palette[fgVal - 1];
          const frame = key ? getTileCanvas(key) : null;
          if (frame) {
            ctx.save();
            ctx.globalAlpha = tileLayer === 'fg' ? 1 : 0.72;
            ctx.drawImage(frame, tx, ty, TILE_SIZE, TILE_SIZE);
            ctx.restore();
          }
        }
        if (showZones && zoneVal > 0) {
          renderZoneOverlay(ctx, tx, ty, zoneVal, tileVal > 0 || fgVal > 0);
        }
      }
    }

    // Placed scene sprite objects
    for (const obj of tm.objects) {
      const sprite = getSpriteAsset(obj.assetId);
      const spriteCanvas = getSpriteCanvas(obj.assetId);
      const drawW = obj.size ?? sprite?.width ?? TILE_SIZE;
      const drawH = spriteCanvas
        ? Math.max(
            1,
            Math.round(drawW * (spriteCanvas.height / Math.max(1, spriteCanvas.width)))
          )
        : drawW;
      const left = Math.round(obj.x - drawW / 2);
      const top = Math.round(obj.y - drawH / 2);
      if (spriteCanvas) {
        ctx.drawImage(spriteCanvas, left, top, drawW, drawH);
      } else {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.fillRect(left, top, drawW, drawH);
      }
      const isSelected = selectedObjectId === obj.id;
      ctx.save();
      ctx.strokeStyle = isSelected ? '#FACC15' : 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = isSelected ? 1.5 : 1;
      if (!isSelected) ctx.setLineDash([2, 2]);
      ctx.strokeRect(left - 0.5, top - 0.5, drawW + 1, drawH + 1);
      ctx.setLineDash([]);
      const badge =
        obj.tag && obj.tag !== obj.name.toLowerCase() ? `${obj.name} [${obj.tag}]` : obj.name;
      ctx.font = 'bold 7px "JetBrains Mono", monospace';
      const tw = ctx.measureText(badge).width;
      const bx = Math.max(0, Math.min(worldW - tw - 4, Math.round(obj.x - (tw + 4) / 2)));
      const by = Math.max(0, top - 10);
      ctx.fillStyle = isSelected ? 'rgba(250, 204, 21, 0.94)' : 'rgba(9, 13, 22, 0.8)';
      ctx.fillRect(bx, by, tw + 4, 9);
      ctx.fillStyle = isSelected ? '#090D16' : '#E2E8F0';
      ctx.fillText(badge, bx + 2, by + 7);

      // Visual A → B patrol path & draggable B handle
      if (typeof obj.patrolToX === 'number' && typeof obj.patrolToY === 'number') {
        const px2 = obj.patrolToX;
        const py2 = obj.patrolToY;
        ctx.strokeStyle = isSelected ? '#34D399' : 'rgba(52, 211, 153, 0.65)';
        ctx.lineWidth = isSelected ? 1.5 : 1;
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.moveTo(obj.x, obj.y);
        ctx.lineTo(px2, py2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Endpoint B handle
        ctx.fillStyle = isSelected ? '#10B981' : 'rgba(16, 185, 129, 0.78)';
        ctx.beginPath();
        ctx.arc(px2, py2, isSelected ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#090D16';
        ctx.lineWidth = 1;
        ctx.stroke();

        const bLabel = `B ${px2},${py2}`;
        ctx.font = 'bold 6.5px "JetBrains Mono", monospace';
        const btw = ctx.measureText(bLabel).width;
        const bbx = Math.max(0, Math.min(worldW - btw - 4, Math.round(px2 - (btw + 4) / 2)));
        const bby = Math.max(0, py2 - 14);
        ctx.fillStyle = 'rgba(6, 78, 59, 0.9)';
        ctx.fillRect(bbx, bby, btw + 4, 8);
        ctx.fillStyle = '#A7F3D0';
        ctx.fillText(bLabel, bbx + 2, bby + 6.5);
      }
      ctx.restore();
    }

    // Trigger zones overlay (broadcast / checkpoint / camera_lock)
    for (const trg of tm.triggers ?? []) {
      const isSelected = selectedTriggerId === trg.id;
      const stroke =
        trg.kind === 'camera_lock'
          ? '#F43F5E'
          : trg.kind === 'checkpoint'
            ? '#10B981'
            : '#F59E0B';
      const fill =
        trg.kind === 'camera_lock'
          ? 'rgba(244, 63, 94, 0.14)'
          : trg.kind === 'checkpoint'
            ? 'rgba(16, 185, 129, 0.16)'
            : 'rgba(245, 158, 11, 0.15)';
      ctx.save();
      ctx.fillStyle = fill;
      ctx.fillRect(trg.x, trg.y, trg.w, trg.h);
      ctx.strokeStyle = isSelected ? '#FFFFFF' : stroke;
      ctx.lineWidth = isSelected ? 2 : 1.25;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(trg.x + 0.5, trg.y + 0.5, Math.max(1, trg.w - 1), Math.max(1, trg.h - 1));
      ctx.setLineDash([]);
      const label =
        trg.kind === 'camera_lock'
          ? `🔒 ${trg.name}`
          : trg.kind === 'checkpoint'
            ? `⚑ ${trg.name}`
            : `⚡ ${trg.name}`;
      ctx.font = 'bold 7px "JetBrains Mono", monospace';
      const tw = ctx.measureText(label).width;
      const lx = Math.max(0, Math.min(worldW - tw - 6, trg.x + 2));
      const ly = Math.max(0, Math.min(worldH - 10, trg.y + 2));
      ctx.fillStyle = isSelected ? stroke : 'rgba(9, 13, 22, 0.85)';
      ctx.fillRect(lx, ly, tw + 4, 9);
      ctx.fillStyle = isSelected ? '#FFFFFF' : stroke;
      ctx.fillText(label, lx + 2, ly + 7);
      ctx.restore();
    }

    // Active trigger drag preview
    if (triggerStartRef.current && hoverPosRef.current.inside) {
      const s = triggerStartRef.current;
      const c1 = Math.floor(hoverPosRef.current.x / TILE_SIZE);
      const r1 = Math.floor(hoverPosRef.current.y / TILE_SIZE);
      const x0 = Math.min(s.col, c1) * TILE_SIZE;
      const y0 = Math.min(s.row, r1) * TILE_SIZE;
      const pw = (Math.abs(c1 - s.col) + 1) * TILE_SIZE;
      const ph = (Math.abs(r1 - s.row) + 1) * TILE_SIZE;
      ctx.save();
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 2]);
      ctx.strokeRect(x0 + 0.5, y0 + 0.5, pw - 1, ph - 1);
      ctx.restore();
    }

    // Active stamp selection / paste preview
    if (stampStartRef.current && hoverPosRef.current.inside) {
      const s = stampStartRef.current;
      const c1 = Math.floor(hoverPosRef.current.x / TILE_SIZE);
      const r1 = Math.floor(hoverPosRef.current.y / TILE_SIZE);
      const x0 = Math.min(s.col, c1) * TILE_SIZE;
      const y0 = Math.min(s.row, r1) * TILE_SIZE;
      const pw = (Math.abs(c1 - s.col) + 1) * TILE_SIZE;
      const ph = (Math.abs(r1 - s.row) + 1) * TILE_SIZE;
      ctx.save();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.fillRect(x0, y0, pw, ph);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 2]);
      ctx.strokeRect(x0 + 0.5, y0 + 0.5, pw - 1, ph - 1);
      ctx.restore();
    }

    // Hover cell or ghost object / stamp preview
    const hp = hoverPosRef.current;
    if (hp.inside) {
      if (tool === 'stamp' && stampClip && !stampStartRef.current) {
        const hoverCol = Math.floor(hp.x / TILE_SIZE);
        const hoverRow = Math.floor(hp.y / TILE_SIZE);
        ctx.save();
        ctx.globalAlpha = 0.6;
        for (let sr = 0; sr < stampClip.h; sr += 1) {
          for (let sc = 0; sc < stampClip.w; sc += 1) {
            const c = hoverCol + sc;
            const r = hoverRow + sr;
            if (c < 0 || c >= tm.cols || r < 0 || r >= tm.rows) continue;
            const sIdx = sr * stampClip.w + sc;
            const tVal = stampClip.tiles[sIdx];
            if (tVal > 0) {
              const tc = getTileCanvas(tm.palette[tVal - 1] ?? '');
              if (tc) ctx.drawImage(tc, c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE);
            }
            const fgVal = stampClip.fgTiles[sIdx];
            if (fgVal > 0) {
              const tc = getTileCanvas(tm.palette[fgVal - 1] ?? '');
              if (tc) ctx.drawImage(tc, c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE);
            }
          }
        }
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(
          hoverCol * TILE_SIZE + 0.75,
          hoverRow * TILE_SIZE + 0.75,
          stampClip.w * TILE_SIZE - 1.5,
          stampClip.h * TILE_SIZE - 1.5
        );
        ctx.restore();
      } else if (tool === 'object') {
        if (!draggingObjRef.current && selectedObjectAssetId) {
          const ghostSprite = getSpriteAsset(selectedObjectAssetId);
          const ghostCanvas = getSpriteCanvas(selectedObjectAssetId);
          const gSize = ghostSprite?.width ?? TILE_SIZE;
          const pos = snapObjectPosition(hp.x, hp.y, gSize, objectSnapGrid, worldW, worldH);
          const gH = ghostCanvas
            ? Math.max(1, Math.round(gSize * (ghostCanvas.height / Math.max(1, ghostCanvas.width))))
            : gSize;
          ctx.save();
          ctx.globalAlpha = 0.55;
          if (ghostCanvas) {
            ctx.drawImage(
              ghostCanvas,
              Math.round(pos.x - gSize / 2),
              Math.round(pos.y - gH / 2),
              gSize,
              gH
            );
          } else {
            ctx.strokeStyle = '#38BDF8';
            ctx.strokeRect(pos.x - gSize / 2, pos.y - gH / 2, gSize, gH);
          }
          ctx.restore();
        }
      } else {
        const hoverCol = Math.floor(hp.x / TILE_SIZE);
        const hoverRow = Math.floor(hp.y / TILE_SIZE);
        if (hoverCol >= 0 && hoverCol < tm.cols && hoverRow >= 0 && hoverRow < tm.rows) {
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(
            hoverCol * TILE_SIZE + 0.75,
            hoverRow * TILE_SIZE + 0.75,
            TILE_SIZE - 1.5,
            TILE_SIZE - 1.5
          );
        }
      }
    }

    ctx.restore();
  }, [
    activeScene.backdropAssetId,
    cartridge.assets,
    cartridge.backdrop,
    cartridge.stageConfig.bgColorIndex,
    getSpriteAsset,
    getSpriteCanvas,
    getTileCanvas,
    objectSnapGrid,
    selectedObjectAssetId,
    selectedObjectId,
    selectedTriggerId,
    showGrid,
    showZones,
    stageHeight,
    stageWidth,
    stampClip,
    tool,
  ]);

  useEffect(() => {
    draw();
  }, [draw, revision, cam, viewW, viewH]);

  const toMapCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const vw = viewDimsRef.current.w;
    const vh = viewDimsRef.current.h;
    const sx = Math.max(
      0,
      Math.min(vw, Math.round(((clientX - rect.left) / Math.max(1, rect.width)) * vw))
    );
    const sy = Math.max(
      0,
      Math.min(vh, Math.round(((clientY - rect.top) / Math.max(1, rect.height)) * vh))
    );
    return {
      x: Math.round(sx + camRef.current.x),
      y: Math.round(sy + camRef.current.y),
    };
  };

  const hitTestObject = (x: number, y: number): SceneObjectPlacement | undefined => {
    const list = tilemapRef.current.objects;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const obj = list[i];
      const sprite = getSpriteAsset(obj.assetId);
      const w = obj.size ?? sprite?.width ?? TILE_SIZE;
      const h =
        sprite && sprite.width
          ? Math.max(1, Math.round(w * ((sprite.height ?? w) / Math.max(1, sprite.width))))
          : w;
      if (Math.abs(x - obj.x) <= w / 2 + 4 && Math.abs(y - obj.y) <= h / 2 + 4) {
        return obj;
      }
    }
    return undefined;
  };

  const applyBrushAt = (x: number, y: number, mode: 'paint' | 'zone' | 'erase') => {
    const tm = tilemapRef.current;
    const col = Math.floor(x / TILE_SIZE);
    const row = Math.floor(y / TILE_SIZE);
    if (col < 0 || col >= tm.cols || row < 0 || row >= tm.rows) return;
    const zoneCode = tileZoneToCode(tileZone);
    const cellKey = `${col},${row}:${mode}:${zoneCode}:${selectedTileKey}`;
    if (lastPaintedCellRef.current === cellKey) return;
    lastPaintedCellRef.current = cellKey;

    const idx = row * tm.cols + col;
    const targetArr = tileLayer === 'fg' ? tm.fgTiles : tm.tiles;
    if (mode === 'erase') {
      targetArr[idx] = 0;
      if (tileLayer === 'bg') {
        tm.solid[idx] = 0;
        tm.objects = tm.objects.filter(
          (obj) => Math.floor(obj.x / TILE_SIZE) !== col || Math.floor(obj.y / TILE_SIZE) !== row
        );
      }
      if (autoTileEnabled && activeAutotileBlock) {
        applyAutotileAroundRegion(tm, tileLayer, activeAutotileBlock, col, row, col, row);
      }
      draw();
      return;
    }
    if (mode === 'zone') {
      tm.solid[idx] = zoneCode;
      draw();
      return;
    }
    if (selectedTileKey) {
      let palIdx = tm.palette.indexOf(selectedTileKey) + 1;
      if (palIdx === 0 && tm.palette.length < MAX_TILEMAP_PALETTE) {
        tm.palette.push(selectedTileKey);
        palIdx = tm.palette.length;
      }
      if (palIdx > 0) {
        targetArr[idx] = palIdx;
      }
    }
    if (tileLayer === 'bg') {
      tm.solid[idx] = zoneCode;
    }
    if (autoTileEnabled && activeAutotileBlock) {
      applyAutotileAroundRegion(tm, tileLayer, activeAutotileBlock, col, row, col, row);
    }
    draw();
  };

  const ensurePaletteIdx = (tm: DecodedSceneTilemap, key: string): number => {
    if (!key) return 0;
    let palIdx = tm.palette.indexOf(key) + 1;
    if (palIdx === 0 && tm.palette.length < MAX_TILEMAP_PALETTE) {
      tm.palette.push(key);
      palIdx = tm.palette.length;
    }
    return palIdx;
  };

  const applyFloodFill = (startCol: number, startRow: number, erase: boolean) => {
    const tm = tilemapRef.current;
    if (startCol < 0 || startRow < 0 || startCol >= tm.cols || startRow >= tm.rows) return;
    const arr = tileLayer === 'fg' ? tm.fgTiles : tm.tiles;
    const targetVal = arr[startRow * tm.cols + startCol];
    const fillVal = erase ? 0 : ensurePaletteIdx(tm, selectedTileKey);
    const zoneCode = erase ? 0 : tileZoneToCode(tileZone);
    if (!erase && !selectedTileKey && tileLayer === 'bg') {
      // Zone-only fill when no tile brush selected
      const targetZone = tm.solid[startRow * tm.cols + startCol];
      if (targetZone === zoneCode) return;
      const stack: Array<[number, number]> = [[startCol, startRow]];
      const visited = new Uint8Array(tm.cols * tm.rows);
      while (stack.length > 0) {
        const [c, r] = stack.pop()!;
        const idx = r * tm.cols + c;
        if (visited[idx] || tm.solid[idx] !== targetZone) continue;
        visited[idx] = 1;
        tm.solid[idx] = zoneCode;
        if (c > 0) stack.push([c - 1, r]);
        if (c + 1 < tm.cols) stack.push([c + 1, r]);
        if (r > 0) stack.push([c, r - 1]);
        if (r + 1 < tm.rows) stack.push([c, r + 1]);
      }
      return;
    }
    if (fillVal === targetVal && (tileLayer === 'fg' || tm.solid[startRow * tm.cols + startCol] === zoneCode)) {
      return;
    }
    const stack: Array<[number, number]> = [[startCol, startRow]];
    const visited = new Uint8Array(tm.cols * tm.rows);
    let minC = startCol;
    let maxC = startCol;
    let minR = startRow;
    let maxR = startRow;
    while (stack.length > 0) {
      const [c, r] = stack.pop()!;
      const idx = r * tm.cols + c;
      if (visited[idx] || arr[idx] !== targetVal) continue;
      visited[idx] = 1;
      arr[idx] = fillVal;
      if (tileLayer === 'bg') tm.solid[idx] = zoneCode;
      if (c < minC) minC = c;
      if (c > maxC) maxC = c;
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
      if (c > 0) stack.push([c - 1, r]);
      if (c + 1 < tm.cols) stack.push([c + 1, r]);
      if (r > 0) stack.push([c, r - 1]);
      if (r + 1 < tm.rows) stack.push([c, r + 1]);
    }
    if (autoTileEnabled && activeAutotileBlock) {
      applyAutotileAroundRegion(tm, tileLayer, activeAutotileBlock, minC, minR, maxC, maxR);
    }
  };

  const deleteObjectById = (objId: string) => {
    const tm = tilemapRef.current;
    const next = tm.objects.filter((o) => o.id !== objId);
    if (next.length === tm.objects.length) return;
    tm.objects = next;
    if (selectedObjectId === objId) setSelectedObjectId(null);
    setRevision((r) => r + 1);
    commitTilemap();
    soundEngine.playSfx('bounce');
  };

  const updateObjectFields = (
    objId: string,
    patch: Partial<
      Pick<SceneObjectPlacement, 'name' | 'tag' | 'patrolToX' | 'patrolToY' | 'patrolSpeed'>
    >
  ) => {
    const tm = tilemapRef.current;
    const idx = tm.objects.findIndex((o) => o.id === objId);
    if (idx < 0) return;
    const cur = tm.objects[idx];
    let nextName = cur.name;
    if (typeof patch.name === 'string') {
      const slug = toActorSlug(patch.name);
      if (slug) {
        const collision = tm.objects.some(
          (o, oIdx) => oIdx !== idx && o.name.toLowerCase() === slug.toLowerCase()
        );
        if (!collision) nextName = slug;
      }
    }
    const nextTag =
      typeof patch.tag === 'string'
        ? patch.tag.trim().toLowerCase().slice(0, 24)
        : cur.tag;
    const hasPatrolPatch =
      'patrolToX' in patch || 'patrolToY' in patch || 'patrolSpeed' in patch;
    const nextPatrolToX = 'patrolToX' in patch ? patch.patrolToX : cur.patrolToX;
    const nextPatrolToY = 'patrolToY' in patch ? patch.patrolToY : cur.patrolToY;
    const nextPatrolSpeed = 'patrolSpeed' in patch ? patch.patrolSpeed : cur.patrolSpeed;
    tm.objects = tm.objects.map((o, oIdx) =>
      oIdx === idx
        ? {
            ...o,
            name: nextName,
            ...(nextTag ? { tag: nextTag } : { tag: undefined }),
            ...(hasPatrolPatch
              ? {
                  patrolToX: nextPatrolToX,
                  patrolToY: nextPatrolToY,
                  patrolSpeed: nextPatrolSpeed,
                }
              : {}),
          }
        : o
    );
    setRevision((r) => r + 1);
    commitTilemap();
  };

  const handleResizeTilemap = (nextColsRaw: number, nextRowsRaw: number) => {
    pushUndoSnapshot();
    const screenDims = getTilemapGridDims(stageWidth, stageHeight);
    const nextCols = Math.max(screenDims.cols, Math.min(MAX_TILEMAP_COLS, Math.trunc(nextColsRaw)));
    const nextRows = Math.max(screenDims.rows, Math.min(MAX_TILEMAP_ROWS, Math.trunc(nextRowsRaw)));
    const next = resizeDecodedTilemap(tilemapRef.current, nextCols, nextRows);
    tilemapRef.current = next;
    setTilemapDims({ cols: next.cols, rows: next.rows });
    syncCam(camRef.current.x, camRef.current.y);
    setRevision((r) => r + 1);
    commitTilemap();
  };

  const handleClearMap = () => {
    pushUndoSnapshot();
    const tm = tilemapRef.current;
    tm.palette = [];
    tm.tiles.fill(0);
    tm.fgTiles?.fill(0);
    tm.solid.fill(0);
    tm.objects = [];
    setSelectedObjectId(null);
    setRevision((r) => r + 1);
    onUpdateSceneTilemap(currentSceneId, null);
    soundEngine.playSfx('bounce');
  };

  const fitScale = Math.max(
    0.25,
    Math.min(viewportBox.w / viewW, viewportBox.h / viewH)
  );
  const canvasDisplayW =
    mapZoom === 'fit'
      ? Math.abs(viewW * fitScale - viewportBox.w) <= 3
        ? viewportBox.w
        : Math.max(1, Math.floor(viewW * fitScale))
      : viewW * mapZoom;
  const canvasDisplayH =
    mapZoom === 'fit'
      ? Math.abs(viewH * fitScale - viewportBox.h) <= 3
        ? viewportBox.h
        : Math.max(1, Math.floor(viewH * fitScale))
      : viewH * mapZoom;
  const canScrollViewport =
    mapZoom !== 'fit' && (canvasDisplayW > viewportBox.w || canvasDisplayH > viewportBox.h);

  const stepZoom = (dir: -1 | 1) => {
    if (mapZoom === 'fit') {
      if (dir > 0) {
        const nextAbove =
          NUMERIC_ZOOM_STEPS.find((s) => s > fitScale + 0.08) ??
          NUMERIC_ZOOM_STEPS[NUMERIC_ZOOM_STEPS.length - 1];
        setMapZoom(nextAbove);
      } else {
        const nextBelow = [...NUMERIC_ZOOM_STEPS].reverse().find((s) => s < fitScale - 0.08);
        if (nextBelow) setMapZoom(nextBelow);
      }
      return;
    }
    const idx = NUMERIC_ZOOM_STEPS.indexOf(mapZoom);
    if (dir < 0 && (idx <= 0 || NUMERIC_ZOOM_STEPS[idx - 1] <= fitScale)) {
      setMapZoom('fit');
      return;
    }
    setMapZoom(NUMERIC_ZOOM_STEPS[Math.max(0, Math.min(NUMERIC_ZOOM_STEPS.length - 1, idx + dir))]);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = toMapCoords(e.clientX, e.clientY);
    hoverPosRef.current = { x, y, inside: true };

    if (e.button === 1 || e.altKey || spacePanHeldRef.current) {
      e.preventDefault();
      const scroller = zoomScrollRef.current;
      if (canScrollViewport && scroller) {
        scrollPanDragRef.current = {
          startClientX: e.clientX,
          startClientY: e.clientY,
          startScrollLeft: scroller.scrollLeft,
          startScrollTop: scroller.scrollTop,
        };
      } else {
        panDragRef.current = {
          startClientX: e.clientX,
          startClientY: e.clientY,
          startCamX: camRef.current.x,
          startCamY: camRef.current.y,
        };
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (tool === 'object') {
      // Allow dragging an object's patrol B endpoint handle directly on the map
      const patrolHit = [...tilemapRef.current.objects].reverse().find(
        (o) =>
          typeof o.patrolToX === 'number' &&
          typeof o.patrolToY === 'number' &&
          Math.hypot(x - o.patrolToX, y - o.patrolToY) <= 8
      );
      if (patrolHit && e.button === 0) {
        setSelectedObjectId(patrolHit.id);
        draggingPatrolRef.current = { id: patrolHit.id, moved: false };
        e.currentTarget.style.cursor = 'grabbing';
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      const hitObj = hitTestObject(x, y);
      if (e.button === 2) {
        if (hitObj) deleteObjectById(hitObj.id);
        return;
      }
      if (hitObj) {
        setSelectedObjectId(hitObj.id);
        draggingObjRef.current = {
          id: hitObj.id,
          offsetX: hitObj.x - x,
          offsetY: hitObj.y - y,
          moved: false,
        };
        e.currentTarget.style.cursor = 'grabbing';
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      const chosen = getSpriteAsset(selectedObjectAssetId);
      if (chosen) {
        const tm = tilemapRef.current;
        const spriteSize = Math.max(4, Math.min(256, chosen.width ?? TILE_SIZE));
        const useSnap = e.shiftKey ? !objectSnapGrid : objectSnapGrid;
        const pos = snapObjectPosition(
          x,
          y,
          spriteSize,
          useSnap,
          tm.cols * TILE_SIZE,
          tm.rows * TILE_SIZE
        );
        const cleanTag = objectTag.trim().toLowerCase().slice(0, 24);
        const baseName =
          cleanTag === 'player' || cleanTag === 'goal' || cleanTag === 'coin'
            ? cleanTag
            : chosen.name;
        const newObj: SceneObjectPlacement = {
          id: `obj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          name: buildUniqueObjectName(baseName, tm.objects),
          assetId: chosen.id,
          x: pos.x,
          y: pos.y,
          size: spriteSize,
          ...(cleanTag ? { tag: cleanTag } : {}),
        };
        if (tm.objects.length < MAX_SCENE_OBJECTS) {
          pushUndoSnapshot();
          tm.objects = [...tm.objects, newObj];
          setSelectedObjectId(newObj.id);
          setRevision((r) => r + 1);
          commitTilemap();
          soundEngine.playSfx('coin');
        }
      } else {
        setSelectedObjectId(null);
      }
      return;
    }

    if (tool === 'trigger') {
      const tm = tilemapRef.current;
      const hitTrg = [...(tm.triggers ?? [])]
        .reverse()
        .find((t) => x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h);
      if (e.button === 2) {
        if (hitTrg) {
          pushUndoSnapshot();
          tm.triggers = tm.triggers.filter((t) => t.id !== hitTrg.id);
          if (selectedTriggerId === hitTrg.id) setSelectedTriggerId(null);
          setRevision((r) => r + 1);
          commitTilemap();
          draw();
        }
        return;
      }
      if (hitTrg) {
        setSelectedTriggerId(hitTrg.id);
        draw();
        return;
      }
      triggerStartRef.current = {
        col: Math.max(0, Math.min(tm.cols - 1, Math.floor(x / TILE_SIZE))),
        row: Math.max(0, Math.min(tm.rows - 1, Math.floor(y / TILE_SIZE))),
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (tool === 'stamp') {
      const tm = tilemapRef.current;
      if (e.button === 2) {
        setStampClip(null);
        draw();
        return;
      }
      if (stampClip) {
        pushUndoSnapshot();
        const dstCol = Math.floor(x / TILE_SIZE);
        const dstRow = Math.floor(y / TILE_SIZE);
        for (let sr = 0; sr < stampClip.h; sr += 1) {
          for (let sc = 0; sc < stampClip.w; sc += 1) {
            const c = dstCol + sc;
            const r = dstRow + sr;
            if (c < 0 || c >= tm.cols || r < 0 || r >= tm.rows) continue;
            const sIdx = sr * stampClip.w + sc;
            const dIdx = r * tm.cols + c;
            tm.tiles[dIdx] = stampClip.tiles[sIdx];
            tm.fgTiles[dIdx] = stampClip.fgTiles[sIdx];
            tm.solid[dIdx] = stampClip.solid[sIdx];
          }
        }
        setRevision((r) => r + 1);
        draw();
        commitTilemap();
        soundEngine.playSfx('coin');
        return;
      }
      stampStartRef.current = {
        col: Math.max(0, Math.min(tm.cols - 1, Math.floor(x / TILE_SIZE))),
        row: Math.max(0, Math.min(tm.rows - 1, Math.floor(y / TILE_SIZE))),
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (tool === 'fill') {
      pushUndoSnapshot();
      const col = Math.floor(x / TILE_SIZE);
      const row = Math.floor(y / TILE_SIZE);
      applyFloodFill(col, row, e.button === 2);
      setRevision((r) => r + 1);
      draw();
      commitTilemap();
      return;
    }

    if (tool === 'rect') {
      pushUndoSnapshot();
      rectStartRef.current = {
        col: Math.floor(x / TILE_SIZE),
        row: Math.floor(y / TILE_SIZE),
        erase: e.button === 2,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    pushUndoSnapshot();
    const mode: 'paint' | 'zone' | 'erase' =
      e.button === 2 || tool === 'eraser' ? 'erase' : tool === 'zone' ? 'zone' : 'paint';
    paintingStrokeRef.current = mode;
    lastPaintedCellRef.current = null;
    applyBrushAt(x, y, mode);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (scrollPanDragRef.current) {
      const scroller = zoomScrollRef.current;
      if (scroller) {
        scroller.scrollLeft =
          scrollPanDragRef.current.startScrollLeft -
          (e.clientX - scrollPanDragRef.current.startClientX);
        scroller.scrollTop =
          scrollPanDragRef.current.startScrollTop -
          (e.clientY - scrollPanDragRef.current.startClientY);
      }
      return;
    }
    if (panDragRef.current) {
      const rect = e.currentTarget.getBoundingClientRect();
      const scaleX = viewDimsRef.current.w / Math.max(1, rect.width);
      const scaleY = viewDimsRef.current.h / Math.max(1, rect.height);
      const dx = (e.clientX - panDragRef.current.startClientX) * scaleX;
      const dy = (e.clientY - panDragRef.current.startClientY) * scaleY;
      syncCam(panDragRef.current.startCamX - dx, panDragRef.current.startCamY - dy);
      return;
    }

    const { x, y } = toMapCoords(e.clientX, e.clientY);
    hoverPosRef.current = { x, y, inside: true };

    if (draggingPatrolRef.current) {
      const tm = tilemapRef.current;
      const target = tm.objects.find((o) => o.id === draggingPatrolRef.current?.id);
      if (target) {
        const useSnap = e.shiftKey ? !objectSnapGrid : objectSnapGrid;
        const maxW = tm.cols * TILE_SIZE;
        const maxH = tm.rows * TILE_SIZE;
        const nx = Math.max(0, Math.min(maxW, Math.round(useSnap ? x / 8 : x) * (useSnap ? 8 : 1)));
        const ny = Math.max(0, Math.min(maxH, Math.round(useSnap ? y / 8 : y) * (useSnap ? 8 : 1)));
        if (nx !== target.patrolToX || ny !== target.patrolToY) {
          target.patrolToX = nx;
          target.patrolToY = ny;
          draggingPatrolRef.current.moved = true;
          draw();
        }
      }
      return;
    }

    if (draggingObjRef.current) {
      const tm = tilemapRef.current;
      const target = tm.objects.find((o) => o.id === draggingObjRef.current?.id);
      if (target) {
        const sprite = getSpriteAsset(target.assetId);
        const sz = target.size ?? sprite?.width ?? TILE_SIZE;
        const useSnap = e.shiftKey ? !objectSnapGrid : objectSnapGrid;
        const pos = snapObjectPosition(
          x + draggingObjRef.current.offsetX,
          y + draggingObjRef.current.offsetY,
          sz,
          useSnap,
          tm.cols * TILE_SIZE,
          tm.rows * TILE_SIZE
        );
        if (pos.x !== target.x || pos.y !== target.y) {
          target.x = pos.x;
          target.y = pos.y;
          draggingObjRef.current.moved = true;
          draw();
        }
      }
      return;
    }

    if (paintingStrokeRef.current) {
      applyBrushAt(x, y, paintingStrokeRef.current);
      return;
    }

    if (tool === 'object') {
      e.currentTarget.style.cursor = hitTestObject(x, y) ? 'grab' : 'crosshair';
    } else if (e.currentTarget.style.cursor) {
      e.currentTarget.style.cursor = '';
    }
    draw();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    panDragRef.current = null;
    scrollPanDragRef.current = null;
    if (draggingPatrolRef.current) {
      const wasMoved = draggingPatrolRef.current.moved;
      draggingPatrolRef.current = null;
      if (wasMoved) {
        setRevision((r) => r + 1);
        commitTilemap();
      }
    }
    if (draggingObjRef.current) {
      const wasMoved = draggingObjRef.current.moved;
      draggingObjRef.current = null;
      if (wasMoved) {
        setRevision((r) => r + 1);
        commitTilemap();
      }
    }
    if (triggerStartRef.current) {
      const start = triggerStartRef.current;
      triggerStartRef.current = null;
      const { x, y } = toMapCoords(e.clientX, e.clientY);
      const tm = tilemapRef.current;
      const endCol = Math.max(0, Math.min(tm.cols - 1, Math.floor(x / TILE_SIZE)));
      const endRow = Math.max(0, Math.min(tm.rows - 1, Math.floor(y / TILE_SIZE)));
      const c0 = Math.min(start.col, endCol);
      const c1 = Math.max(start.col, endCol);
      const r0 = Math.min(start.row, endRow);
      const r1 = Math.max(start.row, endRow);
      if (tm.triggers.length < MAX_SCENE_TRIGGERS) {
        pushUndoSnapshot();
        const n = tm.triggers.length + 1;
        const baseName =
          triggerKindDraft === 'checkpoint'
            ? `checkpoint_${n}`
            : triggerKindDraft === 'camera_lock'
              ? `boss_room_${n}`
              : `trigger_${n}`;
        const newTrg: SceneTriggerZone = {
          id: `trg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          name: baseName,
          kind: triggerKindDraft,
          x: c0 * TILE_SIZE,
          y: r0 * TILE_SIZE,
          w: (c1 - c0 + 1) * TILE_SIZE,
          h: (r1 - r0 + 1) * TILE_SIZE,
          ...(triggerKindDraft === 'broadcast' ? { message: baseName, once: true } : {}),
        };
        tm.triggers = [...tm.triggers, newTrg];
        setSelectedTriggerId(newTrg.id);
        setRevision((r) => r + 1);
        commitTilemap();
        soundEngine.playSfx('coin');
      }
      draw();
    }
    if (stampStartRef.current) {
      const start = stampStartRef.current;
      stampStartRef.current = null;
      const { x, y } = toMapCoords(e.clientX, e.clientY);
      const tm = tilemapRef.current;
      const endCol = Math.max(0, Math.min(tm.cols - 1, Math.floor(x / TILE_SIZE)));
      const endRow = Math.max(0, Math.min(tm.rows - 1, Math.floor(y / TILE_SIZE)));
      const c0 = Math.min(start.col, endCol);
      const c1 = Math.max(start.col, endCol);
      const r0 = Math.min(start.row, endRow);
      const r1 = Math.max(start.row, endRow);
      const w = c1 - c0 + 1;
      const h = r1 - r0 + 1;
      const tiles: number[] = [];
      const fgTiles: number[] = [];
      const solid: number[] = [];
      for (let r = r0; r <= r1; r += 1) {
        for (let c = c0; c <= c1; c += 1) {
          const idx = r * tm.cols + c;
          tiles.push(tm.tiles[idx] ?? 0);
          fgTiles.push(tm.fgTiles[idx] ?? 0);
          solid.push(tm.solid[idx] ?? 0);
        }
      }
      setStampClip({ w, h, tiles, fgTiles, solid });
      soundEngine.playSfx('powerup');
      draw();
    }
    if (rectStartRef.current) {
      const start = rectStartRef.current;
      rectStartRef.current = null;
      const { x, y } = toMapCoords(e.clientX, e.clientY);
      const endCol = Math.floor(x / TILE_SIZE);
      const endRow = Math.floor(y / TILE_SIZE);
      const tm = tilemapRef.current;
      const c0 = Math.max(0, Math.min(start.col, endCol));
      const c1 = Math.min(tm.cols - 1, Math.max(start.col, endCol));
      const r0 = Math.max(0, Math.min(start.row, endRow));
      const r1 = Math.min(tm.rows - 1, Math.max(start.row, endRow));
      const arr = tileLayer === 'fg' ? tm.fgTiles : tm.tiles;
      const val = start.erase ? 0 : ensurePaletteIdx(tm, selectedTileKey);
      const zCode = start.erase ? 0 : tileZoneToCode(tileZone);
      for (let r = r0; r <= r1; r += 1) {
        for (let c = c0; c <= c1; c += 1) {
          const idx = r * tm.cols + c;
          if (start.erase || val > 0) arr[idx] = val;
          if (tileLayer === 'bg') tm.solid[idx] = zCode;
        }
      }
      if (autoTileEnabled && activeAutotileBlock) {
        applyAutotileAroundRegion(tm, tileLayer, activeAutotileBlock, c0, r0, c1, r1);
      }
      setRevision((r) => r + 1);
      draw();
      commitTilemap();
    }
    if (paintingStrokeRef.current) {
      paintingStrokeRef.current = null;
      lastPaintedCellRef.current = null;
      setRevision((r) => r + 1);
      commitTilemap();
    }
    if (e.currentTarget.style.cursor === 'grabbing') {
      e.currentTarget.style.cursor = 'grab';
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      stepZoom(e.deltaY < 0 ? 1 : -1);
      return;
    }
    if (canScrollViewport) return;
    const mapWorldW = tilemapRef.current.cols * TILE_SIZE;
    const mapWorldH = tilemapRef.current.rows * TILE_SIZE;
    if (mapWorldW <= viewDimsRef.current.w && mapWorldH <= viewDimsRef.current.h) return;
    const dx = e.shiftKey ? e.deltaY : e.deltaX;
    const dy = e.shiftKey ? 0 : e.deltaY;
    if (dx === 0 && dy === 0) return;
    syncCam(camRef.current.x + dx * 0.5, camRef.current.y + dy * 0.5);
  };

  const screenGridDims = getTilemapGridDims(stageWidth, stageHeight);
  const maxCamX = Math.max(0, tilemapDims.cols * TILE_SIZE - viewW);
  const maxCamY = Math.max(0, tilemapDims.rows * TILE_SIZE - viewH);
  const placedObjects = tilemapRef.current.objects;
  const selectedPlacedObj =
    revision >= 0 && selectedObjectId
      ? placedObjects.find((o) => o.id === selectedObjectId) ?? null
      : null;

  const zoneIcon = (id: TileZoneKind) => {
    switch (id) {
      case 'walk':
        return <Footprints size={9} />;
      case 'wall':
        return <Shield size={9} />;
      case 'water':
        return <Waves size={9} />;
      case 'hazard':
        return <AlertTriangle size={9} />;
      case 'platform':
        return <Layers size={9} />;
      case 'slope_up':
        return <MoveUpRight size={9} />;
      case 'slope_down':
        return <MoveDownRight size={9} />;
    }
  };

  return (
    <div
      onDragOver={(e) => {
        if (
          e.dataTransfer.types.includes(ASSET_DRAG_MIME) ||
          e.dataTransfer.types.includes(LIBRARY_ASSET_DRAG_MIME)
        ) {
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
          if (libPayload.source === 'library') {
            const { id: _ignoreId, updatedAtMs: _ignoreTs, ...draft } = libPayload.asset;
            onImportAndApplyLibraryAsset?.(draft);
            soundEngine.playSfx('powerup');
            return;
          }
        }
        const raw = e.dataTransfer.getData(ASSET_DRAG_MIME);
        if (!raw) return;
        e.preventDefault();
        try {
          const parsed = JSON.parse(raw) as { assetId?: string };
          if (!parsed.assetId) return;
          const dropped = (cartridge.assets ?? []).find((a) => a.id === parsed.assetId);
          if (!dropped) return;
          if (dropped.kind === 'tile') {
            const matched = tileBrushEntries.find((entry) => entry.asset.id === dropped.id);
            setSelectedTileKey(matched?.key ?? dropped.id);
            setTool('brush');
            soundEngine.playSfx('coin');
            return;
          }
          if (dropped.kind === 'sprite') {
            const { x, y } = toMapCoords(e.clientX, e.clientY);
            const tm = tilemapRef.current;
            const size = Math.max(4, Math.min(256, dropped.width ?? TILE_SIZE));
            const pos = snapObjectPosition(
              x,
              y,
              size,
              objectSnapGrid,
              tm.cols * TILE_SIZE,
              tm.rows * TILE_SIZE
            );
            const tag = defaultTagForSpriteName(dropped.name);
            const baseName =
              tag === 'player' || tag === 'goal' || tag === 'coin' ? tag : dropped.name;
            const newObj: SceneObjectPlacement = {
              id: `obj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              name: buildUniqueObjectName(baseName, tm.objects),
              assetId: dropped.id,
              x: pos.x,
              y: pos.y,
              size,
              ...(tag ? { tag } : {}),
            };
            if (tm.objects.length < MAX_SCENE_OBJECTS) {
              tm.objects = [...tm.objects, newObj];
              setSelectedObjectAssetId(dropped.id);
              setObjectTag(tag);
              setSelectedObjectId(newObj.id);
              setTool('object');
              setRevision((r) => r + 1);
              commitTilemap();
              soundEngine.playSfx('coin');
            }
          }
        } catch {
          // ignore malformed drag payload
        }
      }}
      className="flex h-full w-full flex-col overflow-hidden bg-[var(--craft-surface)] select-none"
    >
      {/* Top Map Editor Header Bar */}
      <div className="neu-bar flex h-[30px] shrink-0 items-center justify-between gap-2 border-b-2 px-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {resolvedScenes.length > 1 && (
            <select
              aria-label="Active Map Scene"
              value={currentSceneId}
              onChange={(e) => onActiveSceneChange?.(e.target.value)}
              className="neu-inset-sm h-[22px] max-w-[130px] px-1.5 font-pixel text-[8.5px] font-bold text-[var(--craft-text)] outline-none cursor-pointer"
            >
              {resolvedScenes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          <span className="font-mono-tech text-[9px] font-bold text-[var(--craft-text-muted)] tabular-nums whitespace-nowrap">
            {tilemapDims.cols}×{tilemapDims.rows} ({tilemapDims.cols * TILE_SIZE}×
            {tilemapDims.rows * TILE_SIZE})
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            title="Toggle 16×16 Tile Grid"
            className={`flex h-[22px] items-center gap-1 px-1.5 font-pixel text-[8.5px] font-bold cursor-pointer ${
              showGrid ? 'neu-btn-active' : 'neu-btn text-[var(--craft-text-muted)]'
            }`}
          >
            <Grid2x2 size={9} />
            <span>Grid</span>
          </button>
          <button
            type="button"
            onClick={() => setShowZones((v) => !v)}
            title="Toggle Collision Zone Overlays"
            className={`flex h-[22px] items-center gap-1 px-1.5 font-pixel text-[8.5px] font-bold cursor-pointer ${
              showZones ? 'neu-btn-active' : 'neu-btn text-[var(--craft-text-muted)]'
            }`}
          >
            <Shield size={9} />
            <span>Zones</span>
          </button>
          {(maxCamX > 0 || maxCamY > 0) && (
            <button
              type="button"
              onClick={() => setShowMinimap((v) => !v)}
              title="Toggle Interactive Minimap"
              className={`flex h-[22px] items-center gap-1 px-1.5 font-pixel text-[8.5px] font-bold cursor-pointer ${
                showMinimap ? 'neu-btn-active' : 'neu-btn text-[var(--craft-text-muted)]'
              }`}
            >
              <span>Map</span>
            </button>
          )}
          {onPlayFromHere && (
            <button
              type="button"
              onClick={() => {
                const selObj = tilemapRef.current.objects.find((o) => o.id === selectedObjectId);
                const px = selObj ? selObj.x : Math.round(camRef.current.x + viewW / 2);
                const py = selObj ? selObj.y : Math.round(camRef.current.y + viewH / 2);
                onPlayFromHere(currentSceneId, px, py);
              }}
              title="Playtest on Stage starting at current map position"
              className="flex h-[22px] items-center gap-1 rounded-[5px] bg-[var(--craft-success)] px-1.5 font-pixel text-[8.5px] font-bold text-white hover:brightness-110 cursor-pointer"
            >
              <Play size={9} />
              <span>Play Here</span>
            </button>
          )}
          {onOpenApp && (
            <button
              type="button"
              onClick={() => onOpenApp('craft-stage')}
              title="Open Live Stage Window"
              className="neu-btn flex h-[22px] items-center gap-1 px-1.5 font-pixel text-[8.5px] font-bold text-[var(--craft-text)] cursor-pointer"
            >
              <Monitor size={9} />
              <span>Stage</span>
            </button>
          )}
          <div className="flex items-center">
            <button
              type="button"
              disabled={mapZoom === 1 || (mapZoom === 'fit' && fitScale <= 1.08)}
              onClick={() => stepZoom(-1)}
              aria-label="Zoom Out"
              className="neu-btn flex h-[22px] w-[22px] items-center justify-center text-[var(--craft-text)] disabled:opacity-35 cursor-pointer"
            >
              <ZoomOut size={10} />
            </button>
            <button
              type="button"
              onClick={() => setMapZoom((z) => (z === 'fit' ? (Math.abs(fitScale - 1) > 0.15 ? 1 : 2) : 'fit'))}
              title={`Toggle Fit (${Math.round(fitScale * 100)}%) / 1×`}
              className="neu-btn h-[22px] min-w-[40px] px-1.5 font-pixel text-[9px] font-bold text-[var(--craft-text)] tabular-nums cursor-pointer"
            >
              {mapZoom === 'fit' ? 'FIT' : `${mapZoom}×`}
            </button>
            <button
              type="button"
              disabled={mapZoom === 6}
              onClick={() => stepZoom(1)}
              aria-label="Zoom In"
              className="neu-btn flex h-[22px] w-[22px] items-center justify-center text-[var(--craft-text)] disabled:opacity-35 cursor-pointer"
            >
              <ZoomIn size={10} />
            </button>
          </div>
        </div>
      </div>

      {/* Main Editable Map Canvas Area */}
      <div className="relative min-h-0 flex-1 overflow-hidden bg-[#090D16]">
        <div
          ref={zoomScrollRef}
          className={`craft-scroll flex h-full w-full ${
            canScrollViewport
              ? 'items-start justify-start overflow-auto'
              : 'items-center justify-center overflow-hidden'
          }`}
        >
          <div style={{ width: canvasDisplayW, height: canvasDisplayH }} className="relative shrink-0">
            <canvas
              ref={canvasRef}
              width={viewW}
              height={viewH}
              style={{ width: canvasDisplayW, height: canvasDisplayH }}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerLeave={() => {
                hoverPosRef.current.inside = false;
                draw();
              }}
              onWheel={handleWheel}
              className="pixelated block cursor-crosshair outline-none"
            />
          </div>
        </div>

        {showMinimap && (maxCamX > 0 || maxCamY > 0) && (
          <MapMinimap
            tilemap={tilemapRef.current}
            camX={cam.x}
            camY={cam.y}
            viewW={viewW}
            viewH={viewH}
            revision={revision}
            onJumpTo={(nx, ny) => syncCam(nx, ny)}
          />
        )}

        {dragAssetActive && (
          <div className="pointer-events-none absolute inset-2 z-20 flex items-center justify-center border-2 border-dashed border-[#66AAEE] bg-[#181324]/80">
            <div className="neu-window px-4 py-2 font-pixel text-[11px] font-bold text-[var(--craft-text)]">
              DROP TILE OR SPRITE ONTO MAP
            </div>
          </div>
        )}
      </div>

      {/* Bottom Map & Collision Workbench Tray */}
      <div className="neu-bar flex shrink-0 flex-col gap-1.5 border-t-2 px-2 py-1.5">
        {/* Row 1: Tool Mode, Tile/Sprite Palette Strip, Clear */}
        <div className="flex items-center gap-1.5">
          <div className="flex shrink-0 items-center">
            {(
              [
                { id: 'brush', label: 'Tiles', icon: <Paintbrush size={10} />, title: 'Paint 16×16 tile art + zone (Right-click erases)' },
                { id: 'rect', label: 'Rect', icon: <Square size={10} />, title: 'Drag rectangle fill (Right-click clears area)' },
                { id: 'fill', label: 'Fill', icon: <PaintBucket size={10} />, title: 'Flood fill connected area (Right-click erases)' },
                { id: 'stamp', label: 'Stamp', icon: <Copy size={10} />, title: 'Drag to copy tile region, click to paste (Right-click clears)' },
                { id: 'zone', label: 'Zones', icon: <Shield size={10} />, title: 'Paint collision zones without overwriting art' },
                { id: 'trigger', label: 'Trig', icon: <Flag size={10} />, title: 'Drag trigger zones: broadcast, checkpoint, camera lock' },
                { id: 'object', label: 'Objs', icon: <MapPin size={10} />, title: 'Place, drag & group sprites (Right-click removes)' },
                { id: 'eraser', label: 'Erase', icon: <Eraser size={10} />, title: 'Erase tiles, collision zones & objects' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setTool(btn.id)}
                title={btn.title}
                className={`flex h-7 items-center gap-1 px-1.5 font-pixel text-[8.5px] font-bold cursor-pointer ${
                  tool === btn.id ? 'neu-btn-active' : 'neu-btn text-[var(--craft-text)]'
                }`}
              >
                {btn.icon}
                <span>{btn.label}</span>
              </button>
            ))}
          </div>

          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={() => setTileLayer('bg')}
              title="Edit Background Tile Layer (solid collision + art behind player)"
              className={`h-7 px-1.5 font-pixel text-[8.5px] font-bold cursor-pointer ${
                tileLayer === 'bg' ? 'neu-btn-active' : 'neu-btn text-[var(--craft-text)]'
              }`}
            >
              BG
            </button>
            <button
              type="button"
              onClick={() => setTileLayer('fg')}
              title="Edit Foreground Tile Layer (drawn IN FRONT of player: pipes, pillars, grass)"
              className={`h-7 px-1.5 font-pixel text-[8.5px] font-bold cursor-pointer ${
                tileLayer === 'fg' ? 'neu-btn-active' : 'neu-btn text-[var(--craft-text)]'
              }`}
            >
              FG
            </button>
            <button
              type="button"
              onClick={() => setAutoTileEnabled((v) => !v)}
              title={
                activeAutotileBlock
                  ? 'Autotiling (4-bit cardinal mask N=1, E=2, S=4, W=8) — automatically connects edges & corners while painting or erasing'
                  : 'Autotiling needs a 16-tile sheet block (mask 0–15: N=1, E=2, S=4, W=8)'
              }
              className={`h-7 px-1.5 font-pixel text-[8.5px] font-bold cursor-pointer ${
                autoTileEnabled
                  ? activeAutotileBlock
                    ? 'neu-btn-active'
                    : 'neu-btn border-[var(--craft-accent-border)] text-[var(--craft-accent-ink)]'
                  : 'neu-btn text-[var(--craft-text)]'
              }`}
            >
              AUTO
            </button>
          </div>

          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={handleUndo}
              title="Undo (Ctrl+Z)"
              className="neu-btn flex h-7 w-7 items-center justify-center text-[var(--craft-text)] cursor-pointer"
            >
              <Undo2 size={11} />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              title="Redo (Ctrl+Y)"
              className="neu-btn flex h-7 w-7 items-center justify-center text-[var(--craft-text)] cursor-pointer"
            >
              <Redo2 size={11} />
            </button>
          </div>

          <div className="neu-inset-sm craft-scroll flex h-8 min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1.5">
            {tool === 'object' ? (
              spriteAssets.length === 0 ? (
                <button
                  type="button"
                  onClick={() => onOpenApp?.('craft-paint')}
                  className="px-1.5 py-0.5 font-pixel text-[8.5px] text-[var(--craft-accent-ink)] hover:underline cursor-pointer whitespace-nowrap"
                >
                  + PAINT SPRITE
                </button>
              ) : (
                spriteAssets.map((sprite) => {
                  const active = sprite.id === selectedObjectAssetId;
                  return (
                    <button
                      key={sprite.id}
                      type="button"
                      onClick={() => {
                        setSelectedObjectAssetId(sprite.id);
                        setObjectTag(defaultTagForSpriteName(sprite.name));
                        setSelectedObjectId(null);
                      }}
                      title={`Place ${sprite.name}`}
                      className={`flex h-6 shrink-0 items-center gap-1 border-[1.5px] px-1.5 cursor-pointer ${
                        active
                          ? 'border-[var(--craft-accent-border)] bg-[var(--craft-accent-soft)]'
                          : 'border-[var(--craft-ink-border)] bg-[var(--craft-inset-bg)] hover:border-[var(--craft-accent-border)]'
                      }`}
                    >
                      <TileSpritePreview asset={sprite} size={16} />
                      <span className="font-pixel text-[8px] font-bold text-[var(--craft-text)] whitespace-nowrap">
                        {sprite.name}
                      </span>
                    </button>
                  );
                })
              )
            ) : tileBrushEntries.length === 0 ? (
              <button
                type="button"
                onClick={() => onOpenApp?.('craft-paint')}
                className="px-1.5 py-0.5 font-pixel text-[8.5px] text-[var(--craft-accent-ink)] hover:underline cursor-pointer whitespace-nowrap"
              >
                + PAINT TILE SHEET
              </button>
            ) : (
              tileBrushEntries.map((entry) => {
                const active = entry.key === selectedTileKey && tool === 'brush';
                return (
                  <button
                    key={entry.key}
                    type="button"
                    onClick={() => {
                      setSelectedTileKey(entry.key);
                      setTool('brush');
                    }}
                    title={entry.label}
                    className={`flex h-6 w-6 shrink-0 items-center justify-center border-[1.5px] cursor-pointer ${
                      active
                        ? 'border-[var(--craft-accent-border)] bg-[var(--craft-accent-soft)]'
                        : 'border-[var(--craft-ink-border)] bg-[var(--craft-inset-bg)] hover:border-[var(--craft-accent-border)]'
                    }`}
                  >
                    <TileSpritePreview asset={entry.asset} tileIndex={entry.tileIndex} size={20} />
                  </button>
                );
              })
            )}
          </div>

          <button
            type="button"
            onClick={handleClearMap}
            title="Clear all tiles, collision zones & objects in this scene"
            aria-label="Clear Map"
            className="neu-btn flex h-7 shrink-0 items-center gap-1 px-2 font-pixel text-[8.5px] font-bold text-[var(--craft-danger)] cursor-pointer"
          >
            <Trash2 size={10} />
            <span>Clear</span>
          </button>
        </div>

        {/* Row 2: Zones or Object Controls + Map Size + Camera Pan */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {tool === 'object' ? (
            <div className="flex flex-wrap items-center gap-1">
              {selectedPlacedObj ? (
                <>
                  <span className="font-pixel text-[8px] font-bold text-[var(--craft-accent-ink)]">
                    NAME:
                  </span>
                  <input
                    type="text"
                    value={selectedPlacedObj.name}
                    onChange={(e) =>
                      updateObjectFields(selectedPlacedObj.id, { name: e.target.value })
                    }
                    aria-label="Selected object actor name"
                    className="neu-inset-sm h-[22px] w-20 px-1.5 font-mono-tech text-[10px] text-[var(--craft-text)] outline-none"
                  />
                  <span className="ml-0.5 font-pixel text-[8px] font-bold text-[var(--craft-text-muted)]">
                    GROUP:
                  </span>
                  <input
                    type="text"
                    value={selectedPlacedObj.tag ?? ''}
                    placeholder="none"
                    onChange={(e) =>
                      updateObjectFields(selectedPlacedObj.id, { tag: e.target.value })
                    }
                    aria-label="Selected object group tag"
                    className="neu-inset-sm h-[22px] w-16 px-1.5 font-mono-tech text-[10px] text-[var(--craft-text)] outline-none"
                  />
                  {typeof selectedPlacedObj.patrolToX === 'number' &&
                  typeof selectedPlacedObj.patrolToY === 'number' ? (
                    <div className="flex items-center gap-1">
                      <span className="ml-0.5 font-pixel text-[8px] font-bold text-emerald-700 dark:text-emerald-300">
                        PATROL SPD:
                      </span>
                      <input
                        type="number"
                        min={8}
                        max={400}
                        step={4}
                        value={selectedPlacedObj.patrolSpeed ?? 48}
                        onChange={(e) => {
                          const raw = Number(e.target.value);
                          if (Number.isFinite(raw)) {
                            updateObjectFields(selectedPlacedObj.id, {
                              patrolSpeed: Math.max(8, Math.min(400, Math.round(raw))),
                            });
                          }
                        }}
                        aria-label="Patrol speed in pixels per second"
                        className="neu-inset-sm h-[22px] w-12 px-1 font-mono-tech text-[10px] text-[var(--craft-text)] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateObjectFields(selectedPlacedObj.id, {
                            patrolToX: undefined,
                            patrolToY: undefined,
                            patrolSpeed: undefined,
                          })
                        }
                        title="Remove patrol path"
                        className="neu-btn h-[22px] px-1.5 font-pixel text-[8px] font-bold text-[var(--craft-text)] cursor-pointer"
                      >
                        No Path
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const maxW = tilemapDims.cols * TILE_SIZE;
                        const targetX = Math.min(maxW - 8, selectedPlacedObj.x + 64);
                        updateObjectFields(selectedPlacedObj.id, {
                          patrolToX: targetX,
                          patrolToY: selectedPlacedObj.y,
                          patrolSpeed: 48,
                        });
                      }}
                      title="Add draggable A→B patrol path (drag green B handle on map)"
                      className="flex h-[22px] items-center gap-1 rounded-[5px] border border-emerald-700/60 bg-emerald-500/15 px-1.5 font-pixel text-[8px] font-bold text-emerald-950 hover:bg-emerald-500/25 dark:border-emerald-400/50 dark:text-emerald-300 cursor-pointer"
                    >
                      + Patrol
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteObjectById(selectedPlacedObj.id)}
                    className="neu-btn flex h-[22px] items-center gap-1 px-1.5 font-pixel text-[8px] font-bold text-[var(--craft-danger)] cursor-pointer"
                  >
                    <Trash2 size={9} />
                    <span>Remove</span>
                  </button>
                </>
              ) : (
                <>
                  <span className="font-pixel text-[8px] font-bold text-[var(--craft-text-muted)]">
                    GROUP:
                  </span>
                  <input
                    type="text"
                    value={objectTag}
                    placeholder="tag"
                    onChange={(e) => setObjectTag(e.target.value.toLowerCase().slice(0, 24))}
                    aria-label="Group tag for newly placed objects"
                    className="neu-inset-sm h-[22px] w-16 px-1.5 font-mono-tech text-[10px] text-[var(--craft-text)] outline-none"
                  />
                  {(['player', 'coin', 'goal', 'enemy'] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setObjectTag(preset)}
                      className={`h-[22px] px-1.5 font-pixel text-[8px] font-bold cursor-pointer ${
                        objectTag === preset ? 'neu-btn-active' : 'neu-btn text-[var(--craft-text)]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </>
              )}
              <button
                type="button"
                onClick={() => setObjectSnapGrid((v) => !v)}
                className={`flex h-[22px] items-center gap-1 px-1.5 font-pixel text-[8px] font-bold cursor-pointer ${
                  objectSnapGrid ? 'neu-btn-active' : 'neu-btn text-[var(--craft-text-muted)]'
                }`}
              >
                <Grid2x2 size={9} />
                <span>Snap</span>
              </button>
              <span className="font-mono-tech text-[9px] text-[var(--craft-text-muted)] tabular-nums">
                {placedObjects.length} objs
              </span>
            </div>
          ) : tool === 'trigger' ? (
            <div className="flex flex-wrap items-center gap-1">
              <span className="font-pixel text-[8px] font-bold text-[var(--craft-text-muted)]">
                TRIG:
              </span>
              {(['broadcast', 'checkpoint', 'camera_lock'] as const).map((tk) => (
                <button
                  key={tk}
                  type="button"
                  onClick={() => setTriggerKindDraft(tk)}
                  className={`h-[22px] px-1.5 font-pixel text-[8px] font-bold cursor-pointer ${
                    triggerKindDraft === tk ? 'neu-btn-active' : 'neu-btn text-[var(--craft-text)]'
                  }`}
                >
                  {tk === 'camera_lock' ? 'CAM LOCK' : tk.toUpperCase()}
                </button>
              ))}
              {(() => {
                const sel = (tilemapRef.current.triggers ?? []).find((t) => t.id === selectedTriggerId);
                if (!sel) {
                  return (
                    <span className="ml-1 font-mono-tech text-[9px] text-[var(--craft-text-muted)]">
                      Drag rect to create ({(tilemapRef.current.triggers ?? []).length} zones)
                    </span>
                  );
                }
                const patchTrigger = (patch: Partial<SceneTriggerZone>) => {
                  const tm = tilemapRef.current;
                  tm.triggers = tm.triggers.map((t) => (t.id === sel.id ? { ...t, ...patch } : t));
                  setRevision((r) => r + 1);
                  commitTilemap();
                };
                return (
                  <>
                    <input
                      type="text"
                      maxLength={28}
                      value={sel.name}
                      onChange={(e) => patchTrigger({ name: e.target.value })}
                      className="neu-inset-sm h-[22px] w-24 px-1.5 font-mono-tech text-[9.5px] text-[var(--craft-text)]"
                    />
                    <select
                      value={sel.kind}
                      onChange={(e) => patchTrigger({ kind: e.target.value as SceneTriggerZoneKind })}
                      className="neu-inset-sm h-[22px] px-1 font-mono-tech text-[9px] text-[var(--craft-text)] cursor-pointer"
                    >
                      <option value="broadcast">Broadcast</option>
                      <option value="checkpoint">Checkpoint</option>
                      <option value="camera_lock">Camera Lock</option>
                    </select>
                    {sel.kind === 'broadcast' && (
                      <input
                        type="text"
                        maxLength={40}
                        placeholder="msg..."
                        value={sel.message ?? ''}
                        onChange={(e) => patchTrigger({ message: e.target.value })}
                        className="neu-inset-sm h-[22px] w-20 px-1.5 font-mono-tech text-[9px] text-[var(--craft-text)]"
                      />
                    )}
                    <label className="flex items-center gap-0.5 font-pixel text-[8px] text-[var(--craft-text-muted)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(sel.once)}
                        onChange={(e) => patchTrigger({ once: e.target.checked })}
                        className="accent-[var(--craft-accent)]"
                      />
                      <span>Once</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        pushUndoSnapshot();
                        const tm = tilemapRef.current;
                        tm.triggers = tm.triggers.filter((t) => t.id !== sel.id);
                        setSelectedTriggerId(null);
                        setRevision((r) => r + 1);
                        commitTilemap();
                      }}
                      title="Delete trigger zone"
                      className="neu-btn flex h-[22px] w-[22px] items-center justify-center text-[var(--craft-danger)] cursor-pointer"
                    >
                      <Trash2 size={10} />
                    </button>
                  </>
                );
              })()}
            </div>
          ) : tool === 'stamp' ? (
            <div className="flex flex-wrap items-center gap-1.5 font-mono-tech text-[9.5px] text-[var(--craft-text)]">
              <span className="font-pixel text-[8px] font-bold text-[var(--craft-text-muted)]">
                STAMP:
              </span>
              {stampClip ? (
                <>
                  <span className="text-cyan-300 font-bold">
                    {stampClip.w}×{stampClip.h} tiles ready — click to paste
                  </span>
                  <button
                    type="button"
                    onClick={() => setStampClip(null)}
                    className="neu-btn h-[22px] px-1.5 font-pixel text-[8px] font-bold cursor-pointer"
                  >
                    Clear Stamp
                  </button>
                </>
              ) : (
                <span className="text-[var(--craft-text-muted)]">
                  Drag a rectangle on the map to copy tiles + collision
                </span>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1">
              <span className="font-pixel text-[8px] font-bold text-[var(--craft-text-muted)]">
                ZONE:
              </span>
              {MAP_ZONE_META.map((z) => {
                const isSelected = tileZone === z.id;
                return (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => {
                      setTileZone(z.id);
                      if (tool === 'eraser' || (tileBrushEntries.length === 0 && tool === 'brush')) {
                        setTool('zone');
                      }
                    }}
                    title={z.title}
                    className={`flex h-[22px] items-center gap-1 px-1.5 font-pixel text-[8px] font-bold whitespace-nowrap cursor-pointer ${
                      isSelected ? z.activeClass : 'neu-btn text-[var(--craft-text)]'
                    }`}
                  >
                    {zoneIcon(z.id)}
                    <span>{z.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-0.5">
              <span className="mr-0.5 font-pixel text-[8px] font-bold text-[var(--craft-text-muted)]">
                MAP:
              </span>
              {[1, 2, 3, 4].map((mult) => {
                const targetCols = Math.min(MAX_TILEMAP_COLS, screenGridDims.cols * mult);
                const isActive = tilemapDims.cols === targetCols;
                return (
                  <button
                    key={mult}
                    type="button"
                    onClick={() => handleResizeTilemap(targetCols, tilemapDims.rows)}
                    title={`Set map width to ${mult}× screen (${targetCols} cols)`}
                    className={`h-[22px] px-1.5 font-pixel text-[8px] font-bold cursor-pointer ${
                      isActive ? 'neu-btn-active' : 'neu-btn text-[var(--craft-text)]'
                    }`}
                  >
                    {mult}×W
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => handleResizeTilemap(tilemapDims.cols, screenGridDims.rows)}
                className={`h-[22px] px-1.5 font-pixel text-[8px] font-bold cursor-pointer ${
                  tilemapDims.rows === screenGridDims.rows
                    ? 'neu-btn-active'
                    : 'neu-btn text-[var(--craft-text)]'
                }`}
              >
                1×H
              </button>
              <button
                type="button"
                onClick={() =>
                  handleResizeTilemap(
                    tilemapDims.cols,
                    Math.min(MAX_TILEMAP_ROWS, screenGridDims.rows * 2)
                  )
                }
                className={`h-[22px] px-1.5 font-pixel text-[8px] font-bold cursor-pointer ${
                  tilemapDims.rows === Math.min(MAX_TILEMAP_ROWS, screenGridDims.rows * 2)
                    ? 'neu-btn-active'
                    : 'neu-btn text-[var(--craft-text)]'
                }`}
              >
                2×H
              </button>
            </div>

            {(maxCamX > 0 || maxCamY > 0) && (
              <div className="flex items-center gap-0.5 border-l border-[var(--craft-divider)] pl-1.5">
                <button
                  type="button"
                  disabled={cam.x <= 0}
                  onClick={() => syncCam(camRef.current.x - 128, camRef.current.y)}
                  aria-label="Pan Map Left"
                  className="neu-btn flex h-[22px] w-[22px] items-center justify-center text-[var(--craft-text)] disabled:opacity-35 cursor-pointer"
                >
                  <ArrowLeft size={9} />
                </button>
                <button
                  type="button"
                  disabled={cam.x >= maxCamX}
                  onClick={() => syncCam(camRef.current.x + 128, camRef.current.y)}
                  aria-label="Pan Map Right"
                  className="neu-btn flex h-[22px] w-[22px] items-center justify-center text-[var(--craft-text)] disabled:opacity-35 cursor-pointer"
                >
                  <ArrowRight size={9} />
                </button>
                {maxCamY > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={cam.y <= 0}
                      onClick={() => syncCam(camRef.current.x, camRef.current.y - 96)}
                      aria-label="Pan Map Up"
                      className="neu-btn flex h-[22px] w-[22px] items-center justify-center text-[var(--craft-text)] disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp size={9} />
                    </button>
                    <button
                      type="button"
                      disabled={cam.y >= maxCamY}
                      onClick={() => syncCam(camRef.current.x, camRef.current.y + 96)}
                      aria-label="Pan Map Down"
                      className="neu-btn flex h-[22px] w-[22px] items-center justify-center text-[var(--craft-text)] disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown size={9} />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => syncCam(0, 0)}
                  aria-label="Reset Map View"
                  className="neu-btn flex h-[22px] w-[22px] items-center justify-center text-[var(--craft-text)] cursor-pointer"
                >
                  <Home size={9} />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
