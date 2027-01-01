import * as Blockly from 'blockly';
import type { ProjectAsset } from '../../../../types/craft';
import type { ProjectScene } from '../../../../lib/projectProperties';

import { formatScriptModuleLabel, type ScriptModuleEntry } from '../../../../lib/scriptModules';

// Live catalog synced from Project Assets Container so dropdowns always list real project assets
let liveAssets: ProjectAsset[] = [];
let liveScenes: ProjectScene[] = [{ id: 'scene_1', name: 'Scene 1', bgColorIndex: 0 }];
let liveScripts: ScriptModuleEntry[] = [];

export function setBlocklyAssetCatalog(assets: ProjectAsset[]): void {
  liveAssets = assets;
}

export function setBlocklySceneCatalog(scenes: ProjectScene[]): void {
  liveScenes = scenes.length > 0 ? scenes : [{ id: 'scene_1', name: 'Scene 1', bgColorIndex: 0 }];
}

export function setBlocklyScriptCatalog(scripts: ScriptModuleEntry[]): void {
  liveScripts = scripts;
}

export function getAssetLabelById(id: string): string {
  if (!id) return 'none';
  const found = liveAssets.find((a) => a.id === id);
  return found ? found.name : id;
}

export function getSceneLabelById(id: string): string {
  if (!id) return liveScenes[0]?.name ?? 'Scene 1';
  const found = liveScenes.find((s) => s.id === id);
  return found ? found.name : id;
}

export function getScriptLabelById(key: string): string {
  if (!key) return 'none';
  const found = liveScripts.find((s) => s.key === key);
  return found ? found.label : formatScriptModuleLabel(key);
}

export function getScriptDropdownOptions(): Blockly.MenuOption[] {
  if (liveScripts.length === 0) {
    return [['(add + Script tab)', '']];
  }
  return liveScripts.map((s): Blockly.MenuOption => [s.label, s.key]);
}

export function getSceneDropdownOptions(): Blockly.MenuOption[] {
  if (liveScenes.length === 0) {
    return [['Scene 1', 'scene_1']];
  }
  return liveScenes.map((s): Blockly.MenuOption => [s.name, s.id]);
}

export function getSpriteDropdownOptions(): Blockly.MenuOption[] {
  const sprites = liveAssets.filter((a) => a.kind === 'sprite');
  if (sprites.length === 0) {
    return [['(no sprites yet)', '']];
  }
  return sprites.map((a): Blockly.MenuOption => [a.name, a.id]);
}

export function getTileDropdownOptions(): Blockly.MenuOption[] {
  const tiles = liveAssets.filter((a) => a.kind === 'tile');
  if (tiles.length === 0) {
    return [['(no tiles yet)', '']];
  }
  return tiles.map((a): Blockly.MenuOption => [a.name, a.id]);
}

const STANDARD_ANIM_STATES: ReadonlyArray<[string, string]> = [
  ['Idle', 'idle'],
  ['Walk', 'walk'],
  ['Attack', 'attack'],
  ['Hit', 'hit'],
  ['Death', 'death'],
  ['Jump', 'jump'],
  ['Run', 'run'],
];

export function getAnimStateDropdownOptions(): Blockly.MenuOption[] {
  const seen = new Set<string>();
  const opts: Blockly.MenuOption[] = [];
  for (const [label, value] of STANDARD_ANIM_STATES) {
    seen.add(value);
    opts.push([label, value]);
  }
  for (const asset of liveAssets) {
    if (asset.kind !== 'sprite' || !Array.isArray(asset.animStates)) continue;
    for (const st of asset.animStates) {
      const val = st.name.trim().toLowerCase();
      if (!val || seen.has(val) || seen.has(st.id.toLowerCase())) continue;
      seen.add(val);
      seen.add(st.id.toLowerCase());
      opts.push([st.name, st.name]);
    }
  }
  return opts;
}

export function getBackdropDropdownOptions(): Blockly.MenuOption[] {
  const backdrops = liveAssets.filter((a) => a.kind === 'backdrop');
  return [
    ['None (Clear)', ''] as Blockly.MenuOption,
    ...backdrops.map((a): Blockly.MenuOption => [a.name, a.id]),
  ];
}

export function getSoundDropdownOptions(): Blockly.MenuOption[] {
  const sounds = liveAssets.filter((a) => a.kind === 'sfx' || a.kind === 'sample');
  if (sounds.length === 0) {
    return [['(no audio assets)', '']];
  }
  return sounds.map((a): Blockly.MenuOption => [a.name, a.id]);
}

export function getMusicDropdownOptions(): Blockly.MenuOption[] {
  const tracks = liveAssets.filter((a) => a.kind === 'music');
  if (tracks.length === 0) {
    return [['(no music loops yet)', '']];
  }
  return tracks.map((a): Blockly.MenuOption => [a.name, a.id]);
}

export const TRANSITION_OPTIONS: Blockly.MenuOption[] = [
  ['fade', 'fade'],
  ['instant', 'none'],
  ['flash', 'flash'],
  ['wipe', 'wipe'],
];

export const KEY_OPTIONS: Blockly.MenuOption[] = [
  ['A (Space)', ' '],
  ['B (X)', 'x'],
  ['C (C)', 'c'],
  ['Arrow Up', 'ArrowUp'],
  ['Arrow Down', 'ArrowDown'],
  ['Arrow Left', 'ArrowLeft'],
  ['Arrow Right', 'ArrowRight'],
  ['W', 'w'],
  ['A', 'a'],
  ['S', 's'],
  ['D', 'd'],
  ['Z', 'z'],
  ['F', 'f'],
  ['J', 'j'],
  ['E', 'e'],
  ['Q', 'q'],
  ['Enter', 'Enter'],
  ['Shift', 'Shift'],
  ['1', '1'],
  ['2', '2'],
  ['3', '3'],
];

export const SFX_OPTIONS: Blockly.MenuOption[] = [
  ['Jump', 'jump'],
  ['Coin', 'coin'],
  ['Laser', 'laser'],
  ['Explosion', 'explosion'],
  ['Powerup', 'powerup'],
  ['Bounce', 'bounce'],
];

/** Dynamic SFX slot options: 6 built-in presets plus any custom slot created in SFX/Wave tools. */
export function getSfxSlotDropdownOptions(): Blockly.MenuOption[] {
  const builtin = new Set(SFX_OPTIONS.map(([, val]) => String(val).toLowerCase()));
  const customSet = new Set<string>();
  for (const a of liveAssets) {
    if (a.kind === 'sfx' && a.sfxKind) {
      const slug = a.sfxKind.trim().toLowerCase();
      if (slug && !builtin.has(slug)) {
        customSet.add(slug);
      }
    }
  }
  const customOptions: Blockly.MenuOption[] = Array.from(customSet)
    .sort((a, b) => a.localeCompare(b))
    .map((slug) => [slug.toUpperCase(), slug]);
  return [...SFX_OPTIONS, ...customOptions];
}

export const WAVE_OPTIONS: Blockly.MenuOption[] = [
  ['Square', 'square'],
  ['Triangle', 'triangle'],
  ['Sawtooth', 'sawtooth'],
  ['Noise', 'noise'],
];

export const DRUM_OPTIONS: Blockly.MenuOption[] = [
  ['Kick', 'kick'],
  ['Snare', 'snare'],
  ['Hi-Hat', 'hihat'],
  ['Retro Beep', 'beep'],
];

export const NOTE_OPTIONS: Blockly.MenuOption[] = [
  ['C4 (262 Hz)', '261.63'],
  ['D4 (294 Hz)', '293.66'],
  ['E4 (330 Hz)', '329.63'],
  ['F4 (349 Hz)', '349.23'],
  ['G4 (392 Hz)', '392.00'],
  ['A4 (440 Hz)', '440.00'],
  ['B4 (494 Hz)', '493.88'],
  ['C5 (523 Hz)', '523.25'],
  ['D5 (587 Hz)', '587.33'],
  ['E5 (659 Hz)', '659.25'],
  ['F5 (698 Hz)', '698.46'],
  ['G5 (784 Hz)', '783.99'],
  ['A5 (880 Hz)', '880.00'],
  ['C6 (1047 Hz)', '1046.50'],
];

export const COLOR_OPTIONS: Blockly.MenuOption[] = [
  ['Dark Slate', '0'],
  ['Deep Blue', '1'],
  ['White', '2'],
  ['Crimson Red', '3'],
  ['Emerald', '4'],
  ['Gold Yellow', '5'],
  ['Cyan', '6'],
  ['Amber Orange', '7'],
  ['Ocean Teal', '8'],
  ['Sky Blue', '9'],
  ['Royal Purple', '10'],
  ['Midnight', '11'],
  ['Magenta', '12'],
  ['Mint Green', '14'],
  ['Coral Pink', '19'],
  ['Soft Gray', '22'],
];

export const ACTOR_PROP_OPTIONS: Blockly.MenuOption[] = [
  ['x', 'x'],
  ['y', 'y'],
  ['vx', 'vx'],
  ['vy', 'vy'],
  ['size', 'size'],
  ['scale X', 'scaleX'],
  ['scale Y', 'scaleY'],
  ['angle', 'angle'],
  ['opacity', 'opacity'],
  ['gravity Y', 'gravity'],
  ['gravity X', 'gravityX'],
  ['bounce factor', 'restitution'],
  ['muzzle x', 'muzzleX'],
  ['muzzle y', 'muzzleY'],
];

export const GAMEPAD_INDEX_OPTIONS: Blockly.MenuOption[] = [
  ['Pad 1', '0'],
  ['Pad 2', '1'],
  ['Pad 3', '2'],
  ['Pad 4', '3'],
];

export const GAMEPAD_BUTTON_OPTIONS: Blockly.MenuOption[] = [
  ['A / Cross', 'a'],
  ['B / Circle', 'b'],
  ['X / Square', 'x'],
  ['Y / Triangle', 'y'],
  ['D-Pad Up', 'up'],
  ['D-Pad Down', 'down'],
  ['D-Pad Left', 'left'],
  ['D-Pad Right', 'right'],
  ['L1 / LB', 'l1'],
  ['R1 / RB', 'r1'],
  ['L2 / LT', 'l2'],
  ['R2 / RT', 'r2'],
  ['Start', 'start'],
  ['Select', 'select'],
];

export const GAMEPAD_AXIS_OPTIONS: Blockly.MenuOption[] = [
  ['Left Stick X', 'lx'],
  ['Left Stick Y', 'ly'],
  ['Right Stick X', 'rx'],
  ['Right Stick Y', 'ry'],
];
