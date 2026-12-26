import { describe, expect, it, vi } from 'vitest';
import * as Blockly from 'blockly';
import {
  compileBlocklyWorkspace,
  ensureCraftBlocksRegistered,
} from '../../components/apps/blocks/craftBlockly';
import {
  hasActorCeilingAbove,
  type StageActor,
} from '../../components/apps/stage/stageRuntimeUtils';
import type { StageRuntimeApi } from '../blockRuntime';
import { buildOfflineRuntimeScript } from '../../os/pwaRuntimeScript';

function makeActor(overrides: Partial<StageActor> = {}): StageActor {
  return {
    name: 'player',
    assetId: 'hero',
    tag: 'player',
    x: 40,
    y: 40,
    vx: 0,
    vy: 0,
    size: 16,
    scaleX: 1,
    scaleY: 1,
    angle: 0,
    opacity: 100,
    flipX: false,
    flipY: false,
    friction: 0,
    gravity: 0,
    gravityX: 0,
    restitution: null,
    grounded: false,
    bounceWalls: false,
    wrapWalls: false,
    visible: true,
    attachOffsetX: 0,
    attachOffsetY: 0,
    attachFollowRotation: false,
    flashColorIdx: 2,
    flashTimer: 0,
    sayTimer: 0,
    frameIndex: 0,
    animState: '',
    animStartFrame: 0,
    animEndFrame: 0,
    animFinished: false,
    animPlaying: false,
    animFps: 8,
    animLoop: true,
    animAccum: 0,
    ...overrides,
  };
}

describe('hasActorCeilingAbove (Morph-Ball / Crouch safety check)', () => {
  it('detects solid tile overhead within clearance and ignores distant or missing tiles', () => {
    const actor = makeActor({ x: 40, y: 40, size: 16 }); // top edge y = 32 (row 2)
    // Ceiling directly above at row 1 (y = 16..31)
    expect(hasActorCeilingAbove(actor, 12, 16, (c, r) => c === 2 && r === 1)).toBe(true);
    // Ceiling way above at row 0 (y = 0..15) should NOT trigger with 10px clearance
    expect(hasActorCeilingAbove(actor, 10, 16, (c, r) => c === 2 && r === 0)).toBe(false);
    // Ceiling at row 0 SHOULD trigger with 20px clearance
    expect(hasActorCeilingAbove(actor, 20, 16, (c, r) => c === 2 && r === 0)).toBe(true);
    // Empty sky
    expect(hasActorCeilingAbove(actor, 16, 16, () => false)).toBe(false);
  });
});

describe('Action-Platformer Block Registration, Compilation & Collision Dispatch', () => {
  it('registers all new blocks and compiles collision hats, checkpoints, projectiles & look-ahead', () => {
    ensureCraftBlocksRegistered();
    const expectedBlocks = [
      'craft_event_collision',
      'craft_collision_actor',
      'craft_set_checkpoint',
      'craft_respawn_checkpoint',
      'craft_checkpoint_prop',
      'craft_fire_projectile',
      'craft_set_actor_lifetime',
      'craft_actor_offscreen',
      'craft_actor_invulnerable',
      'craft_is_actor_invulnerable',
      'craft_ceiling_above',
      'craft_camera_lookahead',
      'craft_set_parallax_layer',
    ];
    for (const type of expectedBlocks) {
      expect(Blockly.Blocks[type], `Missing block ${type}`).toBeDefined();
    }

    const ws = new Blockly.Workspace();
    const hat = ws.newBlock('craft_event_collision');
    hat.setFieldValue('Bullet', 'TAG_A');
    hat.setFieldValue('Enemy', 'TAG_B');

    const respawn = ws.newBlock('craft_respawn_checkpoint');
    respawn.setFieldValue('player', 'ACTOR');
    hat.nextConnection?.connect(respawn.previousConnection!);

    const invuln = ws.newBlock('craft_actor_invulnerable');
    invuln.setFieldValue('player', 'ACTOR');
    const sec = ws.newBlock('math_number');
    sec.setFieldValue(1.5, 'NUM');
    invuln.getInput('SEC')?.connection?.connect(sec.outputConnection!);
    respawn.nextConnection?.connect(invuln.previousConnection!);

    const parallax = ws.newBlock('craft_set_parallax_layer');
    const layer = ws.newBlock('math_number');
    layer.setFieldValue(2, 'NUM');
    const px = ws.newBlock('math_number');
    px.setFieldValue(40, 'NUM');
    const py = ws.newBlock('math_number');
    py.setFieldValue(10, 'NUM');
    parallax.getInput('LAYER')?.connection?.connect(layer.outputConnection!);
    parallax.getInput('PX')?.connection?.connect(px.outputConnection!);
    parallax.getInput('PY')?.connection?.connect(py.outputConnection!);
    invuln.nextConnection?.connect(parallax.previousConnection!);

    const program = compileBlocklyWorkspace(ws, 'scene_1');
    expect(program.getCollisionPairs?.('scene_1')).toEqual([
      { tagA: 'bullet', tagB: 'enemy' },
    ]);

    const api = {
      getCurrentSceneId: () => 'scene_1',
      respawnAtCheckpoint: vi.fn(() => true),
      setActorInvulnerable: vi.fn(),
      setBackdropParallax: vi.fn(),
    } as unknown as StageRuntimeApi;

    program.onCollision?.('bullet', 'proj_1', 'enemy', 'walker_1', api, 'scene_1');
    expect(api.respawnAtCheckpoint).toHaveBeenCalledWith('player');
    expect(api.setActorInvulnerable).toHaveBeenCalledWith('player', 1.5);
    // 1-based layer #2 maps to 0-based index 1
    expect(api.setBackdropParallax).toHaveBeenCalledWith(40, 10, 1);

    ws.dispose();
  });

  it('maintains 1:1 handler parity in exported PWA runtime script', () => {
    const script = buildOfflineRuntimeScript();
    for (const token of [
      'craft_event_collision',
      'craft_collision_actor',
      'craft_set_checkpoint',
      'craft_respawn_checkpoint',
      'craft_checkpoint_prop',
      'craft_fire_projectile',
      'craft_set_actor_lifetime',
      'craft_actor_offscreen',
      'craft_actor_invulnerable',
      'craft_is_actor_invulnerable',
      'craft_ceiling_above',
      'craft_camera_lookahead',
      'craft_set_parallax_layer',
    ]) {
      expect(script, `Missing PWA runtime handler: ${token}`).toContain(token);
    }
  });
});
