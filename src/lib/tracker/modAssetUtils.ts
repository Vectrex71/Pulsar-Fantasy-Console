import type { ProjectAsset } from '../../types/craft';

export const MOD_DATA_URL_PREFIX = 'data:audio/x-mod;base64,';

export function isModMusicAsset(
  asset: Pick<ProjectAsset, 'kind' | 'audioDataUrl'> | null | undefined
): boolean {
  if (!asset || asset.kind !== 'music' || typeof asset.audioDataUrl !== 'string') {
    return false;
  }
  return asset.audioDataUrl.startsWith(MOD_DATA_URL_PREFIX);
}

export function arrayBufferToModDataUrl(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `${MOD_DATA_URL_PREFIX}${btoa(binary)}`;
}

export function modDataUrlToArrayBuffer(dataUrl: string): ArrayBuffer | null {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith(MOD_DATA_URL_PREFIX)) {
    return null;
  }
  try {
    const b64 = dataUrl.slice(MOD_DATA_URL_PREFIX.length);
    const bin = atob(b64);
    if (bin.length < 600) return null;
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      out[i] = bin.charCodeAt(i);
    }
    return out.buffer;
  } catch {
    return null;
  }
}
