import { useRef, useState } from 'react';
import {
  ArchiveRestore,
  CheckCircle2,
  Download,
  FolderOpen,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  Unplug,
  Upload,
} from 'lucide-react';
import type { LocalDriveState } from '../../lib/localDriveSync';

export interface LocalDriveAppProps {
  driveState: LocalDriveState;
  projectCount: number;
  libraryAssetCount: number;
  folderCount: number;
  onMountFolder: () => Promise<void>;
  onReconnectFolder: () => Promise<void>;
  onUnmountFolder: () => void;
  onSyncNow: () => Promise<void>;
  onPullFromDrive: () => Promise<void>;
  onExportWorkspaceZip: () => void;
  onImportWorkspaceZip: (file: File) => Promise<void>;
}

function formatSyncTime(ms: number | null): string {
  if (!ms) return 'Not synced yet';
  try {
    return new Date(ms).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return 'Just now';
  }
}

export function LocalDriveApp({
  driveState,
  projectCount,
  libraryAssetCount,
  folderCount,
  onMountFolder,
  onReconnectFolder,
  onUnmountFolder,
  onSyncNow,
  onPullFromDrive,
  onExportWorkspaceZip,
  onImportWorkspaceZip,
}: LocalDriveAppProps) {
  const [busyAction, setBusyAction] = useState<'mount' | 'sync' | 'pull' | 'zip' | null>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);

  const isConnected = driveState.status === 'connected';
  const needsPermission = driveState.status === 'needs-permission';
  const isIframeBlocked = driveState.capability === 'iframe-blocked';
  const isUnsupported = driveState.capability === 'unsupported';

  const statusBadgeText =
    driveState.status === 'connected'
      ? `Connected (${driveState.folderName || 'DH0:'})`
      : driveState.status === 'needs-permission'
        ? `Reconnect (${driveState.folderName || 'DH0:'})`
        : driveState.status === 'syncing'
          ? 'Syncing...'
          : driveState.status === 'iframe-blocked'
            ? 'Preview iFrame (Use ZIP / New Tab)'
            : driveState.status === 'unsupported'
              ? 'Browser Storage Only'
              : 'Unmounted';

  const runAction = async (
    kind: 'mount' | 'sync' | 'pull' | 'zip',
    fn: () => Promise<void>
  ) => {
    setBusyAction(kind);
    try {
      await fn();
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="craft-scroll flex h-full flex-col gap-3 overflow-y-auto p-1">
      {/* Header Drive Overview */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[color-mix(in_srgb,var(--craft-ink-border)_65%,transparent)] bg-[var(--craft-inset-bg)] p-3.5 shadow-[inset_1px_1px_0_var(--craft-bevel-lo)]">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--craft-divider)] bg-[var(--craft-elevated)] text-[var(--craft-accent)]">
            <HardDrive size={22} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm font-bold text-[var(--craft-text)]">
                DH0: Local Hard Disk
              </h2>
              <span
                className={`font-mono-tech shrink-0 text-[10px] font-semibold ${
                  isConnected
                    ? 'text-[var(--craft-success)]'
                    : needsPermission
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-[var(--craft-text-muted)]'
                }`}
              >
                {statusBadgeText}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--craft-text-muted)]">
              Zero login required · All projects are saved locally in IndexedDB and optionally mirrored directly to your hard drive.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {needsPermission ? (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void runAction('mount', onReconnectFolder)}
              className="flex items-center gap-1.5 rounded-[6px] border border-[var(--craft-ink-border)] bg-[var(--craft-accent)] px-3 py-2 text-xs font-semibold text-white shadow-[0_1px_0_rgba(255,255,255,0.22)_inset,0_1px_0_rgba(0,0,0,0.2)] transition-[filter,transform] hover:brightness-110 active:translate-y-[1px] cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <CheckCircle2 size={13} />
              <span>Reconnect DH0:</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busyAction !== null || isIframeBlocked || isUnsupported}
              onClick={() => void runAction('mount', onMountFolder)}
              className="flex items-center gap-1.5 rounded-[6px] border border-[var(--craft-ink-border)] bg-[var(--craft-accent)] px-3 py-2 text-xs font-semibold text-white shadow-[0_1px_0_rgba(255,255,255,0.22)_inset,0_1px_0_rgba(0,0,0,0.2)] transition-[filter,transform] hover:brightness-110 active:translate-y-[1px] cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
            >
              <FolderOpen size={13} />
              <span>{isConnected ? 'Switch Folder...' : 'Mount Local Folder...'}</span>
            </button>
          )}

          {(isConnected || needsPermission) && (
            <button
              type="button"
              onClick={onUnmountFolder}
              title="Disconnect DH0: folder (all files remain safely in your folder and browser)"
              className="flex items-center gap-1 rounded-[6px] border border-[color-mix(in_srgb,var(--craft-ink-border)_68%,transparent)] bg-[var(--craft-elevated)] px-2.5 py-2 text-xs font-semibold text-[var(--craft-text-muted)] shadow-[0_1px_0_var(--craft-bevel-hi)_inset,0_1px_0_rgba(0,0,0,0.16)] transition-colors hover:border-[var(--craft-ink-border)] hover:text-[var(--craft-danger)] active:translate-y-[1px] cursor-pointer whitespace-nowrap"
            >
              <Unplug size={13} />
              <span>Unmount</span>
            </button>
          )}
        </div>
      </div>

      {/* Browser / iFrame Hint Banner when File System Access API cannot open in nested frame */}
      {(isIframeBlocked || isUnsupported || driveState.errorMessage) && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-[11px] text-[var(--craft-text)]">
          <ShieldAlert size={16} className="mt-0.5 shrink-0 text-amber-500" />
          <div className="space-y-1">
            <p className="font-semibold">
              {driveState.errorMessage
                ? driveState.errorMessage
                : isIframeBlocked
                  ? 'Direct folder mounting is disabled inside the embedded preview iFrame.'
                  : 'This browser does not support direct local folder mounting (File System Access API).'}
            </p>
            <p className="text-[var(--craft-text-muted)]">
              Open PULSAR in a standalone Chrome/Edge tab (outside the preview iFrame) to mount any local folder (including Dropbox, Google Drive Desktop, or iCloud) directly as <span className="font-mono-tech font-semibold">DH0:</span>. Alternatively, <span className="font-semibold">Full Workspace Backup (.pulsar-backup.zip)</span> below works immediately in every browser.
            </p>
          </div>
        </div>
      )}

      {/* Workspace Contents & Drive Stats */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="min-w-0 rounded-lg border border-[color-mix(in_srgb,var(--craft-ink-border)_65%,transparent)] bg-[var(--craft-inset-bg)] p-3 shadow-[inset_1px_1px_0_var(--craft-bevel-lo)]">
          <p className="truncate font-mono-tech text-[10px] uppercase tracking-wider text-[var(--craft-text-muted)]">
            Projects / Disks
          </p>
          <p className="mt-1 font-mono-tech text-lg font-bold tabular-nums text-[var(--craft-text)]">
            {projectCount}
          </p>
          <p className="truncate text-[10px] text-[var(--craft-text-muted)]">projects/*.pulsar.json</p>
        </div>
        <div className="min-w-0 rounded-lg border border-[color-mix(in_srgb,var(--craft-ink-border)_65%,transparent)] bg-[var(--craft-inset-bg)] p-3 shadow-[inset_1px_1px_0_var(--craft-bevel-lo)]">
          <p className="truncate font-mono-tech text-[10px] uppercase tracking-wider text-[var(--craft-text-muted)]">
            Library Assets
          </p>
          <p className="mt-1 font-mono-tech text-lg font-bold tabular-nums text-[var(--craft-text)]">
            {libraryAssetCount}
          </p>
          <p className="truncate text-[10px] text-[var(--craft-text-muted)]">library/*.json</p>
        </div>
        <div className="min-w-0 rounded-lg border border-[color-mix(in_srgb,var(--craft-ink-border)_65%,transparent)] bg-[var(--craft-inset-bg)] p-3 shadow-[inset_1px_1px_0_var(--craft-bevel-lo)]">
          <p className="truncate font-mono-tech text-[10px] uppercase tracking-wider text-[var(--craft-text-muted)]">
            Desktop &amp; Folders
          </p>
          <p className="mt-1 font-mono-tech text-lg font-bold tabular-nums text-[var(--craft-text)]">
            {folderCount}
          </p>
          <p className="truncate text-[10px] text-[var(--craft-text-muted)]">desktop-profile.json</p>
        </div>
      </div>

      {/* Two-column Actions: Direct DH0 Folder Mirror vs Universal ZIP Backup */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <section className="flex min-w-0 flex-col justify-between gap-4 rounded-lg border border-[color-mix(in_srgb,var(--craft-ink-border)_65%,transparent)] bg-[var(--craft-inset-bg)] p-3.5 shadow-[inset_1px_1px_0_var(--craft-bevel-lo)]">
          <div className="space-y-1.5">
            <h3 className="text-xs font-bold text-[var(--craft-text)]">
              Folder Mirroring (Auto-Sync to Disk)
            </h3>
            <p className="text-[11px] leading-relaxed text-[var(--craft-text-muted)]">
              Once a folder is mounted, PULSAR automatically writes changes to{' '}
              <span className="font-mono-tech">desktop-profile.json</span>,{' '}
              <span className="font-mono-tech">projects/</span>, and{' '}
              <span className="font-mono-tech">library/</span>.
            </p>
            <p className="pt-0.5 font-mono-tech text-[10px] tabular-nums text-[var(--craft-text-muted)]">
              Last Sync: {formatSyncTime(driveState.lastSyncedAtMs)}
              {driveState.syncedFilesCount > 0 ? ` · ${driveState.syncedFilesCount} files` : ''}
            </p>
          </div>

          <div className="mt-auto flex flex-col gap-2">
            <button
              type="button"
              disabled={!isConnected || busyAction !== null}
              onClick={() => void runAction('sync', onSyncNow)}
              className="flex h-9 w-full min-w-0 items-center justify-center gap-2 overflow-hidden rounded-[6px] border border-[var(--craft-ink-border)] bg-[var(--craft-accent)] px-3 text-xs font-semibold text-white shadow-[0_1px_0_rgba(255,255,255,0.22)_inset,0_1px_0_rgba(0,0,0,0.2)] transition-[filter,transform] hover:brightness-110 active:translate-y-[1px] cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
            >
              <RefreshCw size={13} className={`shrink-0 ${busyAction === 'sync' ? 'animate-spin' : ''}`} />
              <span className="truncate">Write to DH0: Now</span>
            </button>
            <button
              type="button"
              disabled={!isConnected || busyAction !== null}
              onClick={() => void runAction('pull', onPullFromDrive)}
              className="flex h-9 w-full min-w-0 items-center justify-center gap-2 overflow-hidden rounded-[6px] border border-[color-mix(in_srgb,var(--craft-ink-border)_68%,transparent)] bg-[var(--craft-elevated)] px-3 text-xs font-semibold text-[var(--craft-text)] shadow-[0_1px_0_var(--craft-bevel-hi)_inset,0_1px_0_rgba(0,0,0,0.16)] transition-colors hover:border-[var(--craft-ink-border)] hover:bg-[var(--craft-bevel-hi)] active:translate-y-[1px] cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
            >
              <ArchiveRestore size={13} className="shrink-0 text-[var(--craft-accent)]" />
              <span className="truncate">Load from DH0:</span>
            </button>
          </div>
        </section>

        <section className="flex min-w-0 flex-col justify-between gap-4 rounded-lg border border-[color-mix(in_srgb,var(--craft-ink-border)_65%,transparent)] bg-[var(--craft-inset-bg)] p-3.5 shadow-[inset_1px_1px_0_var(--craft-bevel-lo)]">
          <div className="space-y-1.5">
            <h3 className="text-xs font-bold text-[var(--craft-text)]">
              Full Workspace Backup (.zip)
            </h3>
            <p className="text-[11px] leading-relaxed text-[var(--craft-text-muted)]">
              Works in every browser and iFrame: Saves your entire desktop layout, all projects,
              and library assets into one portable{' '}
              <span className="font-mono-tech">.pulsar-backup.zip</span> file.
            </p>
          </div>

          <div className="mt-auto flex flex-col gap-2">
            <button
              type="button"
              onClick={onExportWorkspaceZip}
              className="flex h-9 w-full min-w-0 items-center justify-center gap-2 overflow-hidden rounded-[6px] border border-[var(--craft-ink-border)] bg-[var(--craft-accent)] px-3 text-xs font-semibold text-white shadow-[0_1px_0_rgba(255,255,255,0.22)_inset,0_1px_0_rgba(0,0,0,0.2)] transition-[filter,transform] hover:brightness-110 active:translate-y-[1px] cursor-pointer whitespace-nowrap"
            >
              <Download size={13} className="shrink-0" />
              <span className="truncate">Export Workspace (.zip)</span>
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => zipInputRef.current?.click()}
              className="flex h-9 w-full min-w-0 items-center justify-center gap-2 overflow-hidden rounded-[6px] border border-[color-mix(in_srgb,var(--craft-ink-border)_68%,transparent)] bg-[var(--craft-elevated)] px-3 text-xs font-semibold text-[var(--craft-text)] shadow-[0_1px_0_var(--craft-bevel-hi)_inset,0_1px_0_rgba(0,0,0,0.16)] transition-colors hover:border-[var(--craft-ink-border)] hover:bg-[var(--craft-bevel-hi)] active:translate-y-[1px] cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
            >
              <Upload size={13} className="shrink-0 text-[var(--craft-accent)]" />
              <span className="truncate">Import Backup (.zip)</span>
            </button>
            <input
              ref={zipInputRef}
              type="file"
              accept=".zip,.pulsar-backup.zip"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void runAction('zip', () => onImportWorkspaceZip(file));
                }
                e.currentTarget.value = '';
              }}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
