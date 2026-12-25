interface CraftCubeLogoProps {
  size?: number;
  height?: number;
  className?: string;
}

/**
 * Retro-computing CRAFT stripe emblem rendered from the 64x64 pixel-art asset.
 * Used in About CRAFT OS. Crops cleanly around the slanted 4-band pixel stripe.
 */
export function CraftCubeLogo({ size = 18, height, className = '' }: CraftCubeLogoProps) {
  const boxH = height ?? Math.max(9, Math.round(size * 0.6));
  const boxW = Math.round(boxH * (248 / 48));

  return (
    <span
      aria-hidden="true"
      style={{ width: boxW, height: boxH }}
      className={`relative inline-block shrink-0 overflow-hidden select-none ${className}`}
    >
      <img
        src="/assets/aistudio/untitled-project-64x64_35d8224f.png"
        alt=""
        draggable={false}
        className="pixelated block max-w-none select-none"
        style={{
          width: '103.226%',
          height: 'auto',
          marginLeft: '-0.806%',
          transform: 'translateY(-44.53125%)',
        }}
      />
    </span>
  );
}

interface CraftMenuLogoProps {
  scale?: number;
  className?: string;
}

/**
 * Compact 16x16 retro stripe emblem for the bottom-left Start Menu & APPS button.
 * Source graphic spans x: 1..11 (11px), y: 5..8 (4px) on the 16x16 transparent canvas.
 * Integer scaling preserves crisp square pixels without distortion.
 */
export function CraftMenuLogo({ scale = 2, className = '' }: CraftMenuLogoProps) {
  const imgSize = 16 * scale;
  const boxW = 11 * scale + 2;
  const boxH = 4 * scale + 2;

  return (
    <span
      aria-hidden="true"
      style={{ width: boxW, height: boxH }}
      className={`relative inline-block shrink-0 overflow-hidden select-none ${className}`}
    >
      <img
        src="/assets/aistudio/untitled-project-16x16_a2cdc512.png"
        alt=""
        draggable={false}
        className="pixelated block max-w-none select-none"
        style={{
          width: imgSize,
          height: imgSize,
          marginLeft: -(1 * scale - 1),
          marginTop: -(5 * scale - 1),
        }}
      />
    </span>
  );
}
