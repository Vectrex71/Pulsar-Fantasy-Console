import { X } from 'lucide-react';
import type { CartridgeShellColor, DesktopShortcut, ShortcutPosition } from '../../types/craft';
import { CraftCartridgeIcon, resolveCartridgeVariant } from './CraftCartridgeIcon';
import { CraftSystemIcon } from './CraftSystemIcon';
import { CraftToolIcon } from './CraftToolIcon';

interface DesktopIconProps {
  shortcut: DesktopShortcut;
  position: ShortcutPosition;
  selected: boolean;
  cartridgeColor?: CartridgeShellColor;
  onPointerDownIcon: (e: React.PointerEvent<HTMLDivElement>) => void;
  onOpen: () => void;
  onRemoveTool?: () => void;
  onContextMenu?: (e: React.MouseEvent<HTMLDivElement>) => void;
  location?: 'sidebar' | 'desktop';
}

export function DesktopIcon({
  shortcut,
  position,
  selected,
  cartridgeColor,
  onPointerDownIcon,
  onOpen,
  onRemoveTool,
  onContextMenu,
  location = 'desktop',
}: DesktopIconProps) {
  return (
    <div
      role="button"
      tabIndex={0}
      data-desktop-icon="true"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button[data-remove-icon]')) return;
        e.stopPropagation();
        onPointerDownIcon(e);
      }}
      onContextMenu={(e) => {
        if (!onContextMenu) return;
        e.preventDefault();
        e.stopPropagation();
        onContextMenu(e);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      style={{
        transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
      }}
      className={`group absolute left-0 top-0 z-10 flex w-[96px] flex-col items-center gap-1 border-2 px-1 py-1 select-none outline-none cursor-grab active:cursor-grabbing transition-colors ${
        selected
          ? 'border-[var(--craft-select-border)] bg-[var(--craft-select-bg)]'
          : 'border-transparent hover:bg-white/15'
      }`}
    >
      <div className="relative flex h-[58px] items-center justify-center">
        {shortcut.id === 'craft-system' ? (
          <CraftSystemIcon size="md" selected={selected} />
        ) : shortcut.isStoreTool || shortcut.isProjectDisk ? (
          <CraftCartridgeIcon
            iconKey={shortcut.iconKey}
            variant={resolveCartridgeVariant(
              shortcut.id,
              false,
              undefined,
              shortcut.cartridgeColor ?? cartridgeColor
            )}
            coverDataUrl={shortcut.coverDataUrl}
            size="md"
            selected={selected}
          />
        ) : (
          <CraftToolIcon appId={shortcut.id} size="md" selected={selected} />
        )}

        {(shortcut.isStoreTool || shortcut.isProjectDisk) && onRemoveTool && (
          <button
            type="button"
            data-remove-icon="true"
            onClick={(e) => {
              e.stopPropagation();
              onRemoveTool();
            }}
            className="absolute -right-2 -top-1 hidden h-5 w-5 items-center justify-center border border-[var(--craft-ink-border)] bg-[var(--craft-elevated)] text-[var(--craft-text-muted)] shadow-[2px_2px_0_rgba(0,0,0,0.3)] hover:bg-[var(--craft-danger)] hover:text-white group-hover:flex cursor-pointer"
            title={location === 'sidebar' ? 'Unpin from sidebar' : 'Remove from desktop'}
            aria-label={
              location === 'sidebar'
                ? `Unpin ${shortcut.label} from sidebar`
                : `Remove ${shortcut.label} from desktop`
            }
          >
            <X size={11} />
          </button>
        )}
      </div>

      <span
        style={
          selected
            ? { backgroundColor: 'var(--craft-accent)', color: '#FFFFFF' }
            : {
                backgroundColor: 'var(--craft-icon-label-bg)',
                color: 'var(--craft-icon-label-text)',
              }
        }
        className="max-w-full truncate border border-[var(--craft-ink-border)] px-1.5 py-0.5 text-center font-pixel text-[9px] font-bold uppercase leading-tight shadow-[2px_2px_0_rgba(16,20,28,0.28)] transition-colors"
      >
        {shortcut.label}
      </span>
    </div>
  );
}
