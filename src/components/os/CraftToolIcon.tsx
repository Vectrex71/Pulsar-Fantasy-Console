import type { AppId } from '../../types/craft';
import { getAppColorIdentity } from '../../lib/appColorIdentity';

interface CraftToolIconProps {
  appId: AppId | string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
}

const SIZE_CONFIG = {
  xs: { box: 20 },
  sm: { box: 42 },
  md: { box: 52 },
  lg: { box: 56 },
} as const;

/**
 * Chunky 16-Bit Pixel-Art Tile Icons (`shapeRendering="crispEdges"`, 0px corners).
 * Drawn on a native 26×26 virtual pixel grid so every bevel, outline, and tool
 * sprite matches the 16-bit hardware aesthetic 1:1.
 */
export function CraftToolIcon({ appId, size = 'md', selected = false }: CraftToolIconProps) {
  const { box } = SIZE_CONFIG[size];
  const accent = getAppColorIdentity(appId);

  const renderPixelGlyph = () => {
    switch (appId) {
      case 'craft-drive':
        return (
          <g>
            <rect x="6" y="8" width="14" height="11" fill="#1E293B" />
            <rect x="7" y="9" width="12" height="9" fill="#FFFFFF" />
            <rect x="8" y="10" width="10" height="2" fill="#1E293B" />
            <rect x="9" y="10" width="5" height="1" fill="#0F766E" />
            <rect x="16" y="10" width="1" height="1" fill="#22C55E" />
            <rect x="8" y="14" width="6" height="3" fill="#CCFBF1" />
            <rect x="9" y="15" width="4" height="1" fill="#0F766E" />
            <rect x="15" y="14" width="3" height="3" fill="#94A3B8" />
          </g>
        );

      case 'craft-stage':
        return (
          <g>
            {/* Widescreen CRT Monitor + Pixel Boing Ball */}
            <rect x="5" y="8" width="16" height="11" fill="#181E29" />
            <rect x="6" y="9" width="14" height="9" fill="#0F172A" />
            <rect x="6" y="9" width="14" height="2" fill="#38BDF8" />
            <rect x="6" y="11" width="14" height="1" fill="#D95D11" />
            <rect x="6" y="16" width="14" height="2" fill="#1E3A8A" />
            {/* Checkered Boing Sphere */}
            <rect x="11" y="11" width="4" height="4" fill="#FFFFFF" />
            <rect x="11" y="11" width="2" height="2" fill="#EF4444" />
            <rect x="13" y="13" width="2" height="2" fill="#EF4444" />
            <rect x="10" y="19" width="6" height="2" fill="#475569" />
          </g>
        );

      case 'craft-map':
        return (
          <g>
            {/* 2×2 Pixel Tilemap Grid with Solid Wall + Water + Path */}
            <rect x="5" y="8" width="16" height="12" fill="#181E29" />
            <rect x="6" y="9" width="6" height="4" fill="#22C55E" />
            <rect x="13" y="9" width="7" height="4" fill="#B45309" />
            <rect x="14" y="10" width="2" height="1" fill="#FDE68A" />
            <rect x="17" y="11" width="2" height="1" fill="#FDE68A" />
            <rect x="6" y="14" width="6" height="5" fill="#0284C7" />
            <rect x="7" y="16" width="4" height="1" fill="#7DD3FC" />
            <rect x="13" y="14" width="7" height="5" fill="#16A34A" />
            <rect x="15" y="15" width="3" height="2" fill="#FACC15" />
          </g>
        );

      case 'craft-paint':
        return (
          <g>
            {/* Chunky Pixel Palette & Brush */}
            <rect x="6" y="9" width="11" height="10" fill="#1E293B" />
            <rect x="7" y="10" width="9" height="8" fill="#FFFFFF" />
            <rect x="8" y="11" width="2" height="2" fill="#EF4444" />
            <rect x="11" y="11" width="2" height="2" fill="#059669" />
            <rect x="8" y="14" width="2" height="2" fill="#2563EB" />
            <rect x="11" y="14" width="2" height="2" fill="#F59E0B" />
            {/* Diagonal Pixel Brush */}
            <rect x="17" y="9" width="2" height="2" fill="#1E293B" />
            <rect x="15" y="11" width="2" height="2" fill="#D95D11" />
            <rect x="13" y="13" width="2" height="2" fill="#78350F" />
            <rect x="11" y="15" width="2" height="2" fill="#78350F" />
            <rect x="9" y="17" width="2" height="2" fill="#EF4444" />
          </g>
        );

      case 'craft-assets':
        return (
          <g>
            <rect x="6" y="8" width="14" height="12" fill="#1E293B" />
            <rect x="7" y="9" width="12" height="10" fill="#FFFFFF" />
            <rect x="8" y="10" width="4" height="4" fill="#FB7185" />
            <rect x="14" y="10" width="4" height="4" fill="#34D399" />
            <rect x="8" y="15" width="4" height="3" fill="#F472B6" />
            <rect x="14" y="15" width="4" height="3" fill="#38BDF8" />
          </g>
        );

      case 'craft-blocks':
        return (
          <g>
            <rect x="6" y="8" width="11" height="4" fill="#D97706" />
            <rect x="8" y="12" width="3" height="1" fill="#D97706" />
            <rect x="6" y="13" width="14" height="4" fill="#0B60A4" />
            <rect x="8" y="17" width="3" height="1" fill="#0B60A4" />
            <rect x="6" y="18" width="12" height="3" fill="#059669" />
          </g>
        );

      case 'craft-sound':
        return (
          <g>
            {/* Beamed 8-bit Music Note */}
            <rect x="10" y="8" width="9" height="2" fill="#1E293B" />
            <rect x="10" y="10" width="2" height="7" fill="#1E293B" />
            <rect x="17" y="10" width="2" height="5" fill="#1E293B" />
            <rect x="7" y="16" width="5" height="3" fill="#059669" />
            <rect x="14" y="14" width="5" height="3" fill="#059669" />
          </g>
        );

      case 'craft-sfx':
        return (
          <g>
            {/* Crisp Pixel Lightning Bolt / Retro Synth Spark */}
            <rect x="12" y="8" width="5" height="2" fill="#D97706" />
            <rect x="10" y="10" width="5" height="2" fill="#F59E0B" />
            <rect x="8" y="12" width="10" height="2" fill="#FBBF24" />
            <rect x="11" y="14" width="5" height="2" fill="#F59E0B" />
            <rect x="9" y="16" width="5" height="2" fill="#D97706" />
            <rect x="8" y="18" width="3" height="2" fill="#92400E" />
          </g>
        );

      case 'craft-wave':
        return (
          <g>
            {/* Mini Wave Editor Screen + Yellow Trim Markers */}
            <rect x="5" y="8" width="16" height="11" fill="#0F172A" />
            <rect x="6" y="13" width="14" height="1" fill="#1E3A5F" />
            <rect x="7" y="12" width="1" height="3" fill="#38BDF8" />
            <rect x="9" y="10" width="1" height="7" fill="#38BDF8" />
            <rect x="11" y="9" width="1" height="9" fill="#7DD3FC" />
            <rect x="13" y="11" width="1" height="5" fill="#38BDF8" />
            <rect x="15" y="10" width="1" height="7" fill="#38BDF8" />
            <rect x="17" y="12" width="1" height="3" fill="#38BDF8" />
            <rect x="6" y="8" width="1" height="11" fill="#FBBF24" />
            <rect x="19" y="8" width="1" height="11" fill="#FBBF24" />
          </g>
        );

      case 'craft-hitbox':
        return (
          <g>
            {/* Dark stage frame with cyan corner hitbox brackets & center target */}
            <rect x="5" y="8" width="16" height="12" fill="#0F172A" />
            {/* Mini sprite silhouette inside */}
            <rect x="10" y="11" width="6" height="6" fill="#F97316" />
            <rect x="11" y="12" width="4" height="2" fill="#FEF08A" />
            {/* Cyan hitbox bounding corners */}
            <rect x="7" y="9" width="3" height="1" fill="#22D3EE" />
            <rect x="7" y="9" width="1" height="3" fill="#22D3EE" />
            <rect x="16" y="9" width="3" height="1" fill="#22D3EE" />
            <rect x="18" y="9" width="1" height="3" fill="#22D3EE" />
            <rect x="7" y="18" width="3" height="1" fill="#22D3EE" />
            <rect x="7" y="16" width="1" height="3" fill="#22D3EE" />
            <rect x="16" y="18" width="3" height="1" fill="#22D3EE" />
            <rect x="18" y="16" width="1" height="3" fill="#22D3EE" />
            {/* Center pixel dot */}
            <rect x="12" y="14" width="2" height="1" fill="#FFFFFF" />
          </g>
        );

      case 'craft-fonts':
        return (
          <g>
            <rect x="6" y="8" width="14" height="12" fill="#FFFFFF" />
            <rect x="10" y="9" width="6" height="2" fill="#1E293B" />
            <rect x="8" y="11" width="2" height="8" fill="#1E293B" />
            <rect x="16" y="11" width="2" height="8" fill="#1E293B" />
            <rect x="10" y="14" width="6" height="2" fill="#DB2777" />
          </g>
        );

      case 'craft-text':
        return (
          <g>
            <rect x="7" y="8" width="12" height="12" fill="#1E293B" />
            <rect x="8" y="9" width="10" height="10" fill="#FFFFFF" />
            <rect x="9" y="10" width="5" height="2" fill="#7C3AED" />
            <rect x="9" y="13" width="8" height="1" fill="#475569" />
            <rect x="9" y="15" width="8" height="1" fill="#475569" />
            <rect x="9" y="17" width="5" height="1" fill="#475569" />
          </g>
        );

      case 'craft-monitor':
        return (
          <g>
            <rect x="5" y="8" width="16" height="10" fill="#0F172A" />
            <rect x="6" y="13" width="3" height="1" fill="#38BDF8" />
            <rect x="9" y="10" width="2" height="4" fill="#38BDF8" />
            <rect x="11" y="14" width="2" height="2" fill="#22C55E" />
            <rect x="13" y="9" width="2" height="6" fill="#38BDF8" />
            <rect x="15" y="13" width="5" height="1" fill="#38BDF8" />
            <rect x="6" y="19" width="6" height="2" fill="#16A34A" />
            <rect x="13" y="19" width="4" height="2" fill="#0B60A4" />
            <rect x="18" y="19" width="2" height="2" fill="#F59E0B" />
          </g>
        );

      case 'craft-store':
        return (
          <g>
            <rect x="5" y="8" width="16" height="3" fill="#D95D11" />
            <rect x="7" y="8" width="2" height="3" fill="#FEF3C7" />
            <rect x="12" y="8" width="2" height="3" fill="#FEF3C7" />
            <rect x="17" y="8" width="2" height="3" fill="#FEF3C7" />
            <rect x="6" y="11" width="14" height="9" fill="#FFFFFF" />
            <rect x="8" y="13" width="4" height="4" fill="#38BDF8" />
            <rect x="14" y="13" width="4" height="7" fill="#334155" />
          </g>
        );

      case 'craft-publish':
        return (
          <g>
            <rect x="5" y="15" width="16" height="5" fill="#1E293B" />
            <rect x="6" y="16" width="14" height="3" fill="#0284C7" />
            <rect x="16" y="17" width="2" height="1" fill="#BAE6FD" />
            <rect x="11" y="9" width="4" height="8" fill="#38BDF8" />
            <rect x="9" y="10" width="8" height="2" fill="#7DD3FC" />
            <rect x="10" y="8" width="6" height="2" fill="#E0F2FE" />
            <rect x="12" y="6" width="2" height="2" fill="#FFFFFF" />
          </g>
        );

      case 'craft-bbs':
        return (
          <g>
            <rect x="5" y="8" width="16" height="10" fill="#181E29" />
            <rect x="6" y="9" width="14" height="8" fill="#064E3B" />
            <rect x="8" y="11" width="8" height="1" fill="#34D399" />
            <rect x="8" y="13" width="10" height="1" fill="#34D399" />
            <rect x="8" y="15" width="5" height="1" fill="#A7F3D0" />
            <rect x="15" y="15" width="2" height="1" fill="#34D399" />
            <rect x="8" y="18" width="4" height="2" fill="#181E29" />
            <rect x="9" y="18" width="2" height="1" fill="#064E3B" />
          </g>
        );

      case 'craft-help':
        return (
          <g>
            <rect x="6" y="7" width="14" height="14" fill="#181E29" />
            <rect x="7" y="8" width="12" height="12" fill="#0F766E" />
            <rect x="8" y="8" width="2" height="12" fill="#115E59" />
            <rect x="11" y="10" width="5" height="2" fill="#F0FDFA" />
            <rect x="15" y="11" width="2" height="3" fill="#F0FDFA" />
            <rect x="12" y="13" width="3" height="2" fill="#F0FDFA" />
            <rect x="12" y="15" width="2" height="1" fill="#F0FDFA" />
            <rect x="12" y="17" width="2" height="2" fill="#FDE68A" />
          </g>
        );

      case 'desktop-prefs':
      default:
        return (
          <g>
            <rect x="6" y="10" width="14" height="2" fill="#94A3B8" />
            <rect x="13" y="9" width="3" height="4" fill="#0B60A4" />
            <rect x="6" y="14" width="14" height="2" fill="#94A3B8" />
            <rect x="9" y="13" width="3" height="4" fill="#D95D11" />
            <rect x="6" y="18" width="14" height="2" fill="#94A3B8" />
            <rect x="15" y="17" width="3" height="4" fill="#059669" />
          </g>
        );
    }
  };

  return (
    <div
      style={{ width: box, height: box }}
      className={`relative inline-flex shrink-0 items-center justify-center ${
        selected ? 'scale-[1.06]' : 'group-hover:-translate-y-0.5'
      }`}
    >
      <svg
        viewBox="0 0 26 26"
        width={box}
        height={box}
        shapeRendering="crispEdges"
        aria-hidden="true"
        className={size === 'xs' ? 'pixelated block' : 'pixelated block drop-shadow-[2px_2px_0_rgba(12,16,24,0.5)]'}
      >
        {/* True 1px-Notched Pixel-Rounded Hardware Tile Outline */}
        <rect
          x="2"
          y="1"
          width="22"
          height="24"
          fill={selected ? 'var(--craft-accent-bright)' : '#181E29'}
        />
        <rect
          x="1"
          y="2"
          width="24"
          height="22"
          fill={selected ? 'var(--craft-accent-bright)' : '#181E29'}
        />
        {/* Matte Titanium Bezel (inset inside 1px rounded corners) */}
        <rect x="3" y="2" width="20" height="22" fill="#2E3B4E" />
        <rect x="2" y="3" width="22" height="20" fill="#2E3B4E" />
        <rect x="3" y="2" width="20" height="1" fill="#5B6E8A" />
        <rect x="2" y="3" width="1" height="20" fill="#5B6E8A" />
        <rect x="3" y="23" width="20" height="1" fill="#1B2331" />
        <rect x="23" y="3" width="1" height="20" fill="#1B2331" />

        {/* Recessed Ceramic Inner Face */}
        <rect x="3" y="3" width="20" height="20" fill="#181E29" />
        <rect x="4" y="4" width="18" height="18" fill="#EAF0F6" />

        {/* Color-Coded Pixel Top Index Strip */}
        <rect x="4" y="4" width="18" height="3" fill={accent.strip} />

        {/* Crisp 16-Bit Pixel Artwork */}
        {renderPixelGlyph()}
      </svg>
    </div>
  );
}
