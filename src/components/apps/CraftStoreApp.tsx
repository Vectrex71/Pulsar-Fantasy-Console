import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Gamepad2,
  Github,
  Layers,
  LayoutGrid,
  Loader2,
  Paintbrush,
  Play,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import {
  GITHUB_STORE_OWNER,
  GITHUB_STORE_REPO,
  GITHUB_STORE_REPO_URL,
  buildStoreSubmissionPackage,
  downloadStoreRepoStarterZip,
  type GitHubStoreFetchStatus,
} from '../../lib/githubStore';
import { mergeCartridgeWithLocalBlockly } from '../../os/cartridgeBlocklyMerge';
import {
  CARTRIDGE_COLOR_OPTIONS,
  type CartridgeShellColor,
  type CraftCartridge,
  type StoreCatalogItem,
} from '../../types/craft';
import { CraftCartridgeIcon, resolveCartridgeVariant } from '../os/CraftCartridgeIcon';

type StoreTab = 'featured' | 'charts' | 'categories' | 'installed';
type StoreCategoryFilter = 'all' | 'game' | 'tool' | 'shader' | 'audio';
type SubmitModalTab = 'details' | 'preview' | 'json';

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
  onNotify?: (msg: string) => void;
}

const RATINGS_STORAGE_KEY = 'craft_os_store_ratings_v1';

const CATEGORY_LABELS: Record<StoreCatalogItem['category'], string> = {
  game: 'Games',
  tool: 'Tools',
  shader: 'Shaders',
  audio: 'Audio',
};

const PRESET_TAGS = [
  '60 FPS',
  'EHB-64',
  'Copper FX',
  'Chiptune',
  'Open Source',
  'Arcade',
  'Platformer',
  'Puzzle',
  'Shooter',
  'Demo',
  'Tracker',
  'Utility',
] as const;

const ICON_OPTIONS = [
  { id: 'arcade', label: 'Arcade Game' },
  { id: 'copper', label: 'Copper / FX' },
  { id: 'sound', label: 'Sound / Music' },
  { id: 'palette', label: 'Palette / Art' },
  { id: 'font', label: 'Fonts / Text' },
  { id: 'tool', label: 'System Tool' },
] as const;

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
  const baseScore = item.rating ?? 4.7;
  const baseCount = item.ratingCount ?? Math.max(12, Math.round(item.installs / 18));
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
  const [queryText, setQueryText] = useState('');
  const [heroIndex, setHeroIndex] = useState(0);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [userRatings, setUserRatings] = useState<Record<string, number>>(() => loadUserRatings());
  const [storeNotice, setStoreNotice] = useState<string | null>(null);

  // OpenPWA-Hub-style Submit a Disk modal state
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitTab, setSubmitTab] = useState<SubmitModalTab>('details');
  const [subProjectId, setSubProjectId] = useState<string>(() => cartridge?.id ?? '');
  const [subTitle, setSubTitle] = useState('');
  const [subCategory, setSubCategory] = useState<'tool' | 'game' | 'shader' | 'audio'>('game');
  const [subDescription, setSubDescription] = useState('');
  const [subAuthor, setSubAuthor] = useState('');
  const [subIconKey, setSubIconKey] = useState('arcade');
  const [subVersion, setSubVersion] = useState('1.0');
  const [subColor, setSubColor] = useState<CartridgeShellColor>('cobalt');
  const [subTags, setSubTags] = useState<string[]>(['60 FPS', 'EHB-64']);
  const [customTagDraft, setCustomTagDraft] = useState('');
  const [copiedJson, setCopiedJson] = useState(false);

  const availableProjects = useMemo(() => {
    const map = new Map<string, CraftCartridge>();
    for (const p of projects) map.set(p.id, p);
    if (cartridge) map.set(cartridge.id, cartridge);
    return Array.from(map.values());
  }, [projects, cartridge]);

  const openSubmitModal = () => {
    const activeSource = availableProjects.find((p) => p.id === (cartridge?.id ?? '')) ?? availableProjects[0];
    setSubProjectId(activeSource?.id ?? '');
    setSubTitle(activeSource?.title || 'My PULSAR Disk');
    setSubCategory('game');
    setSubDescription(
      activeSource?.projectConfig?.description?.trim() ||
        'PULSAR community game or tool built in EHB-64.'
    );
    setSubAuthor(activeSource?.projectConfig?.coderName?.trim() || 'PULSAR Creator');
    setSubIconKey('arcade');
    setSubVersion(activeSource?.projectConfig?.version?.trim() || '1.0');
    setSubColor(activeSource?.projectConfig?.cartridgeColor ?? 'cobalt');
    setSubTags(['60 FPS', 'EHB-64']);
    setCustomTagDraft('');
    setCopiedJson(false);
    setSubmitTab('details');
    setSubmitModalOpen(true);
  };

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

  const submissionPackage = useMemo(() => {
    if (!submitModalOpen) return null;
    return buildStoreSubmissionPackage(
      {
        title: subTitle || 'My PULSAR Disk',
        category: subCategory,
        description: subDescription || 'Community PULSAR Disk.',
        authorName: subAuthor || 'PULSAR Creator',
        iconKey: subIconKey,
        tags: subTags,
        cartridgeColor: subColor,
        version: subVersion || '1.0',
      },
      selectedSourceCartridge
    );
  }, [
    submitModalOpen,
    subTitle,
    subCategory,
    subDescription,
    subAuthor,
    subIconKey,
    subTags,
    subColor,
    subVersion,
    selectedSourceCartridge,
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
    const counts = { all: items.length, game: 0, tool: 0, shader: 0, audio: 0 };
    for (const item of items) {
      if (item.category in counts) {
        counts[item.category] += 1;
      }
    }
    return counts;
  }, [items]);

  const searchNormalized = queryText.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesCat = categoryFilter === 'all' || item.category === categoryFilter;
      const matchesSearch =
        !searchNormalized ||
        item.title.toLowerCase().includes(searchNormalized) ||
        item.description.toLowerCase().includes(searchNormalized) ||
        item.authorName.toLowerCase().includes(searchNormalized) ||
        (item.tags ?? []).some((t) => t.toLowerCase().includes(searchNormalized)) ||
        CATEGORY_LABELS[item.category].toLowerCase().includes(searchNormalized);
      return matchesCat && matchesSearch;
    });
  }, [items, categoryFilter, searchNormalized]);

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

  const handleSelectCategory = (cat: StoreCategoryFilter) => {
    setSelectedItemId(null);
    setCategoryFilter(cat);
    setActiveTab('categories');
  };

  const toggleSubTag = (tag: string) => {
    setSubTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag].slice(0, 8)
    );
  };

  const handleAddCustomTag = () => {
    const clean = customTagDraft.trim().slice(0, 24);
    if (!clean) return;
    if (!subTags.includes(clean)) {
      setSubTags((prev) => [...prev, clean].slice(0, 8));
    }
    setCustomTagDraft('');
  };

  const handleCopyJson = async () => {
    if (!submissionPackage) return;
    try {
      await navigator.clipboard.writeText(submissionPackage.prettyJson);
      setCopiedJson(true);
      onNotify?.('JSON copied to clipboard.');
      window.setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      onNotify?.('Could not copy automatically — please copy from the JSON tab.');
    }
  };

  const handleDownloadJson = () => {
    if (!submissionPackage) return;
    const blob = new Blob([submissionPackage.prettyJson + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = submissionPackage.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify?.(`Saved: ${submissionPackage.filename}`);
  };

  const handleTestLocally = () => {
    if (!submissionPackage) return;
    onTestLocalStoreItem?.(submissionPackage.metadataItem);
    onInstallToDesktop(submissionPackage.metadataItem);
    setSubmitModalOpen(false);
    setSelectedItemId(submissionPackage.id);
    setStoreNotice(`"${submissionPackage.metadataItem.title}" mounted locally in Store & on Desktop.`);
    onNotify?.(`"${submissionPackage.metadataItem.title}" mounted for local testing.`);
  };

  const renderActionButton = (item: StoreCatalogItem, compact = false) => {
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
    return (
      <article
        key={item.id}
        onClick={() => setSelectedItemId(item.id)}
        className="group flex items-center gap-2.5 rounded-xl border border-[var(--craft-divider)] bg-[var(--craft-surface)]/55 p-2.5 transition-colors hover:bg-[var(--craft-surface)] cursor-pointer"
      >
        <CraftCartridgeIcon
          iconKey={item.iconKey}
          variant={resolveCartridgeVariant(item.id, false, item.category, item.cartridgeColor)}
          size="md"
        />
        <div className="min-w-0 flex-1">
          <h4 className="truncate text-xs font-bold text-[var(--craft-text)] group-hover:text-[var(--craft-accent)] transition-colors">
            {item.title}
          </h4>
          <p className="truncate text-[10px] text-[var(--craft-text-muted)]">
            {CATEGORY_LABELS[item.category]} · {item.authorName}
          </p>
          <div className="mt-1">
            <StarRatingRow score={score} count={count} size={10} />
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            {renderActionButton(item, true)}
            {installed && (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[var(--craft-success)]">
                <Check size={10} />
                <span>Added</span>
              </span>
            )}
          </div>
        </div>
      </article>
    );
  };

  const githubStatusLabel =
    storeCatalogStatus === 'loading'
      ? 'Syncing GitHub...'
      : storeCatalogStatus === 'ready'
        ? `${GITHUB_STORE_OWNER}/${GITHUB_STORE_REPO}`
        : storeCatalogStatus === 'empty'
          ? 'Repo connected (0 disks)'
          : 'Offline / Curated';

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
            <span>+ Submit a Disk</span>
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
          <a
            href={GITHUB_STORE_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between rounded-md px-1.5 py-1 text-left text-[11px] text-[var(--craft-text-muted)] hover:bg-[var(--craft-surface)]/75 hover:text-[var(--craft-text)] transition-colors"
          >
            <span>GitHub Store Repo</span>
            <Github size={11} />
          </a>
          <button
            type="button"
            onClick={() => {
              downloadStoreRepoStarterZip();
              onNotify?.('Downloaded Pulsar-Store-starter.zip.');
            }}
            className="flex items-center justify-between rounded-md px-1.5 py-1 text-left text-[11px] text-[var(--craft-text-muted)] hover:bg-[var(--craft-surface)]/75 hover:text-[var(--craft-text)] transition-colors cursor-pointer"
            title="GitHub Action + catalog.json starter ZIP for Vectrex71/Pulsar-Store"
          >
            <span>Store Repo Starter (.zip)</span>
            <Download size={11} />
          </button>
        </div>
      </div>

      <div>
        <h3 className="border-b border-[var(--craft-divider)] pb-1.5 text-[11px] font-bold text-[var(--craft-text)]">
          Categories
        </h3>
        <div className="mt-2 flex flex-col gap-0.5">
          {(
            [
              ['all', 'All Disks'],
              ['game', 'Games'],
              ['tool', 'Tools'],
              ['shader', 'Shaders'],
              ['audio', 'Audio'],
            ] as const
          ).map(([id, label]) => {
            const isSelected = activeTab === 'categories' && categoryFilter === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectCategory(id)}
                className={`flex items-center justify-between rounded-md px-1.5 py-1.5 text-left text-[11px] transition-colors cursor-pointer ${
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

      <div className="mt-auto rounded-lg border border-[var(--craft-divider)] bg-[var(--craft-surface)]/45 p-2.5 space-y-1">
        <div className="flex items-center justify-between gap-1">
          <p className="text-[11px] font-semibold text-[var(--craft-text)]">GitHub Disk Hub</p>
          {onRefreshCatalog && (
            <button
              type="button"
              onClick={onRefreshCatalog}
              title="Reload catalog from GitHub"
              className="text-[var(--craft-text-muted)] hover:text-[var(--craft-accent)] cursor-pointer"
            >
              <RefreshCw size={11} className={storeCatalogStatus === 'loading' ? 'animate-spin' : ''} />
            </button>
          )}
        </div>
        <p className="truncate font-mono-tech text-[9.5px] text-[var(--craft-text-muted)]">
          {githubStatusLabel}
        </p>
        <p className="text-[10px] leading-relaxed text-[var(--craft-text-muted)]">
          Zero-cost GitHub Actions Store — anyone can submit disks via GitHub Issue.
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
      title: 'Arcade Games',
      subtitle: '60 FPS Retro Classics',
      category: 'game',
      gradient: 'linear-gradient(135deg, #8F1E30 0%, #C8374B 55%, #D97724 100%)',
      accent: '#FDE68A',
    },
    {
      id: 'promo-shaders',
      title: 'Copper & Shaders',
      subtitle: 'Copper Raster FX',
      category: 'shader',
      gradient: 'linear-gradient(135deg, #3B1E75 0%, #6D3FD1 55%, #0B6AA2 100%)',
      accent: '#BAE6FD',
    },
    {
      id: 'promo-tools',
      title: 'Tools & Audio',
      subtitle: 'Palettes & Chiptunes',
      category: 'tool',
      gradient: 'linear-gradient(135deg, #0E4D5C 0%, #1B8AA0 58%, #19946B 100%)',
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
              title={`Refresh GitHub Store (${githubStatusLabel})`}
              aria-label="Refresh GitHub Store"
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
            <span>Submit a Disk</span>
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
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold tracking-tight text-[var(--craft-text)]">
                        {selectedItem.title}
                      </h2>
                      <p className="text-xs text-[var(--craft-text-muted)]">
                        {CATEGORY_LABELS[selectedItem.category]} · by {selectedItem.authorName} ·{' '}
                        <span className="font-mono-tech tabular-nums">
                          {selectedItem.installs.toLocaleString()} installs
                        </span>
                        {selectedItem.version ? ` · v${selectedItem.version}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {onRemixItem &&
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
                      {renderActionButton(selectedItem)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <StarRatingRow
                      score={getEffectiveRating(selectedItem, userRatings[selectedItem.id]).score}
                      count={getEffectiveRating(selectedItem, userRatings[selectedItem.id]).count}
                      size={13}
                    />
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
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--craft-divider)] pb-2">
                <h3 className="text-sm font-bold text-[var(--craft-text)]">
                  {categoryFilter === 'all' ? 'All Disks' : CATEGORY_LABELS[categoryFilter]}
                </h3>
                <div className="flex items-center gap-1">
                  {(
                    [
                      ['all', 'All'],
                      ['game', 'Games'],
                      ['tool', 'Tools'],
                      ['shader', 'Shaders'],
                      ['audio', 'Audio'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCategoryFilter(id)}
                      className={`px-2 py-1 text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                        categoryFilter === id ? 'neu-btn-active' : 'neu-btn'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredItems.length === 0 ? (
                <div className="neu-inset-sm p-8 text-center text-xs text-[var(--craft-text-muted)]">
                  No disks in this category yet.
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
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-[var(--craft-text)]">
                  PULSAR Store is Empty
                </h2>
                <p className="mx-auto max-w-sm text-[11px] leading-relaxed text-[var(--craft-text-muted)]">
                  Create your own sprites in Paint, wire game logic in Blocks, and submit your first disk via GitHub Issue.
                </p>
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={openSubmitModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--craft-accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
                >
                  <Upload size={12} />
                  <span>Submit a Disk</span>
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
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2 border-t border-[var(--craft-divider)] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    downloadStoreRepoStarterZip();
                    onNotify?.('Downloaded Pulsar-Store-starter.zip.');
                  }}
                  className="neu-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-[var(--craft-text)] cursor-pointer"
                >
                  <Download size={12} />
                  <span>Store Repo Starter (.zip)</span>
                </button>
                <a
                  href={GITHUB_STORE_REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="neu-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-[var(--craft-text-muted)] hover:text-[var(--craft-text)]"
                >
                  <Github size={12} />
                  <span>{GITHUB_STORE_OWNER}/{GITHUB_STORE_REPO}</span>
                </a>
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
                  <HeroBannerArtwork theme={activeHero.bannerTheme} />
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
                      {installedToolIds.includes(activeHero.id) ? (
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
                      <span className="font-mono-tech tabular-nums text-[10px] text-slate-200/80">
                        {activeHero.installs.toLocaleString()} installs
                      </span>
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

                {!isZoomed && (
                  <section className="border-t border-[var(--craft-divider)] pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[var(--craft-text)]">
                        GitHub Repo · {githubStatusLabel}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <a
                          href={GITHUB_STORE_REPO_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="neu-btn inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-semibold"
                        >
                          <Github size={10} />
                          <span>Repo</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => downloadStoreRepoStarterZip()}
                          className="neu-btn inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-semibold cursor-pointer"
                        >
                          <Download size={10} />
                          <span>Starter .zip</span>
                        </button>
                      </div>
                    </div>
                  </section>
                )}
              </div>

              {isZoomed && renderRightSidebar()}
            </div>
          </div>
        )}
      </div>

      {/* OpenPWA-Hub-Style "Submit a Disk" Modal */}
      {submitModalOpen && submissionPackage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Submit a Disk"
          onClick={() => setSubmitModalOpen(false)}
          className="fixed inset-0 z-[990] flex items-center justify-center bg-slate-950/60 p-3 sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="neu-window flex max-h-[90vh] w-full max-w-[660px] flex-col overflow-hidden rounded-2xl border border-[var(--craft-ink-border)] bg-[var(--craft-elevated)] shadow-2xl"
          >
            {/* Modal Header */}
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--craft-divider)] bg-[var(--craft-surface)] px-5 py-4">
              <div>
                <h2 className="text-base font-bold tracking-tight text-[var(--craft-text)]">
                  Submit a Disk
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--craft-text-muted)]">
                  Fill out the form - JSON is generated automatically and pre-filled in a new GitHub Issue
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubmitModalOpen(false)}
                aria-label="Close Submit a Disk"
                className="neu-btn flex h-7 w-7 shrink-0 items-center justify-center text-[var(--craft-text)] cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>

            {/* 3-Tab Switcher */}
            <div className="flex shrink-0 items-center gap-1.5 border-b border-[var(--craft-divider)] bg-[var(--craft-surface)]/55 px-5 py-2.5">
              {(
                [
                  { id: 'details', label: '1. Disk Details', icon: null },
                  { id: 'preview', label: '2. Live Preview', icon: Eye },
                  { id: 'json', label: '3. Generated JSON', icon: Code2 },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = submitTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubmitTab(t.id)}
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
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_180px]">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--craft-text)]">
                        Disk Name *
                      </span>
                      <input
                        type="text"
                        maxLength={64}
                        value={subTitle}
                        onChange={(e) => setSubTitle(e.target.value)}
                        placeholder="e.g. Neon Breakout 64"
                        className="neu-inset-sm w-full px-3 py-2 text-xs text-[var(--craft-text)] outline-none"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--craft-text)]">
                        Category *
                      </span>
                      <select
                        value={subCategory}
                        onChange={(e) => {
                          const cat = e.target.value as 'tool' | 'game' | 'shader' | 'audio';
                          setSubCategory(cat);
                          setSubIconKey(
                            cat === 'game'
                              ? 'arcade'
                              : cat === 'shader'
                                ? 'copper'
                                : cat === 'audio'
                                  ? 'sound'
                                  : 'tool'
                          );
                        }}
                        className="neu-inset-sm w-full px-3 py-2 text-xs text-[var(--craft-text)] outline-none"
                      >
                        <option value="game">Games</option>
                        <option value="tool">Tools</option>
                        <option value="shader">Shaders</option>
                        <option value="audio">Audio</option>
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr]">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--craft-text)]">
                        Source Cartridge Project *
                      </span>
                      <select
                        value={selectedSourceCartridge?.id ?? ''}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setSubProjectId(nextId);
                          const found = availableProjects.find((p) => p.id === nextId);
                          if (found) {
                            setSubTitle(found.title);
                            if (found.projectConfig?.coderName) {
                              setSubAuthor(found.projectConfig.coderName);
                            }
                            if (found.projectConfig?.description) {
                              setSubDescription(found.projectConfig.description);
                            }
                            if (found.projectConfig?.cartridgeColor) {
                              setSubColor(found.projectConfig.cartridgeColor);
                            }
                          }
                        }}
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
                        onChange={(e) => setSubAuthor(e.target.value)}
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
                      onChange={(e) => setSubDescription(e.target.value)}
                      placeholder="Concise overview of gameplay, features, and EHB-64 effects..."
                      className="neu-inset-sm w-full resize-none px-3 py-2 text-xs text-[var(--craft-text)] outline-none"
                    />
                  </label>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_110px]">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--craft-text)]">
                        Disk Icon
                      </span>
                      <select
                        value={subIconKey}
                        onChange={(e) => setSubIconKey(e.target.value)}
                        className="neu-inset-sm w-full px-3 py-2 text-xs text-[var(--craft-text)] outline-none"
                      >
                        {ICON_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="space-y-1">
                      <span className="block text-[11px] font-semibold text-[var(--craft-text)]">
                        Cartridge Shell Color
                      </span>
                      <div className="neu-inset-sm flex items-center gap-1.5 px-2.5 py-1.5">
                        {CARTRIDGE_COLOR_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setSubColor(opt.id)}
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
                        onChange={(e) => setSubVersion(e.target.value)}
                        placeholder="1.0"
                        className="neu-inset-sm w-full px-3 py-2 font-mono-tech text-xs text-[var(--craft-text)] outline-none"
                      />
                    </label>
                  </div>

                  {/* Tags & Features */}
                  <div className="space-y-2">
                    <span className="block text-[11px] font-semibold text-[var(--craft-text)]">
                      Tags &amp; Features
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {PRESET_TAGS.map((tag) => {
                        const active = subTags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleSubTag(tag)}
                            className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-[var(--craft-accent)]/15 text-[var(--craft-accent)] ring-1 ring-[var(--craft-accent)]'
                                : 'neu-btn text-[var(--craft-text-muted)]'
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                      {subTags
                        .filter((t) => !(PRESET_TAGS as readonly string[]).includes(t))
                        .map((custom) => (
                          <button
                            key={custom}
                            type="button"
                            onClick={() => toggleSubTag(custom)}
                            className="rounded-full bg-[var(--craft-accent)]/15 px-2.5 py-1 text-[10.5px] font-semibold text-[var(--craft-accent)] ring-1 ring-[var(--craft-accent)] cursor-pointer whitespace-nowrap"
                          >
                            {custom} ×
                          </button>
                        ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={24}
                        value={customTagDraft}
                        onChange={(e) => setCustomTagDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomTag();
                          }
                        }}
                        placeholder="Add custom tag..."
                        className="neu-inset-sm flex-1 px-3 py-1.5 text-xs text-[var(--craft-text)] outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomTag}
                        className="neu-btn px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Add
                      </button>
                    </div>
                  </div>

                  {/* URL-Length / Large Snapshot Hint */}
                  <div className="neu-inset-sm px-3 py-2 text-[10.5px] text-[var(--craft-text-muted)]">
                    {submissionPackage.embedsFullJsonInUrl ? (
                      <span>
                        Full disk payload fits directly in the GitHub Issue URL (<span className="font-mono-tech tabular-nums">{submissionPackage.compactJson.length} bytes</span>) — one click is all you need!
                      </span>
                    ) : (
                      <span>
                        Large cartridge (<span className="font-mono-tech tabular-nums">{submissionPackage.compactJson.length} bytes</span>): Click <strong className="text-[var(--craft-text)]">Download .json</strong> below and drag <span className="font-mono-tech">{submissionPackage.filename}</span> into the GitHub Issue description box.
                      </span>
                    )}
                  </div>
                </div>
              )}

              {submitTab === 'preview' && (
                <div className="space-y-4">
                  <p className="text-[11px] text-[var(--craft-text-muted)]">
                    Preview of how your disk will appear in the PULSAR Store once auto-published:
                  </p>
                  <div className="rounded-xl border border-[var(--craft-divider)] bg-[var(--craft-surface)]/75 p-4">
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
                        {subTags.length > 0 && (
                          <p className="pt-1 font-mono-tech text-[10px] text-[var(--craft-accent)]">
                            {subTags.join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>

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
                        <span>· {submissionPackage.filename}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {submitTab === 'json' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-[var(--craft-text-muted)]">
                    <span className="font-mono-tech">disks/{submissionPackage.filename}</span>
                    <span className="font-mono-tech tabular-nums">
                      {submissionPackage.prettyJson.length.toLocaleString()} chars
                    </span>
                  </div>
                  <pre className="craft-scroll max-h-[340px] overflow-auto rounded-xl border border-[var(--craft-divider)] bg-[#0b101b] p-3 font-mono-tech text-[10.5px] leading-relaxed text-slate-200">
                    {submissionPackage.prettyJson}
                  </pre>
                </div>
              )}
            </div>

            {/* Modal Footer (OpenPWA Hub Action Bar) */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--craft-divider)] bg-[var(--craft-surface)] px-5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyJson()}
                  className="neu-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  {copiedJson ? <Check size={12} className="text-[var(--craft-success)]" /> : <Copy size={12} />}
                  <span>{copiedJson ? 'Copied' : 'Copy JSON'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="neu-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Download size={12} />
                  <span>Download .json</span>
                </button>
                <button
                  type="button"
                  onClick={handleTestLocally}
                  className="neu-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-[var(--craft-accent)] cursor-pointer whitespace-nowrap"
                >
                  <Play size={12} />
                  <span>Test Locally</span>
                </button>
              </div>

              <a
                href={submissionPackage.issueUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--craft-accent)] px-4 py-1.5 text-[11px] font-bold text-white shadow-sm hover:brightness-110 transition-all whitespace-nowrap"
              >
                <Github size={13} />
                <span>Submit via GitHub Issue</span>
                <ExternalLink size={11} />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
