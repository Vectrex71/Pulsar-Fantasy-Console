import { describe, expect, it } from 'vitest';
import {
  buildBaseAbgrLutKernel,
  buildSharedColorCycleKernelJs,
  refreshIndexedSurfaceKernel,
  type ColorCycleSpec,
} from '../colorCycleKernel';
import {
  buildCycledIndexMap,
  fillCycledAbgrLut,
  getCycleFrameSignature,
  hasActiveColorCycle,
} from '../../lib/ehbColorCycle';
import { buildOfflineRuntimeScript } from '../../os/pwaRuntimeScript';
import { buildStandaloneWebAppHtml } from '../../os/pwaExporter';
import type { CraftCartridge } from '../../types/craft';

describe('shared colorCycleKernel', () => {
  it('serializes cleanly with zero external closures and matches TypeScript ehbColorCycle exactly', () => {
    const jsSource = buildSharedColorCycleKernelJs();
    const factory = new Function(
      `${jsSource}\nreturn {
        getIndices: __getCycleIndicesKernel,
        hasActive: __hasActiveColorCycleKernel,
        buildMap: __buildCycledIndexMapKernel,
        getSig: __getCycleFrameSignatureKernel,
        fillLut: __fillCycledAbgrLutKernel,
        buildBaseLut: __buildBaseAbgrLutKernel,
        refresh: __refreshIndexedSurfaceKernel,
        deps: __CYCLE_KERNEL_DEPS,
      };`
    );
    const js = factory();

    const cycles: ColorCycleSpec[] = [
      { id: 'wf', name: 'Waterfall', enabled: true, start: 1, end: 5, indices: [33, 1, 42, 10], speed: 4, direction: 'forward' },
      { id: 'lava', name: 'Lava', enabled: true, start: 20, end: 23, speed: 6, direction: 'pingpong' },
      { id: 'rev', name: 'Rev', enabled: false, start: 8, end: 11, speed: 5, direction: 'reverse' },
    ];

    const overrides = new Map<string, { enabled?: boolean; speed?: number }>([
      ['rev', { enabled: true, speed: 8 }],
      ['lava', { speed: 10 }],
    ]);

    for (const t of [0, 0.25, 0.5, 1.37, 2.9]) {
      const tsMap = new Uint8Array(64);
      const jsMap = new Uint8Array(64);
      expect(js.hasActive(cycles, overrides, true, js.getIndices)).toBe(
        hasActiveColorCycle(cycles, overrides, true)
      );
      expect(js.buildMap(cycles, t, jsMap, overrides, true, js.deps)).toBe(
        buildCycledIndexMap(cycles, t, tsMap, overrides, true)
      );
      expect(Array.from(jsMap)).toEqual(Array.from(tsMap));
      expect(js.getSig(cycles, t, overrides, true, js.deps)).toBe(
        getCycleFrameSignature(cycles, t, overrides, true)
      );

      const baseLut = buildBaseAbgrLutKernel(
        Array.from({ length: 64 }, (_, i) => `#${(i * 4).toString(16).padStart(2, '0')}1122`)
      );
      const tsLut = new Uint32Array(64);
      const jsLut = new Uint32Array(64);
      fillCycledAbgrLut(baseLut, tsMap, tsLut);
      js.fillLut(baseLut, jsMap, jsLut);
      expect(Array.from(jsLut)).toEqual(Array.from(tsLut));
    }

    // Global disabled check
    expect(js.hasActive(cycles, overrides, false, js.getIndices)).toBe(false);
    expect(js.getSig(cycles, 1.5, overrides, false, js.deps)).toBe('off');
  });

  it('writes packed ABGR pixels and preserves transparency (-1)', () => {
    const palette = Array.from({ length: 64 }, () => '#000000');
    palette[1] = '#112233';
    const lut = buildBaseAbgrLutKernel(palette);
    const u32 = new Uint32Array(2);
    let putCalled = 0;
    refreshIndexedSurfaceKernel(
      {
        pixels: new Int16Array([-1, 1]),
        u32,
        imgData: {} as ImageData,
        ctx: { putImageData: () => { putCalled += 1; } } as unknown as CanvasRenderingContext2D,
      },
      lut
    );
    expect(u32[0]).toBe(0);
    expect(u32[1]).toBe(0xff332211);
    expect(putCalled).toBe(1);
  });

  it('embeds color cycling in offline export, avoids bare-F fullscreen trap, and removes bolts.filter', () => {
    const script = buildOfflineRuntimeScript();
    expect(script).toContain('__buildCycledIndexMapKernel');
    expect(script).toContain('setColorCycleEnabled(nameOrId, enabled)');
    expect(script).toContain('cycleOverrides.set');
    expect(script).not.toContain('isCtrlF');
    expect(script).not.toContain('lastFsToggleAt');
    expect(script).not.toContain("k === 'f'");
    expect(script).not.toContain('bolts.filter(');
    expect(() => new Function('CARTRIDGE', 'PALETTE', script)).not.toThrow();

    const html = buildStandaloneWebAppHtml(
      {
        id: 'proj-cc',
        title: 'Cycle Test',
        spriteSize: 16,
        spritePixels: new Array<number>(256).fill(0),
        projectConfig: {
          stageWidth: 320,
          stageHeight: 180,
          stageGrid: false,
          coderName: '',
          version: '1.0.0',
          credits: '',
          description: '',
          scenes: [{ id: 'scene_1', name: 'Main', bgColorIndex: 0 }],
          activeSceneId: 'scene_1',
          startSceneId: 'scene_1',
        },
        stageConfig: {
          bgColorIndex: 0,
          copperEnabled: false,
          spriteSpeed: 4,
          bounceEnabled: false,
          ehbShadows: false,
        },
        updatedAtMs: 1,
      } satisfies CraftCartridge,
      [0, 1],
      'Tester',
      { pwaBundleMode: false }
    );
    expect(html).toContain('>Fullscreen</button>');
    expect(html).not.toContain('Ctrl+F');
  });
});
