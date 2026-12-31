import type { SfxKind } from './soundEngine';
import type { TileZoneKind } from './tilemapCodec';
export type { TileZoneKind };

export type ActorPropKey =
  | 'x'
  | 'y'
  | 'vx'
  | 'vy'
  | 'size'
  | 'scaleX'
  | 'scaleY'
  | 'angle'
  | 'opacity'
  | 'gravity'
  | 'gravityX'
  | 'restitution'
  | 'muzzleX'
  | 'muzzleY';
export type WaveKind = 'square' | 'triangle' | 'sawtooth' | 'noise';
export type DrumKind = 'kick' | 'snare' | 'hihat' | 'beep';
export type SceneTransitionKind = 'none' | 'fade' | 'flash' | 'wipe';
export type ParticleStyleKind =
  | 'sparks'
  | 'fire'
  | 'smoke'
  | 'stars'
  | 'rain'
  | 'snow'
  | 'bubbles'
  | 'confetti';

export type GamepadButtonId =
  | 'a'
  | 'b'
  | 'x'
  | 'y'
  | 'l1'
  | 'r1'
  | 'l2'
  | 'r2'
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'start'
  | 'select';
export type GamepadAxisId = 'lx' | 'ly' | 'rx' | 'ry';

export interface StageRuntimeApi {
  // Actors, Looks, Parenting & Sprite Animations
  spawnActor: (name: string, spriteAssetId: string, x: number, y: number, size: number) => void;
  cloneActor: (sourceName: string, newName: string) => void;
  removeActor: (name: string) => void;
  clearActors: () => void;
  setActorSprite: (name: string, spriteAssetId: string) => void;
  setActorVisible: (name: string, visible: boolean) => void;
  setActorSize: (name: string, size: number) => void;
  changeActorSize: (name: string, delta: number) => void;
  setActorScaleXY: (name: string, sx: number, sy: number) => void;
  setActorOpacity: (name: string, opacityPct: number) => void;
  flashActor: (name: string, colorIdx: number, durationSec: number) => void;
  setActorTint: (name: string, colorIdx: number, strengthPct: number) => void;
  clearActorTint: (name: string) => void;
  setActorAfterimage: (
    name: string,
    enabled: boolean,
    colorIdx?: number,
    fadeSec?: number
  ) => void;
  setActorFlip: (name: string, axis: 'x' | 'y', flipped: boolean) => void;
  setActorAngle: (name: string, angleDeg: number) => void;
  turnActor: (name: string, deltaDeg: number) => void;
  pointActorTowards: (name: string, target: string) => void;
  attachActor: (
    childName: string,
    parentName: string,
    offsetX: number,
    offsetY: number,
    followRotation: boolean
  ) => void;
  detachActor: (childName: string) => void;
  actorSay: (name: string, text: string, durationSec: number) => void;
  clearActorSay: (name: string) => void;
  setActorLayer: (name: string, order: 'front' | 'back') => void;
  setActorTag: (name: string, tag: string) => void;
  getActorTag: (name: string) => string;
  setActorData: (name: string, key: string, value: string | number | boolean) => void;
  getActorData: (name: string, key: string) => string | number | boolean;
  changeActorData: (name: string, key: string, delta: number) => void;
  setActorHitbox: (name: string, width: number, height: number, offsetX: number, offsetY: number) => void;
  clearActorHitbox: (name: string) => void;
  listActorsByTag: (tag: string) => string[];
  playActorAnimation: (name: string, fps: number, loop: boolean) => void;
  playActorAnimState: (name: string, stateName: string, restart?: boolean) => void;
  stopActorAnimation: (name: string) => void;
  isActorAnimating: (name: string) => boolean;
  isActorAnimFinished: (name: string) => boolean;
  getActorAnimState: (name: string) => string;
  setActorFrame: (name: string, frameOneBased: number) => void;
  nextActorFrame: (name: string) => void;
  getActorFrame: (name: string) => number;
  getActorFrameCount: (name: string) => number;

  // Motion, Gravity & Tilemap Physics
  setActorPos: (name: string, x: number, y: number) => void;
  setActorAxisPos: (name: string, axis: 'x' | 'y', value: number) => void;
  moveActor: (name: string, dx: number, dy: number) => void;
  moveActorSteps: (name: string, steps: number) => void;
  glideActorTo: (name: string, x: number, y: number, durationSec: number) => void;
  goActorToTarget: (name: string, target: 'random' | 'center' | 'mouse') => void;
  setActorVelocity: (name: string, vx: number, vy: number) => void;
  changeActorVelocity: (name: string, dvx: number, dvy: number) => void;
  thrustActor: (name: string, speed: number) => void;
  setActorFriction: (name: string, friction: number) => void;
  setActorGravity: (name: string, gravity: number) => void;
  setActorGravityXY: (name: string, gx: number, gy: number) => void;
  setWorldGravity: (gx: number, gy: number) => void;
  setActorRestitution: (name: string, restitution: number) => void;
  setActorBounce: (name: string, enabled: boolean) => void;
  setActorWrap: (name: string, enabled: boolean) => void;
  keepActorInBounds: (name: string) => void;
  collideActorWithTiles: (name: string) => boolean;
  isActorGrounded: (name: string) => boolean;
  setActorPlatform: (name: string, enabled: boolean, mode?: 'oneway' | 'solid') => void;
  patrolActor: (name: string, x1: number, y1: number, x2: number, y2: number, speed: number) => void;
  stopActorPatrol: (name: string) => void;
  pushActorTowards: (name: string, x: number, y: number, speed: number) => void;
  getActorProp: (name: string, prop: ActorPropKey) => number;
  actorExists: (name: string) => boolean;
  getStageWidth: () => number;
  getStageHeight: () => number;
  getWorldWidth: () => number;
  getWorldHeight: () => number;

  // 2D Camera & Parallax Scrolling
  setCameraPos: (x: number, y: number) => void;
  moveCamera: (dx: number, dy: number) => void;
  followCameraActor: (
    actorName: string,
    smooth: number,
    clampBounds: boolean,
    lookAheadX?: number
  ) => void;
  setCameraLookAhead: (lookAheadX: number) => void;
  stopCameraFollow: () => void;
  getCameraProp: (axis: 'x' | 'y') => number;
  setBackdropParallax: (pxPct: number, pyPct: number, layerIndex?: number) => void;

  // Collisions, Tiles, Joypad & Sensing
  isTouchingActor: (a: string, b: string) => boolean;
  isTouchingTag: (name: string, tag: string) => boolean;
  getTouchedActorByTag: (name: string, tag: string) => string;
  isTouchingEdge: (name: string) => boolean;
  isTouchingMouse: (name: string) => boolean;
  isTouchingSolidTile: (name: string) => boolean;
  isSolidTileAt: (x: number, y: number) => boolean;
  isTileSolidAtCell: (col: number, row: number) => boolean;
  isTouchingTileZone: (name: string, zone: TileZoneKind) => boolean;
  isTileZoneAt: (x: number, y: number, zone: TileZoneKind) => boolean;
  setTileAt: (col: number, row: number, spriteAssetId: string, solid: boolean) => void;
  setTileSolidAt: (col: number, row: number, solid: boolean) => void;
  setTileZoneAt: (col: number, row: number, zone: TileZoneKind) => void;
  clearTileAt: (col: number, row: number) => void;
  worldToTile: (pixelVal: number) => number;
  getTilemapSize: (dim: 'cols' | 'rows') => number;
  countActors: (tag?: string) => number;
  distanceBetween: (a: string, b: string) => number;
  distanceToPoint: (name: string, x: number, y: number) => number;
  isKeyDown: (key: string) => boolean;
  isAnyKeyDown: () => boolean;
  getLastKeyPressed: () => string;
  getInputAxis: (axis: 'horizontal' | 'vertical') => number;
  isGamepadConnected: (padIndex: number) => boolean;
  isGamepadButtonDown: (padIndex: number, button: GamepadButtonId) => boolean;
  getGamepadAxis: (padIndex: number, axis: GamepadAxisId) => number;
  setGamepadDeadzone: (deadzone: number) => void;
  rumbleGamepad: (padIndex: number, strength: number, durationMs: number) => void;
  raycastTileDistance: (x: number, y: number, angleDeg: number, maxDist: number) => number;
  raycastActorHit: (
    x: number,
    y: number,
    angleDeg: number,
    maxDist: number,
    tag: string
  ) => string;
  getMouseX: () => number;
  getMouseY: () => number;
  isMouseDown: () => boolean;
  getTimer: () => number;
  resetTimer: () => void;
  getFrameCount: () => number;

  // Multi-Scene Navigation & Inspection
  switchScene: (sceneIdOrName: string, transition?: SceneTransitionKind) => void;
  stepScene: (direction: 'next' | 'prev' | 'first', transition?: SceneTransitionKind) => void;
  restartScene: (transition?: SceneTransitionKind) => void;
  getCurrentSceneId: () => string;
  getCurrentSceneName: () => string;
  getCurrentSceneIndex: () => number;
  getSceneCount: () => number;
  isSceneActive: (sceneIdOrName: string) => boolean;

  // Checkpoints, Projectiles & Action-Platformer Helpers
  setCheckpoint: (x: number, y: number, name: string) => void;
  getCheckpointProp: (prop: 'x' | 'y' | 'name' | 'active') => number | string | boolean;
  respawnAtCheckpoint: (actorName: string) => boolean;
  fireProjectile: (
    sourceActor: string,
    templateOrSpriteId: string,
    tag: string,
    angleDeg: number,
    speed: number,
    lifeSec: number,
    destroyOnWall: boolean
  ) => string;
  setActorLifetime: (
    name: string,
    lifeSec: number,
    destroyOffscreen: boolean,
    destroyOnWall: boolean
  ) => void;
  isActorOffscreen: (name: string, marginPx?: number) => boolean;
  setActorInvulnerable: (name: string, durationSec: number) => void;
  isActorInvulnerable: (name: string) => boolean;
  hasActorCeilingAbove: (name: string, clearancePx: number) => boolean;
  getCollisionActor: (slot: 'a' | 'b') => string;

  // Events & Scheduling
  broadcast: (message: string) => void;
  scheduleAfter: (delaySec: number, fn: () => void) => void;

  // Scene, Drawing & Particles
  setBgColor: (colorIdx: number) => void;
  setBackdrop: (assetId: string) => void;
  cameraShake: (intensityPx: number, durationSec: number) => void;
  screenFlash: (colorIdx: number, durationSec: number) => void;
  hitstop: (durationSec: number) => void;
  setTimeScale: (scalePct: number) => void;
  setAmbientDarkness: (darknessPct: number, colorIdx?: number) => void;
  drawLight: (x: number, y: number, radius: number, strengthPct?: number) => void;
  setCrtEnabled: (enabled: boolean) => void;
  setColorCycleEnabled?: (nameOrId: string, enabled: boolean) => void;
  setColorCycleSpeed?: (nameOrId: string, speed: number) => void;
  setAllColorCyclesEnabled?: (enabled: boolean) => void;
  spawnParticles: (
    x: number,
    y: number,
    count: number,
    colorIdx: number,
    style?: ParticleStyleKind
  ) => void;
  burstParticlesOnActor: (
    actorName: string,
    style: ParticleStyleKind,
    count: number,
    offsetX: number,
    offsetY: number,
    colorIdx: number
  ) => void;
  startEmitter: (
    name: string,
    style: ParticleStyleKind,
    x: number,
    y: number,
    ratePerFrame: number,
    colorIdx: number
  ) => void;
  attachEmitterToActor: (
    name: string,
    actorName: string,
    offsetX: number,
    offsetY: number,
    followRotation?: boolean
  ) => void;
  setEmitterRate: (name: string, ratePerFrame: number) => void;
  moveEmitter: (name: string, x: number, y: number) => void;
  stopEmitter: (name: string) => void;
  clearParticles: () => void;
  clearDrawings: () => void;
  drawRect: (x: number, y: number, w: number, h: number, colorIdx: number) => void;
  drawRectOutline: (x: number, y: number, w: number, h: number, colorIdx: number) => void;
  drawCircle: (x: number, y: number, r: number, colorIdx: number) => void;
  drawCircleOutline: (
    x: number,
    y: number,
    r: number,
    colorIdx: number,
    lineWidth?: number
  ) => void;
  drawLine: (x1: number, y1: number, x2: number, y2: number, colorIdx: number, lineWidth: number) => void;
  drawLightning: (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    colorIdx: number,
    lineWidth: number,
    jitterPx: number,
    durationSec: number
  ) => void;
  drawPixel: (x: number, y: number, colorIdx: number, size?: number) => void;
  drawDotSphere: (
    x: number,
    y: number,
    r: number,
    colorIdx: number,
    accentColorIdx?: number,
    label?: string,
    speed?: number
  ) => void;
  drawPseudo3dRoad: (
    horizonY: number,
    scroll: number,
    curve: number,
    offset: number,
    roadColorIdx?: number,
    grassColorIdx?: number,
    curbColorIdx?: number
  ) => void;
  drawMiniRaycast: (
    x: number,
    y: number,
    angleDeg: number,
    fovDeg?: number,
    wallColorIdx?: number,
    floorColorIdx?: number,
    ceilColorIdx?: number
  ) => void;
  drawBar: (
    x: number,
    y: number,
    w: number,
    h: number,
    value: number,
    max: number,
    colorIdx: number,
    hud?: boolean
  ) => void;
  drawText: (
    text: string,
    x: number,
    y: number,
    colorIdx: number,
    fontSize: number,
    hud?: boolean
  ) => void;

  // Audio & Tracker Music
  playAssetSound: (assetId: string) => void;
  playMusicAsset: (assetId: string, loop: boolean) => void;
  stopMusic: () => void;
  isMusicPlaying: () => boolean;
  playSfx: (kind: string) => void;
  playTone: (waveform: WaveKind, freq: number, durationMs: number) => void;
  playDrum: (kind: DrumKind) => void;
  setVolume: (volumePct: number) => void;

  // PULSAR Filesystem, Disk Text Files & Persistent Save Data
  writeDiskFile: (name: string, content: string) => void;
  appendDiskFile: (name: string, line: string) => void;
  readDiskFile: (name: string) => string;
  diskFileExists: (name: string) => boolean;
  deleteDiskFile: (name: string) => void;
  listDiskFiles: () => string[];
  saveData: (key: string, value: string | number | boolean) => void;
  loadData: (key: string, fallback: string | number | boolean) => string | number | boolean;
  hasSavedData: (key: string) => boolean;
  deleteSavedData: (key: string) => void;
  clearSavedData: () => void;
  listPulsarFolder: (folderPath: string) => string[];
  getCurrentDiskName: () => string;
  pulsarDiskExists: (diskName: string) => boolean;
  listDiskAssets: (kind: string) => string[];
  diskAssetExists: (name: string, kind: string) => boolean;
  openPulsarApp: (appId: string) => void;
}

export interface CompiledBlockProgram {
  id: string;
  blockCount: number;
  /** Resets shared variables and enters the requested scene (used on full Play / Reset). */
  onStart: (api: StageRuntimeApi, sceneId?: string) => void;
  /** Runs scene-entry scripts without wiping shared cross-scene variables. */
  onSceneEnter: (sceneId: string, api: StageRuntimeApi) => void;
  /** Runs scene-exit cleanup scripts right before switching away from a scene. */
  onSceneExit: (sceneId: string, api: StageRuntimeApi) => void;
  onTick: (api: StageRuntimeApi, sceneId?: string) => void;
  onKey: (key: string, api: StageRuntimeApi, sceneId?: string) => void;
  onKeyUp: (key: string, api: StageRuntimeApi, sceneId?: string) => void;
  onGamepadButton: (
    padIndex: number,
    button: GamepadButtonId,
    api: StageRuntimeApi,
    sceneId?: string
  ) => void;
  onClick: (x: number, y: number, api: StageRuntimeApi, sceneId?: string) => void;
  onActorClick: (actorName: string, api: StageRuntimeApi, sceneId?: string) => void;
  onBroadcast: (message: string, api: StageRuntimeApi, sceneId?: string) => void;
  /** Distinct tag pairs subscribed via "when tag [A] touches tag [B]" hats. */
  getCollisionPairs?: (sceneId?: string) => Array<{ tagA: string; tagB: string }>;
  /** Fires matching collision hats for the given overlapping actor pair. */
  onCollision?: (
    tagA: string,
    actorA: string,
    tagB: string,
    actorB: string,
    api: StageRuntimeApi,
    sceneId?: string
  ) => void;
  /** Optional debugger hook exposing live shared variable values. */
  getVariablesSnapshot?: () => Array<{ name: string; value: number | string | boolean }>;
  /** Optional debugger hook to edit a shared variable value live while testing. */
  setVariableValue?: (name: string, value: number | string | boolean) => void;
}

export type StageImmediateCommand =
  | { type: 'run-start'; sceneId?: string }
  | { type: 'switch-scene'; sceneId: string; transition?: SceneTransitionKind }
  | { type: 'clear-stage' }
  | { type: 'spawn-asset-sprite'; assetId: string; name: string; x?: number; y?: number; size?: number };

type CommandListener = (cmd: StageImmediateCommand) => void;

class CraftBlockRuntimeBridge {
  private program: CompiledBlockProgram | null = null;
  private listeners = new Set<CommandListener>();
  private pendingCommands: StageImmediateCommand[] = [];
  private stageCaptureFn: (() => string | null) | null = null;

  setProgram(next: CompiledBlockProgram | null) {
    this.program = next;
  }

  getProgram(): CompiledBlockProgram | null {
    return this.program;
  }

  registerStageCapture(fn: (() => string | null) | null) {
    this.stageCaptureFn = fn;
  }

  captureStagePng(): string | null {
    try {
      return this.stageCaptureFn ? this.stageCaptureFn() : null;
    } catch {
      return null;
    }
  }

  triggerStart(sceneId?: string) {
    this.emit({ type: 'run-start', sceneId });
  }

  triggerSwitchScene(sceneId: string, transition: SceneTransitionKind = 'none') {
    this.emit({ type: 'switch-scene', sceneId, transition });
  }

  clearStage() {
    this.emit({ type: 'clear-stage' });
  }

  spawnSpriteAsset(assetId: string, name: string, x?: number, y?: number, size?: number) {
    this.emit({ type: 'spawn-asset-sprite', assetId, name, x, y, size });
  }

  emit(cmd: StageImmediateCommand) {
    if (this.listeners.size === 0) {
      this.pendingCommands.push(cmd);
      if (this.pendingCommands.length > 16) {
        this.pendingCommands.shift();
      }
      return;
    }
    for (const listener of this.listeners) {
      try {
        listener(cmd);
      } catch {
        // isolate runtime errors
      }
    }
  }

  subscribe(listener: CommandListener): () => void {
    this.listeners.add(listener);
    if (this.pendingCommands.length > 0) {
      const queued = [...this.pendingCommands];
      this.pendingCommands = [];
      for (const cmd of queued) {
        try {
          listener(cmd);
        } catch {
          // isolate runtime errors
        }
      }
    }
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const craftBlockRuntime = new CraftBlockRuntimeBridge();
