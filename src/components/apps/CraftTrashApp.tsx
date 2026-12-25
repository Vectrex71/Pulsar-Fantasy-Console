import { useState } from 'react';
import { RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import type { ExplorerPath, TrashedItem } from '../../types/craft';
import type { ContextMenuState } from '../os/ContextMenu';
import { CraftCartridgeIcon, resolveCartridgeVariant } from '../os/CraftCartridgeIcon';
import { CraftDrawerArtwork } from '../os/DesktopFolderIcon';
import { CraftTrashIcon } from '../os/CraftTrashIcon';

export interface CraftTrashAppProps {
  trashedItems: TrashedItem[];
  onRestoreItem: (trashId: string) => void;
  onRestoreAll: () => void;
  onDeletePermanently: (trashId: string) => void;
  onEmptyTrash: () => void;
  onOpenContextMenu: (menu: ContextMenuState) => void;
}

function formatOrigin(path?: ExplorerPath): string {
  if (!path || path === '/cartridges') return 'DISKS';
  if (path === '/desktop') return 'Desktop';
  if (path === '/') return 'PULSAR';
  if (path.startsWith('/folders/')) return 'User Folder';
  return path;
}

export function CraftTrashApp({
  trashedItems,
  onRestoreItem,
  onRestoreAll,
  onDeletePermanently,
  onEmptyTrash,
  onOpenContextMenu,
}: CraftTrashAppProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  const openItemMenu = (item: TrashedItem, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedId(item.id);
    onOpenContextMenu({
      x: e.clientX,
      y: e.clientY,
      title: item.label,
      items: [
        {
          id: `trash-restore-${item.id}`,
          label: `Restore ${item.label}`,
          icon: <RotateCcw size={13} />,
          accent: true,
          onSelect: () => onRestoreItem(item.id),
        },
        { id: `trash-div-${item.id}`, divider: true },
        {
          id: `trash-purge-${item.id}`,
          label: 'Delete Permanently',
          icon: <Trash2 size={13} />,
          danger: true,
          onSelect: () => {
            onDeletePermanently(item.id);
            if (selectedId === item.id) setSelectedId(null);
          },
        },
      ],
    });
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--craft-elevated)] text-[var(--craft-text)] select-none">
      {/* Top Trash Action Bar */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-[var(--craft-divider)] bg-[var(--craft-surface)]/80 px-3">
        <div className="flex items-center gap-2 min-w-0">
          <Trash2 size={14} className="shrink-0 text-[var(--craft-danger)]" />
          <span className="font-mono-tech text-[11px] font-semibold truncate">
            {trashedItems.length === 0
              ? 'Trash is empty'
              : `${trashedItems.length} ${trashedItems.length === 1 ? 'item' : 'items'} in Trash`}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={trashedItems.length === 0}
            onClick={() => {
              setConfirmEmpty(false);
              onRestoreAll();
            }}
            className="neu-btn flex h-7 items-center gap-1.5 px-2.5 text-[11px] font-semibold text-[var(--craft-accent)] disabled:opacity-40 cursor-pointer disabled:cursor-default"
          >
            <RotateCcw size={11} />
            <span>Restore All</span>
          </button>

          {confirmEmpty && trashedItems.length > 0 ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setConfirmEmpty(false);
                  setSelectedId(null);
                  onEmptyTrash();
                }}
                className="flex h-7 items-center gap-1 rounded-lg bg-rose-600 px-2.5 text-[11px] font-semibold text-white hover:bg-rose-700 cursor-pointer"
              >
                <Trash2 size={11} />
                <span>Confirm Empty</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmEmpty(false)}
                className="neu-btn h-7 px-2 text-[11px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={trashedItems.length === 0}
              onClick={() => setConfirmEmpty(true)}
              className="neu-btn flex h-7 items-center gap-1.5 px-2.5 text-[11px] font-semibold text-[var(--craft-danger)] disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              <Trash2 size={11} />
              <span>Empty Trash</span>
            </button>
          )}
        </div>
      </div>

      {/* Trash Contents Area */}
      <section
        className="craft-scroll flex-1 overflow-y-auto p-3.5"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setSelectedId(null);
            setConfirmEmpty(false);
          }
        }}
      >
        {trashedItems.length === 0 ? (
          <div className="neu-inset-sm flex h-full min-h-[210px] flex-col items-center justify-center gap-2.5 p-6 text-center">
            <CraftTrashIcon size="lg" count={0} />
            <div className="space-y-1">
              <p className="text-xs font-bold text-[var(--craft-text)]">Trash is Empty</p>
              <p className="max-w-[330px] text-[11px] leading-relaxed text-[var(--craft-text-muted)]">
                Right-click any disk inside <span className="font-mono-tech font-semibold text-[var(--craft-text)]">DISKS</span> or drag user-created folders and disks onto the Desktop Trash to move them here.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            {trashedItems.map((item) => {
              const isSelected = selectedId === item.id;
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedId(item.id)}
                  onContextMenu={(e) => openItemMenu(item, e)}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-[var(--craft-accent)] transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[var(--craft-select-border)] bg-[var(--craft-select-bg)]'
                      : 'border-[var(--craft-divider)] bg-[var(--craft-surface)]/70 hover:bg-[var(--craft-surface)]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center">
                      {item.kind === 'folder' ? (
                        <CraftDrawerArtwork
                          uid={`trash-fld-${item.id}`}
                          color={item.folderColor}
                          count={item.folderItemIds?.length ?? 0}
                          width={40}
                          height={36}
                        />
                      ) : (
                        <CraftCartridgeIcon
                          iconKey={item.iconKey || 'tool'}
                          variant={resolveCartridgeVariant(item.itemId, false)}
                          size="sm"
                        />
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="truncate font-mono-tech text-[11.5px] font-bold uppercase tracking-wide text-[var(--craft-text)]">
                        {item.label}
                      </p>
                      <p className="truncate text-[10px] text-[var(--craft-text-muted)]">
                        {item.kind === 'folder' ? 'User Folder' : 'Disk'} · From{' '}
                        <span className="font-mono-tech uppercase">{formatOrigin(item.originalParentPath)}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRestoreItem(item.id);
                      }}
                      title={`Restore ${item.label}`}
                      className="neu-btn inline-flex items-center gap-1 px-2.5 py-1 text-[10.5px] font-semibold text-[var(--craft-accent)] cursor-pointer"
                    >
                      <RotateCcw size={11} />
                      <span>Restore</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeletePermanently(item.id);
                        if (selectedId === item.id) setSelectedId(null);
                      }}
                      title={`Permanently delete ${item.label}`}
                      aria-label={`Permanently delete ${item.label}`}
                      className="neu-btn inline-flex items-center px-2 py-1 text-[10.5px] font-semibold text-[var(--craft-danger)] hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom Protection Footer */}
      <footer className="flex h-7 shrink-0 items-center justify-between gap-2 border-t border-[var(--craft-divider)] bg-[var(--craft-surface)]/80 px-3 text-[10px] text-[var(--craft-text-muted)]">
        <span className="flex items-center gap-1.5 truncate">
          <ShieldCheck size={11} className="shrink-0 text-[var(--craft-accent)]" />
          <span className="truncate">
            SYSTEM &amp; TOOLS apps are protected and cannot be deleted.
          </span>
        </span>
        <span className="font-mono-tech tabular-nums shrink-0">
          {trashedItems.length}/32
        </span>
      </footer>
    </div>
  );
}
