import { useEffect, useRef } from 'react';
import { TILE_SIZE } from '../../../lib/tilemapCodec';
import type { ProjectAsset } from '../../../types/craft';
import { renderLayersToCanvas } from '../stage/stageRuntimeUtils';

export function TileSpritePreview({
  asset,
  tileIndex = null,
  size = 24,
}: {
  asset: ProjectAsset;
  tileIndex?: number | null;
  size?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = asset.width ?? TILE_SIZE;
    const h = asset.height ?? TILE_SIZE;
    const frame = renderLayersToCanvas(asset.frames?.[0] ?? asset.layers, w, h);
    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    if (tileIndex !== null || (asset.kind === 'tile' && (w > TILE_SIZE || h > TILE_SIZE))) {
      const cols = Math.max(1, Math.floor(w / TILE_SIZE));
      const idx = Math.max(0, tileIndex ?? 0);
      const sx = (idx % cols) * TILE_SIZE;
      const sy = Math.floor(idx / cols) * TILE_SIZE;
      ctx.drawImage(frame, sx, sy, TILE_SIZE, TILE_SIZE, 0, 0, size, size);
    } else {
      ctx.drawImage(frame, 0, 0, size, size);
    }
  }, [asset, tileIndex, size]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className="pixelated block"
    />
  );
}
