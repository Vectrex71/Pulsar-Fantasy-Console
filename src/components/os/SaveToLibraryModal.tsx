import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Folder, FolderOpen, FolderPlus, HardDrive, Plus, X } from 'lucide-react';
import {
  FOLDER_COLOR_OPTIONS,
  getFolderColorPalette,
  type DesktopFolder,
  type ExplorerPath,
  type FolderColor,
  type LibraryAsset,
  type ProjectAsset,
} from '../../types/craft';
import type { AssetDraft } from '../../lib/libraryImport';
import { useDraggableDialog } from '../../os/hooks/useDraggableDialog';
import { AssetPreviewThumb } from './AssetPreviewThumb';

interface SaveToLibraryModalProps {
  open: boolean;
  draft: AssetDraft | null;
  folders: DesktopFolder[];
  libraryAssets?: LibraryAsset[];
  onConfirm: (name: string, folderId?: string) => void;
  onCreateFolder: (
    name: string,
    parentPath: ExplorerPath,
    color?: FolderColor
  ) => DesktopFolder | null;
  onCancel: () => void;
}

interface FolderNode {
  folder: DesktopFolder;
  depth: number;
  rootArea: 'Desktop' | 'Disks';
}

const SPRING_OPEN = { type: 'spring' as const, stiffness: 420, damping: 28, mass: 0.78 };
const EXIT_ANIM = {
  scale: 0.9,
  y: 10,
  opacity: 0,
  transition: { duration: 0.16, ease: [0.4, 0, 0.6, 1] as const },
};

export function SaveToLibraryModal({
  open,
  draft,
  folders,
  libraryAssets = [],
  onConfirm,
  onCreateFolder,
  onCancel,
}: SaveToLibraryModalProps) {
  const [name, setName] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState<string | undefined>(undefined);
  const [newSubName, setNewSubName] = useState('');
  const [newSubColor, setNewSubColor] = useState<FolderColor>('yellow');
  const [showNewSubForm, setShowNewSubForm] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const subInputRef = useRef<HTMLInputElement>(null);
  const { dialogRef, handleTitlePointerDown, dragStyle } = useDraggableDialog<HTMLDivElement>(open);

  useEffect(() => {
    if (!open || !draft) return;
    setName(draft.name || 'Untitled Asset');
    setShowNewSubForm(false);
    setNewSubName('');
    setNewSubColor('yellow');
    // Pre-select a matching folder name if one exists (e.g. Sprites/Music/SFX/Backdrops/Text/Code)
    const kindHint =
      draft.kind === 'sprite'
        ? ['sprites', 'logos', 'gfx']
        : draft.kind === 'tile'
          ? ['tiles', 'tilesets', 'sprites', 'gfx']
          : draft.kind === 'backdrop'
            ? ['backdrops', 'backgrounds']
            : draft.kind === 'music'
              ? ['music', 'audio']
              : draft.kind === 'sfx' || draft.kind === 'sample'
                ? ['sfx', 'audio']
                : draft.kind === 'code'
                  ? ['code', 'scripts']
                  : draft.kind === 'text'
                    ? ['text', 'notes', 'docs']
                    : [];
    const matched = folders.find((f) => kindHint.includes(f.name.trim().toLowerCase()));
    setSelectedFolderId(matched ? matched.id : folders[0]?.id);
    window.setTimeout(() => {
      nameInputRef.current?.focus();
      nameInputRef.current?.select();
    }, 20);
  }, [open, draft, folders]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  const folderCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const f of folders) counts[f.id] = f.itemIds.length;
    for (const f of folders) {
      if (f.parentPath?.startsWith('/folders/')) {
        const pid = f.parentPath.slice('/folders/'.length);
        if (pid in counts) counts[pid] += 1;
      }
    }
    for (const a of libraryAssets) {
      if (a.folderId && a.folderId in counts) {
        counts[a.folderId] += 1;
      }
    }
    return counts;
  }, [folders, libraryAssets]);

  const folderTree = useMemo<FolderNode[]>(() => {
    const childrenByParent = new Map<string, DesktopFolder[]>();
    const desktopRoots: DesktopFolder[] = [];
    const diskRoots: DesktopFolder[] = [];

    for (const f of folders) {
      const parent = f.parentPath ?? '/desktop';
      if (parent.startsWith('/folders/')) {
        const list = childrenByParent.get(parent) ?? [];
        list.push(f);
        childrenByParent.set(parent, list);
      } else if (parent === '/desktop') {
        desktopRoots.push(f);
      } else {
        diskRoots.push(f);
      }
    }

    const out: FolderNode[] = [];
    const visited = new Set<string>();
    const walk = (folder: DesktopFolder, depth: number, rootArea: 'Desktop' | 'Disks') => {
      if (visited.has(folder.id)) return;
      visited.add(folder.id);
      out.push({ folder, depth, rootArea });
      const kids = childrenByParent.get(`/folders/${folder.id}`) ?? [];
      for (const kid of kids) {
        walk(kid, Math.min(depth + 1, 5), rootArea);
      }
    };

    for (const f of desktopRoots) walk(f, 0, 'Desktop');
    for (const f of diskRoots) walk(f, 0, 'Disks');
    // Safety net for orphaned nested folders whose parent was deleted
    for (const f of folders) {
      if (!visited.has(f.id)) walk(f, 0, 'Disks');
    }
    return out;
  }, [folders]);

  const previewAsset = useMemo<ProjectAsset | null>(() => {
    if (!draft) return null;
    return {
      ...(draft as ProjectAsset),
      id: draft.id ?? 'preview-library-draft',
      name: name.trim() || draft.name || 'Asset',
      updatedAtMs: Date.now(),
    };
  }, [draft, name]);

  const selectedFolder = folders.find((f) => f.id === selectedFolderId) ?? null;

  const handleCreateInlineFolder = () => {
    const clean = newSubName.trim();
    if (!clean) return;
    const parentPath: ExplorerPath = selectedFolderId ? `/folders/${selectedFolderId}` : '/desktop';
    const created = onCreateFolder(clean, parentPath, newSubColor);
    if (created) {
      setSelectedFolderId(created.id);
      setNewSubName('');
      setShowNewSubForm(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(name.trim() || draft?.name || 'Untitled Asset', selectedFolderId);
  };

  return (
    <AnimatePresence>
      {open && draft && (
        <div className="pointer-events-none fixed inset-0 z-[950] flex items-center justify-center p-4">
          <div ref={dialogRef} style={dragStyle} className="pointer-events-auto w-full max-w-md">
            <motion.div
              role="dialog"
              aria-modal="false"
              aria-label="Save to PULSAR Library"
              initial={{ scale: 0.91, y: 18, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={EXIT_ANIM}
              transition={SPRING_OPEN}
              className="neu-window neu-window-focused overflow-hidden"
            >
              <div
                onPointerDown={handleTitlePointerDown}
                className="craft-titlebar-active flex h-9 items-center justify-between px-2.5 select-none cursor-grab active:cursor-grabbing"
              >
                <div className="flex items-center gap-2">
                  <FolderPlus size={14} className="text-amber-300" />
                  <span className="font-pixel text-[11px] font-bold text-white">
                    Save to PULSAR Library
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onCancel}
                  aria-label="Close"
                  className="craft-titlebar-btn flex h-[22px] w-[22px] items-center justify-center hover:bg-[var(--craft-danger)] hover:text-white cursor-pointer"
                >
                  <X size={11} strokeWidth={2.8} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3 bg-[var(--craft-elevated)] p-3.5">
                {/* Asset Preview + Editable Name */}
                <div className="neu-inset-sm flex items-center gap-3 p-2.5">
                  {previewAsset && (
                    <div className="w-[74px] shrink-0">
                      <AssetPreviewThumb asset={previewAsset} sizeVariant="compact" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-pixel text-[9px] font-bold uppercase text-[var(--craft-text-muted)]">
                        Document Name
                      </label>
                      <span className="border border-[var(--craft-ink-border)] bg-[var(--craft-surface)] px-1.5 py-0.5 font-mono-tech text-[9px] font-bold uppercase text-[var(--craft-accent)]">
                        {draft.kind}
                      </span>
                    </div>
                    <input
                      ref={nameInputRef}
                      type="text"
                      required
                      maxLength={48}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Asset name..."
                      className="neu-inset-sm w-full px-2.5 py-1.5 font-mono-tech text-xs font-bold text-[var(--craft-text)] outline-none"
                    />
                  </div>
                </div>

                {/* Target Folder Tree */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-pixel text-[9.5px] font-bold text-[var(--craft-text)]">
                      Target PULSAR Folder
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewSubForm((prev) => !prev);
                        window.setTimeout(() => subInputRef.current?.focus(), 20);
                      }}
                      className="neu-btn flex items-center gap-1 px-2 py-0.5 font-mono-tech text-[10px] font-bold text-[var(--craft-accent)] cursor-pointer"
                    >
                      <Plus size={10} />
                      <span>{selectedFolder ? '+ Subfolder' : '+ Desktop Folder'}</span>
                    </button>
                  </div>

                  {/* Inline Folder / Subfolder Creation */}
                  {showNewSubForm && (
                    <div className="neu-inset-sm space-y-2 p-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                          Inside:{' '}
                          <strong className="text-[var(--craft-text)]">
                            {selectedFolder ? selectedFolder.name : 'Desktop'}
                          </strong>
                        </span>
                        <div className="flex items-center gap-1">
                          {FOLDER_COLOR_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setNewSubColor(opt.id)}
                              title={opt.label}
                              style={{ backgroundColor: opt.swatch }}
                              className={`h-3 w-3 border border-[var(--craft-ink-border)] cursor-pointer ${
                                newSubColor === opt.id ? 'ring-1 ring-[var(--craft-accent)] scale-110' : 'opacity-75'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          ref={subInputRef}
                          type="text"
                          maxLength={32}
                          value={newSubName}
                          onChange={(e) => setNewSubName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleCreateInlineFolder();
                            }
                          }}
                          placeholder={selectedFolder ? 'Subfolder name (e.g. Sprites)' : 'Folder name (e.g. Mein Stuff)'}
                          className="neu-inset-sm min-w-0 flex-1 px-2 py-1 font-mono-tech text-[11px] text-[var(--craft-text)] outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleCreateInlineFolder}
                          disabled={!newSubName.trim()}
                          className="border border-[var(--craft-ink-border)] bg-[var(--craft-accent)] px-2.5 py-1 font-pixel text-[9px] font-bold text-white disabled:opacity-45 cursor-pointer"
                        >
                          Create
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="craft-scroll neu-inset-sm max-h-[210px] overflow-y-auto p-1.5 space-y-0.5">
                    {/* Unfiled DISKS Root */}
                    <button
                      type="button"
                      onClick={() => setSelectedFolderId(undefined)}
                      className={`flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left transition-colors cursor-pointer ${
                        selectedFolderId === undefined
                          ? 'bg-[var(--craft-accent)] text-white'
                          : 'text-[var(--craft-text)] hover:bg-[var(--craft-surface)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <HardDrive size={12} className="shrink-0" />
                        <span className="truncate font-mono-tech text-[11px] font-bold">
                          PULSAR / DISKS (Unfiled)
                        </span>
                      </span>
                      {selectedFolderId === undefined && <Check size={12} className="shrink-0" />}
                    </button>

                    {folderTree.length === 0 ? (
                      <div className="px-2 py-3 text-center font-mono-tech text-[10.5px] text-[var(--craft-text-muted)]">
                        No folders yet. Click <strong>+ Desktop Folder</strong> above to create e.g.{' '}
                        <strong>Mein Stuff</strong>.
                      </div>
                    ) : (
                      folderTree.map(({ folder, depth, rootArea }) => {
                        const isSelected = selectedFolderId === folder.id;
                        const palette = getFolderColorPalette(folder.color);
                        const count = folderCounts[folder.id] ?? 0;
                        return (
                          <button
                            key={folder.id}
                            type="button"
                            onClick={() => setSelectedFolderId(folder.id)}
                            style={{ paddingLeft: `${8 + depth * 16}px` }}
                            className={`flex w-full items-center justify-between gap-2 pr-2 py-1.5 text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[var(--craft-accent)] text-white'
                                : 'text-[var(--craft-text)] hover:bg-[var(--craft-surface)]'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="h-2.5 w-2.5 shrink-0 border border-[var(--craft-ink-border)]"
                                style={{ backgroundColor: palette.strip }}
                              />
                              {isSelected ? (
                                <FolderOpen size={12} className="shrink-0" />
                              ) : (
                                <Folder size={12} className="shrink-0" />
                              )}
                              <span className="truncate font-mono-tech text-[11px] font-bold">
                                {folder.name}
                              </span>
                              {depth === 0 && (
                                <span
                                  className={`shrink-0 font-mono-tech text-[9px] ${
                                    isSelected ? 'text-white/80' : 'text-[var(--craft-text-muted)]'
                                  }`}
                                >
                                  ({rootArea})
                                </span>
                              )}
                            </span>
                            <span className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`font-mono-tech text-[9.5px] tabular-nums ${
                                  isSelected ? 'text-white/90' : 'text-[var(--craft-text-muted)]'
                                }`}
                              >
                                {count}
                              </span>
                              {isSelected && <Check size={12} />}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                <p className="font-mono-tech text-[10px] leading-snug text-[var(--craft-text-muted)]">
                  Saved independently of the active project in your PULSAR Library so you can drag or reuse it in any game.
                </p>

                <div className="flex items-center justify-end gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={onCancel}
                    className="neu-btn px-3 py-1.5 font-mono-tech text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="border-[1.5px] border-[var(--craft-ink-border)] bg-[var(--craft-accent)] px-4 py-1.5 font-pixel text-[10px] font-bold text-white shadow-[inset_1.5px_1.5px_0_rgba(255,255,255,0.3)] hover:brightness-110 transition-all cursor-pointer"
                  >
                    Save to PULSAR
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
}
