import { useId } from 'react';

interface CraftTrashIconProps {
  size?: 'xs' | 'dock' | 'sm' | 'md' | 'lg';
  count?: number;
  selected?: boolean;
  isDropTarget?: boolean;
  isOpen?: boolean;
}

const SIZE_CONFIG = {
  xs: { w: 18, h: 17 },
  dock: { w: 32, h: 30 },
  sm: { w: 46, h: 42 },
  md: { w: 58, h: 52 },
  lg: { w: 76, h: 68 },
} as const;

/**
 * Tactile matte retro-modern CRAFT OS Trash Can icon.
 * Matches the brushed aluminum / titanium-slate aesthetic of CraftSystemIcon and CraftDrawerArtwork,
 * with a sculpted hinged lid that lifts on drag-over and peeks trashed disk/paper tabs when populated.
 */
export function CraftTrashIcon({
  size = 'md',
  count = 0,
  selected = false,
  isDropTarget = false,
  isOpen = false,
}: CraftTrashIconProps) {
  const dims = SIZE_CONFIG[size];
  const uid = useId();
  const lidLifted = isDropTarget || isOpen;
  const hasItems = count > 0;

  return (
    <div
      style={{ width: dims.w, height: dims.h }}
      className={`relative inline-flex shrink-0 items-center justify-center transition-transform duration-150 ${
        isDropTarget
          ? 'scale-[1.09]'
          : selected
            ? 'scale-[1.05]'
            : 'group-hover:-translate-y-0.5'
      }`}
    >
      <svg
        viewBox="0 0 60 54"
        width={dims.w}
        height={dims.h}
        fill="none"
        aria-hidden="true"
        className="block"
      >
        <defs>
          <linearGradient id={`${uid}-body`} x1="12" y1="15" x2="48" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={isDropTarget ? '#E0F2FE' : '#E5ECF4'} />
            <stop offset="55%" stopColor={isDropTarget ? '#BAE6FD' : '#C8D4E3'} />
            <stop offset="100%" stopColor={isDropTarget ? '#7DD3FC' : '#9AA9BE'} />
          </linearGradient>
          <linearGradient id={`${uid}-lid`} x1="10" y1="6" x2="50" y2="15" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={isDropTarget ? '#38BDF8' : '#475569'} />
            <stop offset="100%" stopColor={isDropTarget ? '#0284C7' : '#253042'} />
          </linearGradient>
          <linearGradient id={`${uid}-rim`} x1="12" y1="14" x2="48" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E293B" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
        </defs>

        {/* Inner dark opening mouth (visible behind peeking items & when lid lifts) */}
        <ellipse
          cx="30"
          cy="15.5"
          rx="16.2"
          ry="2.8"
          fill={`url(#${uid}-rim)`}
        />

        {/* Peeking trashed cartridges / scraps when Trash contains items */}
        {hasItems && (
          <g className={lidLifted ? '-translate-y-[1.5px] transition-transform duration-150' : 'transition-transform duration-150'}>
            <rect
              x="17"
              y="9.2"
              width="10.5"
              height="8"
              rx="1.6"
              transform="rotate(-11 17 9.2)"
              fill="#D9264B"
              stroke="#691321"
              strokeWidth="1"
            />
            <rect
              x="18.6"
              y="10.8"
              width="6.5"
              height="2"
              rx="0.6"
              transform="rotate(-11 18.6 10.8)"
              fill="#F8FAFC"
              opacity="0.9"
            />
            {count > 1 && (
              <>
                <rect
                  x="29.5"
                  y="8.4"
                  width="11"
                  height="8.2"
                  rx="1.6"
                  transform="rotate(10 29.5 8.4)"
                  fill="#0B6AA2"
                  stroke="#083B5C"
                  strokeWidth="1"
                />
                <rect
                  x="31.2"
                  y="10.1"
                  width="6.8"
                  height="2"
                  rx="0.6"
                  transform="rotate(10 31.2 10.1)"
                  fill="#E0F2FE"
                  opacity="0.9"
                />
              </>
            )}
            {count > 2 && (
              <rect
                x="24.2"
                y="7.8"
                width="9.5"
                height="7.5"
                rx="1.5"
                transform="rotate(-2 24.2 7.8)"
                fill="#D9820B"
                stroke="#784204"
                strokeWidth="1"
              />
            )}
          </g>
        )}

        {/* Tapered Matte Aluminum Bin Body */}
        <path
          d="M13.5 16.2 H46.5 L43.4 47.4 C43.2 49.4 41.5 51 39.5 51 H20.5 C18.5 51 16.8 49.4 16.6 47.4 L13.5 16.2 Z"
          fill={`url(#${uid}-body)`}
          stroke={isDropTarget ? '#0284C7' : selected ? 'var(--craft-accent)' : '#334155'}
          strokeWidth={isDropTarget || selected ? '1.9' : '1.45'}
          strokeLinejoin="round"
        />

        {/* Specular top collar highlight */}
        <path
          d="M16 18.4 H44"
          stroke="rgba(255,255,255,0.78)"
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* Classic Workstation Vertical Flutes */}
        <path
          d="M21.2 22.5 L22.2 44.5"
          stroke="#475569"
          strokeWidth="2.1"
          strokeLinecap="round"
          opacity="0.55"
        />
        <path
          d="M27.1 22.5 L27.4 44.5"
          stroke="#475569"
          strokeWidth="2.1"
          strokeLinecap="round"
          opacity="0.55"
        />
        <path
          d="M32.9 22.5 L32.6 44.5"
          stroke="#475569"
          strokeWidth="2.1"
          strokeLinecap="round"
          opacity="0.55"
        />
        <path
          d="M38.8 22.5 L37.8 44.5"
          stroke="#475569"
          strokeWidth="2.1"
          strokeLinecap="round"
          opacity="0.55"
        />

        {/* Crisp highlight strips beside flutes */}
        <path
          d="M22.7 22.8 L23.6 44.2 M34.3 22.8 L34.0 44.2"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="0.9"
          strokeLinecap="round"
        />

        {/* Sculpted Hinged Lid — tilts open smoothly when dragging an item over Trash */}
        <g
          style={{
            transformOrigin: '14px 13px',
            transform: lidLifted ? 'translateY(-3px) rotate(-14deg)' : 'translateY(0px) rotate(0deg)',
            transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Lid Handle Arch */}
          <path
            d="M24.2 10 V7.6 C24.2 6.2 25.3 5.2 26.7 5.2 H33.3 C34.7 5.2 35.8 6.2 35.8 7.6 V10"
            stroke={isDropTarget ? '#0369A1' : '#334155'}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {/* Lid Cap */}
          <rect
            x="10.5"
            y="9.6"
            width="39"
            height="6.2"
            rx="3.1"
            fill={`url(#${uid}-lid)`}
            stroke={isDropTarget ? '#0284C7' : '#1E293B'}
            strokeWidth="1.35"
          />
          {/* Top specular rim on lid */}
          <path
            d="M14.5 11.4 H45.5"
            stroke="rgba(255,255,255,0.32)"
            strokeWidth="1"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </div>
  );
}
