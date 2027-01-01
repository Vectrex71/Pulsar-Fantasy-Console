import { describe, expect, it } from 'vitest';
import {
  MAX_STAGE_DRAWINGS,
  buildSharedDrawKernelJs,
  renderDrawCmdList,
  type DrawCmd,
} from '../drawKernel';
import { buildOfflineRuntimeScript } from '../../os/pwaRuntimeScript';

type MockOp = (string | number)[];

function createMockCanvasContext() {
  const ops: MockOp[] = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    save() {
      ops.push(['save']);
    },
    restore() {
      ops.push(['restore']);
    },
    beginPath() {
      ops.push(['beginPath']);
    },
    moveTo(x: number, y: number) {
      ops.push(['moveTo', x, y]);
    },
    lineTo(x: number, y: number) {
      ops.push(['lineTo', x, y]);
    },
    arc(x: number, y: number, r: number, start: number, end: number) {
      ops.push(['arc', x, y, r, start, end]);
    },
    fill() {
      ops.push(['fill', ctx.fillStyle, ctx.globalAlpha]);
    },
    stroke() {
      ops.push(['stroke', ctx.strokeStyle, ctx.lineWidth, ctx.globalAlpha]);
    },
    fillRect(x: number, y: number, w: number, h: number) {
      ops.push(['fillRect', x, y, w, h, ctx.fillStyle, ctx.globalAlpha]);
    },
    strokeRect(x: number, y: number, w: number, h: number) {
      ops.push(['strokeRect', x, y, w, h, ctx.strokeStyle, ctx.lineWidth, ctx.globalAlpha]);
    },
    fillText(text: string, x: number, y: number) {
      ops.push(['fillText', text, x, y, ctx.fillStyle, ctx.font]);
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, ops };
}

const PALETTE = ['#0f172a', '#22d3ee', '#f59e0b', '#e2e8f0', '#10b981', '#ef4444'];
const colorHex = (idx: number) => PALETTE[((idx % PALETTE.length) + PALETTE.length) % PALETTE.length];

describe('shared drawKernel', () => {
  it('serializes cleanly with zero external closures and matches TypeScript output exactly', () => {
    const jsSource = buildSharedDrawKernelJs();
    const factory = new Function(
      `${jsSource}\nreturn { render: __renderDrawCmdListKernel, deps: __DRAW_KERNEL_DEPS };`
    );
    const { render: jsRender, deps: jsDeps } = factory();

    const cmds: DrawCmd[] = [
      { kind: 'pixel', x: 10.4, y: 20.6, colorIdx: 1 },
      { kind: 'rect', x: 5, y: 6, w: 30, h: 12, colorIdx: 2 },
      { kind: 'rect-outline', x: 2, y: 2, w: 50, h: 20, colorIdx: 3 },
      { kind: 'circle', x: 40, y: 40, r: 8, colorIdx: 4 },
      { kind: 'circle-outline', x: 60, y: 40, r: 10, colorIdx: 5, width: 2 },
      { kind: 'line', x1: 0, y1: 0, x2: 100, y2: 50, colorIdx: 1, width: 3 },
      {
        kind: 'dot-sphere',
        x: 160,
        y: 90,
        r: 48,
        colorIdx: 1,
        accentColorIdx: 2,
        label: 'PULSAR',
        speed: 1.2,
      },
      {
        kind: 'pseudo3d-road',
        horizonY: 110,
        scroll: 42,
        curve: 0.45,
        offset: -0.2,
        colorIdx: 0,
        grassColorIdx: 4,
        curbColorIdx: 5,
      },
      {
        kind: 'mini-raycast',
        x: 48,
        y: 128,
        angleDeg: 25,
        fovDeg: 60,
        colorIdx: 3,
        floorColorIdx: 0,
        ceilColorIdx: 1,
      },
      { kind: 'bar', x: 8, y: 8, w: 80, h: 10, value: 65, max: 100, colorIdx: 4, hud: true },
      { kind: 'text', text: 'SCORE 123', x: 8, y: 32, colorIdx: 3, fontSize: 12, hud: true },
    ];

    // World layer parity
    const tsWorld = createMockCanvasContext();
    const jsWorld = createMockCanvasContext();
    renderDrawCmdList(tsWorld.ctx, cmds, false, colorHex, 320, 180, 3.25, null);
    jsRender(jsWorld.ctx, cmds, false, colorHex, 320, 180, 3.25, null, jsDeps);
    expect(tsWorld.ops.length).toBeGreaterThan(200);
    expect(jsWorld.ops).toEqual(tsWorld.ops);

    // HUD layer parity
    const tsHud = createMockCanvasContext();
    const jsHud = createMockCanvasContext();
    renderDrawCmdList(tsHud.ctx, cmds, true, colorHex, 320, 180, 3.25, null);
    jsRender(jsHud.ctx, cmds, true, colorHex, 320, 180, 3.25, null, jsDeps);
    expect(tsHud.ops.length).toBe(4);
    expect(jsHud.ops).toEqual(tsHud.ops);
  });

  it('embeds shared kernel in offline PWA runtime, supports MODE 3 384px height, and pauses dot-sphere via timerSec', () => {
    const script = buildOfflineRuntimeScript();
    expect(script).toContain('__renderDrawCmdListKernel');
    expect(script).toContain('Math.min(384,');
    expect(script).toContain(`drawings.length >= ${MAX_STAGE_DRAWINGS + 200}`);

    const drawCmdFnIdx = script.indexOf('function drawCmdList(hudOnly)');
    expect(drawCmdFnIdx).toBeGreaterThan(0);
    const drawCmdSnippet = script.slice(drawCmdFnIdx, drawCmdFnIdx + 420);
    expect(drawCmdSnippet).toContain('timerSec');
    expect(drawCmdSnippet).not.toContain('performance.now()');
  });
});
