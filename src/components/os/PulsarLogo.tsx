import { useId } from 'react';

export interface PulsarLogoProps {
  size?: number;
  pulse?: 'off' | 'idle' | 'active' | 'boot';
  className?: string;
}

/**
 * Iconic PULSAR emblem: a fixed-size luminous ice-blue to white neutron-star
 * sphere with angled polar light beams. Pulses strictly in color/luminance
 * (never scales in size) to match the Pulsar Horizon desktop wallpaper.
 */
export function PulsarLogo({
  size = 24,
  pulse = 'idle',
  className = '',
}: PulsarLogoProps) {
  const uid = useId().replace(/:/g, '');
  const haloGradId = `pulsar-halo-${uid}`;
  const sphereIceId = `pulsar-sphere-ice-${uid}`;
  const sphereWhiteId = `pulsar-sphere-white-${uid}`;
  const beamConeId = `pulsar-beam-cone-${uid}`;
  const beamSpineId = `pulsar-beam-spine-${uid}`;

  const whiteVeilClass =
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

  const haloClass =
    pulse === 'boot' || pulse === 'active'
      ? 'pulsar-ring-active'
      : pulse === 'idle'
        ? 'pulsar-ring-idle'
        : '';

  const svgColorPulseClass =
    pulse === 'active'
      ? 'pulsar-logo-pulse-active'
      : pulse === 'idle'
        ? 'pulsar-logo-pulse-idle'
        : '';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`inline-block shrink-0 select-none overflow-visible ${svgColorPulseClass} ${className}`}
    >
      <defs>
        <radialGradient id={haloGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.92" />
          <stop offset="48%" stopColor="#0EA5E9" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#0284C7" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={sphereIceId} cx="46%" cy="44%" r="56%">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="42%" stopColor="#38BDF8" />
          <stop offset="76%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#0284C7" />
        </radialGradient>

        <radialGradient id={sphereWhiteId} cx="48%" cy="46%" r="52%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="56%" stopColor="#F0F9FF" stopOpacity="0.94" />
          <stop offset="86%" stopColor="#BAE6FD" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#7DD3FC" stopOpacity="0" />
        </radialGradient>

        <linearGradient id={beamConeId} x1="4" y1="56" x2="60" y2="8" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0284C7" stopOpacity="0" />
          <stop offset="22%" stopColor="#0EA5E9" stopOpacity="0.62" />
          <stop offset="50%" stopColor="#BAE6FD" stopOpacity="0.96" />
          <stop offset="78%" stopColor="#0EA5E9" stopOpacity="0.62" />
          <stop offset="100%" stopColor="#0284C7" stopOpacity="0" />
        </linearGradient>

        <linearGradient id={beamSpineId} x1="5" y1="56" x2="59" y2="8" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0" />
          <stop offset="24%" stopColor="#BAE6FD" stopOpacity="0.88" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="76%" stopColor="#BAE6FD" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#7DD3FC" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Soft ambient ice-blue radial halo */}
      <circle
        cx="32"
        cy="32"
        r="27"
        fill={`url(#${haloGradId})`}
        className={haloClass}
      />

      {/* Angled polar lighthouse beam cones (fixed size, smooth color/luminance pulse) */}
      <g className={jetClass}>
        <line
          x1="4"
          y1="57.5"
          x2="60"
          y2="6.5"
          stroke="#082038"
          strokeOpacity="0.24"
          strokeWidth="4.6"
          strokeLinecap="round"
        />
        <path
          d="M32 32 L1 53 L10.5 62 Z"
          fill={`url(#${beamConeId})`}
          opacity="0.9"
        />
        <path
          d="M32 32 L63 11 L53.5 2 Z"
          fill={`url(#${beamConeId})`}
          opacity="0.9"
        />
        <line
          x1="4"
          y1="57.5"
          x2="60"
          y2="6.5"
          stroke={`url(#${beamSpineId})`}
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <line
          x1="9"
          y1="53"
          x2="55"
          y2="11"
          stroke="#FFFFFF"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </g>

      {/* Base fixed-size ice-blue neutron star sphere */}
      <circle
        cx="32"
        cy="32"
        r="12.5"
        fill={`url(#${sphereIceId})`}
        stroke="#082038"
        strokeOpacity="0.42"
        strokeWidth="1"
      />

      {/* Pulsing pure-white luminance layer (cross-fades smoothly between deep ice-blue and white) */}
      <circle
        cx="32"
        cy="32"
        r="12"
        fill={`url(#${sphereWhiteId})`}
        className={whiteVeilClass}
        opacity={pulse === 'off' ? 0.65 : undefined}
      />

      {/* Subtle inner nucleus pulsing with the star so blue trough remains unmistakably blue */}
      <circle
        cx="32"
        cy="32"
        r="4.2"
        fill="#FFFFFF"
        className={whiteVeilClass}
        opacity={pulse === 'off' ? 0.8 : undefined}
      />
    </svg>
  );
}
