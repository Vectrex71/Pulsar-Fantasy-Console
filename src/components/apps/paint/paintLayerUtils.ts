import { createPixelBuffer, type PaintLayer } from './paintEngine';

let _layerSeq = 1;

export function nextPaintLayerId(): string {
  _layerSeq += 1;
  return `layer-${_layerSeq}-${Date.now().toString(36)}`;
}

export function clonePaintLayers(list: PaintLayer[]): PaintLayer[] {
  return list.map((l) => ({ ...l, pixels: new Int8Array(l.pixels) }));
}

export function createEmptyPaintLayer(
  width: number,
  height: number,
  name: string,
  id?: string
): PaintLayer {
  return {
    id: id ?? nextPaintLayerId(),
    name,
    visible: true,
    pixels: createPixelBuffer(width, height, -1),
  };
}

export function commitLayersIntoFrame(
  frames: PaintLayer[][],
  activeFrameIndex: number,
  activeLayers: PaintLayer[]
): PaintLayer[][] {
  return frames.map((fr, idx) => (idx === activeFrameIndex ? activeLayers : fr));
}

export function mergeLayerDownBuffer(
  lower: PaintLayer,
  upper: PaintLayer,
  length: number
): Int8Array {
  const merged = new Int8Array(lower.pixels);
  if (upper.visible) {
    for (let i = 0; i < length; i += 1) {
      if (upper.pixels[i] >= 0) {
        merged[i] = upper.pixels[i];
      }
    }
  }
  return merged;
}

export function flattenLayersBuffer(
  layers: PaintLayer[],
  width: number,
  height: number
): Int8Array {
  const flat = createPixelBuffer(width, height, -1);
  for (const layer of layers) {
    if (!layer.visible) continue;
    for (let i = 0; i < flat.length; i += 1) {
      if (layer.pixels[i] >= 0) {
        flat[i] = layer.pixels[i];
      }
    }
  }
  return flat;
}
