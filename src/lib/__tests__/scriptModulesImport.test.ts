import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { compileHeadlessMultiSceneProgram } from '../../components/apps/blocks/craftBlockly';
import { findImportedScriptModuleKeys } from '../scriptModules';

const makeWs = (blocks: unknown[]) =>
  JSON.stringify({
    blocks: {
      languageVersion: 0,
      blocks,
    },
  });

describe('craft_import_script reusable script modules', () => {
  it('detects imported mod:* keys across workspaces', () => {
    const found = findImportedScriptModuleKeys({
      scene_1: makeWs([
        {
          type: 'craft_event_start',
          next: {
            block: {
              type: 'craft_import_script',
              fields: { SCRIPT: 'mod:controls' },
              next: {
                block: {
                  type: 'craft_import_script',
                  fields: { SCRIPT: 'mod:hud' },
                },
              },
            },
          },
        },
      ]),
      'mod:controls': makeWs([]),
      'mod:hud': makeWs([]),
    });
    expect(Array.from(found).sort()).toEqual(['mod:controls', 'mod:hud']);
  });

  it('scopes imported modules strictly to importing scenes without double execution while auto-running unimported modules', () => {
    const workspaces: Record<string, string> = {
      'mod:controls': makeWs([
        {
          type: 'craft_event_tick',
          next: {
            block: {
              type: 'craft_play_sfx',
              fields: { SFX: 'laser' },
            },
          },
        },
      ]),
      'mod:audio': makeWs([
        {
          type: 'craft_event_tick',
          next: {
            block: {
              type: 'craft_play_sfx',
              fields: { SFX: 'coin' },
            },
          },
        },
      ]),
      scene_1: makeWs([
        {
          type: 'craft_event_start',
          next: {
            block: {
              type: 'craft_import_script',
              fields: { SCRIPT: 'mod:controls' },
            },
          },
        },
      ]),
      scene_2: makeWs([
        {
          type: 'craft_event_start',
        },
      ]),
    };

    const program = compileHeadlessMultiSceneProgram(['scene_1', 'scene_2'], 'scene_1', workspaces);
    expect(program).not.toBeNull();

    const played: string[] = [];
    const mockApi = {
      playSfx: (kind: string) => played.push(kind),
      getCurrentSceneId: () => 'scene_1',
    } as unknown as Parameters<NonNullable<typeof program>['onTick']>[0];

    // scene_1 imports mod:controls -> laser runs ONCE; mod:audio is unimported -> coin auto-runs ONCE
    program?.onTick(mockApi, 'scene_1');
    expect(played.filter((s) => s === 'laser')).toHaveLength(1);
    expect(played.filter((s) => s === 'coin')).toHaveLength(1);

    // scene_2 does NOT import mod:controls -> laser does NOT run; mod:audio still auto-runs
    played.length = 0;
    program?.onTick(mockApi, 'scene_2');
    expect(played.filter((s) => s === 'laser')).toHaveLength(0);
    expect(played.filter((s) => s === 'coin')).toHaveLength(1);
  });

  it('keeps offline pwaRuntimeScript.ts in parity with craft_import_script', () => {
    const pwaSrc = readFileSync(resolve('src/os/pwaRuntimeScript.ts'), 'utf8');
    expect(pwaSrc).toContain("case 'craft_import_script':");
    expect(pwaSrc).toContain('explicitlyImportedModules');
    expect(pwaSrc).toContain('importedModules');
  });

  it('preserves mod:* script module keys in sanitizeBlocklyWorkspaces', async () => {
    const { sanitizeBlocklyWorkspaces } = await import('../tilemapCodec');
    const clean = sanitizeBlocklyWorkspaces({
      __global__: '{"blocks":{"blocks":[]}}',
      'mod:controls': '{"blocks":{"blocks":[]}}',
      'mod:enemies': '{"blocks":{"blocks":[]}}',
      'mod:hud': '{"blocks":{"blocks":[]}}',
      scene_1: '{"blocks":{"blocks":[]}}',
      'bad:key:name': '{"blocks":{"blocks":[]}}',
    });
    expect(Object.keys(clean ?? {}).sort()).toEqual([
      '__global__',
      'mod:controls',
      'mod:enemies',
      'mod:hud',
      'scene_1',
    ]);
  });
});
