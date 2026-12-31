import { useMemo, useRef } from 'react';
import { Download, FolderOpen, HardDrive, Image as ImageIcon, MonitorPlay, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import type { LocalDriveState } from '../../lib/localDriveSync';
import { renderSpriteAssetCoverUrl } from '../../lib/diskCoverPreview';
import { MAX_WALLPAPER_IMAGE_DATA_URL_LEN, sanitizeWallpaperImageUrl } from '../../lib/projectAssets';
import { SYSTEM_ASSETS_WALLPAPER_ID } from '../../lib/systemAssets';
import {
  SCREENSAVER_MODE_OPTIONS,
  SCREENSAVER_TIMEOUT_OPTIONS,
  type ScreensaverMode,
  type ScreensaverTimeoutSec,
} from '../os/RetroScreensaver';
import {
  DEFAULT_WALLPAPER_PIXEL_WIDTH,
  MAX_WALLPAPER_PIXEL_WIDTH,
  MIN_WALLPAPER_PIXEL_WIDTH,
  usePixelatedWallpaperUrl,
} from '../os/usePixelatedWallpaper';
import {
  THEME_OPTIONS,
  WALLPAPER_OPTIONS,
  type CraftTheme,
  type DesktopProfileState,
  type LibraryAsset,
  type ParallaxStarDirection,
  type ProjectAsset,
  type WallpaperId,
} from '../../types/craft';

interface DesktopPrefsAppProps {
  profile: DesktopProfileState;
  localDriveState: LocalDriveState;
  syncStatus: 'local' | 'syncing' | 'synced' | 'error';
  onChangeTheme: (theme: CraftTheme) => void;
  onChangeWallpaper: (wallpaper: WallpaperId) => void;
  onUpdateCustomWallpaper?: (patch: {
    url?: string | null;
    fit?: 'cover' | 'contain' | 'tile';
    pixelated?: boolean;
    pixelWidth?: number;
    activate?: boolean;
  }) => void;
  libraryAssets?: LibraryAsset[];
  onSaveAssetToLibrary?: (
    asset: Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string; folderId?: string }
  ) => LibraryAsset | null;
  onNotify?: (msg: string) => void;
  onToggleGridSnap: () => void;
  onToggleConfirmAssetOverwrite?: () => void;
  onChangeUiFont?: (font: 'crisp' | 'tech' | 'pixel') => void;
  starsEnabled: boolean;
  onToggleStars: () => void;
  parallaxDirection: ParallaxStarDirection;
  onChangeParallaxDirection: (dir: ParallaxStarDirection) => void;
  audioReactiveBg: boolean;
  onToggleAudioReactiveBg: () => void;
  crtEnabled: boolean;
  onToggleCrt: () => void;
  wobblyWindows: boolean;
  onToggleWobblyWindows: () => void;
  windowDodge: boolean;
  onToggleWindowDodge: () => void;
  screensaverEnabled: boolean;
  onToggleScreensaver: () => void;
  screensaverTimeoutSec: ScreensaverTimeoutSec;
  onChangeScreensaverTimeout: (sec: ScreensaverTimeoutSec) => void;
  screensaverMode: ScreensaverMode;
  onChangeScreensaverMode: (mode: ScreensaverMode) => void;
  onPreviewScreensaver: () => void;
  isRadioPlaying: boolean;
  onResetLayout: () => void;
  onClearLocalCache: () => void;
  onOpenDriveManager: () => void;
  onMountLocalDrive: () => void;
  onExportWorkspaceZip: () => void;
}

export function DesktopPrefsApp({
  profile,
  localDriveState,
  syncStatus,
  onChangeTheme,
  onChangeWallpaper,
  onUpdateCustomWallpaper,
  libraryAssets,
  onSaveAssetToLibrary,
  onNotify,
  onToggleGridSnap,
  onToggleConfirmAssetOverwrite,
  onChangeUiFont,
  starsEnabled,
  onToggleStars,
  parallaxDirection,
  onChangeParallaxDirection,
  audioReactiveBg,
  onToggleAudioReactiveBg,
  crtEnabled,
  onToggleCrt,
  wobblyWindows,
  onToggleWobblyWindows,
  windowDodge,
  onToggleWindowDodge,
  screensaverEnabled,
  onToggleScreensaver,
  screensaverTimeoutSec,
  onChangeScreensaverTimeout,
  screensaverMode,
  onChangeScreensaverMode,
  onPreviewScreensaver,
  isRadioPlaying,
  onResetLayout,
  onClearLocalCache,
  onOpenDriveManager,
  onMountLocalDrive,
  onExportWorkspaceZip,
}: DesktopPrefsAppProps) {
  const starFieldActive = starsEnabled || profile.wallpaper === 'parallax-stars';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const customFit = profile.customWallpaperFit ?? 'cover';
  const customPixelated = Boolean(profile.customWallpaperPixelated);
  const customPixelWidth = profile.customWallpaperPixelWidth ?? DEFAULT_WALLPAPER_PIXEL_WIDTH;
  const previewWallpaperUrl = usePixelatedWallpaperUrl(
    profile.customWallpaperUrl,
    customPixelated,
    customPixelWidth
  );

  const wallpaperFolderAssets = useMemo(() => {
    if (!libraryAssets) return [];
    return libraryAssets
      .filter(
        (a) =>
          a.folderId === SYSTEM_ASSETS_WALLPAPER_ID &&
          (Boolean(a.imageDataUrl) ||
            ((a.kind === 'backdrop' || a.kind === 'sprite' || a.kind === 'tile') &&
              Boolean(a.layers && a.layers.length > 0)))
      )
      .map((asset) => ({
        asset,
        thumbUrl: renderSpriteAssetCoverUrl(asset, 160),
      }))
      .filter((entry): entry is { asset: LibraryAsset; thumbUrl: string } => Boolean(entry.thumbUrl));
  }, [libraryAssets]);

  const handleUploadWallpaperFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      onNotify?.('Unsupported image format. Use PNG, JPG, WebP, or GIF.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      const safeUrl = sanitizeWallpaperImageUrl(rawUrl);
      if (!safeUrl) {
        onNotify?.(
          rawUrl.length > MAX_WALLPAPER_IMAGE_DATA_URL_LEN
            ? 'Image is too large (max ~1.8 MB).'
            : 'Could not read image data.'
        );
        return;
      }
      onUpdateCustomWallpaper?.({ url: safeUrl, activate: true });
      const cleanName = file.name.replace(/\.[^.]+$/, '').trim().slice(0, 42) || 'Custom Wallpaper';
      onSaveAssetToLibrary?.({
        kind: 'backdrop',
        name: cleanName,
        folderId: SYSTEM_ASSETS_WALLPAPER_ID,
        imageDataUrl: safeUrl,
      });
      onNotify?.(`Wallpaper "${cleanName}" applied & saved to ASSETS > Wallpaper.`);
    };
    reader.onerror = () => {
      onNotify?.('Failed to read wallpaper file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSelectLibraryWallpaper = (asset: LibraryAsset) => {
    const fullUrl = asset.imageDataUrl ?? renderSpriteAssetCoverUrl(asset, 0);
    if (!fullUrl) return;
    onUpdateCustomWallpaper?.({
      url: fullUrl,
      activate: true,
      ...(asset.layers && !asset.imageDataUrl ? { pixelated: true } : {}),
    });
  };

  return (
    <div className="mx-auto grid w-full max-w-[780px] grid-cols-[1.18fr_1fr] items-start gap-3.5">
      {/* Left Column: OS Theme & Wallpaper Presets */}
      <div className="flex flex-col gap-3">
        <section className="flex flex-col gap-2">
          <h3 className="font-pixel text-[11px] font-bold text-[var(--craft-text)]">OS Chassis Theme</h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {THEME_OPTIONS.map((themeOpt) => {
              const active = profile.theme === themeOpt.id;
              return (
                <button
                  key={themeOpt.id}
                  type="button"
                  onClick={() => onChangeTheme(themeOpt.id)}
                  className={`${
                    active ? 'neu-btn-active' : 'neu-btn'
                  } flex flex-col gap-1.5 p-2 text-left cursor-pointer`}
                >
                  <div className="flex h-6 w-full overflow-hidden rounded-[4px] border border-[var(--craft-ink-border)]">
                    {themeOpt.swatches.map((hex, i) => (
                      <span
                        key={hex}
                        style={{ backgroundColor: hex, flex: i < 2 ? 1.35 : 0.65 }}
                        className="h-full"
                      />
                    ))}
                  </div>
                  <div className="min-w-0">
                    <span className="block truncate font-pixel text-[10px] font-bold text-[var(--craft-text)]">
                      {themeOpt.label}
                    </span>
                    <span className="block truncate font-mono-tech text-[9.5px] text-[var(--craft-text-muted)]">
                      {themeOpt.subtitle}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="font-pixel text-[11px] font-bold text-[var(--craft-text)]">Desktop Wallpaper</h3>
          <div className="grid grid-cols-2 gap-2">
            {WALLPAPER_OPTIONS.map((wp) => {
              const active = profile.wallpaper === wp.id;
              return (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => onChangeWallpaper(wp.id)}
                  className={`${
                    active ? 'neu-btn-active' : 'neu-btn'
                  } flex flex-col justify-between gap-1 p-1.5 text-left cursor-pointer`}
                >
                  <div
                    className={`wp-${wp.id} relative h-8 w-full overflow-hidden rounded-[4px] border border-[var(--craft-ink-border)]`}
                  >
                    {wp.id === 'retroarch-waves' && (
                      <svg viewBox="0 0 60 20" shapeRendering="crispEdges" preserveAspectRatio="none" aria-hidden="true" className="block h-full w-full">
                        <defs>
                          <pattern id="wp-wave-checker" width="2" height="2" patternUnits="userSpaceOnUse">
                            <rect width="2" height="2" fill="#0f1c33" />
                            <rect x="0" y="0" width="1" height="1" fill="#1e3557" />
                            <rect x="1" y="1" width="1" height="1" fill="#1e3557" />
                          </pattern>
                        </defs>
                        <rect width="60" height="20" fill="url(#wp-wave-checker)" />
                        <rect x="0" y="7" width="8" height="2" fill="rgba(0,0,0,0.45)" />
                        <rect x="8" y="6" width="12" height="2" fill="rgba(0,0,0,0.45)" />
                        <rect x="20" y="7" width="10" height="2" fill="rgba(0,0,0,0.45)" />
                        <rect x="30" y="9" width="14" height="2" fill="rgba(0,0,0,0.45)" />
                        <rect x="44" y="7" width="16" height="2" fill="rgba(0,0,0,0.45)" />
                        <rect x="0" y="10" width="60" height="10" fill="rgba(95, 119, 150, 0.72)" />
                        <rect x="0" y="9" width="8" height="1" fill="#7dd3fc" />
                        <rect x="8" y="8" width="12" height="1" fill="#7dd3fc" />
                        <rect x="20" y="9" width="10" height="1" fill="#7dd3fc" />
                        <rect x="30" y="11" width="14" height="1" fill="#7dd3fc" />
                        <rect x="44" y="9" width="16" height="1" fill="#7dd3fc" />
                        <rect x="0" y="12" width="10" height="2" fill="rgba(0,0,0,0.42)" />
                        <rect x="10" y="13" width="14" height="2" fill="rgba(0,0,0,0.42)" />
                        <rect x="24" y="11" width="16" height="2" fill="rgba(0,0,0,0.42)" />
                        <rect x="40" y="12" width="20" height="2" fill="rgba(0,0,0,0.42)" />
                        <rect x="0" y="14" width="60" height="6" fill="rgba(15, 28, 51, 0.78)" />
                        <rect x="0" y="14" width="10" height="1" fill="#e2e8f0" />
                        <rect x="10" y="15" width="14" height="1" fill="#e2e8f0" />
                        <rect x="24" y="13" width="16" height="1" fill="#e2e8f0" />
                        <rect x="40" y="14" width="20" height="1" fill="#e2e8f0" />
                      </svg>
                    )}
                    {wp.id === 'parallax-stars' && (
                      <svg viewBox="0 0 60 20" shapeRendering="crispEdges" preserveAspectRatio="none" aria-hidden="true" className="block h-full w-full">
                        <rect x="6" y="4" width="2" height="2" fill="#e2ecf8" />
                        <rect x="14" y="13" width="1" height="1" fill="#93c5fd" />
                        <rect x="22" y="6" width="2" height="2" fill="#fde68a" />
                        <rect x="30" y="15" width="1" height="1" fill="#e2ecf8" />
                        <rect x="38" y="4" width="2" height="2" fill="#a5f3fc" />
                        <rect x="46" y="10" width="2" height="2" fill="#ffffff" />
                        <rect x="54" y="6" width="1" height="1" fill="#93c5fd" />
                      </svg>
                    )}
                    {wp.id === 'pulsar-horizon' && (
                      <svg viewBox="0 0 60 20" shapeRendering="crispEdges" preserveAspectRatio="none" aria-hidden="true" className="block h-full w-full">
                        <line x1="15" y1="11" x2="45" y2="1" stroke="#38bdf8" strokeWidth="2.2" opacity="0.55" />
                        <line x1="18" y1="10" x2="42" y2="2" stroke="#ffffff" strokeWidth="0.9" opacity="0.9" />
                        <circle cx="30" cy="6" r="5.2" fill="#38bdf8" opacity="0.32" />
                        <circle cx="30" cy="6" r="3.8" fill="#7dd3fc" />
                        <circle cx="30" cy="6" r="2" fill="#ffffff" />
                        <rect x="0" y="11" width="60" height="1" fill="#ffffff" />
                        <rect x="0" y="14" width="60" height="1" fill="#e2e8f0" opacity="0.65" />
                        <rect x="0" y="17" width="60" height="1" fill="#ffffff" opacity="0.85" />
                        <line x1="30" y1="12" x2="30" y2="20" stroke="#ffffff" strokeWidth="1" opacity="0.8" />
                        <line x1="22" y1="12" x2="10" y2="20" stroke="#e2e8f0" strokeWidth="0.8" opacity="0.65" />
                        <line x1="38" y1="12" x2="50" y2="20" stroke="#e2e8f0" strokeWidth="0.8" opacity="0.65" />
                      </svg>
                    )}
                    {wp.id === 'synthwave-horizon' && (
                      <svg viewBox="0 0 60 20" shapeRendering="crispEdges" preserveAspectRatio="none" aria-hidden="true" className="block h-full w-full">
                        <rect x="25" y="3" width="10" height="2" fill="#fde047" />
                        <rect x="23" y="5" width="14" height="2" fill="#fb923c" />
                        <rect x="23" y="8" width="14" height="2" fill="#f43f5e" />
                        <rect x="0" y="11" width="60" height="1" fill="#f43f5e" />
                        <rect x="0" y="14" width="60" height="1" fill="#38bdf8" opacity="0.65" />
                        <rect x="0" y="17" width="60" height="1" fill="#38bdf8" opacity="0.8" />
                        <rect x="29" y="12" width="2" height="8" fill="#38bdf8" opacity="0.7" />
                        <rect x="18" y="12" width="1" height="8" fill="#38bdf8" opacity="0.55" />
                        <rect x="41" y="12" width="1" height="8" fill="#38bdf8" opacity="0.55" />
                      </svg>
                    )}
                    {wp.id === 'color-orbs' && (
                      <svg viewBox="0 0 60 20" shapeRendering="crispEdges" preserveAspectRatio="none" aria-hidden="true" className="block h-full w-full">
                        <rect width="60" height="20" fill="#050811" />
                        <g stroke="#334155" strokeWidth="0.6" opacity="0.28">
                          <path d="M4 0V20M16 0V20M28 0V20M40 0V20M52 0V20M0 3H60M0 15H60" />
                        </g>
                        <g stroke="#38bdf8" strokeWidth="0.7" opacity="0.45">
                          <path d="M8 0V20M20 0V20M32 0V20M44 0V20M56 0V20M0 5H60M0 17H60" />
                        </g>
                        <g stroke="#bae6fd" strokeWidth="0.8" opacity="0.72">
                          <path d="M11 0V20M23 0V20M35 0V20M47 0V20M0 7H60M0 19H60" />
                        </g>
                        <g stroke="#f8fafc" strokeWidth="0.9" opacity="0.95">
                          <path d="M14 0V20M26 0V20M38 0V20M50 0V20M0 9H60" />
                        </g>
                      </svg>
                    )}
                    {wp.id === 'hex-circuit' && (
                      <svg viewBox="0 0 60 20" shapeRendering="crispEdges" preserveAspectRatio="none" aria-hidden="true" className="block h-full w-full">
                        <rect x="0" y="6" width="18" height="1" fill="#38bdf8" opacity="0.6" />
                        <rect x="18" y="6" width="1" height="6" fill="#38bdf8" opacity="0.6" />
                        <rect x="18" y="12" width="24" height="1" fill="#38bdf8" opacity="0.6" />
                        <rect x="10" y="16" width="24" height="1" fill="#34d399" opacity="0.6" />
                        <rect x="34" y="8" width="1" height="9" fill="#34d399" opacity="0.6" />
                        <rect x="34" y="8" width="26" height="1" fill="#34d399" opacity="0.6" />
                        <rect x="16" y="4" width="4" height="4" fill="#38bdf8" />
                        <rect x="40" y="10" width="4" height="4" fill="#34d399" />
                        <rect x="46" y="7" width="6" height="2" fill="#ffffff" />
                      </svg>
                    )}
                    {wp.id === 'warp-cubes' && (
                      <svg viewBox="0 0 60 20" shapeRendering="crispEdges" preserveAspectRatio="none" aria-hidden="true" className="block h-full w-full">
                        <rect x="8" y="5" width="9" height="9" fill="none" stroke="#38bdf8" strokeWidth="1" />
                        <rect x="12" y="7" width="9" height="9" fill="none" stroke="#818cf8" strokeWidth="1" />
                        <rect x="34" y="4" width="2" height="2" fill="#2dd4bf" />
                        <rect x="32" y="6" width="2" height="4" fill="#2dd4bf" />
                        <rect x="36" y="6" width="2" height="4" fill="#2dd4bf" />
                        <rect x="30" y="10" width="2" height="2" fill="#2dd4bf" />
                        <rect x="38" y="10" width="2" height="2" fill="#2dd4bf" />
                        <rect x="32" y="12" width="2" height="3" fill="#2dd4bf" />
                        <rect x="36" y="12" width="2" height="3" fill="#2dd4bf" />
                        <rect x="34" y="15" width="2" height="2" fill="#2dd4bf" />
                        <rect x="47" y="6" width="7" height="7" fill="none" stroke="#f472b6" strokeWidth="1" />
                      </svg>
                    )}
                    {wp.id === 'dither-clouds' && (
                      <svg viewBox="0 0 60 20" shapeRendering="crispEdges" preserveAspectRatio="none" aria-hidden="true" className="block h-full w-full">
                        <rect width="60" height="20" fill="#1e293b" />
                        <rect y="12" width="60" height="8" fill="#334155" />
                        <circle cx="30" cy="12" r="4" fill="#bae6fd" opacity="0.65" />
                        <rect x="6" y="5" width="16" height="3" fill="#e2e8f0" opacity="0.65" />
                        <rect x="9" y="4" width="10" height="1" fill="#f8fafc" opacity="0.7" />
                        <rect x="36" y="7" width="18" height="3" fill="#cbd5e1" opacity="0.55" />
                        <rect x="40" y="6" width="10" height="1" fill="#e2e8f0" opacity="0.65" />
                      </svg>
                    )}
                    {wp.id === 'matrix-rain' && (
                      <svg viewBox="0 0 60 20" shapeRendering="crispEdges" preserveAspectRatio="none" aria-hidden="true" className="block h-full w-full">
                        <rect width="60" height="20" fill="#06130d" />
                        <rect x="6" y="2" width="2" height="8" fill="#34d399" opacity="0.4" />
                        <rect x="6" y="10" width="2" height="2" fill="#ecfdf5" />
                        <rect x="16" y="0" width="2" height="12" fill="#34d399" opacity="0.55" />
                        <rect x="16" y="12" width="2" height="2" fill="#ecfdf5" />
                        <rect x="27" y="4" width="2" height="9" fill="#34d399" opacity="0.48" />
                        <rect x="27" y="13" width="2" height="2" fill="#ecfdf5" />
                        <rect x="39" y="1" width="2" height="6" fill="#34d399" opacity="0.45" />
                        <rect x="39" y="7" width="2" height="2" fill="#ecfdf5" />
                        <rect x="50" y="5" width="2" height="10" fill="#34d399" opacity="0.5" />
                        <rect x="50" y="15" width="2" height="2" fill="#ecfdf5" />
                      </svg>
                    )}
                    {wp.id === 'orbit-rings' && (
                      <svg viewBox="0 0 60 20" shapeRendering="crispEdges" preserveAspectRatio="none" aria-hidden="true" className="block h-full w-full">
                        <rect width="60" height="20" fill="#0b1020" />
                        <ellipse cx="30" cy="10" rx="22" ry="6" fill="none" stroke="#38bdf8" strokeWidth="0.9" opacity="0.65" transform="rotate(-10 30 10)" />
                        <ellipse cx="30" cy="10" rx="14" ry="4" fill="none" stroke="#bae6fd" strokeWidth="0.8" opacity="0.8" transform="rotate(-10 30 10)" />
                        <circle cx="30" cy="10" r="4.5" fill="#1d4ed8" />
                        <circle cx="29" cy="8.5" r="2" fill="#60a5fa" opacity="0.7" />
                        <rect x="49" y="6" width="2" height="2" fill="#f8fafc" />
                        <rect x="14" y="12" width="2" height="2" fill="#7dd3fc" />
                      </svg>
                    )}
                    {wp.id === 'radar-sweep' && (
                      <svg viewBox="0 0 60 20" shapeRendering="crispEdges" preserveAspectRatio="none" aria-hidden="true" className="block h-full w-full">
                        <rect width="60" height="20" fill="#061310" />
                        <circle cx="30" cy="10" r="8" fill="none" stroke="#34d399" strokeWidth="0.8" opacity="0.45" />
                        <circle cx="30" cy="10" r="4.5" fill="none" stroke="#34d399" strokeWidth="0.7" opacity="0.3" />
                        <line x1="22" y1="10" x2="38" y2="10" stroke="#34d399" strokeWidth="0.6" opacity="0.25" />
                        <line x1="30" y1="2" x2="30" y2="18" stroke="#34d399" strokeWidth="0.6" opacity="0.25" />
                        <line x1="30" y1="10" x2="36" y2="5" stroke="#ecfdf5" strokeWidth="1" />
                        <rect x="34" y="6" width="2" height="2" fill="#34d399" />
                      </svg>
                    )}
                    {wp.id === 'custom-image' && (
                      profile.customWallpaperUrl ? (
                        <img
                          src={previewWallpaperUrl ?? profile.customWallpaperUrl}
                          alt=""
                          className="h-full w-full object-cover"
                          style={{ imageRendering: customPixelated ? 'pixelated' : 'auto' }}
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center gap-1 text-[var(--craft-text-muted)]">
                          <ImageIcon size={12} />
                          <span className="font-mono-tech text-[8.5px] font-bold">Upload</span>
                        </div>
                      )
                    )}
                  </div>
                  <span className="truncate font-mono-tech text-[10px] font-bold text-[var(--craft-text)]">
                    {wp.label}
                  </span>
                </button>
              );
            })}
          </div>

          {profile.wallpaper === 'custom-image' && (
            <div className="neu-inset-sm space-y-2 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-pixel text-[9.5px] font-bold text-[var(--craft-text)]">
                  Custom Wallpaper
                </span>
                <div className="flex items-center gap-1">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleUploadWallpaperFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="neu-btn flex items-center gap-1 px-2 py-0.5 font-mono-tech text-[9.5px] font-bold text-[var(--craft-accent-ink)] cursor-pointer"
                  >
                    <Upload size={10} />
                    <span>Upload Image</span>
                  </button>
                  {profile.customWallpaperUrl && (
                    <button
                      type="button"
                      onClick={() => onUpdateCustomWallpaper?.({ url: null })}
                      title="Clear custom wallpaper"
                      className="neu-btn flex items-center justify-center p-1 text-[var(--craft-text-muted)] hover:text-[var(--craft-danger)] cursor-pointer"
                    >
                      <X size={10} />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex items-center gap-1">
                  {(['cover', 'contain', 'tile'] as const).map((fit) => (
                    <button
                      key={fit}
                      type="button"
                      onClick={() => onUpdateCustomWallpaper?.({ fit })}
                      className={`${
                        customFit === fit ? 'neu-btn-active' : 'neu-btn'
                      } px-2 py-0.5 font-mono-tech text-[9.5px] font-bold capitalize cursor-pointer`}
                    >
                      {fit}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateCustomWallpaper?.({ pixelated: !customPixelated })}
                  className={`${
                    customPixelated ? 'neu-btn-active' : 'neu-btn'
                  } ml-auto px-2 py-0.5 font-mono-tech text-[9.5px] font-bold cursor-pointer`}
                >
                  {customPixelated ? 'Pixelated' : 'Smooth'}
                </button>
              </div>

              {customPixelated && (
                <div className="space-y-1 pt-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="wallpaper-pixel-width"
                      className="font-mono-tech text-[9.5px] font-bold text-[var(--craft-text)]"
                    >
                      Pixel Width
                    </label>
                    <span className="font-tracker-mono text-[9.5px] tabular-nums text-[var(--craft-accent-ink)]">
                      {customPixelWidth} px
                    </span>
                  </div>
                  <input
                    id="wallpaper-pixel-width"
                    type="range"
                    min={MIN_WALLPAPER_PIXEL_WIDTH}
                    max={MAX_WALLPAPER_PIXEL_WIDTH}
                    step={40}
                    value={customPixelWidth}
                    onChange={(e) =>
                      onUpdateCustomWallpaper?.({ pixelWidth: Number(e.target.value) })
                    }
                    className="h-1.5 w-full cursor-pointer accent-[var(--craft-accent)]"
                  />
                  <div className="flex items-center justify-between font-mono-tech text-[8.5px] text-[var(--craft-text-muted)]">
                    <span>Blocky</span>
                    <span>Crisp</span>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <p className="font-mono-tech text-[9px] text-[var(--craft-text-muted)]">
                  From ASSETS &gt; Wallpaper
                </p>
                {wallpaperFolderAssets.length === 0 ? (
                  <p className="font-mono-tech text-[9px] text-[var(--craft-text-muted)] opacity-80">
                    Upload an image or save a Paint backdrop into Explorer &gt; SYSTEM &gt; ASSETS &gt; Wallpaper.
                  </p>
                ) : (
                  <div className="grid grid-cols-4 gap-1.5">
                    {wallpaperFolderAssets.map(({ asset, thumbUrl }) => {
                      const selected =
                        Boolean(profile.customWallpaperUrl) &&
                        (profile.customWallpaperUrl === asset.imageDataUrl ||
                          profile.customWallpaperUrl === thumbUrl);
                      return (
                        <button
                          key={asset.id}
                          type="button"
                          onClick={() => handleSelectLibraryWallpaper(asset)}
                          title={asset.name}
                          className={`${
                            selected ? 'neu-btn-active' : 'neu-btn'
                          } overflow-hidden p-0.5 cursor-pointer`}
                        >
                          <img
                            src={thumbUrl}
                            alt={asset.name}
                            className="h-7 w-full object-cover rounded-[2px]"
                            style={{ imageRendering: asset.layers ? 'pixelated' : 'auto' }}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Unified Wallpaper Effects, Workspace & Cloud Sync */}
      <div className="flex flex-col gap-3">
        <section className="neu-inset-sm space-y-2 p-3">
          <h3 className="font-pixel text-[11px] font-bold text-[var(--craft-text)]">Wallpaper Effects</h3>

          <div className="space-y-1.5">
            <label className="flex items-center gap-2 font-mono-tech text-[11px] text-[var(--craft-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={starFieldActive}
                onChange={onToggleStars}
                className="h-4 w-4 accent-[var(--craft-accent)]"
              />
              <span>Parallax starfield overlay</span>
            </label>

            {starFieldActive && (
              <div className="flex items-center gap-1.5 pl-6">
                <button
                  type="button"
                  onClick={() => onChangeParallaxDirection('horizontal')}
                  className={`${
                    parallaxDirection === 'horizontal' ? 'neu-btn-active' : 'neu-btn'
                  } flex-1 px-2 py-0.5 font-mono-tech text-[10px] font-bold whitespace-nowrap cursor-pointer`}
                >
                  Right → Left
                </button>
                <button
                  type="button"
                  onClick={() => onChangeParallaxDirection('warp')}
                  className={`${
                    parallaxDirection === 'warp' ? 'neu-btn-active' : 'neu-btn'
                  } flex-1 px-2 py-0.5 font-mono-tech text-[10px] font-bold whitespace-nowrap cursor-pointer`}
                >
                  Toward Viewer
                </button>
              </div>
            )}
          </div>

          <label className="flex items-start gap-2 font-mono-tech text-[11px] text-[var(--craft-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={audioReactiveBg}
              onChange={onToggleAudioReactiveBg}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--craft-accent)]"
            />
            <span className="leading-snug">
              Audio-reactive background &amp; effects
              <span className="block text-[9.5px] text-[var(--craft-text-muted)]">
                Reacts to Radio PARALAX {isRadioPlaying ? '· Live now' : '· Play Radio to activate'}
              </span>
            </span>
          </label>
        </section>

        <section className="neu-inset-sm space-y-2 p-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-pixel text-[11px] font-bold text-[var(--craft-text)]">Screensaver</h3>
            <button
              type="button"
              onClick={onPreviewScreensaver}
              className="neu-btn flex items-center gap-1 px-2 py-1 font-mono-tech text-[10px] font-semibold text-[var(--craft-accent-ink)] cursor-pointer whitespace-nowrap"
            >
              <MonitorPlay size={11} />
              <span>Preview</span>
            </button>
          </div>

          <label className="flex items-center gap-2 font-mono-tech text-[11px] text-[var(--craft-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={screensaverEnabled}
              onChange={onToggleScreensaver}
              className="h-4 w-4 accent-[var(--craft-accent)]"
            />
            <span>Enable retro screensaver when idle</span>
          </label>

          <div className="space-y-1.5 pt-0.5">
            <p className="font-mono-tech text-[10px] text-[var(--craft-text-muted)]">Idle delay</p>
            <div className="grid grid-cols-5 gap-1">
              {SCREENSAVER_TIMEOUT_OPTIONS.map((opt) => {
                const active = screensaverTimeoutSec === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={!screensaverEnabled}
                    onClick={() => onChangeScreensaverTimeout(opt.value)}
                    className={`${
                      active ? 'neu-btn-active' : 'neu-btn'
                    } px-0.5 py-1 font-tracker-mono text-[10.5px] font-bold tabular-nums whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="font-mono-tech text-[10px] text-[var(--craft-text-muted)]">Style</p>
            <div className="grid grid-cols-3 gap-1">
              {SCREENSAVER_MODE_OPTIONS.map((opt) => {
                const active = screensaverMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={!screensaverEnabled}
                    onClick={() => onChangeScreensaverMode(opt.value)}
                    className={`${
                      active ? 'neu-btn-active' : 'neu-btn'
                    } px-1 py-1 font-tracker-mono text-[10px] font-bold whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="neu-inset-sm space-y-2 p-3">
          <h3 className="font-pixel text-[11px] font-bold text-[var(--craft-text)]">Workspace &amp; Display</h3>
          <p className="font-tracker-mono text-[10.5px] text-[var(--craft-text-muted)]">
            Hardware Cap: 512×384 · 60Hz VBlank · 64 Colors · 4 Video Modes
          </p>
          <label className="flex items-center gap-2 font-mono-tech text-[11px] text-[var(--craft-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={profile.gridSnap}
              onChange={onToggleGridSnap}
              className="h-4 w-4 accent-[var(--craft-accent)]"
            />
            <span>Snap desktop shortcuts to tile grid</span>
          </label>
          {onChangeUiFont && (
            <div className="space-y-1.5 border-t border-[var(--craft-divider)] pt-2">
              <div className="font-mono-tech text-[11px] font-semibold text-[var(--craft-text)]">
                UI Font Style
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'crisp', label: 'Crisp Retro', sample: 'JetBrains Mono' },
                    { id: 'tech', label: 'Tech Retro', sample: 'Chakra Petch' },
                    { id: 'pixel', label: 'Classic Pixel', sample: 'Pixelify Sans' },
                  ] as const
                ).map((opt) => {
                  const active = (profile.uiFont ?? 'crisp') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeUiFont(opt.id)}
                      className={`px-2 py-1.5 text-left transition-colors cursor-pointer ${
                        active ? 'neu-btn-active' : 'neu-btn text-[var(--craft-text)]'
                      }`}
                    >
                      <span className="block font-pixel text-[9px] font-bold">
                        {opt.label}
                      </span>
                      <span className="block text-[9.5px] opacity-75">
                        {opt.sample}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="neu-inset-sm px-2.5 py-1.5 font-mono-tech text-[11px] text-[var(--craft-text)]">
                Free &amp; Open Source · 0123456789 · 6/8/9 · DH0:
              </div>
            </div>
          )}
          {onToggleConfirmAssetOverwrite && (
            <label className="flex items-start gap-2 font-mono-tech text-[11px] text-[var(--craft-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={profile.confirmAssetOverwrite !== false}
                onChange={onToggleConfirmAssetOverwrite}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--craft-accent)]"
              />
              <span className="leading-snug">
                Ask before overwriting same-name assets
                <span className="block text-[9.5px] text-[var(--craft-text-muted)]">
                  Confirm when saving or replacing an existing asset with the same name
                </span>
              </span>
            </label>
          )}
          <label className="flex items-start gap-2 font-mono-tech text-[11px] text-[var(--craft-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={crtEnabled}
              onChange={onToggleCrt}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--craft-accent)]"
            />
            <span className="leading-snug">
              CRT scanlines &amp; PVM phosphor mask
              <span className="block text-[9.5px] text-[var(--craft-text-muted)]">
                Global analog PVM scanlines across OS &amp; Stage monitor
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 font-mono-tech text-[11px] text-[var(--craft-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={wobblyWindows}
              onChange={onToggleWobblyWindows}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--craft-accent)]"
            />
            <span className="leading-snug">
              Wobbly windows while dragging
              <span className="block text-[9.5px] text-[var(--craft-text-muted)]">
                Springy Picotron-style window wobble on drag
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 font-mono-tech text-[11px] text-[var(--craft-text)] cursor-pointer">
            <input
              type="checkbox"
              checked={windowDodge}
              onChange={onToggleWindowDodge}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--craft-accent)]"
            />
            <span className="leading-snug">
              Compiz window dodge
              <span className="block text-[9.5px] text-[var(--craft-text-muted)]">
                Overlapping windows slide aside when bringing a window to front
              </span>
            </span>
          </label>

          <div className="flex items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={onResetLayout}
              className="neu-btn flex flex-1 items-center justify-center gap-1 py-1.5 font-mono-tech text-[11px] font-semibold cursor-pointer"
            >
              <RotateCcw size={12} />
              <span>Reset Layout</span>
            </button>
            <button
              type="button"
              onClick={onClearLocalCache}
              className="neu-btn flex flex-1 items-center justify-center gap-1 py-1.5 font-mono-tech text-[11px] font-semibold hover:text-[var(--craft-danger)] cursor-pointer"
            >
              <Trash2 size={12} />
              <span>Clear Cache</span>
            </button>
          </div>
        </section>

        {/* DH0: Local Storage & Backup */}
        <section className="neu-inset-sm space-y-2 p-3">
          <div className="flex items-center gap-2">
            <HardDrive
              size={15}
              className={
                localDriveState.status === 'connected'
                  ? 'text-[var(--craft-success)] shrink-0'
                  : 'text-[var(--craft-accent)] shrink-0'
              }
            />
            <div className="min-w-0">
              <p className="truncate font-pixel text-[10px] font-bold text-[var(--craft-text)]">
                DH0: Local Storage &amp; Backup
              </p>
              <p className="truncate font-mono-tech text-[10px] text-[var(--craft-text-muted)]">
                {localDriveState.status === 'connected'
                  ? `Mounted: ${localDriveState.folderName || 'DH0:'} · ${syncStatus === 'syncing' ? 'Syncing' : 'Synced'}`
                  : localDriveState.status === 'needs-permission'
                    ? `Reconnect folder: ${localDriveState.folderName || 'DH0:'}`
                    : 'Browser IndexedDB (Zero-Login Local)'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenDriveManager}
              className="neu-btn flex flex-1 items-center justify-center gap-1 py-1.5 font-mono-tech text-[11px] font-semibold cursor-pointer whitespace-nowrap"
            >
              <HardDrive size={12} />
              <span>DH0: Manager</span>
            </button>
            {localDriveState.capability === 'available' && (
              <button
                type="button"
                onClick={onMountLocalDrive}
                className="neu-btn flex flex-1 items-center justify-center gap-1 py-1.5 font-mono-tech text-[11px] font-semibold text-[var(--craft-accent)] cursor-pointer whitespace-nowrap"
              >
                <FolderOpen size={12} />
                <span>Mount Folder</span>
              </button>
            )}
            <button
              type="button"
              onClick={onExportWorkspaceZip}
              className="neu-btn flex flex-1 items-center justify-center gap-1 py-1.5 font-mono-tech text-[11px] font-semibold cursor-pointer whitespace-nowrap"
            >
              <Download size={12} />
              <span>Export .zip</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
