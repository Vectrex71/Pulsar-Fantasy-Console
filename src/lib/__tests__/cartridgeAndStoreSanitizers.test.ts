import { describe, expect, it } from 'vitest';
import {
  GITHUB_STORE_REPO_URL,
  MAX_COVER_DATA_URL_LEN,
  STORE_TEMPLATE_PUBLISH_YML,
  buildStoreSubmissionPackage,
  formatStoreAssetMetaSummary,
  sanitizeCoverDataUrl,
  sanitizeGitHubCatalogEntries,
} from '../githubStore';
import { sanitizeProjectAssets, serializeProjectAssetsForBundle } from '../projectAssets';
import { sanitizeProjectProperties } from '../projectProperties';
import {
  buildStoreCartridgeSnapshot,
  getDefaultCartridge,
  sanitizeCartridge,
  sanitizeFullStoreSnapshot,
} from '../storageAdapter';
import { decodeSceneTilemap, sanitizeProjectConfig } from '../tilemapCodec';
import { createStarterPlatformerSnapshot } from '../starterDemo';
import { compileHeadlessMultiSceneProgram } from '../../components/apps/blocks/craftBlockly';
import {
  resolveActorTileCollision,
  type StageActor,
} from '../../components/apps/stage/stageRuntimeUtils';
import type { ProjectAsset } from '../../types/craft';

describe('Local cartridge sanitizers & GitHub Store submission packaging', () => {
  it('preserves valid default cartridge and all serialized ProjectAsset kinds (including tile)', () => {
    const assets: ProjectAsset[] = [
      {
        id: 'ast-tile-1',
        kind: 'tile',
        name: 'Stone Brick',
        width: 16,
        height: 16,
        layers: [{ id: 'l1', name: 'Tile', visible: true, pixelsRle: '4:256' }],
        updatedAtMs: 1700000000000,
      },
      {
        id: 'ast-sprite-1',
        kind: 'sprite',
        name: 'Hero',
        width: 16,
        height: 16,
        layers: [{ id: 'l1', name: 'Idle', visible: true, pixelsRle: '6:256' }],
        frames: [
          [{ id: 'l1', name: 'F1', visible: true, pixelsRle: '6:256' }],
          [{ id: 'l1', name: 'F2', visible: true, pixelsRle: '7:256' }],
        ],
        animFps: 8,
        animStates: [
          { id: 'idle', name: 'Idle', startFrame: 0, endFrame: 1, fps: 8, loop: true },
        ],
        updatedAtMs: 1700000000000,
      },
      {
        id: 'ast-sfx-1',
        kind: 'sfx',
        name: 'Jump',
        sfxKind: 'jump',
        updatedAtMs: 1700000000000,
      },
      {
        id: 'ast-music-1',
        kind: 'music',
        name: 'Level 1',
        bpm: 120,
        patternRows: [
          '1001001001001010',
          '0010001010010010',
          '1000100010001010',
          '0010001000100011',
        ],
        updatedAtMs: 1700000000000,
      },
      {
        id: 'ast-font-1',
        kind: 'font',
        name: 'Title',
        fontText: 'PULSAR',
        fontColorIndex: 2,
        updatedAtMs: 1700000000000,
      },
      {
        id: 'ast-sample-1',
        kind: 'sample',
        name: 'Zap',
        sampleWaveform: 'square',
        sampleFreq: 440,
        sampleDurationMs: 120,
        updatedAtMs: 1700000000000,
      },
    ];

    const base = getDefaultCartridge();
    const cleaned = sanitizeCartridge({ ...base, assets });
    expect(cleaned.assets?.length).toBe(6);
    const wire = serializeProjectAssetsForBundle(cleaned.assets ?? []);
    const restored = sanitizeFullStoreSnapshot(
      { ...buildStoreCartridgeSnapshot(cleaned), assets: wire },
      base.stageConfig
    );
    expect(restored?.assets?.length).toBe(6);
  });

  it('strips invalid iconDataUrl and empty version in both project sanitizers', () => {
    const raw = {
      version: '   ',
      iconDataUrl: 'data:image/png;base64,',
      iconSpriteAssetId: 'bad id with spaces!',
      scenes: [{ id: 'bad scene id', name: 'S1', bgColorIndex: 0 }],
    };

    const cfg = sanitizeProjectConfig(raw);
    expect(cfg?.version).toBe('0.1.0');
    expect(cfg?.iconDataUrl).toBeUndefined();
    expect(cfg?.iconSpriteAssetId).toBeUndefined();
    expect(cfg?.scenes[0].id).toBe('scene_1');

    const props = sanitizeProjectProperties(raw);
    expect(props.version).toBe('0.1.0');
    expect(props.iconDataUrl).toBeUndefined();
    expect(props.iconSpriteAssetId).toBeUndefined();
    expect(props.scenes[0].id).toBe('scene_1');
  });

  it('clamps multi-byte UTF-8 strings and emojis cleanly', () => {
    const emoji48 = '🎮'.repeat(20);
    const umlaut64 = 'äöüß'.repeat(16);
    const sanitizedAssets =
      sanitizeProjectAssets([
        {
          id: 'ast-utf8',
          kind: 'sprite',
          name: emoji48,
          width: 16,
          height: 16,
          layers: [{ id: 'l1', name: 'Übungsschicht_äöüß_extra_lang_name', visible: true, pixelsRle: '-1:256' }],
          updatedAtMs: 1700000000000,
        },
      ]) ?? [];

    expect(sanitizedAssets.length).toBe(1);
    const cfg = sanitizeProjectConfig({
      coderName: umlaut64,
      version: 'äöüß'.repeat(6),
      credits: 'äöüß'.repeat(30),
      description: 'äöüß'.repeat(150),
      scenes: [{ id: 'scene_1', name: 'Übersicht_äöüß_extra_lang_scene', bgColorIndex: 0 }],
    });
    expect(cfg?.coderName.length).toBeLessThanOrEqual(64);
    expect(cfg?.scenes[0].name.length).toBeLessThanOrEqual(32);
  });

  it('generates valid GitHub Store submission JSON & issue URL and parses catalog.json', () => {
    const base = getDefaultCartridge();
    const pkg = buildStoreSubmissionPackage(
      {
        title: 'Star Hopper',
        category: 'game',
        description: 'Fast retro arcade jumper',
        authorName: 'Vectrex71',
        iconKey: 'game',
        tags: ['Arcade', '60 FPS'],
        cartridgeColor: 'cobalt',
      },
      base
    );

    expect(pkg.id).toBe('star-hopper');
    expect(pkg.filename).toBe('star-hopper.pulsar.json');
    expect(pkg.issueUrl.startsWith(`${GITHUB_STORE_REPO_URL}/issues/new`)).toBe(true);
    expect(pkg.embedsFullJsonInUrl).toBe(true);
    expect(pkg.fullDiskPayload.cartridgeSnapshot?.title).toBe('Star Hopper');

    // Explicit ID keeps v1.0 -> v1.1 updates targeting the same disk entry
    const updated = buildStoreSubmissionPackage(
      {
        id: pkg.id,
        title: 'Star Hopper DX',
        category: 'game',
        description: 'Updated release',
        authorName: 'Vectrex71',
        iconKey: 'game',
        tags: ['Arcade'],
        version: '1.1',
        coverDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      },
      base
    );
    expect(updated.id).toBe('star-hopper');
    expect(updated.fullDiskPayload.coverDataUrl).toBe('data:image/png;base64,iVBORw0KGgo=');

    expect(sanitizeCoverDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBeUndefined();
    expect(sanitizeCoverDataUrl('https://evil.example/a.png')).toBeUndefined();
    expect(sanitizeCoverDataUrl('data:image/png;base64,' + 'A'.repeat(MAX_COVER_DATA_URL_LEN))).toBeUndefined();

    const catalog = sanitizeGitHubCatalogEntries({
      version: 1,
      disks: [
        {
          id: pkg.id,
          title: pkg.fullDiskPayload.title,
          authorName: pkg.fullDiskPayload.authorName,
          ownerLogin: 'Vectrex71',
          coverDataUrl: updated.fullDiskPayload.coverDataUrl,
          description: pkg.fullDiskPayload.description,
          category: 'game',
          iconKey: 'game',
          tags: ['Arcade'],
          diskUrl: `disks/${pkg.filename}`,
        },
      ],
    });
    expect(catalog.length).toBe(1);
    expect(catalog[0].ownerLogin).toBe('Vectrex71');
    expect(catalog[0].coverDataUrl).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(catalog[0].diskUrl).toContain('raw.githubusercontent.com/Vectrex71/Pulsar-Store/main/disks/');

    // Hardened GitHub Action checks: env bindings, ownership check, manual gate, no direct output interpolation in JS/commit
    expect(STORE_TEMPLATE_PUBLISH_YML).toContain('process.env.PUBLISHED_ID');
    expect(STORE_TEMPLATE_PUBLISH_YML).toContain('REQUIRE_MANUAL_APPROVAL');
    expect(STORE_TEMPLATE_PUBLISH_YML).toContain('ownerLogin');
    expect(STORE_TEMPLATE_PUBLISH_YML).toContain('needs-review');
    expect(STORE_TEMPLATE_PUBLISH_YML).toContain('pulsar-store-asset-v1');
    expect(STORE_TEMPLATE_PUBLISH_YML).toContain('asset-submission');
    expect(STORE_TEMPLATE_PUBLISH_YML).not.toMatch(/const id = '\$\{\{ steps\.publish-disk\.outputs/);
    expect(STORE_TEMPLATE_PUBLISH_YML).not.toMatch(/git commit -m "[^"]*\$\{\{ steps\.publish-disk\.outputs/);
  });

  it('packages and sanitizes single Store assets (animated sprites, parallax backdrops, music, SFX, code)', () => {
    const animatedSprite: ProjectAsset = {
      id: 'ast-hero-run',
      kind: 'sprite',
      name: 'Cyber Runner',
      width: 16,
      height: 16,
      layers: [{ id: 'l1', name: 'Idle', visible: true, pixelsRle: '6:256' }],
      frames: [
        [{ id: 'l1', name: 'F1', visible: true, pixelsRle: '6:256' }],
        [{ id: 'l1', name: 'F2', visible: true, pixelsRle: '7:256' }],
      ],
      animStates: [{ id: 'run', name: 'Run', startFrame: 0, endFrame: 1, fps: 10, loop: true }],
      updatedAtMs: 1700000000000,
    };

    const pkg = buildStoreSubmissionPackage({
      submissionMode: 'asset',
      sourceAsset: animatedSprite,
      title: 'Cyber Runner',
      category: 'sprite',
      description: 'Animated 2-frame hero sprite',
      authorName: 'Vectrex71',
      iconKey: 'sprite',
      tags: ['Animated', 'EHB-64'],
    });

    expect(pkg.itemKind).toBe('asset');
    expect(pkg.filename).toBe('cyber-runner.asset.json');
    expect(pkg.issueTitle).toBe('[Asset] Cyber Runner');
    expect(pkg.fullDiskPayload.schema).toBe('pulsar-store-asset-v1');
    expect(pkg.fullDiskPayload.assetKind).toBe('sprite');
    expect(pkg.metadataItem.assetMeta?.frameCount).toBe(2);
    expect(pkg.metadataItem.assetMeta?.hasAnimStates).toBe(true);
    expect(formatStoreAssetMetaSummary(pkg.metadataItem)).toContain('16×16');
    expect(formatStoreAssetMetaSummary(pkg.metadataItem)).toContain('2 frames');
    expect(formatStoreAssetMetaSummary(pkg.metadataItem)).toContain('Animated');

    const catalog = sanitizeGitHubCatalogEntries({
      version: 1,
      disks: [
        {
          id: pkg.id,
          title: pkg.fullDiskPayload.title,
          authorName: pkg.fullDiskPayload.authorName,
          description: pkg.fullDiskPayload.description,
          category: 'sprite',
          itemKind: 'asset',
          assetKind: 'sprite',
          assetMeta: pkg.metadataItem.assetMeta,
          iconKey: 'sprite',
          diskUrl: `disks/${pkg.filename}`,
        },
        {
          id: 'skyline-parallax',
          title: 'Skyline Parallax',
          authorName: 'Vectrex71',
          description: '3-layer night city parallax',
          category: 'backdrop',
          itemKind: 'asset',
          assetKind: 'backdrop',
          assetMeta: { width: 320, height: 180, layerCount: 3 },
          iconKey: 'backdrop',
          diskUrl: 'disks/skyline-parallax.asset.json',
        },
        {
          id: 'controls-module',
          title: 'Controls Module',
          authorName: 'Vectrex71',
          description: 'Reusable platformer controls',
          category: 'code',
          itemKind: 'asset',
          assetKind: 'code',
          iconKey: 'blocks',
          diskUrl: 'disks/controls-module.asset.json',
        },
      ],
    });

    expect(catalog.map((c) => c.category)).toEqual(['sprite', 'backdrop', 'code']);
    expect(catalog.every((c) => c.itemKind === 'asset')).toBe(true);
    expect(formatStoreAssetMetaSummary(catalog[1])).toContain('3 layers');
    expect(formatStoreAssetMetaSummary(catalog[2])).toContain('Blockly Snippet');
  });

  it('produces a valid playable 320x240 4:3 Pixel Runner starter demo snapshot that compiles cleanly', () => {
    const base = getDefaultCartridge();
    const demo = createStarterPlatformerSnapshot();
    const restored = sanitizeFullStoreSnapshot(demo, base.stageConfig);

    expect(restored).not.toBeNull();
    expect(restored?.title).toBe('Pixel Runner');
    expect(restored?.projectConfig?.stageWidth).toBe(320);
    expect(restored?.projectConfig?.stageHeight).toBe(240);
    expect(restored?.projectConfig?.scenes[0]?.parallaxX).toBe(35);
    expect(restored?.projectConfig?.scenes[0]?.backdropAssetId).toBe('ast-demo-backdrop');
    expect(restored?.backdrop?.width).toBe(320);
    expect(restored?.backdrop?.height).toBe(240);
    expect(restored?.backdrop?.layers.length).toBeGreaterThan(0);
    expect(restored?.assets?.some((a) => a.id === 'ast-demo-hero' && a.kind === 'sprite')).toBe(true);
    expect(restored?.assets?.some((a) => a.id === 'ast-demo-coin' && a.kind === 'sprite')).toBe(true);
    expect(restored?.assets?.some((a) => a.id === 'ast-demo-goal' && a.kind === 'sprite')).toBe(true);
    expect(restored?.assets?.some((a) => a.id === 'ast-demo-tiles' && a.kind === 'tile')).toBe(true);
    expect(restored?.assets?.some((a) => a.id === 'ast-demo-backdrop' && a.kind === 'backdrop')).toBe(true);

    const decodedMap = decodeSceneTilemap(restored?.tilemaps?.scene_1, 320, 240);
    expect(decodedMap.cols).toBe(64);
    expect(decodedMap.rows).toBe(15);
    expect(decodedMap.solid.some((z) => z === 1)).toBe(true);
    expect(decodedMap.solid.some((z) => z === 2)).toBe(true);
    expect(decodedMap.solid.some((z) => z === 4)).toBe(true);

    const compiled = compileHeadlessMultiSceneProgram(
      ['scene_1'],
      'scene_1',
      restored?.blocklyWorkspaces,
      {
        assets: restored?.assets,
        scenes: restored?.projectConfig?.scenes,
      }
    );
    expect(compiled).not.toBeNull();
    expect(compiled?.blockCount).toBeGreaterThan(20);

    const spawnedActors = new Map<string, { tag: string; x: number; y: number }>();
    let playerGravity = 0;
    let cameraFollowTarget = '';
    let lastVx = 0;
    let lastVy = 0;
    let collidedTiles = false;
    let jumpSfx = false;
    let coinSfxCount = 0;
    let powerupSfx = false;
    let burstCount = 0;
    const axisX = 1;
    let spaceHeld = true;
    let touchTarget = '';

    const mockApi = {
      spawnActor: (name: string, _assetId: string, x: number, y: number) => {
        spawnedActors.set(name, { tag: '', x, y });
      },
      setActorTag: (name: string, tag: string) => {
        const cur = spawnedActors.get(name);
        if (cur) cur.tag = tag;
      },
      playActorAnimState: () => {},
      setBgColor: () => {},
      setActorGravity: (name: string, g: number) => {
        if (name === 'player') playerGravity = g;
      },
      followCameraActor: (actorName: string) => {
        cameraFollowTarget = actorName;
      },
      actorSay: () => {},
      getInputAxis: () => axisX,
      getActorProp: (n: string, prop: string) => {
        const a = spawnedActors.get(n);
        if (prop === 'vx') return lastVx;
        if (prop === 'vy') return lastVy;
        if (prop === 'x') return a?.x ?? 0;
        if (prop === 'y') return a?.y ?? 0;
        return 0;
      },
      setActorVelocity: (_n: string, vx: number, vy: number) => {
        lastVx = vx;
        lastVy = vy;
      },
      setActorFlip: () => {},
      isKeyDown: (k: string) => (k === ' ' ? spaceHeld : k === 'ArrowUp' ? !spaceHeld : false),
      isActorGrounded: () => true,
      playSfx: (s: string) => {
        if (s === 'jump') jumpSfx = true;
        if (s === 'coin') coinSfxCount += 1;
        if (s === 'powerup') powerupSfx = true;
      },
      collideActorWithTiles: () => {
        collidedTiles = true;
        return false;
      },
      keepActorInBounds: () => {},
      isTouchingActor: (_a: string, b: string) => b === touchTarget && spawnedActors.has(b),
      isTouchingTag: (_a: string, tag: string) => {
        const t = spawnedActors.get(touchTarget);
        return Boolean(t && t.tag === tag);
      },
      getTouchedActorByTag: (_a: string, tag: string) => {
        const t = spawnedActors.get(touchTarget);
        return t && t.tag === tag ? touchTarget : '';
      },
      removeActor: (name: string) => {
        spawnedActors.delete(name);
      },
      burstParticlesOnActor: () => {
        burstCount += 1;
      },
      isTouchingTileZone: () => false,
      flashActor: () => {},
      setActorPos: (name: string, x: number, y: number) => {
        const cur = spawnedActors.get(name);
        if (cur) {
          cur.x = x;
          cur.y = y;
        }
      },
      setCameraLookAhead: () => {},
      setCheckpoint: () => {},
      getCheckpointProp: () => 0,
      respawnAtCheckpoint: () => {},
      setActorPlatform: () => {},
      patrolActor: () => {},
      isGamepadButtonDown: () => false,
      fireProjectile: () => 'proj_1',
      setActorLifetime: () => {},
      isActorOffscreen: () => false,
      setActorInvulnerable: () => {},
      isActorInvulnerable: () => false,
      hasActorCeilingAbove: () => false,
      drawLightning: () => {},
      clearDrawings: () => {},
      drawBar: () => {},
      drawText: () => {},
      actorExists: (name: string) => spawnedActors.has(name),
      distanceBetween: () => 400,
      getCollisionActor: (which: 'a' | 'b') => (which === 'a' ? colA : colB),
      hitstop: () => {},
      cameraShake: () => {},
      screenFlash: () => {},
      getCurrentSceneId: () => 'scene_1',
      getFrameCount: () => 1,
    } as unknown as Parameters<NonNullable<typeof compiled>['onStart']>[0];

    let colA = '';
    let colB = '';

    // Stage & PWA runtime auto-spawn placed scene objects before onStart runs
    for (const obj of decodedMap.objects) {
      mockApi.spawnActor(obj.name, obj.assetId, obj.x, obj.y, obj.size ?? 16);
      if (obj.tag) mockApi.setActorTag(obj.name, obj.tag);
    }

    compiled?.onStart(mockApi, 'scene_1');
    expect(spawnedActors.has('player')).toBe(true);
    expect(spawnedActors.has('walker1')).toBe(true);
    expect(spawnedActors.has('turret1')).toBe(true);
    expect(spawnedActors.has('lift1')).toBe(true);
    expect(spawnedActors.has('boss')).toBe(true);
    expect(spawnedActors.has('coin1')).toBe(true);
    expect(spawnedActors.has('coin5')).toBe(true);
    expect(spawnedActors.has('goal')).toBe(true);
    expect(cameraFollowTarget).toBe('player');
    expect(playerGravity).toBeCloseTo(0.3);

    compiled?.onTick(mockApi, 'scene_1');
    expect(lastVx).toBeCloseTo(2.2);
    expect(lastVy).toBeCloseTo(-5.8);
    expect(jumpSfx).toBe(true);
    expect(collidedTiles).toBe(true);

    // Declarative collision: player <-> coin1
    colA = 'player';
    colB = 'coin1';
    compiled?.onCollision?.('player', 'player', 'coin', 'coin1', mockApi, 'scene_1');
    expect(spawnedActors.has('coin1')).toBe(false);
    expect(coinSfxCount).toBe(1);
    expect(burstCount).toBe(1);

    // Declarative collision: bullet <-> walker1
    spawnedActors.set('proj_1', { tag: 'bullet', x: 320, y: 152 });
    colA = 'proj_1';
    colB = 'walker1';
    compiled?.onCollision?.('bullet', 'proj_1', 'enemy', 'walker1', mockApi, 'scene_1');
    expect(spawnedActors.has('proj_1')).toBe(false);
    expect(spawnedActors.has('walker1')).toBe(false);

    // Also verify ArrowUp key jump + goal collection via declarative collision
    spaceHeld = false;
    lastVy = 0;
    jumpSfx = false;
    compiled?.onTick(mockApi, 'scene_1');
    expect(lastVy).toBeCloseTo(-5.8);
    expect(jumpSfx).toBe(true);
    colA = 'player';
    colB = 'goal';
    compiled?.onCollision?.('player', 'player', 'goal', 'goal', mockApi, 'scene_1');
    expect(spawnedActors.has('goal')).toBe(false);
    expect(powerupSfx).toBe(true);
  });

  it('resolves floor jumps cleanly without slamming actor into solid ground tiles', () => {
    const cols = 10;
    const rows = 12;
    const solid = new Array<number>(cols * rows).fill(0);
    for (let c = 0; c < cols; c++) {
      solid[10 * cols + c] = 1; // Floor row 10 (y=160..176)
      solid[11 * cols + c] = 1; // Floor row 11 (y=176..192)
    }
    solid[5 * cols + 3] = 1; // Overhead ceiling brick at col 3, row 5 (y=80..96)

    const makeActor = (x: number, y: number, prevY: number, vy: number): StageActor => ({
      name: 'player',
      assetId: 'ast-demo-hero',
      tag: '',
      x,
      y,
      prevX: x,
      prevY,
      vx: 0,
      vy,
      size: 16,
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
      sayTimer: 0,
      frameIndex: 0,
      animState: 'idle',
      animStartFrame: 0,
      animEndFrame: 1,
      animFinished: false,
      animPlaying: true,
      animFps: 6,
      animLoop: true,
      animAccum: 0,
    });

    // Case 1: Gravity drifted player slightly into floor row 10 (152.3 -> 152.9) and jump sets vy = -5.6
    const jumpingActor = makeActor(48, 152.9, 152.3, -5.6);
    resolveActorTileCollision(jumpingActor, { cols, rows, solid }, 16);
    expect(jumpingActor.y).toBe(152);
    expect(jumpingActor.grounded).toBe(true);
    expect(jumpingActor.vy).toBeCloseTo(-5.6);

    // Case 2: Player rising upward actually hits overhead ceiling block (100 -> 94.4)
    const ceilingActor = makeActor(3 * 16 + 8, 94.4, 100, -5.6);
    resolveActorTileCollision(ceilingActor, { cols, rows, solid }, 16);
    expect(ceilingActor.y).toBe(104);
    expect(ceilingActor.vy).toBe(0);
  });
});
