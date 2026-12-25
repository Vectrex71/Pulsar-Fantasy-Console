import { describe, expect, it } from 'vitest';
import { searchBlocksAcrossTabs } from '../../components/apps/blocks/projectBlockSearch';
import { sanitizeSceneObjects } from '../tilemapCodec';

describe('studio upgrades', () => {
  it('searches placed blocks and resolves variable names across GLOBAL, modules, and scenes', () => {
    const hits = searchBlocksAcrossTabs('boss', [
      {
        key: '__global__',
        label: 'GLOBAL',
        kind: 'global',
        snapshot: {
          variables: [{ id: 'v1', name: 'boss_hp' }],
          blocks: {
            languageVersion: 0,
            blocks: [
              {
                id: 'b1',
                type: 'variables_set',
                fields: { VAR: { id: 'v1' } },
              },
            ],
          },
        },
      },
      {
        key: 'mod:combat',
        label: 'Combat',
        kind: 'module',
        snapshot: {
          blocks: {
            languageVersion: 0,
            blocks: [
              {
                id: 'b2',
                type: 'craft_broadcast',
                fields: { MSG: 'spawn_boss' },
              },
            ],
          },
        },
      },
      {
        key: 'scene_1',
        label: 'Level 1',
        kind: 'scene',
        snapshot: {
          blocks: {
            languageVersion: 0,
            blocks: [
              {
                id: 'b3',
                type: 'craft_actor_flash',
                fields: { ACTOR: 'player' },
              },
            ],
          },
        },
      },
    ]);

    expect(hits).toHaveLength(2);
    expect(hits[0]).toMatchObject({ tabKey: '__global__', blockId: 'b1', tabLabel: 'GLOBAL' });
    expect(hits[1]).toMatchObject({ tabKey: 'mod:combat', blockId: 'b2', tabLabel: 'Combat' });
  });

  it('sanitizes and clamps optional patrolToX, patrolToY, and patrolSpeed on scene objects', () => {
    const objs = sanitizeSceneObjects(
      [
        {
          id: 'enemy_1',
          name: 'drone',
          assetId: 'ast_drone',
          x: 40,
          y: 80,
          patrolToX: 9999,
          patrolToY: -20,
          patrolSpeed: 999,
        },
        {
          id: 'coin_1',
          name: 'coin',
          assetId: 'ast_coin',
          x: 60,
          y: 60,
          patrolToX: 120, // missing patrolToY -> should drop patrol cleanly
        },
      ],
      320,
      200
    );

    expect(objs).toHaveLength(2);
    expect(objs[0]).toMatchObject({
      patrolToX: 320,
      patrolToY: 0,
      patrolSpeed: 400,
    });
    expect(objs[1].patrolToX).toBeUndefined();
    expect(objs[1].patrolToY).toBeUndefined();
    expect(objs[1].patrolSpeed).toBeUndefined();
  });
});
