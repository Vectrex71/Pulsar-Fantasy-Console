import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ACTOR_PROP_OPTIONS } from '../../components/apps/blocks/defs/catalogState';
import { spriteAnchorToWorldOffset } from '../hitboxUtils';

describe('PWA export parity and muzzle actor props', () => {
  it('exposes muzzleX and muzzleY inside ACTOR_PROP_OPTIONS', () => {
    const values = ACTOR_PROP_OPTIONS.map((opt) => opt[1]);
    expect(values).toContain('muzzleX');
    expect(values).toContain('muzzleY');
  });

  it('mirrors muzzle offset horizontally when flipX is enabled', () => {
    const normal = spriteAnchorToWorldOffset({ x: 14, y: 8 }, 16, 16, 32, false, false, 1, 1);
    const flipped = spriteAnchorToWorldOffset({ x: 14, y: 8 }, 16, 16, 32, true, false, 1, 1);
    expect(normal.dx).toBe(12);
    expect(flipped.dx).toBe(-12);
    expect(normal.dy).toBe(0);
    expect(flipped.dy).toBe(0);
  });

  it('keeps pwaRuntimeScript.ts in parity with modular scripts, triggers, patrols, muzzle, tint, and masked flash', () => {
    const pwaSrc = readFileSync(resolve('src/os/pwaRuntimeScript.ts'), 'utf8');
    expect(pwaSrc).toContain("startsWith('mod:')");
    expect(pwaSrc).toContain("trg.kind === 'camera_lock'");
    expect(pwaSrc).toContain("trg.kind === 'checkpoint'");
    expect(pwaSrc).toContain('obj.patrolToX');
    expect(pwaSrc).toContain("prop === 'muzzleX'");
    expect(pwaSrc).toContain("case 'craft_actor_tint':");
    expect(pwaSrc).toContain("case 'craft_actor_clear_tint':");
    expect(pwaSrc).toContain("sctx.globalCompositeOperation = 'source-in';");
  });
});
