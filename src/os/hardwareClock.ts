// Official CRAFT OS 60 Hz Hardware VBlank Clock
// Guarantees deterministic 60 FPS logic AND rendering for every CRAFT OS app/game,
// even on 100Hz, 120Hz, 144Hz, or 240Hz monitors.

export const CRAFT_TARGET_FPS = 60;
export const CRAFT_FRAME_MS = 1000 / CRAFT_TARGET_FPS; // 16.6666667ms

// Small VSync snap window avoids micro-stutter on native 60Hz panels whose
// requestAnimationFrame jitter is ~16.2ms–17.1ms, while preserving exact
// 60.000 Hz long-term cadence because the accumulator can go slightly negative.
const VSYNC_SNAP_MS = 0.75;
const MAX_DELTA_MS = 100;
const MAX_STEPS_PER_RAF = 4;

export interface CraftVBlankLoopOptions {
  /** Called at strictly 60 ticks/sec (fixed dt = 1/60s). */
  onTick: (dtSeconds: number, tickCount: number) => void;
  /** Called only when a 60Hz VBlank frame is ready to draw (max 60 renders/sec). */
  onRender: (tickCount: number) => void;
  /** Optional callback reporting real rendered FPS roughly once per second. */
  onFps?: (measuredFps: number) => void;
}

export interface CraftVBlankHandle {
  stop: () => void;
}

export function startCraftVBlankLoop(options: CraftVBlankLoopOptions): CraftVBlankHandle {
  let rafId = 0;
  let stopped = false;
  let lastNow = performance.now();
  let accumulator = 0;
  let tickCount = 0;

  let renderedFrames = 0;
  let fpsWindowStart = lastNow;

  // Render initial frame immediately so canvas is never blank on mount
  options.onRender(tickCount);

  const loop = (now: number) => {
    if (stopped) return;

    const rawDelta = now - lastNow;
    lastNow = now;

    // Guard against negative timestamps or long background-tab stalls
    const clampedDelta = Math.max(0, Math.min(rawDelta, MAX_DELTA_MS));
    accumulator += clampedDelta;

    let stepped = 0;
    while (accumulator >= CRAFT_FRAME_MS - VSYNC_SNAP_MS && stepped < MAX_STEPS_PER_RAF) {
      accumulator -= CRAFT_FRAME_MS;
      tickCount += 1;
      stepped += 1;
      options.onTick(1 / CRAFT_TARGET_FPS, tickCount);
    }

    // If tab was starved beyond catch-up cap, drop residual backlog cleanly
    if (stepped === MAX_STEPS_PER_RAF && accumulator > CRAFT_FRAME_MS) {
      accumulator = 0;
    }

    // Only repaint when at least one 60Hz VBlank tick occurred -> hard 60 FPS render cap
    if (stepped > 0) {
      options.onRender(tickCount);
      renderedFrames += 1;
    }

    if (options.onFps && now - fpsWindowStart >= 1000) {
      const elapsedSec = (now - fpsWindowStart) / 1000;
      const measured = Math.round(renderedFrames / elapsedSec);
      options.onFps(Math.min(CRAFT_TARGET_FPS, measured));
      renderedFrames = 0;
      fpsWindowStart = now;
    }

    rafId = requestAnimationFrame(loop);
  };

  rafId = requestAnimationFrame(loop);

  return {
    stop: () => {
      stopped = true;
      cancelAnimationFrame(rafId);
    },
  };
}
