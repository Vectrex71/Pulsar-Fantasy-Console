import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Coffee, Copy, Disc3, Gamepad2, Heart, MessageSquare, Play, X } from 'lucide-react';
import { EHB_PALETTE, getHalfbriteIndex } from '../../lib/ehbPalette';
import { BUNDLED_WALLPAPERS } from '../../lib/systemAssets';
import type { CraftTheme } from '../../types/craft';
import { CraftToolIcon } from '../os/CraftToolIcon';
import { PulsarLogo } from '../os/PulsarLogo';
import { OfflineIndicator, PWAInstallButton } from '../os/PWAInstallButton';

interface LandingPageProps {
  currentTheme: CraftTheme;
  onLaunchOs: (options?: { theme?: CraftTheme; startDemo?: boolean }) => void;
  onOpenArcade?: () => void;
  onPlayStarterDemo?: () => void;
}

interface ChassisThemeOption {
  id: CraftTheme;
  label: string;
  note: string;
  bg: string;
  surface: string;
  accent: string;
  border: string;
}

const INTEGRATED_TOOLS: Array<{ appId: string; name: string; role: string }> = [
  { appId: 'craft-project', name: 'Project', role: 'Scenes, config & metadata' },
  { appId: 'craft-stage', name: 'Stage', role: 'Live 60 FPS preview & play' },
  { appId: 'craft-map', name: 'Map Editor', role: 'Tilemaps & collision zones' },
  { appId: 'craft-paint', name: 'Paint', role: 'Sprites, tiles & backdrops' },
  { appId: 'craft-hitbox', name: 'Hitbox Editor', role: 'Collision boxes & anchors' },
  { appId: 'craft-assets', name: 'Assets', role: 'Shared disk media library' },
  { appId: 'craft-blocks', name: 'Blocks', role: 'Visual game logic editor' },
  { appId: 'craft-sound', name: 'Music', role: '4-channel tracker synth' },
  { appId: 'craft-sfx', name: 'SFX Generator', role: 'Retro sound effects synth' },
  { appId: 'craft-wave', name: 'Wave Editor', role: 'Custom waveform sculpting' },
  { appId: 'craft-fonts', name: 'Bitmap Fonts', role: 'Pixel font designer' },
  { appId: 'craft-text', name: 'Notes', role: 'Docs, credits & devlog' },
  { appId: 'craft-monitor', name: 'Monitor', role: 'Live FPS & state profiler' },
  { appId: 'craft-store', name: 'Store', role: 'Community disks & assets' },
  { appId: 'craft-publish', name: 'Publish', role: 'Ship to Store & Arcade' },
  { appId: 'craft-bbs', name: 'PULSAR BBS', role: 'Community message board' },
];

const HERO_SCREENSHOT_SRC = '/LandingPageObenRechtsBild1.webp';
const FULL_SCREENSHOT_SRC = '/LandingPageBigUltrawideImage.webp';
const MENU_SCREENSHOT_SRC = '/LandingPageMenu.png';
const LANDING_BG_WALLPAPER_SRC = BUNDLED_WALLPAPERS[0].url;

const TOOL_SCREENSHOT_HIGHLIGHTS: Array<{
  src: string;
  appId: string;
  title: string;
  caption: string;
  alt: string;
}> = [
  {
    src: '/Stage.webp',
    appId: 'craft-stage',
    title: 'Stage',
    caption: 'Live 60 FPS preview running Pixel Runner',
    alt: 'PULSAR Stage running the Pixel Runner platformer demo at 60 FPS',
  },
  {
    src: '/Paint.webp',
    appId: 'craft-paint',
    title: 'Paint',
    caption: '64-color EHB sprites, frames & onion skinning',
    alt: 'PULSAR Paint editor showing a 16x16 robot sprite and the 64-color EHB palette',
  },
  {
    src: '/MapEditor.webp',
    appId: 'craft-map',
    title: 'Map Editor',
    caption: 'Tile layers, zones, triggers & live minimap',
    alt: 'PULSAR Map Editor displaying collision zones, actors, triggers, and minimap',
  },
  {
    src: '/CodeBlockEditor.webp',
    appId: 'craft-blocks',
    title: 'Blocks',
    caption: 'Visual scripting with multi-tab scene logic',
    alt: 'PULSAR Blocks visual scripting workspace with event, motion, and HUD scripts',
  },
  {
    src: '/MusicEditor.webp',
    appId: 'craft-sound',
    title: 'Music Tracker',
    caption: '4-channel .MOD player & Quadrascope meters',
    alt: 'PULSAR 4-Channel Music Tracker playing SPACE_DEBRIS with live Quadrascope',
  },
  {
    src: '/Store.webp',
    appId: 'craft-store',
    title: 'App Store',
    caption: 'Community games & disks via GitHub',
    alt: 'PULSAR Store showcasing community games and downloadable disks',
  },
];

const CHASSIS_THEMES: ChassisThemeOption[] = [
  {
    id: 'hybrid-dark',
    label: 'Slab Dark',
    note: 'Warm charcoal & amber',
    bg: '#1c1b18',
    surface: '#2a2824',
    accent: '#b3541c',
    border: '#0c0b09',
  },
  {
    id: 'hybrid-cream',
    label: 'Slab Cream',
    note: 'Warm linen & ink',
    bg: '#efe9dc',
    surface: '#f8f4eb',
    accent: '#b85b12',
    border: '#262119',
  },
  {
    id: 'hybrid-sage',
    label: 'Slab Sage',
    note: 'Matcha linen & slate',
    bg: '#dce3d5',
    surface: '#eef2e8',
    accent: '#2f6f55',
    border: '#1f2b24',
  },
  {
    id: 'retro-beige',
    label: "Retro Beige '87",
    note: 'Classic putty chassis',
    bg: '#a99f89',
    surface: '#cfc6b1',
    accent: '#c2590a',
    border: '#221c15',
  },
  {
    id: 'dark-neumorph',
    label: 'Dark Obsidian',
    note: 'Carbon & cobalt blue',
    bg: '#10151e',
    surface: '#1b2230',
    accent: '#1c6ec7',
    border: '#070a0f',
  },
  {
    id: 'light-neumorph',
    label: 'Pixel Studio Slate',
    note: 'Brushed cool metal',
    bg: '#7f90a6',
    surface: '#b2becd',
    accent: '#0b60a4',
    border: '#19212e',
  },
  {
    id: 'graphite-dark',
    label: 'Graphite Steel',
    note: 'Mid-dark slate & sky blue',
    bg: '#1e242e',
    surface: '#28313e',
    accent: '#0284c7',
    border: '#0c1017',
  },
  {
    id: 'windows-bright',
    label: 'Classic Bright',
    note: 'Light window & cobalt blue',
    bg: '#e5e7eb',
    surface: '#ffffff',
    accent: '#0067c0',
    border: '#6b7280',
  },
  {
    id: 'nord-frost',
    label: 'Arctic Frost',
    note: 'Twilight slate & frost cyan',
    bg: '#2e3440',
    surface: '#3b4252',
    accent: '#88c0d0',
    border: '#1b2029',
  },
];

const MASTER_COLORS = EHB_PALETTE.slice(0, 32);

function MediaFrame({
  src,
  alt,
  className = '',
  fallbackTitle,
  loading = 'eager',
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle: string;
  loading?: 'lazy' | 'eager';
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-[#171c26] to-[#11151d] text-[#a0acb8] ${className}`}
      >
        <div className="flex flex-col items-center gap-2 px-6 text-center">
          <Disc3 size={28} strokeWidth={1.6} aria-hidden="true" />
          <span className="landing-mono text-xs">{fallbackTitle}</span>
        </div>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function LandingPage({
  currentTheme,
  onLaunchOs,
  onOpenArcade,
  onPlayStarterDemo,
}: LandingPageProps) {
  const [selectedTheme, setSelectedTheme] = useState<CraftTheme>(currentTheme);
  const [selectedColorIndex, setSelectedColorIndex] = useState<number>(2); // Pure White / Studio Blue highlight
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [bgFailed, setBgFailed] = useState(false);
  const [lightboxShot, setLightboxShot] = useState<{ src: string; title: string; caption: string; alt: string } | null>(null);

  useEffect(() => {
    if (!lightboxShot) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightboxShot(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxShot]);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;

    const applyZoom = () => {
      rafId = 0;
      const img = bgImageRef.current;
      if (!img) return;
      if (prefersReducedMotion) {
        img.style.transform = 'scale(1)';
        return;
      }
      const maxScroll = Math.max(1, container.scrollHeight - container.clientHeight);
      const progress = Math.min(1, Math.max(0, container.scrollTop / maxScroll));
      const scale = 1 + progress * 0.45;
      img.style.transform = `scale(${scale.toFixed(4)})`;
    };

    const scheduleZoom = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(applyZoom);
    };

    applyZoom();
    container.addEventListener('scroll', scheduleZoom, { passive: true });
    window.addEventListener('resize', scheduleZoom, { passive: true });

    return () => {
      container.removeEventListener('scroll', scheduleZoom);
      window.removeEventListener('resize', scheduleZoom);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [bgFailed]);

  const activeMaster = EHB_PALETTE[selectedColorIndex] ?? EHB_PALETTE[0];
  const activeShadow = EHB_PALETTE[getHalfbriteIndex(activeMaster.index)] ?? EHB_PALETTE[32];

  const handleCopyHex = (hex: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(hex).catch(() => undefined);
    }
    setCopiedHex(hex);
    window.setTimeout(() => {
      setCopiedHex((prev) => (prev === hex ? null : prev));
    }, 1500);
  };

  return (
    <div
      ref={scrollContainerRef}
      className="landing-root relative h-screen w-full overflow-x-hidden overflow-y-auto selection:bg-[#2563eb] selection:text-white"
    >
      {/* Fixed scroll-zooming backdrop using the Pulsar Robot motherboard wallpaper */}
      {!bgFailed && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
        >
          <img
            ref={bgImageRef}
            src={LANDING_BG_WALLPAPER_SRC}
            alt=""
            onError={() => setBgFailed(true)}
            className="h-full w-full origin-center object-cover object-center opacity-[0.62] brightness-[0.95] saturate-[1.05] will-change-transform"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0b0f18]/30 via-[#0d121d]/40 to-[#0b0f18]/58" />
        </div>
      )}

      {/* Top-right diagonal Free & Open Source corner ribbon */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 right-0 z-[60] h-[160px] w-[160px] overflow-hidden select-none"
      >
        <div className="absolute top-[30px] -right-[48px] flex w-[220px] rotate-45 flex-col items-center justify-center bg-gradient-to-b from-[#16a34a] to-[#0f8a3d] py-1.5 text-center shadow-[0_6px_18px_rgba(0,0,0,0.42)]">
          <span className="font-mono-tech text-[10px] font-bold tracking-[0.14em] text-white leading-tight">
            FREE &amp; OPEN SOURCE
          </span>
          <span className="font-mono-tech text-[7.5px] font-semibold tracking-[0.16em] text-emerald-50/90 leading-tight">
            NO SUBSCRIPTION
          </span>
        </div>
      </div>

      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-50 h-16 w-full border-b border-white/10 bg-[#0f1218]/92 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1200px] items-center justify-end gap-4 pl-5 pr-28 sm:pr-32 md:justify-between lg:gap-8 lg:pl-8 xl:pr-28 2xl:pr-8">

          <nav
            aria-label="Primary"
            className="hidden items-center gap-7 text-sm font-medium text-[#a0acb8] md:flex"
          >
            <a
              href="#workstation"
              className="landing-transition shrink-0 whitespace-nowrap underline-offset-4 transition-colors duration-150 hover:text-[#f2f4f8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3b82f6]"
            >
              Workstation
            </a>
            <a
              href="#capabilities"
              className="landing-transition shrink-0 whitespace-nowrap underline-offset-4 transition-colors duration-150 hover:text-[#f2f4f8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3b82f6]"
            >
              Capabilities
            </a>
            <a
              href="#palette"
              className="landing-transition shrink-0 whitespace-nowrap underline-offset-4 transition-colors duration-150 hover:text-[#f2f4f8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3b82f6]"
            >
              Palette
            </a>
            <a
              href="#specs"
              className="landing-transition shrink-0 whitespace-nowrap underline-offset-4 transition-colors duration-150 hover:text-[#f2f4f8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3b82f6]"
            >
              Specs
            </a>
            <a
              href="#ownership"
              className="landing-transition shrink-0 whitespace-nowrap underline-offset-4 transition-colors duration-150 hover:text-[#f2f4f8] hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3b82f6]"
            >
              Ownership
            </a>
            {onOpenArcade && (
              <button
                type="button"
                onClick={onOpenArcade}
                className="landing-transition inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap text-[#7dd3fc] underline-offset-4 transition-colors duration-150 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3b82f6]"
              >
                <Gamepad2 size={14} aria-hidden="true" />
                <span>Arcade</span>
              </button>
            )}
          </nav>

          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={() => onLaunchOs({ theme: selectedTheme })}
              className="landing-transition inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#2563eb] px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1d4ed8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60a5fa]"
            >
              Launch Workstation
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="relative z-10">
        {/* Hero Section */}
        <section
          id="workstation"
          className="mx-auto max-w-[1200px] scroll-mt-16 px-6 pt-14 pb-16 lg:px-8 lg:pt-20 lg:pb-24"
        >
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Copy Column */}
            <div className="relative flex flex-col justify-center lg:col-span-5">
              {/* Giant 5x Pulsar emblem placed behind the hero copy */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 -left-16 z-0 select-none opacity-55 sm:-top-24 sm:-left-14"
              >
                <PulsarLogo size={270} pulse="idle" />
              </div>

              <div className="relative z-10 mb-5">
                <div className="font-pixel text-[28px] leading-none font-bold tracking-[0.18em] text-[#f2f4f8] drop-shadow-[0_2px_14px_rgba(10,14,22,0.95)] sm:text-[30px]">
                  PULSAR
                </div>
              </div>

              <h1 className="landing-display relative z-10 text-[clamp(2rem,3.35vw,3.1rem)] leading-[1.08] font-bold tracking-[-0.02em] text-[#f2f4f8] drop-shadow-[0_2px_14px_rgba(10,14,22,0.85)]">
                A classic desktop built to make retro games in the browser.
              </h1>

              <p className="relative z-10 mt-6 max-w-[44ch] text-base leading-[1.65] font-medium text-[#e6edf5] drop-shadow-[0_2px_12px_rgba(6,10,18,0.95)]">
                Draw 64-color sprites, wire visual logic, compose 4-channel soundtracks, and run
                inside a crisp 320×240 retro console.
              </p>

              <div className="relative z-10 mt-8 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => onLaunchOs({ theme: selectedTheme })}
                  className="landing-transition inline-flex h-12 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#2563eb] px-6 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1d4ed8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60a5fa]"
                >
                  <span>Launch Workstation</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onPlayStarterDemo
                      ? onPlayStarterDemo()
                      : onLaunchOs({ theme: selectedTheme, startDemo: true })
                  }
                  className="landing-transition inline-flex h-12 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap text-sm font-semibold text-[#f8fafc] underline decoration-white/45 underline-offset-4 drop-shadow-[0_2px_10px_rgba(6,10,18,0.95)] transition-colors duration-150 hover:decoration-[#60a5fa] hover:text-[#93c5fd] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#60a5fa]"
                >
                  <Play size={14} aria-hidden="true" />
                  <span>Try Pixel Runner Demo</span>
                </button>
              </div>
            </div>

            {/* Right Dominant 16:9 Live Workstation Screenshot (Graphite Steel & Pulsar Robot) */}
            <div className="relative z-10 flex flex-col lg:col-span-7">
              <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-white/15 bg-[#171c26] shadow-2xl shadow-black/40">
                <MediaFrame
                  src={HERO_SCREENSHOT_SRC}
                  alt="PULSAR workstation in Graphite Steel showing Explorer with all 17 tools and the waving Pulsar Robot wallpaper"
                  fallbackTitle="PULSAR — Graphite Steel Desktop"
                  className="pointer-events-none block h-full w-full select-none object-cover object-center"
                />
              </div>

              <div className="mt-3 flex justify-end text-xs">
                <a
                  href="#full-desktop"
                  className="landing-transition shrink-0 whitespace-nowrap font-medium text-[#93c5fd] underline-offset-4 transition-colors duration-150 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#60a5fa]"
                >
                  View full Graphite Steel desktop
                </a>
              </div>
            </div>
          </div>

          {/* 4-Column Hardware Spec Strip */}
          <dl className="mt-14 grid grid-cols-1 gap-6 rounded-xl border border-white/14 bg-[#0d121d]/80 px-6 py-6 shadow-[0_14px_34px_rgba(0,0,0,0.34)] backdrop-blur-md sm:grid-cols-2 lg:mt-16 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-white/10 lg:px-2">
            <div className="lg:px-6">
              <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7dd3fc]/85">
                Stage output
              </dt>
              <dd className="landing-mono mt-1.5 text-2xl font-semibold text-[#f8fafc]">
                320×240
              </dd>
              <p className="mt-1.5 text-xs leading-relaxed text-[#b4bfce]">
                Default 4:3 · 256×192, 256×256 &amp; 512×384 Hi-Res
              </p>
            </div>
            <div className="lg:px-6">
              <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7dd3fc]/85">
                Color architecture
              </dt>
              <dd className="landing-mono mt-1.5 text-2xl font-semibold text-[#f8fafc]">
                64 colors
              </dd>
              <p className="mt-1.5 text-xs leading-relaxed text-[#b4bfce]">
                32 master plus 32 halfbrite EHB tones
              </p>
            </div>
            <div className="lg:px-6">
              <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7dd3fc]/85">
                Audio &amp; radio
              </dt>
              <dd className="landing-mono mt-1.5 text-2xl font-semibold text-[#f8fafc]">
                4 channels
              </dd>
              <p className="mt-1.5 text-xs leading-relaxed text-[#b4bfce]">
                Tracker synth, SFX &amp; live radio streams
              </p>
            </div>
            <div className="lg:px-6">
              <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7dd3fc]/85">
                Accounts
              </dt>
              <dd className="landing-mono mt-1.5 text-2xl font-semibold text-[#f8fafc]">
                Local-first
              </dd>
              <p className="mt-1.5 text-xs leading-relaxed text-[#b4bfce]">
                Build offline on DH0: · Sign in only for BBS &amp; Publish
              </p>
            </div>
          </dl>
        </section>

        {/* Core Capabilities — Asymmetric Bento Grid */}
        <section
          id="capabilities"
          className="scroll-mt-16 border-t border-white/10 bg-[#131720]/48 py-20 lg:py-24"
        >
          <div className="mx-auto max-w-[1200px] px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="landing-display text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.12] font-bold tracking-[-0.02em] text-[#f2f4f8]">
                Every tool wired together on one virtual disk.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#a0acb8]">
                Sixteen integrated 16-bit tools sharing one cartridge, asset library, and live
                preview window.
              </p>
            </div>

            {/* Built-in Tools Grid paired with the authentic APPS Start Menu screenshot */}
            <div className="mt-9 grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:col-span-9 lg:grid-cols-4">
                {INTEGRATED_TOOLS.map((tool) => (
                  <div
                    key={tool.appId}
                    className="group flex items-center gap-3 rounded-xl border border-white/10 bg-[#141a26]/85 p-3 transition-colors duration-150 hover:border-[#38bdf8]/40 hover:bg-[#192132]"
                  >
                    <CraftToolIcon appId={tool.appId} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#f2f4f8]">{tool.name}</div>
                      <div className="truncate text-[11.5px] text-[#98a6ba]">{tool.role}</div>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  setLightboxShot({
                    src: MENU_SCREENSHOT_SRC,
                    title: 'PULSAR Apps Menu',
                    caption: '20 integrated apps grouped by Pulsar Apps, System & Community',
                    alt: 'PULSAR start menu listing all 20 integrated apps grouped into Pulsar Apps, System, and Community',
                  })
                }
                className="group mx-auto flex w-full max-w-[260px] cursor-zoom-in flex-col overflow-hidden rounded-xl border border-white/12 bg-[#141a26]/90 text-left transition-colors duration-150 hover:border-[#38bdf8]/45 lg:col-span-3 lg:max-w-none"
              >
                <div className="h-[268px] w-full overflow-hidden border-b border-white/10 bg-[#0d121d]">
                  <MediaFrame
                    src={MENU_SCREENSHOT_SRC}
                    alt="PULSAR start menu listing all 20 integrated apps grouped into Pulsar Apps, System, and Community"
                    fallbackTitle="PULSAR Apps Menu"
                    loading="lazy"
                    className="block h-full w-full object-cover object-top transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="px-3 py-2">
                  <div className="text-xs font-semibold text-[#f2f4f8]">APPS Start Menu</div>
                  <div className="text-[11px] text-[#98a6ba]">Click to enlarge all 20 apps</div>
                </div>
              </button>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* 01. Wide Card */}
              <article className="flex flex-col overflow-hidden rounded-xl border border-white/12 bg-[#171c26] lg:col-span-7">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxShot({
                      src: '/LandingPagePaint.png',
                      title: 'Paint — Tile Sheet & EHB-64',
                      caption: 'Draw animated world tiles, sprites, and backdrops with live Stage reload',
                      alt: 'PULSAR Paint editor displaying an animated 6-tile world sheet and the 64-color EHB palette',
                    })
                  }
                  className="group block h-[300px] w-full cursor-zoom-in overflow-hidden border-b border-white/10 bg-[#14121d]"
                >
                  <MediaFrame
                    src="/LandingPagePaint.png"
                    alt="PULSAR Paint editor displaying an animated 6-tile world sheet and the 64-color EHB palette"
                    fallbackTitle="PULSAR Paint"
                    loading="lazy"
                    className="block h-full w-full object-cover object-center transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                </button>
                <div className="flex flex-1 flex-col justify-between p-6 lg:p-7">
                  <div>
                    <h3 className="landing-display text-xl font-semibold text-[#f2f4f8]">
                      01. Pixel Art and Layered Backdrops
                    </h3>
                    <p className="mt-2.5 max-w-[56ch] text-sm leading-[1.65] text-[#a0acb8]">
                      Paint sprites, map tiles, and multi-layer parallax backdrops inside the
                      EHB-64 palette grid. Changes hot-reload straight onto the running Stage so you
                      never wait on a rebuild step.
                    </p>
                  </div>
                  <p className="mt-5 text-xs text-[#94a0b2]">
                    Sprites · Tiles · Multi-layer backdrops · Font Forge
                  </p>
                </div>
              </article>

              {/* 02. Narrow Card */}
              <article className="flex flex-col overflow-hidden rounded-xl border border-white/12 bg-[#171c26] lg:col-span-5">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxShot({
                      src: '/LandingpageRadio.png',
                      title: 'Live Retro Radio Deck',
                      caption: 'Radio PARALAX & Classic Videogames Radio built right into the taskbar',
                      alt: 'PULSAR taskbar hardware deck showing Radio PARALAX, Classic Videogames Radio, equalizer bars, FDD, and DH0: HDD bays',
                    })
                  }
                  className="group block h-[300px] w-full cursor-zoom-in overflow-hidden border-b border-white/10 bg-[#0d1422]"
                >
                  <MediaFrame
                    src="/LandingpageRadio.png"
                    alt="PULSAR taskbar hardware deck showing Radio PARALAX, Classic Videogames Radio, equalizer bars, FDD, and DH0: HDD bays"
                    fallbackTitle="PULSAR Radio Deck"
                    loading="lazy"
                    className="block h-full w-full object-cover object-bottom transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                </button>
                <div className="flex flex-1 flex-col justify-between p-6 lg:p-7">
                  <div>
                    <h3 className="landing-display text-xl font-semibold text-[#f2f4f8]">
                      02. Chiptune Audio and Live Radio
                    </h3>
                    <p className="mt-2.5 text-sm leading-[1.65] text-[#a0acb8]">
                      Score 4-channel arcade music and sound effects with a built-in waveform
                      display, or tune straight into Radio PARALAX and Videogames Classic from the
                      lower taskbar bay.
                    </p>
                  </div>
                  <p className="mt-5 text-xs text-[#94a0b2]">
                    4-channel tracker · Retro SFX · Taskbar radio deck
                  </p>
                </div>
              </article>

              {/* 03. Narrow Card */}
              <article className="flex flex-col overflow-hidden rounded-xl border border-white/12 bg-[#171c26] lg:col-span-5">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxShot({
                      src: '/LandingPage_Disks.png',
                      title: 'Explorer & Portable Disks',
                      caption: 'Manage project cartridges, SYSTEM / ASSETS, and mounted DH0: drive',
                      alt: 'PULSAR Explorer window showing the PULSAR > DISKS view with the active Pixel Runner floppy disk in Graphite Steel',
                    })
                  }
                  className="group block w-full cursor-zoom-in overflow-hidden border-b border-white/10 bg-[#0b101b]"
                >
                  <MediaFrame
                    src="/LandingPage_Disks.png"
                    alt="PULSAR Explorer window showing the PULSAR > DISKS view with the active Pixel Runner floppy disk in Graphite Steel"
                    fallbackTitle="PULSAR Explorer & Disks"
                    loading="lazy"
                    className="block h-auto w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                </button>
                <div className="flex flex-1 flex-col justify-between p-6 lg:p-7">
                  <div>
                    <h3 className="landing-display text-xl font-semibold text-[#f2f4f8]">
                      03. Portable Disks and Local DH0:
                    </h3>
                    <p className="mt-2.5 text-sm leading-[1.65] text-[#a0acb8]">
                      Projects live on your machine first. Mount a real local folder as your hard
                      drive, drop in custom assets, or export structured disk backups whenever you
                      want to archive or share a build.
                    </p>
                  </div>
                  <p className="mt-5 text-xs text-[#94a0b2]">
                    IndexedDB · Mountable DH0: folder · .pulsar.zip
                  </p>
                </div>
              </article>

              {/* 04. Wide Interactive Chassis Selector Card */}
              <article className="flex flex-col justify-between rounded-xl border border-white/12 bg-[#171c26] p-6 lg:col-span-7 lg:p-8">
                <div>
                  <h3 className="landing-display text-xl font-semibold text-[#f2f4f8]">
                    04. Nine Hardware Chassis Themes and Wobbly Windows
                  </h3>
                  <p className="mt-2.5 max-w-[58ch] text-sm leading-[1.65] text-[#a0acb8]">
                    Pick the desktop shell you want to boot into. Every theme combines authentic
                    cooling louver ribs, crisp pixel geometry, and optional spring-loaded wobbly
                    window dragging.
                  </p>

                  <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                    {CHASSIS_THEMES.map((theme) => {
                      const active = selectedTheme === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => setSelectedTheme(theme.id)}
                          aria-pressed={active}
                          className={`landing-transition flex cursor-pointer flex-col items-start rounded-lg border p-3.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#60a5fa] ${
                            active
                              ? 'border-[#3b82f6] bg-[#1e2636]'
                              : 'border-white/10 bg-[#12161f] hover:border-white/25'
                          }`}
                        >
                          <div
                            aria-hidden="true"
                            className="mb-3 flex h-8 w-full items-center gap-1.5 rounded-md border px-2"
                            style={{ backgroundColor: theme.bg, borderColor: theme.border }}
                          >
                            <span
                              className="h-3.5 w-6 rounded-sm border"
                              style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                            />
                            <span
                              className="h-3.5 w-3.5 rounded-sm border"
                              style={{ backgroundColor: theme.accent, borderColor: theme.border }}
                            />
                          </div>
                          <span className="text-sm font-semibold text-[#f2f4f8]">
                            {theme.label}
                          </span>
                          <span className="mt-0.5 text-xs text-[#94a0b2]">{theme.note}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
                  <span className="text-xs text-[#a0acb8]">
                    Selected startup shell:{' '}
                    <strong className="font-semibold text-[#f2f4f8]">
                      {CHASSIS_THEMES.find((t) => t.id === selectedTheme)?.label ?? 'Slab Dark'}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => onLaunchOs({ theme: selectedTheme })}
                    className="landing-transition inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap text-sm font-semibold text-[#93c5fd] underline-offset-4 transition-colors duration-150 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#60a5fa]"
                  >
                    <span>Boot with this shell</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Full Uncropped Ultrawide Desktop Showcase (Graphite Steel) */}
        <section
          id="full-desktop"
          className="scroll-mt-16 border-t border-white/10 bg-[#0f1218]/50 py-20 lg:py-24"
        >
          <div className="mx-auto max-w-[1200px] px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="max-w-2xl">
                <h2 className="landing-display text-[clamp(1.75rem,3vw,2.35rem)] leading-[1.12] font-bold tracking-[-0.02em] text-[#f2f4f8]">
                  The complete desktop at a glance.
                </h2>
                <p className="mt-3 text-base leading-[1.65] text-[#a0acb8]">
                  Every window open together in Graphite Steel: Explorer, Map Editor, Paint,
                  Assets, Project Properties, Blocks, Hitbox, Music, Bitmap Fonts, Preferences,
                  and the bottom hardware deck with Radio, FPS, FDD, and HDD.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onLaunchOs({ theme: 'graphite-dark' })}
                className="landing-transition inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 self-start whitespace-nowrap text-sm font-semibold text-[#93c5fd] underline-offset-4 transition-colors duration-150 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#60a5fa] sm:self-auto"
              >
                <span>Boot in Graphite Steel</span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                setLightboxShot({
                  src: FULL_SCREENSHOT_SRC,
                  title: 'Full PULSAR Desktop — Graphite Steel',
                  caption: 'Explorer, Map, Paint, Assets, Project Properties, Blocks, Hitbox, Music, Fonts & Preferences',
                  alt: 'Full uncropped ultrawide screenshot of PULSAR in Graphite Steel showing all tools open together on the Pulsar Horizon grid',
                })
              }
              className="group mt-8 block w-full cursor-zoom-in overflow-hidden rounded-xl border border-white/15 bg-[#171c26] shadow-2xl shadow-black/40"
            >
              <MediaFrame
                src={FULL_SCREENSHOT_SRC}
                alt="Full uncropped ultrawide screenshot of PULSAR in Graphite Steel showing all tools open together on the Pulsar Horizon grid"
                fallbackTitle="PULSAR — Full Graphite Steel Desktop"
                loading="lazy"
                className="block h-auto w-full transition-transform duration-200 group-hover:scale-[1.01]"
              />
            </button>

            {/* Lazy-loaded 3×2 highlight gallery of individual built-in tools */}
            <div className="mt-12">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h3 className="landing-display text-xl font-semibold text-[#f2f4f8]">
                    Inside the built-in tools
                  </h3>
                  <p className="mt-1 text-sm text-[#a0acb8]">
                    Click any screenshot to inspect it full size.
                  </p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {TOOL_SCREENSHOT_HIGHLIGHTS.map((shot) => (
                  <button
                    key={shot.src}
                    type="button"
                    onClick={() => setLightboxShot(shot)}
                    className="group flex cursor-zoom-in flex-col overflow-hidden rounded-xl border border-white/12 bg-[#141a26]/90 text-left transition-colors duration-150 hover:border-[#38bdf8]/45 hover:bg-[#192132] focus-visible:outline-2 focus-visible:outline-[#60a5fa]"
                  >
                    <div className="aspect-[16/10] w-full overflow-hidden border-b border-white/10 bg-[#0d121d]">
                      <MediaFrame
                        src={shot.src}
                        alt={shot.alt}
                        fallbackTitle={shot.title}
                        loading="lazy"
                        className="block h-full w-full object-cover object-top transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="flex items-center gap-3 p-3.5">
                      <CraftToolIcon appId={shot.appId} size="xs" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[#f2f4f8]">
                          {shot.title}
                        </div>
                        <div className="truncate text-xs text-[#98a6ba]">{shot.caption}</div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {lightboxShot && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label={lightboxShot.alt}
                onClick={() => setLightboxShot(null)}
                className="fixed inset-0 z-[100] flex items-center justify-center bg-black/82 p-4 backdrop-blur-sm"
              >
                <div
                  onClick={(event) => event.stopPropagation()}
                  className="flex max-h-[92vh] max-w-[94vw] flex-col overflow-hidden rounded-xl border border-white/20 bg-[#10151e] shadow-2xl"
                >
                  <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-2.5">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#f2f4f8]">
                        {lightboxShot.title}
                      </div>
                      <div className="truncate text-xs text-[#98a6ba]">{lightboxShot.caption}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLightboxShot(null)}
                      aria-label="Close preview"
                      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-white/15 bg-white/5 text-[#f2f4f8] hover:bg-white/12"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="overflow-auto p-3">
                    <img
                      src={lightboxShot.src}
                      alt={lightboxShot.alt}
                      className="max-h-[80vh] w-auto max-w-full rounded-md object-contain"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Interactive EHB-64 Palette Inspector */}
        <section
          id="palette"
          className="mx-auto max-w-[1200px] scroll-mt-16 border-t border-white/10 px-6 py-20 lg:px-8 lg:py-24"
        >
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-5">
              <h2 className="landing-display text-[clamp(1.75rem,3vw,2.35rem)] leading-[1.12] font-bold tracking-[-0.02em] text-[#f2f4f8]">
                Authentic 64-color Extra-Halfbrite palette.
              </h2>
              <p className="mt-4 text-base leading-[1.65] text-[#a0acb8]">
                Like classic European workstation hardware, PULSAR pairs 32 hand-tuned master colors
                with 32 hardware-halved shadow tones. Click any swatch to inspect its exact RGB
                pair.
              </p>

              {/* Selected Master + Halfbrite Readout */}
              <div className="mt-8 rounded-xl border border-white/12 bg-[#171c26] p-5">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div
                      aria-hidden="true"
                      className="h-16 w-full rounded-lg border border-white/15"
                      style={{ backgroundColor: activeMaster.hex }}
                    />
                    <div className="mt-3 text-xs font-medium text-[#94a0b2]">
                      Master #{activeMaster.index}
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-[#f2f4f8]">
                      {activeMaster.name}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyHex(activeMaster.hex)}
                      className="landing-mono landing-transition mt-1.5 inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#93c5fd] hover:text-white focus-visible:outline-2 focus-visible:outline-[#60a5fa]"
                    >
                      <span>{activeMaster.hex}</span>
                      {copiedHex === activeMaster.hex ? (
                        <Check size={12} aria-hidden="true" />
                      ) : (
                        <Copy size={12} aria-hidden="true" />
                      )}
                    </button>
                    <div className="landing-mono mt-0.5 text-[11px] text-[#94a0b2]">
                      RGB({activeMaster.r}, {activeMaster.g}, {activeMaster.b})
                    </div>
                  </div>

                  <div>
                    <div
                      aria-hidden="true"
                      className="h-16 w-full rounded-lg border border-white/15"
                      style={{ backgroundColor: activeShadow.hex }}
                    />
                    <div className="mt-3 text-xs font-medium text-[#94a0b2]">
                      Halfbrite #{activeShadow.index}
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-[#f2f4f8]">50% shadow</div>
                    <button
                      type="button"
                      onClick={() => handleCopyHex(activeShadow.hex)}
                      className="landing-mono landing-transition mt-1.5 inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#93c5fd] hover:text-white focus-visible:outline-2 focus-visible:outline-[#60a5fa]"
                    >
                      <span>{activeShadow.hex}</span>
                      {copiedHex === activeShadow.hex ? (
                        <Check size={12} aria-hidden="true" />
                      ) : (
                        <Copy size={12} aria-hidden="true" />
                      )}
                    </button>
                    <div className="landing-mono mt-0.5 text-[11px] text-[#94a0b2]">
                      RGB({activeShadow.r}, {activeShadow.g}, {activeShadow.b})
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div
                role="group"
                aria-label="PULSAR EHB-64 Master Color Swatches"
                className="grid grid-cols-4 gap-2 sm:grid-cols-8"
              >
                {MASTER_COLORS.map((color) => {
                  const shadow = EHB_PALETTE[getHalfbriteIndex(color.index)];
                  const isSelected = color.index === activeMaster.index;
                  return (
                    <button
                      key={color.index}
                      type="button"
                      onClick={() => setSelectedColorIndex(color.index)}
                      title={`${color.name} (${color.hex})`}
                      aria-label={`Inspect ${color.name} (${color.hex})`}
                      aria-pressed={isSelected}
                      className={`landing-transition group flex h-16 cursor-pointer flex-col overflow-hidden rounded-md border transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60a5fa] ${
                        isSelected
                          ? 'scale-[1.04] border-white ring-1 ring-white/80'
                          : 'border-white/15 hover:border-white/55'
                      }`}
                    >
                      <span
                        className="block flex-1 w-full"
                        style={{ backgroundColor: color.hex }}
                      />
                      <span
                        className="block h-5 w-full"
                        style={{ backgroundColor: shadow.hex }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Virtual Hardware Specs & Real System Limits */}
        <section
          id="specs"
          className="scroll-mt-16 border-t border-white/10 bg-[#0f1218]/50 py-20 lg:py-24"
        >
          <div className="mx-auto max-w-[1200px] px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="landing-display text-[clamp(1.75rem,3vw,2.35rem)] leading-[1.12] font-bold tracking-[-0.02em] text-[#f2f4f8]">
                Hardware specs and limits.
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-white/12 bg-[#171c26] px-6 py-2">
                <dl className="divide-y divide-white/10">
                  <div className="grid grid-cols-1 gap-1.5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4">
                    <dt className="text-sm font-semibold text-[#f2f4f8] sm:col-span-4">
                      Video output
                    </dt>
                    <dd className="text-sm leading-relaxed text-[#a0acb8] sm:col-span-8">
                      <span className="landing-mono text-[#f2f4f8]">320×240</span> default 4:3 ·{' '}
                      <span className="landing-mono text-[#f2f4f8]">256×192</span> retro 4:3 ·{' '}
                      <span className="landing-mono text-[#f2f4f8]">256×256</span> square 1:1 ·{' '}
                      <span className="landing-mono text-[#f2f4f8]">512×384</span> Hi-Res 4:3 at{' '}
                      <span className="landing-mono whitespace-nowrap text-[#f2f4f8]">60 Hz</span>
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4">
                    <dt className="text-sm font-semibold text-[#f2f4f8] sm:col-span-4">
                      Color palette
                    </dt>
                    <dd className="text-sm leading-relaxed text-[#a0acb8] sm:col-span-8">
                      <span className="landing-mono text-[#f2f4f8]">EHB-64</span> — 32 master tones
                      plus 32 automatic 50% halfbrite shadows
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4">
                    <dt className="text-sm font-semibold text-[#f2f4f8] sm:col-span-4">
                      Sprites &amp; anim
                    </dt>
                    <dd className="text-sm leading-relaxed text-[#a0acb8] sm:col-span-8">
                      <span className="landing-mono text-[#f2f4f8]">4–128 px</span>, up to{' '}
                      <span className="landing-mono text-[#f2f4f8]">48 frames</span>,{' '}
                      <span className="landing-mono text-[#f2f4f8]">16 states</span>, and 8 paint
                      layers
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4">
                    <dt className="text-sm font-semibold text-[#f2f4f8] sm:col-span-4">
                      Parallax backdrops
                    </dt>
                    <dd className="text-sm leading-relaxed text-[#a0acb8] sm:col-span-8">
                      Up to <span className="landing-mono text-[#f2f4f8]">640×640 px</span>,{' '}
                      <span className="landing-mono text-[#f2f4f8]">4 parallax layers</span> per
                      scene
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4">
                    <dt className="text-sm font-semibold text-[#f2f4f8] sm:col-span-4">
                      Scenes &amp; assets
                    </dt>
                    <dd className="text-sm leading-relaxed text-[#a0acb8] sm:col-span-8">
                      <span className="landing-mono text-[#f2f4f8]">64 scenes</span> and{' '}
                      <span className="landing-mono text-[#f2f4f8]">256 assets</span> per project
                      (sprites, tiles, audio, backdrops, fonts, text/code)
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl border border-white/12 bg-[#171c26] px-6 py-2">
                <dl className="divide-y divide-white/10">
                  <div className="grid grid-cols-1 gap-1.5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4">
                    <dt className="text-sm font-semibold text-[#f2f4f8] sm:col-span-4">
                      Scrollable maps
                    </dt>
                    <dd className="text-sm leading-relaxed text-[#a0acb8] sm:col-span-8">
                      Up to <span className="landing-mono text-[#f2f4f8]">256×128 tiles</span>{' '}
                      (4096×2048 px),{' '}
                      <span className="landing-mono whitespace-nowrap text-[#f2f4f8]">
                        2 layers
                      </span>{' '}
                      (BG + FG), 128 animated tiles/map
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4">
                    <dt className="text-sm font-semibold text-[#f2f4f8] sm:col-span-4">
                      Physics &amp; actors
                    </dt>
                    <dd className="text-sm leading-relaxed text-[#a0acb8] sm:col-span-8">
                      <span className="landing-mono text-[#f2f4f8]">512 objects</span> per scene,
                      moving platforms, and 7 tile zones (6 special incl. 45° slopes)
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4">
                    <dt className="text-sm font-semibold text-[#f2f4f8] sm:col-span-4">
                      Logic &amp; controls
                    </dt>
                    <dd className="text-sm leading-relaxed text-[#a0acb8] sm:col-span-8">
                      Visual blocks (<span className="landing-mono text-[#f2f4f8]">~500 KB</span>{' '}
                      per scene), universal A/B/C (<span className="landing-mono whitespace-nowrap text-[#f2f4f8]">Space / X / C</span>),
                      mouse, USB/Bluetooth gamepads, plus portrait &amp; landscape handheld touch
                      deck (RESET / PAUSE / PLAY &amp; ON/OFF switch)
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4">
                    <dt className="text-sm font-semibold text-[#f2f4f8] sm:col-span-4">
                      Draw &amp; Pseudo-3D
                    </dt>
                    <dd className="text-sm leading-relaxed text-[#a0acb8] sm:col-span-8">
                      <span className="landing-mono text-[#f2f4f8]">2,400 cmds/frame</span>, crisp{' '}
                      <span className="landing-mono text-[#f2f4f8]">1×1</span> pixels, draw ring,
                      3D dot sphere, pseudo-3D road &amp; mini 3D raycast
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4">
                    <dt className="text-sm font-semibold text-[#f2f4f8] sm:col-span-4">
                      Audio chip
                    </dt>
                    <dd className="text-sm leading-relaxed text-[#a0acb8] sm:col-span-8">
                      <span className="landing-mono text-[#f2f4f8]">4-ch ProTracker .MOD</span> (31
                      samples, LED filter, ~900 KB) + WAV SFX (~96 KB)
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4">
                    <dt className="text-sm font-semibold text-[#f2f4f8] sm:col-span-4">
                      Storage &amp; export
                    </dt>
                    <dd className="text-sm leading-relaxed text-[#a0acb8] sm:col-span-8">
                      Local IndexedDB + mountable{' '}
                      <span className="landing-mono text-[#f2f4f8]">DH0:</span> folder; standalone
                      .html, offline PWA .zip, .pulsar.json, .pulsar.zip &amp; .pulsar-backup.zip
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* Ownership, Export & Final Action Band */}
        <section
          id="ownership"
          className="scroll-mt-16 border-t border-white/10 bg-[#131720]/48 py-20 lg:py-24"
        >
          <div className="mx-auto max-w-[1200px] px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-7">
                <h2 className="landing-display text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.12] font-bold tracking-[-0.02em] text-[#f2f4f8]">
                  Build once, export everywhere, keep forever.
                </h2>
                <dl className="mt-8 divide-y divide-white/10 border-t border-b border-white/10">
                  <div className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-3 sm:gap-6">
                    <dt className="text-sm font-semibold text-[#f2f4f8]">Single-file HTML</dt>
                    <dd className="text-sm leading-relaxed text-[#a0acb8] sm:col-span-2">
                      Ship any cartridge as a self-contained offline web app that runs on Windows,
                      macOS, or Linux with a double-click.
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-3 sm:gap-6">
                    <dt className="text-sm font-semibold text-[#f2f4f8]">Offline PWA bundle</dt>
                    <dd className="text-sm leading-relaxed text-[#a0acb8] sm:col-span-2">
                      Download a ready-to-host installable zip archive with service worker caching
                      and zero runtime backend requirements.
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-3 sm:gap-6">
                    <dt className="text-sm font-semibold text-[#f2f4f8]">Open disk archives</dt>
                    <dd className="text-sm leading-relaxed text-[#a0acb8] sm:col-span-2">
                      Back up cartridges as readable .pulsar.json or structured .pulsar.zip disks,
                      archive your whole workspace as .pulsar-backup.zip, and share via the
                      GitHub-powered Cartridge Store.
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl border border-white/12 bg-[#171c26] p-7 lg:col-span-5 lg:p-8">
                <div className="mb-6 flex items-center gap-3">
                  <PulsarLogo size={46} pulse="idle" />
                  <h3 className="landing-display text-2xl font-bold text-[#f2f4f8]">
                    Ready to boot PULSAR?
                  </h3>
                </div>

                <div className="mt-7 flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={() => onLaunchOs({ theme: selectedTheme })}
                    className="landing-transition inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md bg-[#2563eb] px-6 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1d4ed8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60a5fa]"
                  >
                    <span>Launch Workstation</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onPlayStarterDemo
                        ? onPlayStarterDemo()
                        : onLaunchOs({ theme: selectedTheme, startDemo: true })
                    }
                    className="landing-transition inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-white/18 bg-transparent px-5 text-sm font-semibold text-[#f2f4f8] transition-colors duration-150 hover:border-white/40 hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60a5fa]"
                  >
                    <Play size={14} aria-hidden="true" />
                    <span>Try Pixel Runner Demo</span>
                  </button>
                  <PWAInstallButton variant="landing" className="w-full" />
                </div>

                <div className="mt-6 border-t border-white/10 pt-5">
                  <a
                    href="https://buymeacoffee.com/hj_wuethrich"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="landing-transition inline-flex items-center gap-2 text-xs font-medium text-[#a0acb8] transition-colors duration-150 hover:text-[#f2f4f8]"
                  >
                    <Coffee size={14} aria-hidden="true" />
                    <span>Support independent development on Buy Me a Coffee</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-[#0f1218]/80 py-10">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-6 px-6 sm:flex-row sm:items-center lg:px-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94a0b2]">
            <span className="inline-flex items-center gap-2">
              <PulsarLogo size={18} pulse="idle" />
              <span className="font-pixel text-xs font-bold tracking-[0.14em] text-[#f2f4f8]">
                PULSAR
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span>MIT Open Source</span>
            <span aria-hidden="true">·</span>
            <span>320×240 EHB-64 Fantasy Console</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href="https://github.com/Vectrex71/Pulsar-Fantasy-Console"
              target="_blank"
              rel="noopener noreferrer"
              className="landing-transition inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-[#3a4a66] bg-[#141923] px-3.5 text-xs font-medium text-[#d8e1ee] transition-colors duration-150 hover:border-[#6078a0] hover:bg-[#1b2230] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60a5fa]"
            >
              <svg
                viewBox="0 0 24 24"
                width="14"
                height="14"
                fill="currentColor"
                aria-hidden="true"
                className="shrink-0"
              >
                <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.11.79-.25.79-.55v-2.16c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.29 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.16 1.18a10.9 10.9 0 0 1 5.76 0c2.19-1.49 3.16-1.18 3.16-1.18.62 1.59.23 2.76.11 3.05.74.8 1.18 1.83 1.18 3.09 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .3.21.67.8.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
              </svg>
              <span>GitHub</span>
            </a>

            <a
              href="https://github.com/Vectrex71/Pulsar-Fantasy-Console/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="landing-transition inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-[#2a5c5e] bg-[#141923] px-3.5 text-xs font-medium text-[#d8e1ee] transition-colors duration-150 hover:border-[#2dd4bf] hover:bg-[#132426] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2dd4bf]"
            >
              <MessageSquare size={13} aria-hidden="true" className="shrink-0 text-[#5eead4]" />
              <span>Feedback</span>
            </a>

            <a
              href="https://buymeacoffee.com/hj_wuethrich"
              target="_blank"
              rel="noopener noreferrer"
              className="landing-transition inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-[#8a6529] bg-[#141923] px-3.5 text-xs font-medium text-[#f2f4f8] transition-colors duration-150 hover:border-[#c9953e] hover:bg-[#1f1c16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f59e0b]"
            >
              <Heart size={13} aria-hidden="true" className="shrink-0 text-[#fb7185]" />
              <span>Donate</span>
            </a>

            <a
              href="https://bsky.app/profile/hj-wuethrich.bsky.social"
              target="_blank"
              rel="noopener noreferrer"
              className="landing-transition inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-[#1d5e8c] bg-[#141923] px-3.5 text-xs font-medium text-[#f2f4f8] transition-colors duration-150 hover:border-[#3898dc] hover:bg-[#142030] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8]"
            >
              <svg
                viewBox="0 0 24 24"
                width="14"
                height="14"
                fill="#0085ff"
                aria-hidden="true"
                className="shrink-0"
              >
                <path d="M5.2 3.3C7.95 5.36 10.91 9.54 12 11.79c1.09-2.25 4.05-6.43 6.8-8.49C20.78 1.81 24 .66 24 4.33c0 .73-.42 6.14-.67 7.02-.86 3.06-3.99 3.84-6.77 3.37 4.86.83 6.1 3.57 3.43 6.31-5.07 5.2-7.29-1.3-7.86-2.97-.1-.31-.15-.46-.15-.33 0-.13-.05.02-.15.33-.57 1.67-2.79 8.17-7.86 2.97-2.67-2.74-1.43-5.48 3.43-6.31-2.78.47-5.91-.31-6.77-3.37C.42 10.47 0 5.06 0 4.33 0 .66 3.22 1.81 5.2 3.3Z" />
              </svg>
              <span>Bluesky</span>
            </a>

            <a
              href="https://hj-wuethrich.cv"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="SynLabs — hj-wuethrich.cv"
              title="SynLabs — hj-wuethrich.cv"
              className="landing-transition inline-flex h-9 shrink-0 items-center justify-center rounded-md border border-[#3a4a66] bg-[#141923] px-2.5 transition-colors duration-150 hover:border-[#6078a0] hover:bg-[#1b2230] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60a5fa]"
            >
              <img
                src="/assets/aistudio/SynLabsLogo_abed967b_abed967b.png"
                alt="SynLabs"
                referrerPolicy="no-referrer"
                className="block h-3.5 w-[64px] select-none rounded-[2px] object-fill"
              />
            </a>
          </div>
        </div>
      </footer>
      <OfflineIndicator />
    </div>
  );
}
