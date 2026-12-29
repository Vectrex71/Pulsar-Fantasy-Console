import * as Blockly from 'blockly';
import {
  collectReferencedVariableIds,
  serializeBlockStackForTransfer,
  type SerializedBlockTransferPayload,
  type SerializedVariableDef,
} from './blockTransfer';

export const PULSAR_BLOCK_SNIPPET_LANG = 'pulsar-blocks';
const MAX_SNIPPET_STACKS = 24;
const MAX_SNIPPET_BLOCKS = 250;
const MAX_NODE_DEPTH = 48;

export interface PulsarBlockSnippetPayload {
  format: 'pulsar-blocks';
  version: 1;
  title?: string;
  stacks: SerializedBlockTransferPayload[];
  blockCount: number;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function countValidBlocks(node: unknown, depth = 0): number | null {
  if (depth > MAX_NODE_DEPTH || !isPlainRecord(node)) return null;
  if (typeof node.type !== 'string' || !node.type.trim() || node.type.length > 80) {
    return null;
  }
  let count = 1;

  if (node.inputs !== undefined) {
    if (!isPlainRecord(node.inputs)) return null;
    for (const inputVal of Object.values(node.inputs)) {
      if (!isPlainRecord(inputVal)) continue;
      if (inputVal.block !== undefined) {
        const sub = countValidBlocks(inputVal.block, depth + 1);
        if (sub === null) return null;
        count += sub;
      }
      if (inputVal.shadow !== undefined) {
        const sub = countValidBlocks(inputVal.shadow, depth + 1);
        if (sub === null) return null;
        count += sub;
      }
      if (count > MAX_SNIPPET_BLOCKS) return null;
    }
  }

  if (node.next !== undefined) {
    if (!isPlainRecord(node.next)) return null;
    if (node.next.block !== undefined) {
      const sub = countValidBlocks(node.next.block, depth + 1);
      if (sub === null) return null;
      count += sub;
    }
  }

  return count <= MAX_SNIPPET_BLOCKS ? count : null;
}

function sanitizeVariables(raw: unknown): SerializedVariableDef[] {
  if (!Array.isArray(raw)) return [];
  const out: SerializedVariableDef[] = [];
  for (const v of raw) {
    if (!isPlainRecord(v)) continue;
    if (typeof v.name !== 'string' || typeof v.id !== 'string') continue;
    const name = v.name.trim().slice(0, 64);
    const id = v.id.trim().slice(0, 128);
    if (!name || !id) continue;
    const def: SerializedVariableDef = { name, id };
    if (typeof v.type === 'string' && v.type.trim()) {
      def.type = v.type.trim().slice(0, 48);
    }
    out.push(def);
  }
  return out;
}

function remapVariableIds(node: unknown, idMap: Map<string, string>, depth = 0): void {
  if (depth > MAX_NODE_DEPTH || !isPlainRecord(node) || idMap.size === 0) return;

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
      if (inputVal.block) remapVariableIds(inputVal.block, idMap, depth + 1);
      if (inputVal.shadow) remapVariableIds(inputVal.shadow, idMap, depth + 1);
    }
  }

  if (isPlainRecord(node.next) && node.next.block) {
    remapVariableIds(node.next.block, idMap, depth + 1);
  }
}

function normalizeStack(raw: unknown): SerializedBlockTransferPayload | null {
  if (!isPlainRecord(raw)) return null;
  const blockStateRaw = raw.blockState;
  if (!isPlainRecord(blockStateRaw)) return null;
  const blockCount = countValidBlocks(blockStateRaw);
  if (blockCount === null || blockCount <= 0) return null;
  const blockType = String(blockStateRaw.type);
  const variables = sanitizeVariables(raw.variables);
  return {
    blockState: cloneJson(blockStateRaw),
    variables,
    blockType,
    blockCount,
  };
}

function stripOuterFence(rawText: string): string {
  const trimmed = rawText.trim();
  const match = trimmed.match(/^```(?:pulsar-blocks|json)?[ \t]*\r?\n([\s\S]*?)\r?\n?```$/i);
  if (match && match[1]) {
    return match[1].trim();
  }
  return trimmed;
}

/**
 * Serializes a single Blockly block stack (including referenced variables) into a shareable snippet.
 */
export function serializeBlockToSnippet(
  block: Blockly.Block,
  workspace: Blockly.Workspace,
  title?: string
): PulsarBlockSnippetPayload | null {
  const stack = serializeBlockStackForTransfer(block, workspace);
  if (!stack) return null;
  const cleanTitle = title?.trim().slice(0, 64);
  return {
    format: 'pulsar-blocks',
    version: 1,
    ...(cleanTitle ? { title: cleanTitle } : {}),
    stacks: [stack],
    blockCount: stack.blockCount,
  };
}

/**
 * Serializes all top-level block stacks in a Blockly workspace tab into a shareable snippet.
 */
export function serializeWorkspaceToSnippet(
  workspace: Blockly.Workspace,
  title?: string
): PulsarBlockSnippetPayload | null {
  const topBlocks = workspace.getTopBlocks(true);
  if (topBlocks.length === 0) return null;

  const stacks: SerializedBlockTransferPayload[] = [];
  let totalBlocks = 0;

  for (const blk of topBlocks) {
    if (stacks.length >= MAX_SNIPPET_STACKS) break;
    const stack = serializeBlockStackForTransfer(blk, workspace);
    if (!stack) continue;
    if (totalBlocks + stack.blockCount > MAX_SNIPPET_BLOCKS) break;
    stacks.push(stack);
    totalBlocks += stack.blockCount;
  }

  if (stacks.length === 0) return null;
  const cleanTitle = title?.trim().slice(0, 64);
  return {
    format: 'pulsar-blocks',
    version: 1,
    ...(cleanTitle ? { title: cleanTitle } : {}),
    stacks,
    blockCount: totalBlocks,
  };
}

/**
 * Converts a saved Project/Store `code` asset's Blockly workspace JSON into a shareable snippet.
 */
export function serializeBlocklyJsonToSnippet(
  blocklyJson: string | undefined,
  title?: string
): PulsarBlockSnippetPayload | null {
  if (!blocklyJson) return null;
  return parseBlockSnippet(blocklyJson, title);
}

/**
 * Encodes a validated snippet payload as compact JSON or a fenced ```pulsar-blocks``` block.
 */
export function formatBlockSnippetText(
  payload: PulsarBlockSnippetPayload,
  options?: { fenced?: boolean }
): string {
  const json = JSON.stringify(payload);
  if (options?.fenced === false) return json;
  return `\`\`\`${PULSAR_BLOCK_SNIPPET_LANG}\n${json}\n\`\`\``;
}

/**
 * Safely parses a ```pulsar-blocks``` snippet, raw snippet JSON, single transfer stack,
 * or full Blockly workspace JSON snapshot. Never executes code or HTML.
 */
export function parseBlockSnippet(
  rawText: string,
  fallbackTitle?: string
): PulsarBlockSnippetPayload | null {
  if (!rawText || typeof rawText !== 'string') return null;
  const candidate = stripOuterFence(rawText);
  if (!candidate || candidate.length > 64_000) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    return null;
  }
  if (!isPlainRecord(parsed)) return null;

  // 1. Standard PulsarBlockSnippetPayload
  if (parsed.format === 'pulsar-blocks' && Array.isArray(parsed.stacks)) {
    const stacks: SerializedBlockTransferPayload[] = [];
    let total = 0;
    for (const rawStack of parsed.stacks.slice(0, MAX_SNIPPET_STACKS)) {
      const normalized = normalizeStack(rawStack);
      if (!normalized) continue;
      if (total + normalized.blockCount > MAX_SNIPPET_BLOCKS) break;
      stacks.push(normalized);
      total += normalized.blockCount;
    }
    if (stacks.length === 0) return null;
    const rawTitle = typeof parsed.title === 'string' ? parsed.title.trim().slice(0, 64) : '';
    const title = rawTitle || fallbackTitle?.trim().slice(0, 64) || undefined;
    return {
      format: 'pulsar-blocks',
      version: 1,
      ...(title ? { title } : {}),
      stacks,
      blockCount: total,
    };
  }

  // 2. Single SerializedBlockTransferPayload
  if (isPlainRecord(parsed.blockState)) {
    const normalized = normalizeStack(parsed);
    if (!normalized) return null;
    const title = fallbackTitle?.trim().slice(0, 64) || undefined;
    return {
      format: 'pulsar-blocks',
      version: 1,
      ...(title ? { title } : {}),
      stacks: [normalized],
      blockCount: normalized.blockCount,
    };
  }

  // 3. Raw Blockly workspace snapshot ({ blocks: { blocks: [...] }, variables?: [...] })
  if (isPlainRecord(parsed.blocks) && Array.isArray(parsed.blocks.blocks)) {
    const allVars = sanitizeVariables(parsed.variables);
    const varsById = new Map<string, SerializedVariableDef>();
    for (const v of allVars) varsById.set(v.id, v);

    const stacks: SerializedBlockTransferPayload[] = [];
    let total = 0;
    for (const rawBlock of parsed.blocks.blocks.slice(0, MAX_SNIPPET_STACKS)) {
      const count = countValidBlocks(rawBlock);
      if (count === null || count <= 0) continue;
      if (total + count > MAX_SNIPPET_BLOCKS) break;
      const cloned = cloneJson(rawBlock as Record<string, unknown>);
      const refs = collectReferencedVariableIds(cloned);
      const stackVars: SerializedVariableDef[] = [];
      for (const id of refs) {
        const found = varsById.get(id);
        if (found) stackVars.push(found);
      }
      stacks.push({
        blockState: cloned,
        variables: stackVars,
        blockType: String(cloned.type),
        blockCount: count,
      });
      total += count;
    }
    if (stacks.length === 0) return null;
    const title = fallbackTitle?.trim().slice(0, 64) || undefined;
    return {
      format: 'pulsar-blocks',
      version: 1,
      ...(title ? { title } : {}),
      stacks,
      blockCount: total,
    };
  }

  return null;
}

/**
 * Appends all stacks of a validated snippet into the target Blockly workspace,
 * safely reusing matching variables (by name & type) and offsetting positions
 * so inserted stacks don't overlap existing blocks.
 */
export function appendBlockSnippetToWorkspace(
  snippet: PulsarBlockSnippetPayload,
  workspace: Blockly.WorkspaceSvg
): { insertedStacks: number; insertedBlocks: number } {
  const existingBlocks = workspace.getTopBlocks(false);
  let baseY = 36;
  if (existingBlocks.length > 0) {
    let maxBottom = 36;
    for (const blk of existingBlocks) {
      try {
        const xy = blk.getRelativeToSurfaceXY();
        const size = blk.getHeightWidth();
        const bottom = xy.y + Math.max(48, size.height);
        if (bottom > maxBottom) maxBottom = bottom;
      } catch {
        const xy = blk.getRelativeToSurfaceXY();
        if (xy.y + 80 > maxBottom) maxBottom = xy.y + 80;
      }
    }
    baseY = Math.round(maxBottom + 44);
  }

  const varMap = workspace.getVariableMap();
  const byNameType = new Map<string, string>();
  const existingIds = new Set<string>();
  for (const model of varMap.getAllVariables()) {
    existingIds.add(model.getId());
    byNameType.set(`${model.getType()}::${model.getName()}`, model.getId());
  }

  let insertedStacks = 0;
  let insertedBlocks = 0;
  const cursorX = 36;
  let cursorY = baseY;
  let lastInserted: Blockly.Block | null = null;

  for (const stack of snippet.stacks) {
    const idRemap = new Map<string, string>();
    for (const incomingVar of stack.variables) {
      if (existingIds.has(incomingVar.id)) continue;
      const vType = incomingVar.type ?? '';
      const key = `${vType}::${incomingVar.name}`;
      const existingIdByName = byNameType.get(key);
      if (existingIdByName) {
        idRemap.set(incomingVar.id, existingIdByName);
      } else {
        const created = varMap.createVariable(incomingVar.name, vType, incomingVar.id);
        existingIds.add(created.getId());
        byNameType.set(key, created.getId());
      }
    }

    const clonedState = cloneJson(stack.blockState);
    remapVariableIds(clonedState, idRemap);
    clonedState.x = cursorX;
    clonedState.y = cursorY;

    const appended = Blockly.serialization.blocks.append(
      clonedState as unknown as Blockly.serialization.blocks.State,
      workspace
    );
    if (appended) {
      lastInserted = appended;
      insertedStacks += 1;
      insertedBlocks += stack.blockCount;
      try {
        const size = (appended as Blockly.BlockSvg).getHeightWidth();
        cursorY += Math.max(88, Math.round(size.height + 36));
      } catch {
        cursorY += 120;
      }
    }
  }

  if (lastInserted) {
    try {
      workspace.centerOnBlock(lastInserted.id);
    } catch {
      // ignore scroll/center errors in headless states
    }
  }

  return { insertedStacks, insertedBlocks };
}
