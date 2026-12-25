import { describe, expect, it } from 'vitest';
import {
  resolveStageModeForAction,
  shouldShowStageDevChrome,
  shouldShowStageTransportInBezel,
} from '../stageMode';

describe('Stage PLAY/USE vs DEV mode behavior', () => {
  it('switches into play mode when double-clicking Explorer disks or playing Store/demo cartridges', () => {
    expect(resolveStageModeForAction('explorer-launch')).toBe('play');
    expect(resolveStageModeForAction('cartridge-play')).toBe('play');
    expect(resolveStageModeForAction('starter-demo')).toBe('play');
  });

  it('switches into dev mode when choosing Edit This Disk, creating a project, remixing, or editing tiles', () => {
    expect(resolveStageModeForAction('edit-disk')).toBe('dev');
    expect(resolveStageModeForAction('new-project')).toBe('dev');
    expect(resolveStageModeForAction('cartridge-remix')).toBe('dev');
    expect(resolveStageModeForAction('tile-edit')).toBe('dev');
  });

  it('hides Stage dev bezel chrome in play mode and shows it in dev mode', () => {
    expect(shouldShowStageDevChrome('play', false)).toBe(false);
    expect(shouldShowStageDevChrome('play', true)).toBe(false);
    expect(shouldShowStageDevChrome('dev', false)).toBe(true);
    expect(shouldShowStageDevChrome('dev', true)).toBe(true);
  });

  it('never renders a duplicate Run/Reset bezel strip in normal windowed or Studio view', () => {
    expect(shouldShowStageTransportInBezel('play', false)).toBe(false);
    expect(shouldShowStageTransportInBezel('play', true)).toBe(false);
    expect(shouldShowStageTransportInBezel('dev', false)).toBe(false);
    expect(shouldShowStageTransportInBezel('dev', true)).toBe(true);
  });
});
