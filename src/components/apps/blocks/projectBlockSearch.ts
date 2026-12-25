export interface ProjectBlockTabSource {
  key: string;
  label: string;
  kind: 'global' | 'module' | 'scene';
  snapshot: Record<string, unknown> | null;
}

export interface ProjectBlockSearchHit {
  tabKey: string;
  tabLabel: string;
  tabKind: 'global' | 'module' | 'scene';
  blockId: string | null;
  blockType: string;
  preview: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function formatBlockTypeLabel(type: string): string {
  return type
    .replace(/^craft_/, '')
    .replace(/_/g, ' ')
    .trim();
}

function buildVarNameMap(snapshot: Record<string, unknown> | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!snapshot || !Array.isArray(snapshot.variables)) return map;
  for (const entry of snapshot.variables) {
    if (isRecord(entry) && typeof entry.id === 'string' && typeof entry.name === 'string') {
      map.set(entry.id, entry.name);
    }
  }
  return map;
}

function collectBlockTextParts(
  block: Record<string, unknown>,
  varNames: Map<string, string>
): string[] {
  const parts: string[] = [];
  if (typeof block.type === 'string') {
    parts.push(block.type, formatBlockTypeLabel(block.type));
  }
  if (isRecord(block.fields)) {
    for (const val of Object.values(block.fields)) {
      if (typeof val === 'string' || typeof val === 'number') {
        parts.push(String(val));
      } else if (isRecord(val)) {
        if (typeof val.id === 'string') {
          const vName = varNames.get(val.id);
          if (vName) parts.push(vName);
        }
        if (typeof val.name === 'string') {
          parts.push(val.name);
        }
      }
    }
  }
  if (isRecord(block.extraState) && typeof block.extraState.name === 'string') {
    parts.push(block.extraState.name);
  }
  return parts;
}

function makePreview(block: Record<string, unknown>, varNames: Map<string, string>): string {
  const label =
    typeof block.type === 'string' ? formatBlockTypeLabel(block.type) : 'block';
  const fieldVals: string[] = [];
  if (isRecord(block.fields)) {
    for (const val of Object.values(block.fields)) {
      if (typeof val === 'string' && val.trim()) {
        fieldVals.push(val.trim());
      } else if (typeof val === 'number') {
        fieldVals.push(String(val));
      } else if (isRecord(val) && typeof val.id === 'string') {
        const vName = varNames.get(val.id);
        if (vName) fieldVals.push(vName);
      }
      if (fieldVals.length >= 2) break;
    }
  }
  return fieldVals.length > 0 ? `${label}: ${fieldVals.join(' · ')}` : label;
}

export function searchBlocksAcrossTabs(
  query: string,
  tabs: ProjectBlockTabSource[],
  maxResults = 40
): ProjectBlockSearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: ProjectBlockSearchHit[] = [];

  for (const tab of tabs) {
    if (!tab.snapshot) continue;
    const blocksObj = isRecord(tab.snapshot.blocks) ? tab.snapshot.blocks : null;
    const topBlocks = blocksObj && Array.isArray(blocksObj.blocks) ? blocksObj.blocks : [];
    const varNames = buildVarNameMap(tab.snapshot);

    const visit = (node: unknown) => {
      if (hits.length >= maxResults || !isRecord(node)) return;
      const parts = collectBlockTextParts(node, varNames);
      const haystack = parts.join(' ').toLowerCase();
      if (haystack.includes(q)) {
        hits.push({
          tabKey: tab.key,
          tabLabel: tab.label,
          tabKind: tab.kind,
          blockId: typeof node.id === 'string' ? node.id : null,
          blockType: typeof node.type === 'string' ? node.type : 'block',
          preview: makePreview(node, varNames),
        });
      }
      if (isRecord(node.inputs)) {
        for (const inputVal of Object.values(node.inputs)) {
          if (!isRecord(inputVal)) continue;
          if (inputVal.block) visit(inputVal.block);
          if (inputVal.shadow) visit(inputVal.shadow);
        }
      }
      if (isRecord(node.next) && node.next.block) {
        visit(node.next.block);
      }
    };

    for (const root of topBlocks) {
      if (hits.length >= maxResults) break;
      visit(root);
    }
  }

  return hits;
}
