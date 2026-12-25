import { describe, expect, it } from 'vitest';
import {
  CRAFT_CARTRIDGE_FORMAT,
  parseCartridgeImport,
  serializeCartridgeV1,
} from '../cartridgeFormat';
import { buildBinaryZipBlob, importProjectFromStructuredZip, readZipEntries } from '../pulsarZip';
import type { CraftCartridge } from '../../types/craft';

function createSampleCartridge(): CraftCartridge {
  const spritePixels = new Array<number>(16 * 16).fill(-1);
  spritePixels[0] = 5;
  spritePixels[17] = 6;

  return {
    id: 'proj-test-1',
    title: 'Star Hopper',
    spriteSize: 16,
    spritePixels,
    spriteLayers: [
      { id: 'layer-1', name: 'Hull', visible: true, pixelsRle: '5,6,-1:254' },
    ],
    assets: [
      {
        id: 'ast-sprite-hero',
        kind: 'sprite',
        name: 'Hero',
        width: 16,
        height: 16,
        layers: [{ id: 'layer-1', name: 'Frame 1', visible: true, pixelsRle: '5:4,-1:252' }],
        frames: [
          [{ id: 'layer-1', name: 'Frame 1', visible: true, pixelsRle: '5:4,-1:252' }],
          [{ id: 'layer-1', name: 'Frame 2', visible: true, pixelsRle: '6:4,-1:252' }],
        ],
        updatedAtMs: 1700000000000,
      },
      {
        id: 'ast-music-bgm',
        kind: 'music',
        name: 'Title Loop',
        bpm: 132,
        patternRows: [
          'O0Q0S0V000000000',
          '0000L0000000L000',
          'A0000000E0000000',
          '0010001000100010',
        ],
        updatedAtMs: 1700000000000,
      },
      {
        id: 'ast-text-notes',
        kind: 'text',
        name: 'Design Notes',
        textBody: 'Collect all stars before time expires.',
        updatedAtMs: 1700000000000,
      },
    ],
    projectConfig: {
      stageWidth: 480,
      stageHeight: 270,
      stageGrid: false,
      coderName: 'Ada',
      version: '1.2.0',
      credits: 'PULSAR Crew',
      description: 'Arcade space adventure',
      cartridgeColor: 'cobalt',
      iconDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk',
      scenes: [{ id: 'scene_1', name: 'Scene 1', bgColorIndex: 1 }],
      activeSceneId: 'scene_1',
      startSceneId: 'scene_1',
    },
    blocklyWorkspaces: {
      scene_1: JSON.stringify({
        blocks: {
          languageVersion: 0,
          blocks: [{ type: 'craft_event_start', x: 20, y: 20 }],
        },
      }),
    },
    tilemaps: {
      scene_1: {
        tileSize: 16,
        cols: 4,
        rows: 3,
        palette: ['ast-sprite-hero'],
        tilesRle: '1,0:10,1',
        solidRle: '1,0:10,1',
      },
    },
    stageConfig: {
      bgColorIndex: 1,
      copperEnabled: true,
      spriteSpeed: 4,
      bounceEnabled: true,
      ehbShadows: true,
    },
    updatedAtMs: 1700000000000,
  };
}

describe('cartridgeFormat v1 round-trip', () => {
  it('serializes and re-parses cartridges with full fidelity', () => {
    const original = createSampleCartridge();
    const stops = [0, 1, 2, 3, 4, 5, 6, 7];

    const v1 = serializeCartridgeV1(original, stops, 'Ada');
    expect(v1.format).toBe(CRAFT_CARTRIDGE_FORMAT);
    expect(v1.version).toBe(1);

    const parsed = parseCartridgeImport(v1);
    expect(parsed).not.toBeNull();
    const restored = parsed!.cartridge;

    expect(restored.title).toBe('Star Hopper');
    expect(restored.spritePixels[0]).toBe(5);
    expect(restored.spritePixels[17]).toBe(6);
    expect(restored.assets?.length).toBe(3);
    expect(restored.assets?.find((a) => a.id === 'ast-sprite-hero')?.frames?.length).toBe(2);
    expect(restored.assets?.find((a) => a.id === 'ast-music-bgm')?.patternRows?.[0]).toBe(
      'O0Q0S0V000000000'
    );
    expect(restored.projectConfig?.iconDataUrl).toBe(original.projectConfig?.iconDataUrl);
    expect(restored.projectConfig?.cartridgeColor).toBe('cobalt');
    expect(restored.tilemaps?.scene_1?.palette).toEqual(['ast-sprite-hero']);
    expect(parsed!.copperStops).toEqual(stops);
  });
});

describe('pulsarZip archive packing & import overlay', () => {
  it('builds valid PKZIP archives, preserves cartridge JSON, and overlays edited Assets/Text notes', async () => {
    const original = createSampleCartridge();
    const stops = [0, 1, 2, 3, 4, 5, 6, 7];
    const v1 = serializeCartridgeV1(original, stops, 'Ada');

    const blob = buildBinaryZipBlob([
      { name: 'cartridge.pulsar.json', data: JSON.stringify(v1) },
      { name: 'Assets/Text/Design_Notes__ast-text-notes.txt', data: 'Updated external design spec!' },
      { name: 'Assets/Text/Level_Ideas.txt', data: 'Bonus stage inside asteroid belt.' },
    ]);

    const zipBytes = new Uint8Array(await blob.arrayBuffer());
    const entries = await readZipEntries(zipBytes);
    expect(entries.has('cartridge.pulsar.json')).toBe(true);

    const imported = await importProjectFromStructuredZip(zipBytes, 'fallback.zip');
    expect(imported.cartridge.title).toBe('Star Hopper');

    const updatedNote = imported.cartridge.assets?.find((a) => a.id === 'ast-text-notes');
    expect(updatedNote?.textBody).toBe('Updated external design spec!');

    const extraNote = imported.cartridge.assets?.find((a) => a.kind === 'text' && a.name === 'Level Ideas');
    expect(extraNote?.textBody).toBe('Bonus stage inside asteroid belt.');
  });
});
