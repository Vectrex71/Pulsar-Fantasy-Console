import React, { useEffect, useRef } from 'react';

interface WaveScopeCanvasProps {
  samples: Float32Array;
  selStart?: number;
  selEnd?: number;
  interactive?: boolean;
  height?: number;
  onChangeSelection?: (start: number, end: number) => void;
  title?: string;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function WaveScopeCanvas({
  samples,
  selStart = 0,
  selEnd = 1,
  interactive = false,
  height = 88,
  onChangeSelection,
  title,
}: WaveScopeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragModeRef = useRef<'start' | 'end' | 'sweep' | null>(null);
  const dragAnchorRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const styles = getComputedStyle(canvas);
    const bg = styles.getPropertyValue('--craft-bay-screen-bg').trim() || '#0f1826';
    const trace = styles.getPropertyValue('--craft-bay-screen-trace').trim() || '#38bdf8';
    const grid = styles.getPropertyValue('--craft-bay-screen-grid').trim() || '#38bdf8';
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle oscilloscope grid
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2 + 0.5);
    ctx.lineTo(w, h / 2 + 0.5);
    for (let i = 1; i < 4; i += 1) {
      const gx = Math.round((w * i) / 4) + 0.5;
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    const x0 = Math.round(selStart * w);
    const x1 = Math.round(selEnd * w);
    if (interactive && (selStart > 0.005 || selEnd < 0.995)) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      if (x0 > 0) ctx.fillRect(0, 0, x0, h);
      if (x1 < w) ctx.fillRect(x1, 0, w - x1, h);
    }

    if (samples.length > 0) {
      ctx.fillStyle = trace;
      const step = samples.length / w;
      for (let x = 0; x < w; x += 1) {
        const a = Math.floor(x * step);
        const b = Math.max(a + 1, Math.floor((x + 1) * step));
        let min = 1;
        let max = -1;
        for (let i = a; i < b && i < samples.length; i += 1) {
          const v = samples[i];
          if (v < min) min = v;
          if (v > max) max = v;
        }
        const yTop = Math.round(h / 2 - max * (h * 0.44));
        const yBot = Math.round(h / 2 - min * (h * 0.44));
        const inside = !interactive || (x >= x0 && x <= x1);
        ctx.globalAlpha = inside ? 1 : 0.35;
        ctx.fillRect(x, yTop, 1, Math.max(1, yBot - yTop));
      }
      ctx.globalAlpha = 1;
    }

    if (interactive) {
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(Math.max(0, x0 - 1), 0, 2, h);
      ctx.fillRect(Math.min(w - 2, x1 - 1), 0, 2, h);
    }
  }, [samples, selStart, selEnd, interactive]);

  const getRatio = (e: React.PointerEvent<HTMLCanvasElement>): number => {
    const rect = e.currentTarget.getBoundingClientRect();
    return clamp01((e.clientX - rect.left) / Math.max(1, rect.width));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive || !onChangeSelection) return;
    const r = getRatio(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (Math.abs(r - selStart) < 0.035) {
      dragModeRef.current = 'start';
    } else if (Math.abs(r - selEnd) < 0.035) {
      dragModeRef.current = 'end';
    } else {
      dragModeRef.current = 'sweep';
      dragAnchorRef.current = r;
      onChangeSelection(r, Math.min(1, r + 0.03));
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive || !onChangeSelection || !dragModeRef.current) return;
    const r = getRatio(e);
    if (dragModeRef.current === 'start') {
      onChangeSelection(Math.min(selEnd - 0.03, r), selEnd);
    } else if (dragModeRef.current === 'end') {
      onChangeSelection(selStart, Math.max(selStart + 0.03, r));
    } else {
      const a = dragAnchorRef.current;
      const lo = Math.min(a, r);
      const hi = Math.max(a, r);
      onChangeSelection(lo, Math.max(lo + 0.03, hi));
    }
  };

  const handlePointerUp = () => {
    dragModeRef.current = null;
  };

  return (
    <canvas
      ref={canvasRef}
      width={520}
      height={height}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      title={title}
      style={{ height: `${height}px` }}
      className={`block w-full rounded-[4px] border border-white/10 ${
        interactive ? 'cursor-ew-resize' : ''
      }`}
    />
  );
}
