import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  FileText,
  FolderPlus,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  LIBRARY_ASSET_DRAG_MIME,
  parseLibraryAssetDragData,
} from '../../lib/projectAssets';
import type { AssetDraft } from '../../lib/libraryImport';
import type { ProjectAsset } from '../../types/craft';

interface CraftTextAppProps {
  projectTitle: string;
  assets: ProjectAsset[];
  assetRequest?: { asset: ProjectAsset; nonce: number } | null;
  onUpsertAsset: (
    input: Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string }
  ) => ProjectAsset | null;
  onDeleteAsset: (assetId: string) => void;
  onSaveToLibraryFolder?: (draft: AssetDraft) => void;
  onNotify?: (msg: string) => void;
}

const MAX_TEXT_LEN = 4000;

export function CraftTextApp({
  projectTitle,
  assets,
  assetRequest,
  onUpsertAsset,
  onDeleteAsset,
  onSaveToLibraryFolder,
  onNotify,
}: CraftTextAppProps) {
  const textAssets = useMemo(
    () => assets.filter((a) => a.kind === 'text'),
    [assets]
  );

  const [selectedId, setSelectedId] = useState<string | undefined>(() => textAssets[0]?.id);
  const [name, setName] = useState<string>(() => textAssets[0]?.name ?? 'Project Notes');
  const [body, setBody] = useState<string>(() => textAssets[0]?.textBody ?? '');
  const [isDirty, setIsDirty] = useState<boolean>(false);

  const lastRequestNonceRef = useRef<number>(0);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const selectedAsset = useMemo(
    () => (selectedId ? textAssets.find((a) => a.id === selectedId) ?? null : null),
    [textAssets, selectedId]
  );

  // Open requested text asset from Assets Bin
  useEffect(() => {
    if (!assetRequest || assetRequest.nonce === lastRequestNonceRef.current) return;
    lastRequestNonceRef.current = assetRequest.nonce;
    if (assetRequest.asset.kind !== 'text') return;
    setSelectedId(assetRequest.asset.id);
    setName(assetRequest.asset.name);
    setBody(assetRequest.asset.textBody ?? '');
    setIsDirty(false);
  }, [assetRequest]);

  // Keep synced if selected asset gets updated externally (e.g. from Blocks file_write or rename)
  useEffect(() => {
    if (!selectedId) {
      if (textAssets.length > 0 && !isDirty && body === '' && name === 'Project Notes') {
        const first = textAssets[0];
        setSelectedId(first.id);
        setName(first.name);
        setBody(first.textBody ?? '');
      }
      return;
    }
    const live = textAssets.find((a) => a.id === selectedId);
    if (!live) {
      // Selected asset was deleted externally
      const fallback = textAssets[0];
      if (fallback) {
        setSelectedId(fallback.id);
        setName(fallback.name);
        setBody(fallback.textBody ?? '');
      } else {
        setSelectedId(undefined);
        setName('Project Notes');
        setBody('');
      }
      setIsDirty(false);
      return;
    }
    if (!isDirty) {
      setName(live.name);
      setBody(live.textBody ?? '');
    }
  }, [textAssets, selectedId, isDirty, body, name]);

  const handleSelectNote = (asset: ProjectAsset) => {
    if (isDirty && selectedAsset && selectedAsset.id !== asset.id) {
      // Auto-save current draft cleanly before switching notes
      const cleanName = name.trim().slice(0, 48) || selectedAsset.name;
      onUpsertAsset({
        id: selectedAsset.id,
        kind: 'text',
        name: cleanName,
        textBody: body.slice(0, MAX_TEXT_LEN),
      });
    }
    setSelectedId(asset.id);
    setName(asset.name);
    setBody(asset.textBody ?? '');
    setIsDirty(false);
  };

  const handleSave = useCallback(() => {
    const cleanName = name.trim().slice(0, 48) || `Note ${textAssets.length + 1}`;
    const saved = onUpsertAsset({
      id: selectedId,
      kind: 'text',
      name: cleanName,
      textBody: body.slice(0, MAX_TEXT_LEN),
    });
    if (saved) {
      setSelectedId(saved.id);
      setName(saved.name);
      setBody(saved.textBody ?? '');
      setIsDirty(false);
      onNotify?.(`Saved "${saved.name}" to Project Assets.`);
    }
  }, [name, body, selectedId, textAssets.length, onUpsertAsset, onNotify]);

  const handleCreateNewNote = () => {
    if (isDirty && (body.trim().length > 0 || selectedId)) {
      handleSave();
    }
    const baseName = `Note ${textAssets.length + 1}`;
    const saved = onUpsertAsset({
      kind: 'text',
      name: baseName,
      textBody: '',
    });
    if (saved) {
      setSelectedId(saved.id);
      setName(saved.name);
      setBody('');
      setIsDirty(false);
      window.setTimeout(() => textareaRef.current?.focus(), 20);
    } else {
      setSelectedId(undefined);
      setName(baseName);
      setBody('');
      setIsDirty(false);
    }
  };

  const handleDuplicate = () => {
    const cleanName = `${(name.trim() || 'Note').slice(0, 42)} Copy`;
    const saved = onUpsertAsset({
      kind: 'text',
      name: cleanName,
      textBody: body.slice(0, MAX_TEXT_LEN),
    });
    if (saved) {
      setSelectedId(saved.id);
      setName(saved.name);
      setBody(saved.textBody ?? '');
      setIsDirty(false);
      onNotify?.(`Duplicated as "${saved.name}".`);
    }
  };

  const handleDeleteCurrent = () => {
    if (!selectedId) {
      setName('Project Notes');
      setBody('');
      setIsDirty(false);
      return;
    }
    const deletedId = selectedId;
    const remaining = textAssets.filter((a) => a.id !== deletedId);
    onDeleteAsset(deletedId);
    if (remaining[0]) {
      setSelectedId(remaining[0].id);
      setName(remaining[0].name);
      setBody(remaining[0].textBody ?? '');
    } else {
      setSelectedId(undefined);
      setName('Project Notes');
      setBody('');
    }
    setIsDirty(false);
  };

  const handleExportTxt = () => {
    const slug =
      (name.trim() || 'notes')
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'notes';
    const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.txt`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
    onNotify?.(`Exported ${slug}.txt`);
  };

  const handleImportTxtFile = async (file: File) => {
    try {
      const raw = await file.text();
      const baseTitle = file.name.replace(/\.[^.]+$/, '').trim().slice(0, 48) || 'Imported Note';
      const clipped = raw.slice(0, MAX_TEXT_LEN);
      const saved = onUpsertAsset({
        kind: 'text',
        name: baseTitle,
        textBody: clipped,
      });
      if (saved) {
        setSelectedId(saved.id);
        setName(saved.name);
        setBody(saved.textBody ?? '');
        setIsDirty(false);
        onNotify?.(
          raw.length > MAX_TEXT_LEN
            ? `Imported "${saved.name}" (trimmed to ${MAX_TEXT_LEN} chars).`
            : `Imported "${saved.name}" into Project Assets.`
        );
      }
    } catch {
      onNotify?.('Could not read text file.');
    }
  };

  const stats = useMemo(() => {
    const lines = body.length === 0 ? 1 : body.split(/\r?\n/).length;
    const trimmed = body.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    return { lines, words, chars: body.length };
  }, [body]);

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      handleSave();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = `${body.slice(0, start)}  ${body.slice(end)}`.slice(0, MAX_TEXT_LEN);
      setBody(next);
      setIsDirty(true);
      window.requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = Math.min(next.length, start + 2);
      });
    }
  };

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(LIBRARY_ASSET_DRAG_MIME)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(e) => {
        const payload = parseLibraryAssetDragData(e.dataTransfer);
        if (!payload || payload.asset.kind !== 'text') return;
        e.preventDefault();
        if (payload.source === 'project') {
          handleSelectNote(payload.asset);
        } else {
          setSelectedId(undefined);
          setName(payload.asset.name);
          setBody(payload.asset.textBody ?? '');
          setIsDirty(true);
          onNotify?.(`Loaded "${payload.asset.name}" from PULSAR Library.`);
        }
      }}
      className="flex h-full min-h-0 w-full overflow-hidden bg-[var(--craft-bg)] text-[var(--craft-text)]"
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          handleSave();
        }
      }}
    >
      {/* Left Sidebar: Text & Notes stored inside Project Assets */}
      <aside className="flex w-[184px] shrink-0 flex-col border-r border-[var(--craft-divider)] bg-[var(--craft-surface)]/85 p-2 select-none">
        <div className="mb-2 flex items-center justify-between gap-1 px-1">
          <div className="min-w-0">
            <p className="truncate font-pixel text-[9px] font-bold uppercase text-[var(--craft-text)]">
              {projectTitle}
            </p>
            <p className="font-mono-tech text-[9px] text-[var(--craft-text-muted)]">
              {textAssets.length} {textAssets.length === 1 ? 'note' : 'notes'} in Assets
            </p>
          </div>
        </div>

        <div className="mb-2 grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={handleCreateNewNote}
            className="neu-btn flex items-center justify-center gap-1 py-1 font-mono-tech text-[10px] font-bold text-[var(--craft-accent-ink)] cursor-pointer"
            title="Create new text asset"
          >
            <Plus size={11} />
            <span>New</span>
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="neu-btn flex items-center justify-center gap-1 py-1 font-mono-tech text-[10px] font-semibold text-[var(--craft-text)] cursor-pointer"
            title="Import a .txt or .md file into Project Assets"
          >
            <Upload size={11} />
            <span>Import</span>
          </button>
        </div>

        <nav className="craft-scroll flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-0.5">
          {textAssets.length === 0 ? (
            <div className="neu-inset-sm p-2.5 text-center font-mono-tech text-[10px] leading-relaxed text-[var(--craft-text-muted)]">
              No saved notes yet. Write on the right and click <strong>Save</strong> to store inside Assets.
            </div>
          ) : (
            textAssets.map((asset) => {
              const active = asset.id === selectedId;
              const charLen = asset.textBody?.length ?? 0;
              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => handleSelectNote(asset)}
                  className={`group flex flex-col gap-0.5 rounded-md border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--craft-ink-border)] bg-[var(--craft-accent)] text-white'
                      : 'border-transparent bg-[var(--craft-elevated)]/65 text-[var(--craft-text)] hover:bg-[var(--craft-accent-soft)]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <FileText size={11} className="shrink-0 opacity-85" />
                    <span className="truncate font-mono-tech text-[11px] font-bold">
                      {asset.name}
                    </span>
                  </span>
                  <span
                    className={`truncate font-mono-tech text-[9px] ${
                      active ? 'text-white/80' : 'text-[var(--craft-text-muted)]'
                    }`}
                  >
                    {charLen} chars
                  </span>
                </button>
              );
            })
          )}
        </nav>

        <input
          ref={importInputRef}
          type="file"
          accept=".txt,.md,.json,.csv,text/plain,text/markdown"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleImportTxtFile(file);
            e.target.value = '';
          }}
        />
      </aside>

      {/* Main Text Editor Workspace */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Editor Toolbar */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--craft-divider)] bg-[var(--craft-topbar)] px-3 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <FileText size={14} className="shrink-0 text-[#8B5CF6]" />
            <input
              type="text"
              maxLength={48}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setIsDirty(true);
              }}
              placeholder="Note title..."
              aria-label="Note filename"
              className="neu-inset-sm min-w-[140px] max-w-[260px] flex-1 px-2.5 py-1 font-mono-tech text-xs font-bold text-[var(--craft-text)] outline-none"
            />
            {isDirty && (
              <span
                title="Unsaved changes"
                className="shrink-0 font-mono-tech text-[10px] font-bold text-[var(--craft-warning)]"
              >
                • Modified
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleSave}
              title="Save note to Project Assets (Ctrl+S)"
              className="flex items-center gap-1 border-[1.5px] border-[var(--craft-ink-border)] bg-[var(--craft-accent)] px-2.5 py-1 font-pixel text-[9px] font-bold text-white hover:brightness-110 active:scale-95 transition-all cursor-pointer"
            >
              <Save size={11} />
              <span>TO PROJECT</span>
            </button>

            {onSaveToLibraryFolder && (
              <button
                type="button"
                onClick={() =>
                  onSaveToLibraryFolder({
                    kind: 'text',
                    name: name.trim().slice(0, 48) || `Note ${textAssets.length + 1}`,
                    textBody: body.slice(0, MAX_TEXT_LEN),
                  })
                }
                title="Save note directly to a PULSAR Folder"
                className="neu-btn flex items-center gap-1 px-2 py-1 font-pixel text-[9px] font-bold cursor-pointer"
              >
                <FolderPlus size={11} className="text-amber-500" />
                <span>TO PULSAR</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportTxt}
              title="Download as .txt file"
              className="neu-btn flex items-center gap-1 px-2 py-1 font-mono-tech text-[10px] font-semibold cursor-pointer"
            >
              <Download size={11} />
              <span>.TXT</span>
            </button>

            <button
              type="button"
              onClick={handleDuplicate}
              title="Duplicate note"
              aria-label="Duplicate note"
              className="neu-btn flex h-7 w-7 items-center justify-center cursor-pointer"
            >
              <Copy size={12} />
            </button>

            <button
              type="button"
              onClick={handleDeleteCurrent}
              title={selectedId ? 'Delete note from Assets' : 'Clear draft'}
              aria-label="Delete note"
              className="neu-btn flex h-7 w-7 items-center justify-center text-[var(--craft-text-muted)] hover:text-[var(--craft-danger)] cursor-pointer"
            >
              <Trash2 size={12} />
            </button>
          </div>
        </header>

        {/* Writing Canvas */}
        <div className="flex min-h-0 flex-1 flex-col p-2.5">
          <textarea
            ref={textareaRef}
            value={body}
            maxLength={MAX_TEXT_LEN}
            onChange={(e) => {
              setBody(e.target.value);
              setIsDirty(true);
            }}
            onKeyDown={handleEditorKeyDown}
            spellCheck={false}
            placeholder="Write project notes, game design ideas, level codes, TODOs, or lore here...&#10;&#10;• Saved directly inside your project's Assets (category: Text).&#10;• Exported cleanly as Assets/Text/<name>.txt in .pulsar.zip disks.&#10;• Readable & writable from Blocks via Files & OS (read/write disk file)."
            className="neu-inset-sm craft-scroll h-full w-full flex-1 resize-none p-3 font-mono-tech text-[12.5px] leading-relaxed text-[var(--craft-text)] placeholder:text-[var(--craft-text-muted)]/75 outline-none selection:bg-[var(--craft-accent)] selection:text-white"
          />
        </div>

        {/* Status Bar */}
        <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--craft-divider)] bg-[var(--craft-topbar)]/85 px-3 py-1 font-mono-tech text-[10px] text-[var(--craft-text-muted)] select-none">
          <span className="truncate">
            Assets/Text/{name.trim() || 'note'}.txt · Ctrl+S to save
          </span>
          <span className="shrink-0 tabular-nums">
            Ln {stats.lines} · {stats.words} words · {stats.chars}/{MAX_TEXT_LEN}
          </span>
        </footer>
      </div>
    </div>
  );
}
