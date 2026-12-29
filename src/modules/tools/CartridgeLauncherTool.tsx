import { useState } from 'react';
import { Layers, Loader2, Paintbrush, Play } from 'lucide-react';
import { hydrateStoreItemSnapshot } from '../../lib/githubStore';
import { soundEngine } from '../../lib/soundEngine';
import {
  CraftCartridgeIcon,
  resolveCartridgeVariant,
} from '../../components/os/CraftCartridgeIcon';
import type { StageConfig, StoreCartridgeSnapshot, StoreCatalogItem } from '../../types/craft';

export interface CartridgeLauncherToolProps {
  item: StoreCatalogItem;
  onLoadCartridgePreset: (title: string, pixels: number[], config: Partial<StageConfig>) => void;
  onLoadCartridgeSnapshot?: (snapshot: StoreCartridgeSnapshot, openInPaint?: boolean) => void;
}

export default function CartridgeLauncherTool({
  item,
  onLoadCartridgePreset,
  onLoadCartridgeSnapshot,
}: CartridgeLauncherToolProps) {
  const [loadingDisk, setLoadingDisk] = useState(false);
  const snap = item.cartridgeSnapshot;
  const backdropLayers = snap?.backdrop?.layers.length ?? 0;
  const spriteLayers = snap?.spriteLayers?.length ?? 0;
  const assetCount = snap?.assets?.length ?? 0;
  const sceneCount = snap?.projectConfig?.scenes.length ?? 1;
  const scriptCount = snap?.blocklyWorkspaces ? Object.keys(snap.blocklyWorkspaces).length : 0;
  const tilemapCount = snap?.tilemaps ? Object.keys(snap.tilemaps).length : 0;

  const handleLoad = async (openInPaint: boolean) => {
    const blankPixels = new Array<number>(256).fill(-1);
    const blankCfg: StageConfig = {
      bgColorIndex: 0,
      copperEnabled: false,
      spriteSpeed: 4,
      bounceEnabled: false,
      ehbShadows: false,
    };

    let resolvedSnap = snap;
    if (!resolvedSnap && item.diskUrl) {
      setLoadingDisk(true);
      try {
        const hydrated = await hydrateStoreItemSnapshot(item);
        resolvedSnap = hydrated.cartridgeSnapshot;
      } finally {
        setLoadingDisk(false);
      }
    }

    if (resolvedSnap && onLoadCartridgeSnapshot) {
      onLoadCartridgeSnapshot(resolvedSnap, openInPaint);
    } else if (onLoadCartridgeSnapshot) {
      onLoadCartridgeSnapshot(
        {
          title: item.title,
          spriteSize: 16,
          spritePixels: blankPixels,
          stageConfig: blankCfg,
        },
        openInPaint
      );
    } else {
      onLoadCartridgePreset(item.title, blankPixels, blankCfg);
    }
    soundEngine.playSfx('powerup');
  };

  return (
    <div className="flex h-full flex-col justify-between gap-3">
      <div className="neu-inset-sm flex items-start gap-4 p-4">
        <CraftCartridgeIcon
          iconKey={item.iconKey}
          variant={resolveCartridgeVariant(item.id, false, item.category, item.cartridgeColor)}
          coverDataUrl={item.diskCoverUrl}
          size="lg"
        />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-bold text-[var(--craft-text)]">{item.title}</p>
            <span className="font-tracker-mono shrink-0 text-[10.5px] font-semibold text-[var(--craft-accent)]">
              64 Colors · 60 Hz
            </span>
          </div>
          <p className="text-[11px] text-[var(--craft-text-muted)]">
            Created by {item.authorName} · {item.category} disk
          </p>
          <p className="pt-1 text-xs leading-relaxed text-[var(--craft-text-muted)]">
            {item.description}
          </p>
          {snap && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 pt-1 font-mono-tech text-[10px] text-[var(--craft-accent)]">
              <span className="inline-flex items-center gap-1 rounded border border-[var(--craft-divider)] bg-[var(--craft-elevated)] px-1.5 py-0.5">
                <Layers size={10} />
                <span>
                  Sprite {snap.spriteSize}×{snap.spriteSize}
                  {spriteLayers > 1 ? ` (${spriteLayers}L)` : ''}
                </span>
              </span>
              {snap.backdrop && backdropLayers > 0 && (
                <span className="inline-flex items-center gap-1 rounded border border-[var(--craft-divider)] bg-[var(--craft-elevated)] px-1.5 py-0.5">
                  <Layers size={10} />
                  <span>
                    Backdrop {snap.backdrop.width}×{snap.backdrop.height} ({backdropLayers}L)
                  </span>
                </span>
              )}
              {assetCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded border border-[var(--craft-divider)] bg-[var(--craft-elevated)] px-1.5 py-0.5">
                  <span>{assetCount} Assets</span>
                </span>
              )}
              {sceneCount > 1 && (
                <span className="inline-flex items-center gap-1 rounded border border-[var(--craft-divider)] bg-[var(--craft-elevated)] px-1.5 py-0.5">
                  <span>{sceneCount} Scenes</span>
                </span>
              )}
              {scriptCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded border border-[var(--craft-divider)] bg-[var(--craft-elevated)] px-1.5 py-0.5">
                  <span>{scriptCount} {scriptCount === 1 ? 'Script' : 'Scripts'}</span>
                </span>
              )}
              {tilemapCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded border border-[var(--craft-divider)] bg-[var(--craft-elevated)] px-1.5 py-0.5">
                  <span>{tilemapCount} {tilemapCount === 1 ? 'Tilemap' : 'Tilemaps'}</span>
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={loadingDisk}
          onClick={() => void handleLoad(false)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--craft-success)] py-2.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
        >
          {loadingDisk ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
          <span>{loadingDisk ? 'Loading Disk...' : 'Load & Play on Stage'}</span>
        </button>
        {item.category !== 'game' && (
          <button
            type="button"
            disabled={loadingDisk}
            onClick={() => void handleLoad(true)}
            className="neu-btn flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-[var(--craft-accent)] cursor-pointer disabled:opacity-60"
          >
            <Paintbrush size={12} />
            <span>Remix in Paint</span>
          </button>
        )}
      </div>
    </div>
  );
}
