import { useId } from 'react';

export interface PulsarLogoProps {
  size?: number;
  pulse?: 'off' | 'idle' | 'active' | 'boot';
  className?: string;
}

/**
 * Geometric neutron-star / pulsar emblem for PULSAR OS.
 * Renders two angled polar energy jets, a tilted elliptical orbit ring,
 * and a crisp 4-point star core with optional subtle CSS pulse motion.
 */
export function PulsarLogo({
  size = 24,
  pulse = 'idle',
  className = '',
}: PulsarLogoProps) {
  const uid = useId().replace(/:/g, '');
  const jetGradId = `pulsar-jet-${uid}`;
  const coreGlowId = `pulsar-glow-${uid}`;

  const coreClass =
    pulse === 'boot'
      ? 'pulsar-core-boot'
      : pulse === 'active'
        ? 'pulsar-core-active'
        : pulse === 'idle'
          ? 'pulsar-core-idle'
          : '';

  const jetClass =
    pulse === 'boot'
      ? 'pulsar-jet-boot'
      : pulse === 'active'
        ? 'pulsar-jet-active'
        : pulse === 'idle'
          ? 'pulsar-jet-idle'
          : '';

  const ringClass =
    pulse === 'boot' || pulse === 'active'
      ? 'pulsar-ring-active'
      : pulse === 'idle'
        ? 'pulsar-ring-idle'
        : '';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`inline-block shrink-0 select-none overflow-visible ${className}`}
    >
      <defs>
        <linearGradient id={jetGradId} x1="10" y1="54" x2="54" y2="10" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
          <stop offset="32%" stopColor="#38BDF8" stopOpacity="0.65" />
          <stop offset="50%" stopColor="#F0F9FF" stopOpacity="1" />
          <stop offset="68%" stopColor="#38BDF8" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={coreGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.95" />
          <stop offset="40%" stopColor="#38BDF8" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#0284C7" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft pulsar radial halo */}
      <circle
        cx="32"
        cy="32"
        r="24"
        fill={`url(#${coreGlowId})`}
        className={coreClass}
        style={{ transformOrigin: '32px 32px' }}
      />

      {/* Tilted elliptical orbit ring */}
      <g transform="rotate(-24 32 32)">
        <ellipse
          cx="32"
          cy="32"
          rx="25"
          ry="8.5"
          stroke="#7DD3FC"
          strokeWidth="2"
          strokeOpacity="0.72"
          className={ringClass}
          style={{ transformOrigin: '32px 32px' }}
        />
        <ellipse
          cx="32"
          cy="32"
          rx="18"
          ry="5.5"
          stroke="#BAE6FD"
          strokeWidth="1"
          strokeOpacity="0.45"
        />
      </g>

      {/* Angled polar energy jets */}
      <g className={jetClass} style={{ transformOrigin: '32px 32px' }}>
        <line
          x1="9"
          y1="55"
          x2="55"
          y2="9"
          stroke={`url(#${jetGradId})`}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <line
          x1="15"
          y1="49"
          x2="49"
          y2="15"
          stroke="#FFFFFF"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeOpacity="0.85"
        />
      </g>

      {/* 4-point star neutron core */}
      <g className={coreClass} style={{ transformOrigin: '32px 32px' }}>
        <path
          d="M32 14 L36.2 27.8 L50 32 L36.2 36.2 L32 50 L27.8 36.2 L14 32 L27.8 27.8 Z"
          fill="#F8FAFC"
          stroke="#070A0F"
          strokeWidth="1.6"
          strokeLinejoin="miter"
        />
        <circle cx="32" cy="32" r="4.2" fill="#38BDF8" />
        <circle cx="32" cy="32" r="2" fill="#FFFFFF" />
      </g>
    </svg>
  );
}
