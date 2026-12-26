/**
 * Modular Blockly script tab helpers.
 * Scripts live inside `cartridge.blocklyWorkspaces` keyed as `mod:<id>`
 * so they remain 100% backward-compatible with existing save files and exports.
 * All module scripts run alongside ★ GLOBAL and the active scene script.
 */

export const SCRIPT_MODULE_PREFIX = 'mod:' as const;
export const MAX_SCRIPT_MODULES = 16;

export const SCRIPT_MODULE_PRESETS = [
  'Controls',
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

const MODULE_LABEL_ACRONYMS = new Set(['hud', 'ai', 'fx', 'sfx', 'ui', 'npc']);

export function formatScriptModuleLabel(key: string): string {
  const raw = isScriptModuleKey(key) ? key.slice(SCRIPT_MODULE_PREFIX.length) : key;
  return (
    raw
      .split('_')
      .filter(Boolean)
      .map((part) => {
        const lower = part.toLowerCase();
        return MODULE_LABEL_ACRONYMS.has(lower)
          ? lower.toUpperCase()
          : part.charAt(0).toUpperCase() + part.slice(1);
      })
      .join(' ') || 'Script'
  );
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

function collectImportedScriptKeysFromNode(node: unknown, out: Set<string>): void {
  if (!node || typeof node !== 'object') return;
  const obj = node as {
    type?: unknown;
    fields?: Record<string, unknown>;
    inputs?: Record<string, { block?: unknown; shadow?: unknown } | undefined>;
    next?: { block?: unknown };
  };
  if (obj.type === 'craft_import_script') {
    const raw = String(obj.fields?.SCRIPT ?? '').trim();
    if (isScriptModuleKey(raw)) {
      out.add(raw);
    }
  }
  if (obj.inputs && typeof obj.inputs === 'object') {
    for (const inp of Object.values(obj.inputs)) {
      if (inp?.block) collectImportedScriptKeysFromNode(inp.block, out);
      if (inp?.shadow) collectImportedScriptKeysFromNode(inp.shadow, out);
    }
  }
  if (obj.next?.block) {
    collectImportedScriptKeysFromNode(obj.next.block, out);
  }
}

/**
 * Returns the set of `mod:*` script keys referenced by any `craft_import_script`
 * block across the given workspaces. Modules referenced this way become
 * reusable on-demand modules scoped strictly to tabs that import them.
 */
export function findImportedScriptModuleKeys(
  workspaces: Record<string, string | undefined> | undefined
): Set<string> {
  const out = new Set<string>();
  if (!workspaces) return out;
  for (const raw of Object.values(workspaces)) {
    if (!raw || typeof raw !== 'string') continue;
    try {
      const parsed = JSON.parse(raw) as { blocks?: { blocks?: unknown[] } };
      const top = parsed?.blocks?.blocks;
      if (!Array.isArray(top)) continue;
      for (const blk of top) {
        collectImportedScriptKeysFromNode(blk, out);
      }
    } catch {
      // ignore malformed workspace JSON
    }
  }
  return out;
}

