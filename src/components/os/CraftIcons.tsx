interface CraftIconProps {
  iconKey: string;
  size?: number;
  className?: string;
}

/**
 * Hand-crafted 16×16 16-bit Pixel-Art OS Icons (`shapeRendering="crispEdges"`).
 * Zero thin Web2 Lucide strokes — crisp bitmap glyphs for titlebars, taskbar, and menus.
 */
export function CraftAppIcon({ iconKey, size = 16, className = '' }: CraftIconProps) {
  const renderPixelGlyph = () => {
    switch (iconKey) {
      case 'system':
      case 'drive':
        return (
          <g>
            {/* 16-bit Workstation / Hard Drive */}
            <rect x="2" y="2" width="12" height="8" fill="#1E293B" />
            <rect x="3" y="3" width="10" height="6" fill="#0B60A4" />
            <rect x="4" y="4" width="5" height="3" fill="#F8FAFC" />
            <rect x="1" y="11" width="14" height="3" fill="#475569" />
            <rect x="3" y="12" width="5" height="1" fill="#0F172A" />
            <rect x="11" y="12" width="2" height="1" fill="#22C55E" />
          </g>
        );
      case 'project':
        return (
          <g>
            {/* 3.5" Cartridge / Disk Project Info */}
            <rect x="2" y="2" width="11" height="12" fill="#2052A8" />
            <rect x="12" y="2" width="2" height="2" fill="transparent" />
            <rect x="4" y="2" width="7" height="4" fill="#CBD5E1" />
            <rect x="8" y="3" width="2" height="2" fill="#1E293B" />
            <rect x="4" y="8" width="8" height="5" fill="#F8FAFC" />
            <rect x="5" y="9" width="6" height="1" fill="#D95D11" />
            <rect x="5" y="11" width="4" height="1" fill="#334155" />
          </g>
        );
      case 'stage':
        return (
          <g>
            {/* CRT Monitor + Boing Ball */}
            <rect x="1" y="2" width="14" height="10" fill="#1E293B" />
            <rect x="2" y="3" width="12" height="8" fill="#0F172A" />
            <rect x="6" y="4" width="4" height="4" fill="#FFFFFF" />
            <rect x="6" y="4" width="2" height="2" fill="#EF4444" />
            <rect x="8" y="6" width="2" height="2" fill="#EF4444" />
            <rect x="2" y="9" width="12" height="2" fill="#1D4ED8" />
            <rect x="5" y="12" width="6" height="2" fill="#475569" />
          </g>
        );
      case 'paint':
        return (
          <g>
            {/* Pixel Palette & Brush */}
            <rect x="2" y="3" width="10" height="10" fill="#F8FAFC" />
            <rect x="1" y="5" width="1" height="6" fill="#334155" />
            <rect x="12" y="4" width="1" height="5" fill="#334155" />
            <rect x="3" y="4" width="2" height="2" fill="#EF4444" />
            <rect x="6" y="4" width="2" height="2" fill="#F59E0B" />
            <rect x="9" y="5" width="2" height="2" fill="#10B981" />
            <rect x="3" y="8" width="2" height="2" fill="#2563EB" />
            {/* Diagonal Pixel Brush */}
            <rect x="12" y="6" width="2" height="2" fill="#D95D11" />
            <rect x="10" y="8" width="2" height="2" fill="#78350F" />
            <rect x="8" y="10" width="2" height="2" fill="#78350F" />
            <rect x="6" y="12" width="2" height="2" fill="#EF4444" />
          </g>
        );
      case 'assets':
        return (
          <g>
            {/* 4-Quad Asset Bin */}
            <rect x="2" y="2" width="12" height="12" fill="#1E293B" />
            <rect x="3" y="3" width="4" height="4" fill="#FB7185" />
            <rect x="9" y="3" width="4" height="4" fill="#34D399" />
            <rect x="3" y="9" width="4" height="4" fill="#F472B6" />
            <rect x="9" y="9" width="4" height="4" fill="#38BDF8" />
          </g>
        );
      case 'blocks':
        return (
          <g>
            {/* Snapped Event & Action Code Blocks */}
            <rect x="2" y="2" width="10" height="4" fill="#D97706" />
            <rect x="4" y="6" width="3" height="1" fill="#D97706" />
            <rect x="2" y="7" width="12" height="4" fill="#0B60A4" />
            <rect x="4" y="11" width="3" height="1" fill="#0B60A4" />
            <rect x="2" y="12" width="9" height="3" fill="#059669" />
          </g>
        );
      case 'sound':
        return (
          <g>
            {/* Chunky Chiptune Note */}
            <rect x="5" y="2" width="8" height="2" fill="#059669" />
            <rect x="5" y="4" width="2" height="8" fill="#1E293B" />
            <rect x="11" y="4" width="2" height="6" fill="#1E293B" />
            <rect x="2" y="10" width="4" height="3" fill="#10B981" />
            <rect x="8" y="8" width="4" height="3" fill="#10B981" />
          </g>
        );
      case 'sfx':
        return (
          <g>
            {/* Chunky Retro SFX Spark */}
            <rect x="7" y="1" width="5" height="3" fill="#D97706" />
            <rect x="5" y="4" width="5" height="3" fill="#F59E0B" />
            <rect x="3" y="7" width="10" height="2" fill="#FBBF24" />
            <rect x="6" y="9" width="5" height="3" fill="#F59E0B" />
            <rect x="4" y="12" width="4" height="3" fill="#B45309" />
          </g>
        );
      case 'wave':
        return (
          <g>
            {/* Mini Waveform Scope + Trim Bars */}
            <rect x="1" y="2" width="14" height="12" fill="#0F172A" />
            <rect x="2" y="2" width="1" height="12" fill="#FBBF24" />
            <rect x="13" y="2" width="1" height="12" fill="#FBBF24" />
            <rect x="4" y="6" width="1" height="4" fill="#38BDF8" />
            <rect x="6" y="4" width="1" height="8" fill="#7DD3FC" />
            <rect x="8" y="5" width="1" height="6" fill="#38BDF8" />
            <rect x="10" y="3" width="1" height="10" fill="#7DD3FC" />
            <rect x="12" y="6" width="1" height="4" fill="#38BDF8" />
          </g>
        );
      case 'monitor':
        return (
          <g>
            {/* Oscilloscope Trace */}
            <rect x="1" y="2" width="14" height="12" fill="#0F172A" />
            <rect x="2" y="8" width="3" height="1" fill="#38BDF8" />
            <rect x="5" y="5" width="2" height="4" fill="#38BDF8" />
            <rect x="7" y="9" width="2" height="3" fill="#22C55E" />
            <rect x="9" y="4" width="2" height="6" fill="#38BDF8" />
            <rect x="11" y="8" width="3" height="1" fill="#38BDF8" />
          </g>
        );
      case 'store':
        return (
          <g>
            {/* Cartridge Shop Awning */}
            <rect x="2" y="2" width="12" height="3" fill="#D95D11" />
            <rect x="4" y="2" width="2" height="3" fill="#FEF3C7" />
            <rect x="10" y="2" width="2" height="3" fill="#FEF3C7" />
            <rect x="3" y="5" width="10" height="9" fill="#F8FAFC" />
            <rect x="4" y="7" width="4" height="4" fill="#38BDF8" />
            <rect x="9" y="7" width="3" height="7" fill="#334155" />
          </g>
        );
      case 'publish':
        return (
          <g>
            {/* Disk Upload / Launch Arrow */}
            <rect x="2" y="10" width="12" height="4" fill="#1E293B" />
            <rect x="3" y="11" width="10" height="2" fill="#38BDF8" />
            <rect x="10" y="11" width="2" height="2" fill="#FFFFFF" />
            <rect x="7" y="4" width="2" height="7" fill="#0EA5E9" />
            <rect x="6" y="3" width="4" height="2" fill="#38BDF8" />
            <rect x="5" y="4" width="2" height="2" fill="#38BDF8" />
            <rect x="9" y="4" width="2" height="2" fill="#38BDF8" />
            <rect x="7" y="2" width="2" height="2" fill="#E0F2FE" />
          </g>
        );
      case 'bbs':
        return (
          <g>
            {/* Retro CRT Terminal Speech Bubble */}
            <rect x="1" y="2" width="14" height="10" fill="#0F172A" />
            <rect x="2" y="3" width="12" height="8" fill="#064E3B" />
            <rect x="4" y="5" width="6" height="1" fill="#34D399" />
            <rect x="4" y="7" width="8" height="1" fill="#34D399" />
            <rect x="4" y="9" width="4" height="1" fill="#A7F3D0" />
            <rect x="4" y="12" width="3" height="2" fill="#0F172A" />
            <rect x="5" y="12" width="1" height="1" fill="#064E3B" />
          </g>
        );
      case 'help':
        return (
          <g>
            {/* Vintage Beige Reference Manual Book */}
            <rect x="2" y="1" width="12" height="14" fill="#2A2118" />
            <rect x="3" y="2" width="10" height="12" fill="#E6D9BE" />
            <rect x="3" y="2" width="2" height="12" fill="#9C8460" />
            <rect x="7" y="4" width="4" height="1" fill="#3B2F20" />
            <rect x="10" y="5" width="1" height="2" fill="#3B2F20" />
            <rect x="8" y="7" width="2" height="1" fill="#3B2F20" />
            <rect x="8" y="8" width="1" height="2" fill="#3B2F20" />
            <rect x="8" y="11" width="1" height="1" fill="#B45309" />
          </g>
        );
      case 'prefs':
        return (
          <g>
            {/* Hardware Sliders */}
            <rect x="2" y="3" width="12" height="2" fill="#64748B" />
            <rect x="8" y="2" width="3" height="4" fill="#0B60A4" />
            <rect x="2" y="7" width="12" height="2" fill="#64748B" />
            <rect x="4" y="6" width="3" height="4" fill="#D95D11" />
            <rect x="2" y="11" width="12" height="2" fill="#64748B" />
            <rect x="9" y="10" width="3" height="4" fill="#059669" />
          </g>
        );
      case 'font':
        return (
          <g>
            {/* Bitmap Pixel 'A' */}
            <rect x="5" y="2" width="6" height="2" fill="#1E293B" />
            <rect x="3" y="4" width="2" height="10" fill="#1E293B" />
            <rect x="11" y="4" width="2" height="10" fill="#1E293B" />
            <rect x="5" y="7" width="6" height="2" fill="#DB2777" />
          </g>
        );
      case 'text':
        return (
          <g>
            {/* Text Sheet */}
            <rect x="3" y="1" width="10" height="14" fill="#F8FAFC" />
            <rect x="4" y="3" width="6" height="2" fill="#7C3AED" />
            <rect x="4" y="7" width="8" height="1" fill="#334155" />
            <rect x="4" y="9" width="8" height="1" fill="#334155" />
            <rect x="4" y="11" width="5" height="1" fill="#334155" />
          </g>
        );
      case 'trash':
        return (
          <g>
            {/* Pixel Trash Bin */}
            <rect x="5" y="1" width="6" height="2" fill="#475569" />
            <rect x="2" y="3" width="12" height="2" fill="#1E293B" />
            <rect x="3" y="5" width="10" height="9" fill="#64748B" />
            <rect x="5" y="6" width="1" height="6" fill="#0F172A" />
            <rect x="8" y="6" width="1" height="6" fill="#0F172A" />
            <rect x="10" y="6" width="1" height="6" fill="#0F172A" />
          </g>
        );
      case 'palette':
        return (
          <g>
            <rect x="2" y="2" width="6" height="6" fill="#EF4444" />
            <rect x="8" y="2" width="6" height="6" fill="#F59E0B" />
            <rect x="2" y="8" width="6" height="6" fill="#2563EB" />
            <rect x="8" y="8" width="6" height="6" fill="#10B981" />
          </g>
        );
      case 'copper':
        return (
          <g>
            <rect x="1" y="2" width="14" height="3" fill="#1D4ED8" />
            <rect x="1" y="5" width="14" height="3" fill="#38BDF8" />
            <rect x="1" y="8" width="14" height="3" fill="#F59E0B" />
            <rect x="1" y="11" width="14" height="3" fill="#EF4444" />
          </g>
        );
      default:
        return (
          <g>
            {/* Cartridge Chip / Tool */}
            <rect x="2" y="3" width="12" height="10" fill="#1E293B" />
            <rect x="4" y="5" width="8" height="6" fill="#38BDF8" />
            <rect x="6" y="7" width="4" height="2" fill="#FFFFFF" />
          </g>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`pixelated block shrink-0 ${className}`}
    >
      {renderPixelGlyph()}
    </svg>
  );
}
