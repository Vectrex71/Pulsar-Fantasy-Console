import { encodeInt8PixelsRle } from './layerCodec';
import { SFX_PRESETS } from './sfxSynth';
import { encodeSceneTilemap, TILE_SIZE } from './tilemapCodec';
import type {
  CartridgeBackdrop,
  ProjectAsset,
  SceneObjectPlacement,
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

// Crisp 16x16 Hero Sprite (2-frame idle bounce)
const HERO_FRAME_1 = parseSpritePattern([
  '....kkkkkk......',
  '...krrrrrrk.....',
  '..krrrrrrrrk....',
  '..krrwwwwrrk....',
  '..krwccccwrk....',
  '..krrwwwwrrk....',
  '...kkkkkkkk.....',
  '...kuuuuuuk.....',
  '..kuyyyyyyuk....',
  '..kuyyyyyyuk....',
  '..k.uuuuuu.k....',
  '....kuuuuk......',
  '...kdd..ddk.....',
  '...kdd..ddk.....',
  '..ksssk.ksssk...',
  '..kkkk...kkkk...',
]);

const HERO_FRAME_2 = parseSpritePattern([
  '................',
  '....kkkkkk......',
  '...krrrrrrk.....',
  '..krrrrrrrrk....',
  '..krrwwwwrrk....',
  '..krwccccwrk....',
  '..krrwwwwrrk....',
  '...kkkkkkkk.....',
  '...kuuuuuuk.....',
  '..kuyyyyyyuk....',
  '..kuyyyyyyuk....',
  '....uuuuuu......',
  '...kdd..ddk.....',
  '..kddk..kddk....',
  '..ksssk..ksssk..',
  '..kkkk....kkkk..',
]);

// Spinning 16x16 Gold Coin (2-frame)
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

// Tile #0: Grass & Dirt Ground
const TILE_GRASS_DIRT = [
  'llllllllllllllll',
  'lglglglglglglglg',
  'gggggggggggggggg',
  'ghghghghghghghgh',
  'zzzzzxzzzzxzzzzz',
  'zxzxzzzxzzzxzzxz',
  'zzzzzzzxzzzzxzzz',
  'zzxzzxzzzzzzzzxz',
  'zzzzzzzzzxzzzzzz',
  'zxzzzzxzzzzxzxzz',
  'zzzzzzzzzzzzzzzz',
  'zzxzzzzxzzxzzzzz',
  'zzzzxzzzzzzzzxzz',
  'zxzxzzzxzzzzzzzz',
  'zzzzzzzzzzxzzxzz',
  'zzzzxzzzzzzzzzzz',
];

// Tile #1: Stone Brick Wall
const TILE_BRICK = [
  'nnnnnnnnnnnnnnnn',
  'nsssssssnssssssn',
  'nsmmmmmmnsmmmmmn',
  'nsmmmmddnsmmmmmn',
  'nsmdddddnndddddn',
  'nnnnnnnnnnnnnnnn',
  'nmmmnsssssssnmmn',
  'nmmmnmmmmmmmnmmn',
  'ndddnmmmmmmmnmmn',
  'ndddndddddddnddn',
  'nnnnnnnnnnnnnnnn',
  'nsssssssnssssssn',
  'nsmmmmmmnsmmmmmn',
  'nsmdddddnmmddddn',
  'ndddddddnddddddn',
  'nnnnnnnnnnnnnnnn',
];

// Tile #2: Shimmering Water (3-frame animated wave cycle)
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
  'bkkbbkkbbkkbbkkb',
  'bbbbbbbbbbbbbbbb',
  'bbbbbbbbbbbbbbbb',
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
  'bbkkbbkkbbkkbbkk',
  'bbbbbbbbbbbbbbbb',
  'bbbbbbbbbbbbbbbb',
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
  'kbbkkbbkkbbkkbbk',
  'bbbbbbbbbbbbbbbb',
  'bbbbbbbbbbbbbbbb',
];

// Tile #3: One-Way Platform Ledge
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
 * Generates an authentic 320x180 16-bit seamless Copper-sky & Mountain parallax backdrop
 * using EHB-64 indices (0..63), Bayer 2x2 ordered dithering, stars, crescent moon,
 * wrapping clouds, distant mountain peaks, and foreground pine hills.
 */
function buildRetroParallaxBackdrop(): CartridgeBackdrop {
  const width = 320;
  const height = 180;
  const px = new Int8Array(width * height);

  // Ordered 2x2 Bayer matrix thresholds (0..3)
  const bayer = [
    [0, 2],
    [3, 1],
  ];

  // Twilight Amiga Copper Sky stops: EHB indices
  // 0: Void Black (#10141F)
  // 33: Studio Blue EHB 50% (#002A55)
  // 43: Indigo Depth EHB 50% (#2A2266)
  // 60: Royal Plum EHB 50% (#3B194C)
  // 53: Rust Copper EHB 50% (#5D3619)
  // 54: Ochre Sand EHB 50% (#6E552A)
  const skyBands: Array<{ yStart: number; colorA: number; colorB: number; ditherRows: number }> = [
    { yStart: 0, colorA: 0, colorB: 33, ditherRows: 6 },
    { yStart: 26, colorA: 33, colorB: 43, ditherRows: 6 },
    { yStart: 56, colorA: 43, colorB: 60, ditherRows: 6 },
    { yStart: 88, colorA: 60, colorB: 53, ditherRows: 6 },
    { yStart: 120, colorA: 53, colorB: 54, ditherRows: 6 },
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
      px[y * width + x] = c;
    }
  }

  const putWrap = (x: number, y: number, color: number) => {
    if (y < 0 || y >= height) return;
    const wx = ((x % width) + width) % width;
    px[y * width + wx] = color;
  };

  // Twinkling twilight starfield
  const stars: Array<[number, number, number, boolean]> = [
    [18, 9, 2, true],
    [44, 17, 26, false],
    [71, 8, 48, false],
    [98, 22, 23, true],
    [131, 12, 26, false],
    [164, 19, 2, false],
    [188, 7, 48, false],
    [214, 24, 26, true],
    [240, 14, 2, false],
    [292, 11, 23, false],
    [309, 29, 48, false],
    [56, 39, 48, false],
    [117, 35, 26, false],
    [203, 41, 48, false],
  ];
  for (const [sx, sy, col, twinkle] of stars) {
    putWrap(sx, sy, col);
    if (twinkle) {
      putWrap(sx - 1, sy, 48);
      putWrap(sx + 1, sy, 48);
      putWrap(sx, sy - 1, 48);
      putWrap(sx, sy + 1, 48);
    }
  }

  // Pixel-art crescent moon in upper right sky
  const moonX = 266;
  const moonY = 24;
  for (let dy = -9; dy <= 9; dy++) {
    for (let dx = -9; dx <= 9; dx++) {
      const distMain = dx * dx + dy * dy;
      const distCut = (dx - 4) * (dx - 4) + (dy + 2) * (dy + 2);
      if (distMain <= 72 && distCut >= 48) {
        putWrap(moonX + dx, moonY + dy, distMain > 52 ? 5 : 23);
      }
    }
  }

  // Seamless pixel clouds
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
          putWrap(cx + dx, cy + dy, col);
        }
      }
    }
  };
  drawCloud(42, 42, 1.0);
  drawCloud(158, 30, 0.85);
  drawCloud(296, 52, 0.9);

  // Seamless periodic distant mountain ridges (period = 320px)
  const twoPi = Math.PI * 2;
  for (let x = 0; x < width; x++) {
    const t = (x / width) * twoPi;
    // Triangle/harmonic mountain peaks that wrap seamlessly at x=0 and x=320
    const ridge1 =
      Math.abs(Math.sin(t * 1.5)) * 28 +
      Math.abs(Math.sin(t * 3 + 0.8)) * 12 +
      Math.sin(t * 2 + 1.4) * 6;
    const peakY = Math.round(118 - ridge1);
    const prevT = (((x - 1 + width) % width) / width) * twoPi;
    const prevY = Math.round(
      118 -
        (Math.abs(Math.sin(prevT * 1.5)) * 28 +
          Math.abs(Math.sin(prevT * 3 + 0.8)) * 12 +
          Math.sin(prevT * 2 + 1.4) * 6)
    );
    const sunwardSlope = peakY <= prevY;

    for (let y = peakY; y < height; y++) {
      if (y - peakY < 5 && peakY < 96) {
        px[y * width + x] = sunwardSlope ? 26 : 16; // Snow cap
      } else {
        px[y * width + x] = sunwardSlope ? 50 : 43; // Slate/Indigo shaded face
      }
    }
  }

  // Seamless nearer rolling green/pine foothills
  for (let x = 0; x < width; x++) {
    const t = (x / width) * twoPi;
    const hillH =
      142 -
      Math.round(
        Math.sin(t * 2 + 0.5) * 8 +
          Math.sin(t * 4 - 0.6) * 4 +
          (x % 14 === 0 || x % 14 === 1 ? 3 : 0)
      );
    for (let y = hillH; y < height; y++) {
      if (y === hillH || y === hillH + 1) {
        px[y * width + x] = 24; // Forest Moss rim
      } else {
        px[y * width + x] = y > 152 ? 51 : 56; // Deep Halfbrite Moss -> Charcoal Pine
      }
    }
  }

  return {
    width,
    height,
    layers: [
      {
        id: 'l1',
        name: 'Twilight Mountains',
        visible: true,
        pixelsRle: encodeInt8PixelsRle(px),
      },
    ],
  };
}

function makeTagCollectibleCheckBlock(
  tag: string,
  sfxName: 'coin' | 'powerup',
  particleStyle: 'sparks' | 'confetti',
  particleCount: number,
  nextBlock?: Record<string, unknown>,
  winSayText?: string
): Record<string, unknown> {
  let doChain: Record<string, unknown> = {
    type: 'craft_particle_burst_actor',
    fields: { STYLE: particleStyle, ACTOR: 'player', COLOR: '5' },
    inputs: {
      COUNT: { shadow: { type: 'math_number', fields: { NUM: particleCount } } },
      DX: { shadow: { type: 'math_number', fields: { NUM: 0 } } },
      DY: { shadow: { type: 'math_number', fields: { NUM: -5 } } },
    },
  };

  if (winSayText) {
    doChain = {
      ...doChain,
      next: {
        block: {
          type: 'craft_actor_say',
          fields: { ACTOR: 'player' },
          inputs: {
            TEXT: { shadow: { type: 'text', fields: { TEXT: winSayText } } },
            SEC: { shadow: { type: 'math_number', fields: { NUM: 3 } } },
          },
        },
      },
    };
  }

  return {
    type: 'controls_if',
    inputs: {
      IF0: {
        block: {
          type: 'craft_touching_tag',
          fields: { ACTOR: 'player', TAG: tag },
        },
      },
      DO0: {
        block: {
          type: 'craft_remove_actor_expr',
          inputs: {
            ACTOR: {
              block: {
                type: 'craft_actor_touching_name',
                fields: { TAG: tag, ACTOR: 'player' },
              },
            },
          },
          next: {
            block: {
              type: 'craft_play_sfx',
              fields: { SFX: sfxName },
              next: {
                block: doChain,
              },
            },
          },
        },
      },
    },
    ...(nextBlock ? { next: { block: nextBlock } } : {}),
  };
}

const waterHazardBlock: Record<string, unknown> = {
  type: 'controls_if',
  inputs: {
    IF0: {
      block: {
        type: 'craft_touching_tile_zone',
        fields: { ACTOR: 'player', ZONE: 'water' },
      },
    },
    DO0: {
      block: {
        type: 'craft_play_sfx',
        fields: { SFX: 'bounce' },
        next: {
          block: {
            type: 'craft_actor_flash',
            fields: { ACTOR: 'player', COLOR: '9' },
            inputs: {
              SEC: { shadow: { type: 'math_number', fields: { NUM: 0.15 } } },
            },
            next: {
              block: {
                type: 'craft_set_actor_pos',
                fields: { ACTOR: 'player' },
                inputs: {
                  X: {
                    block: {
                      type: 'variables_get',
                      fields: { VAR: { id: 'var_start_x' } },
                    },
                  },
                  Y: {
                    block: {
                      type: 'variables_get',
                      fields: { VAR: { id: 'var_start_y' } },
                    },
                  },
                },
                next: {
                  block: {
                    type: 'craft_set_actor_vel',
                    fields: { ACTOR: 'player' },
                    inputs: {
                      VX: { shadow: { type: 'math_number', fields: { NUM: 0 } } },
                      VY: { shadow: { type: 'math_number', fields: { NUM: 0 } } },
                    },
                    next: {
                      block: {
                        type: 'craft_actor_say',
                        fields: { ACTOR: 'player' },
                        inputs: {
                          TEXT: { shadow: { type: 'text', fields: { TEXT: 'SPLASH!' } } },
                          SEC: { shadow: { type: 'math_number', fields: { NUM: 1.2 } } },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};

const goalTagCheckBlock = makeTagCollectibleCheckBlock(
  'goal',
  'powerup',
  'confetti',
  18,
  waterHazardBlock,
  'STAGE CLEAR!'
);
const coinTagCheckBlock = makeTagCollectibleCheckBlock(
  'coin',
  'coin',
  'sparks',
  10,
  goalTagCheckBlock
);

export const STARTER_BLOCKLY_JSON = JSON.stringify({
  variables: [
    { id: 'var_start_x', name: 'startX' },
    { id: 'var_start_y', name: 'startY' },
  ],
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        type: 'craft_event_start',
        x: 24,
        y: 24,
        next: {
          block: {
            type: 'craft_set_bg_color',
            fields: { COLOR: '0' },
            next: {
              block: {
                type: 'craft_set_actor_gravity',
                fields: { ACTOR: 'player' },
                inputs: {
                  GRAVITY: { shadow: { type: 'math_number', fields: { NUM: 0.3 } } },
                },
                next: {
                  block: {
                    type: 'craft_camera_follow',
                    fields: { ACTOR: 'player', CLAMP: 'ON' },
                    inputs: {
                      SMOOTH: { shadow: { type: 'math_number', fields: { NUM: 0.18 } } },
                    },
                    next: {
                      block: {
                        type: 'variables_set',
                        fields: { VAR: { id: 'var_start_x' } },
                        inputs: {
                          VALUE: {
                            block: {
                              type: 'craft_actor_prop',
                              fields: { ACTOR: 'player', PROP: 'x' },
                            },
                          },
                        },
                        next: {
                          block: {
                            type: 'variables_set',
                            fields: { VAR: { id: 'var_start_y' } },
                            inputs: {
                              VALUE: {
                                block: {
                                  type: 'craft_actor_prop',
                                  fields: { ACTOR: 'player', PROP: 'y' },
                                },
                              },
                            },
                            next: {
                              block: {
                                type: 'craft_actor_say',
                                fields: { ACTOR: 'player' },
                                inputs: {
                                  TEXT: {
                                    shadow: { type: 'text', fields: { TEXT: 'COLLECT COINS -> GOAL!' } },
                                  },
                                  SEC: { shadow: { type: 'math_number', fields: { NUM: 2.5 } } },
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      {
        type: 'craft_event_tick',
        x: 24,
        y: 340,
        next: {
          block: {
            type: 'craft_set_actor_vel',
            fields: { ACTOR: 'player' },
            inputs: {
              VX: {
                block: {
                  type: 'math_arithmetic',
                  fields: { OP: 'MULTIPLY' },
                  inputs: {
                    A: { block: { type: 'craft_input_axis', fields: { AXIS: 'horizontal' } } },
                    B: { shadow: { type: 'math_number', fields: { NUM: 2.1 } } },
                  },
                },
              },
              VY: {
                block: { type: 'craft_actor_prop', fields: { ACTOR: 'player', PROP: 'vy' } },
              },
            },
            next: {
              block: {
                type: 'controls_if',
                inputs: {
                  IF0: {
                    block: {
                      type: 'logic_compare',
                      fields: { OP: 'LT' },
                      inputs: {
                        A: { block: { type: 'craft_input_axis', fields: { AXIS: 'horizontal' } } },
                        B: { shadow: { type: 'math_number', fields: { NUM: 0 } } },
                      },
                    },
                  },
                  DO0: {
                    block: {
                      type: 'craft_set_actor_flip',
                      fields: { ACTOR: 'player', AXIS: 'x', STATE: 'ON' },
                    },
                  },
                },
                next: {
                  block: {
                    type: 'controls_if',
                    inputs: {
                      IF0: {
                        block: {
                          type: 'logic_compare',
                          fields: { OP: 'GT' },
                          inputs: {
                            A: { block: { type: 'craft_input_axis', fields: { AXIS: 'horizontal' } } },
                            B: { shadow: { type: 'math_number', fields: { NUM: 0 } } },
                          },
                        },
                      },
                      DO0: {
                        block: {
                          type: 'craft_set_actor_flip',
                          fields: { ACTOR: 'player', AXIS: 'x', STATE: 'OFF' },
                        },
                      },
                    },
                    next: {
                      block: {
                        type: 'controls_if',
                        inputs: {
                          IF0: {
                            block: {
                              type: 'logic_operation',
                              fields: { OP: 'AND' },
                              inputs: {
                                A: {
                                  block: {
                                    type: 'logic_operation',
                                    fields: { OP: 'OR' },
                                    inputs: {
                                      A: { block: { type: 'craft_key_held', fields: { KEY: ' ' } } },
                                      B: {
                                        block: {
                                          type: 'logic_operation',
                                          fields: { OP: 'OR' },
                                          inputs: {
                                            A: { block: { type: 'craft_key_held', fields: { KEY: 'ArrowUp' } } },
                                            B: { block: { type: 'craft_key_held', fields: { KEY: 'w' } } },
                                          },
                                        },
                                      },
                                    },
                                  },
                                },
                                B: { block: { type: 'craft_is_grounded', fields: { ACTOR: 'player' } } },
                              },
                            },
                          },
                          DO0: {
                            block: {
                              type: 'craft_set_actor_vel',
                              fields: { ACTOR: 'player' },
                              inputs: {
                                VX: {
                                  block: { type: 'craft_actor_prop', fields: { ACTOR: 'player', PROP: 'vx' } },
                                },
                                VY: { shadow: { type: 'math_number', fields: { NUM: -5.6 } } },
                              },
                              next: {
                                block: {
                                  type: 'craft_play_sfx',
                                  fields: { SFX: 'jump' },
                                },
                              },
                            },
                          },
                        },
                        next: {
                          block: {
                            type: 'craft_collide_solid_tiles',
                            fields: { ACTOR: 'player' },
                            next: {
                              block: {
                                type: 'craft_keep_in_bounds',
                                fields: { ACTOR: 'player' },
                                next: {
                                  block: coinTagCheckBlock,
                                },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    ],
  },
});

export function createStarterPlatformerSnapshot(): StoreCartridgeSnapshot {
  const now = Date.now();
  const sheetW = 64;
  const sheetH = 16;
  const buildTileSheetFrame = (waterGrid: string[]) => {
    const px = new Array<number>(sheetW * sheetH).fill(-1);
    paintTileIntoSheet(px, sheetW, 0, TILE_GRASS_DIRT);
    paintTileIntoSheet(px, sheetW, 1, TILE_BRICK);
    paintTileIntoSheet(px, sheetW, 2, waterGrid);
    paintTileIntoSheet(px, sheetW, 3, TILE_PLATFORM);
    return px;
  };
  const tileSheetPixels = buildTileSheetFrame(TILE_WATER);
  const tileSheetPixels2 = buildTileSheetFrame(TILE_WATER_FRAME_2);
  const tileSheetPixels3 = buildTileSheetFrame(TILE_WATER_FRAME_3);

  const heroAsset: ProjectAsset = {
    id: 'ast-demo-hero',
    kind: 'sprite',
    name: 'Hero',
    width: 16,
    height: 16,
    layers: [{ id: 'l1', name: 'Body', visible: true, pixelsRle: encodeInt8PixelsRle(HERO_FRAME_1) }],
    frames: [
      [{ id: 'l1', name: 'Frame 1', visible: true, pixelsRle: encodeInt8PixelsRle(HERO_FRAME_1) }],
      [{ id: 'l1', name: 'Frame 2', visible: true, pixelsRle: encodeInt8PixelsRle(HERO_FRAME_2) }],
    ],
    animFps: 8,
    animStates: [
      { id: 'idle', name: 'Idle', startFrame: 0, endFrame: 1, fps: 6, loop: true },
    ],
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

  // 2-screen scrolling Lo-Res world (40x12 tiles = 640x192 in 320x180 viewport)
  const cols = 40;
  const rows = 12;
  const tiles = new Array<number>(cols * rows).fill(0);
  const solid = new Array<number>(cols * rows).fill(0);
  const palette = [
    'ast-demo-tiles__t0', // 1 = Grass/Dirt
    'ast-demo-tiles__t1', // 2 = Brick Wall
    'ast-demo-tiles__t2', // 3 = Water
    'ast-demo-tiles__t3', // 4 = Platform
  ];

  const setCell = (c: number, r: number, tileVal: number, zoneCode: number) => {
    if (c < 0 || c >= cols || r < 0 || r >= rows) return;
    const idx = r * cols + c;
    tiles[idx] = tileVal;
    solid[idx] = zoneCode;
  };

  // Floor rows 10 & 11 with water pit at cols 12..16
  for (let c = 0; c < cols; c++) {
    if (c >= 12 && c <= 16) {
      setCell(c, 10, 3, 2); // Water
      setCell(c, 11, 3, 2); // Water
    } else {
      setCell(c, 10, 1, 1); // Solid grass/dirt
      setCell(c, 11, 1, 1); // Solid grass/dirt
    }
  }

  // Starter brick steps leading up toward water bridge
  setCell(7, 9, 2, 1);
  setCell(8, 9, 2, 1);
  setCell(8, 8, 2, 1);

  // Floating one-way platform bridge above water (Coin 1 sits above center col 14)
  for (let c = 12; c <= 16; c++) {
    setCell(c, 7, 4, 4);
  }

  // Second screen stepping platforms & brick obstacle
  for (let c = 20; c <= 22; c++) {
    setCell(c, 8, 4, 4);
  }
  for (let c = 25; c <= 27; c++) {
    setCell(c, 6, 4, 4);
  }
  setCell(30, 9, 2, 1);
  setCell(30, 8, 2, 1);

  // Brick pedestal & Goal dais near right end
  setCell(36, 9, 2, 1);
  setCell(37, 9, 2, 1);
  setCell(38, 9, 2, 1);

  const sceneObjects: SceneObjectPlacement[] = [
    { id: 'obj-player', name: 'player', assetId: 'ast-demo-hero', x: 48, y: 152, tag: 'player', size: 16 },
    { id: 'obj-coin1', name: 'coin1', assetId: 'ast-demo-coin', x: 232, y: 100, tag: 'coin', size: 16 },
    { id: 'obj-coin2', name: 'coin2', assetId: 'ast-demo-coin', x: 344, y: 116, tag: 'coin', size: 16 },
    { id: 'obj-coin3', name: 'coin3', assetId: 'ast-demo-coin', x: 424, y: 84, tag: 'coin', size: 16 },
    { id: 'obj-goal', name: 'goal', assetId: 'ast-demo-goal', x: 600, y: 136, tag: 'goal', size: 16 },
  ];

  const sceneTilemap = encodeSceneTilemap(cols, rows, palette, tiles, solid, sceneObjects);
  const backdrop = buildRetroParallaxBackdrop();

  const backdropAsset: ProjectAsset = {
    id: 'ast-demo-backdrop',
    kind: 'backdrop',
    name: 'Twilight Mountains',
    width: backdrop.width,
    height: backdrop.height,
    layers: backdrop.layers,
    updatedAtMs: now,
  };

  const sfxAssets: ProjectAsset[] = [
    { id: 'ast-demo-sfx-jump', kind: 'sfx', name: 'Jump', sfxKind: 'jump', sfxParams: { ...SFX_PRESETS.jump }, updatedAtMs: now },
    { id: 'ast-demo-sfx-coin', kind: 'sfx', name: 'Coin', sfxKind: 'coin', sfxParams: { ...SFX_PRESETS.coin }, updatedAtMs: now },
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
    assets: [heroAsset, coinAsset, goalAsset, tileSheetAsset, backdropAsset, ...sfxAssets, codeAsset],
    stageConfig,
    projectConfig: {
      version: '0.1.0',
      coderName: 'PULSAR Crew',
      credits: 'Playable 16-bit Lo-Res Platformer Demo',
      description: 'Chunky 320x180 16-bit Lo-Res platformer with parallax sky, scrolling camera, coins, and water hazards.',
      stageWidth: 320,
      stageHeight: 180,
      stageGrid: false,
      scenes: [
        {
          id: 'scene_1',
          name: 'Level 1',
          bgColorIndex: 0,
          backdropAssetId: 'ast-demo-backdrop',
          parallaxX: 35,
        },
      ],
      activeSceneId: 'scene_1',
      startSceneId: 'scene_1',
    },
    blocklyWorkspaces: {
      scene_1: STARTER_BLOCKLY_JSON,
    },
    ...(sceneTilemap ? { tilemaps: { scene_1: sceneTilemap } } : {}),
  };
}
