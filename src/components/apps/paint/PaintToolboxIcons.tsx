import React from 'react';
import type { BuiltinBrushId } from './paintEngine';

/**
 * Crisp pixel-art vector icons tailored for equal 1:1 square toolbox cells.
 * Every SVG uses an integer square viewBox with shape-rendering="crispEdges".
 */

export function BrushIcon({ id, active }: { id: BuiltinBrushId; active: boolean }) {
  const fg = active ? '#FFFDF8' : 'var(--craft-text)';
  switch (id) {
    case 'dot-1':
      return (
        <svg viewBox="0 0 11 11" className="h-3 w-3" shapeRendering="crispEdges">
          <rect x="5" y="5" width="2" height="2" fill={fg} />
        </svg>
      );
    case 'round-3':
      return (
        <svg viewBox="0 0 11 11" className="h-3 w-3" shapeRendering="crispEdges">
          <rect x="4" y="2" width="3" height="7" fill={fg} />
          <rect x="2" y="4" width="7" height="3" fill={fg} />
        </svg>
      );
    case 'round-5':
      return (
        <svg viewBox="0 0 11 11" className="h-3 w-3" shapeRendering="crispEdges">
          <rect x="3" y="1" width="5" height="9" fill={fg} />
          <rect x="1" y="3" width="9" height="5" fill={fg} />
          <rect x="2" y="2" width="7" height="7" fill={fg} />
        </svg>
      );
    case 'round-7':
      return (
        <svg viewBox="0 0 13 13" className="h-3.5 w-3.5" shapeRendering="crispEdges">
          <rect x="4" y="1" width="5" height="11" fill={fg} />
          <rect x="1" y="4" width="11" height="5" fill={fg} />
          <rect x="2" y="2" width="9" height="9" fill={fg} />
        </svg>
      );
    case 'sq-7':
      return (
        <svg viewBox="0 0 13 13" className="h-3.5 w-3.5" shapeRendering="crispEdges">
          <rect x="2" y="2" width="9" height="9" fill={fg} />
        </svg>
      );
    case 'sq-5':
      return (
        <svg viewBox="0 0 13 13" className="h-3.5 w-3.5" shapeRendering="crispEdges">
          <rect x="3" y="3" width="7" height="7" fill={fg} />
        </svg>
      );
    case 'sq-3':
      return (
        <svg viewBox="0 0 13 13" className="h-3.5 w-3.5" shapeRendering="crispEdges">
          <rect x="4" y="4" width="5" height="5" fill={fg} />
        </svg>
      );
    case 'sq-2':
      return (
        <svg viewBox="0 0 13 13" className="h-3.5 w-3.5" shapeRendering="crispEdges">
          <rect x="5" y="5" width="3" height="3" fill={fg} />
        </svg>
      );
    case 'dither-3':
      return (
        <svg viewBox="0 0 13 11" className="h-3 w-3.5" shapeRendering="crispEdges">
          <rect x="6" y="2" width="2" height="2" fill={fg} />
          <rect x="3" y="6" width="2" height="2" fill={fg} />
          <rect x="9" y="6" width="2" height="2" fill={fg} />
        </svg>
      );
    case 'dither-5':
      return (
        <svg viewBox="0 0 15 11" className="h-3 w-4" shapeRendering="crispEdges">
          <rect x="7" y="1" width="2" height="2" fill={fg} />
          <rect x="3" y="4" width="2" height="2" fill={fg} />
          <rect x="7" y="4" width="2" height="2" fill={fg} />
          <rect x="11" y="4" width="2" height="2" fill={fg} />
          <rect x="7" y="7" width="2" height="2" fill={fg} />
        </svg>
      );
  }
}

export function DottedFreehandIcon({ active }: { active: boolean }) {
  const fg = active ? '#FFFDF8' : 'var(--craft-text)';
  return (
    <svg viewBox="0 0 16 16" className="h-[18px] w-[18px]" shapeRendering="crispEdges">
      <rect x="3" y="3" width="2" height="2" fill={fg} />
      <rect x="6" y="2" width="2" height="2" fill={fg} />
      <rect x="10" y="3" width="2" height="2" fill={fg} />
      <rect x="11" y="6" width="2" height="2" fill={fg} />
      <rect x="8" y="8" width="2" height="2" fill={fg} />
      <rect x="5" y="10" width="2" height="2" fill={fg} />
      <rect x="7" y="13" width="2" height="2" fill={fg} />
      <rect x="11" y="12" width="2" height="2" fill={fg} />
    </svg>
  );
}

export function FreehandIcon({ active }: { active: boolean }) {
  const fg = active ? '#FFFDF8' : 'var(--craft-text)';
  return (
    <svg viewBox="0 0 16 16" className="h-[18px] w-[18px]" shapeRendering="crispEdges">
      <path
        d="M2 6h2V4h4v1h2v3H8v2H6v3h4v-1h3v-2h1v3h-2v1H5v-4h2V8h2V6H5v1H2z"
        fill={fg}
      />
    </svg>
  );
}

export function LineToolIcon({ active }: { active: boolean }) {
  const fg = active ? '#FFFDF8' : 'var(--craft-text)';
  return (
    <svg viewBox="0 0 16 16" className="h-[18px] w-[18px]" shapeRendering="crispEdges">
      <rect x="3" y="12" width="2" height="2" fill={fg} />
      <rect x="5" y="10" width="2" height="2" fill={fg} />
      <rect x="7" y="8" width="2" height="2" fill={fg} />
      <rect x="9" y="6" width="2" height="2" fill={fg} />
      <rect x="11" y="4" width="2" height="2" fill={fg} />
    </svg>
  );
}

export function CurveToolIcon({ active }: { active: boolean }) {
  const fg = active ? '#FFFDF8' : 'var(--craft-text)';
  return (
    <svg viewBox="0 0 16 16" className="h-[18px] w-[18px]" shapeRendering="crispEdges">
      <rect x="2" y="3" width="5" height="2" fill={fg} />
      <rect x="7" y="4" width="3" height="2" fill={fg} />
      <rect x="9" y="6" width="2" height="2" fill={fg} />
      <rect x="11" y="8" width="2" height="3" fill={fg} />
      <rect x="12" y="11" width="2" height="3" fill={fg} />
    </svg>
  );
}

export function FillBucketIcon({ active }: { active: boolean }) {
  const fg = active ? '#FFFDF8' : 'var(--craft-text)';
  return (
    <svg viewBox="0 0 16 16" className="h-[18px] w-[18px]" shapeRendering="crispEdges">
      <rect x="2" y="8" width="2" height="5" fill={fg} />
      <rect x="4" y="6" width="2" height="2" fill={fg} />
      <rect x="6" y="4" width="4" height="2" fill={fg} />
      <rect x="8" y="3" width="2" height="1" fill={fg} />
      <rect x="10" y="6" width="2" height="2" fill={fg} />
      <rect x="12" y="8" width="2" height="3" fill={fg} />
      <rect x="10" y="11" width="2" height="2" fill={fg} />
      <rect x="6" y="12" width="4" height="2" fill={fg} />
      <rect x="5" y="10" width="2" height="2" fill={fg} />
      <rect x="7" y="7" width="3" height="2" fill={fg} />
    </svg>
  );
}

export function AirbrushIcon({ active }: { active: boolean }) {
  const fg = active ? '#FFFDF8' : 'var(--craft-text)';
  return (
    <svg viewBox="0 0 16 16" className="h-[18px] w-[18px]" shapeRendering="crispEdges">
      <rect x="2" y="4" width="2" height="1" fill={fg} />
      <rect x="5" y="2" width="1" height="2" fill={fg} />
      <rect x="4" y="6" width="2" height="1" fill={fg} />
      <rect x="7" y="4" width="1" height="2" fill={fg} />
      <rect x="3" y="8" width="1" height="1" fill={fg} />
      <rect x="10" y="4" width="3" height="2" fill={fg} />
      <rect x="9" y="6" width="5" height="8" fill={fg} />
      <rect x="10" y="7" width="3" height="6" fill={active ? 'var(--craft-accent)' : 'var(--craft-elevated)'} />
      <rect x="10" y="9" width="3" height="1" fill={fg} />
      <rect x="11" y="11" width="2" height="1" fill={fg} />
    </svg>
  );
}

export function SplitShapeCell({
  kind,
  hollowActive,
  filledActive,
  onSelectHollow,
  onSelectFilled,
  titleHollow,
  titleFilled,
}: {
  kind: 'rect' | 'circle' | 'ellipse' | 'poly';
  hollowActive: boolean;
  filledActive: boolean;
  onSelectHollow: () => void;
  onSelectFilled: () => void;
  titleHollow: string;
  titleFilled: string;
}) {
  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    if (rx + ry < 1) {
      onSelectHollow();
    } else {
      onSelectFilled();
    }
  };

  const fgTop = hollowActive ? '#ffffff' : 'var(--craft-text)';
  const fgBot = filledActive ? '#ffffff' : 'var(--craft-text)';
  const bgTop = hollowActive ? 'var(--craft-accent)' : 'var(--craft-elevated)';
  const bgBot = filledActive ? 'var(--craft-accent)' : 'var(--craft-elevated)';

  return (
    <button
      type="button"
      onClick={handleClick}
      title={`${titleHollow} (top-left) / ${titleFilled} (bottom-right)`}
      className="relative aspect-square w-full overflow-hidden border border-[var(--craft-ink-border)] p-0 cursor-pointer focus:outline-none"
    >
      <svg
        viewBox="0 0 32 32"
        preserveAspectRatio="none"
        className="block h-full w-full"
        shapeRendering="crispEdges"
      >
        <polygon points="0,0 32,0 0,32" fill={bgTop} />
        <polygon points="32,0 32,32 0,32" fill={bgBot} />

        {kind === 'rect' && (
          <>
            <path d="M6 6h18v2H8v16H6V6z" fill={fgTop} />
            <polygon points="24,8 24,25 8,25" fill={fgBot} />
          </>
        )}

        {kind === 'circle' && (
          <>
            <path
              d="M11 5h9v2h-9V5zM8 7h3v2H8V7zM6 9h2v4H6V9zm-1 4h2v6H5v-6zm1 6h2v3H6v-3z"
              fill={fgTop}
            />
            <polygon points="24,8 26,13 25,21 20,26 12,26 8,23" fill={fgBot} />
          </>
        )}

        {kind === 'ellipse' && (
          <>
            <path
              d="M10 9h12v2H10V9zM6 11h4v2H6v-2zm-2 2h2v6H4v-6zm2 6h4v2H6v-2z"
              fill={fgTop}
            />
            <polygon points="24,11 28,15 26,20 20,23 10,23 8,21" fill={fgBot} />
          </>
        )}

        {kind === 'poly' && (
          <>
            <path
              d="M14 5h2v2h-2V5zm-2 2h2v2h-2V7zm-2 2h2v2h-2V9zm-2 2h2v6H8v-6zm2 6h2v2h-2v-2zm6-10h2v2h-2V7zm2 2h2v2h-2V9z"
              fill={fgTop}
            />
            <polygon points="23,11 26,16 17,26 10,19" fill={fgBot} />
          </>
        )}

        <line
          x1="3"
          y1="29"
          x2="29"
          y2="3"
          stroke={hollowActive || filledActive ? '#ffffff' : 'var(--craft-bevel-lo)'}
          strokeWidth="1.5"
        />
      </svg>
    </button>
  );
}

export function BrushGrabIcon({ active }: { active: boolean }) {
  const fg = active ? '#FFFDF8' : 'var(--craft-text)';
  return (
    <svg viewBox="0 0 16 16" className="h-[18px] w-[18px]" shapeRendering="crispEdges">
      <path d="M2 2h4v2H4v2H2V2z" fill={fg} />
      <path d="M10 2h4v4h-2V4h-2V2z" fill={fg} />
      <path d="M2 10h2v2h2v2H2v-4z" fill={fg} />
      <path d="M12 10h2v4h-4v-2h2v-2z" fill={fg} />
    </svg>
  );
}

export function TextToolIcon({ active }: { active: boolean }) {
  const fg = active ? '#FFFDF8' : 'var(--craft-text)';
  return (
    <svg viewBox="0 0 16 16" className="h-[18px] w-[18px]" shapeRendering="crispEdges">
      <path d="M5 3h6v2h2v8h-3v-3H6v3H3V5h2V3zm1 2v3h4V5H6z" fill={fg} />
    </svg>
  );
}

export function GridToggleIcon({ active }: { active: boolean }) {
  const fg = active ? '#FFFDF8' : 'var(--craft-text)';
  return (
    <svg viewBox="0 0 16 16" className="h-[18px] w-[18px]" shapeRendering="crispEdges">
      <rect x="2" y="2" width="12" height="2" fill={fg} />
      <rect x="2" y="7" width="12" height="2" fill={fg} />
      <rect x="2" y="12" width="12" height="2" fill={fg} />
      <rect x="2" y="2" width="2" height="12" fill={fg} />
      <rect x="7" y="2" width="2" height="12" fill={fg} />
      <rect x="12" y="2" width="2" height="12" fill={fg} />
    </svg>
  );
}

export function SymmetryIcon({ active }: { active: boolean }) {
  const fg = active ? '#FFFDF8' : 'var(--craft-text)';
  return (
    <svg viewBox="0 0 16 16" className="h-[18px] w-[18px]" shapeRendering="crispEdges">
      <rect x="7" y="7" width="2" height="2" fill={fg} />
      <rect x="7" y="2" width="2" height="3" fill={fg} />
      <rect x="6" y="3" width="4" height="1" fill={fg} />
      <rect x="7" y="11" width="2" height="3" fill={fg} />
      <rect x="6" y="12" width="4" height="1" fill={fg} />
      <rect x="2" y="7" width="3" height="2" fill={fg} />
      <rect x="3" y="6" width="1" height="4" fill={fg} />
      <rect x="11" y="7" width="3" height="2" fill={fg} />
      <rect x="12" y="6" width="1" height="4" fill={fg} />
    </svg>
  );
}

export function MagnifyIcon({ active }: { active: boolean }) {
  const fg = active ? '#FFFDF8' : 'var(--craft-text)';
  return (
    <svg viewBox="0 0 16 16" className="h-[18px] w-[18px]" shapeRendering="crispEdges">
      <path
        d="M7 2h4v1h2v4h-1v2H8v1H6V8H5V4h2V2zm1 2v4h3V4H8z"
        fill={fg}
      />
      <rect x="4" y="10" width="2" height="2" fill={fg} />
      <rect x="2" y="12" width="3" height="2" fill={fg} />
    </svg>
  );
}

export function ZoomSplitCell({
  onZoomIn,
  onZoomOut,
}: {
  onZoomIn: () => void;
  onZoomOut: () => void;
}) {
  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    if (rx + ry < 1) {
      onZoomIn();
    } else {
      onZoomOut();
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      title="Zoom In (top-left ↑) / Zoom Out (bottom-right ↓)"
      className="relative aspect-square w-full overflow-hidden border border-[var(--craft-ink-border)] bg-[var(--craft-elevated)] p-0 hover:bg-[var(--craft-bevel-hi)] active:bg-[var(--craft-surface)] cursor-pointer focus:outline-none"
    >
      <svg
        viewBox="0 0 32 32"
        preserveAspectRatio="none"
        className="block h-full w-full"
        shapeRendering="crispEdges"
      >
        {/* Up Arrow (top-left) */}
        <path d="M9 5h2v2h2v2h-2v5H9V9H7V7h2V5z" fill="var(--craft-text)" />
        {/* Down Arrow (bottom-right) */}
        <path d="M21 17h2v5h2v2h-2v2h-2v-2h-2v-2h2v-5z" fill="var(--craft-text)" />
        {/* Diagonal divider */}
        <line x1="3" y1="29" x2="29" y2="3" stroke="var(--craft-bevel-lo)" strokeWidth="1.5" />
      </svg>
    </button>
  );
}
