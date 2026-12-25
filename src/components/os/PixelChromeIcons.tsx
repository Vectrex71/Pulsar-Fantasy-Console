interface PixelIconProps {
  size?: number;
  className?: string;
}

export function PixelPlayIcon({ size = 12, className = '' }: PixelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      className={`pixelated block shrink-0 ${className}`}
    >
      <rect x="3" y="2" width="1" height="8" />
      <rect x="4" y="2" width="1" height="8" />
      <rect x="5" y="3" width="1" height="6" />
      <rect x="6" y="3" width="1" height="6" />
      <rect x="7" y="4" width="1" height="4" />
      <rect x="8" y="4" width="1" height="4" />
      <rect x="9" y="5" width="1" height="2" />
    </svg>
  );
}

export function PixelPauseIcon({ size = 12, className = '' }: PixelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      className={`pixelated block shrink-0 ${className}`}
    >
      <rect x="2" y="2" width="3" height="8" />
      <rect x="7" y="2" width="3" height="8" />
    </svg>
  );
}

export function PixelResetIcon({ size = 12, className = '' }: PixelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      className={`pixelated block shrink-0 ${className}`}
    >
      {/* Arrow head pointing left at top */}
      <rect x="2" y="3" width="1" height="3" />
      <rect x="1" y="4" width="4" height="1" />
      <rect x="3" y="2" width="1" height="1" />
      {/* Loop body */}
      <rect x="4" y="3" width="5" height="2" />
      <rect x="8" y="4" width="2" height="5" />
      <rect x="3" y="8" width="6" height="2" />
      <rect x="2" y="7" width="2" height="2" />
    </svg>
  );
}

export function PixelVolumeIcon({
  level,
  size = 12,
  className = '',
}: PixelIconProps & { level: 'mute' | 'low' | 'high' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      className={`pixelated block shrink-0 ${className}`}
    >
      {/* Speaker Box + Horn */}
      <rect x="1" y="4" width="2" height="4" />
      <rect x="3" y="3" width="1" height="6" />
      <rect x="4" y="2" width="2" height="8" />
      {level === 'mute' && (
        <>
          <rect x="7" y="4" width="1" height="1" />
          <rect x="10" y="4" width="1" height="1" />
          <rect x="8" y="5" width="2" height="2" />
          <rect x="7" y="7" width="1" height="1" />
          <rect x="10" y="7" width="1" height="1" />
        </>
      )}
      {level !== 'mute' && (
        <>
          <rect x="7" y="4" width="1" height="4" />
          {level === 'high' && (
            <>
              <rect x="9" y="3" width="1" height="6" />
              <rect x="10" y="2" width="1" height="1" />
              <rect x="10" y="9" width="1" height="1" />
            </>
          )}
        </>
      )}
    </svg>
  );
}

export function PixelTrashIcon({ size = 12, className = '' }: PixelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      className={`pixelated block shrink-0 ${className}`}
    >
      {/* Lid handle + bar */}
      <rect x="4" y="1" width="4" height="1" />
      <rect x="2" y="2" width="8" height="2" />
      {/* Slotted bin body */}
      <rect x="3" y="4" width="1" height="7" />
      <rect x="5" y="4" width="2" height="7" />
      <rect x="8" y="4" width="1" height="7" />
      <rect x="3" y="10" width="6" height="1" />
    </svg>
  );
}

export function PixelGearIcon({ size = 12, className = '' }: PixelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      className={`pixelated block shrink-0 ${className}`}
    >
      {/* Cross teeth */}
      <rect x="5" y="1" width="2" height="2" />
      <rect x="5" y="9" width="2" height="2" />
      <rect x="1" y="5" width="2" height="2" />
      <rect x="9" y="5" width="2" height="2" />
      {/* Diagonal teeth */}
      <rect x="2" y="2" width="2" height="2" />
      <rect x="8" y="2" width="2" height="2" />
      <rect x="2" y="8" width="2" height="2" />
      <rect x="8" y="8" width="2" height="2" />
      {/* Ring */}
      <rect x="3" y="3" width="6" height="2" />
      <rect x="3" y="7" width="6" height="2" />
      <rect x="3" y="5" width="2" height="2" />
      <rect x="7" y="5" width="2" height="2" />
    </svg>
  );
}

export function PixelCoffeeIcon({ size = 12, className = '' }: PixelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      className={`pixelated block shrink-0 ${className}`}
    >
      {/* Steam */}
      <rect x="4" y="1" width="1" height="2" opacity="0.85" />
      <rect x="7" y="1" width="1" height="2" opacity="0.85" />
      {/* Mug */}
      <rect x="2" y="4" width="7" height="6" />
      <rect x="3" y="10" width="5" height="1" />
      {/* Handle */}
      <rect x="9" y="5" width="2" height="1" />
      <rect x="10" y="6" width="1" height="2" />
      <rect x="9" y="8" width="2" height="1" />
    </svg>
  );
}

export function PixelMinimizeIcon({ size = 10, className = '' }: PixelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      className={`pixelated block shrink-0 ${className}`}
    >
      <rect x="2" y="7" width="6" height="2" />
    </svg>
  );
}

export function PixelMaximizeIcon({ size = 10, className = '' }: PixelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      className={`pixelated block shrink-0 ${className}`}
    >
      <rect x="1" y="1" width="8" height="2" />
      <rect x="1" y="3" width="1" height="5" />
      <rect x="8" y="3" width="1" height="5" />
      <rect x="1" y="8" width="8" height="1" />
    </svg>
  );
}

export function PixelRestoreIcon({ size = 10, className = '' }: PixelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      className={`pixelated block shrink-0 ${className}`}
    >
      {/* Back window */}
      <rect x="3" y="1" width="6" height="2" />
      <rect x="8" y="3" width="1" height="4" />
      <rect x="7" y="6" width="1" height="1" />
      {/* Front window */}
      <rect x="1" y="4" width="6" height="2" />
      <rect x="1" y="6" width="1" height="2" />
      <rect x="6" y="6" width="1" height="2" />
      <rect x="1" y="8" width="6" height="1" />
    </svg>
  );
}

export function PixelFullscreenIcon({ size = 10, className = '' }: PixelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      className={`pixelated block shrink-0 ${className}`}
    >
      {/* Four crisp corner brackets */}
      <rect x="1" y="1" width="3" height="1" />
      <rect x="1" y="2" width="1" height="2" />

      <rect x="6" y="1" width="3" height="1" />
      <rect x="8" y="2" width="1" height="2" />

      <rect x="1" y="6" width="1" height="2" />
      <rect x="1" y="8" width="3" height="1" />

      <rect x="8" y="6" width="1" height="2" />
      <rect x="6" y="8" width="3" height="1" />
    </svg>
  );
}

export function PixelCloseIcon({ size = 10, className = '' }: PixelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      className={`pixelated block shrink-0 ${className}`}
    >
      <rect x="1" y="1" width="2" height="2" />
      <rect x="7" y="1" width="2" height="2" />
      <rect x="2" y="2" width="2" height="2" />
      <rect x="6" y="2" width="2" height="2" />
      <rect x="4" y="4" width="2" height="2" />
      <rect x="2" y="6" width="2" height="2" />
      <rect x="6" y="6" width="2" height="2" />
      <rect x="1" y="7" width="2" height="2" />
      <rect x="7" y="7" width="2" height="2" />
    </svg>
  );
}

export function PixelDownloadIcon({ size = 10, className = '' }: PixelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      className={`pixelated block shrink-0 ${className}`}
    >
      <rect x="4" y="1" width="2" height="4" />
      <rect x="2" y="4" width="6" height="1" />
      <rect x="3" y="5" width="4" height="1" />
      <rect x="4" y="6" width="2" height="1" />
      <rect x="1" y="8" width="8" height="1" />
    </svg>
  );
}

export function PixelUploadIcon({ size = 10, className = '' }: PixelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      className={`pixelated block shrink-0 ${className}`}
    >
      <rect x="4" y="1" width="2" height="1" />
      <rect x="3" y="2" width="4" height="1" />
      <rect x="2" y="3" width="6" height="1" />
      <rect x="4" y="4" width="2" height="3" />
      <rect x="1" y="8" width="8" height="1" />
    </svg>
  );
}

export function PixelSearchIcon({ size = 10, className = '' }: PixelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      className={`pixelated block shrink-0 ${className}`}
    >
      <rect x="2" y="1" width="3" height="1" />
      <rect x="1" y="2" width="1" height="3" />
      <rect x="5" y="2" width="1" height="3" />
      <rect x="2" y="5" width="3" height="1" />
      <rect x="6" y="6" width="1" height="1" />
      <rect x="7" y="7" width="2" height="2" />
    </svg>
  );
}

export function PixelRefreshIcon({ size = 10, className = '' }: PixelIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      className={`pixelated block shrink-0 ${className}`}
    >
      <rect x="2" y="2" width="5" height="1" />
      <rect x="1" y="3" width="1" height="3" />
      <rect x="7" y="1" width="1" height="4" />
      <rect x="6" y="2" width="3" height="1" />
      <rect x="8" y="4" width="1" height="3" />
      <rect x="3" y="7" width="5" height="1" />
      <rect x="2" y="5" width="1" height="4" />
    </svg>
  );
}

