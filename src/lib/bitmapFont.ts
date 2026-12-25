import { getEhbColor, getHalfbriteIndex } from './ehbPalette';

export const DEFAULT_FONT_W = 8;
export const DEFAULT_FONT_H = 8;

export const BITMAP_FONT_CHARSET: readonly string[] = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
  '!', '?', '.', ',', ':', ';', '-', '+', '/', '*', '=', '(', ')',
  '[', ']', '#', '@', '%', '&', '$', '"', "'", '<', '>', '_', ' ',
  'Ä', 'Ö', 'Ü',
];

export type BitmapFontPresetId = 'classic' | 'bold' | 'slim' | 'blank';

// Crisp 8x8 16-bit Workbench / Arcade bitmap font (8 rows, MSB = left pixel)
const RAW_CLASSIC_8X8: Record<string, readonly number[]> = {
  ' ': [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
  '!': [0x18, 0x18, 0x18, 0x18, 0x18, 0x00, 0x18, 0x00],
  '"': [0x66, 0x66, 0x24, 0x00, 0x00, 0x00, 0x00, 0x00],
  '#': [0x24, 0x7e, 0x24, 0x24, 0x7e, 0x24, 0x00, 0x00],
  '$': [0x18, 0x3e, 0x58, 0x3c, 0x1a, 0x7c, 0x18, 0x00],
  '%': [0x62, 0x64, 0x08, 0x10, 0x26, 0x46, 0x00, 0x00],
  '&': [0x38, 0x44, 0x38, 0x54, 0x48, 0x36, 0x00, 0x00],
  "'": [0x18, 0x18, 0x30, 0x00, 0x00, 0x00, 0x00, 0x00],
  '(': [0x0c, 0x18, 0x30, 0x30, 0x30, 0x18, 0x0c, 0x00],
  ')': [0x30, 0x18, 0x0c, 0x0c, 0x0c, 0x18, 0x30, 0x00],
  '*': [0x00, 0x66, 0x3c, 0xff, 0x3c, 0x66, 0x00, 0x00],
  '+': [0x00, 0x18, 0x18, 0x7e, 0x18, 0x18, 0x00, 0x00],
  ',': [0x00, 0x00, 0x00, 0x00, 0x18, 0x18, 0x30, 0x00],
  '-': [0x00, 0x00, 0x00, 0x7e, 0x00, 0x00, 0x00, 0x00],
  '.': [0x00, 0x00, 0x00, 0x00, 0x00, 0x18, 0x18, 0x00],
  '/': [0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x00, 0x00],
  '0': [0x3c, 0x66, 0x6e, 0x76, 0x66, 0x66, 0x3c, 0x00],
  '1': [0x18, 0x38, 0x18, 0x18, 0x18, 0x18, 0x7e, 0x00],
  '2': [0x3c, 0x66, 0x06, 0x1c, 0x30, 0x60, 0x7e, 0x00],
  '3': [0x3c, 0x66, 0x06, 0x1c, 0x06, 0x66, 0x3c, 0x00],
  '4': [0x0c, 0x1c, 0x3c, 0x6c, 0x7e, 0x0c, 0x0c, 0x00],
  '5': [0x7e, 0x60, 0x7c, 0x06, 0x06, 0x66, 0x3c, 0x00],
  '6': [0x3c, 0x60, 0x7c, 0x66, 0x66, 0x66, 0x3c, 0x00],
  '7': [0x7e, 0x66, 0x0c, 0x18, 0x18, 0x18, 0x18, 0x00],
  '8': [0x3c, 0x66, 0x66, 0x3c, 0x66, 0x66, 0x3c, 0x00],
  '9': [0x3c, 0x66, 0x66, 0x3e, 0x06, 0x0c, 0x38, 0x00],
  ':': [0x00, 0x18, 0x18, 0x00, 0x18, 0x18, 0x00, 0x00],
  ';': [0x00, 0x18, 0x18, 0x00, 0x18, 0x18, 0x30, 0x00],
  '<': [0x0c, 0x18, 0x30, 0x60, 0x30, 0x18, 0x0c, 0x00],
  '=': [0x00, 0x00, 0x7e, 0x00, 0x7e, 0x00, 0x00, 0x00],
  '>': [0x30, 0x18, 0x0c, 0x06, 0x0c, 0x18, 0x30, 0x00],
  '?': [0x3c, 0x66, 0x06, 0x1c, 0x18, 0x00, 0x18, 0x00],
  '@': [0x3c, 0x66, 0x6e, 0x6a, 0x6e, 0x60, 0x3c, 0x00],
  A: [0x3c, 0x66, 0x66, 0x7e, 0x66, 0x66, 0x66, 0x00],
  B: [0x7c, 0x66, 0x66, 0x7c, 0x66, 0x66, 0x7c, 0x00],
  C: [0x3c, 0x66, 0x60, 0x60, 0x60, 0x66, 0x3c, 0x00],
  D: [0x78, 0x6c, 0x66, 0x66, 0x66, 0x6c, 0x78, 0x00],
  E: [0x7e, 0x60, 0x60, 0x78, 0x60, 0x60, 0x7e, 0x00],
  F: [0x7e, 0x60, 0x60, 0x78, 0x60, 0x60, 0x60, 0x00],
  G: [0x3c, 0x66, 0x60, 0x6e, 0x66, 0x66, 0x3e, 0x00],
  H: [0x66, 0x66, 0x66, 0x7e, 0x66, 0x66, 0x66, 0x00],
  I: [0x3c, 0x18, 0x18, 0x18, 0x18, 0x18, 0x3c, 0x00],
  J: [0x1e, 0x0c, 0x0c, 0x0c, 0x6c, 0x6c, 0x38, 0x00],
  K: [0x66, 0x6c, 0x78, 0x70, 0x78, 0x6c, 0x66, 0x00],
  L: [0x60, 0x60, 0x60, 0x60, 0x60, 0x60, 0x7e, 0x00],
  M: [0x63, 0x77, 0x7f, 0x6b, 0x63, 0x63, 0x63, 0x00],
  N: [0x66, 0x76, 0x7e, 0x7e, 0x6e, 0x66, 0x66, 0x00],
  O: [0x3c, 0x66, 0x66, 0x66, 0x66, 0x66, 0x3c, 0x00],
  P: [0x7c, 0x66, 0x66, 0x7c, 0x60, 0x60, 0x60, 0x00],
  Q: [0x3c, 0x66, 0x66, 0x66, 0x6a, 0x6c, 0x36, 0x00],
  R: [0x7c, 0x66, 0x66, 0x7c, 0x6c, 0x66, 0x66, 0x00],
  S: [0x3c, 0x66, 0x60, 0x3c, 0x06, 0x66, 0x3c, 0x00],
  T: [0x7e, 0x18, 0x18, 0x18, 0x18, 0x18, 0x18, 0x00],
  U: [0x66, 0x66, 0x66, 0x66, 0x66, 0x66, 0x3c, 0x00],
  V: [0x66, 0x66, 0x66, 0x66, 0x66, 0x3c, 0x18, 0x00],
  W: [0x63, 0x63, 0x63, 0x6b, 0x7f, 0x77, 0x63, 0x00],
  X: [0x66, 0x66, 0x3c, 0x18, 0x3c, 0x66, 0x66, 0x00],
  Y: [0x66, 0x66, 0x66, 0x3c, 0x18, 0x18, 0x18, 0x00],
  Z: [0x7e, 0x06, 0x0c, 0x18, 0x30, 0x60, 0x7e, 0x00],
  '[': [0x3c, 0x30, 0x30, 0x30, 0x30, 0x30, 0x3c, 0x00],
  ']': [0x3c, 0x0c, 0x0c, 0x0c, 0x0c, 0x0c, 0x3c, 0x00],
  '_': [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x7e, 0x00],
  Ä: [0x24, 0x00, 0x3c, 0x66, 0x7e, 0x66, 0x66, 0x00],
  Ö: [0x24, 0x00, 0x3c, 0x66, 0x66, 0x66, 0x3c, 0x00],
  Ü: [0x24, 0x00, 0x66, 0x66, 0x66, 0x66, 0x3c, 0x00],
};

function byteRowsToBits(rows: readonly number[], w: number, h: number): string {
  const out: string[] = [];
  const yOffset = h > 8 ? Math.floor((h - 8) / 2) : 0;
  for (let y = 0; y < h; y += 1) {
    const srcRow = y - yOffset;
    const byte = srcRow >= 0 && srcRow < rows.length ? rows[srcRow] : 0;
    for (let x = 0; x < w; x += 1) {
      const bitPos = 7 - x;
      const on = bitPos >= 0 && bitPos < 8 ? ((byte >> bitPos) & 1) === 1 : false;
      out.push(on ? '1' : '0');
    }
  }
  return out.join('');
}

export function createEmptyGlyph(w = DEFAULT_FONT_W, h = DEFAULT_FONT_H): string {
  return '0'.repeat(Math.max(1, w * h));
}

export function getDefaultGlyphBits(
  char: string,
  w = DEFAULT_FONT_W,
  h = DEFAULT_FONT_H,
  preset: BitmapFontPresetId = 'classic'
): string {
  if (preset === 'blank') return createEmptyGlyph(w, h);
  const key = char.length > 0 ? char.toUpperCase()[0] : ' ';
  const baseRows = RAW_CLASSIC_8X8[key] ?? RAW_CLASSIC_8X8[' '];
  if (preset === 'bold') {
    const boldRows = baseRows.map((row) => (row | (row >> 1)) & 0xff);
    return byteRowsToBits(boldRows, w, h);
  }
  if (preset === 'slim') {
    // Strip the trailing duplicate stroke bit for a sleek 1px retro look
    const slimRows = baseRows.map((row) => {
      let out = 0;
      for (let b = 7; b >= 0; b -= 1) {
        const cur = (row >> b) & 1;
        const left = b < 7 ? (row >> (b + 1)) & 1 : 0;
        if (cur && !left) out |= 1 << b;
        else if (cur && left && b > 0 && ((row >> (b - 1)) & 1) === 1) out |= 1 << b;
      }
      return out;
    });
    return byteRowsToBits(slimRows, w, h);
  }
  return byteRowsToBits(baseRows, w, h);
}

export function buildPresetFontGlyphs(
  preset: BitmapFontPresetId,
  w = DEFAULT_FONT_W,
  h = DEFAULT_FONT_H
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const ch of BITMAP_FONT_CHARSET) {
    out[ch] = getDefaultGlyphBits(ch, w, h, preset);
  }
  return out;
}

export function resizeGlyphBits(
  bits: string,
  oldW: number,
  oldH: number,
  newW: number,
  newH: number
): string {
  const out: string[] = [];
  for (let y = 0; y < newH; y += 1) {
    for (let x = 0; x < newW; x += 1) {
      if (x < oldW && y < oldH) {
        out.push(bits[y * oldW + x] === '1' ? '1' : '0');
      } else {
        out.push('0');
      }
    }
  }
  return out.join('');
}

export function getGlyphBits(
  glyphs: Record<string, string> | undefined,
  char: string,
  w = DEFAULT_FONT_W,
  h = DEFAULT_FONT_H
): string {
  const expectedLen = w * h;
  if (glyphs) {
    const exact = glyphs[char];
    if (typeof exact === 'string' && exact.length === expectedLen) return exact;
    const upper = glyphs[char.toUpperCase()];
    if (typeof upper === 'string' && upper.length === expectedLen) return upper;
  }
  return getDefaultGlyphBits(char, w, h, 'classic');
}

export function setGlyphPixel(
  bits: string,
  w: number,
  h: number,
  x: number,
  y: number,
  on: boolean
): string {
  if (x < 0 || y < 0 || x >= w || y >= h) return bits;
  const idx = y * w + x;
  const target = on ? '1' : '0';
  if (bits[idx] === target) return bits;
  return bits.slice(0, idx) + target + bits.slice(idx + 1);
}

export function shiftGlyphBits(
  bits: string,
  w: number,
  h: number,
  dx: number,
  dy: number
): string {
  const out: string[] = [];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const sx = (x - dx + w) % w;
      const sy = (y - dy + h) % h;
      out.push(bits[sy * w + sx] === '1' ? '1' : '0');
    }
  }
  return out.join('');
}

export function flipGlyphHorizontal(bits: string, w: number, h: number): string {
  const out: string[] = [];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      out.push(bits[y * w + (w - 1 - x)] === '1' ? '1' : '0');
    }
  }
  return out.join('');
}

export function flipGlyphVertical(bits: string, w: number, h: number): string {
  const out: string[] = [];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      out.push(bits[(h - 1 - y) * w + x] === '1' ? '1' : '0');
    }
  }
  return out.join('');
}

export function invertGlyphBits(bits: string): string {
  let out = '';
  for (let i = 0; i < bits.length; i += 1) {
    out += bits[i] === '1' ? '0' : '1';
  }
  return out;
}

export function sanitizeFontGlyphs(
  raw: unknown,
  w: number,
  h: number
): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const expectedLen = w * h;
  const out: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 128) break;
    if (typeof k !== 'string' || k.length !== 1) continue;
    if (typeof v !== 'string' || v.length !== expectedLen) continue;
    if (!/^[01]+$/.test(v)) continue;
    out[k] = v;
    count += 1;
  }
  return count > 0 ? out : undefined;
}

export interface RenderBitmapTextOptions {
  glyphs?: Record<string, string>;
  glyphW?: number;
  glyphH?: number;
  scale?: number;
  letterSpacing?: number;
  colorIndex?: number;
  colorHex?: string;
  shadow?: boolean;
  shadowHex?: string;
}

export function measureBitmapText(
  text: string,
  opts: Pick<RenderBitmapTextOptions, 'glyphW' | 'glyphH' | 'scale' | 'letterSpacing'> = {}
): { width: number; height: number } {
  const gw = opts.glyphW ?? DEFAULT_FONT_W;
  const gh = opts.glyphH ?? DEFAULT_FONT_H;
  const scale = Math.max(1, Math.round(opts.scale ?? 1));
  const spacing = opts.letterSpacing ?? 1;
  const lines = text.split('\n');
  let maxCols = 0;
  for (const line of lines) {
    if (line.length > maxCols) maxCols = line.length;
  }
  const width = maxCols > 0 ? (maxCols * gw + Math.max(0, maxCols - 1) * spacing) * scale : 0;
  const height = (lines.length * gh + Math.max(0, lines.length - 1) * 2) * scale;
  return { width, height };
}

export function renderBitmapTextToCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: RenderBitmapTextOptions = {}
): void {
  const gw = opts.glyphW ?? DEFAULT_FONT_W;
  const gh = opts.glyphH ?? DEFAULT_FONT_H;
  const scale = Math.max(1, Math.round(opts.scale ?? 1));
  const spacing = opts.letterSpacing ?? 1;
  const colorIdx = opts.colorIndex ?? 2;
  const fgHex = opts.colorHex ?? getEhbColor(colorIdx).hex;
  const shHex = opts.shadowHex ?? getEhbColor(getHalfbriteIndex(colorIdx)).hex;
  const useShadow = opts.shadow ?? true;

  const lines = text.split('\n');
  const stepX = (gw + spacing) * scale;
  const stepY = (gh + 2) * scale;

  const drawPass = (offsetX: number, offsetY: number, fillStyle: string) => {
    ctx.fillStyle = fillStyle;
    for (let li = 0; li < lines.length; li += 1) {
      const line = lines[li];
      const baseY = Math.round(y + li * stepY + offsetY);
      for (let ci = 0; ci < line.length; ci += 1) {
        const ch = line[ci];
        if (ch === ' ') continue;
        const bits = getGlyphBits(opts.glyphs, ch, gw, gh);
        const baseX = Math.round(x + ci * stepX + offsetX);
        for (let py = 0; py < gh; py += 1) {
          const rowStart = py * gw;
          for (let px = 0; px < gw; px += 1) {
            if (bits[rowStart + px] === '1') {
              ctx.fillRect(baseX + px * scale, baseY + py * scale, scale, scale);
            }
          }
        }
      }
    }
  };

  if (useShadow) {
    drawPass(scale, scale, shHex);
  }
  drawPass(0, 0, fgHex);
}
