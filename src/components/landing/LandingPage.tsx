import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Coffee, Copy, Disc3, Heart, MessageSquare, Play } from 'lucide-react';
import { EHB_PALETTE, getHalfbriteIndex } from '../../lib/ehbPalette';
import type { CraftTheme } from '../../types/craft';
import { PulsarLogo } from '../os/PulsarLogo';
import { OfflineIndicator, PWAInstallButton } from '../os/PWAInstallButton';

interface LandingPageProps {
  currentTheme: CraftTheme;
  onLaunchOs: (options?: { theme?: CraftTheme; startDemo?: boolean }) => void;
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

const HERO_SCREENSHOT_SRC = '/assets/aistudio/Screenshot_2026-12-21_12.47.31_f2674113.png';
const FULL_SCREENSHOT_SRC = '/assets/aistudio/Screenshot_2026-12-21_12.47.21_e4225c9b.png';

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
];

const MASTER_COLORS = EHB_PALETTE.slice(0, 32);

function MediaFrame({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle: string;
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
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function LandingPage({ currentTheme, onLaunchOs }: LandingPageProps) {
  const [selectedTheme, setSelectedTheme] = useState<CraftTheme>(currentTheme);
  const [selectedColorIndex, setSelectedColorIndex] = useState<number>(2); // Pure White / Studio Blue highlight
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [bgFailed, setBgFailed] = useState(false);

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
      {/* Fixed dark, transparent scroll-zooming backdrop using the hero workstation capture */}
      {!bgFailed && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
        >
          <img
            ref={bgImageRef}
            src={HERO_SCREENSHOT_SRC}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="h-full w-full origin-center object-cover object-center opacity-[0.20] blur-[1px] brightness-[0.55] saturate-[0.72] will-change-transform"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0f1218]/52 via-[#0f1218]/60 to-[#0f1218]/78" />
        </div>
      )}

      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-50 h-16 w-full border-b border-white/10 bg-[#0f1218]/92 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-4 px-5 lg:gap-8 lg:px-8">
          <a
            href="#top"
            className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3b82f6]"
          >
            <PulsarLogo size={26} pulse="idle" />
            <span className="font-pixel text-sm font-bold tracking-[0.14em] text-[#f2f4f8]">
              PULSAR
            </span>
          </a>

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
            <div className="flex flex-col justify-center lg:col-span-5">
              <div className="mb-5 flex items-center gap-3.5">
                <PulsarLogo size={54} pulse="idle" />
                <div className="space-y-0.5">
                  <div className="font-pixel text-xs font-bold tracking-[0.18em] text-[#f2f4f8]">
                    PULSAR
                  </div>
                  <p className="text-sm font-medium text-[#93c5fd]">
                    Virtual workstation · MIT open source
                  </p>
                </div>
              </div>

              <h1 className="landing-display text-[clamp(2rem,3.35vw,3.1rem)] leading-[1.08] font-bold tracking-[-0.02em] text-[#f2f4f8]">
                A classic desktop built to make retro games in the browser.
              </h1>

              <p className="mt-6 max-w-[44ch] text-base leading-[1.65] text-[#a0acb8]">
                Draw 64-color sprites, wire visual logic, compose 4-channel soundtracks, and run
                everything inside a crisp 640×360 widescreen console. No sign-up, no installs, no
                cloud lock-in.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-5">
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
                  onClick={() => onLaunchOs({ theme: selectedTheme, startDemo: true })}
                  className="landing-transition inline-flex h-12 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap text-sm font-semibold text-[#f2f4f8] underline decoration-white/30 underline-offset-4 transition-colors duration-150 hover:decoration-[#60a5fa] hover:text-[#93c5fd] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#60a5fa]"
                >
                  <Play size={14} aria-hidden="true" />
                  <span>Try Pixel Runner Demo</span>
                </button>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-[#94a0b2]">
                <span>Saved locally in your browser — no account required</span>
                <span aria-hidden="true">·</span>
                <span>Exports standalone HTML and PWA</span>
                <PWAInstallButton variant="landing" className="h-9 px-3.5 text-xs sm:ml-1" />
              </div>
            </div>

            {/* Right Dominant 16:9 Cropped Live Workstation Screenshot (Pixel Slate) */}
            <div className="flex flex-col lg:col-span-7">
              <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-white/15 bg-[#171c26] shadow-2xl shadow-black/40">
                <MediaFrame
                  src={HERO_SCREENSHOT_SRC}
                  alt="Cropped view of the PULSAR workstation in Pixel Slate showing Stage with Pixel Runner, Explorer, Preferences, and Notes"
                  fallbackTitle="PULSAR — Pixel Slate Desktop"
                  className="pointer-events-none absolute left-0 top-0 block h-auto w-[156%] max-w-none select-none"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#a0acb8]">
                <span>Actual capture — Pixel Slate chassis (cropped view)</span>
                <a
                  href="#full-desktop"
                  className="landing-transition shrink-0 whitespace-nowrap font-medium text-[#93c5fd] underline-offset-4 transition-colors duration-150 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#60a5fa]"
                >
                  View full Retro Beige desktop
                </a>
              </div>
            </div>
          </div>

          {/* 4-Column Hardware Spec Strip */}
          <dl className="mt-14 grid grid-cols-2 gap-x-8 gap-y-8 border-t border-white/12 pt-8 md:grid-cols-4 lg:mt-16">
            <div>
              <dt className="text-xs font-medium text-[#94a0b2]">Display output</dt>
              <dd className="landing-mono mt-1.5 text-2xl font-semibold text-[#f2f4f8]">
                640×360
              </dd>
              <p className="mt-1 text-xs leading-relaxed text-[#a0acb8]">
                Crisp widescreen raster at 60 Hz
              </p>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#94a0b2]">Color architecture</dt>
              <dd className="landing-mono mt-1.5 text-2xl font-semibold text-[#f2f4f8]">
                64 colors
              </dd>
              <p className="mt-1 text-xs leading-relaxed text-[#a0acb8]">
                32 master plus 32 halfbrite tones
              </p>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#94a0b2]">Audio & radio</dt>
              <dd className="landing-mono mt-1.5 text-2xl font-semibold text-[#f2f4f8]">
                4 channels
              </dd>
              <p className="mt-1 text-xs leading-relaxed text-[#a0acb8]">
                Tracker synth and live streams
              </p>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#94a0b2]">Accounts required</dt>
              <dd className="landing-mono mt-1.5 text-2xl font-semibold text-[#f2f4f8]">0</dd>
              <p className="mt-1 text-xs leading-relaxed text-[#a0acb8]">
                Instant IndexedDB and local DH0:
              </p>
            </div>
          </dl>
        </section>

        {/* Core Capabilities — Asymmetric Bento Grid */}
        <section
          id="capabilities"
          className="scroll-mt-16 border-t border-white/10 bg-[#131720]/62 py-20 lg:py-24"
        >
          <div className="mx-auto max-w-[1200px] px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="landing-display text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.12] font-bold tracking-[-0.02em] text-[#f2f4f8]">
                Every tool wired together on one virtual disk.
              </h2>
              <p className="mt-4 text-base leading-[1.65] text-[#a0acb8]">
                Switch between drawing sprites, wiring gameplay blocks, and testing on the live
                Stage without leaving a single windowing desktop.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* 01. Wide Card */}
              <article className="flex flex-col overflow-hidden rounded-xl border border-white/12 bg-[#171c26] lg:col-span-7">
                <div className="w-full overflow-hidden border-b border-white/10 bg-[#14121d]">
                  <MediaFrame
                    src="/assets/aistudio/image_da9c6849.png"
                    alt="PULSAR Paint window displaying the Twilight Mountains layered backdrop with drawing tools and the EHB-64 color palette"
                    fallbackTitle="PULSAR Paint"
                    className="block h-auto w-full"
                  />
                </div>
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
                <div className="relative aspect-[880/529] w-full overflow-hidden border-b border-white/10 bg-[#0d1422]">
                  <MediaFrame
                    src="/assets/aistudio/Screenshot_2026-12-21_13.02.59_e7521f08.png"
                    alt="PULSAR lower taskbar hardware deck with expanded Radio PARALAX and Classic Videogames Radio station banners, VFD equalizer, FPS oscilloscope, FDD, and HDD bays"
                    fallbackTitle="PULSAR Radio Deck"
                    className="pointer-events-none block h-auto w-full select-none"
                  />
                </div>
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
                <div className="w-full overflow-hidden border-b border-white/10 bg-[#0b101b]">
                  <MediaFrame
                    src="/assets/aistudio/Screenshot_2026-12-21_13.04.23_756f21c1.png"
                    alt="PULSAR Explorer window showing the PULSAR > DISKS view with the active Pixel Runner floppy disk and Boing spheres wallpaper"
                    fallbackTitle="PULSAR Explorer & Disks"
                    className="block h-auto w-full"
                  />
                </div>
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
                    IndexedDB · Mountable DH0: folder · .zip
                  </p>
                </div>
              </article>

              {/* 04. Wide Interactive Chassis Selector Card */}
              <article className="flex flex-col justify-between rounded-xl border border-white/12 bg-[#171c26] p-6 lg:col-span-7 lg:p-8">
                <div>
                  <h3 className="landing-display text-xl font-semibold text-[#f2f4f8]">
                    04. Six Hardware Chassis Themes and Wobbly Windows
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

        {/* Full Uncropped Ultrawide Desktop Showcase (Retro Beige '87) */}
        <section
          id="full-desktop"
          className="scroll-mt-16 border-t border-white/10 bg-[#0f1218]/65 py-20 lg:py-24"
        >
          <div className="mx-auto max-w-[1200px] px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="max-w-2xl">
                <h2 className="landing-display text-[clamp(1.75rem,3vw,2.35rem)] leading-[1.12] font-bold tracking-[-0.02em] text-[#f2f4f8]">
                  The complete desktop at a glance.
                </h2>
                <p className="mt-3 text-base leading-[1.65] text-[#a0acb8]">
                  Every window open together in Retro Beige &rsquo;87: live Stage, Explorer,
                  Preferences, Paint, Blocks, Notes, and the bottom hardware deck with Radio, FPS,
                  FDD, and HDD.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onLaunchOs({ theme: 'retro-beige' })}
                className="landing-transition inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 self-start whitespace-nowrap text-sm font-semibold text-[#93c5fd] underline-offset-4 transition-colors duration-150 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#60a5fa] sm:self-auto"
              >
                <span>Boot in Retro Beige &rsquo;87</span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>

            <figure className="mt-8">
              <div className="overflow-hidden rounded-xl border border-white/15 bg-[#171c26] shadow-2xl shadow-black/40">
                <MediaFrame
                  src={FULL_SCREENSHOT_SRC}
                  alt="Full uncropped ultrawide screenshot of PULSAR in Retro Beige '87 showing Stage, Explorer, Preferences, Paint, Blocks, Notes, Boing sphere wallpaper, and bottom taskbar"
                  fallbackTitle="PULSAR — Full Retro Beige '87 Desktop"
                  className="block h-auto w-full"
                />
              </div>
              <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#94a0b2]">
                <span>Full ultrawide capture (2900×1207) · Retro Beige &rsquo;87 chassis</span>
                <span>Uncropped live workstation workspace</span>
              </figcaption>
            </figure>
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
              <p className="mt-3 text-xs text-[#94a0b2]">
                Each tile stacks the master tone on top and its automatic 50% Extra-Halfbrite shadow
                underneath.
              </p>
            </div>
          </div>
        </section>

        {/* Virtual Hardware Specs & Real System Limits */}
        <section
          id="specs"
          className="scroll-mt-16 border-t border-white/10 bg-[#0f1218]/65 py-20 lg:py-24"
        >
          <div className="mx-auto max-w-[1200px] px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <p className="mb-3 text-sm font-medium text-[#93c5fd]">
                  Reference manual · Fixed virtual hardware
                </p>
                <h2 className="landing-display text-[clamp(1.75rem,3vw,2.35rem)] leading-[1.12] font-bold tracking-[-0.02em] text-[#f2f4f8]">
                  Hardware specs and real system limits.
                </h2>
                <p className="mt-3 text-base leading-[1.65] text-[#a0acb8]">
                  Intentional 16-bit constraints keep projects fast, portable, and readable—while
                  leaving enough headroom for full multi-level arcade games.
                </p>
              </div>
              <p className="landing-mono text-xs text-[#94a0b2]">
                1:1 parity between Stage &amp; Export
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-white/12 bg-[#171c26] px-6 py-2">
                <dl className="divide-y divide-white/10">
                  <div className="grid grid-cols-1 gap-1.5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4">
                    <dt className="text-sm font-semibold text-[#f2f4f8] sm:col-span-4">
                      Video output
                    </dt>
                    <dd className="text-sm leading-relaxed text-[#a0acb8] sm:col-span-8">
                      <span className="landing-mono text-[#f2f4f8]">160×120 – 640×360 px</span> at{' '}
                      <span className="landing-mono text-[#f2f4f8]">60 Hz</span> (default 480×270)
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
                      (sprites, tiles, audio, backdrops)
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
                      (4096×2048 px), <span className="landing-mono text-[#f2f4f8]">2 layers</span>{' '}
                      (BG + FG), 128 animated tiles/map
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4">
                    <dt className="text-sm font-semibold text-[#f2f4f8] sm:col-span-4">
                      Physics &amp; actors
                    </dt>
                    <dd className="text-sm leading-relaxed text-[#a0acb8] sm:col-span-8">
                      <span className="landing-mono text-[#f2f4f8]">512 objects</span> per scene,
                      moving platforms, and 6 tile zones incl. 45° slopes
                    </dd>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4">
                    <dt className="text-sm font-semibold text-[#f2f4f8] sm:col-span-4">
                      Logic &amp; controls
                    </dt>
                    <dd className="text-sm leading-relaxed text-[#a0acb8] sm:col-span-8">
                      Visual blocks (<span className="landing-mono text-[#f2f4f8]">512 KB</span>{' '}
                      per scene), keyboard, mouse, USB &amp; Bluetooth gamepads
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
                      HTML, offline PWA &amp; .zip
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
          className="scroll-mt-16 border-t border-white/10 bg-[#131720]/62 py-20 lg:py-24"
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
                      Back up your full workspace as readable .json or structured .zip files and
                      share them via the GitHub-powered Cartridge Store.
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl border border-white/12 bg-[#171c26] p-7 lg:col-span-5 lg:p-8">
                <div className="mb-4 flex items-center gap-3">
                  <PulsarLogo size={46} pulse="idle" />
                  <h3 className="landing-display text-2xl font-bold text-[#f2f4f8]">
                    Ready to boot PULSAR?
                  </h3>
                </div>
                <p className="mt-3 text-sm leading-[1.65] text-[#a0acb8]">
                  Jump straight into the desktop workspace with your chosen shell, or boot the
                  playable run-&amp;-gun demo featuring plasma shots, lightning beam, enemies, a
                  boss arena, and modular Controls, Enemies, and HUD script tabs.
                </p>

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
                    onClick={() => onLaunchOs({ theme: selectedTheme, startDemo: true })}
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
            <span>640×360 EHB-64 Virtual Workstation</span>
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
              className="landing-transition inline-flex h-9 shrink-0 items-center justify-center rounded-md border border-[#3a4a66] bg-[#141923] px-3 transition-colors duration-150 hover:border-[#6078a0] hover:bg-[#1b2230] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#60a5fa]"
            >
              <img
                src="/assets/aistudio/SynLabsLogo_abed967b_abed967b.png"
                alt="SynLabs"
                referrerPolicy="no-referrer"
                className="block h-3.5 w-auto select-none rounded-[2px]"
              />
            </a>
          </div>
        </div>
      </footer>
      <OfflineIndicator />
    </div>
  );
}
