import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  Code2,
  Copy,
  FileText,
  Flag,
  Grid3x3,
  Image as ImageIcon,
  Layers,
  Monitor,
  Paintbrush,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { EHB_PALETTE } from '../../lib/ehbPalette';
import { resolveProjectDiskCoverUrl } from '../../lib/diskCoverPreview';
import { deserializePaintLayers } from '../../lib/layerCodec';
import { CraftCartridgeIcon, resolveCartridgeVariant } from '../os/CraftCartridgeIcon';
import { CraftPcbSchematic } from './CraftPcbSchematic';
import {
  MAX_PARALLAX_LAYERS,
  MAX_PROJECT_SCENES,
  MAX_PROJECT_SCREENSHOTS,
  MAX_STAGE_H,
  MAX_STAGE_W,
  MIN_STAGE_H,
  MIN_STAGE_W,
  STAGE_RESOLUTION_PRESETS,
  clampStageResolution,
  formatStageAspectRatio,
  formatStageTileCount,
  resizeImageFileToDataUrl,
  type ProjectProperties,
  type ProjectScene,
} from '../../lib/projectProperties';
import { craftBlockRuntime } from '../../lib/blockRuntime';
import { blitBufferToImageData, compositeLayersToBuffer } from './paint/paintEngine';
import {
  CARTRIDGE_COLOR_OPTIONS,
  type CraftCartridge,
  type ProjectAsset,
  type SceneParallaxLayer,
  type SceneTilemap,
  type StageConfig,
} from '../../types/craft';

interface CraftProjectPropsAppProps {
  cartridge: CraftCartridge;
  projectProps: ProjectProperties;
  onChangeTitle: (title: string) => void;
  onChangeStageConfig: (patch: Partial<StageConfig>) => void;
  onUpdateProjectProps: (patch: Partial<ProjectProperties>) => void;
  onUpdateSceneTilemap?: (sceneId: string, tilemap: SceneTilemap | null) => void;
  onUpdateBlocklyWorkspaces?: (workspaces: Record<string, string>) => void;
  onCaptureStageScreenshot: () => void;
  onClearStage: () => void;
  onOpenStage: () => void;
  onOpenPaint?: () => void;
  onPaintCover?: () => void;
  onEditCoverAsset?: (asset: ProjectAsset) => void;
  onOpenBlocks?: () => void;
  onPublishToStore?: () => void;
  onNotify: (msg: string) => void;
}

type PropsTab = 'info' | 'stage' | 'scenes' | 'media';

function VisualAssetCoverCanvas({
  asset,
  maxWidth = 40,
  maxHeight = 40,
}: {
  asset: ProjectAsset;
  maxWidth?: number;
  maxHeight?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const w = asset.width ?? (asset.kind === 'backdrop' ? 640 : 16);
  const h = asset.height ?? (asset.kind === 'backdrop' ? 360 : 16);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const layers = deserializePaintLayers(asset.layers, w, h);
    const flat = compositeLayersToBuffer(layers, w, h);
    const img = ctx.createImageData(w, h);
    blitBufferToImageData(flat, img);
    ctx.putImageData(img, 0, 0);
  }, [asset, w, h]);

  return (
    <canvas
      ref={ref}
      style={{ maxWidth, maxHeight }}
      className="pixelated block h-auto w-auto object-contain shrink-0"
    />
  );
}

const QUICK_BG_INDICES = [0, 1, 8, 9, 10, 11, 16, 17, 18, 22, 31, 40];

export function CraftProjectPropsApp({
  cartridge,
  projectProps,
  onChangeTitle,
  onChangeStageConfig,
  onUpdateProjectProps,
  onUpdateSceneTilemap,
  onUpdateBlocklyWorkspaces,
  onCaptureStageScreenshot,
  onClearStage,
  onOpenStage,
  onOpenPaint,
  onPaintCover,
  onEditCoverAsset,
  onOpenBlocks,
  onPublishToStore,
  onNotify,
}: CraftProjectPropsAppProps) {
  const [activeTab, setActiveTab] = useState<PropsTab>('info');
  const [titleDraft, setTitleDraft] = useState<string>(cartridge.title);
  const [widthDraft, setWidthDraft] = useState<string>(String(projectProps.stageWidth));
  const [heightDraft, setHeightDraft] = useState<string>(String(projectProps.stageHeight));

  const coverFileRef = useRef<HTMLInputElement>(null);
  const screenshotFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTitleDraft((prev) => (prev.trim() === cartridge.title ? prev : cartridge.title));
  }, [cartridge.id, cartridge.title]);

  useEffect(() => {
    setWidthDraft(String(projectProps.stageWidth));
    setHeightDraft(String(projectProps.stageHeight));
  }, [projectProps.stageWidth, projectProps.stageHeight]);

  const backdropAssets = useMemo(
    () => (cartridge.assets ?? []).filter((a) => a.kind === 'backdrop'),
    [cartridge.assets]
  );

  const handleAddScene = (presetName?: string) => {
    if (projectProps.scenes.length >= MAX_PROJECT_SCENES) {
      onNotify(`Maximum ${MAX_PROJECT_SCENES} scenes reached.`);
      return;
    }
    const nextNum = projectProps.scenes.length + 1;
    const newScene: ProjectScene = {
      id: `scene_${Date.now().toString(36)}_${nextNum}`,
      name: presetName || `Scene ${nextNum}`,
      bgColorIndex: cartridge.stageConfig.bgColorIndex ?? 0,
    };
    onUpdateProjectProps({
      scenes: [...projectProps.scenes, newScene],
      activeSceneId: newScene.id,
    });
    onNotify(`Added "${newScene.name}".`);
  };

  const handleUpdateScene = (sceneId: string, patch: Partial<ProjectScene>) => {
    onUpdateProjectProps({
      scenes: projectProps.scenes.map((s) => (s.id === sceneId ? { ...s, ...patch } : s)),
    });
  };

  const handleMoveScene = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= projectProps.scenes.length) return;
    const next = [...projectProps.scenes];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onUpdateProjectProps({ scenes: next });
  };

  const handleDeleteScene = (sceneId: string) => {
    if (projectProps.scenes.length <= 1) return;
    const remaining = projectProps.scenes.filter((s) => s.id !== sceneId);
    const nextActive =
      projectProps.activeSceneId === sceneId ? remaining[0].id : projectProps.activeSceneId;
    const nextStart =
      projectProps.startSceneId === sceneId ? remaining[0].id : projectProps.startSceneId;
    onUpdateProjectProps({
      scenes: remaining,
      activeSceneId: nextActive,
      startSceneId: nextStart,
    });
  };

  const getSceneParallaxLayers = (scene: ProjectScene): SceneParallaxLayer[] => {
    if (scene.parallaxLayers && scene.parallaxLayers.length > 0) {
      return scene.parallaxLayers;
    }
    if (scene.backdropAssetId) {
      return [
        {
          assetId: scene.backdropAssetId,
          parallaxX: scene.parallaxX ?? 0,
          parallaxY: scene.parallaxY ?? 0,
        },
      ];
    }
    return [];
  };

  const commitSceneParallaxLayers = (sceneId: string, layers: SceneParallaxLayer[]) => {
    const trimmed = layers.slice(0, MAX_PARALLAX_LAYERS);
    const first = trimmed[0];
    handleUpdateScene(sceneId, {
      parallaxLayers: trimmed.length > 0 ? trimmed : undefined,
      backdropAssetId: first?.assetId || undefined,
      parallaxX: first ? first.parallaxX : 0,
      parallaxY: first ? first.parallaxY : 0,
    });
  };

  const handleDuplicateScene = (source: ProjectScene) => {
    if (projectProps.scenes.length >= MAX_PROJECT_SCENES) {
      onNotify(`Maximum ${MAX_PROJECT_SCENES} scenes reached.`);
      return;
    }
    const nextNum = projectProps.scenes.length + 1;
    const newId = `scene_${Date.now().toString(36)}_${nextNum}`;
    const clonedLayers = source.parallaxLayers
      ? source.parallaxLayers.map((l) => ({ ...l }))
      : undefined;
    const duplicated: ProjectScene = {
      ...source,
      id: newId,
      name: `${source.name.slice(0, 22)} Copy`,
      ...(clonedLayers ? { parallaxLayers: clonedLayers } : {}),
    };
    const idx = projectProps.scenes.findIndex((s) => s.id === source.id);
    const nextScenes = [...projectProps.scenes];
    nextScenes.splice(idx >= 0 ? idx + 1 : nextScenes.length, 0, duplicated);
    onUpdateProjectProps({
      scenes: nextScenes,
      activeSceneId: newId,
    });

    // Clone tilemap (including fgTilesRle and objects)
    const srcTilemap = cartridge.tilemaps?.[source.id];
    if (srcTilemap && onUpdateSceneTilemap) {
      onUpdateSceneTilemap(newId, {
        ...srcTilemap,
        palette: [...srcTilemap.palette],
        objects: (srcTilemap.objects ?? []).map((o, oIdx) => ({
          ...o,
          id: `${o.id}_c${oIdx}_${Date.now().toString(36).slice(-3)}`,
        })),
      });
    }

    // Clone Blockly workspace JSON from cartridge or localStorage
    const prefix = `pulsar_blockly_v2_${cartridge.id}__`;
    let srcJson: string | undefined = cartridge.blocklyWorkspaces?.[source.id];
    try {
      if (!srcJson) srcJson = window.localStorage.getItem(`${prefix}${source.id}`) ?? undefined;
      if (srcJson) {
        window.localStorage.setItem(`${prefix}${newId}`, srcJson);
      }
    } catch {
      // ignore storage errors
    }
    if (srcJson && onUpdateBlocklyWorkspaces) {
      onUpdateBlocklyWorkspaces({
        ...(cartridge.blocklyWorkspaces ?? {}),
        [newId]: srcJson,
      });
    }
    onNotify(`Duplicated "${source.name}" → "${duplicated.name}".`);
  };

  const visualCoverAssets = useMemo(
    () =>
      (cartridge.assets ?? []).filter(
        (a) => a.kind === 'sprite' || a.kind === 'tile' || a.kind === 'backdrop'
      ),
    [cartridge.assets]
  );

  const selectedCoverAsset = useMemo(
    () =>
      projectProps.iconSpriteAssetId
        ? visualCoverAssets.find((a) => a.id === projectProps.iconSpriteAssetId) ?? null
        : null,
    [projectProps.iconSpriteAssetId, visualCoverAssets]
  );

  const diskCoverUrl = useMemo(
    () =>
      resolveProjectDiskCoverUrl(
        cartridge,
        projectProps.iconDataUrl,
        projectProps.iconSpriteAssetId
      ),
    [cartridge, projectProps.iconDataUrl, projectProps.iconSpriteAssetId]
  );

  const commitCustomResolution = () => {
    const parsedW = Number(widthDraft);
    const parsedH = Number(heightDraft);
    const { stageWidth, stageHeight } = clampStageResolution(
      Number.isFinite(parsedW) ? parsedW : projectProps.stageWidth,
      Number.isFinite(parsedH) ? parsedH : projectProps.stageHeight
    );
    setWidthDraft(String(stageWidth));
    setHeightDraft(String(stageHeight));
    onUpdateProjectProps({ stageWidth, stageHeight });
  };

  const handleUploadCover = async (file: File) => {
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 192, 144, 'image/png');
      onUpdateProjectProps({ iconDataUrl: dataUrl, iconSpriteAssetId: undefined });
      onNotify('Disk cover updated.');
    } catch {
      onNotify('Could not load cover image.');
    }
  };

  const handleUploadScreenshot = async (file: File) => {
    if (projectProps.screenshots.length >= MAX_PROJECT_SCREENSHOTS) {
      onNotify(`Maximum ${MAX_PROJECT_SCREENSHOTS} screenshots reached.`);
      return;
    }
    try {
      const dataUrl = await resizeImageFileToDataUrl(
        file,
        MAX_STAGE_W,
        MAX_STAGE_H,
        'image/jpeg',
        0.86
      );
      const cleanLabel = file.name.replace(/\.[^.]+$/, '').slice(0, 32) || 'Screenshot';
      const next = [
        ...projectProps.screenshots,
        {
          id: `shot-${Date.now().toString(36)}`,
          dataUrl,
          label: cleanLabel,
          capturedAtMs: Date.now(),
        },
      ];
      onUpdateProjectProps({ screenshots: next });
      onNotify('Screenshot added to Project.');
    } catch {
      onNotify('Could not import screenshot.');
    }
  };

  const handleRemoveScreenshot = (id: string) => {
    onUpdateProjectProps({
      screenshots: projectProps.screenshots.filter((s) => s.id !== id),
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--craft-surface)] text-[var(--craft-text)]">
      {/* Classic Hardware Header Strip + Sub-Tabs */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b-2 border-[var(--craft-ink-border)] bg-[var(--craft-topbar)] px-3.5 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="flex shrink-0 items-center justify-center"
            title={
              selectedCoverAsset
                ? `Disk Cover: ${selectedCoverAsset.name}`
                : projectProps.iconDataUrl
                  ? 'Custom Uploaded Disk Cover'
                  : '3.5" Disk Cover'
            }
          >
            <CraftCartridgeIcon
              iconKey="stage"
              variant={resolveCartridgeVariant(
                cartridge.id,
                false,
                undefined,
                projectProps.cartridgeColor
              )}
              coverDataUrl={diskCoverUrl}
              size="sm"
            />
          </div>
          <div className="min-w-0">
            <div className="truncate font-pixel text-[12px] font-bold text-[var(--craft-text)]">
              {(cartridge.title || 'UNTITLED DISK').toUpperCase()}
            </div>
            <div className="font-pixel text-[9px] text-[var(--craft-text-muted)]">
              {projectProps.stageWidth}X{projectProps.stageHeight} · V{projectProps.version || '0.1.0'}
              {projectProps.scenes.length > 1 ? ` · ${projectProps.scenes.length} SCENES` : ''}
              {projectProps.coderName ? ` · BY ${projectProps.coderName.toUpperCase()}` : ''}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 shrink-0">
          {(
            [
              ['info', 'INFO', FileText],
              ['stage', 'DISPLAY', Monitor],
              ['scenes', `SCENES (${projectProps.scenes.length})`, Layers],
              ['media', 'COVER & SHOTS', ImageIcon],
            ] as const
          ).map(([tabId, label, Icon]) => {
            const active = activeTab === tabId;
            return (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                className={`flex h-[32px] items-center gap-1.5 px-2.5 font-pixel text-[10px] font-bold whitespace-nowrap cursor-pointer ${
                  active ? 'a64-btn-cobalt' : 'a64-btn'
                }`}
              >
                <Icon size={12} />
                <span>{label}</span>
              </button>
            );
          })}
          {onPublishToStore && (
            <button
              type="button"
              onClick={onPublishToStore}
              className="ml-1 flex h-[32px] items-center gap-1.5 rounded border-2 border-[#7C2D12] bg-[var(--craft-accent)] px-2.5 font-pixel text-[10px] font-bold text-white whitespace-nowrap shadow-[0_1px_0_rgba(255,255,255,0.28)_inset] hover:brightness-110 transition-all cursor-pointer"
              title="Open the Store publisher for this project"
            >
              <Upload size={12} />
              <span>PUBLISH TO STORE</span>
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Content Body */}
      <div className="craft-scroll min-h-0 flex-1 overflow-y-auto p-4">
        {/* Green-and-Gold PULSAR Hardware Mainboard PCB Schematic */}
        <div className="a64-panel mb-4 flex flex-col gap-2 p-3">
          <div className="a64-cobalt-bar flex items-center justify-between px-3 py-1">
            <span className="font-pixel text-[10px] font-bold tracking-wider">
              PULSAR HARDWARE CHIPSET &amp; PCB SCHEMATIC
            </span>
            <span className="font-tracker-mono text-[10px] font-bold text-[#D8E8FF]">
              MAX {MAX_STAGE_W}×{MAX_STAGE_H} · 64 COLORS
            </span>
          </div>
          <CraftPcbSchematic
            stageWidth={projectProps.stageWidth}
            stageHeight={projectProps.stageHeight}
            assetCount={(cartridge.assets ?? []).length}
            soundEnabled={true}
          />
        </div>

        {activeTab === 'info' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[var(--craft-text-muted)]">
                  Project Name
                </span>
                <input
                  type="text"
                  value={titleDraft}
                  maxLength={64}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setTitleDraft(nextVal);
                    const trimmed = nextVal.trim();
                    if (trimmed.length > 0) {
                      onChangeTitle(trimmed);
                    }
                  }}
                  onBlur={() => {
                    const trimmed = titleDraft.trim();
                    const finalTitle = trimmed || cartridge.title || 'Untitled Project';
                    setTitleDraft(finalTitle);
                    if (finalTitle !== cartridge.title) {
                      onChangeTitle(finalTitle);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="Untitled Project"
                  className="neu-inset-sm w-full px-3 py-2 text-xs font-semibold text-[var(--craft-text)] outline-none focus:ring-1 focus:ring-[var(--craft-accent)]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[var(--craft-text-muted)]">
                  Version
                </span>
                <input
                  type="text"
                  value={projectProps.version}
                  maxLength={24}
                  onChange={(e) => onUpdateProjectProps({ version: e.target.value })}
                  placeholder="0.1.0"
                  className="neu-inset-sm w-full px-3 py-2 font-mono-tech text-xs text-[var(--craft-text)] outline-none focus:ring-1 focus:ring-[var(--craft-accent)]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[var(--craft-text-muted)]">
                  Coder / Author
                </span>
                <input
                  type="text"
                  value={projectProps.coderName}
                  maxLength={64}
                  onChange={(e) => onUpdateProjectProps({ coderName: e.target.value })}
                  placeholder="Your handle or studio name"
                  className="neu-inset-sm w-full px-3 py-2 text-xs text-[var(--craft-text)] outline-none focus:ring-1 focus:ring-[var(--craft-accent)]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[var(--craft-text-muted)]">
                  Credits / Website
                </span>
                <input
                  type="text"
                  value={projectProps.credits}
                  maxLength={120}
                  onChange={(e) => onUpdateProjectProps({ credits: e.target.value })}
                  placeholder="Art, music credits or URL"
                  className="neu-inset-sm w-full px-3 py-2 text-xs text-[var(--craft-text)] outline-none focus:ring-1 focus:ring-[var(--craft-accent)]"
                />
              </label>
            </div>

            {/* 3.5" Disk Shell Color & Sticker Cover */}
            <div className="neu-inset-sm space-y-2 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[var(--craft-text)]">
                  3.5&quot; Disk Shell Color &amp; Cover
                </span>
                <span className="font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                  {CARTRIDGE_COLOR_OPTIONS.find(
                    (opt) =>
                      opt.id ===
                      resolveCartridgeVariant(
                        cartridge.id,
                        false,
                        undefined,
                        projectProps.cartridgeColor
                      )
                  )?.label ?? 'Custom'}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <CraftCartridgeIcon
                    iconKey="stage"
                    variant={resolveCartridgeVariant(
                      cartridge.id,
                      false,
                      undefined,
                      projectProps.cartridgeColor
                    )}
                    coverDataUrl={diskCoverUrl}
                    size="md"
                  />
                  <button
                    type="button"
                    onClick={() => setActiveTab('media')}
                    className="neu-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--craft-accent)] cursor-pointer"
                  >
                    <ImageIcon size={12} />
                    <span>{diskCoverUrl ? 'Edit Cover…' : 'Set Label Cover…'}</span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {CARTRIDGE_COLOR_OPTIONS.map((opt) => {
                    const activeVariant = resolveCartridgeVariant(
                      cartridge.id,
                      false,
                      undefined,
                      projectProps.cartridgeColor
                    );
                    const isSelected = activeVariant === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateProjectProps({ cartridgeColor: opt.id })}
                        title={opt.label}
                        aria-label={`Set disk color to ${opt.label}`}
                        style={{ backgroundColor: opt.swatch, borderColor: opt.border }}
                        className={`flex h-7 w-7 items-center justify-center rounded-md border-[1.5px] transition-transform cursor-pointer ${
                          isSelected
                            ? 'scale-110 ring-2 ring-[var(--craft-accent)] shadow-sm'
                            : 'opacity-85 hover:opacity-100 hover:scale-105'
                        }`}
                      >
                        {isSelected && <Check size={13} strokeWidth={3} className="text-white" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-[var(--craft-text-muted)]">
                Description
              </span>
              <textarea
                rows={4}
                value={projectProps.description}
                maxLength={600}
                onChange={(e) => onUpdateProjectProps({ description: e.target.value })}
                placeholder="Describe your game, controls, story, or release notes..."
                className="neu-inset-sm w-full resize-none px-3 py-2 text-xs leading-relaxed text-[var(--craft-text)] outline-none focus:ring-1 focus:ring-[var(--craft-accent)]"
              />
              <div className="text-right font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                {projectProps.description.length} / 600
              </div>
            </label>
          </div>
        )}

        {activeTab === 'stage' && (
          <div className="space-y-4">
            {/* Video Modes Section (Max 640×360) */}
            <div className="neu-inset-sm space-y-3 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-[var(--craft-text)]">16-Bit Hardware Video Mode</h3>
                  <p className="text-[11px] text-[var(--craft-text-muted)]">
                    Select an authentic PULSAR video mode or custom bounds (max {MAX_STAGE_W}×{MAX_STAGE_H} px).
                  </p>
                </div>
                <span className="rounded-md border border-[var(--craft-accent-border)] bg-[var(--craft-accent-soft)] px-2.5 py-0.5 font-tracker-mono text-[11px] font-bold text-[var(--craft-accent)] whitespace-nowrap">
                  MAX {MAX_STAGE_W}×{MAX_STAGE_H}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {STAGE_RESOLUTION_PRESETS.map((preset) => {
                  const active =
                    projectProps.stageWidth === preset.width &&
                    projectProps.stageHeight === preset.height;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onUpdateProjectProps({
                          stageWidth: preset.width,
                          stageHeight: preset.height,
                        })
                      }
                      className={`flex flex-col items-center justify-center gap-1 rounded-lg px-2 py-2.5 text-center transition-all cursor-pointer ${
                        active
                          ? 'neu-btn-active font-bold'
                          : 'neu-btn text-[var(--craft-text)]'
                      }`}
                    >
                      {preset.modeCode && (
                        <span className="font-tracker-mono text-[10px] font-bold tracking-wider opacity-80">
                          {preset.modeCode}
                        </span>
                      )}
                      <span className="font-tracker-mono text-[14px] font-bold tracking-tight">
                        {preset.label}
                      </span>
                      <span className="font-tracker-mono text-[10.5px] text-[var(--craft-text-muted)]">
                        {preset.tier}
                      </span>
                      <span className="font-tracker-mono text-[10px] text-[var(--craft-text-muted)] opacity-90">
                        {formatStageTileCount(
                          preset.width,
                          preset.height,
                          cartridge.spriteSize
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between font-tracker-mono text-[11px] text-[var(--craft-text-muted)]">
                <span>
                  Active Format: {formatStageAspectRatio(projectProps.stageWidth, projectProps.stageHeight)}
                </span>
                <span>
                  {formatStageTileCount(
                    projectProps.stageWidth,
                    projectProps.stageHeight,
                    cartridge.spriteSize
                  )}{' '}
                  ({cartridge.spriteSize}×{cartridge.spriteSize} px)
                </span>
              </div>

              <div className="flex flex-wrap items-end gap-2.5 pt-1">
                <label className="space-y-1">
                  <span className="block font-tracker-mono text-[11px] font-semibold text-[var(--craft-text-muted)]">
                    Width ({MIN_STAGE_W}–{MAX_STAGE_W})
                  </span>
                  <input
                    type="number"
                    min={MIN_STAGE_W}
                    max={MAX_STAGE_W}
                    value={widthDraft}
                    onChange={(e) => setWidthDraft(e.target.value)}
                    onBlur={commitCustomResolution}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitCustomResolution();
                    }}
                    className="neu-inset-sm w-28 px-2.5 py-1.5 font-tracker-mono text-[13px] font-semibold text-[var(--craft-text)] outline-none"
                  />
                </label>

                <span className="pb-2 font-tracker-mono text-[13px] font-bold text-[var(--craft-text-muted)]">
                  ×
                </span>

                <label className="space-y-1">
                  <span className="block font-tracker-mono text-[11px] font-semibold text-[var(--craft-text-muted)]">
                    Height ({MIN_STAGE_H}–{MAX_STAGE_H})
                  </span>
                  <input
                    type="number"
                    min={MIN_STAGE_H}
                    max={MAX_STAGE_H}
                    value={heightDraft}
                    onChange={(e) => setHeightDraft(e.target.value)}
                    onBlur={commitCustomResolution}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitCustomResolution();
                    }}
                    className="neu-inset-sm w-28 px-2.5 py-1.5 font-tracker-mono text-[13px] font-semibold text-[var(--craft-text)] outline-none"
                  />
                </label>

                <button
                  type="button"
                  onClick={commitCustomResolution}
                  className="neu-btn px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  Apply
                </button>
              </div>
            </div>

            {/* Stage Background Color (Moved out of Stage OSD) */}
            <div className="neu-inset-sm space-y-2.5 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--craft-text)]">
                  Default Background Color
                </span>
                <span className="font-tracker-mono text-[11px] text-[var(--craft-text-muted)]">
                  #{cartridge.stageConfig.bgColorIndex} ·{' '}
                  {EHB_PALETTE[cartridge.stageConfig.bgColorIndex]?.name ?? 'Color'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_BG_INDICES.map((idx) => {
                  const col = EHB_PALETTE[idx];
                  if (!col) return null;
                  const active = cartridge.stageConfig.bgColorIndex === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        onChangeStageConfig({ bgColorIndex: idx, copperEnabled: false })
                      }
                      style={{ backgroundColor: col.hex }}
                      title={`${col.name} (#${idx})`}
                      className={`h-6 w-6 rounded-md border transition-transform cursor-pointer ${
                        active
                          ? 'scale-110 border-white ring-2 ring-[var(--craft-accent)]'
                          : 'border-black/25 hover:scale-105'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Stage Overlay & Quick Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onUpdateProjectProps({ stageGrid: !projectProps.stageGrid })}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  projectProps.stageGrid ? 'neu-btn-active' : 'neu-btn'
                }`}
              >
                <Grid3x3 size={13} />
                <span>16px Tile Grid: {projectProps.stageGrid ? 'ON' : 'OFF'}</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearStage();
                    onNotify('Stage cleared.');
                  }}
                  className="neu-btn flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--craft-danger)] cursor-pointer"
                >
                  <Trash2 size={12} />
                  <span>Clear Stage</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenStage}
                  className="flex items-center gap-1.5 rounded-lg bg-[var(--craft-accent)] px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:opacity-95 cursor-pointer"
                >
                  <Play size={12} />
                  <span>Open Stage</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'scenes' && (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-[var(--craft-text)]">
                  Game Scenes ({projectProps.scenes.length}/{MAX_PROJECT_SCENES})
                </h3>
                <p className="text-[11px] text-[var(--craft-text-muted)]">
                  Each scene has its own Blockly script, background color, and optional backdrop.
                  Variables stay shared across scenes.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={projectProps.scenes.length >= MAX_PROJECT_SCENES}
                  onClick={() => handleAddScene()}
                  className="flex items-center gap-1 rounded-lg bg-[var(--craft-accent)] px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-xs hover:opacity-95 disabled:opacity-45 cursor-pointer"
                >
                  <Plus size={12} />
                  <span>Add Scene</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {projectProps.scenes.map((scene, idx) => {
                const isStart = projectProps.startSceneId === scene.id;
                const isActive = projectProps.activeSceneId === scene.id;
                const bgCol = EHB_PALETTE[scene.bgColorIndex] ?? EHB_PALETTE[0];
                return (
                  <div
                    key={scene.id}
                    className={`neu-inset-sm space-y-2.5 p-3 transition-all ${
                      isActive ? 'ring-1 ring-[var(--craft-accent)]' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="flex h-5 w-6 shrink-0 items-center justify-center rounded bg-black/15 font-mono-tech text-[10px] font-bold text-[var(--craft-text-muted)]">
                          #{idx + 1}
                        </span>
                        <input
                          type="text"
                          value={scene.name}
                          maxLength={28}
                          onChange={(e) =>
                            handleUpdateScene(scene.id, {
                              name: e.target.value,
                            })
                          }
                          onBlur={(e) => {
                            if (!e.target.value.trim()) {
                              handleUpdateScene(scene.id, { name: `Scene ${idx + 1}` });
                            }
                          }}
                          className="min-w-[120px] flex-1 rounded-md border border-[var(--craft-divider)] bg-[var(--craft-elevated)] px-2 py-1 text-xs font-semibold text-[var(--craft-text)] outline-none focus:border-[var(--craft-accent)]"
                        />
                        {isStart && (
                          <span className="inline-flex items-center gap-1 border border-[var(--craft-success)] bg-[var(--craft-success)]/15 px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-[var(--craft-success)]">
                            <Flag size={9} />
                            START
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {!isStart && (
                          <button
                            type="button"
                            onClick={() => onUpdateProjectProps({ startSceneId: scene.id })}
                            title="Set as Start Scene"
                            className="neu-btn px-2 py-1 text-[10px] font-semibold text-[var(--craft-text-muted)] hover:text-[var(--craft-success)] cursor-pointer"
                          >
                            Set Start
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateProjectProps({ activeSceneId: scene.id });
                            craftBlockRuntime.triggerSwitchScene(scene.id, 'none');
                            onOpenStage();
                          }}
                          title="Preview scene on Stage"
                          className="neu-btn flex items-center gap-1 px-2 py-1 text-[10px] font-semibold cursor-pointer"
                        >
                          <Play size={10} />
                          <span>Stage</span>
                        </button>
                        {onOpenBlocks && (
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateProjectProps({ activeSceneId: scene.id });
                              onOpenBlocks();
                            }}
                            title="Edit this scene in Blocks"
                            className="neu-btn flex items-center gap-1 px-2 py-1 text-[10px] font-semibold cursor-pointer"
                          >
                            <Code2 size={10} />
                            <span>Blocks</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={projectProps.scenes.length >= MAX_PROJECT_SCENES}
                          onClick={() => handleDuplicateScene(scene)}
                          title="Duplicate scene (config, map, FG layer & Blocks)"
                          className="neu-btn p-1 disabled:opacity-35 cursor-pointer"
                        >
                          <Copy size={11} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveScene(idx, -1)}
                          title="Move scene up"
                          className="neu-btn p-1 disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowUp size={11} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === projectProps.scenes.length - 1}
                          onClick={() => handleMoveScene(idx, 1)}
                          title="Move scene down"
                          className="neu-btn p-1 disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowDown size={11} />
                        </button>
                        {projectProps.scenes.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteScene(scene.id)}
                            title="Delete scene"
                            className="neu-btn p-1 text-[var(--craft-danger)] cursor-pointer"
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Per-Scene Background Color & Multi-Layer Parallax Backdrops */}
                    <div className="space-y-2 pt-0.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                            BG:
                          </span>
                          <span
                            className="h-4 w-4 rounded border border-black/30"
                            style={{ backgroundColor: bgCol.hex }}
                            title={bgCol.name}
                          />
                          <div className="flex flex-wrap items-center gap-1">
                            {QUICK_BG_INDICES.slice(0, 8).map((cIdx) => {
                              const col = EHB_PALETTE[cIdx];
                              if (!col) return null;
                              const active = scene.bgColorIndex === cIdx;
                              return (
                                <button
                                  key={cIdx}
                                  type="button"
                                  onClick={() =>
                                    handleUpdateScene(scene.id, { bgColorIndex: cIdx })
                                  }
                                  style={{ backgroundColor: col.hex }}
                                  title={col.name}
                                  className={`h-4 w-4 rounded border cursor-pointer transition-transform ${
                                    active
                                      ? 'scale-110 border-white ring-1 ring-[var(--craft-accent)]'
                                      : 'border-black/25 hover:scale-105'
                                  }`}
                                />
                              );
                            })}
                          </div>
                        </div>

                        {(() => {
                          const pLayers = getSceneParallaxLayers(scene);
                          return (
                            <button
                              type="button"
                              disabled={pLayers.length >= MAX_PARALLAX_LAYERS || backdropAssets.length === 0}
                              onClick={() => {
                                const defaultAsset = backdropAssets[0];
                                if (!defaultAsset) return;
                                const defaultSpeed = Math.min(100, pLayers.length * 25 + 15);
                                commitSceneParallaxLayers(scene.id, [
                                  ...pLayers,
                                  { assetId: defaultAsset.id, parallaxX: pLayers.length === 0 ? 0 : defaultSpeed, parallaxY: 0 },
                                ]);
                              }}
                              title={
                                backdropAssets.length === 0
                                  ? 'Create a Backdrop asset in Paint first'
                                  : `Add parallax backdrop layer (max ${MAX_PARALLAX_LAYERS})`
                              }
                              className="neu-btn inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold disabled:opacity-40 cursor-pointer"
                            >
                              <Plus size={10} />
                              <span>Parallax Layer ({pLayers.length}/{MAX_PARALLAX_LAYERS})</span>
                            </button>
                          );
                        })()}
                      </div>

                      {(() => {
                        const pLayers = getSceneParallaxLayers(scene);
                        if (pLayers.length === 0) {
                          return (
                            <div className="font-mono-tech text-[9.5px] text-[var(--craft-text-muted)]">
                              Solid background only. Add up to {MAX_PARALLAX_LAYERS} parallax backdrop layers (back → front).
                            </div>
                          );
                        }
                        return (
                          <div className="space-y-1.5 border-l-2 border-[var(--craft-divider)] pl-2.5">
                            {pLayers.map((layer, lIdx) => (
                              <div
                                key={`${scene.id}-pl-${lIdx}`}
                                className="flex flex-wrap items-center gap-2 text-[10px]"
                              >
                                <span className="w-6 font-mono-tech text-[9px] font-bold text-[var(--craft-text-muted)]">
                                  L{lIdx + 1}
                                </span>
                                <select
                                  value={layer.assetId}
                                  onChange={(e) => {
                                    const next = [...pLayers];
                                    next[lIdx] = { ...next[lIdx], assetId: e.target.value };
                                    commitSceneParallaxLayers(scene.id, next);
                                  }}
                                  className="min-w-[120px] rounded-md border border-[var(--craft-divider)] bg-[var(--craft-elevated)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--craft-text)] outline-none"
                                >
                                  {backdropAssets.map((b) => (
                                    <option key={b.id} value={b.id}>
                                      {b.name}
                                    </option>
                                  ))}
                                </select>
                                <label
                                  className="flex items-center gap-1"
                                  title="Horizontal parallax speed (% of camera scroll)"
                                >
                                  <span className="font-mono-tech text-[9.5px] text-[var(--craft-text-muted)]">
                                    X:
                                  </span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={200}
                                    step={5}
                                    value={layer.parallaxX}
                                    onChange={(e) => {
                                      const next = [...pLayers];
                                      next[lIdx] = {
                                        ...next[lIdx],
                                        parallaxX: Math.max(0, Math.min(200, Math.trunc(Number(e.target.value) || 0))),
                                      };
                                      commitSceneParallaxLayers(scene.id, next);
                                    }}
                                    className="w-12 rounded-md border border-[var(--craft-divider)] bg-[var(--craft-elevated)] px-1.5 py-0.5 font-mono-tech text-[10px] text-[var(--craft-text)] outline-none"
                                  />
                                  <span className="font-mono-tech text-[9px] text-[var(--craft-text-muted)]">%</span>
                                </label>
                                <label
                                  className="flex items-center gap-1"
                                  title="Vertical parallax speed (% of camera scroll)"
                                >
                                  <span className="font-mono-tech text-[9.5px] text-[var(--craft-text-muted)]">
                                    Y:
                                  </span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={200}
                                    step={5}
                                    value={layer.parallaxY}
                                    onChange={(e) => {
                                      const next = [...pLayers];
                                      next[lIdx] = {
                                        ...next[lIdx],
                                        parallaxY: Math.max(0, Math.min(200, Math.trunc(Number(e.target.value) || 0))),
                                      };
                                      commitSceneParallaxLayers(scene.id, next);
                                    }}
                                    className="w-12 rounded-md border border-[var(--craft-divider)] bg-[var(--craft-elevated)] px-1.5 py-0.5 font-mono-tech text-[10px] text-[var(--craft-text)] outline-none"
                                  />
                                  <span className="font-mono-tech text-[9px] text-[var(--craft-text-muted)]">%</span>
                                </label>
                                <div className="flex items-center gap-1 ml-auto">
                                  <button
                                    type="button"
                                    disabled={lIdx === 0}
                                    onClick={() => {
                                      const next = [...pLayers];
                                      const [mv] = next.splice(lIdx, 1);
                                      next.splice(lIdx - 1, 0, mv);
                                      commitSceneParallaxLayers(scene.id, next);
                                    }}
                                    title="Move layer back"
                                    className="neu-btn p-0.5 disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowUp size={10} />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={lIdx === pLayers.length - 1}
                                    onClick={() => {
                                      const next = [...pLayers];
                                      const [mv] = next.splice(lIdx, 1);
                                      next.splice(lIdx + 1, 0, mv);
                                      commitSceneParallaxLayers(scene.id, next);
                                    }}
                                    title="Move layer forward"
                                    className="neu-btn p-0.5 disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowDown size={10} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = pLayers.filter((_, i) => i !== lIdx);
                                      commitSceneParallaxLayers(scene.id, next);
                                    }}
                                    title="Remove parallax layer"
                                    className="neu-btn p-0.5 text-[var(--craft-danger)] cursor-pointer"
                                  >
                                    <Trash2 size={10} />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'media' && (
          <div className="space-y-4">
            {/* 3.5" Disk Label & Cover Section */}
            <div className="neu-inset-sm space-y-3 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-[var(--craft-text)]">
                    3.5&quot; Disk Cover Artwork
                  </h3>
                  <p className="text-[11px] text-[var(--craft-text-muted)]">
                    Assign a painted cover/asset or upload an image — 4:3 (48×36 px) fills the floppy sticker edge-to-edge with zero white borders.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {(onPaintCover || onOpenPaint || (selectedCoverAsset && onEditCoverAsset)) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedCoverAsset && onEditCoverAsset) {
                          onEditCoverAsset(selectedCoverAsset);
                        } else if (onPaintCover) {
                          onPaintCover();
                        } else {
                          onOpenPaint?.();
                        }
                      }}
                      className="neu-btn flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--craft-accent)] cursor-pointer"
                    >
                      <Paintbrush size={12} />
                      <span>
                        {selectedCoverAsset && onEditCoverAsset
                          ? 'Edit Cover in Paint'
                          : 'Paint Cover (48×36)'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => coverFileRef.current?.click()}
                    className="neu-btn flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                  >
                    <Upload size={12} />
                    <span>Upload Cover</span>
                  </button>
                  {(projectProps.iconDataUrl || projectProps.iconSpriteAssetId) && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateProjectProps({
                          iconDataUrl: undefined,
                          iconSpriteAssetId: undefined,
                        })
                      }
                      title="Clear Disk Cover (revert to default label)"
                      className="neu-btn flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-[var(--craft-text-muted)] cursor-pointer"
                    >
                      <RotateCcw size={12} />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-start gap-4">
                <CraftCartridgeIcon
                  iconKey="stage"
                  variant={resolveCartridgeVariant(
                    cartridge.id,
                    false,
                    undefined,
                    projectProps.cartridgeColor
                  )}
                  coverDataUrl={diskCoverUrl}
                  size="xl"
                />
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <div className="flex h-[76px] w-[102px] items-center justify-center overflow-hidden rounded-lg border border-[var(--craft-divider)] bg-[var(--craft-elevated)]">
                    {selectedCoverAsset ? (
                      <VisualAssetCoverCanvas
                        asset={selectedCoverAsset}
                        maxWidth={102}
                        maxHeight={76}
                      />
                    ) : projectProps.iconDataUrl ? (
                      <img
                        src={projectProps.iconDataUrl}
                        alt="Active disk cover"
                        className="pixelated h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-center text-[var(--craft-text-muted)]/60">
                        <ImageIcon size={20} />
                        <span className="font-mono-tech text-[8.5px] uppercase">No Cover</span>
                      </div>
                    )}
                  </div>
                  <span className="max-w-[102px] truncate font-mono-tech text-[9px] font-semibold text-[var(--craft-text-muted)]">
                    {selectedCoverAsset
                      ? selectedCoverAsset.name
                      : projectProps.iconDataUrl
                        ? 'Uploaded Cover'
                        : 'Default Label'}
                  </span>
                </div>

                <div className="min-w-[200px] flex-1 space-y-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--craft-text-muted)]">
                    Assign Cover from Assets ({visualCoverAssets.length})
                  </div>
                  {visualCoverAssets.length === 0 ? (
                    <p className="text-[11px] text-[var(--craft-text-muted)]">
                      No Sprites or Backdrops saved yet. Draw cover art in Paint and save it to Assets to select it here or directly in Assets.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {visualCoverAssets.map((asset) => {
                        const active = projectProps.iconSpriteAssetId === asset.id;
                        return (
                          <button
                            key={asset.id}
                            type="button"
                            onClick={() =>
                              onUpdateProjectProps({
                                iconSpriteAssetId: active ? undefined : asset.id,
                                iconDataUrl: undefined,
                              })
                            }
                            title={
                              active
                                ? `"${asset.name}" is active Disk Cover (click to clear)`
                                : `Set "${asset.name}" (${asset.kind}) as Disk Cover`
                            }
                            className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                              active ? 'neu-btn-active' : 'neu-btn'
                            }`}
                          >
                            <VisualAssetCoverCanvas
                              asset={asset}
                              maxWidth={22}
                              maxHeight={18}
                            />
                            <span className="max-w-[92px] truncate">{asset.name}</span>
                            <span className="font-mono-tech text-[8.5px] uppercase opacity-65">
                              {asset.kind === 'backdrop'
                                ? 'BG'
                                : asset.kind === 'tile'
                                  ? 'TIL'
                                  : 'SPR'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Screenshots Gallery Section */}
            <div className="neu-inset-sm space-y-3 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-[var(--craft-text)]">
                    Screenshots ({projectProps.screenshots.length}/{MAX_PROJECT_SCREENSHOTS})
                  </h3>
                  <p className="text-[11px] text-[var(--craft-text-muted)]">
                    Capture live frames from Stage or upload PNG/JPG screenshots.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={projectProps.screenshots.length >= MAX_PROJECT_SCREENSHOTS}
                    onClick={onCaptureStageScreenshot}
                    className="flex items-center gap-1.5 rounded-lg bg-[var(--craft-accent)] px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-xs hover:opacity-95 disabled:opacity-45 cursor-pointer"
                  >
                    <Camera size={12} />
                    <span>Capture Stage</span>
                  </button>
                  <button
                    type="button"
                    disabled={projectProps.screenshots.length >= MAX_PROJECT_SCREENSHOTS}
                    onClick={() => screenshotFileRef.current?.click()}
                    className="neu-btn flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold disabled:opacity-45 cursor-pointer"
                  >
                    <Upload size={12} />
                    <span>Add File</span>
                  </button>
                </div>
              </div>

              {projectProps.screenshots.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--craft-divider)] py-6 text-center">
                  <ImageIcon size={20} className="mb-1.5 text-[var(--craft-text-muted)]/60" />
                  <p className="text-[11px] font-medium text-[var(--craft-text-muted)]">
                    No screenshots yet. Click &ldquo;Capture Stage&rdquo; or upload an image.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {projectProps.screenshots.map((shot) => (
                    <div
                      key={shot.id}
                      className="group relative overflow-hidden rounded-lg border border-[var(--craft-divider)] bg-[#0E131D]"
                    >
                      <img
                        src={shot.dataUrl}
                        alt={shot.label}
                        className="pixelated aspect-[16/10] w-full object-contain bg-[#0E131D]"
                      />
                      <div className="flex items-center justify-between gap-1 bg-[var(--craft-elevated)] px-2 py-1">
                        <span className="truncate text-[10px] font-semibold text-[var(--craft-text)]">
                          {shot.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveScreenshot(shot.id)}
                          aria-label={`Remove ${shot.label}`}
                          className="rounded p-0.5 text-[var(--craft-text-muted)] hover:bg-rose-500/15 hover:text-[var(--craft-danger)] cursor-pointer"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Hidden File Inputs */}
      <input
        ref={coverFileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleUploadCover(file);
          e.target.value = '';
        }}
      />
      <input
        ref={screenshotFileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleUploadScreenshot(file);
          e.target.value = '';
        }}
      />
    </div>
  );
}
