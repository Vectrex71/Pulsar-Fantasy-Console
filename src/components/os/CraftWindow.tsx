import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';
import type { CraftTheme, WindowState, WindowTransitionKind } from '../../types/craft';
import {
  CRAFT_BORDER_TOTAL,
  CRAFT_SCREEN_H,
  CRAFT_SCREEN_W,
  CRAFT_TITLEBAR_H,
} from '../../os/hardwareDisplay';
import { getAppColorIdentity } from '../../lib/appColorIdentity';
import { CraftAppIcon } from './CraftIcons';
import {
  PixelCloseIcon,
  PixelFullscreenIcon,
  PixelMaximizeIcon,
  PixelMinimizeIcon,
  PixelRestoreIcon,
} from './PixelChromeIcons';
import type { WindowDodgeState } from '../../os/hooks/useWindowManager';

interface CraftWindowProps {
  win: WindowState;
  iconKey: string;
  isFocused: boolean;
  onFocus: () => void;
  onClose: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onMove: (x: number, y: number) => void;
  onResize: (width: number, height: number) => void;
  onTitleContextMenu?: (e: React.MouseEvent<HTMLDivElement>) => void;
  headerExtra?: ReactNode;
  flush?: boolean;
  fluidHost?: boolean;
  fixedSize?: boolean;
  allowFullscreen?: boolean;
  isFullscreen?: boolean;
  onEnterFullscreen?: (useNativeBrowserFs?: boolean) => void;
  onExitFullscreen?: () => void;
  onCycleFullscreen?: (direction: -1 | 1) => void;
  dodgeState?: WindowDodgeState;
  consoleWidth?: number;
  consoleHeight?: number;
  theme?: CraftTheme;
  wobblyWindows?: boolean;
  children: ReactNode;
}

const SNAP_OPEN = { duration: 0.09, ease: 'easeOut' as const };
const SNAP_RESTORE = { duration: 0.1, ease: 'easeOut' as const };
const SNAP_ZOOM = { duration: 0.08, ease: 'easeOut' as const };
const DODGE_PART_SPRING = { type: 'spring' as const, stiffness: 460, damping: 28, mass: 0.72 };
const DODGE_SETTLE_SPRING = { type: 'spring' as const, stiffness: 300, damping: 26, mass: 0.85 };

function isEditableTarget(el: Element | null): boolean {
  if (!el) return false;
  if (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  ) {
    return true;
  }
  return el instanceof HTMLElement && el.isContentEditable;
}

function getTaskbarDelta(
  winId: string,
  winX: number,
  winY: number,
  winWidth: number,
  winHeight: number,
  fallbackViewportH: number
): { dx: number; dy: number } {
  if (typeof document !== 'undefined') {
    const escapedId =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(winId)
        : winId.replace(/"/g, '\\"');
    const btn = document.querySelector<HTMLElement>(`[data-taskbar-win="${escapedId}"]`);
    const desktop = document.querySelector<HTMLElement>('[data-craft-desktop="true"]');
    if (btn && desktop) {
      const btnRect = btn.getBoundingClientRect();
      const deskRect = desktop.getBoundingClientRect();
      const winCenterX = deskRect.left + winX + winWidth / 2;
      const winCenterY = deskRect.top + winY + winHeight / 2;
      const targetX = btnRect.left + btnRect.width / 2;
      const targetY = btnRect.top + btnRect.height / 2;
      return {
        dx: Math.round(targetX - winCenterX),
        dy: Math.round(targetY - winCenterY),
      };
    }
  }
  return {
    dx: 0,
    dy: Math.max(220, fallbackViewportH - winY - winHeight * 0.5),
  };
}

export function CraftWindow({
  win,
  iconKey,
  isFocused,
  onFocus,
  onClose,
  onMinimize,
  onToggleMaximize,
  onMove,
  onResize,
  onTitleContextMenu,
  headerExtra,
  flush = false,
  fluidHost = false,
  fixedSize = false,
  allowFullscreen = true,
  isFullscreen = false,
  onEnterFullscreen,
  onExitFullscreen,
  onCycleFullscreen,
  dodgeState,
  consoleWidth,
  consoleHeight,
  theme,
  wobblyWindows = true,
  children,
}: CraftWindowProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const lastFsToggleAtRef = useRef(0);
  const fsKeyLockRef = useRef(false);

  const [isInteracting, setIsInteracting] = useState(false);
  const [showFsHint, setShowFsHint] = useState(false);
  const [screenSize, setScreenSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  // Subtle Picotron-style wobbly window spring physics (anchored to cursor grip spot)
  const wobbleSkewXTarget = useMotionValue(0);
  const wobbleSkewYTarget = useMotionValue(0);
  const wobbleRotateTarget = useMotionValue(0);
  const wobbleSpringCfg = { stiffness: 320, damping: 16, mass: 0.55 };
  const wobbleSkewX = useSpring(wobbleSkewXTarget, wobbleSpringCfg);
  const wobbleSkewY = useSpring(wobbleSkewYTarget, wobbleSpringCfg);
  const wobbleRotate = useSpring(wobbleRotateTarget, wobbleSpringCfg);
  const [wobbleOrigin, setWobbleOrigin] = useState<string>('50% 18px');
  const wobbleIdleTimerRef = useRef<number | null>(null);
  const wobblyEnabledRef = useRef(wobblyWindows);
  wobblyEnabledRef.current = wobblyWindows;

  const resetWobble = useCallback(() => {
    if (wobbleIdleTimerRef.current !== null) {
      window.clearTimeout(wobbleIdleTimerRef.current);
      wobbleIdleTimerRef.current = null;
    }
    wobbleSkewXTarget.set(0);
    wobbleSkewYTarget.set(0);
    wobbleRotateTarget.set(0);
  }, [wobbleSkewXTarget, wobbleSkewYTarget, wobbleRotateTarget]);

  useEffect(() => {
    if (!wobblyWindows || isFullscreen) {
      resetWobble();
    }
  }, [wobblyWindows, isFullscreen, resetWobble]);

  // Built-in Fullscreen contract (Ctrl+F toggles Fullscreen across all OS/Studio tools & Console apps;
  // plain F also enters Fullscreen on Console/Stage apps; ESC or Ctrl+F returns to window)
  const viewportH = Math.max(300, screenSize.h - 80);

  useEffect(() => {
    const onViewportChange = () => {
      setScreenSize({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onViewportChange);
    document.addEventListener('fullscreenchange', onViewportChange);
    return () => {
      window.removeEventListener('resize', onViewportChange);
      document.removeEventListener('fullscreenchange', onViewportChange);
    };
  }, []);

  useEffect(() => {
    if (!isFullscreen) {
      setShowFsHint(false);
    }
  }, [isFullscreen]);

  const enterFullscreen = useCallback(
    (useNativeBrowserFs = false) => {
      if (!allowFullscreen) return;
      lastFsToggleAtRef.current = performance.now();
      onEnterFullscreen?.(useNativeBrowserFs);

      // Show our subtle internal ESC / Ctrl+F hint only for the first 2 fullscreen sessions
      let shouldShowHint = false;
      try {
        const seen = Number(window.localStorage.getItem('vico64_fs_hint_count') ?? '0') || 0;
        if (seen < 2) {
          shouldShowHint = true;
          window.localStorage.setItem('vico64_fs_hint_count', String(seen + 1));
        }
      } catch {
        shouldShowHint = false;
      }

      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current);
        hintTimerRef.current = null;
      }
      setShowFsHint(shouldShowHint);
      if (shouldShowHint) {
        hintTimerRef.current = window.setTimeout(() => {
          setShowFsHint(false);
          hintTimerRef.current = null;
        }, 2200);
      }
    },
    [allowFullscreen, onEnterFullscreen]
  );

  const exitFullscreen = useCallback(() => {
    lastFsToggleAtRef.current = performance.now();
    setShowFsHint(false);
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    onExitFullscreen?.();
  }, [onExitFullscreen]);

  // Global built-in keyboard contract:
  // - Ctrl+F (or Cmd+F) toggles Fullscreen on any focused allowed window
  // - ESC or Ctrl+F exits Fullscreen back to normal window (respecting local open modals/menus first)
  // - Ctrl+ArrowLeft / Ctrl+ArrowRight cycles across open Fullscreen-capable windows while staying in Fullscreen
  // - Plain F also enters Fullscreen on Console/Stage windows when not typing
  useEffect(() => {
    const FS_TOGGLE_COOLDOWN_MS = 450;

    const onKeyDown = (e: KeyboardEvent) => {
      const isFKey = e.key.toLowerCase() === 'f' || e.code === 'KeyF';
      const isCtrlF =
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        !e.shiftKey &&
        isFKey;

      if (isFullscreen) {
        if (
          e.ctrlKey &&
          !e.metaKey &&
          !e.altKey &&
          !e.shiftKey &&
          (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
          !isEditableTarget(document.activeElement)
        ) {
          e.preventDefault();
          e.stopPropagation();
          if (e.repeat) return;
          onCycleFullscreen?.(e.key === 'ArrowLeft' ? -1 : 1);
          return;
        }
        if (e.key === 'Escape') {
          const hasOpenContextMenu = Boolean(document.querySelector('[role="menu"]'));
          const hasLocalEscTrap = Boolean(
            sectionRef.current?.querySelector('[data-esc-local="true"]') ||
            document.querySelector(
              '.blocklyDropDownDiv[style*="display: block"], .blocklyWidgetDiv[style*="display: block"]'
            )
          );
          if (hasOpenContextMenu || hasLocalEscTrap) {
            return;
          }
          e.preventDefault();
          e.stopPropagation();
          exitFullscreen();
          return;
        }
        if (isCtrlF) {
          e.preventDefault();
          e.stopPropagation();
          if (e.repeat || fsKeyLockRef.current) return;
          if (performance.now() - lastFsToggleAtRef.current < FS_TOGGLE_COOLDOWN_MS) return;
          fsKeyLockRef.current = true;
          exitFullscreen();
        }
        return;
      }

      if (!isFocused || !allowFullscreen) return;

      if (isCtrlF) {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat || fsKeyLockRef.current) return;
        if (performance.now() - lastFsToggleAtRef.current < FS_TOGGLE_COOLDOWN_MS) return;
        fsKeyLockRef.current = true;
        enterFullscreen();
        return;
      }

      if (
        !fluidHost &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        !isEditableTarget(document.activeElement) &&
        isFKey
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat || fsKeyLockRef.current) return;
        if (performance.now() - lastFsToggleAtRef.current < FS_TOGGLE_COOLDOWN_MS) return;
        fsKeyLockRef.current = true;
        enterFullscreen();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'f' ||
        e.code === 'KeyF' ||
        e.key === 'Control' ||
        e.key === 'Meta'
      ) {
        fsKeyLockRef.current = false;
      }
    };

    const onWindowBlur = () => {
      fsKeyLockRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [
    allowFullscreen,
    fluidHost,
    isFocused,
    isFullscreen,
    enterFullscreen,
    exitFullscreen,
    onCycleFullscreen,
  ]);

  // Ensure timers clean up if the window closes or unmounts
  useEffect(() => {
    return () => {
      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current);
      }
      if (wobbleIdleTimerRef.current !== null) {
        window.clearTimeout(wobbleIdleTimerRef.current);
      }
    };
  }, []);

  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    lastX: number;
    lastY: number;
    lastT: number;
    grabFracX: number;
  } | null>(null);

  const handleTitlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isFullscreen) return;
    if ((e.target as HTMLElement).closest('button')) return;
    onFocus();
    if (e.button !== 0) return;
    setIsInteracting(true);

    const rect = sectionRef.current?.getBoundingClientRect();
    const grabFracX =
      rect && rect.width > 0
        ? Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
        : 0.5;
    setWobbleOrigin(`${Math.round(grabFracX * 100)}% 18px`);

    const now = performance.now();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: win.x,
      origY: win.y,
      lastX: e.clientX,
      lastY: e.clientY,
      lastT: now,
      grabFracX,
    };

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let moveRafId: number | null = null;
    let pendingX = win.x;
    let pendingY = win.y;
    let hasPendingMove = false;

    const handleMove = (moveEvent: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = moveEvent.clientX - drag.startX;
      const dy = moveEvent.clientY - drag.startY;
      const maxX = Math.max(0, window.innerWidth - 140);
      const maxY = Math.max(0, window.innerHeight - 120);
      pendingX = Math.max(-win.width + 140, Math.min(maxX, drag.origX + dx));
      pendingY = Math.max(0, Math.min(maxY, drag.origY + dy));
      hasPendingMove = true;
      if (moveRafId === null) {
        moveRafId = window.requestAnimationFrame(() => {
          moveRafId = null;
          if (hasPendingMove) {
            hasPendingMove = false;
            onMove(pendingX, pendingY);
          }
        });
      }

      if (wobblyEnabledRef.current && !reducedMotion) {
        const t = performance.now();
        const dt = Math.max(8, t - drag.lastT);
        // Velocity in px per 16.6ms frame for crisp, frame-rate-independent wobble
        const vx = ((moveEvent.clientX - drag.lastX) / dt) * 16.6;
        const vy = ((moveEvent.clientY - drag.lastY) / dt) * 16.6;
        drag.lastX = moveEvent.clientX;
        drag.lastY = moveEvent.clientY;
        drag.lastT = t;

        const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
        const lever = drag.grabFracX - 0.5;
        // Dragging right (vx > 0) makes bottom lag left -> negative skewX + positive rotate
        wobbleSkewXTarget.set(clamp(-vx * 0.16, -8.5, 8.5));
        wobbleSkewYTarget.set(clamp(lever * vy * 0.055, -2.0, 2.0));
        wobbleRotateTarget.set(clamp(vx * 0.042 + lever * vy * 0.095, -3.2, 3.2));

        if (wobbleIdleTimerRef.current !== null) {
          window.clearTimeout(wobbleIdleTimerRef.current);
        }
        wobbleIdleTimerRef.current = window.setTimeout(() => {
          wobbleIdleTimerRef.current = null;
          wobbleSkewXTarget.set(0);
          wobbleSkewYTarget.set(0);
          wobbleRotateTarget.set(0);
        }, 55);
      }
    };

    const handleUp = () => {
      if (moveRafId !== null) {
        window.cancelAnimationFrame(moveRafId);
        moveRafId = null;
      }
      if (hasPendingMove) {
        hasPendingMove = false;
        onMove(pendingX, pendingY);
      }
      dragRef.current = null;
      setIsInteracting(false);
      resetWobble();
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!fluidHost || fixedSize || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    onFocus();
    setIsInteracting(true);

    const startX = e.clientX;
    const startY = e.clientY;
    const origW = win.width;
    const origH = win.height;
    const desktopEl = document.querySelector<HTMLElement>('[data-craft-desktop="true"]');
    const maxW = desktopEl
      ? Math.max(win.minWidth, desktopEl.clientWidth - win.x - 8)
      : Math.max(win.minWidth, window.innerWidth - win.x - 8);
    const maxH = desktopEl
      ? Math.max(win.minHeight, desktopEl.clientHeight - win.y - 8)
      : Math.max(win.minHeight, window.innerHeight - 80 - win.y - 8);

    const handleMove = (moveEvent: PointerEvent) => {
      const nextW = Math.max(win.minWidth, Math.min(maxW, Math.round(origW + (moveEvent.clientX - startX))));
      const nextH = Math.max(win.minHeight, Math.min(maxH, Math.round(origH + (moveEvent.clientY - startY))));
      onResize(nextW, nextH);
    };

    const handleUp = () => {
      setIsInteracting(false);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  // Windowed: strict integer 1× or 2× when it fits, clamped proportionally if taller/wider than viewport.
  // Fullscreen: crisp aspect-locked fill of the full monitor/viewport.
  const screenW = consoleWidth ?? CRAFT_SCREEN_W;
  const screenH = consoleHeight ?? CRAFT_SCREEN_H;
  const maxInnerW = Math.max(1, win.width - CRAFT_BORDER_TOTAL);
  const maxInnerH = Math.max(1, win.height - CRAFT_TITLEBAR_H - CRAFT_BORDER_TOTAL);
  const fitScale = Math.min(maxInnerW / screenW, maxInnerH / screenH);
  const consoleScale = isFullscreen
    ? Math.max(1, Math.min(screenSize.w / screenW, screenSize.h / screenH))
    : win.isMaximized
      ? Math.max(1, Math.min(2, fitScale))
      : Math.min(1, fitScale);

  const colorIdentity = getAppColorIdentity(win.id, theme);
  const useLightTitlebar = isFocused && colorIdentity.isLightTitlebar;
  const titlebarBtnClass = useLightTitlebar ? 'craft-titlebar-btn-light' : 'craft-titlebar-btn';
  const isRestoringFromTaskbar = win.lastAction === 'restore';
  const restoreDelta = isRestoringFromTaskbar
    ? getTaskbarDelta(win.id, win.x, win.y, win.width, win.height, viewportH)
    : null;

  return (
    <motion.section
      ref={sectionRef}
      onPointerDownCapture={onFocus}
      onPointerDown={onFocus}
      aria-label={win.title}
      style={
        isFullscreen
          ? { zIndex: 1200 }
          : {
              zIndex: win.zIndex,
              transformOrigin: wobbleOrigin,
              skewX: wobbleSkewX,
              skewY: wobbleSkewY,
              rotate: wobbleRotate,
              willChange: isInteracting ? 'left, top, transform' : undefined,
            }
      }
      initial={
        restoreDelta
          ? {
              left: win.x,
              top: win.y,
              width: win.width,
              height: win.height,
              x: restoreDelta.dx,
              y: restoreDelta.dy,
              scaleX: 0.3,
              scaleY: 0.15,
              opacity: 0,
            }
          : {
              left: win.x,
              top: win.y,
              width: win.width,
              height: win.height,
              x: 0,
              y: 6,
              scale: 0.98,
              opacity: 0,
            }
      }
      animate={
        isFullscreen
          ? {
              left: 0,
              top: 0,
              width: screenSize.w,
              height: screenSize.h,
              x: 0,
              y: 0,
              scale: 1,
              scaleX: 1,
              scaleY: 1,
              opacity: 1,
            }
          : {
              left: win.x,
              top: win.y,
              width: win.width,
              height: win.height,
              x: isInteracting ? 0 : (dodgeState?.x ?? 0),
              y: isInteracting ? 0 : (dodgeState?.y ?? 0),
              scale: isInteracting ? 1 : (dodgeState?.scale ?? 1),
              scaleX: 1,
              scaleY: 1,
              opacity: 1,
            }
      }
      variants={{
        exit: (intents: Record<string, WindowTransitionKind> = {}) => {
          const mode = intents[win.id] ?? 'close';
          if (mode === 'minimize') {
            const { dx, dy } = getTaskbarDelta(
              win.id,
              win.x,
              win.y,
              win.width,
              win.height,
              viewportH
            );
            return {
              x: dx,
              y: dy,
              scaleX: 0.24,
              scaleY: 0.12,
              opacity: 0,
              transition: { duration: 0.14, ease: 'easeIn' },
            };
          }
          return {
            scale: 0.96,
            y: 4,
            opacity: 0,
            transition: { duration: 0.08, ease: 'easeIn' },
          };
        },
      }}
      exit="exit"
      transition={
        isInteracting || isFullscreen
          ? {
              left: { duration: 0 },
              top: { duration: 0 },
              width: { duration: 0 },
              height: { duration: 0 },
              default: SNAP_OPEN,
            }
          : {
              left: SNAP_ZOOM,
              top: SNAP_ZOOM,
              width: SNAP_ZOOM,
              height: SNAP_ZOOM,
              x: dodgeState
                ? dodgeState.phase === 'part'
                  ? DODGE_PART_SPRING
                  : DODGE_SETTLE_SPRING
                : SNAP_OPEN,
              y: dodgeState
                ? dodgeState.phase === 'part'
                  ? DODGE_PART_SPRING
                  : DODGE_SETTLE_SPRING
                : SNAP_OPEN,
              scale: dodgeState
                ? dodgeState.phase === 'part'
                  ? DODGE_PART_SPRING
                  : DODGE_SETTLE_SPRING
                : SNAP_OPEN,
              default: isRestoringFromTaskbar ? SNAP_RESTORE : SNAP_OPEN,
            }
      }
      className={
        isFullscreen
          ? `fixed inset-0 flex flex-col overflow-hidden ${
              fluidHost ? 'bg-[var(--craft-elevated)]' : 'bg-[#090D14]'
            }`
          : `neu-window absolute flex flex-col overflow-hidden ${
              isFocused ? 'neu-window-focused' : ''
            }`
      }
    >
      {/* 16-Bit Color-Coded Pixel Hardware Window Titlebar (36px) — hidden in Fullscreen */}
      {!isFullscreen && (
        <div
          onPointerDown={handleTitlePointerDown}
          onDoubleClick={fixedSize ? undefined : onToggleMaximize}
          onContextMenu={(e) => {
            if (!onTitleContextMenu) return;
            e.preventDefault();
            e.stopPropagation();
            onFocus();
            onTitleContextMenu(e);
          }}
          style={
            isFocused && colorIdentity.hasCustomIdentity
              ? {
                  backgroundColor: colorIdentity.strip,
                  borderBottom: '2px solid var(--craft-ink-border)',
                }
              : undefined
          }
          className={`flex h-9 shrink-0 items-center justify-between px-2.5 select-none transition-colors duration-150 cursor-grab active:cursor-grabbing ${
            isFocused ? 'craft-titlebar-active' : 'craft-titlebar-inactive'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center border border-[var(--craft-ink-border)] ${
                useLightTitlebar ? 'bg-white' : 'bg-[#f4f7fb]'
              }`}
            >
              <CraftAppIcon iconKey={iconKey} size={13} />
            </span>
            <h2
              style={
                isFocused
                  ? {
                      backgroundColor: colorIdentity.hasCustomIdentity
                        ? colorIdentity.strip
                        : 'var(--craft-titlebar-active)',
                    }
                  : undefined
              }
              className={`flex h-5 min-w-0 items-center border border-[var(--craft-ink-border)] px-1.5 font-pixel text-[11px] font-bold leading-none tracking-tight ${
                isFocused
                  ? useLightTitlebar
                    ? 'text-[#181E29]'
                    : 'text-white'
                  : 'bg-[var(--craft-surface)] text-[var(--craft-text)]'
              }`}
            >
              <span className="truncate">{win.title}</span>
            </h2>
            {headerExtra && (
              <div
                className="flex shrink-0 items-center"
                onPointerDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
              >
                {headerExtra}
              </div>
            )}
          </div>

          {/* Crisp Square 16-Bit Pixel Window Gadgets */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onMinimize}
              aria-label={`Minimize ${win.title}`}
              title="Minimize to Taskbar"
              className={`${titlebarBtnClass} flex h-[22px] w-[22px] items-center justify-center hover:text-[var(--craft-accent)] cursor-pointer`}
            >
              <PixelMinimizeIcon size={10} />
            </button>

            {!fixedSize && (
              <button
                type="button"
                onClick={onToggleMaximize}
                aria-label={win.isMaximized ? `Restore ${win.title}` : `Zoom ${win.title}`}
                title={
                  win.id === 'craft-store'
                    ? win.isMaximized
                      ? 'Restore Standard View'
                      : 'Zoom Wide & Full Height'
                    : fluidHost
                      ? win.isMaximized
                        ? 'Restore Window Size'
                        : 'Maximize Window'
                      : win.isMaximized
                        ? `Restore 1× (${screenW}×${screenH}) · Ctrl+F for Fullscreen`
                        : `Zoom 2× (${screenW * 2}×${screenH * 2}) · Ctrl+F for Fullscreen`
                }
                className={`${titlebarBtnClass} flex h-[22px] w-[22px] items-center justify-center hover:text-[var(--craft-accent)] cursor-pointer`}
              >
                {win.isMaximized ? (
                  <PixelRestoreIcon size={10} />
                ) : (
                  <PixelMaximizeIcon size={10} />
                )}
              </button>
            )}

            {allowFullscreen && (
              <button
                type="button"
                onClick={(e) => enterFullscreen(e.shiftKey)}
                aria-label={`Fullscreen ${win.title}`}
                title={
                  !fluidHost
                    ? 'Fullscreen (Ctrl+F / F · Shift+Click for Browser Fullscreen)'
                    : 'Fullscreen (Ctrl+F · Shift+Click for Browser Fullscreen)'
                }
                className={`${titlebarBtnClass} flex h-[22px] w-[22px] items-center justify-center hover:text-[var(--craft-accent)] cursor-pointer`}
              >
                <PixelFullscreenIcon size={10} />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${win.title}`}
              title="Close Window"
              className={`${titlebarBtnClass} flex h-[22px] w-[22px] items-center justify-center hover:bg-[var(--craft-danger)] hover:text-white cursor-pointer`}
            >
              <PixelCloseIcon size={10} />
            </button>
          </div>
        </div>
      )}

      {/* Unified Slim Colored Fullscreen Bar for Studio Tools (Paint, Blocks, Music, Fonts, Store) */}
      {isFullscreen && allowFullscreen && fluidHost && (
        <div
          onDoubleClick={(e) => {
            e.stopPropagation();
            exitFullscreen();
          }}
          title="Double-click bar to return to Window mode"
          style={
            colorIdentity.hasCustomIdentity
              ? {
                  backgroundColor: colorIdentity.strip,
                  borderBottom: '2px solid var(--craft-ink-border)',
                }
              : undefined
          }
          className="craft-titlebar-active flex h-7 shrink-0 items-center justify-between px-2.5 select-none cursor-pointer"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`flex h-4 w-4 shrink-0 items-center justify-center border border-[var(--craft-ink-border)] ${
                useLightTitlebar ? 'bg-white' : 'bg-[#f4f7fb]'
              }`}
            >
              <CraftAppIcon iconKey={iconKey} size={11} />
            </span>
            <span
              className={`truncate font-pixel text-[10px] font-bold tracking-tight ${
                useLightTitlebar ? 'text-[#181E29]' : 'text-white'
              }`}
            >
              {win.title}
            </span>
            {headerExtra && (
              <div
                className="flex shrink-0 items-center"
                onPointerDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
              >
                {headerExtra}
              </div>
            )}
          </div>

          <div
            className="flex items-center gap-1 shrink-0"
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMinimize();
              }}
              aria-label={`Minimize ${win.title}`}
              title="Minimize to Taskbar"
              className={`${titlebarBtnClass} flex h-[20px] w-[20px] items-center justify-center hover:text-[var(--craft-accent)] cursor-pointer`}
            >
              <PixelMinimizeIcon size={10} />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                exitFullscreen();
              }}
              aria-label={`Exit Fullscreen ${win.title}`}
              title="Exit Fullscreen (Double-click bar / ESC / Ctrl+F)"
              className={`${titlebarBtnClass} flex h-[20px] w-[20px] items-center justify-center hover:text-[var(--craft-accent)] cursor-pointer`}
            >
              <PixelFullscreenIcon size={10} />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              aria-label={`Close ${win.title}`}
              title="Close Window"
              className={`${titlebarBtnClass} flex h-[20px] w-[20px] items-center justify-center hover:bg-[var(--craft-danger)] hover:text-white cursor-pointer`}
            >
              <PixelCloseIcon size={10} />
            </button>
          </div>
        </div>
      )}

      {/* Native Resizable Fluid Host for CRAFT OS/Studio Apps OR Strict 16:9 Console Display */}
      {fluidHost ? (
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--craft-elevated)]">
          <div
            style={{ contain: 'layout style paint' }}
            className={
              flush
                ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
                : 'craft-scroll min-h-0 flex-1 overflow-auto p-3.5'
            }
          >
            {children}
          </div>

          {/* Crisp 16-Bit Pixel Staircase Bottom-Right Resize Grip */}
          {!fixedSize && !isFullscreen && (
            <div
              role="presentation"
              onPointerDown={handleResizePointerDown}
              title="Drag to resize window"
              className="group absolute bottom-0 right-0 z-20 flex h-4 w-4 items-end justify-end p-0.5 cursor-nwse-resize select-none"
            >
              <svg
                width="10"
                height="10"
                viewBox="0 0 10 10"
                aria-hidden="true"
                className="text-[var(--craft-text-muted)] transition-colors group-hover:text-[var(--craft-accent)]"
              >
                <rect x="8" y="2" width="2" height="2" fill="currentColor" />
                <rect x="5" y="5" width="2" height="2" fill="currentColor" />
                <rect x="8" y="5" width="2" height="2" fill="currentColor" />
                <rect x="2" y="8" width="2" height="2" fill="currentColor" />
                <rect x="5" y="8" width="2" height="2" fill="currentColor" />
                <rect x="8" y="8" width="2" height="2" fill="currentColor" />
              </svg>
            </div>
          )}
        </div>
      ) : (
        <div
          className={`relative flex flex-1 items-center justify-center overflow-hidden ${
            isFullscreen || flush ? 'bg-[#090D14]' : 'bg-[var(--craft-elevated)]'
          }`}
        >
          <motion.div
            animate={{ scale: consoleScale }}
            transition={{ duration: 0.08, ease: 'easeOut' }}
            style={{
              width: screenW,
              height: screenH,
              transformOrigin: 'center center',
            }}
            className={`relative shrink-0 overflow-hidden ${
              flush ? 'bg-[#090D14]' : 'bg-[var(--craft-elevated)]'
            }`}
          >
            <div
              className={
                flush
                  ? 'h-full w-full overflow-hidden'
                  : 'craft-scroll h-full w-full overflow-auto p-2.5'
              }
            >
              {children}
            </div>
          </motion.div>
        </div>
      )}

      {/* Brief Fullscreen ESC / CTRL+F Hint Overlay (Console + Studio Tools) */}
      {isFullscreen && showFsHint && (
        <div className="pointer-events-none fixed top-4 left-1/2 z-[1210] -translate-x-1/2 border-2 border-white/30 bg-[#101622]/95 px-3 py-1.5 font-pixel text-[10px] text-slate-200 shadow-[4px_4px_0_rgba(0,0,0,0.5)]">
          Fullscreen · Press <span className="font-bold text-white">ESC</span> or{' '}
          <span className="font-bold text-white">CTRL+F</span> to return
        </div>
      )}
    </motion.section>
  );
}

