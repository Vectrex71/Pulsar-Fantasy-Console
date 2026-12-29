// Official PULSAR Fantasy Console Hardware Display Contract
// Every window runs strictly at integer 1× (640×360) or 2× (1280×720) — nothing in between or below.

export const CRAFT_SCREEN_W = 640;
export const CRAFT_SCREEN_H = 360;
export const CRAFT_ASPECT_RATIO = CRAFT_SCREEN_W / CRAFT_SCREEN_H; // 16 / 9
export const CRAFT_TITLEBAR_H = 36;
export const STAGE_BEZEL_BAR_H = 0;
export const CRAFT_BORDER_TOTAL = 4; // 2px border on each side of .neu-window
export const CRAFT_SCALE_PRESETS = [1, 2] as const;

export type CraftIntegerScale = 1 | 2;

export function windowSizeForScale(scale: CraftIntegerScale): {
  width: number;
  height: number;
} {
  return {
    width: CRAFT_SCREEN_W * scale + CRAFT_BORDER_TOTAL,
    height: CRAFT_SCREEN_H * scale + CRAFT_TITLEBAR_H + CRAFT_BORDER_TOTAL,
  };
}

export function windowSizeForStage(
  stageW: number,
  stageH: number,
  scale: number
): { width: number; height: number } {
  const s = Math.max(1, Math.round(scale));
  return {
    width: stageW * s + CRAFT_BORDER_TOTAL,
    height: stageH * s + CRAFT_TITLEBAR_H + STAGE_BEZEL_BAR_H + CRAFT_BORDER_TOTAL,
  };
}

export const STORE_DESKTOP_EDGE_GAP = 10;
export const OS_DESKTOP_EDGE_GAP = 10;

export interface OsWindowPreset {
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  maxMaximizeWidth?: number;
  maxMaximizeHeight?: number;
}

// Balanced 16-bit Paint studio frame: fits the full 64-color EHB palette, CYCLE button, and animation bar without scrolling
export const CRAFT_PAINT_MAX_W = 1040;
export const CRAFT_PAINT_MAX_H = 788;

export function paintStudioWindowSize(
  viewportW: number,
  desktopH: number
): { width: number; height: number } {
  return {
    width: Math.max(620, Math.min(CRAFT_PAINT_MAX_W, viewportW - OS_DESKTOP_EDGE_GAP * 2)),
    height: Math.max(540, Math.min(CRAFT_PAINT_MAX_H, desktopH - OS_DESKTOP_EDGE_GAP * 2)),
  };
}

const CRAFT_OS_APP_PRESETS: Record<string, OsWindowPreset> = {
  'craft-system': { width: 900, height: 540, minWidth: 560, minHeight: 380, maxMaximizeWidth: 1280 },
  'craft-drive': { width: 680, height: 510, minWidth: 520, minHeight: 380, maxMaximizeWidth: 900, maxMaximizeHeight: 660 },
  'craft-project': { width: 580, height: 450, minWidth: 500, minHeight: 400, maxMaximizeWidth: 900, maxMaximizeHeight: 660 },
  'craft-map': { width: 820, height: 604, minWidth: 560, minHeight: 400, maxMaximizeWidth: 1360, maxMaximizeHeight: 826 },
  'craft-paint': {
    width: CRAFT_PAINT_MAX_W,
    height: CRAFT_PAINT_MAX_H,
    minWidth: 620,
    minHeight: 540,
    maxMaximizeWidth: 1360,
    maxMaximizeHeight: 900,
  },
  'craft-assets': { width: 600, height: 420, minWidth: 480, minHeight: 340, maxMaximizeWidth: 1080, maxMaximizeHeight: 680 },
  'craft-blocks': { width: 760, height: 490, minWidth: 580, minHeight: 380, maxMaximizeWidth: 1360, maxMaximizeHeight: 820 },
  'craft-sound': {
    width: 980,
    height: 724,
    minWidth: 620,
    minHeight: 540,
    maxMaximizeWidth: 1360,
    maxMaximizeHeight: 826,
  },
  'craft-hitbox': { width: 740, height: 520, minWidth: 580, minHeight: 440, maxMaximizeWidth: 1080, maxMaximizeHeight: 740 },
  'craft-sfx': { width: 600, height: 568, minWidth: 500, minHeight: 500, maxMaximizeWidth: 840, maxMaximizeHeight: 700 },
  'craft-wave': { width: 640, height: 472, minWidth: 500, minHeight: 420, maxMaximizeWidth: 980, maxMaximizeHeight: 680 },
  'craft-fonts': { width: 780, height: 540, minWidth: 640, minHeight: 440, maxMaximizeWidth: 1060, maxMaximizeHeight: 740 },
  'craft-text': { width: 600, height: 430, minWidth: 440, minHeight: 320, maxMaximizeWidth: 1080, maxMaximizeHeight: 740 },
  'craft-monitor': { width: 560, height: 396, minWidth: 560, minHeight: 396, maxMaximizeWidth: 560, maxMaximizeHeight: 396 },
  'desktop-prefs': { width: 700, height: 644, minWidth: 660, minHeight: 500, maxMaximizeWidth: 800, maxMaximizeHeight: 740 },
  'craft-trash': { width: 520, height: 380, minWidth: 420, minHeight: 300, maxMaximizeWidth: 920, maxMaximizeHeight: 620 },
  'craft-bbs': { width: 920, height: 650, minWidth: 560, minHeight: 420, maxMaximizeWidth: 1280, maxMaximizeHeight: 860 },
  'craft-publish': { width: 700, height: 700, minWidth: 560, minHeight: 500, maxMaximizeWidth: 960, maxMaximizeHeight: 860 },
  'craft-help': { width: 920, height: 640, minWidth: 560, minHeight: 420, maxMaximizeWidth: 1280, maxMaximizeHeight: 860 },
};

export function getCraftAppWindowPreset(
  appId: string,
  viewportW: number,
  desktopH: number
): OsWindowPreset {
  const base = CRAFT_OS_APP_PRESETS[appId] ?? {
    width: 680,
    height: 440,
    minWidth: 480,
    minHeight: 320,
  };
  const maxW = Math.max(base.minWidth, viewportW - OS_DESKTOP_EDGE_GAP * 2);
  const maxH = Math.max(base.minHeight, desktopH - OS_DESKTOP_EDGE_GAP * 2);
  return {
    width: Math.min(base.width, maxW),
    height: Math.min(base.height, maxH),
    minWidth: base.minWidth,
    minHeight: base.minHeight,
    maxMaximizeWidth: base.maxMaximizeWidth,
    maxMaximizeHeight: base.maxMaximizeHeight,
  };
}

/**
 * Explicit OS Hub sizing exception for PULSAR Store:
 * - Normal (1×): 880px wide (clamped to viewport) so the full top bar fits without scrolling × double height.
 * - Zoomed (2×): 2× width (1280px, clamped to viewport) × full desktop height minus top & bottom gaps.
 */
export function storeWindowSizeForMode(
  isZoomed: boolean,
  viewportW: number,
  desktopH: number
): {
  width: number;
  height: number;
} {
  const maxDesktopH = Math.max(420, desktopH - STORE_DESKTOP_EDGE_GAP * 2);
  const targetWideW = CRAFT_SCREEN_W * 2 + CRAFT_BORDER_TOTAL;
  if (!isZoomed) {
    const targetTallH = 920;
    return {
      width: Math.min(targetWideW, Math.max(560, viewportW - 48)),
      height: Math.min(targetTallH, maxDesktopH),
    };
  }
  return {
    width: Math.min(1400, Math.max(560, viewportW - 24)),
    height: maxDesktopH,
  };
}

