import { describe, expect, it } from 'vitest';
import {
  buildStoreCartridgeSnapshot,
  sanitizeFullStoreSnapshot,
} from '../storageAdapter';
import {
  resolveSpriteAnimClip,
  serializeProjectAssetsForBundle,
} from '../projectAssets';
import type { CraftCartridge, StageConfig } from '../../types/craft';

const DEFAULT_STAGE: StageConfig = {
  bgColorIndex: 1,
  copperEnabled: true,
  spriteSpeed: 4,
  bounceEnabled: true,
  ehbShadows: false,
};

describe('Store full cartridge snapshot round-trip', () => {
  it('packages and restores full assets, animStates, scenes, Blockly workspaces, tilemaps, and config', () => {
    const spritePixels = new Array<number>(16 * 16).fill(-1);
    spritePixels[0] = 6;
    spritePixels[1] = 12;

    const cartridge: CraftCartridge = {
      id: 'proj-store-test',
      title: 'Galactic Miner',
      spriteSize: 16,
      spritePixels,
      spriteLayers: [
        { id: 'layer-1', name: 'Hull', visible: true, pixelsRle: '6,12,-1:254' },
      ],
      backdrop: {
        width: 32,
        height: 18,
        layers: [{ id: 'bg-1', name: 'Sky', visible: true, pixelsRle: '1:576' }],
      },
      assets: [
        {
          id: 'ast-hero',
          kind: 'sprite',
          name: 'Miner',
          width: 16,
          height: 16,
          layers: [{ id: 'l1', name: 'Idle', visible: true, pixelsRle: '6:4,-1:252' }],
          frames: [
            [{ id: 'l1', name: 'Frame 1', visible: true, pixelsRle: '6:4,-1:252' }],
            [{ id: 'l1', name: 'Frame 2', visible: true, pixelsRle: '7:4,-1:252' }],
            [{ id: 'l1', name: 'Frame 3', visible: true, pixelsRle: '8:4,-1:252' }],
            [{ id: 'l1', name: 'Frame 4', visible: true, pixelsRle: '9:4,-1:252' }],
          ],
          animFps: 8,
          animStates: [
            { id: 'idle', name: 'Idle', startFrame: 0, endFrame: 1, fps: 6, loop: true },
            { id: 'attack', name: 'Attack', startFrame: 2, endFrame: 3, fps: 14, loop: false },
          ],
          updatedAtMs: 1700000000000,
        },
        {
          id: 'ast-music',
          kind: 'music',
          name: 'Cavern Theme',
          bpm: 128,
          patternRows: [
            'A0C0E0G0A0C0E0G0',
            '0000L0000000L000',
            '1000000010000000',
            '0010001000100010',
          ],
          updatedAtMs: 1700000000000,
        },
        {
          id: 'ast-sample',
          kind: 'sample',
          name: 'Laser Zap',
          sampleWaveform: 'sawtooth',
          sampleFreq: 880,
          sampleDurationMs: 160,
          updatedAtMs: 1700000000000,
        },
        {
          id: 'ast-note',
          kind: 'text',
          name: 'Readme',
          textBody: 'Arrow keys to fly, Space to mine.',
          updatedAtMs: 1700000000000,
        },
      ],
      projectConfig: {
        stageWidth: 480,
        stageHeight: 270,
        stageGrid: false,
        coderName: 'Hans',
        version: '1.0.0',
        credits: 'PULSAR 16',
        description: 'Mining action game',
        cartridgeColor: 'cobalt',
        scenes: [
          { id: 'scene_1', name: 'Title', bgColorIndex: 1 },
          { id: 'scene_2', name: 'Level 1', bgColorIndex: 2 },
        ],
        activeSceneId: 'scene_1',
        startSceneId: 'scene_1',
      },
      blocklyWorkspaces: {
        scene_1: JSON.stringify({
          blocks: { languageVersion: 0, blocks: [{ type: 'craft_event_start' }] },
        }),
        scene_2: JSON.stringify({
          blocks: { languageVersion: 0, blocks: [{ type: 'craft_event_frame' }] },
        }),
      },
      tilemaps: {
        scene_2: {
          tileSize: 16,
          cols: 4,
          rows: 3,
          palette: ['ast-hero'],
          tilesRle: '1,0:10,1',
          solidRle: '1,0:10,1',
        },
      },
      stageConfig: DEFAULT_STAGE,
      updatedAtMs: 1700000000000,
    };

    const snap = buildStoreCartridgeSnapshot(cartridge, 'Galactic Miner DX');
    expect(snap.title).toBe('Galactic Miner DX');
    expect(snap.assets?.length).toBe(4);
    expect(snap.projectConfig?.scenes.length).toBe(2);
    expect(snap.blocklyWorkspaces?.scene_2).toContain('craft_event_frame');
    expect(snap.tilemaps?.scene_2?.palette).toEqual(['ast-hero']);

    // Simulate compact bundle serialization (frames -> frameStacks) and deserialization back
    const bundledSnapshot = {
      ...snap,
      assets: serializeProjectAssetsForBundle(snap.assets ?? []),
    };
    const restored = sanitizeFullStoreSnapshot(bundledSnapshot, DEFAULT_STAGE);
    expect(restored).toBeDefined();
    expect(restored?.title).toBe('Galactic Miner DX');
    expect(restored?.assets?.length).toBe(4);
    const hero = restored?.assets?.find((a) => a.id === 'ast-hero');
    expect(hero?.frames?.length).toBe(4);
    expect(hero?.animStates?.length).toBe(2);
    expect(hero?.animStates?.[1]).toMatchObject({
      name: 'Attack',
      startFrame: 2,
      endFrame: 3,
      fps: 14,
      loop: false,
    });
    expect(resolveSpriteAnimClip(hero, 'attack')?.startFrame).toBe(2);
    expect(resolveSpriteAnimClip(hero)?.name).toBe('Idle');
    expect(restored?.assets?.find((a) => a.id === 'ast-music')?.patternRows?.[0]).toBe(
      'A0C0E0G0A0C0E0G0'
    );
    expect(restored?.assets?.find((a) => a.id === 'ast-sample')?.sampleFreq).toBe(880);
    expect(restored?.assets?.find((a) => a.id === 'ast-note')?.textBody).toBe(
      'Arrow keys to fly, Space to mine.'
    );
    expect(restored?.projectConfig?.scenes.length).toBe(2);
    expect(restored?.blocklyWorkspaces?.scene_1).toContain('craft_event_start');
    expect(restored?.tilemaps?.scene_2?.cols).toBe(4);
  });
});

