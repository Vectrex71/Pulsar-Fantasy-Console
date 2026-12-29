import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildStoreSubmissionPackage,
  mapAssetKindToStoreCategory,
  sanitizeCoverDataUrl,
} from '../../lib/githubStore';
import {
  hydrateProjectPropertiesFromIdb,
  loadProjectProperties,
} from '../../lib/projectProperties';
import { resolveProjectDiskCoverUrl } from '../../lib/diskCoverPreview';
import { MAX_GAME_GENRES, type GameGenreId } from '../../lib/gameGenres';
import { mergeCartridgeWithLocalBlockly } from '../../os/cartridgeBlocklyMerge';
import { isWallpaperLibraryAsset } from '../../lib/systemAssets';
import type {
  CartridgeShellColor,
  CraftCartridge,
  LibraryAsset,
  ProjectAsset,
  StoreCatalogItem,
  StoreItemCategory,
} from '../../types/craft';
import {
  StorePublishModal,
  type CoverAssetChoice,
  type SubmitModalTab,
} from './store/StorePublishModal';
import {
  ASSET_KIND_LABELS,
  assetDefaultTags,
  deriveSubmissionIconKey,
  downscaleToCoverDataUrl,
  getPresetTagsForSubmission,
  renderAssetCoverDataUrl,
} from './store/storePublishHelpers';

interface CraftPublishAppProps {
  cartridge?: CraftCartridge;
  projects?: CraftCartridge[];
  libraryAssets?: LibraryAsset[];
  activeProjectCoverUrl?: string;
  onTestLocalStoreItem?: (item: StoreCatalogItem) => void;
  onStoreItemPublished?: (item: StoreCatalogItem) => void;
  onInstallToDesktop?: (item: StoreCatalogItem) => void;
  onOpenStore?: () => void;
  onNotify?: (msg: string) => void;
}

export function CraftPublishApp({
  cartridge,
  projects = [],
  libraryAssets = [],
  activeProjectCoverUrl,
  onTestLocalStoreItem,
  onOpenStore,
  onNotify,
}: CraftPublishAppProps) {
  const availableProjects = useMemo(() => {
    const map = new Map<string, CraftCartridge>();
    for (const p of projects) map.set(p.id, p);
    if (cartridge) map.set(cartridge.id, cartridge);
    return Array.from(map.values());
  }, [projects, cartridge]);

  const initialSource =
    availableProjects.find((p) => p.id === (cartridge?.id ?? '')) ?? availableProjects[0];

  const [submitTab, setSubmitTab] = useState<SubmitModalTab>('details');
  const [subMode, setSubMode] = useState<'cartridge' | 'asset'>('cartridge');
  const [subProjectId, setSubProjectId] = useState<string>(() => initialSource?.id ?? '');
  const [subAssetId, setSubAssetId] = useState<string>(() => initialSource?.assets?.[0]?.id ?? '');
  const [subId, setSubId] = useState('');
  const [subTitle, setSubTitle] = useState(() => initialSource?.title || 'My PULSAR Disk');
  const [subCategory, setSubCategory] = useState<StoreItemCategory>('game');
  const [subGenres, setSubGenres] = useState<GameGenreId[]>([]);
  const [subArcade, setSubArcade] = useState<boolean>(true);
  const [subDescription, setSubDescription] = useState(
    () =>
      initialSource?.projectConfig?.description?.trim() ||
      'PULSAR community game or tool.'
  );
  const [subAuthor, setSubAuthor] = useState(
    () => initialSource?.projectConfig?.coderName?.trim() || 'PULSAR Creator'
  );
  const [subVersion, setSubVersion] = useState(
    () => initialSource?.projectConfig?.version?.trim() || '1.0'
  );
  const [subColor, setSubColor] = useState<CartridgeShellColor>(
    () => initialSource?.projectConfig?.cartridgeColor ?? 'cobalt'
  );
  const [subTags, setSubTags] = useState<string[]>(['60 FPS']);
  const [subCoverDataUrl, setSubCoverDataUrl] = useState<string | undefined>(undefined);
  const [projectShots, setProjectShots] = useState<{ id: string; dataUrl: string }[]>([]);
  const [projectCoverMeta, setProjectCoverMeta] = useState<{
    projectId: string;
    iconDataUrl?: string;
    iconSpriteAssetId?: string;
  } | null>(null);
  const publishing = false;
  const [publishError, setPublishError] = useState<string | null>(null);
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);
  const activePreloadProjectRef = useRef<string>('');

  const applyScreenshotAsCover = (projectId: string, shot: string | undefined) => {
    if (!shot) {
      setSubCoverDataUrl(undefined);
      return false;
    }
    const direct = sanitizeCoverDataUrl(shot);
    if (direct) {
      setSubCoverDataUrl(direct);
      return true;
    }
    const img = new Image();
    img.onload = () => {
      if (activePreloadProjectRef.current !== projectId) return;
      const resized = downscaleToCoverDataUrl(img, img.naturalWidth, img.naturalHeight);
      if (resized) setSubCoverDataUrl(resized);
    };
    img.src = shot;
    return true;
  };

  const preloadProjectCover = (projectId: string | undefined) => {
    activePreloadProjectRef.current = projectId ?? '';
    if (!projectId) {
      setProjectShots([]);
      setProjectCoverMeta(null);
      setSubCoverDataUrl(undefined);
      return;
    }
    const syncProps = loadProjectProperties(projectId);
    setProjectCoverMeta({
      projectId,
      iconDataUrl: syncProps.iconDataUrl,
      iconSpriteAssetId: syncProps.iconSpriteAssetId,
    });
    const syncShots = syncProps.screenshots;
    setProjectShots(syncShots.map((s, idx) => ({ id: s.id || `shot-${idx}`, dataUrl: s.dataUrl })));
    if (!applyScreenshotAsCover(projectId, syncShots[0]?.dataUrl)) {
      setSubCoverDataUrl(undefined);
    }
    void hydrateProjectPropertiesFromIdb(projectId).then((idbProps) => {
      if (activePreloadProjectRef.current !== projectId) return;
      if (idbProps) {
        setProjectCoverMeta({
          projectId,
          iconDataUrl: idbProps.iconDataUrl ?? syncProps.iconDataUrl,
          iconSpriteAssetId: idbProps.iconSpriteAssetId ?? syncProps.iconSpriteAssetId,
        });
      }
      const shots = idbProps?.screenshots ?? [];
      if (shots.length > 0) {
        setProjectShots(shots.map((s, idx) => ({ id: s.id || `shot-${idx}`, dataUrl: s.dataUrl })));
        if (!syncShots[0]?.dataUrl) {
          applyScreenshotAsCover(projectId, shots[0]?.dataUrl);
        }
      }
    });
  };

  // Preload active project's screenshot cover on mount
  useEffect(() => {
    if (initialSource?.id) {
      preloadProjectCover(initialSource.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyProjectDefaults = (source: CraftCartridge | undefined) => {
    setSubTitle(source?.title || 'My PULSAR Disk');
    setSubAuthor(source?.projectConfig?.coderName?.trim() || 'PULSAR Creator');
    setSubDescription(
      source?.projectConfig?.description?.trim() ||
        'PULSAR community game or tool.'
    );
    setSubColor(source?.projectConfig?.cartridgeColor ?? 'cobalt');
    setSubVersion(source?.projectConfig?.version?.trim() || '1.0');
    setSubAssetId(source?.assets?.[0]?.id ?? '');
    preloadProjectCover(source?.id);
  };

  const applySelectedAssetDefaults = (asset: ProjectAsset | undefined) => {
    if (!asset) return;
    setSubAssetId(asset.id);
    setSubId('');
    setSubTitle(asset.name);
    setSubCategory(mapAssetKindToStoreCategory(asset.kind));
    setSubTags(assetDefaultTags(asset));
    setSubDescription(
      `Reusable ${ASSET_KIND_LABELS[asset.kind]} created in PULSAR (${asset.kind === 'backdrop' && (asset.layers?.length ?? 0) > 1 ? `${asset.layers?.length} parallax layers` : asset.width && asset.height ? `${asset.width}×${asset.height}` : asset.kind}).`
    );
    const autoCover = renderAssetCoverDataUrl(asset);
    setSubCoverDataUrl(autoCover);
  };

  const handleSelectProject = (nextId: string) => {
    setSubProjectId(nextId);
    const found = availableProjects.find((p) => p.id === nextId);
    if (!found) return;
    applyProjectDefaults(found);
    if (subMode === 'asset' && (!found.assets || found.assets.length === 0)) {
      setSubMode('cartridge');
      setSubCategory('game');
    }
  };

  const handleChangeMode = (nextMode: 'cartridge' | 'asset') => {
    if (nextMode === 'cartridge' && subMode === 'asset') {
      const source = availableProjects.find((p) => p.id === subProjectId) ?? availableProjects[0];
      setSubId('');
      applyProjectDefaults(source);
    }
    setSubMode(nextMode);
  };

  const handleDropExplorerPayload = (rawJson: string) => {
    try {
      const payload = JSON.parse(rawJson) as { kind?: string; id?: string };
      if (payload.kind === 'project' && payload.id) {
        const found = availableProjects.find((p) => p.id === payload.id);
        if (!found) {
          onNotify?.('Could not find that project disk.');
          return;
        }
        setSubMode('cartridge');
        setSubProjectId(found.id);
        setSubId('');
        if (subCategory === 'shader') setSubCategory('game');
        applyProjectDefaults(found);
        setPublishError(null);
        setSubmitTab('details');
        onNotify?.(`Loaded "${found.title}" for publishing.`);
        return;
      }
      if (payload.kind === 'app' && payload.id) {
        onNotify?.('Only project disks from DISKS can be published to the Store.');
        return;
      }
      if (payload.kind === 'library-asset' && payload.id) {
        onNotify?.('Tip: To publish a single asset, drop its project disk and switch to ASSET.');
      }
    } catch {
      onNotify?.('Could not read the dropped item.');
    }
  };

  const selectedSourceCartridge = useMemo(() => {
    const raw =
      availableProjects.find((p) => p.id === subProjectId) ??
      cartridge ??
      availableProjects[0];
    return raw ? mergeCartridgeWithLocalBlockly(raw) : undefined;
  }, [availableProjects, subProjectId, cartridge]);

  const isSourceActiveDisk = Boolean(
    selectedSourceCartridge && cartridge && selectedSourceCartridge.id === cartridge.id
  );

  const activeDiskCoverUrl = useMemo(() => {
    if (!selectedSourceCartridge) return undefined;
    if (isSourceActiveDisk && activeProjectCoverUrl) {
      return activeProjectCoverUrl;
    }
    const meta =
      projectCoverMeta && projectCoverMeta.projectId === selectedSourceCartridge.id
        ? projectCoverMeta
        : undefined;
    return resolveProjectDiskCoverUrl(
      selectedSourceCartridge,
      meta?.iconDataUrl ?? selectedSourceCartridge.projectConfig?.iconDataUrl,
      meta?.iconSpriteAssetId ?? selectedSourceCartridge.projectConfig?.iconSpriteAssetId
    );
  }, [selectedSourceCartridge, isSourceActiveDisk, activeProjectCoverUrl, projectCoverMeta]);

  const selectedSourceAssets = useMemo(
    () => selectedSourceCartridge?.assets ?? [],
    [selectedSourceCartridge]
  );

  const selectedSourceAsset = useMemo(
    () => selectedSourceAssets.find((a) => a.id === subAssetId) ?? selectedSourceAssets[0],
    [selectedSourceAssets, subAssetId]
  );

  const coverAssetChoices = useMemo<CoverAssetChoice[]>(() => {
    const out: CoverAssetChoice[] = [];
    const seenIds = new Set<string>();

    // 1. Saved project screenshots
    projectShots.forEach((shot, idx) => {
      if (!shot.dataUrl) return;
      out.push({
        id: `shot-${shot.id}-${idx}`,
        label: `Screenshot ${idx + 1}`,
        source: 'Shot',
        previewUrl: shot.dataUrl,
      });
    });

    // 2. Project Paint visual assets (backdrops first, then sprites/tiles)
    const projectVisuals = [...selectedSourceAssets]
      .filter((a) => a.kind === 'backdrop' || a.kind === 'sprite' || a.kind === 'tile')
      .sort((a, b) => (a.kind === 'backdrop' ? -1 : b.kind === 'backdrop' ? 1 : 0));

    for (const asset of projectVisuals) {
      if (seenIds.has(asset.id)) continue;
      const preview =
        (asset.imageDataUrl && asset.imageDataUrl.startsWith('data:image/')
          ? asset.imageDataUrl
          : undefined) ?? renderAssetCoverDataUrl(asset);
      if (!preview) continue;
      seenIds.add(asset.id);
      out.push({
        id: `proj-${asset.id}`,
        label: asset.name,
        source: 'Project',
        previewUrl: preview,
      });
    }

    // 3. PULSAR Library visual assets (backdrops, sprites, tiles — excluding system wallpapers)
    const libraryVisuals = libraryAssets.filter(
      (a) =>
        !isWallpaperLibraryAsset(a) &&
        (a.kind === 'backdrop' || a.kind === 'sprite' || a.kind === 'tile') &&
        !seenIds.has(a.id)
    );
    for (const asset of libraryVisuals) {
      const preview =
        (asset.imageDataUrl &&
        (asset.imageDataUrl.startsWith('data:image/') || asset.imageDataUrl.startsWith('/'))
          ? asset.imageDataUrl
          : undefined) ?? renderAssetCoverDataUrl(asset);
      if (!preview) continue;
      seenIds.add(asset.id);
      out.push({
        id: `lib-${asset.id}`,
        label: asset.name,
        source: 'Library',
        previewUrl: preview,
      });
    }

    return out;
  }, [projectShots, selectedSourceAssets, libraryAssets]);

  const handleSelectCoverChoice = (choice: CoverAssetChoice) => {
    const direct = sanitizeCoverDataUrl(choice.previewUrl);
    if (direct) {
      setSubCoverDataUrl(direct);
      onNotify?.(`Selected "${choice.label}" as cover.`);
      return;
    }
    const img = new Image();
    img.onload = () => {
      const resized = downscaleToCoverDataUrl(img, img.naturalWidth, img.naturalHeight);
      if (!resized) {
        onNotify?.('Could not use that image as cover — try another asset.');
        return;
      }
      setSubCoverDataUrl(resized);
      onNotify?.(`Selected "${choice.label}" as cover.`);
    };
    img.onerror = () => onNotify?.('Could not load that image asset.');
    img.src = choice.previewUrl;
  };

  const activePresetTags = useMemo(
    () => getPresetTagsForSubmission(subMode, subCategory, selectedSourceAsset?.kind),
    [subMode, subCategory, selectedSourceAsset?.kind]
  );

  const effectiveIconKey = useMemo(
    () => deriveSubmissionIconKey(subMode, subCategory, selectedSourceAsset?.kind),
    [subMode, subCategory, selectedSourceAsset?.kind]
  );

  const submissionPackage = useMemo(() => {
    const isAsset = subMode === 'asset' && Boolean(selectedSourceAsset);
    const allowedTags = subTags.filter((t) => activePresetTags.includes(t));
    return buildStoreSubmissionPackage(
      {
        id: subId.trim() || undefined,
        submissionMode: isAsset ? 'asset' : 'cartridge',
        sourceAsset: isAsset ? selectedSourceAsset : undefined,
        title: subTitle || (isAsset ? selectedSourceAsset?.name || 'PULSAR Asset' : 'My PULSAR Disk'),
        category: subCategory,
        description: subDescription || (isAsset ? 'Community PULSAR Asset.' : 'Community PULSAR Disk.'),
        authorName: subAuthor || 'PULSAR Creator',
        iconKey: effectiveIconKey,
        tags: allowedTags,
        genres: !isAsset && subCategory === 'game' ? subGenres : undefined,
        arcade: !isAsset && subCategory === 'game' ? subArcade : undefined,
        cartridgeColor: subColor,
        version: subVersion || '1.0',
        coverDataUrl: subCoverDataUrl,
      },
      selectedSourceCartridge
    );
  }, [
    subMode,
    subId,
    subTitle,
    subCategory,
    subGenres,
    subArcade,
    subDescription,
    subAuthor,
    effectiveIconKey,
    subTags,
    activePresetTags,
    subColor,
    subVersion,
    subCoverDataUrl,
    selectedSourceCartridge,
    selectedSourceAsset,
  ]);

  const toggleSubGenre = (genre: GameGenreId) => {
    setSubGenres((prev) =>
      prev.includes(genre)
        ? prev.filter((g) => g !== genre)
        : prev.length >= MAX_GAME_GENRES
          ? prev
          : [...prev, genre]
    );
  };

  const isMissingRequiredGameGenre =
    subMode === 'cartridge' && subCategory === 'game' && subGenres.length === 0;

  const toggleSubTag = (tag: string) => {
    if (!activePresetTags.includes(tag)) return;
    setSubTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag].slice(0, 8)
    );
  };

  const handleCaptureStageCover = () => {
    const canvas = document.querySelector('canvas[data-craft-stage-canvas="true"]');
    if (!(canvas instanceof HTMLCanvasElement)) {
      onNotify?.('Open Stage first to capture a live screenshot.');
      return;
    }
    try {
      const dataUrl = downscaleToCoverDataUrl(canvas, canvas.width, canvas.height);
      if (!dataUrl) {
        onNotify?.('Could not capture Stage screenshot — try uploading an image.');
        return;
      }
      setSubCoverDataUrl(dataUrl);
      onNotify?.('Captured Stage screenshot as cover.');
    } catch {
      onNotify?.('Could not capture Stage screenshot — try uploading an image.');
    }
  };

  const handleUploadCoverFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      onNotify?.('Please select a PNG, JPEG, or WebP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const dataUrl = downscaleToCoverDataUrl(img, img.naturalWidth, img.naturalHeight);
        if (!dataUrl) {
          onNotify?.('Image is too large even after resizing — try a simpler screenshot.');
          return;
        }
        setSubCoverDataUrl(dataUrl);
        onNotify?.('Cover screenshot added.');
      };
      img.onerror = () => onNotify?.('Could not read the selected image.');
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleTestLocally = () => {
    onTestLocalStoreItem?.(submissionPackage.metadataItem);
    onOpenStore?.();
    onNotify?.(`"${submissionPackage.metadataItem.title}" mounted for local preview in Store.`);
  };

  const handleDownloadJson = () => {
    try {
      const blob = new Blob([submissionPackage.prettyJson], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = submissionPackage.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setPublishError(null);
      onNotify?.(`Downloaded ${submissionPackage.filename}.`);
    } catch {
      const msg = 'Could not generate JSON download.';
      setPublishError(msg);
      onNotify?.(msg);
    }
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(submissionPackage.compactJson);
      setPublishError(null);
      onNotify?.(`Copied ${submissionPackage.filename} JSON to clipboard.`);
    } catch {
      const msg = 'Clipboard unavailable — use Download .json instead.';
      setPublishError(msg);
      onNotify?.(msg);
    }
  };

  const handleGitHubSubmitClick = () => {
    if (isMissingRequiredGameGenre) {
      setSubmitTab('details');
      onNotify?.('Please select at least one Game Genre before submitting.');
      return;
    }
    setPublishError(null);
    if (!submissionPackage.embedsFullJsonInUrl) {
      handleDownloadJson();
      onNotify?.(
        `Opening GitHub Issue — attach ${submissionPackage.filename} and submit!`
      );
    } else {
      onNotify?.('Opening GitHub Store submission form...');
    }
  };

  return (
    <StorePublishModal
      embedded
      submissionPackage={submissionPackage}
      submitTab={submitTab}
      onChangeTab={setSubmitTab}
      subMode={subMode}
      onChangeMode={handleChangeMode}
      subCategory={subCategory}
      onChangeCategory={setSubCategory}
      subGenres={subGenres}
      onClearGenres={() => setSubGenres([])}
      onToggleGenre={toggleSubGenre}
      subArcade={subArcade}
      onChangeArcade={setSubArcade}
      availableProjects={availableProjects}
      selectedSourceCartridge={selectedSourceCartridge}
      selectedSourceAssets={selectedSourceAssets}
      selectedSourceAsset={selectedSourceAsset}
      onSelectProject={handleSelectProject}
      onSelectAsset={applySelectedAssetDefaults}
      subId={subId}
      onChangeId={setSubId}
      subTitle={subTitle}
      onChangeTitle={setSubTitle}
      subAuthor={subAuthor}
      onChangeAuthor={setSubAuthor}
      subDescription={subDescription}
      onChangeDescription={setSubDescription}
      subVersion={subVersion}
      onChangeVersion={setSubVersion}
      subColor={subColor}
      onChangeColor={setSubColor}
      subTags={subTags}
      onSetTags={setSubTags}
      activePresetTags={activePresetTags}
      onToggleTag={toggleSubTag}
      subCoverDataUrl={subCoverDataUrl}
      coverAssetChoices={coverAssetChoices}
      onSelectCoverChoice={handleSelectCoverChoice}
      onClearCover={() => setSubCoverDataUrl(undefined)}
      onCaptureStageCover={handleCaptureStageCover}
      onUploadCoverFile={handleUploadCoverFile}
      coverFileInputRef={coverFileInputRef}
      publishing={publishing}
      publishError={publishError}
      isMissingRequiredGameGenre={isMissingRequiredGameGenre}
      onTestLocally={handleTestLocally}
      onPublish={handleGitHubSubmitClick}
      onDownloadJson={handleDownloadJson}
      onCopyJson={() => void handleCopyJson()}
      onDropExplorerPayload={handleDropExplorerPayload}
      diskCoverUrl={activeDiskCoverUrl}
      isSourceActiveDisk={isSourceActiveDisk}
    />
  );
}
