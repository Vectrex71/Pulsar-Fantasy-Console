import { useState, type ChangeEvent, type RefObject } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FolderOpen,
  Layers,
  Loader2,
  Play,
  X,
} from 'lucide-react';
import {
  GAME_GENRE_OPTIONS,
  MAX_GAME_GENRES,
  type GameGenreId,
} from '../../../lib/gameGenres';
import {
  formatStoreAssetMetaSummary,
  type StoreSubmissionPackage,
} from '../../../lib/githubStore';
import {
  CARTRIDGE_COLOR_OPTIONS,
  type CartridgeShellColor,
  type CraftCartridge,
  type ProjectAsset,
  type StoreItemCategory,
} from '../../../types/craft';
import { CraftCartridgeIcon, resolveCartridgeVariant } from '../../os/CraftCartridgeIcon';
import {
  ASSET_KIND_LABELS,
  CATEGORY_LABELS,
  getDefaultTagsForSubmission,
  getPresetTagsForSubmission,
} from './storePublishHelpers';

export type SubmitModalTab = 'details' | 'preview';

export interface CoverAssetChoice {
  id: string;
  label: string;
  source: 'Project' | 'Shot' | 'Library';
  previewUrl: string;
}

export interface StorePublishModalProps {
  submissionPackage: StoreSubmissionPackage;
  submitTab: SubmitModalTab;
  onChangeTab: (tab: SubmitModalTab) => void;
  subMode: 'cartridge' | 'asset';
  onChangeMode: (mode: 'cartridge' | 'asset') => void;
  subCategory: StoreItemCategory;
  onChangeCategory: (category: StoreItemCategory) => void;
  subGenres: GameGenreId[];
  onClearGenres: () => void;
  onToggleGenre: (genre: GameGenreId) => void;
  subArcade: boolean;
  onChangeArcade: (arcade: boolean) => void;
  availableProjects: CraftCartridge[];
  selectedSourceCartridge?: CraftCartridge;
  selectedSourceAssets: ProjectAsset[];
  selectedSourceAsset?: ProjectAsset;
  onSelectProject: (projectId: string) => void;
  onSelectAsset: (asset: ProjectAsset | undefined) => void;
  subId: string;
  onChangeId: (id: string) => void;
  subTitle: string;
  onChangeTitle: (title: string) => void;
  subAuthor: string;
  onChangeAuthor: (author: string) => void;
  subDescription: string;
  onChangeDescription: (desc: string) => void;
  subVersion: string;
  onChangeVersion: (version: string) => void;
  subColor: CartridgeShellColor;
  onChangeColor: (color: CartridgeShellColor) => void;
  subTags: string[];
  onSetTags: (updater: (prev: string[]) => string[]) => void;
  activePresetTags: readonly string[];
  onToggleTag: (tag: string) => void;
  subCoverDataUrl?: string;
  coverAssetChoices?: CoverAssetChoice[];
  onSelectCoverChoice?: (choice: CoverAssetChoice) => void;
  onClearCover: () => void;
  onCaptureStageCover: () => void;
  onUploadCoverFile: (e: ChangeEvent<HTMLInputElement>) => void;
  coverFileInputRef: RefObject<HTMLInputElement | null>;
  publishing: boolean;
  publishError: string | null;
  isMissingRequiredGameGenre: boolean;
  onTestLocally: () => void;
  onPublish: () => void;
  onDownloadJson?: () => void;
  onCopyJson?: () => void;
  onClose?: () => void;
  onDropExplorerPayload?: (rawJson: string) => void;
  diskCoverUrl?: string;
  isSourceActiveDisk?: boolean;
  embedded?: boolean;
}

export function StorePublishModal({
  submissionPackage,
  submitTab,
  onChangeTab,
  subMode,
  onChangeMode,
  subCategory,
  onChangeCategory,
  subGenres,
  onClearGenres,
  onToggleGenre,
  subArcade,
  onChangeArcade,
  availableProjects,
  selectedSourceCartridge,
  selectedSourceAssets,
  selectedSourceAsset,
  onSelectProject,
  onSelectAsset,
  subId,
  onChangeId,
  subTitle,
  onChangeTitle,
  subAuthor,
  onChangeAuthor,
  subDescription,
  onChangeDescription,
  subVersion,
  onChangeVersion,
  subColor,
  onChangeColor,
  subTags,
  onSetTags,
  activePresetTags,
  onToggleTag,
  subCoverDataUrl,
  coverAssetChoices = [],
  onSelectCoverChoice,
  onClearCover,
  onCaptureStageCover,
  onUploadCoverFile,
  coverFileInputRef,
  publishing,
  publishError,
  isMissingRequiredGameGenre,
  onTestLocally,
  onPublish,
  onDownloadJson,
  onCopyJson,
  onClose,
  onDropExplorerPayload,
  diskCoverUrl,
  isSourceActiveDisk = false,
  embedded = false,
}: StorePublishModalProps) {
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const [isDiskDragOver, setIsDiskDragOver] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const selectCartridgeCategory = (nextCategory: 'game' | 'tool') => {
    onChangeMode('cartridge');
    onChangeCategory(nextCategory);
    if (nextCategory !== 'game') onClearGenres();
    const allowed = getPresetTagsForSubmission('cartridge', nextCategory);
    onSetTags((prev) => {
      const kept = prev.filter((t) => allowed.includes(t));
      return kept.length > 0 ? kept : getDefaultTagsForSubmission('cartridge', nextCategory);
    });
  };

  const innerContent = (
    <div
      onClick={(e) => e.stopPropagation()}
      className={
        embedded
          ? 'flex h-full w-full flex-col overflow-hidden bg-[var(--craft-elevated)]'
          : 'neu-window flex max-h-[90vh] w-full max-w-[660px] flex-col overflow-hidden rounded-2xl border border-[var(--craft-ink-border)] bg-[var(--craft-elevated)] shadow-2xl'
      }
    >
      {/* Modal Header (omitted when embedded inside standalone OS window) */}
      {!embedded && (
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--craft-divider)] bg-[var(--craft-surface)] px-5 py-4">
          <h2 className="text-base font-bold tracking-tight text-[var(--craft-text)]">
            Submit a Disk
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Submit a Disk"
            className="neu-btn flex h-7 w-7 shrink-0 items-center justify-center text-[var(--craft-text)] cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* 2-Tab Switcher */}
      <div className="flex shrink-0 items-center gap-1.5 border-b border-[var(--craft-divider)] bg-[var(--craft-surface)]/55 px-5 py-2.5">
        {(
          [
            { id: 'details', label: '1. Disk Details', icon: null },
            { id: 'preview', label: '2. Live Preview', icon: Eye },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = submitTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeTab(t.id)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[var(--craft-accent)]/14 text-[var(--craft-accent)] ring-1 ring-[var(--craft-accent)]/40'
                  : 'text-[var(--craft-text-muted)] hover:bg-[var(--craft-elevated)] hover:text-[var(--craft-text)]'
              }`}
            >
              {Icon && <Icon size={12} />}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

        {/* Modal Body */}
        <div className="craft-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {submitTab === 'details' && (
            <div className="space-y-3.5">
              {/* Drag & Drop Disk Zone from Explorer */}
              <div
                onDragOver={(e) => {
                  const hasExplorer = e.dataTransfer.types.includes('application/x-craft-explorer');
                  if (!hasExplorer) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = e.dataTransfer.effectAllowed === 'move' ? 'move' : 'copy';
                  if (!isDiskDragOver) setIsDiskDragOver(true);
                }}
                onDragLeave={(e) => {
                  if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                  setIsDiskDragOver(false);
                }}
                onDrop={(e) => {
                  const raw = e.dataTransfer.getData('application/x-craft-explorer');
                  setIsDiskDragOver(false);
                  if (!raw) return;
                  e.preventDefault();
                  onDropExplorerPayload?.(raw);
                }}
                className={`flex items-center gap-3 rounded-xl border-2 border-dashed px-3.5 py-2.5 transition-all ${
                  isDiskDragOver
                    ? 'border-[var(--craft-accent)] bg-[var(--craft-accent)]/15 ring-2 ring-[var(--craft-accent)]/35'
                    : 'border-[var(--craft-divider)] bg-[var(--craft-surface)]/55 hover:border-[var(--craft-accent)]/50'
                }`}
              >
                <div className={selectedSourceCartridge ? 'shrink-0' : 'shrink-0 opacity-45 grayscale'}>
                  <CraftCartridgeIcon
                    iconKey={submissionPackage.metadataItem.iconKey}
                    variant={resolveCartridgeVariant(
                      selectedSourceCartridge?.id ?? submissionPackage.id,
                      false,
                      subCategory,
                      subColor
                    )}
                    size="sm"
                    coverDataUrl={diskCoverUrl ?? submissionPackage.metadataItem.diskCoverUrl}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-bold text-[var(--craft-text)]">
                    {isDiskDragOver
                      ? 'Release to load Disk for publishing!'
                      : selectedSourceCartridge
                        ? isSourceActiveDisk
                          ? 'Active disk loaded — drag another from Explorer to switch'
                          : 'Disk loaded — drag another from Explorer to switch'
                        : 'Drag a Disk from Explorer here'}
                  </p>
                  <p className="truncate font-tracker-mono text-[9.5px] text-[var(--craft-text-muted)]">
                    {selectedSourceCartridge
                      ? `${selectedSourceCartridge.title} · ${selectedSourceCartridge.spriteSize}×${selectedSourceCartridge.spriteSize} · ${selectedSourceAssets.length} Assets`
                      : 'No disk loaded'}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-md border px-2 py-0.5 font-tracker-mono text-[9px] font-bold uppercase ${
                    isDiskDragOver
                      ? 'border-[var(--craft-accent)] bg-[var(--craft-accent)] text-white'
                      : selectedSourceCartridge
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-400'
                        : 'border-[var(--craft-divider)] bg-[var(--craft-elevated)] text-[var(--craft-text-muted)]'
                  }`}
                >
                  {isDiskDragOver ? 'Drop' : selectedSourceCartridge ? 'Loaded' : 'Empty'}
                </span>
              </div>

              {/* Step 1: GAME vs TOOL vs Single Asset */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold text-[var(--craft-text)]">
                  What are you publishing? *
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'game', label: 'GAME' },
                      { id: 'tool', label: 'TOOL' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => selectCartridgeCategory(opt.id)}
                      className={`rounded-lg border px-2.5 py-2 text-[11px] font-bold transition-colors cursor-pointer ${
                        subMode === 'cartridge' && subCategory === opt.id
                          ? 'border-[var(--craft-accent)] bg-[var(--craft-accent)] text-white shadow-xs'
                          : 'neu-btn text-[var(--craft-text)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={selectedSourceAssets.length === 0}
                    title={
                      selectedSourceAssets.length === 0
                        ? 'This project has no assets yet.'
                        : undefined
                    }
                    onClick={() => {
                      if (selectedSourceAssets.length === 0) return;
                      onChangeMode('asset');
                      onClearGenres();
                      onSelectAsset(selectedSourceAsset);
                    }}
                    className={`rounded-lg border px-2.5 py-2 text-[11px] font-bold transition-colors ${
                      selectedSourceAssets.length === 0
                        ? 'neu-btn text-[var(--craft-text-muted)] opacity-50 cursor-not-allowed'
                        : subMode === 'asset'
                          ? 'border-[var(--craft-accent)] bg-[var(--craft-accent)] text-white shadow-xs cursor-pointer'
                          : 'neu-btn text-[var(--craft-text)] cursor-pointer'
                    }`}
                  >
                    ASSET ({selectedSourceAssets.length})
                  </button>
                </div>
              </div>

              {/* Required Fixed Game Genre Selection when GAME is chosen */}
              {subMode === 'cartridge' && subCategory === 'game' && (
                <div className="space-y-2 rounded-xl border border-[var(--craft-accent)]/40 bg-[var(--craft-accent)]/5 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[var(--craft-text)]">
                      Game Genre *{' '}
                      <span className="font-normal text-[var(--craft-text-muted)]">
                        (required — pick 1 to {MAX_GAME_GENRES})
                      </span>
                    </span>
                    <span className="font-mono-tech text-[10px] text-[var(--craft-accent)]">
                      {subGenres.length}/{MAX_GAME_GENRES} selected
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {GAME_GENRE_OPTIONS.map((g) => {
                      const active = subGenres.includes(g.id);
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => onToggleGenre(g.id)}
                          className={`rounded-md border px-2.5 py-1 text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'border-[var(--craft-accent)] bg-[var(--craft-accent)] text-white'
                              : 'neu-btn text-[var(--craft-text)]'
                          }`}
                        >
                          {g.label}
                        </button>
                      );
                    })}
                  </div>
                  {subGenres.length === 0 && (
                    <p className="text-[10.5px] font-semibold text-[var(--craft-danger)]">
                      Please select at least one genre so your game appears properly in Store &amp; Arcade menus.
                    </p>
                  )}
                  <label className="flex items-center gap-2 pt-1 text-[11px] text-[var(--craft-text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={subArcade}
                      onChange={(e) => onChangeArcade(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[var(--craft-accent)]"
                    />
                    <span>
                      Also list this game in <strong>Mobile Arcade</strong> (playable on phones)
                    </span>
                  </label>
                </div>
              )}

              {subMode === 'asset' && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[var(--craft-text)]">
                    Asset to Publish *
                  </span>
                  <select
                    value={selectedSourceAsset?.id ?? ''}
                    onChange={(e) => {
                      const found = selectedSourceAssets.find((a) => a.id === e.target.value);
                      onSelectAsset(found);
                    }}
                    className="neu-inset-sm w-full px-3 py-2 text-xs text-[var(--craft-text)] outline-none"
                  >
                    {selectedSourceAssets.map((a) => {
                      const bits = [ASSET_KIND_LABELS[a.kind]];
                      if (a.width && a.height) bits.push(`${a.width}×${a.height}`);
                      if ((a.frames?.length ?? 0) > 1) bits.push(`${a.frames?.length}f`);
                      if ((a.layers?.length ?? 0) > 1) bits.push(`${a.layers?.length}L`);
                      if (a.bpm) bits.push(`${a.bpm} BPM`);
                      if (a.audioDataUrl && a.kind === 'music') bits.push('MOD');
                      return (
                        <option key={a.id} value={a.id}>
                          {a.name} ({bits.join(' · ')})
                        </option>
                      );
                    })}
                  </select>
                </label>
              )}

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[var(--craft-text)]">
                  {subMode === 'asset' ? 'Asset Name *' : 'Disk Name *'}
                </span>
                <input
                  type="text"
                  maxLength={64}
                  value={subTitle}
                  onChange={(e) => onChangeTitle(e.target.value)}
                  placeholder={subMode === 'asset' ? 'e.g. Mecha Hero Walk Cycle' : 'e.g. Neon Breakout 64'}
                  className="neu-inset-sm w-full px-3 py-2 text-xs text-[var(--craft-text)] outline-none"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr]">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[var(--craft-text)]">
                    Source Cartridge Project *
                  </span>
                  <select
                    value={selectedSourceCartridge?.id ?? ''}
                    onChange={(e) => onSelectProject(e.target.value)}
                    className="neu-inset-sm w-full px-3 py-2 text-xs text-[var(--craft-text)] outline-none"
                  >
                    {availableProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.spriteSize}×{p.spriteSize} · {p.assets?.length ?? 0} Assets)
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[var(--craft-text)]">
                    Author / Creator *
                  </span>
                  <input
                    type="text"
                    maxLength={64}
                    value={subAuthor}
                    onChange={(e) => onChangeAuthor(e.target.value)}
                    placeholder="e.g. RetroCoder71"
                    className="neu-inset-sm w-full px-3 py-2 text-xs text-[var(--craft-text)] outline-none"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[var(--craft-text)]">
                  Description *
                </span>
                <textarea
                  rows={3}
                  maxLength={280}
                  value={subDescription}
                  onChange={(e) => onChangeDescription(e.target.value)}
                  placeholder="Concise overview of gameplay, controls, and features..."
                  className="neu-inset-sm w-full resize-none px-3 py-2 text-xs text-[var(--craft-text)] outline-none"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
                <div className="space-y-1">
                  <span className="block text-[11px] font-semibold text-[var(--craft-text)]">
                    Cartridge Shell Color
                  </span>
                  <div className="neu-inset-sm flex items-center gap-1.5 px-2.5 py-1.5">
                    {CARTRIDGE_COLOR_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeColor(opt.id)}
                        title={opt.label}
                        aria-label={`Color ${opt.label}`}
                        style={{ backgroundColor: opt.swatch }}
                        className={`h-5 w-5 rounded border border-black/40 transition-transform cursor-pointer ${
                          subColor === opt.id
                            ? 'scale-115 ring-2 ring-[var(--craft-accent)]'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[var(--craft-text)]">
                    Version
                  </span>
                  <input
                    type="text"
                    maxLength={20}
                    value={subVersion}
                    onChange={(e) => onChangeVersion(e.target.value)}
                    placeholder="1.0"
                    className="neu-inset-sm w-full px-3 py-2 font-mono-tech text-xs text-[var(--craft-text)] outline-none"
                  />
                </label>
              </div>

              {/* Stable Disk ID + Cover Screenshot */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr]">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[var(--craft-text)]">
                    Disk ID <span className="font-normal text-[var(--craft-text-muted)]">(for updates)</span>
                  </span>
                  <input
                    type="text"
                    maxLength={48}
                    value={subId}
                    onChange={(e) => onChangeId(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))}
                    placeholder={submissionPackage.slug}
                    className="neu-inset-sm w-full px-3 py-2 font-mono-tech text-xs text-[var(--craft-text)] outline-none"
                  />
                  <span className="block text-[9.5px] text-[var(--craft-text-muted)]">
                    Keep the same ID to publish updates (e.g. v1.0 → v1.1).
                  </span>
                </label>

                <div className="space-y-1">
                  <span className="block text-[11px] font-semibold text-[var(--craft-text)]">
                    Cover Screenshot <span className="font-normal text-[var(--craft-text-muted)]">(Store &amp; Arcade)</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onCaptureStageCover}
                      className="neu-btn inline-flex items-center gap-1 px-2.5 py-1.5 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Camera size={11} />
                      <span>Capture Stage</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoverPickerOpen((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                        coverPickerOpen
                          ? 'border-[var(--craft-accent)] bg-[var(--craft-accent)] text-white'
                          : 'neu-btn text-[var(--craft-text)]'
                      }`}
                    >
                      <FolderOpen size={11} />
                      <span>From Assets</span>
                    </button>
                    {subCoverDataUrl && (
                      <button
                        type="button"
                        onClick={onClearCover}
                        className="neu-btn px-2 py-1.5 text-[10.5px] font-semibold text-[var(--craft-danger)] cursor-pointer"
                        title="Remove cover screenshot"
                      >
                        Clear
                      </button>
                    )}
                    <input
                      ref={coverFileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => {
                        onUploadCoverFile(e);
                        setCoverPickerOpen(false);
                      }}
                      className="hidden"
                    />
                  </div>
                  {subCoverDataUrl && (
                    <div className="mt-1.5 overflow-hidden rounded-lg border border-[var(--craft-divider)] bg-[#090D16] w-32 aspect-[16/9]">
                      <img
                        src={subCoverDataUrl}
                        alt="Selected cover preview"
                        className="pixelated h-full w-full object-cover"
                      />
                    </div>
                  )}
                </div>
              </div>

              {coverPickerOpen && (
                <div className="space-y-2 rounded-xl border border-[var(--craft-accent)]/40 bg-[var(--craft-surface)]/70 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[var(--craft-text)]">
                      Pick Cover from PULSAR{' '}
                      <span className="font-normal text-[var(--craft-text-muted)]">
                        (Paint Assets, Screenshots &amp; Library)
                      </span>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => coverFileInputRef.current?.click()}
                        className="text-[10px] font-medium text-[var(--craft-text-muted)] underline hover:text-[var(--craft-accent)] cursor-pointer"
                      >
                        Import host file…
                      </button>
                      <button
                        type="button"
                        onClick={() => setCoverPickerOpen(false)}
                        aria-label="Close cover picker"
                        className="neu-btn flex h-5 w-5 items-center justify-center text-[var(--craft-text)] cursor-pointer"
                      >
                        <X size={10} />
                      </button>
                    </div>
                  </div>
                  {coverAssetChoices.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-[var(--craft-divider)] px-3 py-4 text-center text-[10.5px] text-[var(--craft-text-muted)]">
                      No visual assets yet — save a sprite or backdrop in Paint, or click Capture Stage.
                    </p>
                  ) : (
                    <div className="craft-scroll grid max-h-[190px] grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
                      {coverAssetChoices.map((choice) => {
                        const isSelected = subCoverDataUrl === choice.previewUrl;
                        return (
                          <button
                            key={choice.id}
                            type="button"
                            onClick={() => {
                              onSelectCoverChoice?.(choice);
                              setCoverPickerOpen(false);
                            }}
                            className={`group overflow-hidden rounded-lg border text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'border-[var(--craft-accent)] ring-1 ring-[var(--craft-accent)]'
                                : 'border-[var(--craft-divider)] hover:border-[var(--craft-accent)]/70'
                            }`}
                          >
                            <div className="aspect-[16/9] w-full overflow-hidden bg-[#090D16]">
                              <img
                                src={choice.previewUrl}
                                alt={choice.label}
                                className="pixelated h-full w-full object-cover transition-transform group-hover:scale-105"
                              />
                            </div>
                            <div className="bg-[var(--craft-elevated)] px-1.5 py-1">
                              <p className="truncate text-[9.5px] font-semibold text-[var(--craft-text)]">
                                {choice.label}
                              </p>
                              <p className="font-tracker-mono text-[8.5px] text-[var(--craft-text-muted)]">
                                {choice.source}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Fixed Context-Aware Tags & Features */}
              <div className="space-y-2">
                <span className="block text-[11px] font-semibold text-[var(--craft-text)]">
                  Tags &amp; Features
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {activePresetTags.map((tag) => {
                    const active = subTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => onToggleTag(tag)}
                        className={`rounded-md border px-2.5 py-1 text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'border-[var(--craft-accent)] bg-[var(--craft-accent)]/15 text-[var(--craft-accent)]'
                            : 'neu-btn text-[var(--craft-text-muted)]'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* GitHub Store Info & Error Feedback */}
              {publishError && (
                <div className="rounded-lg border border-[var(--craft-danger)]/50 bg-[var(--craft-danger)]/10 px-3 py-2 text-[11px] font-semibold text-[var(--craft-danger)]">
                  {publishError}
                </div>
              )}
              <div className="neu-inset-sm flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[10.5px] text-[var(--craft-text-muted)]">
                <span className="font-semibold text-[var(--craft-text)]">
                  {submissionPackage.embedsFullJsonInUrl
                    ? 'GitHub Store — submits to Vectrex71/Pulsar-Store'
                    : `GitHub Store — click Download .json, then attach ${submissionPackage.filename} in the GitHub Issue`}
                </span>
                <span className="font-tracker-mono tabular-nums text-[10px]">
                  {(submissionPackage.compactJson.length / 1024).toFixed(1)} KB
                </span>
              </div>
            </div>
          )}

          {submitTab === 'preview' && (
            <div className="space-y-4">
              <p className="text-[11px] text-[var(--craft-text-muted)]">
                Preview of how your disk will appear in the PULSAR Store once published. Use{' '}
                <strong className="text-[var(--craft-text)]">Test Locally</strong> for a temporary Store preview (cleared on Refresh).
              </p>
              <div className="overflow-hidden rounded-xl border border-[var(--craft-divider)] bg-[var(--craft-surface)]/75">
                {submissionPackage.metadataItem.coverDataUrl && (
                  <div className="aspect-[16/9] max-h-[200px] w-full overflow-hidden border-b border-[var(--craft-divider)] bg-[#090D16]">
                    <img
                      src={submissionPackage.metadataItem.coverDataUrl}
                      alt="Disk cover preview"
                      className="pixelated h-full w-full object-contain"
                    />
                  </div>
                )}
                <div className="p-4">
                  <div className="flex items-start gap-4">
                    <CraftCartridgeIcon
                      iconKey={submissionPackage.metadataItem.iconKey}
                      variant={resolveCartridgeVariant(
                        submissionPackage.id,
                        false,
                        submissionPackage.metadataItem.category,
                        subColor
                      )}
                      size="xl"
                      coverDataUrl={diskCoverUrl ?? submissionPackage.metadataItem.diskCoverUrl}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="truncate text-base font-bold text-[var(--craft-text)]">
                        {submissionPackage.metadataItem.title}
                      </h3>
                      <p className="text-xs text-[var(--craft-text-muted)]">
                        {CATEGORY_LABELS[submissionPackage.metadataItem.category]} · by{' '}
                        {submissionPackage.metadataItem.authorName} · v{subVersion || '1.0'}
                      </p>
                      <p className="pt-1 text-xs leading-relaxed text-[var(--craft-text-muted)]">
                        {submissionPackage.metadataItem.description}
                      </p>
                      {submissionPackage.metadataItem.tags &&
                        submissionPackage.metadataItem.tags.length > 0 && (
                          <p className="pt-1 font-mono-tech text-[10px] text-[var(--craft-accent)]">
                            {submissionPackage.metadataItem.tags.join(' · ')}
                          </p>
                        )}
                    </div>
                  </div>

                  {submissionPackage.metadataItem.itemKind === 'asset' && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--craft-divider)] pt-2.5 font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                      <Layers size={12} className="text-[var(--craft-accent)]" />
                      <span>
                        {submissionPackage.metadataItem.assetKind
                          ? ASSET_KIND_LABELS[submissionPackage.metadataItem.assetKind]
                          : 'Asset'}
                      </span>
                      {formatStoreAssetMetaSummary(submissionPackage.metadataItem) && (
                        <span>· {formatStoreAssetMetaSummary(submissionPackage.metadataItem)}</span>
                      )}
                    </div>
                  )}
                  {submissionPackage.metadataItem.cartridgeSnapshot && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--craft-divider)] pt-2.5 font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                      <Layers size={12} className="text-[var(--craft-accent)]" />
                      <span>
                        Sprite {submissionPackage.metadataItem.cartridgeSnapshot.spriteSize}×
                        {submissionPackage.metadataItem.cartridgeSnapshot.spriteSize}
                      </span>
                      <span>
                        · {submissionPackage.metadataItem.cartridgeSnapshot.assets?.length ?? 0} Assets
                      </span>
                      <span>
                        · {submissionPackage.metadataItem.cartridgeSnapshot.projectConfig?.scenes.length ?? 1} Scenes
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--craft-divider)] bg-[var(--craft-surface)] px-5 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={publishing}
              onClick={onTestLocally}
              className="neu-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-[var(--craft-accent)] cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <Play size={12} />
              <span>Test Locally</span>
            </button>
            {onDownloadJson && (
              <button
                type="button"
                disabled={publishing}
                onClick={onDownloadJson}
                className="neu-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--craft-text)] cursor-pointer whitespace-nowrap disabled:opacity-50"
                title={`Download ${submissionPackage.filename}`}
              >
                <Download size={12} />
                <span>Download .json</span>
              </button>
            )}
            {onCopyJson && (
              <button
                type="button"
                disabled={publishing}
                onClick={() => {
                  onCopyJson();
                  setCopiedJson(true);
                  setTimeout(() => setCopiedJson(false), 1800);
                }}
                className="neu-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--craft-text)] cursor-pointer whitespace-nowrap disabled:opacity-50"
                title="Copy compact JSON payload"
              >
                {copiedJson ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                <span>{copiedJson ? 'Copied' : 'Copy JSON'}</span>
              </button>
            )}
          </div>

          {isMissingRequiredGameGenre || publishing ? (
            <button
              type="button"
              disabled
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--craft-accent)] px-4 py-1.5 text-[11px] font-bold text-white shadow-sm opacity-50 cursor-not-allowed whitespace-nowrap"
            >
              {publishing ? <Loader2 size={13} className="animate-spin" /> : <ExternalLink size={13} />}
              <span>{publishing ? 'Preparing...' : 'Select Genre First'}</span>
            </button>
          ) : (
            <a
              href={submissionPackage.issueUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onPublish}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--craft-accent)] px-4 py-1.5 text-[11px] font-bold text-white shadow-sm transition-all whitespace-nowrap cursor-pointer hover:brightness-110"
            >
              <ExternalLink size={13} />
              <span>Submit to GitHub</span>
            </a>
          )}
        </div>
      </div>
  );

  if (embedded) {
    return innerContent;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Submit a Disk"
      onClick={onClose}
      className="fixed inset-0 z-[990] flex items-center justify-center bg-slate-950/60 p-3 sm:p-5"
    >
      {innerContent}
    </div>
  );
}
