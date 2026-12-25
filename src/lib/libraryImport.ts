import { arrayBufferToModDataUrl } from './tracker/modAssetUtils';
import { MAX_MOD_DATA_URL_LEN } from './sfxSynth';
import { serializePaintLayers } from './layerCodec';
import { quantizeImageToEhb64 } from '../os/pulsarZip';
import type { ProjectAsset } from '../types/craft';

export type AssetDraft = Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string };

function stripFileExtension(fileName: string): string {
  const base = fileName.replace(/\.[^/.]+$/, '').trim();
  return (base || 'Imported File').slice(0, 48);
}

function isImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp|gif)$/i.test(file.name);
}

function isModFile(file: File): boolean {
  return /\.mod$/i.test(file.name) || file.type === 'audio/x-mod';
}

function isTextFile(file: File): boolean {
  if (file.type.startsWith('text/')) return true;
  return /\.(txt|md|markdown|log|csv|pulsar)$/i.test(file.name);
}

function isJsonFile(file: File): boolean {
  if (file.type === 'application/json') return true;
  return /\.json$/i.test(file.name);
}

export async function importExternalFilesToAssets(
  files: FileList | File[]
): Promise<AssetDraft[]> {
  const list = Array.from(files).slice(0, 16);
  const results: AssetDraft[] = [];

  for (const file of list) {
    const cleanName = stripFileExtension(file.name);
    try {
      if (isModFile(file)) {
        const buf = await file.arrayBuffer();
        if (buf.byteLength >= 600) {
          const dataUrl = arrayBufferToModDataUrl(buf);
          if (dataUrl.length <= MAX_MOD_DATA_URL_LEN) {
            results.push({
              kind: 'music',
              name: file.name.trim().slice(0, 48) || `${cleanName}.MOD`,
              bpm: 125,
              audioDataUrl: dataUrl,
            });
          }
        }
      } else if (isImageFile(file)) {
        const quantized = await quantizeImageToEhb64(file, { maxW: 640, maxH: 360 });
        const layers = serializePaintLayers(
          [
            {
              id: 'layer-1',
              name: 'Layer 1',
              visible: true,
              pixels: quantized.pixels,
            },
          ],
          quantized.width,
          quantized.height
        );
        const isTileName = /\btile/i.test(cleanName);
        const kind =
          quantized.width <= 128 && quantized.height <= 128
            ? isTileName && quantized.width <= 64 && quantized.height <= 64
              ? 'tile'
              : 'sprite'
            : 'backdrop';
        results.push({
          kind,
          name: cleanName,
          width: quantized.width,
          height: quantized.height,
          layers,
        });
      } else if (isJsonFile(file)) {
        const text = await file.text();
        let parsed: Record<string, unknown> | null = null;
        try {
          parsed = JSON.parse(text) as Record<string, unknown>;
        } catch {
          parsed = null;
        }
        if (parsed && typeof parsed === 'object' && ('blocks' in parsed || 'variables' in parsed)) {
          results.push({
            kind: 'code',
            name: cleanName,
            blocklyJson: text.slice(0, 512_000),
            textBody: `// Blockly snippet imported from ${file.name}`,
          });
        } else {
          results.push({
            kind: 'text',
            name: cleanName,
            textBody: text.slice(0, 4000),
          });
        }
      } else if (isTextFile(file)) {
        const text = await file.text();
        results.push({
          kind: 'text',
          name: cleanName,
          textBody: text.slice(0, 4000),
        });
      }
    } catch {
      // Skip unsupported or unreadable file cleanly
    }
  }

  return results;
}
