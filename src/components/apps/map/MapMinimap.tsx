import React, { useEffect, useRef } from 'react';
import { TILE_SIZE, type DecodedSceneTilemap } from '../../../lib/tilemapCodec';

interface MapMinimapProps {
  tilemap: DecodedSceneTilemap;
  camX: number;
  camY: number;
  viewW: number;
  viewH: number;
  revision: number;
  onJumpTo: (worldX: number, worldY: number) => void;
}

const MAX_MINIMAP_W = 168;
const MAX_MINIMAP_H = 84;

export const MapMinimap: React.FC<MapMinimapProps> = ({
  tilemap,
  camX,
  camY,
  viewW,
  viewH,
  revision,
  onJumpTo,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  const worldW = Math.max(TILE_SIZE, tilemap.cols * TILE_SIZE);
  const worldH = Math.max(TILE_SIZE, tilemap.rows * TILE_SIZE);
  const scale = Math.min(MAX_MINIMAP_W / worldW, MAX_MINIMAP_H / worldH);
  const mapW = Math.max(48, Math.round(worldW * scale));
  const mapH = Math.max(24, Math.round(worldH * scale));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = mapW;
    canvas.height = mapH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#090D16';
    ctx.fillRect(0, 0, mapW, mapH);

    const cellW = Math.max(1, (TILE_SIZE / worldW) * mapW);
    const cellH = Math.max(1, (TILE_SIZE / worldH) * mapH);

    // Draw background tiles & solid zones
    for (let r = 0; r < tilemap.rows; r += 1) {
      for (let c = 0; c < tilemap.cols; c += 1) {
        const idx = r * tilemap.cols + c;
        const zone = tilemap.solid[idx] ?? 0;
        const t = tilemap.tiles[idx] ?? 0;
        const fg = tilemap.fgTiles[idx] ?? 0;
        if (zone === 0 && t === 0 && fg === 0) continue;
        if (zone === 1 || zone === 5 || zone === 6) {
          ctx.fillStyle = '#475569';
        } else if (zone === 2) {
          ctx.fillStyle = '#0284C7';
        } else if (zone === 3) {
          ctx.fillStyle = '#E11D48';
        } else if (zone === 4) {
          ctx.fillStyle = '#A16207';
        } else if (fg > 0) {
          ctx.fillStyle = '#14B8A6';
        } else {
          ctx.fillStyle = '#334155';
        }
        ctx.fillRect(c * cellW, r * cellH, Math.ceil(cellW), Math.ceil(cellH));
      }
    }

    // Draw trigger zones
    for (const trg of tilemap.triggers) {
      ctx.strokeStyle =
        trg.kind === 'camera_lock'
          ? '#F43F5E'
          : trg.kind === 'checkpoint'
            ? '#10B981'
            : '#F59E0B';
      ctx.lineWidth = 1;
      ctx.strokeRect(
        trg.x * scale + 0.5,
        trg.y * scale + 0.5,
        Math.max(2, trg.w * scale),
        Math.max(2, trg.h * scale)
      );
    }

    // Draw placed objects
    for (const obj of tilemap.objects) {
      const isPlayer = obj.tag === 'player' || obj.name.toLowerCase() === 'player';
      const isGoal = obj.tag === 'goal';
      ctx.fillStyle = isPlayer ? '#38BDF8' : isGoal ? '#FACC15' : '#C084FC';
      ctx.fillRect(obj.x * scale - 1, obj.y * scale - 1, isPlayer ? 3 : 2, isPlayer ? 3 : 2);
    }

    // Draw active viewport rectangle
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(
      camX * scale + 0.5,
      camY * scale + 0.5,
      Math.max(4, viewW * scale - 1),
      Math.max(4, viewH * scale - 1)
    );
  }, [tilemap, camX, camY, viewW, viewH, mapW, mapH, scale, worldW, worldH, revision]);

  const jumpFromPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    onJumpTo(nx * worldW - viewW / 2, ny * worldH - viewH / 2);
  };

  return (
    <div className="pointer-events-auto absolute right-2 bottom-2 z-20 flex flex-col gap-0.5 rounded-[5px] border border-white/25 bg-[#090D16]/90 p-1 shadow-lg">
      <div className="flex items-center justify-between px-0.5 font-pixel text-[7px] font-bold tracking-wide text-white/65">
        <span>MINIMAP</span>
        <span className="font-mono-tech text-[7px] tabular-nums">
          {Math.round(camX)}/{Math.round(camY)}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        style={{ width: mapW, height: mapH }}
        onPointerDown={(e) => {
          e.stopPropagation();
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          jumpFromPointer(e);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          e.stopPropagation();
          jumpFromPointer(e);
        }}
        onPointerUp={(e) => {
          draggingRef.current = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        className="block cursor-pointer border border-white/15"
      />
    </div>
  );
};
