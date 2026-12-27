import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FolderPlus,
  Gamepad2,
  Layers,
  LayoutGrid,
  Loader2,
  Paintbrush,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import {
  deleteFirestoreStoreDisk,
  isStoreAdminEmail,
  publishDiskToFirestoreStore,
} from '../../lib/firestoreStore';
import {
  buildStoreSubmissionPackage,
  formatStoreAssetMetaSummary,
  hydrateStoreItemSnapshot,
  mapAssetKindToStoreCategory,
  sanitizeCoverDataUrl,
  type GitHubStoreFetchStatus,
} from '../../lib/githubStore';
import {
  hydrateProjectPropertiesFromIdb,
  loadProjectProperties,
} from '../../lib/projectProperties';
import {
  GAME_GENRE_OPTIONS,
  MAX_GAME_GENRES,
  getGameGenreLabel,
  resolveItemGameGenres,
  type GameGenreId,
} from '../../lib/gameGenres';
import type { AssetDraft } from '../../lib/libraryImport';
import { mergeCartridgeWithLocalBlockly } from '../../os/cartridgeBlocklyMerge';
import type {
  CartridgeShellColor,
  CraftCartridge,
  ProjectAsset,
  StoreCatalogItem,
  StoreItemCategory,
} from '../../types/craft';
import { CraftCartridgeIcon, resolveCartridgeVariant } from '../os/CraftCartridgeIcon';
import {
  ASSET_CATEGORY_IDS,
  ASSET_KIND_LABELS,
  CATEGORY_LABELS,
  assetDefaultTags,
  deriveSubmissionIconKey,
  downscaleToCoverDataUrl,
  getDiskStickerUrl,
  getPresetTagsForSubmission,
  isAssetCategoryId,
  renderAssetCoverDataUrl,
} from './store/storePublishHelpers';
import { StorePublishModal, type SubmitModalTab } from './store/StorePublishModal';

type StoreTab = 'featured' | 'charts' | 'categories' | 'installed';
type StoreCategoryFilter = 'all' | 'assets' | StoreItemCategory;

interface CraftStoreAppProps {
  items: StoreCatalogItem[];
  installedToolIds: string[];
  cartridge?: CraftCartridge;
  projects?: CraftCartridge[];
  storeCatalogStatus?: GitHubStoreFetchStatus;
  isZoomed?: boolean;
  onInstallToDesktop: (item: StoreCatalogItem) => void;
  onOpenTool: (toolId: string) => void;
  onRemixItem?: (item: StoreCatalogItem) => void;
  onOpenStage?: () => void;
  onRefreshCatalog?: () => void;
  onTestLocalStoreItem?: (item: StoreCatalogItem) => void;
  onStoreItemPublished?: (item: StoreCatalogItem) => void;
  onStoreItemDeleted?: (diskId: string) => void;
  onAddAssetToProject?: (draft: AssetDraft) => ProjectAsset | null;
  onSaveAssetToLibrary?: (draft: AssetDraft) => void;
  publishRequestNonce?: number;
  onNotify?: (msg: string) => void;
}

const RATINGS_STORAGE_KEY = 'pulsar_store_ratings_v1';

function loadUserRatings(): Record<string, number> {
  try {
    const raw = localStorage.getItem(RATINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveUserRatings(ratings: Record<string, number>): void {
  try {
    localStorage.setItem(RATINGS_STORAGE_KEY, JSON.stringify(ratings));
  } catch {
    // Ignore storage quota errors
  }
}

function getEffectiveRating(
  item: StoreCatalogItem,
  userRating?: number
): { score: number; count: number } {
  const baseScore = typeof item.rating === 'number' && Number.isFinite(item.rating) ? item.rating : 0;
  const baseCount =
    typeof item.ratingCount === 'number' && Number.isFinite(item.ratingCount) && item.ratingCount > 0
      ? Math.trunc(item.ratingCount)
      : 0;
  if (!userRating) {
    return { score: baseScore, count: baseCount };
  }
  const totalCount = baseCount + 1;
  const weighted = (baseScore * baseCount + userRating) / totalCount;
  return { score: Math.round(weighted * 10) / 10, count: totalCount };
}

function StarRatingRow({
  score,
  count,
  size = 11,
  light = false,
}: {
  score: number;
  count: number;
  size?: number;
  light?: boolean;
}) {
  if (count <= 0) {
    return (
      <span
        className={`font-mono-tech text-[10px] ${
          light ? 'text-slate-200/75' : 'text-[var(--craft-text-muted)]'
        }`}
      >
        No ratings yet
      </span>
    );
  }
  const filledCount = Math.round(score);
  return (
    <div className="flex items-center gap-1">
      <div className="flex items-center gap-0.5" aria-label={`${score.toFixed(1)} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((idx) => (
          <Star
            key={idx}
            size={size}
            className={
              idx <= filledCount
                ? light
                  ? 'fill-amber-300 text-amber-300'
                  : 'fill-amber-500 text-amber-500'
                : light
                  ? 'text-white/30'
                  : 'text-slate-400/55'
            }
          />
        ))}
      </div>
      <span
        className={`font-mono-tech tabular-nums text-[10px] ${
          light ? 'text-slate-200/90' : 'text-[var(--craft-text-muted)]'
        }`}
      >
        ({count})
      </span>
    </div>
  );
}

/**
 * Pure SVG/CSS Retro-Amiga Hero Banner backdrop — zero external URLs, zero blur filters.
 */
function HeroBannerArtwork({ theme }: { theme?: StoreCatalogItem['bannerTheme'] }) {
  if (theme === 'copper') {
    return (
      <svg
        viewBox="0 0 640 220"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="store-copper-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1B2240" />
            <stop offset="55%" stopColor="#3B236E" />
            <stop offset="100%" stopColor="#0E5A7A" />
          </linearGradient>
        </defs>
        <rect width="640" height="220" fill="url(#store-copper-bg)" />
        <rect x="0" y="34" width="640" height="8" fill="#5B3FD9" opacity="0.45" />
        <rect x="0" y="42" width="640" height="10" fill="#8B5CF6" opacity="0.55" />
        <rect x="0" y="52" width="640" height="6" fill="#22D3EE" opacity="0.7" />
        <rect x="0" y="58" width="640" height="4" fill="#F8FAFC" opacity="0.85" />
        <rect x="0" y="62" width="640" height="7" fill="#22D3EE" opacity="0.55" />
        <rect x="0" y="152" width="640" height="5" fill="#F59E0B" opacity="0.45" />
        <rect x="0" y="157" width="640" height="9" fill="#FB923C" opacity="0.35" />
        <path
          d="M0 175 L640 175 M0 192 L640 192 M0 210 L640 210 M160 160 L40 220 M320 160 L320 220 M480 160 L600 220"
          stroke="#7DD3FC"
          strokeOpacity="0.22"
          strokeWidth="1"
        />
      </svg>
    );
  }

  if (theme === 'starfield') {
    return (
      <svg
        viewBox="0 0 640 220"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="store-star-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0F1B33" />
            <stop offset="60%" stopColor="#163459" />
            <stop offset="100%" stopColor="#0C4A6E" />
          </linearGradient>
        </defs>
        <rect width="640" height="220" fill="url(#store-star-bg)" />
        {[
          [42, 32, 2],
          [118, 66, 1.5],
          [194, 28, 2.2],
          [265, 84, 1.4],
          [340, 42, 2],
          [410, 26, 2.5],
          [462, 74, 1.8],
          [528, 38, 2.2],
          [590, 62, 1.6],
          [88, 128, 1.8],
          [545, 118, 2],
        ].map(([cx, cy, r], i) => (
          <circle key={i} cx={cx} cy={cy} r={r} fill="#E0F2FE" opacity={0.45 + (i % 3) * 0.2} />
        ))}
        <polygon
          points="515,44 568,94 528,154 468,118"
          fill="#38BDF8"
          fillOpacity="0.22"
          stroke="#BAE6FD"
          strokeOpacity="0.7"
          strokeWidth="1.4"
        />
        <polygon
          points="515,44 568,94 510,104"
          fill="#E0F2FE"
          fillOpacity="0.24"
          stroke="#E0F2FE"
          strokeOpacity="0.65"
          strokeWidth="1"
        />
        <line x1="510" y1="104" x2="528" y2="154" stroke="#BAE6FD" strokeOpacity="0.6" strokeWidth="1" />
        <path
          d="M0 168 H640 M0 184 H640 M0 202 H640 M220 156 L80 220 M320 156 L320 220 M420 156 L560 220"
          stroke="#38BDF8"
          strokeOpacity="0.26"
          strokeWidth="1"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 640 220"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="store-boing-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1D2A44" />
          <stop offset="55%" stopColor="#2A3C5E" />
          <stop offset="100%" stopColor="#7A1D32" />
        </linearGradient>
      </defs>
      <rect width="640" height="220" fill="url(#store-boing-bg)" />
      <path
        d="M0 154 H640 M0 172 H640 M0 192 H640 M0 212 H640 M120 144 L20 220 M240 144 L190 220 M360 144 L360 220 M480 144 L530 220 M580 144 L640 196"
        stroke="#F8FAFC"
        strokeOpacity="0.16"
        strokeWidth="1"
      />
      <circle cx="520" cy="96" r="56" fill="#E11D48" fillOpacity="0.22" stroke="#FDA4AF" strokeOpacity="0.45" strokeWidth="1.5" />
      <path d="M464 96 H576 M520 40 V152 M480 57 Q520 75 560 57 M480 135 Q520 117 560 135" stroke="#FFF1F2" strokeOpacity="0.34" strokeWidth="1.2" fill="none" />
      <ellipse cx="520" cy="176" rx="46" ry="8" fill="#0F172A" opacity="0.38" />
    </svg>
  );
}

export function CraftStoreApp({
  items,
  installedToolIds,
  cartridge,
  projects = [],
  storeCatalogStatus = 'ready',
  isZoomed: isZoomedProp = false,
  onInstallToDesktop,
  onOpenTool,
  onRemixItem,
  onOpenStage,
  onRefreshCatalog,
  onTestLocalStoreItem,
  onStoreItemPublished,
  onStoreItemDeleted,
  onAddAssetToProject,
  onSaveAssetToLibrary,
  publishRequestNonce = 0,
  onNotify,
}: CraftStoreAppProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [autoWide, setAutoWide] = useState(false);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      setAutoWide(w >= 900);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isZoomed = isZoomedProp || autoWide;
  const [activeTab, setActiveTab] = useState<StoreTab>('featured');
  const [categoryFilter, setCategoryFilter] = useState<StoreCategoryFilter>('all');
  const [genreFilter, setGenreFilter] = useState<'all' | GameGenreId>('all');
  const [queryText, setQueryText] = useState('');
  const [heroIndex, setHeroIndex] = useState(0);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [userRatings, setUserRatings] = useState<Record<string, number>>(() => loadUserRatings());
  const [storeNotice, setStoreNotice] = useState<string | null>(null);
  const [busyImportId, setBusyImportId] = useState<string | null>(null);

  // Publish modal state (supports Full Disk/Game AND Single Asset)
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitTab, setSubmitTab] = useState<SubmitModalTab>('details');
  const [subMode, setSubMode] = useState<'cartridge' | 'asset'>('cartridge');
  const [subProjectId, setSubProjectId] = useState<string>(() => cartridge?.id ?? '');
  const [subAssetId, setSubAssetId] = useState<string>('');
  const [subId, setSubId] = useState('');
  const [subTitle, setSubTitle] = useState('');
  const [subCategory, setSubCategory] = useState<StoreItemCategory>('game');
  const [subGenres, setSubGenres] = useState<GameGenreId[]>([]);
  const [subArcade, setSubArcade] = useState<boolean>(true);
  const [subDescription, setSubDescription] = useState('');
  const [subAuthor, setSubAuthor] = useState('');
  const [subVersion, setSubVersion] = useState('1.0');
  const [subColor, setSubColor] = useState<CartridgeShellColor>('cobalt');
  const [subTags, setSubTags] = useState<string[]>(['60 FPS', 'EHB-64']);
  const [subCoverDataUrl, setSubCoverDataUrl] = useState<string | undefined>(undefined);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(() => auth.currentUser);
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setCurrentUser(u));
    return () => unsub();
  }, []);

  const availableProjects = useMemo(() => {
    const map = new Map<string, CraftCartridge>();
    for (const p of projects) map.set(p.id, p);
    if (cartridge) map.set(cartridge.id, cartridge);
    return Array.from(map.values());
  }, [projects, cartridge]);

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
    // Downscale oversized screenshots instead of silently dropping them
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
      setSubCoverDataUrl(undefined);
      return;
    }
    const syncShot = loadProjectProperties(projectId).screenshots[0]?.dataUrl;
    if (applyScreenshotAsCover(projectId, syncShot)) return;
    void hydrateProjectPropertiesFromIdb(projectId).then((idbProps) => {
      if (activePreloadProjectRef.current !== projectId) return;
      const shot = idbProps?.screenshots[0]?.dataUrl;
      if (shot) applyScreenshotAsCover(projectId, shot);
    });
  };

  const applyProjectDefaults = (source: CraftCartridge | undefined) => {
    setSubTitle(source?.title || 'My PULSAR Disk');
    setSubAuthor(source?.projectConfig?.coderName?.trim() || 'PULSAR Creator');
    setSubDescription(
      source?.projectConfig?.description?.trim() ||
        'PULSAR community game or tool built in EHB-64.'
    );
    setSubColor(source?.projectConfig?.cartridgeColor ?? 'cobalt');
    setSubVersion(source?.projectConfig?.version?.trim() || '1.0');
    setSubAssetId(source?.assets?.[0]?.id ?? '');
    preloadProjectCover(source?.id);
  };

  const openSubmitModal = () => {
    const activeSource = availableProjects.find((p) => p.id === (cartridge?.id ?? '')) ?? availableProjects[0];
    setSubMode('cartridge');
    setSubProjectId(activeSource?.id ?? '');
    setSubId('');
    setSubCategory('game');
    setSubGenres([]);
    setSubArcade(true);
    setSubTags(['60 FPS', 'EHB-64']);
    applyProjectDefaults(activeSource);
    setPublishError(null);
    setSubmitTab('details');
    setSubmitModalOpen(true);
  };

  const handleSelectProjectInModal = (nextId: string) => {
    setSubProjectId(nextId);
    const found = availableProjects.find((p) => p.id === nextId);
    if (!found) return;
    applyProjectDefaults(found);
    if (subMode === 'asset' && (!found.assets || found.assets.length === 0)) {
      setSubMode('cartridge');
      setSubCategory('game');
    }
  };

  const handleChangeModeInModal = (nextMode: 'cartridge' | 'asset') => {
    if (nextMode === 'cartridge' && subMode === 'asset') {
      const source = availableProjects.find((p) => p.id === subProjectId) ?? availableProjects[0];
      setSubId('');
      applyProjectDefaults(source);
    }
    setSubMode(nextMode);
  };

  const lastPublishNonceRef = useRef<number>(0);
  useEffect(() => {
    if (!publishRequestNonce || publishRequestNonce === lastPublishNonceRef.current) return;
    lastPublishNonceRef.current = publishRequestNonce;
    openSubmitModal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publishRequestNonce]);

  useEffect(() => {
    if (!submitModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSubmitModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [submitModalOpen]);

  const selectedSourceCartridge = useMemo(() => {
    const raw =
      availableProjects.find((p) => p.id === subProjectId) ??
      cartridge ??
      availableProjects[0];
    return raw ? mergeCartridgeWithLocalBlockly(raw) : undefined;
  }, [availableProjects, subProjectId, cartridge]);

  const selectedSourceAssets = useMemo(
    () => selectedSourceCartridge?.assets ?? [],
    [selectedSourceCartridge]
  );

  const selectedSourceAsset = useMemo(
    () => selectedSourceAssets.find((a) => a.id === subAssetId) ?? selectedSourceAssets[0],
    [selectedSourceAssets, subAssetId]
  );

  const activePresetTags = useMemo(
    () => getPresetTagsForSubmission(subMode, subCategory, selectedSourceAsset?.kind),
    [subMode, subCategory, selectedSourceAsset?.kind]
  );

  const effectiveIconKey = useMemo(
    () => deriveSubmissionIconKey(subMode, subCategory, selectedSourceAsset?.kind),
    [subMode, subCategory, selectedSourceAsset?.kind]
  );

  const submissionPackage = useMemo(() => {
    if (!submitModalOpen) return null;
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
    submitModalOpen,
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

  const featuredSlides = useMemo(() => {
    const picks = items.filter((it) => it.featured || it.isCommunity);
    return picks.length > 0 ? picks.slice(0, 3) : items.slice(0, 3);
  }, [items]);

  const activeHero = featuredSlides[heroIndex % Math.max(1, featuredSlides.length)] ?? items[0];

  const selectedItem = useMemo(
    () => (selectedItemId ? items.find((i) => i.id === selectedItemId) ?? null : null),
    [items, selectedItemId]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<StoreCategoryFilter, number> = {
      all: items.length,
      assets: 0,
      game: 0,
      tool: 0,
      shader: 0,
      sprite: 0,
      tile: 0,
      backdrop: 0,
      music: 0,
      sfx: 0,
      code: 0,
      font: 0,
      audio: 0,
    };
    for (const item of items) {
      if (item.category in counts) {
        counts[item.category] += 1;
      }
      if (item.itemKind === 'asset' || isAssetCategoryId(item.category)) {
        counts.assets += 1;
      }
    }
    return counts;
  }, [items]);

  const genreCounts = useMemo(() => {
    const counts: Record<'all' | GameGenreId, number> = {
      all: 0,
      action: 0,
      arcade: 0,
      platformer: 0,
      puzzle: 0,
      adventure: 0,
      shooter: 0,
      racing: 0,
      board: 0,
      rpg: 0,
      sports: 0,
      strategy: 0,
      simulation: 0,
      rhythm: 0,
    };
    for (const item of items) {
      if (item.category !== 'game') continue;
      counts.all += 1;
      for (const g of resolveItemGameGenres(item)) {
        counts[g] += 1;
      }
    }
    return counts;
  }, [items]);

  const searchNormalized = queryText.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const itemGenres = resolveItemGameGenres(item);
      if (searchNormalized) {
        return (
          item.title.toLowerCase().includes(searchNormalized) ||
          item.description.toLowerCase().includes(searchNormalized) ||
          item.authorName.toLowerCase().includes(searchNormalized) ||
          (item.tags ?? []).some((t) => t.toLowerCase().includes(searchNormalized)) ||
          itemGenres.some((g) => getGameGenreLabel(g).toLowerCase().includes(searchNormalized)) ||
          CATEGORY_LABELS[item.category].toLowerCase().includes(searchNormalized)
        );
      }
      const matchesCat =
        categoryFilter === 'all' ||
        (categoryFilter === 'assets'
          ? item.itemKind === 'asset' || isAssetCategoryId(item.category)
          : item.category === categoryFilter);
      const matchesGenre =
        genreFilter === 'all' ||
        (item.category === 'game' && itemGenres.includes(genreFilter));
      return matchesCat && matchesGenre;
    });
  }, [items, categoryFilter, genreFilter, searchNormalized]);

  const installedItems = useMemo(
    () => items.filter((item) => installedToolIds.includes(item.id)),
    [items, installedToolIds]
  );

  const topGames = useMemo(
    () =>
      [...items]
        .filter((i) => i.category === 'game')
        .sort((a, b) => b.installs - a.installs),
    [items]
  );

  const topToolsAndFx = useMemo(
    () =>
      [...items]
        .filter((i) => i.category !== 'game')
        .sort((a, b) => b.installs - a.installs),
    [items]
  );

  const handleRateCartridge = (itemId: string, stars: number) => {
    const next = { ...userRatings, [itemId]: stars };
    setUserRatings(next);
    saveUserRatings(next);
  };

  const handleSelectCategory = (cat: StoreCategoryFilter, nextGenre: 'all' | GameGenreId = 'all') => {
    setSelectedItemId(null);
    setCategoryFilter(cat);
    setGenreFilter(cat === 'game' ? nextGenre : 'all');
    setActiveTab('categories');
  };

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

  const handlePublishToStore = async () => {
    if (!submissionPackage || publishing) return;
    if (isMissingRequiredGameGenre) {
      setSubmitTab('details');
      onNotify?.('Please select at least one Game Genre before publishing.');
      return;
    }
    setPublishing(true);
    setPublishError(null);
    try {
      const published = await publishDiskToFirestoreStore(submissionPackage);
      onStoreItemPublished?.(published);
      if (published.itemKind !== 'asset') {
        onInstallToDesktop(published);
      }
      setSubmitModalOpen(false);
      setSelectedItemId(published.id);
      const msg = `"${published.title}" v${published.version || '1.0'} is now live in the Store!`;
      setStoreNotice(msg);
      onNotify?.(msg);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Could not publish right now. Please try again.';
      const cleanMsg =
        message.includes('auth/popup-closed-by-user')
          ? 'Sign-in cancelled — please sign in with Google to publish.'
          : message.includes('permission-denied')
            ? 'Permission denied — please sign in with a verified Google account.'
            : message;
      setPublishError(cleanMsg);
      onNotify?.(cleanMsg);
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteCloudDisk = async (item: StoreCatalogItem) => {
    if (deletingId) return;
    setDeletingId(item.id);
    try {
      await deleteFirestoreStoreDisk(item.id);
      onStoreItemDeleted?.(item.id);
      if (selectedItemId === item.id) setSelectedItemId(null);
      const msg = `Removed "${item.title}" from the Store.`;
      setStoreNotice(msg);
      onNotify?.(msg);
    } catch {
      onNotify?.(`Could not remove "${item.title}".`);
    } finally {
      setDeletingId(null);
    }
  };

  const handleTestLocally = () => {
    if (!submissionPackage) return;
    onTestLocalStoreItem?.(submissionPackage.metadataItem);
    setSubmitModalOpen(false);
    setSelectedItemId(submissionPackage.id);
    const msg = `"${submissionPackage.metadataItem.title}" mounted as a temporary local preview in Store (cleared on Refresh).`;
    setStoreNotice(msg);
    onNotify?.(`"${submissionPackage.metadataItem.title}" mounted for local preview.`);
  };

  const handleImportAsset = async (item: StoreCatalogItem, target: 'project' | 'library') => {
    setBusyImportId(item.id);
    try {
      const hydrated = item.assetPayload ? item : await hydrateStoreItemSnapshot(item);
      const asset = hydrated.assetPayload;
      if (!asset) {
        onNotify?.(`Could not load "${item.title}" asset data yet.`);
        return;
      }
      const { id: _oldId, updatedAtMs: _oldTs, ...draft } = asset;
      if (target === 'library') {
        if (!onSaveAssetToLibrary) {
          onNotify?.('Library save is unavailable right now.');
          return;
        }
        onSaveAssetToLibrary(draft);
        onNotify?.(`Choose a folder to save "${item.title}" to Library.`);
      } else {
        if (!onAddAssetToProject) {
          onNotify?.('Active project is unavailable right now.');
          return;
        }
        const saved = onAddAssetToProject(draft);
        if (saved) {
          setStoreNotice(`Added "${saved.name}" to your active project's Assets.`);
          onNotify?.(`Added "${saved.name}" to active project Assets.`);
        }
      }
    } finally {
      setBusyImportId(null);
    }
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

  const renderActionButton = (item: StoreCatalogItem, compact = false) => {
    if (item.itemKind === 'asset') {
      const busy = busyImportId === item.id;
      return (
        <button
          type="button"
          disabled={busy}
          onClick={(e) => {
            e.stopPropagation();
            void handleImportAsset(item, 'project');
          }}
          className={`inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--craft-accent)] font-semibold text-white hover:opacity-95 disabled:opacity-60 transition-opacity whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'px-2 py-1 text-[10px]' : 'px-3 py-1.5 text-[11px]'
          }`}
        >
          {busy ? <Loader2 size={10} className="animate-spin" /> : <Plus size={10} />}
          <span>{compact ? 'Add' : 'Add to Project'}</span>
        </button>
      );
    }

    const installed = installedToolIds.includes(item.id);
    if (installed) {
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenTool(item.id);
          }}
          className={`neu-btn inline-flex items-center justify-center gap-1 font-semibold text-[var(--craft-accent)] whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'px-2.5 py-1 text-[10px]' : 'px-3 py-1.5 text-[11px]'
          }`}
        >
          <span>Open</span>
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onInstallToDesktop(item);
        }}
        className={`inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--craft-accent)] font-semibold text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-2.5 py-1 text-[10px]' : 'px-3 py-1.5 text-[11px]'
        }`}
      >
        <span>Get</span>
      </button>
    );
  };

  const renderAppTile = (item: StoreCatalogItem) => {
    const { score, count } = getEffectiveRating(item, userRatings[item.id]);
    const installed = installedToolIds.includes(item.id);
    const metaSummary = item.itemKind === 'asset' ? formatStoreAssetMetaSummary(item) : '';
    return (
      <article
        key={item.id}
        onClick={() => setSelectedItemId(item.id)}
        className="group overflow-hidden rounded-xl border border-[var(--craft-divider)] bg-[var(--craft-surface)]/55 transition-colors hover:bg-[var(--craft-surface)] cursor-pointer"
      >
        {item.coverDataUrl && (
          <div className="aspect-[16/9] w-full overflow-hidden border-b border-[var(--craft-divider)] bg-[#090D16]">
            <img
              src={item.coverDataUrl}
              alt={`${item.title} cover preview`}
              className="pixelated h-full w-full object-contain"
            />
          </div>
        )}
        <div className="flex items-center gap-2.5 p-2.5">
          <CraftCartridgeIcon
            iconKey={item.iconKey}
            variant={resolveCartridgeVariant(item.id, false, item.category, item.cartridgeColor)}
            size="md"
            coverDataUrl={getDiskStickerUrl(item)}
          />
          <div className="min-w-0 flex-1">
            <h4 className="truncate text-xs font-bold text-[var(--craft-text)] group-hover:text-[var(--craft-accent)] transition-colors">
              {item.title}
            </h4>
            <p className="truncate text-[10px] text-[var(--craft-text-muted)]">
              {item.category === 'game' && resolveItemGameGenres(item).length > 0
                ? `${resolveItemGameGenres(item).slice(0, 2).map(getGameGenreLabel).join(' / ')} · ${item.authorName}`
                : `${CATEGORY_LABELS[item.category]} · ${item.authorName}`}
            </p>
            {metaSummary ? (
              <p className="mt-0.5 truncate font-mono-tech text-[9.5px] text-[var(--craft-accent)]">
                {metaSummary}
              </p>
            ) : (
              <div className="mt-1">
                <StarRatingRow score={score} count={count} size={10} />
              </div>
            )}
            <div className="mt-1.5 flex items-center justify-between gap-2">
              {renderActionButton(item, true)}
              {installed && item.itemKind !== 'asset' && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[var(--craft-success)]">
                  <Check size={10} />
                  <span>Added</span>
                </span>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  };

  const storeStatusLabel =
    storeCatalogStatus === 'loading'
      ? 'Syncing Store...'
      : storeCatalogStatus === 'ready'
        ? `${items.length} ${items.length === 1 ? 'item' : 'items'} live`
        : storeCatalogStatus === 'empty'
          ? 'Connected (0 items)'
          : 'Offline';

  const renderRightSidebar = () => (
    <aside className="flex flex-col gap-4 border-l border-[var(--craft-divider)] pl-4">
      <div>
        <h3 className="border-b border-[var(--craft-divider)] pb-1.5 text-[11px] font-bold text-[var(--craft-text)]">
          Quick Links
        </h3>
        <div className="mt-2 flex flex-col gap-1">
          <button
            type="button"
            onClick={openSubmitModal}
            className="flex items-center justify-between rounded-md px-1.5 py-1 text-left text-[11px] font-semibold text-[var(--craft-accent)] hover:bg-[var(--craft-surface)]/75 transition-colors cursor-pointer"
          >
            <span>+ Publish Disk</span>
            <Upload size={11} />
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedItemId(null);
              setActiveTab('installed');
            }}
            className="flex items-center justify-between rounded-md px-1.5 py-1 text-left text-[11px] text-[var(--craft-text-muted)] hover:bg-[var(--craft-surface)]/75 hover:text-[var(--craft-accent)] transition-colors cursor-pointer"
          >
            <span>Installed</span>
            <span className="font-mono-tech tabular-nums text-[10px]">{installedItems.length}</span>
          </button>
          {onOpenStage && (
            <button
              type="button"
              onClick={onOpenStage}
              className="flex items-center justify-between rounded-md px-1.5 py-1 text-left text-[11px] text-[var(--craft-text-muted)] hover:bg-[var(--craft-surface)]/75 hover:text-[var(--craft-accent)] transition-colors cursor-pointer"
            >
              <span>Open Stage</span>
              <Gamepad2 size={11} />
            </button>
          )}
        </div>
      </div>

      <div>
        <h3 className="border-b border-[var(--craft-divider)] pb-1.5 text-[11px] font-bold text-[var(--craft-text)]">
          Categories
        </h3>
        <div className="mt-2 flex flex-col gap-0.5">
          {(
            [
              ['all', 'All Items'],
              ['game', 'Games'],
              ['tool', 'Tools'],
              ['assets', 'Assets'],
              ['shader', 'Shaders'],
              ['sprite', 'Sprites'],
              ['tile', 'Tiles'],
              ['backdrop', 'Backdrops'],
              ['music', 'Music'],
              ['sfx', 'SFX'],
              ['code', 'Code'],
              ['font', 'Fonts'],
            ] as const
          ).map(([id, label]) => {
            const isSelected = activeTab === 'categories' && categoryFilter === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectCategory(id)}
                className={`flex items-center justify-between rounded-md px-1.5 py-1 text-left text-[11px] transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--craft-accent)]/12 font-semibold text-[var(--craft-accent)]'
                    : 'text-[var(--craft-text-muted)] hover:bg-[var(--craft-surface)]/75 hover:text-[var(--craft-text)]'
                }`}
              >
                <span>{label}</span>
                <span className="font-mono-tech tabular-nums text-[10px]">
                  {categoryCounts[id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <h3 className="border-b border-[var(--craft-divider)] pb-1.5 text-[11px] font-bold text-[var(--craft-text)]">
          Game Genres
        </h3>
        <div className="mt-2 flex flex-col gap-0.5">
          {GAME_GENRE_OPTIONS.map((g) => {
            const isSelected =
              activeTab === 'categories' && categoryFilter === 'game' && genreFilter === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => handleSelectCategory('game', g.id)}
                className={`flex items-center justify-between rounded-md px-1.5 py-0.5 text-left text-[10.5px] transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--craft-accent)]/12 font-semibold text-[var(--craft-accent)]'
                    : 'text-[var(--craft-text-muted)] hover:bg-[var(--craft-surface)]/75 hover:text-[var(--craft-text)]'
                }`}
              >
                <span>{g.label}</span>
                <span className="font-mono-tech tabular-nums text-[9.5px]">
                  {genreCounts[g.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-auto rounded-lg border border-[var(--craft-divider)] bg-[var(--craft-surface)]/45 p-2.5 space-y-1">
        <div className="flex items-center justify-between gap-1">
          <p className="text-[11px] font-semibold text-[var(--craft-text)]">PULSAR Store</p>
          {onRefreshCatalog && (
            <button
              type="button"
              onClick={onRefreshCatalog}
              title="Refresh Store catalog"
              className="text-[var(--craft-text-muted)] hover:text-[var(--craft-accent)] cursor-pointer"
            >
              <RefreshCw size={11} className={storeCatalogStatus === 'loading' ? 'animate-spin' : ''} />
            </button>
          )}
        </div>
        <p className="truncate font-mono-tech text-[9.5px] text-[var(--craft-text-muted)]">
          {storeStatusLabel}
        </p>
      </div>
    </aside>
  );

  const navTabs: { id: StoreTab; label: string; icon: typeof Star }[] = [
    { id: 'featured', label: 'Featured', icon: Star },
    { id: 'charts', label: 'Top Charts', icon: Trophy },
    { id: 'categories', label: 'Categories', icon: LayoutGrid },
    { id: 'installed', label: 'Installed', icon: Download },
  ];

  const promoBanners: {
    id: string;
    title: string;
    subtitle: string;
    category: StoreCategoryFilter;
    gradient: string;
    accent: string;
  }[] = [
    {
      id: 'promo-games',
      title: 'Games & Tools',
      subtitle: 'Playable 60 FPS Disks',
      category: 'game',
      gradient: 'linear-gradient(135deg, #8F1E30 0%, #C8374B 55%, #D97724 100%)',
      accent: '#FDE68A',
    },
    {
      id: 'promo-art',
      title: 'Sprites & Parallax',
      subtitle: 'Animated, Tiles & BG',
      category: 'sprite',
      gradient: 'linear-gradient(135deg, #1E3A8A 0%, #2563EB 55%, #0891B2 100%)',
      accent: '#BAE6FD',
    },
    {
      id: 'promo-audio-code',
      title: 'Music, SFX & Code',
      subtitle: 'MOD, Tracks & Blocks',
      category: 'music',
      gradient: 'linear-gradient(135deg, #0E4D5C 0%, #19946B 58%, #6D3FD1 100%)',
      accent: '#A7F3D0',
    },
  ];

  return (
    <div
      ref={rootRef}
      className="relative flex h-full w-full flex-col overflow-hidden bg-[var(--craft-elevated)]"
    >
      {/* Top Navigation Bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--craft-divider)] bg-[var(--craft-surface)]/80 px-3.5 py-2">
        <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Store navigation">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = !selectedItem && activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSelectedItemId(null);
                  setActiveTab(tab.id);
                  if (tab.id === 'featured') {
                    setCategoryFilter('all');
                  }
                }}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'neu-btn-active text-[var(--craft-accent)]'
                    : 'text-[var(--craft-text-muted)] hover:bg-[var(--craft-elevated)]/70 hover:text-[var(--craft-text)]'
                }`}
              >
                <Icon size={13} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <div className="neu-inset-sm flex shrink-0 items-center gap-1.5 px-2.5 py-1">
            <Search size={12} className="shrink-0 text-[var(--craft-text-muted)]" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search..."
              aria-label="Search Store"
              className={`${
                isZoomed ? 'w-44' : 'w-28'
              } bg-transparent text-[11px] text-[var(--craft-text)] outline-none placeholder:text-[var(--craft-text-muted)]`}
            />
            {queryText && (
              <button
                type="button"
                onClick={() => setQueryText('')}
                aria-label="Clear search"
                className="text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
              >
                <X size={11} />
              </button>
            )}
          </div>

          {onRefreshCatalog && (
            <button
              type="button"
              onClick={onRefreshCatalog}
              title={`Refresh Store (${storeStatusLabel})`}
              aria-label="Refresh Store"
              className="neu-btn flex h-7 w-7 shrink-0 items-center justify-center text-[var(--craft-text)] cursor-pointer"
            >
              {storeCatalogStatus === 'loading' ? (
                <Loader2 size={12} className="animate-spin text-[var(--craft-accent)]" />
              ) : (
                <RefreshCw size={12} />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={openSubmitModal}
            className="flex h-7 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--craft-accent)] px-2.5 text-[11px] font-semibold text-white hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus size={12} />
            <span>Publish</span>
          </button>
        </div>
      </div>

      {/* Main Scrollable Store Body */}
      <div className="craft-scroll min-h-0 flex-1 overflow-y-auto px-4 py-3.5">
        {storeNotice && (
          <div className="mb-3 flex items-center justify-between rounded-lg border border-[var(--craft-divider)] bg-[var(--craft-surface)] px-3 py-2 text-[11px] font-medium text-[var(--craft-success)]">
            <span>{storeNotice}</span>
            <button
              type="button"
              onClick={() => setStoreNotice(null)}
              className="text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
            >
              <X size={12} />
            </button>
          </div>
        )}

        {/* Cartridge Detail View */}
        {selectedItem ? (
          <div className="mx-auto max-w-4xl space-y-4">
            <button
              type="button"
              onClick={() => setSelectedItemId(null)}
              className="neu-btn inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-[var(--craft-text)] cursor-pointer"
            >
              <ArrowLeft size={12} />
              <span>Back to Store</span>
            </button>

            <div className="rounded-xl border border-[var(--craft-divider)] bg-[var(--craft-surface)]/70 p-4">
              {selectedItem.coverDataUrl && (
                <div className="mb-3.5 overflow-hidden rounded-lg border border-[var(--craft-divider)] bg-[#090D16]">
                  <img
                    src={selectedItem.coverDataUrl}
                    alt={`${selectedItem.title} screenshot`}
                    className="pixelated aspect-[16/9] max-h-[240px] w-full object-contain"
                  />
                </div>
              )}
              <div className="flex flex-wrap items-start gap-4">
                <CraftCartridgeIcon
                  iconKey={selectedItem.iconKey}
                  variant={resolveCartridgeVariant(
                    selectedItem.id,
                    false,
                    selectedItem.category,
                    selectedItem.cartridgeColor
                  )}
                  size="xl"
                  coverDataUrl={getDiskStickerUrl(selectedItem)}
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold tracking-tight text-[var(--craft-text)]">
                        {selectedItem.title}
                      </h2>
                      <p className="text-xs text-[var(--craft-text-muted)]">
                        {selectedItem.category === 'game' && resolveItemGameGenres(selectedItem).length > 0
                          ? `${CATEGORY_LABELS[selectedItem.category]} · ${resolveItemGameGenres(selectedItem)
                              .map(getGameGenreLabel)
                              .join(', ')}`
                          : CATEGORY_LABELS[selectedItem.category]}{' '}
                        · by {selectedItem.authorName} ·{' '}
                        <span className="font-mono-tech tabular-nums">
                          {selectedItem.installs.toLocaleString()} installs
                        </span>
                        {selectedItem.version ? ` · v${selectedItem.version}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedItem.itemKind === 'asset' && onSaveAssetToLibrary && (
                        <button
                          type="button"
                          disabled={busyImportId === selectedItem.id}
                          onClick={() => void handleImportAsset(selectedItem, 'library')}
                          className="neu-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-[var(--craft-accent)] whitespace-nowrap cursor-pointer disabled:opacity-60"
                        >
                          <FolderPlus size={12} />
                          <span>Save to Library</span>
                        </button>
                      )}
                      {selectedItem.itemKind !== 'asset' &&
                        selectedItem.category !== 'game' &&
                        onRemixItem &&
                        selectedItem.id !== 'tool-palette-mixer' &&
                        selectedItem.id !== 'tool-copper-lab' && (
                          <button
                            type="button"
                            onClick={() => onRemixItem(selectedItem)}
                            className="neu-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-[var(--craft-accent)] whitespace-nowrap cursor-pointer"
                          >
                            <Paintbrush size={12} />
                            <span>Remix in Paint</span>
                          </button>
                        )}
                      {selectedItem.source === 'cloud' &&
                        currentUser &&
                        (currentUser.uid === selectedItem.authorUid ||
                          isStoreAdminEmail(currentUser.email)) && (
                          <button
                            type="button"
                            disabled={deletingId === selectedItem.id}
                            onClick={() => void handleDeleteCloudDisk(selectedItem)}
                            className="neu-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--craft-danger)] whitespace-nowrap cursor-pointer disabled:opacity-50"
                            title="Remove this item from the Store"
                          >
                            {deletingId === selectedItem.id ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <Trash2 size={12} />
                            )}
                            <span>Delete</span>
                          </button>
                        )}
                      {renderActionButton(selectedItem)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <StarRatingRow
                      score={getEffectiveRating(selectedItem, userRatings[selectedItem.id]).score}
                      count={getEffectiveRating(selectedItem, userRatings[selectedItem.id]).count}
                      size={13}
                    />
                    {selectedItem.itemKind === 'asset' && formatStoreAssetMetaSummary(selectedItem) && (
                      <span className="font-mono-tech text-[10px] font-semibold text-[var(--craft-accent)]">
                        {formatStoreAssetMetaSummary(selectedItem)}
                      </span>
                    )}
                    {selectedItem.tags && selectedItem.tags.length > 0 && (
                      <span className="font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                        {selectedItem.tags.join(' · ')}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {selectedItem.cartridgeSnapshot && (
                <div className="mt-3.5 flex flex-wrap items-center gap-2 rounded-lg border border-[var(--craft-divider)] bg-[var(--craft-elevated)]/80 px-3 py-2 font-mono-tech text-[10px] text-[var(--craft-text)]">
                  <Layers size={12} className="text-[var(--craft-accent)]" />
                  <span className="font-semibold">Complete Packaged Project:</span>
                  <span>
                    Sprite {selectedItem.cartridgeSnapshot.spriteSize}×
                    {selectedItem.cartridgeSnapshot.spriteSize}
                    {(selectedItem.cartridgeSnapshot.spriteLayers?.length ?? 0) > 1
                      ? ` (${selectedItem.cartridgeSnapshot.spriteLayers?.length}L)`
                      : ''}
                  </span>
                  {selectedItem.cartridgeSnapshot.backdrop && (
                    <span>
                      · Backdrop {selectedItem.cartridgeSnapshot.backdrop.width}×
                      {selectedItem.cartridgeSnapshot.backdrop.height} (
                      {selectedItem.cartridgeSnapshot.backdrop.layers.length}L)
                    </span>
                  )}
                  {(selectedItem.cartridgeSnapshot.assets?.length ?? 0) > 0 && (
                    <span>· {selectedItem.cartridgeSnapshot.assets?.length} Assets</span>
                  )}
                  {(selectedItem.cartridgeSnapshot.projectConfig?.scenes.length ?? 0) > 1 && (
                    <span>· {selectedItem.cartridgeSnapshot.projectConfig?.scenes.length} Scenes</span>
                  )}
                  {selectedItem.cartridgeSnapshot.blocklyWorkspaces &&
                    Object.keys(selectedItem.cartridgeSnapshot.blocklyWorkspaces).length > 0 && (
                      <span>
                        · {Object.keys(selectedItem.cartridgeSnapshot.blocklyWorkspaces).length} Scripts
                      </span>
                    )}
                  {selectedItem.cartridgeSnapshot.tilemaps &&
                    Object.keys(selectedItem.cartridgeSnapshot.tilemaps).length > 0 && (
                      <span>
                        · {Object.keys(selectedItem.cartridgeSnapshot.tilemaps).length} Tilemaps
                      </span>
                    )}
                </div>
              )}

              <div className="mt-4 border-t border-[var(--craft-divider)] pt-4">
                <h3 className="text-xs font-bold text-[var(--craft-text)]">About this Disk</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--craft-text-muted)]">
                  {selectedItem.description}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--craft-divider)] pt-3.5">
                <div>
                  <p className="text-xs font-bold text-[var(--craft-text)]">Rate this Disk</p>
                  <p className="text-[10px] text-[var(--craft-text-muted)]">
                    {userRatings[selectedItem.id]
                      ? `You rated ${userRatings[selectedItem.id]} out of 5 stars`
                      : 'Click a star to add your rating'}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((stars) => {
                    const active = (userRatings[selectedItem.id] ?? 0) >= stars;
                    return (
                      <button
                        key={stars}
                        type="button"
                        onClick={() => handleRateCartridge(selectedItem.id, stars)}
                        aria-label={`Rate ${stars} stars`}
                        className="rounded-md p-1 hover:bg-[var(--craft-elevated)] transition-colors cursor-pointer"
                      >
                        <Star
                          size={16}
                          className={
                            active ? 'fill-amber-500 text-amber-500' : 'text-slate-400 hover:text-amber-500'
                          }
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        ) : searchNormalized ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-[var(--craft-divider)] pb-2">
              <h3 className="text-sm font-bold text-[var(--craft-text)]">
                Results for &ldquo;{queryText.trim()}&rdquo;
              </h3>
              <span className="font-mono-tech tabular-nums text-[11px] text-[var(--craft-text-muted)]">
                {filteredItems.length} found
              </span>
            </div>
            {filteredItems.length === 0 ? (
              <div className="neu-inset-sm p-8 text-center text-xs text-[var(--craft-text-muted)]">
                No matching disks found. Try a different keyword or browse Categories.
              </div>
            ) : (
              <div className={`grid gap-2.5 ${isZoomed ? 'grid-cols-3' : 'grid-cols-2'}`}>
                {filteredItems.map(renderAppTile)}
              </div>
            )}
          </div>
        ) : activeTab === 'installed' ? (
          <div className={isZoomed ? 'grid grid-cols-[1fr_210px] gap-5' : 'space-y-4'}>
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[var(--craft-divider)] pb-2">
                <h3 className="text-sm font-bold text-[var(--craft-text)]">
                  Installed Disks
                </h3>
                <span className="font-mono-tech tabular-nums text-[11px] text-[var(--craft-text-muted)]">
                  {installedItems.length} on desktop
                </span>
              </div>

              {installedItems.length === 0 ? (
                <div className="neu-inset-sm flex flex-col items-center gap-2.5 p-8 text-center">
                  <p className="text-xs font-semibold text-[var(--craft-text)]">
                    No community disks installed yet
                  </p>
                  <p className="max-w-xs text-[11px] text-[var(--craft-text-muted)]">
                    Browse Featured or Top Charts and click Get to add disks straight to your desktop.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('featured')}
                    className="mt-1 rounded-lg bg-[var(--craft-accent)] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    Browse Featured
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[var(--craft-divider)] rounded-xl border border-[var(--craft-divider)] bg-[var(--craft-surface)]/55">
                  {installedItems.map((item) => {
                    const { score, count } = getEffectiveRating(item, userRatings[item.id]);
                    return (
                      <div
                        key={item.id}
                        onClick={() => setSelectedItemId(item.id)}
                        className="flex items-center justify-between gap-3 p-3 hover:bg-[var(--craft-surface)] transition-colors cursor-pointer"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <CraftCartridgeIcon
                            iconKey={item.iconKey}
                            variant={resolveCartridgeVariant(
                              item.id,
                              false,
                              item.category,
                              item.cartridgeColor
                            )}
                            size="sm"
                            coverDataUrl={getDiskStickerUrl(item)}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[var(--craft-text)]">
                              {item.title}
                            </p>
                            <p className="truncate text-[10px] text-[var(--craft-text-muted)]">
                              {CATEGORY_LABELS[item.category]} · {item.authorName}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <StarRatingRow score={score} count={count} size={10} />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenTool(item.id);
                            }}
                            className="neu-btn inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[var(--craft-accent)] cursor-pointer"
                          >
                            <ExternalLink size={11} />
                            <span>Open</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            {isZoomed && renderRightSidebar()}
          </div>
        ) : activeTab === 'charts' ? (
          <div className={isZoomed ? 'grid grid-cols-[1fr_210px] gap-5' : 'space-y-4'}>
            <div className={`grid gap-4 ${isZoomed ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {[
                { title: 'Top Games', list: topGames },
                { title: 'Top Tools, Shaders & Audio', list: topToolsAndFx },
              ].map((col) => (
                <section key={col.title} className="space-y-2">
                  <h3 className="border-b border-[var(--craft-divider)] pb-1.5 text-sm font-bold text-[var(--craft-text)]">
                    {col.title}
                  </h3>
                  <div className="divide-y divide-[var(--craft-divider)] rounded-xl border border-[var(--craft-divider)] bg-[var(--craft-surface)]/55">
                    {col.list.length === 0 ? (
                      <div className="p-6 text-center text-[11px] text-[var(--craft-text-muted)]">
                        No published disks yet.
                      </div>
                    ) : (
                      col.list.map((item, idx) => {
                        const { score, count } = getEffectiveRating(item, userRatings[item.id]);
                        return (
                          <div
                            key={item.id}
                            onClick={() => setSelectedItemId(item.id)}
                            className="flex items-center gap-2.5 p-2.5 hover:bg-[var(--craft-surface)] transition-colors cursor-pointer"
                          >
                            <span className="font-mono-tech tabular-nums w-5 shrink-0 text-center text-xs font-bold text-[var(--craft-text-muted)]">
                              {idx + 1}
                            </span>
                            <CraftCartridgeIcon
                              iconKey={item.iconKey}
                              variant={resolveCartridgeVariant(
                                item.id,
                                false,
                                item.category,
                                item.cartridgeColor
                              )}
                              size="sm"
                              coverDataUrl={getDiskStickerUrl(item)}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-[var(--craft-text)]">
                                {item.title}
                              </p>
                              <div className="mt-0.5 flex items-center gap-2">
                                <StarRatingRow score={score} count={count} size={9} />
                                <span className="font-mono-tech tabular-nums text-[10px] text-[var(--craft-text-muted)]">
                                  {item.installs.toLocaleString()}
                                </span>
                              </div>
                            </div>
                            {renderActionButton(item, true)}
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              ))}
            </div>
            {isZoomed && renderRightSidebar()}
          </div>
        ) : activeTab === 'categories' ? (
          <div className={isZoomed ? 'grid grid-cols-[1fr_210px] gap-5' : 'space-y-3.5'}>
            <div className="space-y-3">
              <div className="space-y-2 border-b border-[var(--craft-divider)] pb-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[var(--craft-text)]">
                    {categoryFilter === 'all'
                      ? 'All Disks'
                      : categoryFilter === 'assets'
                        ? 'Assets'
                        : categoryFilter === 'game' && genreFilter !== 'all'
                          ? `Games · ${getGameGenreLabel(genreFilter)}`
                          : CATEGORY_LABELS[categoryFilter]}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        ['all', 'All'],
                        ['game', 'Games'],
                        ['tool', 'Tools'],
                        ['assets', 'Assets'],
                        ['shader', 'Shaders'],
                      ] as const
                    ).map(([id, label]) => {
                      const active =
                        categoryFilter === id ||
                        (id === 'assets' && isAssetCategoryId(categoryFilter));
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setCategoryFilter(id);
                            if (id !== 'game') setGenreFilter('all');
                          }}
                          className={`px-2 py-1 text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                            active ? 'neu-btn-active' : 'neu-btn'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {(categoryFilter === 'assets' || isAssetCategoryId(categoryFilter)) && (
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setCategoryFilter('assets')}
                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                        categoryFilter === 'assets'
                          ? 'bg-[var(--craft-accent)] text-white'
                          : 'neu-btn text-[var(--craft-text-muted)]'
                      }`}
                    >
                      All Assets ({categoryCounts.assets})
                    </button>
                    {ASSET_CATEGORY_IDS.map((assetCatId) => (
                      <button
                        key={assetCatId}
                        type="button"
                        onClick={() => setCategoryFilter(assetCatId)}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                          categoryFilter === assetCatId
                            ? 'bg-[var(--craft-accent)] text-white'
                            : 'neu-btn text-[var(--craft-text-muted)]'
                        }`}
                      >
                        {CATEGORY_LABELS[assetCatId]}
                        {categoryCounts[assetCatId] > 0 ? ` (${categoryCounts[assetCatId]})` : ''}
                      </button>
                    ))}
                  </div>
                )}

                {categoryFilter === 'game' && (
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setGenreFilter('all')}
                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                        genreFilter === 'all'
                          ? 'bg-[var(--craft-accent)] text-white'
                          : 'neu-btn text-[var(--craft-text-muted)]'
                      }`}
                    >
                      All Genres ({genreCounts.all})
                    </button>
                    {GAME_GENRE_OPTIONS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setGenreFilter(g.id)}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold cursor-pointer whitespace-nowrap ${
                          genreFilter === g.id
                            ? 'bg-[var(--craft-accent)] text-white'
                            : 'neu-btn text-[var(--craft-text-muted)]'
                        }`}
                      >
                        {g.label}
                        {genreCounts[g.id] > 0 ? ` (${genreCounts[g.id]})` : ''}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {filteredItems.length === 0 ? (
                <div className="neu-inset-sm p-8 text-center text-xs text-[var(--craft-text-muted)]">
                  No items in this category yet.
                </div>
              ) : (
                <div className={`grid gap-2.5 ${isZoomed ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  {filteredItems.map(renderAppTile)}
                </div>
              )}
            </div>
            {isZoomed && renderRightSidebar()}
          </div>
        ) : items.length === 0 ? (
          <div className={isZoomed ? 'grid grid-cols-[1fr_210px] gap-5' : ''}>
            <div className="neu-inset-sm flex min-h-[290px] flex-col items-center justify-center gap-3 p-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--craft-divider)] bg-[var(--craft-surface)] text-[var(--craft-accent)]">
                <Gamepad2 size={22} />
              </div>
              <h2 className="text-sm font-bold text-[var(--craft-text)]">
                PULSAR Store is Empty
              </h2>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={openSubmitModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--craft-accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
                >
                  <Upload size={12} />
                  <span>Publish Disk or Asset</span>
                </button>
                {onOpenStage && (
                  <button
                    type="button"
                    onClick={onOpenStage}
                    className="neu-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[var(--craft-text)] cursor-pointer"
                  >
                    <Gamepad2 size={12} />
                    <span>Open Stage</span>
                  </button>
                )}
              </div>
            </div>
            {isZoomed && renderRightSidebar()}
          </div>
        ) : (
          /* FEATURED STOREFRONT VIEW */
          <div className="space-y-4">
            <div
              className={
                isZoomed ? 'grid grid-cols-[1fr_240px] gap-3' : 'flex flex-col gap-2.5'
              }
            >
              {activeHero && (
                <div
                  onClick={() => setSelectedItemId(activeHero.id)}
                  className={`relative flex flex-col justify-between overflow-hidden rounded-xl border border-slate-700/60 shadow-sm cursor-pointer ${
                    isZoomed ? 'min-h-[214px] p-5' : 'min-h-[168px] p-4'
                  }`}
                >
                  {activeHero.coverDataUrl ? (
                    <img
                      src={activeHero.coverDataUrl}
                      alt=""
                      aria-hidden="true"
                      className="pixelated pointer-events-none absolute inset-0 h-full w-full object-cover"
                    />
                  ) : (
                    <HeroBannerArtwork theme={activeHero.bannerTheme} />
                  )}
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(90deg, rgba(15,23,42,0.82) 0%, rgba(15,23,42,0.52) 58%, rgba(15,23,42,0.18) 100%)',
                    }}
                  />

                  <div className="relative z-10 flex items-center gap-4">
                    <CraftCartridgeIcon
                      iconKey={activeHero.iconKey}
                      variant={resolveCartridgeVariant(
                        activeHero.id,
                        false,
                        activeHero.category,
                        activeHero.cartridgeColor
                      )}
                      size={isZoomed ? 'xl' : 'md'}
                      coverDataUrl={getDiskStickerUrl(activeHero)}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-semibold tracking-wide text-sky-300">
                        {activeHero.isCommunity ? 'Community Disk' : 'Featured Disk'} ·{' '}
                        {CATEGORY_LABELS[activeHero.category]}
                      </p>
                      <h2
                        className={`mt-0.5 truncate font-bold tracking-tight text-white ${
                          isZoomed ? 'text-2xl' : 'text-lg'
                        }`}
                      >
                        {activeHero.title}
                      </h2>
                      <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-slate-200/90">
                        {activeHero.tagline || activeHero.description}
                      </p>
                      <div className="mt-1.5">
                        <StarRatingRow
                          score={getEffectiveRating(activeHero, userRatings[activeHero.id]).score}
                          count={getEffectiveRating(activeHero, userRatings[activeHero.id]).count}
                          size={11}
                          light
                        />
                      </div>
                    </div>
                  </div>

                  <div className="relative z-10 mt-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {activeHero.itemKind === 'asset' ? (
                        <button
                          type="button"
                          disabled={busyImportId === activeHero.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleImportAsset(activeHero, 'project');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-sky-400 disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          {busyImportId === activeHero.id ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <Plus size={12} />
                          )}
                          <span>Add to Project</span>
                        </button>
                      ) : installedToolIds.includes(activeHero.id) ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenTool(activeHero.id);
                          }}
                          className="rounded-lg bg-white/95 px-3.5 py-1.5 text-[11px] font-bold text-slate-900 hover:bg-white transition-colors cursor-pointer"
                        >
                          Open Disk
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInstallToDesktop(activeHero);
                          }}
                          className="rounded-lg bg-sky-500 px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-sky-400 transition-colors cursor-pointer"
                        >
                          Get Free
                        </button>
                      )}
                      {activeHero.itemKind !== 'asset' && (
                        <span className="font-mono-tech tabular-nums text-[10px] text-slate-200/80">
                          {activeHero.installs.toLocaleString()} installs
                        </span>
                      )}
                    </div>

                    {featuredSlides.length > 1 && (
                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          aria-label="Previous featured disk"
                          onClick={() =>
                            setHeroIndex(
                              (i) => (i - 1 + featuredSlides.length) % featuredSlides.length
                            )
                          }
                          className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-900/55 text-white hover:bg-slate-900/80 cursor-pointer"
                        >
                          <ChevronLeft size={13} />
                        </button>
                        <div className="flex items-center gap-1 px-1">
                          {featuredSlides.map((slide, idx) => (
                            <button
                              key={slide.id}
                              type="button"
                              aria-label={`Show ${slide.title}`}
                              onClick={() => setHeroIndex(idx)}
                              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                                idx === heroIndex % featuredSlides.length
                                  ? 'w-4 bg-white'
                                  : 'w-1.5 bg-white/45 hover:bg-white/75'
                              }`}
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          aria-label="Next featured disk"
                          onClick={() =>
                            setHeroIndex((i) => (i + 1) % featuredSlides.length)
                          }
                          className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-900/55 text-white hover:bg-slate-900/80 cursor-pointer"
                        >
                          <ChevronRight size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div
                className={
                  isZoomed ? 'flex flex-col justify-between gap-2' : 'grid grid-cols-3 gap-2'
                }
              >
                {promoBanners.map((promo) => (
                  <button
                    key={promo.id}
                    type="button"
                    onClick={() => handleSelectCategory(promo.category)}
                    style={{ background: promo.gradient }}
                    className={`group relative flex flex-col justify-center overflow-hidden rounded-xl border border-slate-900/20 text-left shadow-xs transition-transform hover:-translate-y-0.5 cursor-pointer ${
                      isZoomed ? 'flex-1 px-3.5 py-2.5' : 'px-3 py-2.5'
                    }`}
                  >
                    <span
                      style={{ color: promo.accent }}
                      className="text-[9px] font-semibold tracking-wide"
                    >
                      Collection
                    </span>
                    <span className="truncate text-xs font-bold text-white">
                      {promo.title}
                    </span>
                    <span className="truncate text-[10px] text-white/80">
                      {promo.subtitle}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className={isZoomed ? 'grid grid-cols-[1fr_210px] gap-5' : 'space-y-4'}>
              <div className="space-y-4">
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between border-b border-[var(--craft-divider)] pb-1.5">
                    <h3 className="text-sm font-bold text-[var(--craft-text)]">
                      Best New Disks
                    </h3>
                    <button
                      type="button"
                      onClick={() => handleSelectCategory('all')}
                      className="text-[11px] font-semibold text-[var(--craft-accent)] hover:underline cursor-pointer"
                    >
                      See All
                    </button>
                  </div>
                  <div className={`grid gap-2.5 ${isZoomed ? 'grid-cols-3' : 'grid-cols-2'}`}>
                    {items.slice(0, isZoomed ? 6 : 4).map(renderAppTile)}
                  </div>
                </section>

                {items.length > 4 && (
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between border-b border-[var(--craft-divider)] pb-1.5">
                      <h3 className="text-sm font-bold text-[var(--craft-text)]">
                        Popular Picks
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('charts')}
                        className="text-[11px] font-semibold text-[var(--craft-accent)] hover:underline cursor-pointer"
                      >
                        Top Charts
                      </button>
                    </div>
                    <div className={`grid gap-2.5 ${isZoomed ? 'grid-cols-3' : 'grid-cols-2'}`}>
                      {[...items]
                        .sort((a, b) => b.installs - a.installs)
                        .slice(0, isZoomed ? 3 : 4)
                        .map(renderAppTile)}
                    </div>
                  </section>
                )}

              </div>

              {isZoomed && renderRightSidebar()}
            </div>
          </div>
        )}
      </div>

      {submitModalOpen && submissionPackage && (
        <StorePublishModal
          submissionPackage={submissionPackage}
          submitTab={submitTab}
          onChangeTab={setSubmitTab}
          subMode={subMode}
          onChangeMode={handleChangeModeInModal}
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
          onSelectProject={handleSelectProjectInModal}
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
          onClearCover={() => setSubCoverDataUrl(undefined)}
          onCaptureStageCover={handleCaptureStageCover}
          onUploadCoverFile={handleUploadCoverFile}
          coverFileInputRef={coverFileInputRef}
          publishing={publishing}
          publishError={publishError}
          isMissingRequiredGameGenre={isMissingRequiredGameGenre}
          onTestLocally={handleTestLocally}
          onPublish={() => void handlePublishToStore()}
          onClose={() => setSubmitModalOpen(false)}
        />
      )}
    </div>
  );
}
