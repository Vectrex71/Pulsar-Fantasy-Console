import { encodeInt8PixelsRle } from './layerCodec';
import { SFX_PRESETS } from './sfxSynth';
import { encodeSceneTilemap, TILE_SIZE } from './tilemapCodec';
import type {
  CartridgeBackdrop,
  ProjectAsset,
  SceneObjectPlacement,
  SceneTriggerZone,
  StoreCartridgeSnapshot,
} from '../types/craft';

// Legend -> EHB-64 palette index (-1 = transparent)
const PIXEL_LEGEND: Record<string, number> = {
  '.': -1,
  k: 0,  // Void Black
  b: 1,  // Studio Blue
  w: 2,  // Pure White
  r: 3,  // Boing Red
  o: 4,  // Tangerine
  y: 5,  // Sunburst Gold
  l: 6,  // Lime Pulse
  g: 7,  // Emerald Arcade
  t: 8,  // Teal Lagoon
  c: 9,  // Cyan Sky
  u: 10, // Cobalt Wave
  p: 15, // Peach Skin
  s: 16, // Silver Mist
  m: 17, // Steel Gray
  d: 18, // Slate Shadow
  n: 19, // Charcoal Ink
  x: 21, // Rust Copper
  a: 22, // Ochre Sand
  q: 23, // Cream Highlight
  h: 24, // Forest Moss
  i: 26, // Ice Glacier
  z: 31, // Espresso Bark
};

function parseSpritePattern(rows: string[]): number[] {
  const out = new Array<number>(16 * 16).fill(-1);
  for (let y = 0; y < 16; y++) {
    const row = rows[y] ?? '';
    for (let x = 0; x < 16; x++) {
      const ch = row[x] ?? '.';
      out[y * 16 + x] = PIXEL_LEGEND[ch] ?? -1;
    }
  }
  return out;
}

function paintTileIntoSheet(
  sheet: number[],
  sheetWidth: number,
  tileCol: number,
  rows: string[]
): void {
  const offsetX = tileCol * TILE_SIZE;
  for (let y = 0; y < TILE_SIZE; y++) {
    const row = rows[y] ?? '';
    for (let x = 0; x < TILE_SIZE; x++) {
      const ch = row[x] ?? '.';
      sheet[y * sheetWidth + offsetX + x] = PIXEL_LEGEND[ch] ?? -1;
    }
  }
}

// ── 16×16 Armored Cyber-Bot Hero (Turrican-inspired battle suit, 2-frame run) ──
const HERO_FRAME_1 = parseSpritePattern([
  '....kkkkkk......',
  '...kssssssk.....',
  '..kswwwwwwsk....',
  '..kskccccksk....',
  '..ksmmmmmmsk....',
  '...kkkkkkkk.....',
  '..krrssssrrk....',
  '..krsuuuussswww.',
  '..k.succusmmcci.',
  '....suuuuskkkk..',
  '....kmmmmk......',
  '...kdd..ddk.....',
  '...kss..ssk.....',
  '..kddk..kddk....',
  '..ksssk.ksssk...',
  '..kkkk...kkkk...',
]);

const HERO_FRAME_2 = parseSpritePattern([
  '................',
  '....kkkkkk......',
  '...kssssssk.....',
  '..kswwwwwwsk....',
  '..kskccccksk....',
  '..ksmmmmmmsk....',
  '..krrssssrrk....',
  '..krsuuuussswww.',
  '..k.succusmmcci.',
  '....suuuuskkkk..',
  '...kmmmmmmk.....',
  '..kddk..kddk....',
  '..kssk..kssk....',
  '.kddk....kddk...',
  '.ksssk..ksssk...',
  '.kkkk....kkkk...',
]);

// ── 16×16 Player Plasma Bolt (hot white-ice core, cyan trail) ──
const BULLET_FRAME_1 = parseSpritePattern([
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '....ccccccccww..',
  '...ciiiiiiiwwwi.',
  '...ciiiiiiiwwwi.',
  '....ccccccccww..',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
]);

// ── 16×16 Enemy Plasma Orb (glowing red-gold) ──
const ENEMY_SHOT_FRAME_1 = parseSpritePattern([
  '................',
  '................',
  '................',
  '................',
  '......kkkk......',
  '.....krrrrk.....',
  '....krroorrk....',
  '....kroyyork....',
  '....kroyyork....',
  '....krroorrk....',
  '.....krrrrk.....',
  '......kkkk......',
  '................',
  '................',
  '................',
  '................',
]);

// ── 16×16 Patrol Combat Walker Bot (2-frame) ──
const WALKER_FRAME_1 = parseSpritePattern([
  '................',
  '....kkkkkkkk....',
  '...kmmmmmmmmk...',
  '..kmssssssssmk..',
  '..kdkkrrrrkkdk..',
  '..kdkrooyorkdk..',
  '..kmmkkkkkkmmk..',
  '.kddmmmmmmmmddk.',
  '.kmdkddddddkdmk.',
  '..kk.kmmmmk.kk..',
  '....kdd..ddk....',
  '...kmmk..kmmk...',
  '...kdk....kdk...',
  '..kssk....kssk..',
  '..kkkk....kkkk..',
  '................',
]);

const WALKER_FRAME_2 = parseSpritePattern([
  '................',
  '................',
  '....kkkkkkkk....',
  '...kmmmmmmmmk...',
  '..kmssssssssmk..',
  '..kdkkrrrrkkdk..',
  '..kdkryyoyrkdk..',
  '..kmmkkkkkkmmk..',
  '.kddmmmmmmmmddk.',
  '.kmdkddddddkdmk.',
  '...k.kmmmmk.k...',
  '...kddk..kddk...',
  '..kmmk....kmmk..',
  '..kssk....kssk..',
  '..kkkk....kkkk..',
  '................',
]);

// ── 16×16 Auto-Turret (2-frame pulsing sensor eye) ──
const TURRET_FRAME_1 = parseSpritePattern([
  '................',
  '................',
  '......kkkkkk....',
  '.....kssssssk...',
  '..kkkmssssssmk..',
  '.kwwwkrrwwrrmk..',
  '.kccckrroorrmk..',
  '..kkkmssssssmk..',
  '.....kddddddk...',
  '....kmmmmmmmmk..',
  '...kddkmmmmkddk.',
  '...kmk.kddk.kmk.',
  '..kssk.kssk.kssk',
  '..kkkk.kkkk.kkkk',
  '................',
  '................',
]);

const TURRET_FRAME_2 = parseSpritePattern([
  '................',
  '................',
  '......kkkkkk....',
  '.....kssssssk...',
  '..kkkmssssssmk..',
  '.kccckrryyrrmk..',
  '.kwwwkrroorrmk..',
  '..kkkmssssssmk..',
  '.....kddddddk...',
  '....kmmmmmmmmk..',
  '...kddkmmmmkddk.',
  '...kmk.kddk.kmk.',
  '..kssk.kssk.kssk',
  '..kkkk.kkkk.kkkk',
  '................',
  '................',
]);

// ── 16×16 Core Guardian Mini-Boss (scaled to 28px in Stage, 2-frame glow) ──
const BOSS_FRAME_1 = parseSpritePattern([
  '..kkkkkkkkkkkk..',
  '.kssmmmmmmmmssk.',
  'ksmmddddddddmmsk',
  'kmdkrrwwwwrrkdmk',
  'kmdkrooyyoorkdmk',
  'ksmkrrwwwwrrkmsk',
  '.kmmddddddddmmk.',
  'kddksssssssskddk',
  'krrksmkcckmskrrk',
  'krrksmkwwkmskrrk',
  'kddksmkcckmskddk',
  '.kmmkkkkkkkkmmk.',
  '..kddksssskddk..',
  '..kmmk.kk.kmmk..',
  '.ksssk....ksssk.',
  '.kkkkk....kkkkk.',
]);

const BOSS_FRAME_2 = parseSpritePattern([
  '..kkkkkkkkkkkk..',
  '.kssmmmmmmmmssk.',
  'ksmmddddddddmmsk',
  'kmdkrrccccrrkdmk',
  'kmdkrcwwwccrkdmk',
  'ksmkrrccccrrkmsk',
  '.kmmddddddddmmk.',
  'kddksssssssskddk',
  'kooksmkwwkmskook',
  'kooksmkyykmskook',
  'kddksmkwwkmskddk',
  '.kmmkkkkkkkkmmk.',
  '..kddksssskddk..',
  '.kmmk..kk..kmmk.',
  '.ksssk....ksssk.',
  '.kkkkk....kkkkk.',
]);

// ── 16×16 Moving Girder Lift Platform ──
const LIFT_FRAME_1 = parseSpritePattern([
  '................',
  '................',
  '................',
  '................',
  'kkkkkkkkkkkkkkkk',
  'kcccciiwwiicccck',
  'kddddmmmmmmddddk',
  'kdyydkddddkdyydk',
  'kddddmmmmmmddddk',
  'kkkkkkkkkkkkkkkk',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
]);

// Spinning 16x16 Gold Energy Coin (2-frame)
const COIN_FRAME_1 = parseSpritePattern([
  '................',
  '.....kkkkkk.....',
  '...kkyyyyyykk...',
  '..kyyqwwwwqyyk..',
  '..kyqyyyyyyoyk..',
  '.kyqyqyyyyooyyk.',
  '.kyqyqyyyyooyyk.',
  '.kyqyqyyyyooyyk.',
  '.kyqyqyyyyooyyk.',
  '.kyqyyyyyyooyyk.',
  '..kyyyyyyoooyk..',
  '..kyyoooooooyk..',
  '...kkyyyyyykk...',
  '.....kkkkkk.....',
  '................',
  '................',
]);

const COIN_FRAME_2 = parseSpritePattern([
  '................',
  '......kkkk......',
  '.....kyyyyk.....',
  '.....kyqwyk.....',
  '.....kyqoyk.....',
  '.....kyqoyk.....',
  '.....kyqoyk.....',
  '.....kyqoyk.....',
  '.....kyqoyk.....',
  '.....kyqoyk.....',
  '.....kyqoyk.....',
  '.....kyooyk.....',
  '.....kyyyyk.....',
  '......kkkk......',
  '................',
  '................',
]);

// Sparkle 16x16 Goal Trophy (2-frame)
const GOAL_FRAME_1 = parseSpritePattern([
  '..w............y',
  '...kkkkkkkkkk...',
  '..kyyyyyyyyyyk..',
  '.kkyqwwwwwwyykk.',
  '.kykyyyyyyooyky.',
  '.kykyyqyyyooyky.',
  '..kkyyyyyoooykk.',
  '...kkyyyoooykk..',
  '.....kkyyookk...',
  '......kyook.....',
  '......kyyyk.....',
  '.....kkyyykk....',
  '....ksssssssk...',
  '...kssmmmmsssk..',
  '...kkkkkkkkkkk..',
  '................',
]);

const GOAL_FRAME_2 = parseSpritePattern([
  '...............w',
  '...kkkkkkkkkk...',
  '..kyyyyyyyyyyk..',
  '.kkyyyyyyyyyykk.',
  '.kykyqwwyyooyky.',
  '.kykyqyyyyooyky.',
  '..kkyyyyyoooykk.',
  '...kkyyyoooykk..',
  '.....kkyyookk...',
  '......kyook.....',
  '......kyyyk.....',
  '.....kkyyykk....',
  '....ksssssssk...',
  '...kssmmmmsssk..',
  '..wkkkkkkkkkkk..',
  '................',
]);

// Tile #0: Tech-Grass & Dark Industrial Ground
const TILE_GRASS_DIRT = [
  'llllllllllllllll',
  'lglglglglglglglg',
  'gggggggggggggggg',
  'ghghghghghghghgh',
  'nnnnnnnnnnnnnnnn',
  'nddmddddddmddddn',
  'ndddddmddddddddn',
  'nmdmdmddddmdmddn',
  'ndddddddddmddddn',
  'nddmddddmdmddddn',
  'nddddddddddddddn',
  'nmdmddmddmdmdddn',
  'ndddmddddddddmdn',
  'ndmdmddmdddddddd',
  'ndddddddddmddmdn',
  'ndddmddddddddddn',
];

// Tile #1: Riveted Bunker Steel Wall
const TILE_BRICK = [
  'nnnnnnnnnnnnnnnn',
  'nsssssssnssssssn',
  'nsmmmmmmnsmmmmmn',
  'nsmdddmdnsmddmdn',
  'nsmdddddnndddddn',
  'nnnnnnnnnnnnnnnn',
  'nmmmnsssssssnmmn',
  'nmmmnmmmmmmmnmmn',
  'ndddnmddddmmnmmn',
  'ndddndddddddnddn',
  'nnnnnnnnnnnnnnnn',
  'nsssssssnssssssn',
  'nsmdddmmnsmddmdn',
  'nsmdddddnmmddddn',
  'ndddddddnddddddn',
  'nnnnnnnnnnnnnnnn',
];

// Tile #2: Shimmering Water Surface (3-frame animated wave cycle, seamless bottom edge)
const TILE_WATER = [
  'cccccccccccccccc',
  'ciicciicciicciic',
  'cccccccccccccccc',
  'uuuuuuuuuuuuuuuu',
  'uucuuucuuucuuucu',
  'uuuuuuuuuuuuuuuu',
  'ubbbubbbubbbubbb',
  'uuuuuuucuuuuucuu',
  'ubbbbbbbbbbbbbbu',
  'bbubbbbubbbbubbb',
  'bbbbbbbbbbbbbbbb',
  'bbbcbbbbbbbcbbbb',
  'bbbbbbbbbbbbbbbb',
  'bbubbubbubbubbuh'.replace(/h/g, 'b'),
  'bbbbbbbbbbbbbbbb',
  'bbbbubbbbbbbubbb',
];

const TILE_WATER_FRAME_2 = [
  'ccicccicccicccic',
  'cciicciicciiccii',
  'cccucccucccucccu',
  'uuuuuuuuuuuuuuuu',
  'uuucuuucuuucuuuc',
  'uuuuuuuuuuuuuuuu',
  'bbubbbubbbubbbub',
  'uucuuuuucuuuuuuu',
  'bbbbbbbbbbbbbbub',
  'ubbbbubbbbubbbbb',
  'bbbbbbbbbbbbbbbb',
  'bbbbbcbbbbbbbcbb',
  'bbbbbbbbbbbbbbbb',
  'bubbubbubbubbubb',
  'bbbbbbbbbbbbbbbb',
  'bbbbbubbbbbbbubb',
];

const TILE_WATER_FRAME_3 = [
  'cccccccccccccccc',
  'icciicciicciicci',
  'ucccucccucccuccc',
  'uuuuuuuuuuuuuuuu',
  'cuuucuuucuuucuuu',
  'uuuuuuuuuuuuuuuu',
  'bubbbubbbubbbubb',
  'uuuuucuuuuuuucuu',
  'bbubbbbbbbbbbbbb',
  'bbbubbbbubbbbubb',
  'bbbbbbbbbbbbbbbb',
  'cbbbbbbbcbbbbbbb',
  'bbbbbbbbbbbbbbbb',
  'ubbubbubbubbubbu',
  'bbbbbbbbbbbbbbbb',
  'bubbbbbbbubbbbbb',
];

// Tile #4: Deep Sub-Surface Ground (NO grass — seamlessly extends Tile #0 downward)
const TILE_DIRT_DEEP = [
  'nddmddddddmddddn',
  'ndddddmddddddddn',
  'nmdmdmddddmdmddn',
  'ndddddddddmddddn',
  'nddmddddmdmddddn',
  'nddddddddddddddn',
  'nmdmddmddmdmdddn',
  'ndddmddddddddmdn',
  'ndmdmddmdddddddn',
  'ndddddddddmddmdn',
  'ndddmddddddddddn',
  'nmdmddddmddmdmdn',
  'ndddddmddddddddn',
  'nddmdddddddmdddn',
  'ndddddmdmddddddn',
  'nnnnnnnnnnnnnnnn',
];

// Tile #5: Deep Water Body (NO surface foam or black seam — 3-frame subtle caustic shimmer)
const TILE_WATER_DEEP = [
  'bbbbbbbbbbbbbbbb',
  'bubbbubbbubbbubb',
  'bbbbbbbbbbbbbbbb',
  'bbbbbbucbbbbbbbb',
  'bbbbbbbbbbbbubbb',
  'bbubbbbbbbbbbbbb',
  'bbbbbbbbbbbucbbb',
  'bbbbbbbbbbbbbbbb',
  'bbbbuubbbbbbbbbb',
  'bbbbbbbbbbbbbbbb',
  'bbbbbbbbbbuubbbb',
  'bbbbbbbbbbbbbbbb',
  'bubbbbbbbbbbbbbb',
  'bbbbbbbbubbbbbbb',
  'bbbbbbbbbbbbbbbb',
  'bbbbbbbbbbbbbbbb',
];

const TILE_WATER_DEEP_FRAME_2 = [
  'bbbbbbbbbbbbbbbb',
  'bbubbbubbbubbbub',
  'bbbbbbbbbbbbbbbb',
  'bbbbbbbucbbbbbbb',
  'bbbbbbbbbbbbbubb',
  'bbbubbbbbbbbbbbb',
  'bbbbbbbbbbbbucbb',
  'bbbbbbbbbbbbbbbb',
  'bbbbbuubbbbbbbbb',
  'bbbbbbbbbbbbbbbb',
  'bbbbbbbbbbbuubbb',
  'bbbbbbbbbbbbbbbb',
  'bbubbbbbbbbbbbbb',
  'bbbbbbbbbubbbbbb',
  'bbbbbbbbbbbbbbbb',
  'bbbbbbbbbbbbbbbb',
];

const TILE_WATER_DEEP_FRAME_3 = [
  'bbbbbbbbbbbbbbbb',
  'bbbubbbubbbubbbu',
  'bbbbbbbbbbbbbbbb',
  'bbbbbucbbbbbbbbb',
  'bbbbbbbbbbbubbbb',
  'bubbbbbbbbbbbbbb',
  'bbbbbbbbbbucbbbb',
  'bbbbbbbbbbbbbbbb',
  'bbbuubbbbbbbbbbb',
  'bbbbbbbbbbbbbbbb',
  'bbbbbbbbbuubbbbb',
  'bbbbbbbbbbbbbbbb',
  'ubbbbbbbbbbbbbbb',
  'bbbbbbbubbbbbbbb',
  'bbbbbbbbbbbbbbbb',
  'bbbbbbbbbbbbbbbb',
];

// Tile #3: One-Way Hazard Girder Platform
const TILE_PLATFORM = [
  'yyyyyyyyyyyyyyyy',
  'yoooyyyoooyyyooy',
  'nnnnnnnnnnnnnnnn',
  'ndmsmdndmsmdndmn',
  'nddddndddddndddn',
  'nnnnnnnnnnnnnnnn',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
];

/**
 * Generates an authentic 320x240 (4:3) 16-bit seamless Copper-sky & Mountain parallax backdrop
 * using EHB-64 indices (0..63), Bayer 2x2 ordered dithering, stars, crescent moon,
 * wrapping clouds, distant mountain peaks, and foreground pine hills.
 */
function buildRetroParallaxBackdropLayers(): {
  composed: CartridgeBackdrop;
  sky: CartridgeBackdrop;
  clouds: CartridgeBackdrop;
  mountains: CartridgeBackdrop;
} {
  const width = 320;
  const height = 240;
  const skyPx = new Int8Array(width * height);
  const cloudsPx = new Int8Array(width * height).fill(-1);
  const mountainsPx = new Int8Array(width * height).fill(-1);

  const bayer = [
    [0, 2],
    [3, 1],
  ];

  const skyBands: Array<{ yStart: number; colorA: number; colorB: number; ditherRows: number }> = [
    { yStart: 0, colorA: 0, colorB: 33, ditherRows: 8 },
    { yStart: 40, colorA: 33, colorB: 43, ditherRows: 8 },
    { yStart: 86, colorA: 43, colorB: 60, ditherRows: 8 },
    { yStart: 132, colorA: 60, colorB: 53, ditherRows: 8 },
    { yStart: 176, colorA: 53, colorB: 54, ditherRows: 8 },
  ];

  for (let y = 0; y < height; y++) {
    let bandIdx = skyBands.length - 1;
    for (let i = 0; i < skyBands.length - 1; i++) {
      if (y < skyBands[i + 1].yStart) {
        bandIdx = i;
        break;
      }
    }
    const band = skyBands[bandIdx];
    const nextStart = bandIdx + 1 < skyBands.length ? skyBands[bandIdx + 1].yStart : height;
    const distToNext = nextStart - y;
    const inDither = distToNext > 0 && distToNext <= band.ditherRows;
    const progress = inDither ? (band.ditherRows - distToNext + 1) / (band.ditherRows + 1) : 0;

    for (let x = 0; x < width; x++) {
      let c = band.colorA;
      if (inDither) {
        const thresh = (bayer[y & 1][x & 1] + 0.5) / 4;
        if (progress >= thresh) c = band.colorB;
      }
      skyPx[y * width + x] = c;
    }
  }

  const putWrap = (target: Int8Array, x: number, y: number, color: number) => {
    if (y < 0 || y >= height) return;
    const wx = ((x % width) + width) % width;
    target[y * width + wx] = color;
  };

  // Twinkling ice-blue & white starfield
  const stars: Array<[number, number, number, boolean]> = [
    [18, 9, 2, true],
    [44, 17, 26, false],
    [71, 8, 2, false],
    [98, 22, 26, true],
    [131, 12, 26, false],
    [164, 19, 2, false],
    [188, 7, 26, false],
    [214, 24, 26, true],
    [240, 14, 2, false],
    [292, 11, 2, false],
    [309, 29, 26, false],
    [56, 48, 26, false],
    [117, 42, 26, false],
    [203, 52, 2, false],
    [31, 66, 26, false],
    [148, 61, 2, true],
    [254, 72, 26, false],
  ];
  for (const [sx, sy, col, twinkle] of stars) {
    putWrap(skyPx, sx, sy, col);
    if (twinkle) {
      putWrap(skyPx, sx - 1, sy, 26);
      putWrap(skyPx, sx + 1, sy, 26);
      putWrap(skyPx, sx, sy - 1, 26);
      putWrap(skyPx, sx, sy + 1, 26);
    }
  }

  // Pixel-art crescent moon in upper right sky
  const moonX = 266;
  const moonY = 34;
  for (let dy = -10; dy <= 10; dy++) {
    for (let dx = -10; dx <= 10; dx++) {
      const distMain = dx * dx + dy * dy;
      const distCut = (dx - 4) * (dx - 4) + (dy + 2) * (dy + 2);
      if (distMain <= 84 && distCut >= 54) {
        putWrap(skyPx, moonX + dx, moonY + dy, distMain > 62 ? 26 : 2);
      }
    }
  }

  // Seamless pixel clouds on their own transparent layer so they drift smoothly across the sky
  const drawCloud = (cx: number, cy: number, scale: number) => {
    const blobs = [
      { ox: 0, oy: 0, rx: 14 * scale, ry: 5 * scale },
      { ox: -10 * scale, oy: 2 * scale, rx: 9 * scale, ry: 4 * scale },
      { ox: 11 * scale, oy: 2 * scale, rx: 10 * scale, ry: 4 * scale },
      { ox: 3 * scale, oy: -3 * scale, rx: 8 * scale, ry: 4 * scale },
    ];
    for (let dy = Math.floor(-8 * scale); dy <= Math.ceil(7 * scale); dy++) {
      for (let dx = Math.floor(-20 * scale); dx <= Math.ceil(22 * scale); dx++) {
        let inside = false;
        for (const b of blobs) {
          const nx = (dx - b.ox) / b.rx;
          const ny = (dy - b.oy) / b.ry;
          if (nx * nx + ny * ny <= 1) {
            inside = true;
            break;
          }
        }
        if (inside) {
          const col = dy < -2 * scale ? 26 : dy < 2 * scale ? 27 : 48;
          putWrap(cloudsPx, cx + dx, cy + dy, col);
        }
      }
    }
  };
  drawCloud(42, 74, 1.0);
  drawCloud(126, 52, 0.72);
  drawCloud(210, 82, 0.92);
  drawCloud(296, 66, 0.85);

  // Seamless periodic distant mountain ridges (period = 320px) on transparent layer
  const twoPi = Math.PI * 2;
  for (let x = 0; x < width; x++) {
    const t = (x / width) * twoPi;
    const ridge1 =
      Math.abs(Math.sin(t * 1.5)) * 34 +
      Math.abs(Math.sin(t * 3 + 0.8)) * 14 +
      Math.sin(t * 2 + 1.4) * 7;
    const peakY = Math.round(176 - ridge1);
    const prevT = (((x - 1 + width) % width) / width) * twoPi;
    const prevY = Math.round(
      176 -
        (Math.abs(Math.sin(prevT * 1.5)) * 34 +
          Math.abs(Math.sin(prevT * 3 + 0.8)) * 14 +
          Math.sin(prevT * 2 + 1.4) * 7)
    );
    const sunwardSlope = peakY <= prevY;

    for (let y = peakY; y < height; y++) {
      if (y - peakY < 6 && peakY < 148) {
        mountainsPx[y * width + x] = sunwardSlope ? 26 : 16;
      } else {
        mountainsPx[y * width + x] = sunwardSlope ? 50 : 43;
      }
    }
  }

  // Seamless distant rolling pine hills layered over mountain bases
  for (let x = 0; x < width; x++) {
    const t = (x / width) * twoPi;
    const hillH =
      200 -
      Math.round(
        Math.sin(t * 2 + 0.5) * 9 +
          Math.sin(t * 4 - 0.6) * 4 +
          (x % 14 === 0 || x % 14 === 1 ? 3 : 0)
      );
    for (let y = hillH; y < height; y++) {
      if (y === hillH || y === hillH + 1) {
        mountainsPx[y * width + x] = 24;
      } else {
        mountainsPx[y * width + x] = y > 212 ? 51 : 56;
      }
    }
  }

  // Compose single-layer fallback backdrop for thumbnails & Arcade banners
  const composedPx = new Int8Array(skyPx);
  for (let i = 0; i < composedPx.length; i++) {
    if (cloudsPx[i] >= 0) composedPx[i] = cloudsPx[i];
    if (mountainsPx[i] >= 0) composedPx[i] = mountainsPx[i];
  }

  const wrapBackdrop = (name: string, data: Int8Array): CartridgeBackdrop => ({
    width,
    height,
    layers: [
      {
        id: 'l1',
        name,
        visible: true,
        pixelsRle: encodeInt8PixelsRle(data),
      },
    ],
  });

  return {
    composed: wrapBackdrop('Twilight Mountains', composedPx),
    sky: wrapBackdrop('Twilight Sky', skyPx),
    clouds: wrapBackdrop('Drifting Clouds', cloudsPx),
    mountains: wrapBackdrop('Mountain Ridges', mountainsPx),
  };
}

// ── Tiny declarative Blockly JSON builders (zero boilerplate, 100% real blocks) ──
type BlockJson = Record<string, unknown>;

const num = (v: number): BlockJson => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
const txt = (v: string): BlockJson => ({ shadow: { type: 'text', fields: { TEXT: v } } });
const vget = (id: string): BlockJson => ({ type: 'variables_get', fields: { VAR: { id } } });
const vset = (id: string, valBlock: BlockJson): BlockJson => ({
  type: 'variables_set',
  fields: { VAR: { id } },
  inputs: { VALUE: valBlock },
});
const vchange = (id: string, delta: number): BlockJson => ({
  type: 'math_change',
  fields: { VAR: { id } },
  inputs: { DELTA: num(delta) },
});
const chain = (list: BlockJson[]): BlockJson | undefined => {
  if (list.length === 0) return undefined;
  let head: BlockJson = { ...list[list.length - 1] };
  for (let i = list.length - 2; i >= 0; i--) {
    head = { ...list[i], next: { block: head } };
  }
  return head;
};
const ifDo = (cond: BlockJson, body: BlockJson[]): BlockJson => {
  const doChain = chain(body);
  return {
    type: 'controls_if',
    inputs: {
      IF0: { block: cond },
      ...(doChain ? { DO0: { block: doChain } } : {}),
    },
  };
};
const ifElseDo = (cond: BlockJson, yesBody: BlockJson[], noBody: BlockJson[]): BlockJson => {
  const yesChain = chain(yesBody);
  const noChain = chain(noBody);
  return {
    type: 'controls_if',
    extraState: { hasElse: true },
    inputs: {
      IF0: { block: cond },
      ...(yesChain ? { DO0: { block: yesChain } } : {}),
      ...(noChain ? { ELSE: { block: noChain } } : {}),
    },
  };
};
const cmp = (op: 'EQ' | 'NEQ' | 'LT' | 'LTE' | 'GT' | 'GTE', a: BlockJson, b: BlockJson): BlockJson => ({
  type: 'logic_compare',
  fields: { OP: op },
  inputs: { A: a, B: b },
});
const logicOp = (op: 'AND' | 'OR', a: BlockJson, b: BlockJson): BlockJson => ({
  type: 'logic_operation',
  fields: { OP: op },
  inputs: { A: { block: a }, B: { block: b } },
});
const notB = (b: BlockJson): BlockJson => ({
  type: 'logic_negate',
  inputs: { BOOL: { block: b } },
});
const mathOp = (op: 'ADD' | 'MINUS' | 'MULTIPLY' | 'DIVIDE', a: BlockJson, b: BlockJson): BlockJson => ({
  type: 'math_arithmetic',
  fields: { OP: op },
  inputs: { A: a, B: b },
});
const prop = (actor: string, p: string): BlockJson => ({
  type: 'craft_actor_prop',
  fields: { ACTOR: actor, PROP: p },
});
const keyHeld = (k: string): BlockJson => ({
  type: 'craft_key_held',
  fields: { KEY: k },
});
const sfx = (name: 'jump' | 'coin' | 'laser' | 'explosion' | 'powerup' | 'bounce'): BlockJson => ({
  type: 'craft_play_sfx',
  fields: { SFX: name },
});
const textJoin = (items: BlockJson[]): BlockJson => {
  const inputs: Record<string, BlockJson> = {};
  items.forEach((it, idx) => {
    inputs[`ADD${idx}`] = it;
  });
  return {
    type: 'text_join',
    extraState: { itemCount: items.length },
    inputs,
  };
};
const colActor = (slot: 'a' | 'b'): BlockJson => ({
  type: 'craft_collision_actor',
  fields: { SLOT: slot },
});
const fireBullet = (
  source: string,
  spriteId: string,
  tag: string,
  angle: BlockJson,
  speed: number,
  life: number
): BlockJson => ({
  type: 'craft_fire_projectile',
  fields: { SPRITE: spriteId, SOURCE: source, TAG: tag, WALL: 'ON' },
  inputs: {
    ANGLE: angle,
    SPEED: num(speed),
    LIFE: num(life),
  },
});
const burstActor = (actor: string, style: string, color: string, count: number, dy = 0): BlockJson => ({
  type: 'craft_particle_burst_actor',
  fields: { STYLE: style, ACTOR: actor, COLOR: color },
  inputs: { COUNT: num(count), DX: num(0), DY: num(dy) },
});
const say = (actor: string, msg: string, sec: number): BlockJson => ({
  type: 'craft_actor_say',
  fields: { ACTOR: actor },
  inputs: { TEXT: txt(msg), SEC: num(sec) },
});
const shake = (px: number, sec: number): BlockJson => ({
  type: 'craft_camera_shake',
  inputs: { PX: num(px), SEC: num(sec) },
});
const flash = (color: string, sec: number): BlockJson => ({
  type: 'craft_screen_flash',
  fields: { COLOR: color },
  inputs: { SEC: num(sec) },
});
const hitstop = (sec: number): BlockJson => ({
  type: 'craft_hitstop',
  inputs: { SEC: num(sec) },
});

// Shared variable IDs for the Turrican 0.2 demo
const VAR_SCORE = 'var_score';
const VAR_HP = 'var_hp';
const VAR_MAX_HP = 'var_max_hp';
const VAR_COINS = 'var_coins';
const VAR_KILLS = 'var_kills';
const VAR_BOSS_HP = 'var_boss_hp';
const VAR_FACING = 'var_facing';
const VAR_FIRE_CD = 'var_fire_cd';
const VAR_BEAM_CD = 'var_beam_cd';
const VAR_AIM = 'var_aim';

function buildDamagePlayerBlock(): BlockJson {
  return ifDo(notB({ type: 'craft_is_actor_invulnerable', fields: { ACTOR: 'player' } }), [
    vchange(VAR_HP, -1),
    { type: 'craft_actor_invulnerable', fields: { ACTOR: 'player' }, inputs: { SEC: num(1.2) } },
    { type: 'craft_actor_flash', fields: { ACTOR: 'player', COLOR: '3' }, inputs: { SEC: num(0.2) } },
    flash('3', 0.12),
    shake(4, 0.2),
    sfx('explosion'),
    {
      type: 'craft_set_actor_vel',
      fields: { ACTOR: 'player' },
      inputs: { VX: { block: prop('player', 'vx') }, VY: num(-3.2) },
    },
    ifDo(cmp('LTE', { block: vget(VAR_HP) }, num(0)), [
      vset(VAR_HP, { block: vget(VAR_MAX_HP) }),
      { type: 'craft_respawn_checkpoint', fields: { ACTOR: 'player' } },
      say('player', 'RESPAWN!', 1.4),
    ]),
  ]);
}

function buildEnemyShootBlock(shooterName: string): BlockJson {
  return ifDo(
    logicOp(
      'AND',
      { type: 'craft_actor_exists', fields: { ACTOR: shooterName } },
      cmp(
        'LT',
        { type: 'craft_distance_actors', fields: { ACTOR_A: shooterName, ACTOR_B: 'player' } },
        num(240)
      )
    ),
    [
      vset(VAR_AIM, {
        block: {
          type: 'craft_atan2',
          inputs: {
            X1: { block: prop(shooterName, 'x') },
            Y1: { block: prop(shooterName, 'y') },
            X2: { block: prop('player', 'x') },
            Y2: { block: prop('player', 'y') },
          },
        },
      }),
      fireBullet(shooterName, 'ast-demo-enemy-shot', 'enemy_shot', { block: vget(VAR_AIM) }, 2.9, 2.2),
    ]
  );
}

const importScript = (modKey: string): BlockJson => ({
  type: 'craft_import_script',
  fields: { SCRIPT: modKey },
});

const DEMO_VARIABLES = [
  { id: VAR_SCORE, name: 'score' },
  { id: VAR_HP, name: 'hp' },
  { id: VAR_MAX_HP, name: 'maxHp' },
  { id: VAR_COINS, name: 'coins' },
  { id: VAR_KILLS, name: 'kills' },
  { id: VAR_BOSS_HP, name: 'bossHp' },
  { id: VAR_FACING, name: 'facing' },
  { id: VAR_FIRE_CD, name: 'fireCd' },
  { id: VAR_BEAM_CD, name: 'beamCd' },
  { id: VAR_AIM, name: 'aimAngle' },
];

// ── MODULE 1: Controls (mod:controls) — Reusable Run-&-Gun movement & weapons ──
export const STARTER_CONTROLS_JSON = JSON.stringify({
  variables: DEMO_VARIABLES,
  blocks: {
    languageVersion: 0,
    blocks: [
      // Movement, Jump, Plasma Cannon, Lightning Beam, Tile & Water Checkpoint checks
      {
        ...chain([
          { type: 'craft_event_tick' },
          ifDo(cmp('GT', { block: vget(VAR_FIRE_CD) }, num(0)), [vchange(VAR_FIRE_CD, -1)]),
          ifDo(cmp('GT', { block: vget(VAR_BEAM_CD) }, num(0)), [vchange(VAR_BEAM_CD, -1)]),
          {
            type: 'craft_set_actor_vel',
            fields: { ACTOR: 'player' },
            inputs: {
              VX: {
                block: mathOp(
                  'MULTIPLY',
                  { block: { type: 'craft_input_axis', fields: { AXIS: 'horizontal' } } },
                  num(2.2)
                ),
              },
              VY: { block: prop('player', 'vy') },
            },
          },
          ifDo(
            cmp('LT', { block: { type: 'craft_input_axis', fields: { AXIS: 'horizontal' } } }, num(0)),
            [
              vset(VAR_FACING, num(180)),
              { type: 'craft_set_actor_flip', fields: { ACTOR: 'player', AXIS: 'x', STATE: 'ON' } },
            ]
          ),
          ifDo(
            cmp('GT', { block: { type: 'craft_input_axis', fields: { AXIS: 'horizontal' } } }, num(0)),
            [
              vset(VAR_FACING, num(0)),
              { type: 'craft_set_actor_flip', fields: { ACTOR: 'player', AXIS: 'x', STATE: 'OFF' } },
            ]
          ),
          // Jump (Space / ArrowUp / W / Gamepad A)
          ifDo(
            logicOp(
              'AND',
              logicOp(
                'OR',
                keyHeld(' '),
                logicOp(
                  'OR',
                  keyHeld('ArrowUp'),
                  logicOp(
                    'OR',
                    keyHeld('w'),
                    { type: 'craft_gamepad_button', fields: { PAD: '0', BTN: 'a' } }
                  )
                )
              ),
              logicOp(
                'AND',
                { type: 'craft_is_grounded', fields: { ACTOR: 'player' } },
                cmp('GTE', { block: prop('player', 'vy') }, num(-0.25))
              )
            ),
            [
              {
                type: 'craft_set_actor_vel',
                fields: { ACTOR: 'player' },
                inputs: { VX: { block: prop('player', 'vx') }, VY: num(-5.8) },
              },
              sfx('jump'),
            ]
          ),
          // Solid tile & world bounds collision
          { type: 'craft_collide_solid_tiles', fields: { ACTOR: 'player' } },
          { type: 'craft_keep_in_bounds', fields: { ACTOR: 'player' } },
          // Water hazard -> Respawn at latest Checkpoint + brief i-frames!
          ifDo(
            { type: 'craft_touching_tile_zone', fields: { ACTOR: 'player', ZONE: 'water' } },
            [
              sfx('bounce'),
              { type: 'craft_actor_flash', fields: { ACTOR: 'player', COLOR: '9' }, inputs: { SEC: num(0.15) } },
              { type: 'craft_respawn_checkpoint', fields: { ACTOR: 'player' } },
              { type: 'craft_actor_invulnerable', fields: { ACTOR: 'player' }, inputs: { SEC: num(0.9) } },
              say('player', 'SPLASH!', 1.1),
            ]
          ),
        ]),
        x: 24,
        y: 24,
      },
      // Weapons stack placed cleanly beside Movement
      {
        ...chain([
          { type: 'craft_event_tick' },
          // Plasma Cannon Fire (F / X / J / Gamepad X) using self-cleaning projectiles
          ifDo(
            logicOp(
              'AND',
              cmp('LTE', { block: vget(VAR_FIRE_CD) }, num(0)),
              logicOp(
                'OR',
                keyHeld('f'),
                logicOp(
                  'OR',
                  keyHeld('x'),
                  logicOp(
                    'OR',
                    keyHeld('j'),
                    { type: 'craft_gamepad_button', fields: { PAD: '0', BTN: 'x' } }
                  )
                )
              )
            ),
            [
              vset(VAR_FIRE_CD, num(9)),
              fireBullet('player', 'ast-demo-bullet', 'bullet', { block: vget(VAR_FACING) }, 5.6, 1.1),
              sfx('laser'),
            ]
          ),
          // Iconic Turrican Lightning Whip / Beam (E / C / Gamepad B)
          ifDo(
            logicOp(
              'AND',
              cmp('LTE', { block: vget(VAR_BEAM_CD) }, num(0)),
              logicOp(
                'OR',
                keyHeld('e'),
                logicOp(
                  'OR',
                  keyHeld('c'),
                  { type: 'craft_gamepad_button', fields: { PAD: '0', BTN: 'b' } }
                )
              )
            ),
            [
              vset(VAR_BEAM_CD, num(34)),
              {
                type: 'craft_draw_lightning',
                fields: { COLOR: '9' },
                inputs: {
                  X1: { block: prop('player', 'x') },
                  Y1: { block: prop('player', 'y') },
                  X2: {
                    block: mathOp(
                      'ADD',
                      { block: prop('player', 'x') },
                      {
                        block: {
                          type: 'logic_ternary',
                          inputs: {
                            IF: { block: cmp('EQ', { block: vget(VAR_FACING) }, num(180)) },
                            THEN: num(-96),
                            ELSE: num(96),
                          },
                        },
                      }
                    ),
                  },
                  Y2: { block: prop('player', 'y') },
                  W: num(2),
                  JITTER: num(7),
                  SEC: num(0.18),
                },
              },
              shake(3, 0.12),
              sfx('laser'),
              fireBullet('player', 'ast-demo-bullet', 'bullet', { block: vget(VAR_FACING) }, 6.8, 0.35),
            ]
          ),
        ]),
        x: 560,
        y: 24,
      },
    ],
  },
});

// ── MODULE 2: Enemies (mod:enemies) — Turret AI, Boss HP & Combat Collisions ──
export const STARTER_ENEMIES_JSON = JSON.stringify({
  variables: DEMO_VARIABLES,
  blocks: {
    languageVersion: 0,
    blocks: [
      // Enemy Turret & Boss aimed firing every 1.6s
      {
        ...chain([
          { type: 'craft_event_tick' },
          {
            type: 'craft_every_n_seconds',
            inputs: {
              SEC: num(1.6),
              DO: {
                block: chain([
                  buildEnemyShootBlock('turret1'),
                  buildEnemyShootBlock('turret2'),
                  buildEnemyShootBlock('boss'),
                ]),
              },
            },
          },
        ]),
        x: 24,
        y: 24,
      },
      // Player bullet hits regular enemy
      {
        ...chain([
          { type: 'craft_event_collision', fields: { TAG_A: 'bullet', TAG_B: 'enemy' } },
          { type: 'craft_remove_actor_expr', inputs: { ACTOR: { block: colActor('a') } } },
          { type: 'craft_remove_actor_expr', inputs: { ACTOR: { block: colActor('b') } } },
          vchange(VAR_SCORE, 250),
          vchange(VAR_KILLS, 1),
          hitstop(0.03),
          shake(3, 0.14),
          sfx('explosion'),
        ]),
        x: 24,
        y: 260,
      },
      // Player bullet hits Boss (multi-HP bar, flash, explosion at 0!)
      {
        ...chain([
          { type: 'craft_event_collision', fields: { TAG_A: 'bullet', TAG_B: 'boss' } },
          { type: 'craft_remove_actor_expr', inputs: { ACTOR: { block: colActor('a') } } },
          { type: 'craft_actor_flash', fields: { ACTOR: 'boss', COLOR: '2' }, inputs: { SEC: num(0.1) } },
          burstActor('boss', 'sparks', '5', 8),
          vchange(VAR_BOSS_HP, -1),
          vchange(VAR_SCORE, 100),
          shake(2, 0.08),
          sfx('explosion'),
          ifDo(cmp('LTE', { block: vget(VAR_BOSS_HP) }, num(0)), [
            burstActor('boss', 'fire', '4', 24),
            burstActor('boss', 'confetti', '5', 16),
            { type: 'craft_remove_actor', fields: { ACTOR: 'boss' } },
            vchange(VAR_SCORE, 2000),
            hitstop(0.08),
            flash('2', 0.25),
            shake(7, 0.35),
            sfx('powerup'),
            say('player', 'BOSS DOWN! +2000', 2.4),
          ]),
        ]),
        x: 420,
        y: 24,
      },
      // Enemy shot hits Player (uses i-frames!)
      {
        ...chain([
          { type: 'craft_event_collision', fields: { TAG_A: 'player', TAG_B: 'enemy_shot' } },
          { type: 'craft_remove_actor_expr', inputs: { ACTOR: { block: colActor('b') } } },
          buildDamagePlayerBlock(),
        ]),
        x: 840,
        y: 24,
      },
      // Player touches Enemy body (uses i-frames!)
      {
        ...chain([
          { type: 'craft_event_collision', fields: { TAG_A: 'player', TAG_B: 'enemy' } },
          buildDamagePlayerBlock(),
        ]),
        x: 840,
        y: 290,
      },
      // Player touches Boss body (uses i-frames!)
      {
        ...chain([
          { type: 'craft_event_collision', fields: { TAG_A: 'player', TAG_B: 'boss' } },
          buildDamagePlayerBlock(),
        ]),
        x: 840,
        y: 520,
      },
    ],
  },
});

// ── MODULE 3: HUD (mod:hud) — Fixed Screen HP, Score, Coins & Boss Bar ──
export const STARTER_HUD_JSON = JSON.stringify({
  variables: DEMO_VARIABLES,
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        ...chain([
          { type: 'craft_event_tick' },
          { type: 'craft_clear_drawings' },
          {
            type: 'craft_draw_hud_bar',
            fields: { COLOR: '7' },
            inputs: {
              X: num(8),
              Y: num(8),
              W: num(54),
              H: num(7),
              VAL: { block: vget(VAR_HP) },
              MAX: { block: vget(VAR_MAX_HP) },
            },
          },
          {
            type: 'craft_draw_hud_text',
            fields: { COLOR: '2' },
            inputs: {
              TEXT: { block: textJoin([txt('SCR '), { block: vget(VAR_SCORE) }]) },
              X: num(68),
              Y: num(15),
              SIZE: num(9),
            },
          },
          {
            type: 'craft_draw_hud_text',
            fields: { COLOR: '5' },
            inputs: {
              TEXT: { block: textJoin([txt('C:'), { block: vget(VAR_COINS) }]) },
              X: num(148),
              Y: num(15),
              SIZE: num(9),
            },
          },
          ifDo(
            logicOp(
              'AND',
              { type: 'craft_actor_exists', fields: { ACTOR: 'boss' } },
              cmp(
                'LT',
                { type: 'craft_distance_actors', fields: { ACTOR_A: 'player', ACTOR_B: 'boss' } },
                num(260)
              )
            ),
            [
              {
                type: 'craft_draw_hud_text',
                fields: { COLOR: '3' },
                inputs: { TEXT: txt('BOSS'), X: num(212), Y: num(15), SIZE: num(9) },
              },
              {
                type: 'craft_draw_hud_bar',
                fields: { COLOR: '3' },
                inputs: {
                  X: num(244),
                  Y: num(8),
                  W: num(68),
                  H: num(7),
                  VAL: { block: vget(VAR_BOSS_HP) },
                  MAX: num(10),
                },
              },
            ]
          ),
        ]),
        x: 24,
        y: 24,
      },
    ],
  },
});

// ── SCENE 1 (scene_1): Clean Level Orchestrator importing reusable modules ──
export const STARTER_BLOCKLY_JSON = JSON.stringify({
  variables: DEMO_VARIABLES,
  blocks: {
    languageVersion: 0,
    blocks: [
      // 1. START: Import reusable modules, init vars, camera, checkpoint & patrols
      {
        ...chain([
          { type: 'craft_event_start' },
          importScript('mod:controls'),
          importScript('mod:enemies'),
          importScript('mod:hud'),
          { type: 'craft_set_bg_color', fields: { COLOR: '0' } },
          vset(VAR_SCORE, num(0)),
          vset(VAR_MAX_HP, num(5)),
          vset(VAR_HP, num(5)),
          vset(VAR_COINS, num(0)),
          vset(VAR_KILLS, num(0)),
          vset(VAR_BOSS_HP, num(10)),
          vset(VAR_FACING, num(0)),
          vset(VAR_FIRE_CD, num(0)),
          vset(VAR_BEAM_CD, num(0)),
          { type: 'craft_set_actor_gravity', fields: { ACTOR: 'player' }, inputs: { GRAVITY: num(0.3) } },
          {
            type: 'craft_camera_follow',
            fields: { ACTOR: 'player', CLAMP: 'ON' },
            inputs: { SMOOTH: num(0.16) },
          },
          { type: 'craft_camera_lookahead', inputs: { PX: num(38) } },
          {
            type: 'craft_set_checkpoint',
            fields: { NAME: 'start' },
            inputs: { X: num(48), Y: num(200) },
          },
          // Moving ferry platform over the mid-level plasma trench
          { type: 'craft_set_actor_platform', fields: { ACTOR: 'lift1', MODE: 'oneway' } },
          {
            type: 'craft_actor_patrol',
            fields: { ACTOR: 'lift1' },
            inputs: { X1: num(496), Y1: num(176), X2: num(572), Y2: num(176), SPEED: num(1.1) },
          },
          // Enemy walker patrols & Boss patrol
          {
            type: 'craft_actor_patrol',
            fields: { ACTOR: 'walker1' },
            inputs: { X1: num(284), Y1: num(200), X2: num(380), Y2: num(200), SPEED: num(0.95) },
          },
          {
            type: 'craft_actor_patrol',
            fields: { ACTOR: 'walker2' },
            inputs: { X1: num(604), Y1: num(200), X2: num(688), Y2: num(200), SPEED: num(1.15) },
          },
          {
            type: 'craft_actor_patrol',
            fields: { ACTOR: 'boss' },
            inputs: { X1: num(864), Y1: num(194), X2: num(944), Y2: num(194), SPEED: num(1.25) },
          },
          say('player', 'SPACE JUMP · F SHOOT · E BEAM', 3.2),
        ]),
        x: 24,
        y: 24,
      },
      // 2. Coin pickup (+100 score)
      {
        ...chain([
          { type: 'craft_event_collision', fields: { TAG_A: 'player', TAG_B: 'coin' } },
          { type: 'craft_remove_actor_expr', inputs: { ACTOR: { block: colActor('b') } } },
          vchange(VAR_SCORE, 100),
          vchange(VAR_COINS, 1),
          burstActor('player', 'sparks', '5', 8, -4),
          sfx('coin'),
        ]),
        x: 520,
        y: 24,
      },
      // 3. Goal Trophy reached!
      {
        ...chain([
          { type: 'craft_event_collision', fields: { TAG_A: 'player', TAG_B: 'goal' } },
          { type: 'craft_remove_actor_expr', inputs: { ACTOR: { block: colActor('b') } } },
          vchange(VAR_SCORE, 1000),
          burstActor('player', 'confetti', '5', 24, -6),
          flash('2', 0.2),
          sfx('powerup'),
          say('player', 'STAGE CLEAR!', 3.5),
        ]),
        x: 520,
        y: 220,
      },
    ],
  },
});

export function createStarterPlatformerSnapshot(): StoreCartridgeSnapshot {
  const now = Date.now();
  const sheetW = 96;
  const sheetH = 16;
  const buildTileSheetFrame = (waterGrid: string[], deepWaterGrid: string[]) => {
    const px = new Array<number>(sheetW * sheetH).fill(-1);
    paintTileIntoSheet(px, sheetW, 0, TILE_GRASS_DIRT);
    paintTileIntoSheet(px, sheetW, 1, TILE_BRICK);
    paintTileIntoSheet(px, sheetW, 2, waterGrid);
    paintTileIntoSheet(px, sheetW, 3, TILE_PLATFORM);
    paintTileIntoSheet(px, sheetW, 4, TILE_DIRT_DEEP);
    paintTileIntoSheet(px, sheetW, 5, deepWaterGrid);
    return px;
  };
  const tileSheetPixels = buildTileSheetFrame(TILE_WATER, TILE_WATER_DEEP);
  const tileSheetPixels2 = buildTileSheetFrame(TILE_WATER_FRAME_2, TILE_WATER_DEEP_FRAME_2);
  const tileSheetPixels3 = buildTileSheetFrame(TILE_WATER_FRAME_3, TILE_WATER_DEEP_FRAME_3);

  const heroAsset: ProjectAsset = {
    id: 'ast-demo-hero',
    kind: 'sprite',
    name: 'Hero',
    width: 16,
    height: 16,
    layers: [{ id: 'l1', name: 'Body', visible: true, pixelsRle: encodeInt8PixelsRle(HERO_FRAME_1) }],
    frames: [
      [{ id: 'l1', name: 'Run 1', visible: true, pixelsRle: encodeInt8PixelsRle(HERO_FRAME_1) }],
      [{ id: 'l1', name: 'Run 2', visible: true, pixelsRle: encodeInt8PixelsRle(HERO_FRAME_2) }],
    ],
    animFps: 8,
    animStates: [
      { id: 'idle', name: 'Idle', startFrame: 0, endFrame: 1, fps: 6, loop: true },
    ],
    hitbox: {
      x: 2,
      y: 1,
      w: 11,
      h: 15,
    },
    anchor: { x: 15, y: 8 },
    updatedAtMs: now,
  };

  const bulletAsset: ProjectAsset = {
    id: 'ast-demo-bullet',
    kind: 'sprite',
    name: 'Plasma Bolt',
    width: 16,
    height: 16,
    layers: [{ id: 'l1', name: 'Bolt', visible: true, pixelsRle: encodeInt8PixelsRle(BULLET_FRAME_1) }],
    hitbox: { x: 3, y: 6, w: 12, h: 4 },
    updatedAtMs: now,
  };

  const enemyShotAsset: ProjectAsset = {
    id: 'ast-demo-enemy-shot',
    kind: 'sprite',
    name: 'Enemy Orb',
    width: 16,
    height: 16,
    layers: [{ id: 'l1', name: 'Orb', visible: true, pixelsRle: encodeInt8PixelsRle(ENEMY_SHOT_FRAME_1) }],
    hitbox: { x: 5, y: 5, w: 6, h: 6 },
    updatedAtMs: now,
  };

  const walkerAsset: ProjectAsset = {
    id: 'ast-demo-walker',
    kind: 'sprite',
    name: 'Walker Bot',
    width: 16,
    height: 16,
    layers: [{ id: 'l1', name: 'Bot', visible: true, pixelsRle: encodeInt8PixelsRle(WALKER_FRAME_1) }],
    frames: [
      [{ id: 'l1', name: 'Walk 1', visible: true, pixelsRle: encodeInt8PixelsRle(WALKER_FRAME_1) }],
      [{ id: 'l1', name: 'Walk 2', visible: true, pixelsRle: encodeInt8PixelsRle(WALKER_FRAME_2) }],
    ],
    animFps: 5,
    animStates: [
      { id: 'idle', name: 'Idle', startFrame: 0, endFrame: 1, fps: 5, loop: true },
    ],
    hitbox: { x: 2, y: 2, w: 12, h: 13 },
    updatedAtMs: now,
  };

  const turretAsset: ProjectAsset = {
    id: 'ast-demo-turret',
    kind: 'sprite',
    name: 'Auto Turret',
    width: 16,
    height: 16,
    layers: [{ id: 'l1', name: 'Turret', visible: true, pixelsRle: encodeInt8PixelsRle(TURRET_FRAME_1) }],
    frames: [
      [{ id: 'l1', name: 'Scan 1', visible: true, pixelsRle: encodeInt8PixelsRle(TURRET_FRAME_1) }],
      [{ id: 'l1', name: 'Scan 2', visible: true, pixelsRle: encodeInt8PixelsRle(TURRET_FRAME_2) }],
    ],
    animFps: 3,
    animStates: [
      { id: 'idle', name: 'Idle', startFrame: 0, endFrame: 1, fps: 3, loop: true },
    ],
    hitbox: { x: 2, y: 2, w: 12, h: 12 },
    anchor: { x: 1, y: 6 },
    updatedAtMs: now,
  };

  const bossAsset: ProjectAsset = {
    id: 'ast-demo-boss',
    kind: 'sprite',
    name: 'Core Guardian',
    width: 16,
    height: 16,
    layers: [{ id: 'l1', name: 'Boss', visible: true, pixelsRle: encodeInt8PixelsRle(BOSS_FRAME_1) }],
    frames: [
      [{ id: 'l1', name: 'Core 1', visible: true, pixelsRle: encodeInt8PixelsRle(BOSS_FRAME_1) }],
      [{ id: 'l1', name: 'Core 2', visible: true, pixelsRle: encodeInt8PixelsRle(BOSS_FRAME_2) }],
    ],
    animFps: 4,
    animStates: [
      { id: 'idle', name: 'Idle', startFrame: 0, endFrame: 1, fps: 4, loop: true },
    ],
    hitbox: { x: 1, y: 1, w: 14, h: 14 },
    anchor: { x: 2, y: 5 },
    updatedAtMs: now,
  };

  const liftAsset: ProjectAsset = {
    id: 'ast-demo-lift',
    kind: 'sprite',
    name: 'Hover Lift',
    width: 16,
    height: 16,
    layers: [{ id: 'l1', name: 'Lift', visible: true, pixelsRle: encodeInt8PixelsRle(LIFT_FRAME_1) }],
    hitbox: { x: 0, y: 4, w: 16, h: 6 },
    updatedAtMs: now,
  };

  const coinAsset: ProjectAsset = {
    id: 'ast-demo-coin',
    kind: 'sprite',
    name: 'Gold Coin',
    width: 16,
    height: 16,
    layers: [{ id: 'l1', name: 'Coin', visible: true, pixelsRle: encodeInt8PixelsRle(COIN_FRAME_1) }],
    frames: [
      [{ id: 'l1', name: 'Spin 1', visible: true, pixelsRle: encodeInt8PixelsRle(COIN_FRAME_1) }],
      [{ id: 'l1', name: 'Spin 2', visible: true, pixelsRle: encodeInt8PixelsRle(COIN_FRAME_2) }],
    ],
    animFps: 6,
    animStates: [
      { id: 'idle', name: 'Idle', startFrame: 0, endFrame: 1, fps: 6, loop: true },
    ],
    updatedAtMs: now,
  };

  const goalAsset: ProjectAsset = {
    id: 'ast-demo-goal',
    kind: 'sprite',
    name: 'Goal Trophy',
    width: 16,
    height: 16,
    layers: [{ id: 'l1', name: 'Trophy', visible: true, pixelsRle: encodeInt8PixelsRle(GOAL_FRAME_1) }],
    frames: [
      [{ id: 'l1', name: 'Shine 1', visible: true, pixelsRle: encodeInt8PixelsRle(GOAL_FRAME_1) }],
      [{ id: 'l1', name: 'Shine 2', visible: true, pixelsRle: encodeInt8PixelsRle(GOAL_FRAME_2) }],
    ],
    animFps: 4,
    animStates: [
      { id: 'idle', name: 'Idle', startFrame: 0, endFrame: 1, fps: 4, loop: true },
    ],
    updatedAtMs: now,
  };

  const tileSheetAsset: ProjectAsset = {
    id: 'ast-demo-tiles',
    kind: 'tile',
    name: 'World Tiles',
    width: sheetW,
    height: sheetH,
    layers: [
      {
        id: 'l1',
        name: 'Sheet',
        visible: true,
        pixelsRle: encodeInt8PixelsRle(tileSheetPixels),
      },
    ],
    frames: [
      [
        {
          id: 'l1',
          name: 'Wave 1',
          visible: true,
          pixelsRle: encodeInt8PixelsRle(tileSheetPixels),
        },
      ],
      [
        {
          id: 'l1',
          name: 'Wave 2',
          visible: true,
          pixelsRle: encodeInt8PixelsRle(tileSheetPixels2),
        },
      ],
      [
        {
          id: 'l1',
          name: 'Wave 3',
          visible: true,
          pixelsRle: encodeInt8PixelsRle(tileSheetPixels3),
        },
      ],
    ],
    animFps: 4,
    updatedAtMs: now,
  };

  // 3.2-screen scrolling action level (64x15 tiles = 1024x240 in 320x240 4:3 viewport)
  const cols = 64;
  const rows = 15;
  const tiles = new Array<number>(cols * rows).fill(0);
  const solid = new Array<number>(cols * rows).fill(0);
  const palette = [
    'ast-demo-tiles__t0', // 1 = Industrial Ground (with grass top)
    'ast-demo-tiles__t1', // 2 = Riveted Bunker Wall
    'ast-demo-tiles__t2', // 3 = Animated Plasma Water Surface
    'ast-demo-tiles__t3', // 4 = One-Way Girder Platform
    'ast-demo-tiles__t4', // 5 = Deep Sub-Surface Ground (no grass)
    'ast-demo-tiles__t5', // 6 = Animated Deep Water Body (no surface foam/seam)
  ];

  const setCell = (c: number, r: number, tileVal: number, zoneCode: number) => {
    if (c < 0 || c >= cols || r < 0 || r >= rows) return;
    const idx = r * cols + c;
    tiles[idx] = tileVal;
    solid[idx] = zoneCode;
  };

  // Ground row 13 (grass top) & row 14 (deep stone/dirt), with seamless two-row water trenches
  for (let c = 0; c < cols; c++) {
    if ((c >= 12 && c <= 16) || (c >= 30 && c <= 36)) {
      setCell(c, 13, 3, 2); // Water surface
      setCell(c, 14, 6, 2); // Deep water body
    } else {
      setCell(c, 13, 1, 1); // Top ground with grass
      setCell(c, 14, 5, 1); // Deep ground (no grass)
    }
  }

  // Sector 1: Bunker steps & bridge over Trench 1
  setCell(8, 12, 2, 1);
  setCell(9, 12, 2, 1);
  setCell(9, 11, 2, 1);
  for (let c = 12; c <= 16; c++) setCell(c, 10, 4, 4);

  // Sector 2: Multi-tier combat corridor + Turret deck
  for (let c = 21; c <= 24; c++) setCell(c, 10, 4, 4);
  setCell(27, 12, 2, 1);
  setCell(28, 12, 2, 1);
  setCell(28, 11, 2, 1);

  // High bonus girder above Trench 2 (crossed by moving lift1 below)
  for (let c = 32; c <= 34; c++) setCell(c, 9, 4, 4);

  // Sector 3: Boss Arena flank girders & Goal dais
  for (let c = 48; c <= 51; c++) setCell(c, 10, 4, 4);
  for (let c = 55; c <= 57; c++) setCell(c, 10, 4, 4);
  setCell(60, 12, 2, 1);
  setCell(61, 12, 2, 1);
  setCell(62, 12, 2, 1);

  const sceneObjects: SceneObjectPlacement[] = [
    { id: 'obj-player', name: 'player', assetId: 'ast-demo-hero', x: 48, y: 200, tag: 'player', size: 16 },
    { id: 'obj-walker1', name: 'walker1', assetId: 'ast-demo-walker', x: 320, y: 200, tag: 'enemy', size: 16 },
    { id: 'obj-turret1', name: 'turret1', assetId: 'ast-demo-turret', x: 376, y: 152, tag: 'enemy', size: 16 },
    { id: 'obj-lift1', name: 'lift1', assetId: 'ast-demo-lift', x: 528, y: 176, tag: 'platform', size: 32 },
    { id: 'obj-walker2', name: 'walker2', assetId: 'ast-demo-walker', x: 640, y: 200, tag: 'enemy', size: 16 },
    { id: 'obj-turret2', name: 'turret2', assetId: 'ast-demo-turret', x: 808, y: 152, tag: 'enemy', size: 16 },
    { id: 'obj-boss', name: 'boss', assetId: 'ast-demo-boss', x: 912, y: 194, tag: 'boss', size: 28 },
    { id: 'obj-coin1', name: 'coin1', assetId: 'ast-demo-coin', x: 104, y: 180, tag: 'coin', size: 16 },
    { id: 'obj-coin2', name: 'coin2', assetId: 'ast-demo-coin', x: 232, y: 140, tag: 'coin', size: 16 },
    { id: 'obj-coin3', name: 'coin3', assetId: 'ast-demo-coin', x: 360, y: 140, tag: 'coin', size: 16 },
    { id: 'obj-coin4', name: 'coin4', assetId: 'ast-demo-coin', x: 536, y: 124, tag: 'coin', size: 16 },
    { id: 'obj-coin5', name: 'coin5', assetId: 'ast-demo-coin', x: 792, y: 140, tag: 'coin', size: 16 },
    { id: 'obj-goal', name: 'goal', assetId: 'ast-demo-goal', x: 984, y: 184, tag: 'goal', size: 16 },
  ];

  const sceneTriggers: SceneTriggerZone[] = [
    {
      id: 'trg-cp1',
      name: 'cp_sector2',
      kind: 'checkpoint',
      x: 280,
      y: 160,
      w: 28,
      h: 48,
      once: true,
    },
    {
      id: 'trg-cp2',
      name: 'cp_boss',
      kind: 'checkpoint',
      x: 708,
      y: 160,
      w: 28,
      h: 48,
      once: true,
    },
    {
      id: 'trg-boss-lock',
      name: 'boss_arena',
      kind: 'camera_lock',
      x: 704,
      y: 0,
      w: 320,
      h: 240,
    },
  ];

  const sceneTilemap = encodeSceneTilemap(
    cols,
    rows,
    palette,
    tiles,
    solid,
    sceneObjects,
    undefined,
    sceneTriggers
  );
  const backdropLayers = buildRetroParallaxBackdropLayers();
  const backdrop = backdropLayers.composed;

  const backdropAsset: ProjectAsset = {
    id: 'ast-demo-backdrop',
    kind: 'backdrop',
    name: 'Twilight Mountains',
    width: backdrop.width,
    height: backdrop.height,
    layers: backdrop.layers,
    updatedAtMs: now,
  };

  const skyAsset: ProjectAsset = {
    id: 'ast-demo-sky',
    kind: 'backdrop',
    name: 'Twilight Sky',
    width: backdropLayers.sky.width,
    height: backdropLayers.sky.height,
    layers: backdropLayers.sky.layers,
    updatedAtMs: now,
  };

  const cloudsAsset: ProjectAsset = {
    id: 'ast-demo-clouds',
    kind: 'backdrop',
    name: 'Drifting Clouds',
    width: backdropLayers.clouds.width,
    height: backdropLayers.clouds.height,
    layers: backdropLayers.clouds.layers,
    updatedAtMs: now,
  };

  const mountainsAsset: ProjectAsset = {
    id: 'ast-demo-mountains',
    kind: 'backdrop',
    name: 'Mountain Ridges',
    width: backdropLayers.mountains.width,
    height: backdropLayers.mountains.height,
    layers: backdropLayers.mountains.layers,
    updatedAtMs: now,
  };

  const sfxAssets: ProjectAsset[] = [
    { id: 'ast-demo-sfx-jump', kind: 'sfx', name: 'Jump', sfxKind: 'jump', sfxParams: { ...SFX_PRESETS.jump }, updatedAtMs: now },
    { id: 'ast-demo-sfx-coin', kind: 'sfx', name: 'Coin', sfxKind: 'coin', sfxParams: { ...SFX_PRESETS.coin }, updatedAtMs: now },
    { id: 'ast-demo-sfx-laser', kind: 'sfx', name: 'Plasma Shot', sfxKind: 'laser', sfxParams: { ...SFX_PRESETS.laser }, updatedAtMs: now },
    { id: 'ast-demo-sfx-explosion', kind: 'sfx', name: 'Explosion', sfxKind: 'explosion', sfxParams: { ...SFX_PRESETS.explosion }, updatedAtMs: now },
    { id: 'ast-demo-sfx-powerup', kind: 'sfx', name: 'Goal Fanfare', sfxKind: 'powerup', sfxParams: { ...SFX_PRESETS.powerup }, updatedAtMs: now },
    { id: 'ast-demo-sfx-bounce', kind: 'sfx', name: 'Splash', sfxKind: 'bounce', sfxParams: { ...SFX_PRESETS.bounce }, updatedAtMs: now },
  ];

  const stageConfig = {
    bgColorIndex: 0,
    copperEnabled: false,
    spriteSpeed: 4,
    bounceEnabled: false,
    ehbShadows: false,
  };

  const codeAsset: ProjectAsset = {
    id: 'ast-demo-blocks',
    kind: 'code',
    name: 'Pixel Runner Logic',
    blocklyJson: STARTER_BLOCKLY_JSON,
    stageConfig,
    updatedAtMs: now,
  };

  return {
    title: 'Pixel Runner',
    spriteSize: 16,
    spritePixels: HERO_FRAME_1,
    spriteLayers: heroAsset.layers,
    backdrop,
    assets: [
      heroAsset,
      bulletAsset,
      enemyShotAsset,
      walkerAsset,
      turretAsset,
      bossAsset,
      liftAsset,
      coinAsset,
      goalAsset,
      tileSheetAsset,
      backdropAsset,
      skyAsset,
      cloudsAsset,
      mountainsAsset,
      ...sfxAssets,
      codeAsset,
    ],
    stageConfig,
    projectConfig: {
      version: '0.2.0',
      coderName: 'PULSAR Crew',
      credits: 'Turrican 0.2 — Playable 16-bit Run-&-Gun Showcase',
      description:
        'Armored cyber-bot action demo! Arrows/WASD move, Space jump, F/X/J plasma cannon, E/C lightning beam. Features patrolling bots, firing turrets, moving hover lift, checkpoints, camera-lock boss arena & live HUD.',
      stageWidth: 320,
      stageHeight: 240,
      stageGrid: false,
      scenes: [
        {
          id: 'scene_1',
          name: 'Sector 1',
          bgColorIndex: 0,
          backdropAssetId: 'ast-demo-backdrop',
          parallaxX: 35,
          parallaxLayers: [
            { assetId: 'ast-demo-sky', parallaxX: 5, parallaxY: 0 },
            { assetId: 'ast-demo-clouds', parallaxX: 16, parallaxY: 0, driftX: 8 },
            { assetId: 'ast-demo-mountains', parallaxX: 35, parallaxY: 0 },
          ],
        },
      ],
      activeSceneId: 'scene_1',
      startSceneId: 'scene_1',
    },
    blocklyWorkspaces: {
      'mod:controls': STARTER_CONTROLS_JSON,
      'mod:enemies': STARTER_ENEMIES_JSON,
      'mod:hud': STARTER_HUD_JSON,
      scene_1: STARTER_BLOCKLY_JSON,
    },
    ...(sceneTilemap ? { tilemaps: { scene_1: sceneTilemap } } : {}),
  };
}
