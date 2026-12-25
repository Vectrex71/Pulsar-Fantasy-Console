import * as Blockly from 'blockly';

export interface SerializedVariableDef {
  name: string;
  id: string;
  type?: string;
}

export interface SerializedBlockTransferPayload {
  blockState: Record<string, unknown>;
  variables: SerializedVariableDef[];
  blockType: string;
  blockCount: number;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function countBlocksInState(node: unknown): number {
  if (!isPlainRecord(node)) return 0;
  let total = typeof node.type === 'string' ? 1 : 0;

  if (isPlainRecord(node.inputs)) {
    for (const inputVal of Object.values(node.inputs)) {
      if (!isPlainRecord(inputVal)) continue;
      if (inputVal.block) total += countBlocksInState(inputVal.block);
      if (inputVal.shadow) total += countBlocksInState(inputVal.shadow);
    }
  }

  if (isPlainRecord(node.next) && node.next.block) {
    total += countBlocksInState(node.next.block);
  }

  return total;
}

export function collectReferencedVariableIds(node: unknown, out: Set<string> = new Set()): Set<string> {
  if (!isPlainRecord(node)) return out;

  if (isPlainRecord(node.fields)) {
    for (const fieldVal of Object.values(node.fields)) {
      if (isPlainRecord(fieldVal) && typeof fieldVal.id === 'string' && fieldVal.id) {
        out.add(fieldVal.id);
      }
    }
  }

  if (isPlainRecord(node.inputs)) {
    for (const inputVal of Object.values(node.inputs)) {
      if (!isPlainRecord(inputVal)) continue;
      if (inputVal.block) collectReferencedVariableIds(inputVal.block, out);
      if (inputVal.shadow) collectReferencedVariableIds(inputVal.shadow, out);
    }
  }

  if (isPlainRecord(node.next) && node.next.block) {
    collectReferencedVariableIds(node.next.block, out);
  }

  return out;
}

function remapVariableIds(node: unknown, idMap: Map<string, string>): void {
  if (!isPlainRecord(node) || idMap.size === 0) return;

  if (isPlainRecord(node.fields)) {
    for (const fieldVal of Object.values(node.fields)) {
      if (isPlainRecord(fieldVal) && typeof fieldVal.id === 'string') {
        const mapped = idMap.get(fieldVal.id);
        if (mapped) {
          fieldVal.id = mapped;
        }
      }
    }
  }

  if (isPlainRecord(node.inputs)) {
    for (const inputVal of Object.values(node.inputs)) {
      if (!isPlainRecord(inputVal)) continue;
      if (inputVal.block) remapVariableIds(inputVal.block, idMap);
      if (inputVal.shadow) remapVariableIds(inputVal.shadow, idMap);
    }
  }

  if (isPlainRecord(node.next) && node.next.block) {
    remapVariableIds(node.next.block, idMap);
  }
}

export function serializeBlockStackForTransfer(
  block: Blockly.Block,
  sourceWorkspace: Blockly.Workspace
): SerializedBlockTransferPayload | null {
  const saved = Blockly.serialization.blocks.save(block, {
    addCoordinates: true,
    addInputBlocks: true,
    addNextBlocks: true,
    saveIds: false,
  });
  if (!saved || !isPlainRecord(saved)) return null;

  const blockState = cloneJson(saved as Record<string, unknown>);
  const referencedIds = collectReferencedVariableIds(blockState);
  const variables: SerializedVariableDef[] = [];

  if (referencedIds.size > 0) {
    for (const model of sourceWorkspace.getVariableMap().getAllVariables()) {
      const id = model.getId();
      if (referencedIds.has(id)) {
        const def: SerializedVariableDef = {
          name: model.getName(),
          id,
        };
        const varType = model.getType();
        if (varType) def.type = varType;
        variables.push(def);
      }
    }
  }

  return {
    blockState,
    variables,
    blockType: block.type,
    blockCount: Math.max(1, countBlocksInState(blockState)),
  };
}

export function mergeBlockIntoWorkspaceSnapshot(
  targetSnapshot: Record<string, unknown> | null,
  payload: SerializedBlockTransferPayload
): { snapshot: Record<string, unknown>; x: number; y: number } {
  const next: Record<string, unknown> = targetSnapshot
    ? cloneJson(targetSnapshot)
    : { blocks: { languageVersion: 0, blocks: [] } };

  const blocksObj = isPlainRecord(next.blocks)
    ? next.blocks
    : { languageVersion: 0, blocks: [] };
  if (typeof blocksObj.languageVersion !== 'number') {
    blocksObj.languageVersion = 0;
  }
  const existingBlocks = Array.isArray(blocksObj.blocks) ? blocksObj.blocks : [];

  let nextY = 28;
  if (existingBlocks.length > 0) {
    let maxY = 28;
    for (const blk of existingBlocks) {
      if (isPlainRecord(blk) && typeof blk.y === 'number' && blk.y > maxY) {
        maxY = blk.y;
      }
    }
    nextY = maxY + 140;
  }
  const nextX = 36;

  // Merge referenced variables and remap IDs if a variable with the same name & type already exists
  const existingVars: SerializedVariableDef[] = Array.isArray(next.variables)
    ? (next.variables.filter((v) => isPlainRecord(v) && typeof v.name === 'string' && typeof v.id === 'string') as unknown as SerializedVariableDef[])
    : [];

  const byId = new Map<string, SerializedVariableDef>();
  const byNameType = new Map<string, SerializedVariableDef>();
  for (const v of existingVars) {
    byId.set(v.id, v);
    byNameType.set(`${v.type ?? ''}::${v.name}`, v);
  }

  const idRemap = new Map<string, string>();
  const varsToAdd: SerializedVariableDef[] = [];

  for (const incoming of payload.variables) {
    if (byId.has(incoming.id)) continue;
    const key = `${incoming.type ?? ''}::${incoming.name}`;
    const sameName = byNameType.get(key);
    if (sameName) {
      idRemap.set(incoming.id, sameName.id);
    } else {
      const clonedVar: SerializedVariableDef = {
        name: incoming.name,
        id: incoming.id,
      };
      if (incoming.type) clonedVar.type = incoming.type;
      varsToAdd.push(clonedVar);
      byId.set(clonedVar.id, clonedVar);
      byNameType.set(key, clonedVar);
    }
  }

  const clonedBlock = cloneJson(payload.blockState);
  remapVariableIds(clonedBlock, idRemap);
  clonedBlock.x = nextX;
  clonedBlock.y = nextY;

  blocksObj.blocks = [...existingBlocks, clonedBlock];
  next.blocks = blocksObj;

  if (existingVars.length > 0 || varsToAdd.length > 0) {
    next.variables = [...existingVars, ...varsToAdd];
  }

  return { snapshot: next, x: nextX, y: nextY };
}
