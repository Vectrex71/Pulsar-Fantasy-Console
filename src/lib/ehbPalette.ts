export interface EhbColor {
  index: number;
  name: string;
  r: number;
  g: number;
  b: number;
  hex: string;
  isHalfbrite: boolean;
  masterIndex: number;
}

interface MasterColorSeed {
  name: string;
  r: number;
  g: number;
  b: number;
}

// 32-color retro 12-bit Master Palette (plus 32 Halfbrite shadow tones)
const MASTER_SEEDS: MasterColorSeed[] = [
  { name: 'Void Black', r: 16, g: 20, b: 31 },
  { name: 'Studio Blue', r: 0, g: 85, b: 170 },
  { name: 'Pure White', r: 244, g: 248, b: 252 },
  { name: 'Boing Red', r: 238, g: 34, b: 51 },
  { name: 'Tangerine', r: 255, g: 136, b: 0 },
  { name: 'Sunburst Gold', r: 255, g: 204, b: 34 },
  { name: 'Lime Pulse', r: 153, g: 229, b: 80 },
  { name: 'Emerald Arcade', r: 34, g: 187, b: 102 },
  { name: 'Teal Lagoon', r: 0, g: 170, b: 170 },
  { name: 'Cyan Sky', r: 34, g: 187, b: 238 },
  { name: 'Cobalt Wave', r: 51, g: 119, b: 238 },
  { name: 'Indigo Depth', r: 85, g: 68, b: 204 },
  { name: 'Violet Crystal', r: 153, g: 85, b: 221 },
  { name: 'Magenta Spark', r: 221, g: 68, b: 170 },
  { name: 'Coral Rose', r: 255, g: 119, b: 136 },
  { name: 'Peach Skin', r: 255, g: 187, b: 153 },
  { name: 'Silver Mist', r: 204, g: 214, b: 226 },
  { name: 'Steel Gray', r: 136, g: 153, b: 170 },
  { name: 'Slate Shadow', r: 85, g: 102, b: 119 },
  { name: 'Charcoal Ink', r: 44, g: 54, b: 68 },
  { name: 'Crimson Flame', r: 187, g: 34, b: 34 },
  { name: 'Rust Copper', r: 187, g: 102, b: 51 },
  { name: 'Ochre Sand', r: 221, g: 170, b: 85 },
  { name: 'Cream Highlight', r: 255, g: 238, b: 187 },
  { name: 'Forest Moss', r: 51, g: 136, b: 68 },
  { name: 'Mint Ice', r: 136, g: 238, b: 204 },
  { name: 'Ice Glacier', r: 170, g: 238, b: 255 },
  { name: 'Cerulean Haze', r: 102, g: 170, b: 238 },
  { name: 'Royal Plum', r: 119, g: 51, b: 153 },
  { name: 'Berry Punch', r: 187, g: 51, b: 119 },
  { name: 'Warm Clay', r: 170, g: 119, b: 102 },
  { name: 'Espresso Bark', r: 102, g: 68, b: 51 },
];

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

// 64-color Amiga EHB palette: 0..31 Master, 32..63 Extra-Halfbrite (RGB / 2)
export const EHB_PALETTE: EhbColor[] = [
  ...MASTER_SEEDS.map((seed, index) => ({
    index,
    name: seed.name,
    r: seed.r,
    g: seed.g,
    b: seed.b,
    hex: rgbToHex(seed.r, seed.g, seed.b),
    isHalfbrite: false,
    masterIndex: index,
  })),
  ...MASTER_SEEDS.map((seed, index) => {
    const r = Math.floor(seed.r / 2);
    const g = Math.floor(seed.g / 2);
    const b = Math.floor(seed.b / 2);
    return {
      index: index + 32,
      name: `${seed.name} (EHB 50%)`,
      r,
      g,
      b,
      hex: rgbToHex(r, g, b),
      isHalfbrite: true,
      masterIndex: index,
    };
  }),
];

export function getEhbColor(index: number): EhbColor {
  if (index < 0 || index >= EHB_PALETTE.length) {
    return EHB_PALETTE[0];
  }
  return EHB_PALETTE[index];
}

export function getHalfbriteIndex(index: number): number {
  if (index < 0) return -1;
  return index < 32 ? index + 32 : index;
}

// Ramp-sorted 4×16 visual display order for Paint (stored indices 0..63 stay untouched).
// Each row groups one hue family flowing dark/shadow → mid → bright.
export const EHB_PALETTE_DISPLAY_ORDER: readonly number[] = [
  // Neutrals (dark → mid → light)
  32, 0, 51, 19,
  50, 18, 49, 17,
  48, 16, 34, 2,
  // Reds
  52, 35, 20, 3,
  // Oranges / Amber
  53, 36, 21, 4,
  // Golds / Yellows
  54, 37, 22, 5,
  // Warm Highlights / Skin / Cream
  55, 47, 15, 23,
  // Limes / Greens
  38, 56, 24, 6,
  // Emeralds / Teal
  39, 7, 40, 8,
  // Mint / Glacier Ice
  57, 25, 58, 26,
  // Cyans / Sky
  41, 9, 59, 27,
  // Blues
  33, 1, 42, 10,
  // Indigo / Violet
  43, 11, 44, 12,
  // Plum / Magenta
  60, 28, 45, 13,
  // Berry / Rose
  61, 29, 46, 14,
  // Earth / Browns
  63, 31, 62, 30,
];
