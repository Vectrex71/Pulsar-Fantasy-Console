import { CraftAppIcon } from './CraftIcons';
import type { CartridgeShellColor } from '../../types/craft';

export type CartridgeShellVariant =
  | 'official'
  | 'ruby'
  | 'violet'
  | 'teal'
  | 'amber'
  | 'emerald'
  | 'cobalt';

interface ShellPalette {
  bodyTop: string;
  bodyBottom: string;
  border: string;
  groove: string;
  highlight: string;
  labelStripe: string;
  labelBg: string;
  badgeText?: string;
}

const SHELL_PALETTES: Record<CartridgeShellVariant, ShellPalette> = {
  // EXCLUSIVE to Official Built-in PULSAR 16 Apps
  official: {
    bodyTop: '#3B4A60',
    bodyBottom: '#232E40',
    border: '#17202E',
    groove: '#1B2434',
    highlight: 'rgba(255, 255, 255, 0.24)',
    labelStripe: '#0B6AA2',
    labelBg: '#EDF2F7',
    badgeText: 'PULSAR',
  },
  // User / Community Games — Arcade Ruby
  ruby: {
    bodyTop: '#C8374B',
    bodyBottom: '#8F1E30',
    border: '#691321',
    groove: '#751827',
    highlight: 'rgba(255, 255, 255, 0.26)',
    labelStripe: '#E11D48',
    labelBg: '#F6F8FA',
  },
  // User / Community Shaders & Copper — Amiga Violet
  violet: {
    bodyTop: '#7C4CD6',
    bodyBottom: '#512B9C',
    border: '#3B1E75',
    groove: '#442386',
    highlight: 'rgba(255, 255, 255, 0.26)',
    labelStripe: '#7C3AED',
    labelBg: '#F5F4FB',
  },
  // User / Community Tools — Retro Teal
  teal: {
    bodyTop: '#1B8AA0',
    bodyBottom: '#115D6E',
    border: '#0B4350',
    groove: '#0E4D5C',
    highlight: 'rgba(255, 255, 255, 0.26)',
    labelStripe: '#0891B2',
    labelBg: '#F1F8FA',
  },
  // User / Community Arcade / Starfield — Sunset Amber
  amber: {
    bodyTop: '#D97724',
    bodyBottom: '#9D4F11',
    border: '#75380A',
    groove: '#85420D',
    highlight: 'rgba(255, 255, 255, 0.28)',
    labelStripe: '#D97706',
    labelBg: '#FBF7F0',
  },
  // User / Community Audio — Synth Emerald
  emerald: {
    bodyTop: '#19946B',
    bodyBottom: '#10664A',
    border: '#0B4B36',
    groove: '#0E563E',
    highlight: 'rgba(255, 255, 255, 0.26)',
    labelStripe: '#059669',
    labelBg: '#F2FAF6',
  },
  // User / Community Cobalt Blue
  cobalt: {
    bodyTop: '#2362B8',
    bodyBottom: '#163F7A',
    border: '#102C57',
    groove: '#133669',
    highlight: 'rgba(255, 255, 255, 0.26)',
    labelStripe: '#2563EB',
    labelBg: '#F0F6FC',
  },
};

export function resolveCartridgeVariant(
  id: string,
  isOfficialCore: boolean,
  category?:
    | 'tool'
    | 'game'
    | 'shader'
    | 'audio'
    | 'sprite'
    | 'tile'
    | 'backdrop'
    | 'music'
    | 'sfx'
    | 'code'
    | 'font',
  overrideColor?: CartridgeShellColor
): CartridgeShellVariant {
  if (isOfficialCore) return 'official';
  if (overrideColor) return overrideColor;
  if (id === 'game-starfield-runner') return 'amber';
  if (id === 'game-boing-arena' || category === 'game' || id.startsWith('game-')) return 'ruby';
  if (id === 'tool-copper-lab' || category === 'shader' || category === 'code') return 'violet';
  if (category === 'sprite') return 'ruby';
  if (category === 'tile') return 'amber';
  if (category === 'backdrop') return 'cobalt';
  if (id === 'tool-font-forge' || category === 'audio' || category === 'music' || category === 'sfx') return 'emerald';
  if (id === 'tool-palette-mixer' || category === 'tool' || category === 'font') return 'teal';

  // Deterministic colorful shell for custom community disks (never 'official')
  const userShells: CartridgeShellVariant[] = ['teal', 'ruby', 'violet', 'amber', 'emerald', 'cobalt'];
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return userShells[hash % userShells.length];
}

interface CraftCartridgeIconProps {
  iconKey: string;
  variant: CartridgeShellVariant;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  selected?: boolean;
  /** Optional painted sprite or uploaded cover image rendered right onto the 3.5" Disk sticker */
  coverDataUrl?: string;
}

const SIZE_CONFIG = {
  xs: { w: 20, h: 21, icon: 8 },
  sm: { w: 46, h: 48, icon: 18 },
  md: { w: 56, h: 58, icon: 22 },
  lg: { w: 62, h: 65, icon: 25 },
  xl: { w: 78, h: 82, icon: 32 },
} as const;

/**
 * Tactile sculpted 3.5" Floppy Disk icon with metallic sliding shutter, read/write
 * window, top-right chamfered corner, write-protect notches, and an extra-large
 * front vinyl sticker label that showcases custom painted or uploaded covers.
 */
export function CraftCartridgeIcon({
  iconKey,
  variant,
  size = 'md',
  selected = false,
  coverDataUrl,
}: CraftCartridgeIconProps) {
  const palette = SHELL_PALETTES[variant];
  const dims = SIZE_CONFIG[size];
  const uid = `disk-${variant}-${size}-${iconKey.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const isOfficial = Boolean(palette.badgeText);

  return (
    <div
      style={{ width: dims.w, height: dims.h }}
      className={`relative inline-flex shrink-0 items-center justify-center transition-transform duration-150 ${
        selected ? 'scale-[1.06]' : 'group-hover:-translate-y-0.5'
      }`}
    >
      <svg
        viewBox="0 0 48 50"
        width={dims.w}
        height={dims.h}
        fill="none"
        aria-hidden="true"
        className={size === 'xs' ? 'block' : 'block drop-shadow-[2px_2px_0_rgba(12,16,24,0.52)]'}
      >
        <defs>
          <linearGradient id={`${uid}-body`} x1="0" y1="0" x2="0" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.bodyTop} />
            <stop offset="100%" stopColor={palette.bodyBottom} />
          </linearGradient>
          <linearGradient id={`${uid}-shutter`} x1="12" y1="2" x2="34" y2="13.5" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E4EBF4" />
            <stop offset="48%" stopColor="#BAC6D6" />
            <stop offset="78%" stopColor="#8A99AE" />
            <stop offset="100%" stopColor="#CED8E6" />
          </linearGradient>
          <clipPath id={`${uid}-sticker`}>
            <rect x="4.8" y="15" width="38.4" height="30.6" rx="2" />
          </clipPath>
        </defs>

        {/* Main 3.5" Floppy Plastic Shell with Top-Right 45° Chamfered Corner */}
        <path
          d="M4.8 1.8 H39.0 L45.8 8.6 V45.8 C45.8 47.4 44.4 48.8 42.8 48.8 H5.2 C3.6 48.8 2.2 47.4 2.2 45.8 V4.4 C2.2 2.96 3.36 1.8 4.8 1.8 Z"
          fill={`url(#${uid}-body)`}
          stroke={selected ? 'var(--craft-accent-bright)' : palette.border}
          strokeWidth={selected ? '2' : '1.4'}
        />

        {/* Top-left inner specular highlight bevel */}
        <path
          d="M5.4 3.1 H38.3 L44.5 9.3"
          stroke={palette.highlight}
          strokeWidth="1.05"
          strokeLinecap="round"
        />

        {/* Subtle recessed shutter track behind sliding metal door */}
        <rect
          x="11"
          y="2.2"
          width="24"
          height="11.6"
          rx="1.1"
          fill={palette.groove}
          opacity="0.72"
        />

        {/* Top-left insertion orientation arrow */}
        <path d="M5.0 5.0 H8.4 L6.7 7.8 Z" fill={palette.highlight} opacity="0.78" />

        {/* Brushed Metallic Sliding Shutter (compact height to maximize front sticker area) */}
        <rect
          x="12"
          y="2.0"
          width="22.2"
          height="11.2"
          rx="0.95"
          fill={`url(#${uid}-shutter)`}
          stroke={palette.border}
          strokeWidth="0.9"
        />
        {/* Shutter left specular ridge */}
        <line x1="13.2" y1="3.1" x2="13.2" y2="12.2" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="0.85" />

        {/* Dark Magnetic Read/Write Access Window inside Shutter */}
        <rect
          x="26.4"
          y="3.4"
          width="5.2"
          height="8.4"
          rx="0.6"
          fill={palette.groove}
          stroke="#475569"
          strokeWidth="0.65"
        />

        {/* Bottom-left Write-Protect Notch & Bottom-right HD Sense Hole */}
        <rect x="4.0" y="45.9" width="2.2" height="2.0" rx="0.4" fill={palette.groove} stroke={palette.border} strokeWidth="0.45" />
        <rect x="41.8" y="45.9" width="2.2" height="2.0" rx="0.4" fill={palette.groove} stroke={palette.border} strokeWidth="0.45" />

        {/* Extra-Large Front Recessed Adhesive Sticker / Cover Canvas */}
        <rect
          x="4.8"
          y="15"
          width="38.4"
          height="30.6"
          rx="0"
          fill={palette.labelBg}
          stroke={palette.groove}
          strokeWidth="1.1"
        />

        <g clipPath={`url(#${uid}-sticker)`}>
          {coverDataUrl ? (
            <>
              <image
                href={coverDataUrl}
                x="4.8"
                y="17.4"
                width="38.4"
                height="28.2"
                preserveAspectRatio="xMidYMid slice"
                style={{ imageRendering: 'pixelated' }}
              />
              {/* Slim top color identification stripe above custom cover */}
              <rect x="4.8" y="15" width="38.4" height="2.4" fill={palette.labelStripe} />
            </>
          ) : isOfficial ? (
            <>
              <rect x="4.8" y="15" width="38.4" height="6.2" fill={palette.labelStripe} />
              <text
                x="24"
                y="19.6"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="4.6"
                fontWeight="900"
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="0.35"
              >
                {palette.badgeText}
              </text>
            </>
          ) : (
            <>
              {/* Classic lined vinyl diskette label with slim top accent stripe */}
              <rect x="4.8" y="15" width="38.4" height="2.6" fill={palette.labelStripe} />
              <line x1="7.5" y1="39.8" x2="40.5" y2="39.8" stroke="#CBD5E1" strokeWidth="0.6" />
              <line x1="7.5" y1="42.9" x2="40.5" y2="42.9" stroke="#CBD5E1" strokeWidth="0.6" />
            </>
          )}
        </g>
      </svg>

      {/* Crisp App Icon Centered on the Disk Label when no custom cover image is set */}
      {!coverDataUrl && (
        <div
          style={{ top: isOfficial ? '55%' : '45%' }}
          className="pointer-events-none absolute inset-x-0 flex items-center justify-center"
        >
          <CraftAppIcon iconKey={iconKey} size={dims.icon} />
        </div>
      )}
    </div>
  );
}
