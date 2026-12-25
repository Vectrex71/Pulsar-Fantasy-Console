import { describe, expect, it, vi } from 'vitest';
import { activateExplorerEntry } from '../explorerActivation';
import { createStarterPlatformerSnapshot } from '../starterDemo';
import { getDefaultProjectProperties, mergeProjectConfigIntoProps } from '../projectProperties';
import { decodeSceneTilemap } from '../tilemapCodec';
import {
  resolveActorTileCollision,
  type StageActor,
} from '../../components/apps/stage/stageRuntimeUtils';
import { craftBlockRuntime, type StageImmediateCommand } from '../blockRuntime';

describe('Explorer Demo double-click launch & player spawn regression', () => {
  it('launches both active-cart and user-cart project entries on Stage via onLaunchProjectOnStage', () => {
    const navigate = vi.fn();
    const onOpenApp = vi.fn();
    const onSwitchProject = vi.fn();
    const onLaunchProjectOnStage = vi.fn();

    activateExplorerEntry(
      { kind: 'active-cart', projectId: 'proj-demo', appId: 'craft-stage' },
      {
        activeCartridgeId: 'proj-demo',
        navigate,
        onOpenApp,
        onSwitchProject,
        onLaunchProjectOnStage,
      }
    );
    expect(onLaunchProjectOnStage).toHaveBeenCalledWith('proj-demo');

    activateExplorerEntry(
      { kind: 'user-cart', projectId: 'proj-other', appId: 'craft-stage' },
      {
        activeCartridgeId: 'proj-demo',
        navigate,
        onOpenApp,
        onSwitchProject,
        onLaunchProjectOnStage,
      }
    );
    expect(onLaunchProjectOnStage).toHaveBeenCalledWith('proj-other');
    expect(onOpenApp).not.toHaveBeenCalled();
  });

  it('spawns Pixel Runner player visibly on solid floor tiles without drifting or falling offscreen', () => {
    const demo = createStarterPlatformerSnapshot();
    const props = mergeProjectConfigIntoProps(getDefaultProjectProperties(), demo.projectConfig);

    expect(props.stageWidth).toBe(320);
    expect(props.stageHeight).toBe(180);
    expect(props.startSceneId).toBe('scene_1');

    const tm = decodeSceneTilemap(demo.tilemaps?.scene_1, props.stageWidth, props.stageHeight);
    const playerObj = tm.objects.find((o) => o.name === 'player');
    expect(playerObj).toBeDefined();
    expect(playerObj).toMatchObject({
      name: 'player',
      assetId: 'ast-demo-hero',
      x: 48,
      y: 152,
      size: 16,
      tag: 'player',
    });

    const playerActor: StageActor = {
      name: playerObj!.name,
      assetId: playerObj!.assetId,
      tag: playerObj!.tag ?? 'player',
      x: playerObj!.x,
      y: playerObj!.y,
      prevX: playerObj!.x,
      prevY: playerObj!.y,
      vx: 0,
      vy: 0,
      size: playerObj!.size ?? 16,
      scaleX: 1,
      scaleY: 1,
      angle: 0,
      opacity: 100,
      flipX: false,
      flipY: false,
      friction: 0,
      gravity: 0.3,
      gravityX: 0,
      restitution: null,
      grounded: false,
      bounceWalls: false,
      wrapWalls: false,
      visible: true,
      attachOffsetX: 0,
      attachOffsetY: 0,
      attachFollowRotation: true,
      flashColorIdx: 2,
      flashTimer: 0,
      frameIndex: 0,
      animStartFrame: 0,
      animEndFrame: 1,
      animState: 'idle',
      animPlaying: true,
      animLoop: true,
      animFinished: false,
      animFps: 6,
      animAccum: 0,
      sayTimer: 0,
    };

    for (let tick = 0; tick < 30; tick += 1) {
      playerActor.grounded = false;
      playerActor.prevX = playerActor.x;
      playerActor.prevY = playerActor.y;
      playerActor.vy += playerActor.gravity;
      playerActor.x += playerActor.vx;
      playerActor.y += playerActor.vy;
      resolveActorTileCollision(playerActor, tm, 16);
    }

    expect(playerActor.visible).toBe(true);
    expect(playerActor.opacity).toBe(100);
    expect(playerActor.grounded).toBe(true);
    expect(playerActor.x).toBe(48);
    expect(playerActor.y).toBe(152);
  });

  it('replays queued run-start after clear-stage when Stage mounts asynchronously', () => {
    const received: StageImmediateCommand[] = [];
    craftBlockRuntime.clearStage();
    craftBlockRuntime.triggerStart('scene_1');
    const unsub = craftBlockRuntime.subscribe((cmd) => {
      received.push(cmd);
    });
    unsub();

    expect(received.map((c) => c.type)).toEqual(['clear-stage', 'run-start']);
    expect(received[1]).toEqual({ type: 'run-start', sceneId: 'scene_1' });
  });
});
