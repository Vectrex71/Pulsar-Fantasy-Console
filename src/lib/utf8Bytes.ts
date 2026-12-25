const textEncoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

export function utf8ByteLength(s: string): number {
  if (textEncoder) {
    return textEncoder.encode(s).length;
  }
  return s.length;
}

export function clampUtf8Bytes(s: string, maxBytes: number): string {
  if (maxBytes <= 0 || !s) return '';
  if (utf8ByteLength(s) <= maxBytes) return s;
  let out = '';
  let usedBytes = 0;
  for (const ch of s) {
    const chBytes = utf8ByteLength(ch);
    if (usedBytes + chBytes > maxBytes) break;
    out += ch;
    usedBytes += chBytes;
  }
  return out;
}
