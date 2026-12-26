import * as Blockly from 'blockly';
import { describe, expect, it } from 'vitest';
import { ensureCraftBlocksRegistered } from '../../components/apps/blocks/craftBlockDefs';
import {
  getSpriteDropdownOptions,
  getTileDropdownOptions,
  setBlocklyAssetCatalog,
} from '../../components/apps/blocks/defs/catalogState';
import { CRAFT_TOOLBOX } from '../../components/apps/blocks/craftToolbox';
import { buildStandaloneWebAppHtml } from '../pwaExporter';
import { buildOfflineRuntimeScript } from '../pwaRuntimeScript';
import { mergeCartridgeWithLocalBlockly } from '../cartridgeBlocklyMerge';
import { createStarterPlatformerSnapshot } from '../../lib/starterDemo';
import type { CraftCartridge } from '../../types/craft';

function collectToolboxBlockTypes(node: unknown, out: Set<string>): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectToolboxBlockTypes(item, out);
    return;
  }
  const obj = node as Record<string, unknown>;
  if (obj.kind === 'block' && typeof obj.type === 'string') {
    out.add(obj.type);
  }
  if (Array.isArray(obj.contents)) {
    collectToolboxBlockTypes(obj.contents, out);
  }
}

describe('Blockly registry & toolbox integrity', () => {
  it('registers a Blockly definition for every block exposed in CRAFT_TOOLBOX', () => {
    ensureCraftBlocksRegistered();
    const blockTypes = new Set<string>();
    collectToolboxBlockTypes(CRAFT_TOOLBOX, blockTypes);

    expect(blockTypes.size).toBeGreaterThan(80);

    const missing: string[] = [];
    for (const type of blockTypes) {
      if (!Blockly.Blocks[type]) {
        missing.push(type);
      }
    }
    expect(missing).toEqual([]);
  });

  it('separates sprite and tile assets across Blockly dropdowns', () => {
    setBlocklyAssetCatalog([
      {
        id: 'spr_hero',
        kind: 'sprite',
        name: 'Hero',
        width: 16,
        height: 16,
        layers: [],
        updatedAtMs: 1,
      },
      {
        id: 'tile_grass',
        kind: 'tile',
        name: 'Grass Block',
        width: 16,
        height: 16,
        layers: [],
        updatedAtMs: 2,
      },
    ]);
    expect(getSpriteDropdownOptions()).toEqual([['Hero', 'spr_hero']]);
    expect(getTileDropdownOptions()).toEqual([['Grass Block', 'tile_grass']]);
    setBlocklyAssetCatalog([]);
  });
});

describe('Blockly localStorage flush helper', () => {
  it('merges live per-scene and legacy Blockly workspaces before export or publish', () => {
    const store = new Map<string, string>();
    const prevWin = (globalThis as { window?: unknown }).window;
    (globalThis as { window: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
    };
    try {
      const projId = 'proj-merge-1';
      store.set(
        `pulsar_blockly_v2_${projId}__scene_2`,
        '{"blocks":{"languageVersion":0,"blocks":[{"type":"craft_event_tick"}]}}'
      );
      store.set(
        `pulsar_blockly_v2_${projId}`,
        '{"blocks":{"languageVersion":0,"blocks":[{"type":"craft_event_start"}]}}'
      );

      const cartridge: CraftCartridge = {
        id: projId,
        title: 'Merge Test',
        spriteSize: 16,
        spritePixels: new Array<number>(256).fill(-1),
        projectConfig: {
          stageWidth: 640,
          stageHeight: 360,
          stageGrid: false,
          coderName: '',
          version: '0.1.0',
          credits: '',
          description: '',
          scenes: [
            { id: 'scene_1', name: 'Intro', bgColorIndex: 1 },
            { id: 'scene_2', name: 'Game', bgColorIndex: 2 },
          ],
          activeSceneId: 'scene_1',
          startSceneId: 'scene_1',
        },
        stageConfig: {
          bgColorIndex: 1,
          copperEnabled: false,
          spriteSpeed: 4,
          bounceEnabled: false,
          ehbShadows: false,
        },
        updatedAtMs: Date.now(),
      };

      const merged = mergeCartridgeWithLocalBlockly(cartridge);
      expect(merged.blocklyWorkspaces?.scene_1).toContain('craft_event_start');
      expect(merged.blocklyWorkspaces?.scene_2).toContain('craft_event_tick');
    } finally {
      if (prevWin === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window: unknown }).window = prevWin;
      }
    }
  });
});

describe('Standalone HTML & PWA exporter', () => {
  it('embeds stage resolution, disk cover art, 2D runtime engine, and valid JS syntax', () => {
    const cartridge: CraftCartridge = {
      id: 'proj-pwa-1',
      title: 'Moon Lander',
      spriteSize: 16,
      spritePixels: new Array<number>(256).fill(2),
      projectConfig: {
        stageWidth: 320,
        stageHeight: 240,
        stageGrid: false,
        coderName: 'Ada',
        version: '1.0.0',
        credits: '',
        description: '',
        iconDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk',
        scenes: [{ id: 'scene_1', name: 'Orbit', bgColorIndex: 1 }],
        activeSceneId: 'scene_1',
        startSceneId: 'scene_1',
      },
      blocklyWorkspaces: {
        scene_1: JSON.stringify({
          blocks: {
            languageVersion: 0,
            blocks: [{ type: 'craft_event_start' }],
          },
        }),
      },
      stageConfig: {
        bgColorIndex: 1,
        copperEnabled: true,
        spriteSpeed: 4,
        bounceEnabled: true,
        ehbShadows: true,
      },
      updatedAtMs: Date.now(),
    };

    const html = buildStandaloneWebAppHtml(cartridge, [0, 1, 2, 3, 4, 5, 6, 7], 'Ada', {
      pwaBundleMode: false,
    });

    expect(html).toContain('<canvas id="craft-screen" width="320" height="240"></canvas>');
    expect(html).toContain('320×240 · 60Hz');
    expect(html).toContain('evalExpr');
    expect(html).toContain('playActorAnimState');
    expect(html).toContain('craft_actor_play_state');
    expect(html).toContain('Moon Lander');
    expect(html).toContain(encodeURIComponent('data:image/png;base64'));

    // Verify embedded runtime script parses as valid JavaScript without syntax errors
    const script = buildOfflineRuntimeScript();
    expect(script).toContain('craft_actor_anim_finished');
    expect(script).toContain('craft_camera_follow');
    expect(script).toContain('craft_world_size');
    expect(script).toContain('craft_set_parallax');
    expect(script).toContain('craft_draw_hud_text');
    expect(script).toContain('craft_draw_hud_bar');
    expect(script).toContain('craft_set_crt');
    expect(script).toContain('setCrtEnabled');
    expect(script).toContain('setBackdropParallax');
    expect(script).toContain('spawnSceneObjects');
    expect(script).toContain('craft_remove_actor_expr');
    expect(script).toContain("a.kind === 'sprite' || a.kind === 'tile'");
    expect(() => new Function('CARTRIDGE', 'PALETTE', script)).not.toThrow();

    const starter = createStarterPlatformerSnapshot();
    const objs = starter.tilemaps?.scene_1?.objects ?? [];
    expect(objs.map((o) => o.name)).toEqual([
      'player',
      'walker1',
      'turret1',
      'lift1',
      'walker2',
      'turret2',
      'boss',
      'coin1',
      'coin2',
      'coin3',
      'coin4',
      'coin5',
      'goal',
    ]);
    expect(objs.filter((o) => o.tag === 'coin')).toHaveLength(5);
    expect(objs.filter((o) => o.tag === 'enemy')).toHaveLength(4);
    expect(objs.filter((o) => o.tag === 'boss')).toHaveLength(1);
    expect(starter.blocklyWorkspaces?.scene_1).toContain('craft_import_script');
    expect(starter.blocklyWorkspaces?.scene_1).toContain('mod:controls');
    expect(starter.blocklyWorkspaces?.scene_1).toContain('mod:enemies');
    expect(starter.blocklyWorkspaces?.scene_1).toContain('mod:hud');
    expect(starter.blocklyWorkspaces?.scene_1).toContain('craft_event_collision');
    expect(starter.blocklyWorkspaces?.['mod:controls']).toContain('craft_fire_projectile');
    expect(starter.blocklyWorkspaces?.['mod:enemies']).toContain('craft_event_collision');
    expect(starter.blocklyWorkspaces?.['mod:hud']).toContain('craft_draw_hud_bar');
    expect(starter.blocklyWorkspaces?.scene_1).toContain('craft_remove_actor_expr');
    expect(starter.blocklyWorkspaces?.scene_1).not.toContain('craft_spawn_actor');
  });
});


