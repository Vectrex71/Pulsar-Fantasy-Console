import { useEffect, useMemo, useState } from 'react';
import { Download, Play } from 'lucide-react';
import { serializeCartridgeV1 } from '../../os/cartridgeFormat';
import { buildStandaloneWebAppHtml } from '../../os/pwaExporter';
import { DEFAULT_STAGE_H, DEFAULT_STAGE_W } from '../../lib/projectProperties';
import {
  VICO_AUDIO_CHANNELS,
  VICO_CHIP_RAM_BYTES,
  VICO_MAX_COLORS,
  type CraftCartridge,
} from '../../types/craft';

interface CraftMonitorAppProps {
  cartridge: CraftCartridge;
  copperStops: number[];
  fps: number;
  stageRunning: boolean;
  authorName?: string;
  onOpenStage: () => void;
  onExportCartridge: () => void;
  onExportCartridgeZip: () => void;
  onExportOfflinePwaZip: () => void;
}

interface ChromeMemoryInfo {
  usedJSHeapSize: number;
  jsHeapSizeLimit: number;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function CraftMonitorApp({
  cartridge,
  copperStops,
  fps,
  stageRunning,
  authorName,
  onOpenStage,
  onExportCartridge,
  onExportCartridgeZip,
  onExportOfflinePwaZip,
}: CraftMonitorAppProps) {
  const [fpsHistory, setFpsHistory] = useState<number[]>(() => Array(24).fill(stageRunning ? fps : 0));
  const [heapMb, setHeapMb] = useState<{ used: number; limit: number } | null>(null);

  // Append live FPS samples (fires at ~1 Hz from hardwareClock, zero 60Hz React churn)
  useEffect(() => {
    const sample = stageRunning ? Math.min(60, Math.max(0, fps)) : 0;
    setFpsHistory((prev) => [...prev.slice(1), sample]);
  }, [fps, stageRunning]);

  // Sample optional Chromium JS Heap every 2 seconds while Monitor is open
  useEffect(() => {
    const readHeap = () => {
      const perf = performance as Performance & { memory?: ChromeMemoryInfo };
      if (perf.memory) {
        setHeapMb({
          used: Math.round(perf.memory.usedJSHeapSize / (1024 * 1024)),
          limit: Math.round(perf.memory.jsHeapSizeLimit / (1024 * 1024)),
        });
      }
    };
    readHeap();
    const timer = window.setInterval(readHeap, 2000);
    return () => window.clearInterval(timer);
  }, []);

  // Recompute real cartridge metrics only when cartridge or copperStops change (never per frame)
  const metrics = useMemo(() => {
    const v1 = serializeCartridgeV1(cartridge, copperStops, authorName);
    const encoder = new TextEncoder();
    const craftJsonBytes = encoder.encode(JSON.stringify(v1)).length;
    const htmlString = buildStandaloneWebAppHtml(cartridge, copperStops, authorName, {
      pwaBundleMode: false,
    });
    const standaloneHtmlBytes = encoder.encode(htmlString).length;

    let solidPixels = 0;
    const colorSet = new Set<number>();
    for (const px of cartridge.spritePixels) {
      if (px >= 0) {
        solidPixels += 1;
        colorSet.add(px);
      }
    }

    const totalPixels = cartridge.spriteSize * cartridge.spriteSize;
    const rleTokens = v1.sprite.rle.split(',').filter(Boolean).length;
    const compressionPct = Math.max(
      0,
      Math.round((1 - rleTokens / Math.max(1, totalPixels)) * 100)
    );

    const stageW = cartridge.projectConfig?.stageWidth ?? DEFAULT_STAGE_W;
    const stageH = cartridge.projectConfig?.stageHeight ?? DEFAULT_STAGE_H;

    // VICO 64 Amiga-inspired 512 KB Chip RAM hardware model (EHB-64 indexed = 1 byte/px)
    const framebufferBytes = stageW * stageH;
    const spriteBufferBytes =
      totalPixels + (cartridge.stageConfig.ehbShadows ? totalPixels : 0);

    let assetRamBytes = 0;
    for (const a of cartridge.assets ?? []) {
      if (a.kind === 'sprite' || a.kind === 'tile') {
        const aw = Math.max(4, a.width ?? 16);
        const ah = Math.max(4, a.height ?? 16);
        const frameCount = a.kind === 'sprite' ? Math.max(1, a.frames?.length ?? 1) : 1;
        assetRamBytes += aw * ah * frameCount;
      } else if (a.kind === 'backdrop') {
        const aw = Math.max(2, a.width ?? stageW);
        const ah = Math.max(2, a.height ?? stageH);
        assetRamBytes += aw * ah;
      } else if (a.kind === 'sample') {
        assetRamBytes += Math.round(((a.sampleDurationMs ?? 250) / 1000) * 8000);
      } else if (a.kind === 'music') {
        assetRamBytes += (a.patternRows?.length ?? 16) * 16 + 128;
      } else if (a.kind === 'sfx') {
        assetRamBytes += 128;
      } else {
        assetRamBytes += Math.max(
          128,
          (a.textBody?.length ?? a.fontText?.length ?? 16) * 2 + 64
        );
      }
    }

    const spriteAndAssetBytes = spriteBufferBytes + assetRamBytes;
    const copperTableBytes = copperStops.length * 16 + 112;
    const audioDmaBytes = 16 * 1024; // 16 KB 4-Ch Paula DMA + Channel-Stealing SFX
    const chipRamBytes =
      framebufferBytes + spriteAndAssetBytes + copperTableBytes + audioDmaBytes;
    const chipRamPct = Math.min(100, (chipRamBytes / VICO_CHIP_RAM_BYTES) * 100);
    const chipRamOver = chipRamBytes > VICO_CHIP_RAM_BYTES;

    // 64 KB classic retro cartridge storage budget bar
    const budgetLimitBytes = 64 * 1024;
    const budgetPct = Math.min(100, (craftJsonBytes / budgetLimitBytes) * 100);

    const activeObjects = 1 + 3; // Player sprite + 3 coins
    const activeLayers =
      1 + // Base stage BG
      1 + // 2D Sprite & Tiles
      (cartridge.stageConfig.copperEnabled ? 1 : 0) +
      (cartridge.stageConfig.ehbShadows ? 1 : 0);

    return {
      stageW,
      stageH,
      craftJsonBytes,
      standaloneHtmlBytes,
      solidPixels,
      totalPixels,
      uniqueColors: colorSet.size,
      rleTokens,
      compressionPct,
      framebufferBytes,
      spriteAndAssetBytes,
      audioDmaBytes,
      chipRamBytes,
      chipRamPct,
      chipRamOver,
      budgetPct,
      activeObjects,
      activeLayers,
    };
  }, [cartridge, copperStops, authorName]);

  const frameTimeMs = stageRunning && fps > 0 ? (1000 / fps).toFixed(2) : '—';

  return (
    <div className="mx-auto grid w-full max-w-[820px] grid-cols-[1.12fr_1fr] items-start gap-3 text-[var(--craft-text)]">
      {/* Left Column: Project Identity, Live FPS & Storage Footprint */}
      <div className="flex min-h-0 flex-col gap-2.5">
        {/* Project Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--craft-divider)] pb-1.5">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xs font-bold leading-tight">{cartridge.title}</h2>
            <p className="truncate whitespace-nowrap font-mono-tech text-[9.5px] text-[var(--craft-text-muted)]">
              {metrics.stageW}×{metrics.stageH} · EHB-{VICO_MAX_COLORS} · 512 KB
            </p>
          </div>
          {!stageRunning ? (
            <button
              type="button"
              onClick={onOpenStage}
              className="neu-btn flex shrink-0 items-center gap-1 px-2 py-1 text-[10px] font-semibold whitespace-nowrap text-[var(--craft-accent)] cursor-pointer"
            >
              <Play size={10} className="shrink-0" />
              <span>Open Stage</span>
            </button>
          ) : (
            <span className="shrink-0 whitespace-nowrap font-mono-tech text-[10px] font-semibold text-[var(--craft-success)]">
              Stage Live
            </span>
          )}
        </div>

        {/* Live FPS + 24-Sample Sparkline */}
        <div className="neu-inset-sm flex flex-col gap-1.5 p-2">
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono-tech text-xl font-bold tabular-nums leading-none text-[var(--craft-text)]">
                {stageRunning ? fps : '—'}
              </span>
              <span className="font-mono-tech text-[10px] font-semibold text-[var(--craft-text-muted)]">
                FPS
              </span>
            </div>
            <span className="whitespace-nowrap font-mono-tech text-[10px] tabular-nums text-[var(--craft-text-muted)]">
              {stageRunning ? `${frameTimeMs} ms / 16.67 ms` : 'Stage paused / closed'}
            </span>
          </div>

          <div
            className="flex h-7 items-end gap-[2px] pt-1"
            aria-label="Live frame rate history"
          >
            {fpsHistory.map((sample, i) => {
              const pct = Math.max(6, Math.round((sample / 60) * 100));
              const barColor =
                sample === 0
                  ? 'bg-[var(--craft-divider)]'
                  : sample >= 55
                    ? 'bg-[var(--craft-success)]'
                    : sample >= 40
                      ? 'bg-[var(--craft-warning)]'
                      : 'bg-[var(--craft-danger)]';
              return (
                <div
                  key={i}
                  style={{ height: `${pct}%` }}
                  className={`flex-1 transition-all duration-150 ${barColor}`}
                />
              );
            })}
          </div>
        </div>

        {/* File Size & 64 KB Retro Cartridge Budget */}
        <div className="neu-inset-sm flex flex-1 flex-col justify-between gap-1.5 p-2">
          <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-[var(--craft-text-muted)]">
            <span className="whitespace-nowrap">Disk Footprint</span>
            <span className="whitespace-nowrap font-mono-tech tabular-nums text-[var(--craft-text)]">
              {formatBytes(metrics.craftJsonBytes)} / 64 KB
            </span>
          </div>

          <div className="h-1.5 w-full overflow-hidden bg-[var(--craft-divider)]">
            <div
              style={{ width: `${Math.max(2, metrics.budgetPct)}%` }}
              className="h-full bg-[var(--craft-accent)]"
            />
          </div>

          <div className="space-y-1 pt-0.5 font-mono-tech text-[10px] tabular-nums">
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[var(--craft-text-muted)]">Disk .json</span>
              <span className="font-semibold">{formatBytes(metrics.craftJsonBytes)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[var(--craft-text-muted)]">WebApp .html</span>
              <span className="font-semibold">{formatBytes(metrics.standaloneHtmlBytes)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[var(--craft-text-muted)]">Sprite RLE</span>
              <span>{metrics.rleTokens} runs</span>
            </div>
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[var(--craft-text-muted)]">Compression</span>
              <span className="text-[var(--craft-success)]">-{metrics.compressionPct}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Memory Profile, Scene Objects & Hardware Layers */}
      <div className="flex min-h-0 flex-col gap-2.5">
        {/* 512 KB Amiga Chip RAM Footprint */}
        <div className="neu-inset-sm flex flex-col gap-1.5 p-2">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--craft-divider)] pb-1">
            <span className="whitespace-nowrap text-[10px] font-bold text-[var(--craft-text)]">Chip RAM (512 KB)</span>
            <span
              className={`whitespace-nowrap font-mono-tech text-[10px] font-bold tabular-nums ${
                metrics.chipRamOver
                  ? 'text-[var(--craft-danger)]'
                  : metrics.chipRamPct >= 85
                    ? 'text-[var(--craft-warning)]'
                    : 'text-[var(--craft-accent)]'
              }`}
            >
              {formatBytes(metrics.chipRamBytes)} / 512 KB
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden bg-[var(--craft-divider)]">
            <div
              style={{ width: `${Math.max(3, metrics.chipRamPct)}%` }}
              className={`h-full transition-all ${
                metrics.chipRamOver
                  ? 'bg-[var(--craft-danger)]'
                  : metrics.chipRamPct >= 85
                    ? 'bg-[var(--craft-warning)]'
                    : 'bg-[var(--craft-accent)]'
              }`}
            />
          </div>
          <div className="space-y-0.5 font-mono-tech text-[10px] tabular-nums">
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[var(--craft-text-muted)]">
                Framebuffer {metrics.stageW}×{metrics.stageH}
              </span>
              <span>{formatBytes(metrics.framebufferBytes)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[var(--craft-text-muted)]">Sprites &amp; Assets</span>
              <span>{formatBytes(metrics.spriteAndAssetBytes)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[var(--craft-text-muted)]">
                {VICO_AUDIO_CHANNELS}-Ch Audio + Steal DMA
              </span>
              <span>{formatBytes(metrics.audioDmaBytes)}</span>
            </div>
            {heapMb && (
              <div className="flex items-center justify-between gap-2 whitespace-nowrap border-t border-[var(--craft-divider)] pt-0.5">
                <span className="text-[var(--craft-text-muted)]">Host JS Heap</span>
                <span>
                  {heapMb.used} / {heapMb.limit} MB
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Project Assets & Scene Summary */}
        <div className="neu-inset-sm flex flex-1 flex-col justify-between p-2">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--craft-divider)] pb-1">
            <span className="whitespace-nowrap text-[10px] font-bold text-[var(--craft-text)]">Project Contents</span>
            <span className="whitespace-nowrap font-mono-tech text-[10px] tabular-nums text-[var(--craft-text-muted)]">
              {(cartridge.assets ?? []).length} assets
            </span>
          </div>

          <div className="space-y-1 pt-1 font-mono-tech text-[10px] tabular-nums">
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[var(--craft-text-muted)]">Active Sprite</span>
              <span>
                {metrics.solidPixels > 0
                  ? `${cartridge.spriteSize}×${cartridge.spriteSize} (${metrics.solidPixels} px)`
                  : 'Empty'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[var(--craft-text-muted)]">EHB Colors Used</span>
              <span>{metrics.uniqueColors} / 64</span>
            </div>
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[var(--craft-text-muted)]">Sprites / Tiles / BG</span>
              <span>
                {(cartridge.assets ?? []).filter((a) => a.kind === 'sprite').length} /{' '}
                {(cartridge.assets ?? []).filter((a) => a.kind === 'tile').length} /{' '}
                {(cartridge.assets ?? []).filter((a) => a.kind === 'backdrop').length}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[var(--craft-text-muted)]">Audio / Scripts</span>
              <span>
                {
                  (cartridge.assets ?? []).filter(
                    (a) => a.kind === 'sfx' || a.kind === 'music' || a.kind === 'sample'
                  ).length
                }{' '}
                /{' '}
                {(cartridge.assets ?? []).filter((a) => a.kind === 'code').length}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 whitespace-nowrap">
              <span className="text-[var(--craft-text-muted)]">Stage Backdrop</span>
              <span>
                {cartridge.backdrop
                  ? `${cartridge.backdrop.width}×${cartridge.backdrop.height}`
                  : 'None'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Export Actions — Full Width so every label + icon stays on one crisp line */}
      <div className="col-span-2 grid grid-cols-3 gap-2 pt-0.5">
        <button
          type="button"
          onClick={onExportCartridgeZip}
          title="Structured project ZIP with PNGs, WAVs, Text & JSON"
          className="neu-btn flex h-8 items-center justify-center gap-1.5 px-3 font-pixel text-[9px] font-bold whitespace-nowrap cursor-pointer"
        >
          <Download size={11} className="shrink-0" />
          <span>.zip</span>
        </button>
        <button
          type="button"
          onClick={onExportCartridge}
          className="neu-btn flex h-8 items-center justify-center gap-1.5 px-3 font-pixel text-[9px] font-bold whitespace-nowrap cursor-pointer"
        >
          <Download size={11} className="shrink-0" />
          <span>.json</span>
        </button>
        <button
          type="button"
          onClick={onExportOfflinePwaZip}
          className="a64-btn-cobalt flex h-8 items-center justify-center gap-1.5 px-3 font-pixel text-[9px] font-bold whitespace-nowrap cursor-pointer"
        >
          <Download size={11} className="shrink-0" />
          <span>Offline PWA</span>
        </button>
      </div>
    </div>
  );
}
