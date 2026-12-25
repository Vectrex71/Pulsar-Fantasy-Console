import { BLOCKLY_WORKSPACE_MAX_BYTES, GLOBAL_SCENE_ID } from '../lib/tilemapCodec';
import type { CraftCartridge } from '../types/craft';

const BLOCKLY_STORAGE_PREFIX = 'craft_os_blockly_v2_';
const MAX_WORKSPACE_CHARS = BLOCKLY_WORKSPACE_MAX_BYTES;

/**
 * Merges any uncommitted/live per-scene Blockly JSON workspaces stored in
 * browser localStorage into a CraftCartridge snapshot before exporting,
 * publishing to Store, or hydrating the headless Stage runtime.
 */
export function mergeCartridgeWithLocalBlockly(cartridge: CraftCartridge): CraftCartridge {
  const mergedWorkspaces: Record<string, string> = {
    ...(cartridge.blocklyWorkspaces ?? {}),
  };

  if (typeof window === 'undefined' || !window.localStorage) {
    return Object.keys(mergedWorkspaces).length > 0
      ? { ...cartridge, blocklyWorkspaces: mergedWorkspaces }
      : cartridge;
  }

  const sceneList = cartridge.projectConfig?.scenes ?? [
    { id: 'scene_1', name: 'Scene 1', bgColorIndex: cartridge.stageConfig.bgColorIndex },
  ];
  const primarySceneId =
    cartridge.projectConfig?.startSceneId || sceneList[0]?.id || 'scene_1';

  let changed = false;
  try {
    const idsToMerge = new Set<string>([GLOBAL_SCENE_ID, ...sceneList.map((sc) => sc.id)]);
    const keyPrefix = `${BLOCKLY_STORAGE_PREFIX}${cartridge.id}__`;
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(keyPrefix)) {
        const sid = k.slice(keyPrefix.length);
        if (sid) idsToMerge.add(sid);
      }
    }
    for (const sid of idsToMerge) {
      const raw = window.localStorage.getItem(`${keyPrefix}${sid}`);
      if (raw && raw.length <= MAX_WORKSPACE_CHARS && mergedWorkspaces[sid] !== raw) {
        mergedWorkspaces[sid] = raw;
        changed = true;
      }
    }

    // Legacy single-workspace fallback for primary scene if per-scene key isn't saved yet
    if (!mergedWorkspaces[primarySceneId]) {
      const legacyRaw = window.localStorage.getItem(`${BLOCKLY_STORAGE_PREFIX}${cartridge.id}`);
      if (legacyRaw && legacyRaw.length <= MAX_WORKSPACE_CHARS) {
        mergedWorkspaces[primarySceneId] = legacyRaw;
        changed = true;
      }
    }
  } catch {
    // Ignore localStorage access restrictions
  }

  if (!changed) {
    return cartridge;
  }

  return {
    ...cartridge,
    blocklyWorkspaces: mergedWorkspaces,
  };
}

/**
 * Persist imported cartridge Blockly workspaces into localStorage so the Blocks editor
 * immediately reflects projects pulled from DH0: or restored from a .zip backup.
 */
export function writeBlocklyWorkspacesToLocalStorage(cartridge: CraftCartridge): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const workspaces = cartridge.blocklyWorkspaces;
  if (!workspaces) return;
  const keyPrefix = `${BLOCKLY_STORAGE_PREFIX}${cartridge.id}__`;
  try {
    for (const [sid, raw] of Object.entries(workspaces)) {
      if (typeof raw === 'string' && raw.length > 0 && raw.length <= MAX_WORKSPACE_CHARS) {
        window.localStorage.setItem(`${keyPrefix}${sid}`, raw);
      }
    }
  } catch {
    // Ignore quota / access errors
  }
}
