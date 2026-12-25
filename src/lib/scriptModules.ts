/**
 * Modular Blockly script tab helpers.
 * Scripts live inside `cartridge.blocklyWorkspaces` keyed as `mod:<id>`
 * so they remain 100% backward-compatible with existing save files and exports.
 * All module scripts run alongside ★ GLOBAL and the active scene script.
 */

export const SCRIPT_MODULE_PREFIX = 'mod:' as const;
export const MAX_SCRIPT_MODULES = 16;

export const SCRIPT_MODULE_PRESETS = [
  'Player',
  'Weapons',
  'Enemies',
  'Boss',
  'HUD',
  'Audio',
] as const;

export interface ScriptModuleEntry {
  key: string; // e.g. "mod:player"
  id: string;  // e.g. "player"
  label: string; // e.g. "Player"
}

export function isScriptModuleKey(key: string): boolean {
  return key.startsWith(SCRIPT_MODULE_PREFIX) && key.length > SCRIPT_MODULE_PREFIX.length;
}

export function slugifyScriptModuleId(name: string): string {
  const clean = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  return clean || 'script';
}

export function makeScriptModuleKey(id: string): string {
  return `${SCRIPT_MODULE_PREFIX}${slugifyScriptModuleId(id)}`;
}

export function formatScriptModuleLabel(key: string): string {
  const raw = isScriptModuleKey(key) ? key.slice(SCRIPT_MODULE_PREFIX.length) : key;
  return raw
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ') || 'Script';
}

export function listScriptModules(
  workspaces: Record<string, string> | undefined,
  extraKeys: string[] = []
): ScriptModuleEntry[] {
  const seen = new Set<string>();
  const out: ScriptModuleEntry[] = [];
  const allKeys = [...Object.keys(workspaces ?? {}), ...extraKeys];
  for (const key of allKeys) {
    if (!isScriptModuleKey(key) || seen.has(key)) continue;
    seen.add(key);
    if (out.length >= MAX_SCRIPT_MODULES) break;
    out.push({
      key,
      id: key.slice(SCRIPT_MODULE_PREFIX.length),
      label: formatScriptModuleLabel(key),
    });
  }
  return out;
}

export function buildEmptyScriptModuleWorkspace(): Record<string, unknown> {
  return {
    blocks: {
      languageVersion: 0,
      blocks: [
        {
          type: 'craft_event_tick',
          x: 36,
          y: 28,
        },
      ],
    },
  };
}
