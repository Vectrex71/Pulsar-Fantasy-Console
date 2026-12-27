import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { LocalDriveStatus } from '../../lib/localDriveSync';
import type { AppId, CartridgeShellColor, DesktopShortcut, WindowState } from '../../types/craft';
import type { RadioAudioTelemetry, RadioPlaybackStatus } from '../../os/hooks/useRadioPlayer';
import type { RadioStation } from '../../lib/radioStations';
import { getAppColorIdentity } from '../../lib/appColorIdentity';
import { CraftAppIcon } from './CraftIcons';
import { CraftToolIcon } from './CraftToolIcon';
import { CraftSystemIcon } from './CraftSystemIcon';
import { CraftCartridgeIcon, resolveCartridgeVariant } from './CraftCartridgeIcon';
import { PulsarLogo } from './PulsarLogo';
import { HardwareStatusDock } from './HardwareStatusDock';
import {
  PixelCoffeeIcon,
  PixelGearIcon,
  PixelPauseIcon,
  PixelPlayIcon,
  PixelTrashIcon,
  PixelVolumeIcon,
} from './PixelChromeIcons';

interface TaskbarProps {
  windows: WindowState[];
  focusedWindowId: AppId | null;
  shortcuts: DesktopShortcut[];
  cartridgeColors?: Record<string, CartridgeShellColor>;
  soundEnabled: boolean;
  masterVolume: number;
  syncStatus: 'local' | 'syncing' | 'synced' | 'error';
  fps: number;
  openWindowCount: number;
  isStageOpen: boolean;
  isStagePlaying: boolean;
  activeDiskTitle: string;
  localDriveStatus: LocalDriveStatus;
  localDriveFolderName: string | null;
  radioStatus: RadioPlaybackStatus;
  radioVolume: number;
  radioMuted: boolean;
  radioStations: RadioStation[];
  activeRadioStationId: string;
  getAudioTelemetry?: () => RadioAudioTelemetry;
  trashCount: number;
  isTrashOpen: boolean;
  dropTargetTrash: boolean;
  onToggleSound: () => void;
  onChangeMasterVolume: (volume: number) => void;
  onToggleRadio: () => void;
  onSelectRadioStation: (stationId: string) => void;
  onTaskClick: (id: AppId) => void;
  onOpenApp: (id: AppId) => void;
  onOpenDisks: () => void;
  onOpenHardDrive: () => void;
  onOpenSupport?: () => void;
  onOpenTrashContextMenu?: (e: ReactMouseEvent<HTMLElement>) => void;
  bootSplashActive?: boolean;
  bootIntroPhase?: 'waiting' | 'entering' | 'done';
  fddActivityNonce?: number;
}

const HISTORY_LEN = 22;
const EQ_BARS = 6;
let hasPlayedStartupMarquee = false;

export function Taskbar({
  windows,
  focusedWindowId,
  shortcuts,
  cartridgeColors,
  soundEnabled,
  masterVolume,
  syncStatus,
  fps,
  openWindowCount,
  isStageOpen,
  isStagePlaying,
  activeDiskTitle,
  localDriveStatus,
  localDriveFolderName,
  radioStatus,
  radioVolume,
  radioMuted,
  radioStations,
  activeRadioStationId,
  getAudioTelemetry,
  trashCount,
  isTrashOpen,
  dropTargetTrash,
  onToggleSound,
  onChangeMasterVolume,
  onToggleRadio,
  onSelectRadioStation,
  onTaskClick,
  onOpenApp,
  onOpenDisks,
  onOpenHardDrive,
  onOpenSupport,
  onOpenTrashContextMenu,
  bootSplashActive = false,
  bootIntroPhase = 'done',
  fddActivityNonce = 0,
}: TaskbarProps) {
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [radioMenuOpen, setRadioMenuOpen] = useState(false);
  const [startupBannerPhase, setStartupBannerPhase] = useState<
    'idle' | 'enter' | 'flash' | 'exit' | 'done'
  >(() => (hasPlayedStartupMarquee ? 'done' : 'idle'));

  const readNowStrings = () => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    const dayNum = String(now.getDate()).padStart(2, '0');
    const monthShort = now
      .toLocaleDateString('en-US', { month: 'short' })
      .replace('.', '')
      .toUpperCase();
    return {
      time: `${hh}:${mm}:${ss}`,
      dateShort: `${dayNum} ${monthShort}`,
      dateFull: now.toLocaleDateString('en-US'),
    };
  };

  const [clockState, setClockState] = useState(readNowStrings);
  const [activityPoints, setActivityPoints] = useState<number[]>(() =>
    Array.from({ length: HISTORY_LEN }, (_, i) => 22 + ((i * 7) % 18))
  );
  const [eqLevels, setEqLevels] = useState<number[]>(() =>
    Array.from({ length: EQ_BARS }, () => 14)
  );
  const [stationImgErrors, setStationImgErrors] = useState<Record<string, boolean>>({});

  const launcherRef = useRef<HTMLDivElement>(null);
  const volumeRef = useRef<HTMLDivElement>(null);
  const radioMenuRef = useRef<HTMLDivElement>(null);

  const isRadioActive = radioStatus === 'playing' || radioStatus === 'connecting';
  const isRadioPlaying = radioStatus === 'playing';
  const isRadioSoundAudible =
    isRadioPlaying && soundEnabled && !radioMuted && radioVolume > 0;
  const activeStationObj =
    radioStations.find((s) => s.id === activeRadioStationId) ?? radioStations[0];

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockState(readNowStrings());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (radioMenuOpen) {
      setStationImgErrors({});
    }
  }, [radioMenuOpen]);

  // 1× platform startup taskbar marquee: bouncy left->right enter, brief white flash, right->left exit
  useEffect(() => {
    if (bootSplashActive || hasPlayedStartupMarquee) return;
    setStartupBannerPhase('idle');
    const tEnter = window.setTimeout(() => setStartupBannerPhase('enter'), 1280);
    const tFlash = window.setTimeout(() => setStartupBannerPhase('flash'), 2400);
    const tExit = window.setTimeout(() => setStartupBannerPhase('exit'), 3350);
    const tDone = window.setTimeout(() => {
      hasPlayedStartupMarquee = true;
      setStartupBannerPhase('done');
    }, 3880);
    return () => {
      window.clearTimeout(tEnter);
      window.clearTimeout(tFlash);
      window.clearTimeout(tExit);
      window.clearTimeout(tDone);
    };
  }, [bootSplashActive]);

  const stageRunning = isStageOpen && isStagePlaying;

  // Live telemetry ticker (~9 Hz) for lower-deck FPS oscilloscope & mini Radio PARALAX VFD EQ
  useEffect(() => {
    let tick = 0;
    const timer = window.setInterval(() => {
      tick += 1;
      const loadBase = Math.min(58, 16 + openWindowCount * 5 + (stageRunning ? 10 : 0));
      const spike = tick % 11 === 0 ? 28 + Math.random() * 24 : Math.random() * 14;
      const fpsDip = fps < 50 ? 18 : 0;
      const nextVal = Math.max(8, Math.min(92, Math.round(loadBase + spike + fpsDip)));
      setActivityPoints((prev) => [...prev.slice(1), nextVal]);

      if (isRadioPlaying) {
        const telemetry = getAudioTelemetry?.();
        if (telemetry?.active && telemetry.bands.length >= 16) {
          const bandPairs = [
            [0, 1],
            [2, 4],
            [5, 7],
            [8, 10],
            [11, 13],
            [14, 15],
          ];
          setEqLevels(
            bandPairs.map(([a, b]) => {
              let peak = 0;
              for (let idx = a; idx <= b; idx++) {
                peak = Math.max(peak, telemetry.bands[idx] ?? 0);
              }
              return Math.max(14, Math.min(98, Math.round(14 + peak * 84)));
            })
          );
        } else {
          const volScale = isRadioSoundAudible ? Math.max(0.35, radioVolume) : 0.25;
          setEqLevels(
            Array.from({ length: EQ_BARS }, (_, idx) => {
              const wave = Math.sin(tick * 0.65 + idx * 0.85) * 0.5 + 0.5;
              const bounce = Math.random() * 0.45;
              const level = 16 + (wave * 42 + bounce * 38) * volScale;
              return Math.max(14, Math.min(92, Math.round(level)));
            })
          );
        }
      } else if (radioStatus === 'connecting') {
        setEqLevels(
          Array.from({ length: EQ_BARS }, (_, idx) =>
            idx === tick % EQ_BARS ? 64 : 16
          )
        );
      } else {
        setEqLevels(Array.from({ length: EQ_BARS }, () => 14));
      }
    }, 95);
    return () => window.clearInterval(timer);
  }, [fps, openWindowCount, stageRunning, isRadioPlaying, isRadioSoundAudible, radioStatus, radioVolume, getAudioTelemetry]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (launcherRef.current && !launcherRef.current.contains(e.target as Node)) {
        setLauncherOpen(false);
      }
      if (volumeRef.current && !volumeRef.current.contains(e.target as Node)) {
        setVolumeOpen(false);
      }
      if (radioMenuRef.current && !radioMenuRef.current.contains(e.target as Node)) {
        setRadioMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLauncherOpen(false);
        setVolumeOpen(false);
        setRadioMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const effectiveVolume = soundEnabled ? masterVolume : 0;
  const volumePercent = Math.round(effectiveVolume * 100);
  const isSyncing = syncStatus === 'syncing';
  const volumeLevel: 'mute' | 'low' | 'high' =
    !soundEnabled || masterVolume <= 0
      ? 'mute'
      : masterVolume < 0.5
        ? 'low'
        : 'high';

  const openWindows = windows.filter((w) => w.isOpen);
  const isPrefsOpen = windows.some((w) => w.id === 'desktop-prefs' && w.isOpen && !w.isMinimized);

  const getIconKey = (id: AppId): string => {
    if (id === 'craft-trash') return 'trash';
    const found = shortcuts.find((s) => s.id === id);
    return found?.iconKey || 'tool';
  };

  // Sample 29 crisp integer pixel columns on a 29×12 oscilloscope grid
  const scopeCols = Array.from({ length: 29 }, (_, col) => {
    const srcIdx = Math.min(
      activityPoints.length - 1,
      Math.round((col / 28) * (activityPoints.length - 1))
    );
    const pct = activityPoints[srcIdx] ?? 20;
    const h = Math.max(1, Math.min(11, Math.round((pct / 100) * 11)));
    return { x: col, y: 12 - h, h };
  });

  return (
    <footer
      className={`neu-bar relative z-[880] flex h-10 w-full shrink-0 items-center justify-between border-t-2 pl-2.5 pr-0 select-none ${
        bootIntroPhase === 'waiting'
          ? 'craft-boot-bottom-wait'
          : bootIntroPhase === 'entering'
            ? 'craft-boot-bottom-enter'
            : ''
      }`}
    >
      {/* Left: Pixel App Launcher + Open Window Tasks */}
      <div className="flex h-full flex-1 items-center gap-2 min-w-0 overflow-x-auto pr-2">
        <div ref={launcherRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setLauncherOpen((v) => !v)}
            className={`${
              launcherOpen ? 'craft-taskbar-btn-active' : 'craft-taskbar-btn'
            } flex h-7 items-center gap-1.5 rounded-[4px] px-2.5 font-pixel text-[10px] font-bold whitespace-nowrap cursor-pointer`}
          >
            <PulsarLogo size={16} pulse={launcherOpen ? 'active' : 'idle'} />
            <span>APPS</span>
          </button>

          <AnimatePresence>
            {launcherOpen && (
              <motion.div
                style={{ transformOrigin: 'left bottom' }}
                initial={{
                  opacity: 0,
                  y: 12,
                  scaleY: 0.85,
                }}
                animate={{
                  opacity: 1,
                  y: 0,
                  scaleY: 1,
                  transition: { duration: 0.16, ease: [0.16, 1, 0.3, 1] },
                }}
                exit={{
                  opacity: 0,
                  y: 8,
                  scaleY: 0.9,
                  transition: { duration: 0.12 },
                }}
                className="neu-window craft-dropdown-panel fixed bottom-12 left-2.5 z-[960] w-68"
              >
                <div className="craft-titlebar-active flex items-center justify-between px-2.5 py-1.5">
                  <div className="flex items-center gap-1.5">
                    <PulsarLogo size={16} pulse="active" />
                    <p className="font-pixel text-[10px] font-bold tracking-tight text-slate-100">
                      PULSAR
                    </p>
                  </div>
                  <span className="font-mono-tech text-[10px] text-slate-200">
                    {shortcuts.length} APPS
                  </span>
                </div>

                <div className="craft-scroll max-h-[calc(100vh-110px)] overflow-y-auto p-1.5 space-y-1.5">
                  {(
                    [
                      {
                        label: 'PULSAR Apps',
                        items: shortcuts.filter((sc) =>
                          [
                            'craft-project',
                            'craft-stage',
                            'craft-map',
                            'craft-paint',
                            'craft-hitbox',
                            'craft-assets',
                            'craft-blocks',
                            'craft-sound',
                            'craft-sfx',
                            'craft-wave',
                            'craft-fonts',
                            'craft-text',
                          ].includes(sc.id)
                        ),
                      },
                      {
                        label: 'System',
                        items: shortcuts.filter((sc) =>
                          ['craft-system', 'craft-monitor', 'desktop-prefs'].includes(sc.id)
                        ),
                      },
                      {
                        label: 'Community',
                        items: shortcuts.filter(
                          (sc) =>
                            sc.id === 'craft-store' ||
                            sc.id === 'craft-bbs' ||
                            sc.isStoreTool
                        ),
                      },
                    ] as const
                  )
                    .filter((group) => group.items.length > 0)
                    .map((group, gIdx) => (
                      <div key={group.label}>
                        {gIdx > 0 && <div className="mb-1.5 h-px bg-[var(--craft-divider)]" />}
                        <p className="px-2 pb-1 font-pixel text-[9px] font-bold text-[var(--craft-text-muted)]">
                          {group.label}
                        </p>
                        <div className="grid grid-cols-1 gap-0.5">
                          {group.items.map((sc) => (
                            <button
                              key={sc.id}
                              type="button"
                              onClick={() => {
                                setLauncherOpen(false);
                                onOpenApp(sc.id);
                              }}
                              className="group flex items-center justify-between px-2 py-1 text-left font-mono-tech text-[11px] text-[var(--craft-text)] hover:bg-[var(--craft-accent)] hover:text-white cursor-pointer transition-colors"
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <span className="flex h-5 w-6 shrink-0 items-center justify-center">
                                  {sc.id === 'craft-system' ? (
                                    <CraftSystemIcon size="xs" />
                                  ) : sc.isStoreTool ? (
                                    <CraftCartridgeIcon
                                      iconKey={sc.iconKey}
                                      variant={resolveCartridgeVariant(
                                        sc.id,
                                        false,
                                        undefined,
                                        cartridgeColors?.[sc.id]
                                      )}
                                      size="xs"
                                    />
                                  ) : (
                                    <CraftToolIcon appId={sc.id} size="xs" />
                                  )}
                                </span>
                                <span className="truncate font-semibold">
                                  {sc.label}
                                </span>
                              </span>
                              <span className="text-[10px] opacity-70 whitespace-nowrap ml-2">
                                {sc.subtitle}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="h-5 w-[2px] bg-[var(--craft-divider)] shrink-0" />

        {/* Running / Minimized Window Tabs — Sharp 16-Bit Pixel Keycaps */}
        <div className="flex flex-1 items-center gap-1.5 min-w-0">
          {openWindows.length > 0 && (
            <AnimatePresence mode="popLayout">
              {openWindows.map((win) => {
                const isActive = focusedWindowId === win.id && !win.isMinimized;
                return (
                  <motion.button
                    key={win.id}
                    data-taskbar-win={win.id}
                    layout
                    type="button"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{
                      opacity: win.isMinimized ? 0.78 : 1,
                      y: 0,
                    }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.14 }}
                    onClick={() => onTaskClick(win.id)}
                    className={`${
                      isActive ? 'craft-taskbar-btn-active' : 'craft-taskbar-btn'
                    } relative flex h-7 max-w-[172px] items-center gap-1.5 rounded-[4px] px-2.5 font-pixel text-[9px] font-bold whitespace-nowrap shrink-0 cursor-pointer`}
                    title={
                      win.isMinimized
                        ? `Restore ${win.title}`
                        : `Focus or minimize ${win.title}`
                    }
                  >
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border border-[var(--craft-ink-border)] bg-[#f4f7fb]">
                      <CraftAppIcon iconKey={getIconKey(win.id)} size={12} />
                    </span>
                    <span className="truncate">{win.title}</span>
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: getAppColorIdentity(win.id).taskbarIndicator }}
                      className={`absolute bottom-0 left-[1px] right-[1px] h-[3px] rounded-b-[3px] transition-opacity ${
                        isActive ? 'opacity-100' : 'opacity-75'
                      }`}
                    />
                  </motion.button>
                );
              })}
            </AnimatePresence>
          )}

          {startupBannerPhase !== 'done' && (
            <div className="flex-1 overflow-hidden pl-1.5 pr-10 select-none pointer-events-none min-w-0">
              <motion.span
                initial={{ opacity: 0 }}
                animate={{
                  opacity:
                    startupBannerPhase === 'idle' || startupBannerPhase === 'exit' ? 0 : 1,
                }}
                transition={{ duration: 0.14, ease: 'linear' }}
                className="relative inline-block font-mono-tech text-[10.5px] font-semibold tracking-tight whitespace-nowrap text-[var(--craft-text-muted)]"
              >
                PULSAR · 640×360 EHB-64 · READY
              </motion.span>
            </div>
          )}
        </div>
      </div>

      {/* Right: Merged 45°-Sloped Hardware Command Corner (Floppy + Harddisk above; Monitor + Mini Radio PARALAX + Volume + Trash + Gear + Date/Clock below) */}
      <div ref={volumeRef} className="relative h-full w-[252px] sm:w-[428px] shrink-0">
        {/* Shared Master Volume Popup (opens cleanly above the Hardware Corner) */}
        <AnimatePresence>
          {volumeOpen && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.12 }}
              className="neu-inset craft-dropdown-panel fixed bottom-[100px] right-2.5 z-[960] w-56 p-2.5"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="font-pixel text-[10px] font-bold text-[var(--craft-text)]">
                  Master Volume
                </span>
                <span className="font-mono-tech text-[10px] font-bold tabular-nums text-[var(--craft-text-muted)]">
                  {!soundEnabled || masterVolume <= 0 ? 'MUTED' : `${volumePercent}%`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleSound}
                  title={soundEnabled && masterVolume > 0 ? 'Mute audio' : 'Unmute audio'}
                  aria-label={soundEnabled && masterVolume > 0 ? 'Mute audio' : 'Unmute audio'}
                  className={`neu-inset-sm flex h-6 w-6 shrink-0 items-center justify-center cursor-pointer transition-colors hover:text-[var(--craft-accent)] ${
                    !soundEnabled || masterVolume <= 0
                      ? 'border-[var(--craft-accent-border)] text-[var(--craft-danger)]'
                      : 'text-[var(--craft-text)]'
                  }`}
                >
                  <PixelVolumeIcon level={volumeLevel} size={12} />
                </button>

                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={volumePercent}
                  onChange={(e) => onChangeMasterVolume(Number(e.target.value) / 100)}
                  aria-label="Master volume"
                  className="h-1.5 flex-1 cursor-pointer accent-[var(--craft-accent)]"
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Compact Mobile Tray (< sm) */}
        <div className="flex h-full items-center justify-end gap-1.5 pr-2.5 sm:hidden">
          <button
            type="button"
            onClick={() => setVolumeOpen((v) => !v)}
            onWheel={(e) => {
              e.preventDefault();
              const delta = e.deltaY < 0 ? 0.05 : -0.05;
              const base = soundEnabled ? masterVolume : 0;
              onChangeMasterVolume(Math.max(0, Math.min(1, Math.round((base + delta) * 20) / 20)));
            }}
            className={`${
              volumeOpen
                ? 'neu-btn-active text-[var(--craft-accent)]'
                : 'neu-btn text-[var(--craft-text)]'
            } flex h-7 w-7 items-center justify-center cursor-pointer`}
            title={
              !soundEnabled || masterVolume <= 0
                ? 'PULSAR Audio muted — click for volume slider'
                : `PULSAR Volume ${volumePercent}% — click or scroll to adjust`
            }
            aria-label="Audio volume controls"
            aria-expanded={volumeOpen}
          >
            <PixelVolumeIcon level={volumeLevel} size={12} />
          </button>

          <button
            type="button"
            onClick={() => onOpenApp('craft-trash')}
            onContextMenu={(e) => {
              if (!onOpenTrashContextMenu) return;
              e.preventDefault();
              e.stopPropagation();
              onOpenTrashContextMenu(e);
            }}
            title={
              trashCount === 0
                ? 'Trash (Empty)'
                : `Trash (${trashCount} item${trashCount === 1 ? '' : 's'})`
            }
            aria-label={trashCount > 0 ? `Trash (${trashCount} items)` : 'Trash (Empty)'}
            className={`${
              isTrashOpen
                ? 'neu-btn-active text-[var(--craft-accent)]'
                : 'neu-btn text-[var(--craft-text)]'
            } relative flex h-7 w-7 shrink-0 items-center justify-center cursor-pointer`}
          >
            <PixelTrashIcon size={12} />
            {trashCount > 0 && (
              <span className="pointer-events-none absolute -top-1 -right-1 border border-[var(--craft-ink-border)] bg-[var(--craft-accent)] px-1 font-pixel text-[8px] font-bold leading-[11px] text-white tabular-nums">
                {trashCount > 99 ? '99+' : trashCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenApp('desktop-prefs')}
            title="Preferences · Theme, Wallpaper & Display"
            aria-label="Preferences"
            className={`${
              isPrefsOpen
                ? 'neu-btn-active text-[var(--craft-accent)]'
                : 'neu-btn text-[var(--craft-text)]'
            } flex h-7 w-7 shrink-0 items-center justify-center cursor-pointer`}
          >
            <PixelGearIcon size={12} />
          </button>

          <a
            href="https://buymeacoffee.com/hj_wuethrich"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Buy Me a Coffee"
            title="Buy Me a Coffee (hj_wuethrich)"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--craft-surface) 84%, #d97706 16%)',
            }}
            className="neu-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-[3px] text-[#b45309] cursor-pointer hover:brightness-105"
          >
            <PixelCoffeeIcon size={12} />
          </a>

          <div
            className="relative flex h-7 shrink-0 items-center gap-1.5 overflow-hidden rounded-[3px] border-2 border-[var(--craft-ink-border)] bg-[var(--craft-bay-screen-bg)] px-2 whitespace-nowrap shadow-[inset_2px_2px_0_rgba(0,0,0,0.75)]"
            aria-label={`Current date ${clockState.dateFull} and time ${clockState.time}`}
            title={clockState.dateFull}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 opacity-45"
              style={{
                backgroundImage:
                  'conic-gradient(var(--craft-vfd-checker) 0deg 90deg, transparent 90deg 180deg, var(--craft-vfd-checker) 180deg 270deg, transparent 270deg 360deg)',
                backgroundSize: '2px 2px',
              }}
            />
            <span className="relative z-[1] font-pixel text-[8px] font-bold text-[var(--craft-bay-screen-trace)] tabular-nums [text-shadow:0_1px_0_#000]">
              {clockState.dateShort}
            </span>
            <span className="relative z-[1] h-3.5 w-px bg-[var(--craft-bay-screen-trace)]/35" aria-hidden="true" />
            <span className="relative z-[1] font-pixel text-[12px] font-bold leading-none text-[var(--craft-bay-screen-text)] tabular-nums [text-shadow:1px_1px_0_#000]">
              {clockState.time}
            </span>
          </div>
        </div>

        {/* Full 45° Stepped-Pixel Hardware Corner (sm+) — locked to footer border-t-2 top edge */}
        <div className="pointer-events-none absolute -top-[54px] right-0 hidden h-[92px] w-[428px] sm:block">
          {/* Crisp 2px-Stepped Pixel Staircase Chassis SVG on 214×46 integer grid */}
          <svg
            width="428"
            height="92"
            viewBox="0 0 214 46"
            shapeRendering="crispEdges"
            aria-hidden="true"
            className="pixelated pointer-events-none absolute inset-0 block overflow-visible"
          >
            {/* Stepped Pixel Chassis Fill (strictly tucked inside the outer ink staircase) */}
            <path
              d={`M 0 27 ${Array.from({ length: 26 }, (_, i) => `H ${i + 1} V ${26 - i}`).join(' ')} H 27 V 0 H 214 V 46 H 0 Z`}
              fill="var(--craft-topbar)"
            />
            {/* Inner Top-Left Highlight Staircase + Flat Rim (matches footer bevel-hi; transparent on hybrid themes) */}
            <rect x="0" y="27" width="2" height="1" fill="var(--craft-bar-bevel-hi, var(--craft-bevel-hi))" />
            {Array.from({ length: 25 }, (_, i) => (
              <rect
                key={`hi-${i}`}
                x={i + 2}
                y={26 - i}
                width="1"
                height="1"
                fill="var(--craft-bevel-hi)"
              />
            ))}
            <rect x="27" y="1" width="187" height="1" fill="var(--craft-bevel-hi)" />
            {/* Bottom Shadow Rim */}
            <rect x="0" y="45" width="214" height="1" fill="var(--craft-bevel-lo)" />
            {/* Crisp Outer Ink Pixel Staircase (1-unit left overlap seals footer border-t-2 seam) */}
            <rect x="-1" y="26" width="3" height="1" fill="var(--craft-ink-border)" />
            {Array.from({ length: 25 }, (_, i) => (
              <rect
                key={`ink-${i + 1}`}
                x={i + 1}
                y={25 - i}
                width="2"
                height="1"
                fill="var(--craft-ink-border)"
              />
            ))}
            <rect x="26" y="0" width="188" height="1" fill="var(--craft-ink-border)" />
          </svg>

          {/* Unframed Round Green Power LED centered in the 45° triangle next to FDD */}
          <button
            type="button"
            onClick={onOpenSupport}
            aria-label="PULSAR Power Status: On"
            title="PULSAR Power: ON · Click for System Info"
            className="pointer-events-auto absolute left-[37px] top-[26px] z-[3] flex h-[16px] w-[16px] items-center justify-center cursor-pointer drop-shadow-[0_0_5px_rgba(34,197,94,0.62)] transition-[filter] hover:brightness-115 active:translate-y-[1px]"
          >
            <svg
              viewBox="0 0 16 16"
              width="16"
              height="16"
              shapeRendering="geometricPrecision"
              aria-hidden="true"
              className="block h-full w-full"
            >
              {/* Recessed circular dark lens seat */}
              <circle cx="8" cy="8" r="7.5" fill="#0d131a" />
              {/* Rich glowing green jewel dome */}
              <circle cx="8" cy="8" r="5.8" fill="#15803D" />
              <circle cx="7.6" cy="7.6" r="4.9" fill="#16A34A" />
              <circle cx="7.2" cy="7.2" r="3.9" fill="#22C55E" />
              <circle cx="6.4" cy="6.2" r="2.2" fill="#4ADE80" />
              <circle cx="5.9" cy="5.6" r="1.2" fill="#BBF7D0" />
              <circle cx="5.6" cy="5.3" r="0.6" fill="#F0FDF4" />
            </svg>
          </button>

          {/* Interactive Deck Contents: Upper 3.5" Floppy + DH0: Harddisk | Lower Monitor + Mini Radio PARALAX + Audio/Trash/Gear + Date/Clock */}
          <div className="pointer-events-auto relative z-[2] flex h-full w-full flex-col items-end justify-between pb-[5px] pl-[10px] pr-3 pt-[9px]">
            <HardwareStatusDock
              isSyncing={isSyncing}
              fddActivityNonce={fddActivityNonce}
              activeDiskTitle={activeDiskTitle}
              localDriveStatus={localDriveStatus}
              localDriveFolderName={localDriveFolderName}
              onOpenDisks={onOpenDisks}
              onOpenHardDrive={onOpenHardDrive}
            />

            <div className="flex w-full items-center">
              {/* Bay 1: Audio Volume + Trash Bin + Preferences Gear + Warm-Accented Support Coffee (124px: 4×28 + 3×4) */}
              <div className="flex w-[124px] shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setVolumeOpen((v) => !v)}
                  onWheel={(e) => {
                    e.preventDefault();
                    const delta = e.deltaY < 0 ? 0.05 : -0.05;
                    const base = soundEnabled ? masterVolume : 0;
                    onChangeMasterVolume(
                      Math.max(0, Math.min(1, Math.round((base + delta) * 20) / 20))
                    );
                  }}
                  className={`${
                    volumeOpen
                      ? 'craft-taskbar-btn-active text-[var(--craft-accent)]'
                      : 'craft-taskbar-btn text-[var(--craft-text)]'
                  } flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] cursor-pointer`}
                  title={
                    !soundEnabled || masterVolume <= 0
                      ? 'PULSAR Audio muted — click for volume slider'
                      : `PULSAR Volume ${volumePercent}% — click or scroll to adjust`
                  }
                  aria-label="Audio volume controls"
                  aria-expanded={volumeOpen}
                >
                  <PixelVolumeIcon level={volumeLevel} size={12} />
                </button>

                <button
                  type="button"
                  data-dock-trash="true"
                  onClick={() => onOpenApp('craft-trash')}
                  onContextMenu={(e) => {
                    if (!onOpenTrashContextMenu) return;
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenTrashContextMenu(e);
                  }}
                  title={
                    trashCount === 0
                      ? 'Trash (Empty) · Drop disks or folders here'
                      : `Trash (${trashCount} item${trashCount === 1 ? '' : 's'}) · Click to open`
                  }
                  aria-label={trashCount > 0 ? `Trash (${trashCount} items)` : 'Trash (Empty)'}
                  className={`${
                    dropTargetTrash || isTrashOpen
                      ? 'craft-taskbar-btn-active text-[var(--craft-accent)]'
                      : 'craft-taskbar-btn text-[var(--craft-text)]'
                  } group relative flex h-7 w-7 shrink-0 items-center justify-center overflow-visible rounded-[4px] cursor-pointer`}
                >
                  <PixelTrashIcon size={12} />
                  {trashCount > 0 && (
                    <span className="pointer-events-none absolute -top-1 -right-1 rounded-[3px] border border-[var(--craft-ink-border)] bg-[var(--craft-accent)] px-1 font-pixel text-[8px] font-bold leading-[11px] text-white tabular-nums">
                      {trashCount > 99 ? '99+' : trashCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onOpenApp('desktop-prefs')}
                  title="Preferences · Theme, Wallpaper & Display"
                  aria-label="Preferences"
                  className={`${
                    isPrefsOpen
                      ? 'craft-taskbar-btn-active text-[var(--craft-accent)]'
                      : 'craft-taskbar-btn text-[var(--craft-text)]'
                  } flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] cursor-pointer`}
                >
                  <PixelGearIcon size={12} />
                </button>

                <a
                  href="https://buymeacoffee.com/hj_wuethrich"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Buy Me a Coffee"
                  title="Buy Me a Coffee (hj_wuethrich)"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--craft-elevated) 80%, #d97706 18%)',
                  }}
                  className="craft-taskbar-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] text-[#b45309] cursor-pointer hover:brightness-105"
                >
                  <PixelCoffeeIcon size={12} />
                </a>
              </div>

              {/* Bay Divider 1 */}
              <div className="flex w-[6px] shrink-0 items-center justify-center" aria-hidden="true">
                <div className="h-5 w-[2px] bg-[var(--craft-divider)]" />
              </div>

              {/* Bay 2: Compact Radio Tuner + Mini VFD Equalizer (72px × 28px) grouped with the other dark VFD displays */}
              <div ref={radioMenuRef} className="relative h-7 w-[72px] shrink-0">
                <AnimatePresence>
                  {radioMenuOpen && (
                    <motion.div
                      role="menu"
                      aria-label="Radio stations"
                      initial={{ opacity: 0, x: 24, scaleX: 0.45 }}
                      animate={{ opacity: 1, x: 0, scaleX: 1 }}
                      exit={{ opacity: 0, x: 28, scaleX: 0.4 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 28, mass: 0.7 }}
                      style={{ transformOrigin: 'right center' }}
                      className="absolute right-full top-0 z-[80] mr-2 flex h-7 items-center gap-2 whitespace-nowrap"
                    >
                      {radioStations.map((station, idx) => {
                        const isSelected = station.id === activeRadioStationId;
                        const isStationLive = isSelected && isRadioActive;
                        const imgBroken = Boolean(stationImgErrors[station.id]);
                        return (
                          <motion.button
                            key={station.id}
                            type="button"
                            role="menuitem"
                            initial={{ opacity: 0, x: 18, scale: 0.9 }}
                            animate={{ opacity: 1, x: 0, scale: 1 }}
                            exit={{ opacity: 0, x: 16, scale: 0.88 }}
                            transition={{
                              type: 'spring',
                              stiffness: 520,
                              damping: 26,
                              delay: idx * 0.04,
                            }}
                            whileHover={{ filter: 'brightness(1.16)' }}
                            whileTap={{ scale: 0.95 }}
                            onClick={() => {
                              if (isStationLive) {
                                onToggleRadio();
                              } else {
                                onSelectRadioStation(station.id);
                              }
                              setRadioMenuOpen(false);
                            }}
                            title={
                              isStationLive
                                ? `${station.name} · ON AIR (Click to pause)`
                                : `Play ${station.name}`
                            }
                            aria-label={
                              isStationLive
                                ? `Pause ${station.name}`
                                : `Play ${station.name}`
                            }
                            className="group relative flex h-7 w-[128px] shrink-0 items-center justify-center overflow-hidden rounded-[4px] border-2 border-[var(--craft-ink-border)] bg-black cursor-pointer"
                          >
                            {station.artworkUrl && !imgBroken ? (
                              <img
                                src={station.artworkUrl}
                                alt={station.name}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setStationImgErrors((prev) => ({ ...prev, [station.id]: true }))
                                }
                                className={`h-full w-full object-cover select-none transition-opacity ${
                                  isStationLive ? 'opacity-100' : 'opacity-90 group-hover:opacity-100'
                                }`}
                                draggable={false}
                              />
                            ) : (
                              <span className="font-pixel text-[7px] font-bold text-[var(--craft-bay-screen-text)] px-1 truncate">
                                {station.name}
                              </span>
                            )}
                            {isStationLive && (
                              <>
                                <span
                                  aria-hidden="true"
                                  style={{ backgroundColor: 'var(--craft-bay-screen-trace)' }}
                                  className="pointer-events-none absolute bottom-0 left-0 right-0 h-[2px]"
                                />
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute right-0.5 top-0.5 flex h-3.5 w-3.5 items-center justify-center bg-black/75 border border-[var(--craft-bay-screen-trace)]"
                                >
                                  <PixelPauseIcon
                                    size={7}
                                    className="text-[var(--craft-bay-screen-trace)]"
                                  />
                                </span>
                              </>
                            )}
                          </motion.button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>

                <div
                  className={`flex h-7 w-[72px] shrink-0 overflow-hidden rounded-[4px] border-2 border-[var(--craft-ink-border)] bg-[var(--craft-bay-screen-bg)] shadow-[inset_2px_2px_0_rgba(0,0,0,0.65)] ${
                    radioMenuOpen ? 'brightness-110' : ''
                  }`}
                >
                  {/* Left Recessed Direct Play/Pause Toggle */}
                  <button
                    type="button"
                    onClick={() => {
                      onToggleRadio();
                      setRadioMenuOpen(false);
                    }}
                    aria-label={isRadioActive ? 'Stop radio' : 'Play radio'}
                    title={
                      isRadioPlaying
                        ? `Stop ${activeStationObj?.name ?? 'Radio'}`
                        : radioStatus === 'connecting'
                          ? `Stop connecting to ${activeStationObj?.name ?? 'Radio'}`
                          : `Play ${activeStationObj?.name ?? 'Radio'}`
                    }
                    className="group relative flex h-full w-[26px] shrink-0 items-center justify-center border-r-2 border-[var(--craft-ink-border)] bg-[var(--craft-bay-screen-bg)] transition-[filter] hover:brightness-125 cursor-pointer"
                  >
                    {isRadioActive ? (
                      <PixelPauseIcon
                        size={10}
                        className="text-[var(--craft-bay-screen-trace)] drop-shadow-[1px_1px_0_#000] transition-transform group-hover:scale-110"
                      />
                    ) : (
                      <PixelPlayIcon
                        size={10}
                        className="text-[var(--craft-bay-screen-text)] drop-shadow-[1px_1px_0_#000] transition-colors group-hover:text-[var(--craft-bay-screen-trace)]"
                      />
                    )}
                    {isRadioActive && (
                      <span
                        aria-hidden="true"
                        style={{
                          backgroundColor: 'var(--craft-bay-screen-trace)',
                          opacity: isRadioPlaying ? 1 : 0.6,
                        }}
                        className="pointer-events-none absolute bottom-0 left-0 right-0 h-[2px]"
                      />
                    )}
                  </button>

                  {/* Right Mini Segmented Theme-Adaptive VFD Equalizer (opens station picker) */}
                  <button
                    type="button"
                    onClick={() => setRadioMenuOpen((open) => !open)}
                    aria-label="Radio stations"
                    aria-haspopup="menu"
                    aria-expanded={radioMenuOpen}
                    title={
                      isRadioPlaying
                        ? `${activeStationObj?.name ?? 'Radio'} · ON AIR · Click to choose station`
                        : radioStatus === 'connecting'
                          ? `Connecting to ${activeStationObj?.name ?? 'Radio'}… Click to choose station`
                          : 'Radio · Click to choose station'
                    }
                    className="group relative flex h-full flex-1 overflow-hidden bg-[var(--craft-bay-screen-bg)] px-1 py-1 transition-[filter] hover:brightness-125 cursor-pointer"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-0"
                      style={{
                        backgroundImage:
                          'conic-gradient(var(--craft-vfd-checker) 0deg 90deg, transparent 90deg 180deg, var(--craft-vfd-checker) 180deg 270deg, transparent 270deg 360deg)',
                        backgroundSize: '2px 2px',
                      }}
                    />
                    <span
                      aria-hidden="true"
                      className="relative z-[1] flex h-full w-full items-end gap-[2px]"
                      style={{
                        WebkitMaskImage:
                          'repeating-linear-gradient(to top, #000 0px, #000 2px, transparent 2px, transparent 3px)',
                        maskImage:
                          'repeating-linear-gradient(to top, #000 0px, #000 2px, transparent 2px, transparent 3px)',
                      }}
                    >
                      {eqLevels.map((pct, i) => (
                        <span
                          key={i}
                          style={{
                            height: `${pct}%`,
                            backgroundImage: isRadioPlaying
                              ? 'linear-gradient(to top, var(--craft-vfd-bar-lo) 0%, var(--craft-vfd-bar-mid) 65%, var(--craft-vfd-bar-hi) 100%)'
                              : radioStatus === 'connecting'
                                ? 'linear-gradient(to top, var(--craft-vfd-bar-lo) 0%, var(--craft-vfd-bar-mid) 100%)'
                                : 'linear-gradient(to top, var(--craft-vfd-bar-idle), var(--craft-vfd-bar-idle))',
                          }}
                          className="flex-1 transition-[height] duration-100"
                        />
                      ))}
                    </span>
                    <span className="pointer-events-none absolute right-0.5 top-0.5 z-[2] whitespace-nowrap bg-[var(--craft-bay-screen-bg)]/90 px-0.5 font-pixel text-[7px] font-bold leading-none tracking-tight text-[var(--craft-bay-screen-text)] tabular-nums">
                      RADIO
                    </span>
                  </button>
                </div>
              </div>

              {/* Bay Divider 2 */}
              <div className="flex w-[6px] shrink-0 items-center justify-center" aria-hidden="true">
                <div className="h-5 w-[2px] bg-[var(--craft-divider)]" />
              </div>

              {/* Bay 3: Stepped Pixel-Grid Live System Monitor / FPS Oscilloscope (58px × 28px) */}
              <button
                type="button"
                onClick={() => onOpenApp('craft-monitor')}
                title={`System Monitor · ${fps} FPS · ${openWindowCount} open windows · Click to open`}
                aria-label={`System Monitor (${fps} FPS)`}
                className="group relative h-7 w-[58px] shrink-0 overflow-hidden rounded-[4px] border-2 border-[var(--craft-ink-border)] bg-[var(--craft-bay-screen-bg)] shadow-[inset_2px_2px_0_rgba(0,0,0,0.65)] transition-[filter] hover:brightness-110 cursor-pointer"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-28"
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, var(--craft-bay-screen-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--craft-bay-screen-grid) 1px, transparent 1px)',
                    backgroundSize: '8px 8px',
                  }}
                />
                <svg
                  viewBox="0 0 29 12"
                  preserveAspectRatio="none"
                  shapeRendering="crispEdges"
                  className="pixelated relative block h-full w-full"
                  aria-hidden="true"
                >
                  {scopeCols.map((col) => (
                    <g key={col.x}>
                      <rect
                        x={col.x}
                        y={col.y + 1}
                        width="1"
                        height={Math.max(0, col.h - 1)}
                        fill="var(--craft-bay-screen-fill)"
                      />
                      <rect
                        x={col.x}
                        y={col.y}
                        width="1"
                        height="1"
                        fill="var(--craft-bay-screen-trace)"
                      />
                    </g>
                  ))}
                </svg>
                <span className="pointer-events-none absolute right-0.5 top-0.5 whitespace-nowrap bg-[var(--craft-bay-screen-bg)]/90 px-0.5 font-pixel text-[7px] font-bold leading-none tracking-tight text-[var(--craft-bay-screen-text)] tabular-nums">
                  {fps} FPS
                </span>
              </button>

              {/* Bay Divider 3 */}
              <div className="flex w-[6px] shrink-0 items-center justify-center" aria-hidden="true">
                <div className="h-5 w-[2px] bg-[var(--craft-divider)]" />
              </div>

              {/* Bay 4: Theme-Adaptive Pixel-Matrix Date + Digital Clock Display (134px × 28px) */}
              <div
                title={clockState.dateFull}
                aria-label={`Current date ${clockState.dateFull} and time ${clockState.time}`}
                className="relative flex h-7 w-[134px] shrink-0 items-center justify-between gap-1 overflow-hidden rounded-[4px] border-2 border-[var(--craft-ink-border)] bg-[var(--craft-bay-screen-bg)] px-1.5 whitespace-nowrap shadow-[inset_2px_2px_0_rgba(0,0,0,0.75)]"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-0 opacity-45"
                  style={{
                    backgroundImage:
                      'conic-gradient(var(--craft-vfd-checker) 0deg 90deg, transparent 90deg 180deg, var(--craft-vfd-checker) 180deg 270deg, transparent 270deg 360deg)',
                    backgroundSize: '2px 2px',
                  }}
                />
                <span className="relative z-[1] font-pixel text-[8px] font-bold tracking-tight text-[var(--craft-bay-screen-trace)] tabular-nums [text-shadow:0_1px_0_#000]">
                  {clockState.dateShort}
                </span>
                <span className="relative z-[1] h-3.5 w-px bg-[var(--craft-bay-screen-trace)]/35 shrink-0" aria-hidden="true" />
                <span className="relative z-[1] flex items-center font-pixel text-[11px] font-bold leading-none text-[var(--craft-bay-screen-text)] [text-shadow:1px_1px_0_#000]">
                  {clockState.time.split('').map((ch, idx) => (
                    <span
                      key={idx}
                      className={`inline-block text-center ${ch === ':' ? 'w-[4.5px]' : 'w-[8.5px]'}`}
                    >
                      {ch}
                    </span>
                  ))}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
