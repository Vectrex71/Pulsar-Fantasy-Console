import type { CraftTheme } from '../types/craft';

export interface AppColorIdentity {
  /** Signature color strip used on desktop icons and inactive window accents */
  strip: string;
  /** Optional subtle divider line beneath light strips (e.g. Cream Highlight) */
  stripDivider?: string;
  /** Active focused window titlebar gradient */
  titlebarGradient: string;
  /** Active focused window titlebar bottom border */
  titlebarBorder: string;
  /** True when the titlebar background is light and requires dark ink + dark buttons */
  isLightTitlebar: boolean;
  /** Color used for the small active indicator pill in the Taskbar */
  taskbarIndicator: string;
  /** Whether this app uses a dedicated color identity (vs. default OS titanium slate) */
  hasCustomIdentity: boolean;
}

const DEFAULT_OS_IDENTITY: AppColorIdentity = {
  strip: '#3B4A60',
  titlebarGradient: 'linear-gradient(180deg, #435166 0%, #344052 100%)',
  titlebarBorder: 'rgba(20, 28, 40, 0.45)',
  isLightTitlebar: false,
  taskbarIndicator: 'var(--craft-titlebar-active)',
  hasCustomIdentity: false,
};

/**
 * Shared color identity registry for PULSAR apps.
 * Synchronizes desktop icons, small app icons, window titlebars, and taskbar indicators.
 */
function getHybridPastelIdentity(
  appId: string,
  theme: 'hybrid-dark' | 'hybrid-cream' | 'hybrid-sage'
): AppColorIdentity {
  const isCream = theme === 'hybrid-cream';
  const isSage = theme === 'hybrid-sage';
  const make = (hex: string, indicator?: string): AppColorIdentity => ({
    strip: hex,
    stripDivider: 'rgba(20, 20, 18, 0.32)',
    titlebarGradient: hex,
    titlebarBorder: 'rgba(20, 20, 18, 0.45)',
    isLightTitlebar: true,
    taskbarIndicator: indicator ?? hex,
    hasCustomIdentity: true,
  });

  if (isSage) {
    switch (appId) {
      case 'craft-system':
        return make('#B7E4A8');
      case 'craft-drive':
        return make('#A3DFB3');
      case 'craft-project':
        return make('#B4C0F5');
      case 'craft-stage':
        return make('#8AD8CE');
      case 'craft-map':
        return make('#E9C48A');
      case 'craft-paint':
        return make('#F0A39A');
      case 'craft-hitbox':
        return make('#8CE3EC');
      case 'craft-assets':
        return make('#9ED8F5');
      case 'craft-blocks':
        return make('#F2CA85');
      case 'craft-sound':
        return make('#9BE0B8');
      case 'craft-sfx':
        return make('#F5D78A');
      case 'craft-wave':
        return make('#9AD8F0');
      case 'craft-fonts':
        return make('#D1C4F5');
      case 'craft-text':
        return make('#C7D2FE');
      case 'craft-monitor':
        return make('#C2CFC2');
      case 'craft-store':
        return make('#F4E49E');
      case 'craft-publish':
        return make('#93C5FD');
      case 'craft-bbs':
        return make('#CDD3DA', '#9AA4B2');
      case 'craft-help':
        return make('#DFD3B9', '#B9A682');
      case 'desktop-prefs':
        return make('#D4DECF');
      default:
        return make('#B7E4A8');
    }
  }

  switch (appId) {
    case 'craft-system':
      return make(isCream ? '#F7D969' : '#E8C55A');
    case 'craft-drive':
      return make('#86EFAC');
    case 'craft-project':
      return make('#A5B4FC');
    case 'craft-stage':
      return make(isCream ? '#7CE0B8' : '#82B1FF');
    case 'craft-map':
      return make(isCream ? '#F6C978' : '#E5B263');
    case 'craft-paint':
      return make(isCream ? '#F48B80' : '#EE857C');
    case 'craft-hitbox':
      return make('#67E8F9');
    case 'craft-assets':
      return make('#7DD3FC');
    case 'craft-blocks':
      return make('#F6AD55');
    case 'craft-sound':
      return make('#7CE0B8');
    case 'craft-sfx':
      return make('#FCD34D');
    case 'craft-wave':
      return make('#7DD3FC');
    case 'craft-fonts':
      return make('#C4B5FD');
    case 'craft-text':
      return make('#D8B4FE');
    case 'craft-monitor':
      return make(isCream ? '#CBD5E1' : '#B8C4D4');
    case 'craft-store':
      return make('#FDE68A');
    case 'craft-publish':
      return make('#93C5FD');
    case 'craft-bbs':
      return make('#CDD3DA', '#9AA4B2');
    case 'craft-help':
      return make(isCream ? '#E6D9BE' : '#D8C8A8', '#B9A682');
    case 'desktop-prefs':
      return make(isCream ? '#E6DEC8' : '#D6CFC0');
    default:
      return make(isCream ? '#F7D969' : '#E8C55A');
  }
}

export function getAppColorIdentity(appId: string, theme?: CraftTheme): AppColorIdentity {
  if (theme === 'hybrid-dark' || theme === 'hybrid-cream' || theme === 'hybrid-sage') {
    return getHybridPastelIdentity(appId, theme);
  }
  switch (appId) {
    // DH0: Local Hard Disk — Hardware Emerald-Teal
    case 'craft-drive':
      return {
        strip: '#0F766E',
        titlebarGradient: 'linear-gradient(180deg, #158980 0%, #0D645D 100%)',
        titlebarBorder: 'rgba(8, 60, 56, 0.55)',
        isLightTitlebar: false,
        taskbarIndicator: '#0F766E',
        hasCustomIdentity: true,
      };

    // Project Properties — Indigo Slate
    case 'craft-project':
      return {
        strip: '#4F46E5',
        titlebarGradient: 'linear-gradient(180deg, #5650DF 0%, #3F38B8 100%)',
        titlebarBorder: 'rgba(38, 32, 118, 0.55)',
        isLightTitlebar: false,
        taskbarIndicator: '#4F46E5',
        hasCustomIdentity: true,
      };

    // Stage — Studio Blue
    case 'craft-stage':
      return {
        strip: '#0B6AA2',
        titlebarGradient: 'linear-gradient(180deg, #1676B0 0%, #0C5888 100%)',
        titlebarBorder: 'rgba(8, 52, 82, 0.55)',
        isLightTitlebar: false,
        taskbarIndicator: '#0B6AA2',
        hasCustomIdentity: true,
      };

    // Map — Cartography Amber
    case 'craft-map':
      return {
        strip: '#B45309',
        titlebarGradient: 'linear-gradient(180deg, #C96A14 0%, #92400E 100%)',
        titlebarBorder: 'rgba(92, 40, 8, 0.55)',
        isLightTitlebar: false,
        taskbarIndicator: '#B45309',
        hasCustomIdentity: true,
      };

    // Paint — Boing Red
    case 'craft-paint':
      return {
        strip: '#C8374B',
        titlebarGradient: 'linear-gradient(180deg, #C83C50 0%, #A1293B 100%)',
        titlebarBorder: 'rgba(108, 22, 36, 0.55)',
        isLightTitlebar: false,
        taskbarIndicator: '#C8374B',
        hasCustomIdentity: true,
      };

    // Assets — Studio Teal
    case 'craft-assets':
      return {
        strip: '#0D7C8C',
        titlebarGradient: 'linear-gradient(180deg, #138B9C 0%, #0B6573 100%)',
        titlebarBorder: 'rgba(7, 68, 78, 0.55)',
        isLightTitlebar: false,
        taskbarIndicator: '#0D7C8C',
        hasCustomIdentity: true,
      };

    // Blocks — Tangerine Orange
    case 'craft-blocks':
      return {
        strip: '#C97316',
        titlebarGradient: 'linear-gradient(180deg, #D17B1D 0%, #A95B0E 100%)',
        titlebarBorder: 'rgba(104, 52, 8, 0.55)',
        isLightTitlebar: false,
        taskbarIndicator: '#C97316',
        hasCustomIdentity: true,
      };

    // Music — Emerald Green
    case 'craft-sound':
      return {
        strip: '#0E8A63',
        titlebarGradient: 'linear-gradient(180deg, #14936A 0%, #0B6F4F 100%)',
        titlebarBorder: 'rgba(6, 70, 50, 0.55)',
        isLightTitlebar: false,
        taskbarIndicator: '#0E8A63',
        hasCustomIdentity: true,
      };

    // SFX Generator — Amber Spark
    case 'craft-sfx':
      return {
        strip: '#D97706',
        titlebarGradient: 'linear-gradient(180deg, #E58A19 0%, #B45309 100%)',
        titlebarBorder: 'rgba(110, 50, 6, 0.55)',
        isLightTitlebar: false,
        taskbarIndicator: '#D97706',
        hasCustomIdentity: true,
      };

    // Hitbox Editor — Laser Cyan (#06B6D4)
    case 'craft-hitbox':
      return {
        strip: '#06B6D4',
        titlebarGradient: 'linear-gradient(180deg, #0891B2 0%, #0E7490 100%)',
        titlebarBorder: 'rgba(12, 74, 110, 0.58)',
        isLightTitlebar: false,
        taskbarIndicator: '#06B6D4',
        hasCustomIdentity: true,
      };

    // Wave Editor — Cyan Scope
    case 'craft-wave':
      return {
        strip: '#0284C7',
        titlebarGradient: 'linear-gradient(180deg, #0E96DC 0%, #0369A1 100%)',
        titlebarBorder: 'rgba(6, 56, 92, 0.55)',
        isLightTitlebar: false,
        taskbarIndicator: '#0284C7',
        hasCustomIdentity: true,
      };

    // Fonts — Magenta Spark (#DD44AA)
    case 'craft-fonts':
      return {
        strip: '#DD44AA',
        titlebarGradient: 'linear-gradient(180deg, #D948A8 0%, #AE2E83 100%)',
        titlebarBorder: 'rgba(112, 20, 82, 0.55)',
        isLightTitlebar: false,
        taskbarIndicator: '#DD44AA',
        hasCustomIdentity: true,
      };

    // Notes / Text Editor — Studio Violet (#7C3AED)
    case 'craft-text':
      return {
        strip: '#7C3AED',
        titlebarGradient: 'linear-gradient(180deg, #8B5CF6 0%, #6D28D9 100%)',
        titlebarBorder: 'rgba(67, 24, 148, 0.55)',
        isLightTitlebar: false,
        taskbarIndicator: '#7C3AED',
        hasCustomIdentity: true,
      };

    // Monitor — Void Black
    case 'craft-monitor':
      return {
        strip: '#151B26',
        titlebarGradient: 'linear-gradient(180deg, #232B3A 0%, #121721 100%)',
        titlebarBorder: 'rgba(8, 12, 18, 0.72)',
        isLightTitlebar: false,
        taskbarIndicator: '#151B26',
        hasCustomIdentity: true,
      };

    // Store — Cream Highlight (#FFEEBB)
    case 'craft-store':
      return {
        strip: '#FFEEBB',
        stripDivider: '#C7A65B',
        titlebarGradient: 'linear-gradient(180deg, #FFF3CA 0%, #F2DD9E 100%)',
        titlebarBorder: 'rgba(156, 124, 52, 0.45)',
        isLightTitlebar: true,
        taskbarIndicator: '#E6C45A',
        hasCustomIdentity: true,
      };

    // Publish — Upload Sky Blue
    case 'craft-publish':
      return {
        strip: '#0284C7',
        titlebarGradient: 'linear-gradient(180deg, #0EA5E9 0%, #0369A1 100%)',
        titlebarBorder: 'rgba(12, 74, 110, 0.55)',
        isLightTitlebar: false,
        taskbarIndicator: '#0EA5E9',
        hasCustomIdentity: true,
      };

    // BBS — Cool Light Grey (unique unused titlebar color shared with inner modals)
    case 'craft-bbs':
      return {
        strip: '#C2C8D0',
        stripDivider: '#8D96A3',
        titlebarGradient: 'linear-gradient(180deg, #CFD5DC 0%, #B2BAC4 100%)',
        titlebarBorder: 'rgba(62, 70, 82, 0.45)',
        isLightTitlebar: true,
        taskbarIndicator: '#9AA4B2',
        hasCustomIdentity: true,
      };

    // Help Manual — Vintage Reference Manual Beige
    case 'craft-help':
      return {
        strip: '#D8C8A8',
        stripDivider: '#9C8A68',
        titlebarGradient: 'linear-gradient(180deg, #E5D7BA 0%, #CBB792 100%)',
        titlebarBorder: 'rgba(116, 98, 66, 0.55)',
        isLightTitlebar: true,
        taskbarIndicator: '#C8B28B',
        hasCustomIdentity: true,
      };

    default:
      return DEFAULT_OS_IDENTITY;
  }
}
