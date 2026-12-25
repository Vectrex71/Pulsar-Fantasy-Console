import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { AppId, CraftCartridge } from '../../types/craft';
import {
  PixelPauseIcon,
  PixelPlayIcon,
  PixelResetIcon,
} from './PixelChromeIcons';
import { PulsarLogo } from './PulsarLogo';

interface OsTopBarProps {
  projects: CraftCartridge[];
  activeProjectId: string;
  isStageOpen: boolean;
  isStagePlaying: boolean;
  onPlayStage: () => void;
  onTogglePauseStage: () => void;
  onResetStage: () => void;
  onOpenApp: (id: AppId) => void;
  onResetLayout: () => void;
  onCascadeWindows: () => void;
  onExportCartridge: () => void;
  onExportCartridgeZip: () => void;
  onExportStandaloneHtml: () => void;
  onExportOfflinePwaZip: () => void;
  onImportCartridgeFile: (file: File) => void;
  onOpenNewProject: () => void;
  onSwitchProject: (projectId: string) => void;
  onNewCartridge: () => void;
  onLoadStarterDemo?: () => void;
  onOpenSupport: () => void;
  onOpenLandingPage?: () => void;
  isSyncing?: boolean;
  bootIntroPhase?: 'waiting' | 'entering' | 'done';
}

type MenuKey = 'system' | 'project' | 'help' | null;

export function OsTopBar({
  projects,
  activeProjectId,
  isStageOpen,
  isStagePlaying,
  onPlayStage,
  onTogglePauseStage,
  onResetStage,
  onOpenApp,
  onResetLayout,
  onCascadeWindows,
  onExportCartridge,
  onExportCartridgeZip,
  onExportStandaloneHtml,
  onExportOfflinePwaZip,
  onImportCartridgeFile,
  onOpenNewProject,
  onSwitchProject,
  onNewCartridge,
  onLoadStarterDemo,
  onOpenSupport,
  onOpenLandingPage,
  isSyncing = false,
  bootIntroPhase = 'done',
}: OsTopBarProps) {
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const barRef = useRef<HTMLElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  const toggleMenu = (key: MenuKey) => {
    setOpenMenu((prev) => (prev === key ? null : key));
  };

  const runAction = (fn: () => void) => {
    setOpenMenu(null);
    fn();
  };

  const stageRunning = isStageOpen && isStagePlaying;

  const menuItemCls =
    'flex w-full items-center justify-between gap-3 px-2.5 py-1.5 text-left font-mono-tech text-[11px] font-medium whitespace-nowrap text-[var(--craft-text)] transition-colors hover:bg-[var(--craft-accent)] hover:text-white cursor-pointer';

  return (
    <header
      ref={barRef}
      className={`neu-bar relative z-[900] flex h-9 w-full shrink-0 items-center justify-between gap-2 border-b-2 px-2.5 select-none sm:grid sm:grid-cols-[1fr_auto_1fr] ${
        bootIntroPhase === 'waiting'
          ? 'craft-boot-top-wait'
          : bootIntroPhase === 'entering'
            ? 'craft-boot-top-enter'
            : ''
      }`}
    >
      {/* Left: OS Menus + Left Cooling Louvers */}
      <div className="flex min-w-0 items-center gap-2.5">
        <nav className="flex shrink-0 items-center gap-1 font-pixel text-[10px]">
          {(
            [
              ['system', 'System'],
              ['project', 'Project'],
              ['help', 'Help'],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="relative">
              <button
                type="button"
                onClick={() => toggleMenu(key)}
                onMouseEnter={() => {
                  if (openMenu && openMenu !== key) {
                    setOpenMenu(key);
                  }
                }}
                className={`h-6 px-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  openMenu === key
                    ? 'craft-topbar-menu-btn-active'
                    : 'craft-topbar-menu-btn'
                }`}
              >
                {label}
              </button>

              <AnimatePresence>
                {openMenu === key && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.12 }}
                    className="neu-window craft-dropdown-panel-attached absolute left-0 top-7 z-[950] w-72 p-1 text-xs"
                  >
                    {key === 'system' && (
                      <>
                        <button
                          type="button"
                          onClick={() => runAction(onOpenSupport)}
                          className={`${menuItemCls} font-bold`}
                        >
                          <span>About PULSAR</span>
                          <span className="text-[10px] opacity-75">v1.0</span>
                        </button>
                        {onOpenLandingPage && (
                          <button
                            type="button"
                            onClick={() => runAction(onOpenLandingPage)}
                            className={menuItemCls}
                          >
                            <span>Overview / Landing Page</span>
                          </button>
                        )}
                        <div className="my-1 h-px bg-[var(--craft-divider)]" />
                        <button
                          type="button"
                          onClick={() => runAction(() => onOpenApp('desktop-prefs'))}
                          className={menuItemCls}
                        >
                          <span>Preferences</span>
                        </button>
                        <div className="my-1 h-px bg-[var(--craft-divider)]" />
                        <button
                          type="button"
                          onClick={() => runAction(onCascadeWindows)}
                          className={menuItemCls}
                        >
                          <span>Arrange Default Workspace</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => runAction(onResetLayout)}
                          className={menuItemCls}
                        >
                          <span>Reset Desktop Layout</span>
                        </button>
                      </>
                    )}
                    {key === 'project' && (
                      <>
                        <button
                          type="button"
                          onClick={() => runAction(onOpenNewProject)}
                          className={`${menuItemCls} font-bold text-[var(--craft-accent)]`}
                        >
                          <span>+ New Project…</span>
                          <span className="shrink-0 text-[10px]">New</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => runAction(() => onOpenApp('craft-project'))}
                          className={`${menuItemCls} font-bold`}
                        >
                          <span>Project Properties…</span>
                          <span className="shrink-0 text-[10px] opacity-75">Info</span>
                        </button>
                        {onLoadStarterDemo && (
                          <button
                            type="button"
                            onClick={() => runAction(onLoadStarterDemo)}
                            className={`${menuItemCls} font-bold text-[var(--craft-accent)]`}
                            title="Load Pixel Runner playable platformer demo into current disk"
                          >
                            <span>Load Demo (Pixel Runner)</span>
                            <span className="shrink-0 text-[10px]">Demo</span>
                          </button>
                        )}
                        {projects.length > 1 && (
                          <>
                            <div className="my-1 h-px bg-[var(--craft-divider)]" />
                            <div className="px-2.5 py-0.5 font-pixel text-[9px] font-bold uppercase tracking-wide text-[var(--craft-text-muted)]">
                              Switch Project ({projects.length})
                            </div>
                            <div className="craft-scroll max-h-36 overflow-y-auto">
                              {projects.map((proj) => {
                                const isCurrent = proj.id === activeProjectId;
                                return (
                                  <button
                                    key={proj.id}
                                    type="button"
                                    onClick={() => runAction(() => onSwitchProject(proj.id))}
                                    className={`${menuItemCls} ${isCurrent ? 'font-bold' : ''}`}
                                  >
                                    <span className="flex min-w-0 items-center gap-1.5">
                                      <span
                                        className={`inline-block h-1.5 w-1.5 shrink-0 ${
                                          isCurrent ? 'bg-emerald-500' : 'bg-transparent'
                                        }`}
                                      />
                                      <span className="truncate">{proj.title}</span>
                                    </span>
                                    {isCurrent && (
                                      <span className="ml-2 shrink-0 text-[9px] opacity-75">
                                        Active
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </>
                        )}
                        <div className="my-1 h-px bg-[var(--craft-divider)]" />
                        <div className="px-2.5 pt-1 pb-0.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-wider text-[var(--craft-text-muted)]">
                          Build for External
                        </div>
                        <button
                          type="button"
                          onClick={() => runAction(onExportStandaloneHtml)}
                          className={`${menuItemCls} font-bold text-[var(--craft-accent)]`}
                          title="Single-file offline executable WebApp (double-click to run on Windows, Mac, or Linux)"
                        >
                          <span>Offline WebApp (.html)</span>
                          <span className="shrink-0 text-[10px]">1-File</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => runAction(onExportOfflinePwaZip)}
                          className={menuItemCls}
                          title="Download complete offline installable PWA folder (.zip) ready for Win/Mac/Linux or EXE wrappers"
                        >
                          <span>Offline PWA (.zip)</span>
                          <span className="shrink-0 text-[10px] opacity-75">PWA</span>
                        </button>
                        <div className="my-1 h-px bg-[var(--craft-divider)]" />
                        <div className="px-2.5 pt-1 pb-0.5 font-mono-tech text-[9.5px] font-bold uppercase tracking-wider text-[var(--craft-text-muted)]">
                          Disk Backup &amp; Import
                        </div>
                        <button
                          type="button"
                          onClick={() => runAction(onExportCartridgeZip)}
                          className={menuItemCls}
                          title="Backup project as structured disk archive (.zip)"
                        >
                          <span>Backup Disk (.zip)</span>
                          <span className="shrink-0 text-[10px] opacity-75">ZIP</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => runAction(onExportCartridge)}
                          className={menuItemCls}
                          title="Backup compact PULSAR disk file (.json)"
                        >
                          <span>Backup Disk (.json)</span>
                          <span className="shrink-0 text-[10px] opacity-75">JSON</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenu(null);
                            importInputRef.current?.click();
                          }}
                          className={menuItemCls}
                        >
                          <span>Import Disk (.zip / .json)</span>
                        </button>
                        <div className="my-1 h-px bg-[var(--craft-divider)]" />
                        <button
                          type="button"
                          onClick={() => runAction(onNewCartridge)}
                          className={menuItemCls}
                        >
                          <span>Reset Current Disk</span>
                        </button>
                      </>
                    )}
                    {key === 'help' && (
                      <div className="space-y-1.5 px-2.5 py-1.5 font-mono-tech text-[11px] leading-relaxed text-[var(--craft-text-muted)]">
                        <p className="font-pixel text-[10px] font-bold text-[var(--craft-text)]">
                          PULSAR Workstation
                        </p>
                        <p>Virtual Home Computer &amp; Game OS in 640×360 EHB-64 widescreen.</p>
                        <p className="text-[10px]">
                          Stage: Arrows/WASD move · Space jump · Paint updates Stage live.
                        </p>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </nav>

        {/* Left Cooling-Louver Wing (Kühlrippen) */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden sm:flex flex-1 min-w-[18px] flex-col items-end justify-center gap-[3px]"
        >
          <span className="craft-vent-slat w-full" />
          <span className="craft-vent-slat w-[calc(100%-8px)]" />
          <span className="craft-vent-slat w-[calc(100%-16px)]" />
          <span className="craft-vent-slat w-[calc(100%-24px)]" />
          <span className="craft-vent-slat w-[calc(100%-32px)]" />
        </div>
      </div>

      {/* Center: Live Pulsar Pulse Emblem + Play · Pause · Reset */}
      <div className="flex items-center justify-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenSupport}
          title={
            isSyncing
              ? 'PULSAR · Syncing DH0:'
              : stageRunning
                ? 'PULSAR · Stage Running (60 Hz Pulse)'
                : 'About PULSAR'
          }
          aria-label="About PULSAR"
          className="flex h-6 w-6 items-center justify-center rounded-[4px] transition-colors hover:bg-[var(--craft-accent-soft)] cursor-pointer"
        >
          <PulsarLogo size={18} pulse={stageRunning || isSyncing ? 'active' : 'idle'} />
        </button>
        <div
          role="group"
          aria-label="Stage Playback Controls"
          className="neu-inset-sm craft-transport-bay flex items-center gap-1 p-0.5 shrink-0"
        >
          <button
            type="button"
            onClick={onPlayStage}
            title={stageRunning ? 'Running on PULSAR Stage' : 'Run PULSAR Stage'}
            aria-label="Play Stage"
            aria-pressed={stageRunning}
            className={`craft-transport-btn flex h-5 w-7 items-center justify-center cursor-pointer ${
              stageRunning
                ? 'craft-transport-btn-play-active'
                : 'craft-transport-btn-play'
            }`}
          >
            <PixelPlayIcon size={11} />
          </button>

          <button
            type="button"
            onClick={onTogglePauseStage}
            disabled={!isStageOpen}
            title={isStagePlaying ? 'Pause Stage' : 'Resume Stage'}
            aria-label={isStagePlaying ? 'Pause Stage' : 'Resume Stage'}
            aria-pressed={isStageOpen && !isStagePlaying}
            className={`craft-transport-btn flex h-5 w-7 items-center justify-center ${
              !isStageOpen
                ? 'craft-transport-btn-pause craft-transport-btn-disabled cursor-not-allowed'
                : !isStagePlaying
                  ? 'craft-transport-btn-pause-active cursor-pointer'
                  : 'craft-transport-btn-pause cursor-pointer'
            }`}
          >
            <PixelPauseIcon size={11} />
          </button>

          <button
            type="button"
            onClick={onResetStage}
            title="Restart Stage"
            aria-label="Restart Stage"
            className="craft-transport-btn craft-transport-btn-reset flex h-5 w-7 items-center justify-center cursor-pointer"
          >
            <PixelResetIcon size={11} />
          </button>
        </div>

      </div>

      {/* Right: Cooling Louvers */}
      <div className="flex min-w-0 items-center justify-end pr-1">
        {/* Right Cooling-Louver Wing (Kühlrippen) */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden sm:flex flex-1 min-w-[18px] flex-col items-start justify-center gap-[3px]"
        >
          <span className="craft-vent-slat craft-vent-slat-slotted w-full" />
          <span className="craft-vent-slat craft-vent-slat-slotted w-[calc(100%-8px)]" />
          <span className="craft-vent-slat craft-vent-slat-slotted w-[calc(100%-16px)]" />
          <span className="craft-vent-slat craft-vent-slat-slotted w-[calc(100%-24px)]" />
          <span className="craft-vent-slat craft-vent-slat-slotted w-[calc(100%-32px)]" />
        </div>
      </div>

      <input
        ref={importInputRef}
        type="file"
        accept=".zip,.pulsar.zip,.json,.pulsar.json,application/zip,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onImportCartridgeFile(file);
          e.target.value = '';
        }}
      />
    </header>
  );
}
