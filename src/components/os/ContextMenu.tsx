import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';

export interface ContextMenuItem {
  id: string;
  label?: string;
  shortcut?: string;
  icon?: ReactNode;
  danger?: boolean;
  accent?: boolean;
  divider?: boolean;
  onSelect?: () => void;
}

export interface ContextMenuState {
  x: number;
  y: number;
  title?: string;
  items: ContextMenuItem[];
}

interface ContextMenuProps {
  menu: ContextMenuState | null;
  onClose: () => void;
}

export function ContextMenu({ menu, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  useLayoutEffect(() => {
    if (!menu) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const estW = menuRef.current?.offsetWidth ?? 228;
    const estH = menuRef.current?.offsetHeight ?? 240;

    const clampedX = Math.max(8, Math.min(menu.x, vw - estW - 8));
    const clampedY = Math.max(8, Math.min(menu.y, vh - estH - 8));
    setPos({ x: clampedX, y: clampedY });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleBlur = () => onClose();

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('blur', handleBlur);
    };
  }, [menu, onClose]);

  return (
    <AnimatePresence>
      {menu && (
        <motion.div
          ref={menuRef}
          role="menu"
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.1 }}
          style={{
            left: pos.x,
            top: pos.y,
          }}
          className="neu-window craft-dropdown-panel fixed z-[1350] min-w-[216px] max-w-[264px] text-xs select-none"
        >
          {menu.title && (
            <div className="craft-titlebar-active px-2.5 py-1 font-pixel text-[9px] font-bold tracking-wide text-white uppercase">
              {menu.title}
            </div>
          )}

          <div className="flex flex-col gap-0.5 p-1">
            {menu.items.map((item) =>
              item.divider ? (
                <div key={item.id} className="my-0.5 h-px bg-[var(--craft-divider)]" />
              ) : (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onClose();
                    item.onSelect?.();
                  }}
                  className={`flex w-full items-center justify-between gap-2.5 px-2.5 py-1.5 text-left font-mono-tech text-[11px] transition-colors cursor-pointer ${
                    item.danger
                      ? 'font-semibold text-[var(--craft-danger)] hover:bg-[var(--craft-danger)] hover:text-white'
                      : item.accent
                        ? 'font-bold text-[var(--craft-accent)] hover:bg-[var(--craft-accent)] hover:text-white'
                        : 'font-medium text-[var(--craft-text)] hover:bg-[var(--craft-accent)] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {item.icon && <span className="shrink-0 opacity-90">{item.icon}</span>}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.shortcut && (
                    <span className="font-mono-tech text-[10px] opacity-75 shrink-0">
                      {item.shortcut}
                    </span>
                  )}
                </button>
              )
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
