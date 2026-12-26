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
        <radialGradient id={haloGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0.88" />
          <stop offset="48%" stopColor="#38BDF8" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#0284C7" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={sphereIceId} cx="46%" cy="44%" r="56%">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="42%" stopColor="#7DD3FC" />
          <stop offset="78%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0EA5E9" />
        </radialGradient>

        <radialGradient id={sphereWhiteId} cx="48%" cy="46%" r="52%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="56%" stopColor="#F0F9FF" stopOpacity="0.92" />
          <stop offset="86%" stopColor="#BAE6FD" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#7DD3FC" stopOpacity="0" />
        </radialGradient>

        <linearGradient id={beamConeId} x1="4" y1="56" x2="60" y2="8" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
          <stop offset="22%" stopColor="#38BDF8" stopOpacity="0.46" />
          <stop offset="50%" stopColor="#BAE6FD" stopOpacity="0.92" />
          <stop offset="78%" stopColor="#38BDF8" stopOpacity="0.46" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
        </linearGradient>

        <linearGradient id={beamSpineId} x1="6" y1="54" x2="58" y2="10" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0" />
          <stop offset="28%" stopColor="#E0F2FE" stopOpacity="0.72" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="72%" stopColor="#E0F2FE" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#E0F2FE" stopOpacity="0" />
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

      {/* Angled polar lighthouse beam cones (fixed size, smooth color/opacity pulse) */}
      <g>
        <path
          d="M32 32 L1.5 52.5 L10 61 Z"
          fill={`url(#${beamConeId})`}
          opacity="0.78"
        />
        <path
          d="M32 32 L62.5 11.5 L54 3 Z"
          fill={`url(#${beamConeId})`}
          opacity="0.78"
        />
        <line
          x1="5"
          y1="56.5"
          x2="59"
          y2="7.5"
          stroke={`url(#${beamSpineId})`}
          strokeWidth="2.4"
          strokeLinecap="round"
          className={jetClass}
        />
        <line
          x1="10"
          y1="52"
          x2="54"
          y2="12"
          stroke="#FFFFFF"
          strokeWidth="1.2"
          strokeLinecap="round"
          className={jetClass}
        />
      </g>

      {/* Base fixed-size ice-blue neutron star sphere */}
      <circle
        cx="32"
        cy="32"
        r="12.5"
        fill={`url(#${sphereIceId})`}
        stroke="#082038"
        strokeOpacity="0.38"
        strokeWidth="1"
      />

      {/* Pulsing pure-white luminance layer (cross-fades smoothly between ice-blue and white) */}
      <circle
        cx="32"
        cy="32"
        r="12"
        fill={`url(#${sphereWhiteId})`}
        className={whiteVeilClass}
        opacity={pulse === 'off' ? 0.65 : undefined}
      />

      {/* Subtle bright inner nucleus keeping crisp white core even at deep ice-blue trough */}
      <circle
        cx="32"
        cy="32"
        r="4.2"
        fill="#FFFFFF"
        opacity="0.88"
        className={whiteVeilClass}
      />
    </svg>
  );
}
