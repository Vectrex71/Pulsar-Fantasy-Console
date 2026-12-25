interface CraftSystemIconProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
}

const SIZE_CONFIG = {
  xs: { w: 22, h: 20 },
  sm: { w: 46, h: 42 },
  md: { w: 58, h: 52 },
  lg: { w: 76, h: 68 },
} as const;

/**
 * Crisp 16-bit Pixel-Art Home Computer Workstation Icon (`shapeRendering="crispEdges"`).
 * Authentic 80s/90s boxy CRT monitor + floppy-slot desktop tower chassis with
 * Workbench mini-windows and square hardware LEDs — zero rounded mush or glass glare.
 */
export function CraftSystemIcon({ size = 'md', selected = false }: CraftSystemIconProps) {
  const dims = SIZE_CONFIG[size];

  return (
    <div
      style={{ width: dims.w, height: dims.h }}
      className={`relative inline-flex shrink-0 items-center justify-center ${
        selected ? 'scale-[1.06]' : 'group-hover:-translate-y-0.5'
      }`}
    >
      <svg
        viewBox="0 0 32 29"
        width={dims.w}
        height={dims.h}
        shapeRendering="crispEdges"
        aria-hidden="true"
        className={size === 'xs' ? 'pixelated block' : 'pixelated block drop-shadow-[2px_2px_0_rgba(12,16,24,0.55)]'}
      >
        {/* Outer Monitor Chassis + 1px dark ink outline */}
        <rect
          x="3"
          y="1"
          width="26"
          height="19"
          fill={selected ? 'var(--craft-accent-bright)' : '#181E29'}
        />
        {/* Putty / Steel Monitor Bezel */}
        <rect x="4" y="2" width="24" height="17" fill="#D5CCB8" />
        {/* Crisp top-left highlight & bottom-right bevel */}
        <rect x="4" y="2" width="24" height="1" fill="#F7F2E4" />
        <rect x="4" y="2" width="1" height="17" fill="#F7F2E4" />
        <rect x="4" y="18" width="24" height="1" fill="#948972" />
        <rect x="27" y="2" width="1" height="17" fill="#948972" />

        {/* Recessed Monitor Inner Bezel */}
        <rect x="6" y="4" width="20" height="13" fill="#1E293B" />
        {/* CRT Display Glass (Classic Cobalt Workbench Blue) */}
        <rect x="7" y="5" width="18" height="11" fill="#1D4ED8" />

        {/* Mini Workbench Window 1 */}
        <rect x="8" y="6" width="9" height="6" fill="#F1F5F9" />
        <rect x="8" y="6" width="9" height="2" fill="#0F172A" />
        <rect x="9" y="9" width="5" height="1" fill="#D95D11" />
        <rect x="9" y="11" width="6" height="1" fill="#475569" />

        {/* Mini Terminal Window 2 */}
        <rect x="14" y="9" width="10" height="6" fill="#0F172A" />
        <rect x="15" y="10" width="8" height="1" fill="#38BDF8" />
        <rect x="15" y="12" width="2" height="2" fill="#38BDF8" />
        <rect x="18" y="12" width="4" height="1" fill="#F8FAFC" />

        {/* Pedestal Stand */}
        <rect x="11" y="20" width="10" height="2" fill="#181E29" />
        <rect x="12" y="20" width="8" height="1" fill="#64748B" />

        {/* Desktop Computer Base Chassis */}
        <rect
          x="1"
          y="21"
          width="30"
          height="7"
          fill={selected ? 'var(--craft-accent-bright)' : '#181E29'}
        />
        <rect x="2" y="22" width="28" height="5" fill="#C4B9A2" />
        <rect x="2" y="22" width="28" height="1" fill="#F7F2E4" />
        <rect x="2" y="26" width="28" height="1" fill="#857964" />

        {/* Left Cooling Louvers */}
        <rect x="4" y="24" width="1" height="2" fill="#4A4337" />
        <rect x="6" y="24" width="1" height="2" fill="#4A4337" />
        <rect x="8" y="24" width="1" height="2" fill="#4A4337" />

        {/* 3.5" Floppy Slot */}
        <rect x="11" y="24" width="11" height="2" fill="#181E29" />
        <rect x="13" y="24" width="7" height="1" fill="#D95D11" />

        {/* Hardware Power & FDD LEDs */}
        <rect x="24" y="24" width="2" height="1" fill="#22C55E" />
        <rect x="27" y="24" width="2" height="1" fill="#F97316" />
      </svg>
    </div>
  );
}
