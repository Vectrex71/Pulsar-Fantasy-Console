import * as Blockly from 'blockly';
import type {
  ActorPropKey,
  CompiledBlockProgram,
  DrumKind,
  GamepadAxisId,
  GamepadButtonId,
  ParticleStyleKind,
  SceneTransitionKind,
  StageRuntimeApi,
  TileZoneKind,
  WaveKind,
} from '../../../lib/blockRuntime';
import type { SfxKind } from '../../../lib/soundEngine';
import type { ProjectAsset } from '../../../types/craft';
import type { ProjectScene } from '../../../lib/projectProperties';
import { isScriptModuleKey, listScriptModules } from '../../../lib/scriptModules';
import {
  ensureCraftBlocksRegistered,
  getAssetLabelById,
  getSceneLabelById,
  getScriptLabelById,
  setBlocklyAssetCatalog,
  setBlocklySceneCatalog,
  setBlocklyScriptCatalog,
} from './craftBlockDefs';

// Re-export modular block definitions, toolbox, and themes for CraftBlocksApp
export {
  setBlocklyAssetCatalog,
  setBlocklySceneCatalog,
  setBlocklyScriptCatalog,
  getAssetLabelById,
  getSceneLabelById,
  getScriptLabelById,
  ensureCraftBlocksRegistered,
} from './craftBlockDefs';

export {
  CRAFT_TOOLBOX,
  CRAFT_BLOCKLY_THEME,
  CRAFT_BLOCKLY_THEME_SLATE,
  CRAFT_BLOCKLY_THEME_BEIGE,
  getCraftBlocklyTheme,
  buildEmptyStarterWorkspace,
} from './craftToolbox';

// ─────────────────────────────────────────────────────────────────────────────
// Safe AST Interpreter (Zero eval / new Function)
// ─────────────────────────────────────────────────────────────────────────────
type Val = number | boolean | string | null | Val[];

interface ProcDef {
  name: string;
  paramKeys: string[];
  stack: Blockly.Block | null;
  returnBlock: Blockly.Block | null;
}

interface ExecContext {
  api: StageRuntimeApi;
  vars: Map<string, Val>;
  varNamesById: Map<string, string>;
  procs: Map<string, ProcDef>;
  stepsLeft: number;
  callDepth: number;
  signal?: 'break' | 'continue' | 'stop' | 'return';
  returnValue?: Val;
}

function resolveVarKey(varId: string, varNamesById: Map<string, string>): string {
  if (!varId) return '';
  return varNamesById.get(varId) ?? varId;
}

function toNum(v: Val): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function toBool(v: Val): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0 && !Number.isNaN(v);
  if (typeof v === 'string') return v.length > 0 && v !== '0' && v.toLowerCase() !== 'false';
  if (Array.isArray(v)) return v.length > 0;
  return false;
}

function toStr(v: Val): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return '0';
    return Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100);
  }
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (Array.isArray(v)) return v.map((item) => toStr(item)).join(', ');
  return '';
}

function isPrime(n: number): boolean {
  if (!Number.isInteger(n) || n < 2) return false;
  if (n === 2 || n === 3) return true;
  if (n % 2 === 0 || n % 3 === 0) return false;
  for (let i = 5; i * i <= n; i += 6) {
    if (n % i === 0 || n % (i + 2) === 0) return false;
  }
  return true;
}

function toTitleCase(str: string): string {
  return str.replace(/\S+/g, (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
}

function resolveBlocklyIndex(
  where: string,
  len: number,
  atVal: number,
  allowEndForInsert = false
): number {
  const maxIdx = allowEndForInsert ? len : len - 1;
  switch (where) {
    case 'FIRST':
      return 0;
    case 'LAST':
      return allowEndForInsert ? len : len - 1;
    case 'RANDOM':
      return len <= 0 ? 0 : Math.floor(Math.random() * (allowEndForInsert ? len + 1 : len));
    case 'FROM_END': {
      const at = Math.floor(atVal);
      return allowEndForInsert ? len - at + 1 : len - at;
    }
    case 'FROM_START':
    default: {
      const idx = Math.floor(atVal) - 1;
      return Math.max(0, Math.min(maxIdx, idx));
    }
  }
}

function callProcedure(
  block: Blockly.Block,
  ctx: ExecContext,
  expectsReturn: boolean
): Val {
  const name = String(block.getFieldValue('NAME') ?? '');
  const def = ctx.procs.get(name);
  if (!def || ctx.callDepth >= 16 || ctx.stepsLeft <= 0) {
    return expectsReturn ? 0 : null;
  }

  // Evaluate arguments before entering callee scope
  const argValues: Val[] = def.paramKeys.map((_, idx) =>
    evalExpr(block.getInputTargetBlock(`ARG${idx}`), ctx)
  );

  // Snapshot shadowed parameter variables so local params never clobber caller vars
  const saved = new Map<string, { existed: boolean; value: Val | undefined }>();
  for (let i = 0; i < def.paramKeys.length; i++) {
    const key = def.paramKeys[i];
    saved.set(key, { existed: ctx.vars.has(key), value: ctx.vars.get(key) });
    ctx.vars.set(key, argValues[i] ?? 0);
  }

  const prevSignal = ctx.signal;
  const prevReturn = ctx.returnValue;
  ctx.signal = undefined;
  ctx.returnValue = undefined;
  ctx.callDepth += 1;

  let result: Val = 0;
  try {
    execChain(def.stack, ctx);
    if (ctx.signal === 'return') {
      result = ctx.returnValue ?? 0;
    } else if (expectsReturn && def.returnBlock) {
      result = evalExpr(def.returnBlock, ctx);
    }
  } finally {
    ctx.callDepth -= 1;
    ctx.signal = prevSignal;
    ctx.returnValue = prevReturn;
    for (const [key, entry] of saved.entries()) {
      if (entry.existed && entry.value !== undefined) {
        ctx.vars.set(key, entry.value);
      } else {
        ctx.vars.delete(key);
      }
    }
  }

  return result;
}

function evalExpr(block: Blockly.Block | null, ctx: ExecContext): Val {
  if (!block || block.disposed || ctx.stepsLeft <= 0) return 0;
  ctx.stepsLeft -= 1;

  switch (block.type) {
    // ── Primitives & Variables ──
    case 'math_number':
      return Number(block.getFieldValue('NUM') ?? 0);

    case 'text':
      return String(block.getFieldValue('TEXT') ?? '');

    case 'logic_boolean':
      return block.getFieldValue('BOOL') === 'TRUE';

    case 'logic_null':
      return null;

    case 'variables_get': {
      const key = resolveVarKey(String(block.getFieldValue('VAR') ?? ''), ctx.varNamesById);
      return ctx.vars.get(key) ?? 0;
    }

    // ── Functions (Return) ──
    case 'procedures_callreturn':
      return callProcedure(block, ctx, true);

    // ── Logic ──
    case 'logic_negate':
      return !toBool(evalExpr(block.getInputTargetBlock('BOOL'), ctx));

    case 'logic_ternary': {
      const cond = toBool(evalExpr(block.getInputTargetBlock('IF'), ctx));
      return evalExpr(block.getInputTargetBlock(cond ? 'THEN' : 'ELSE'), ctx);
    }

    case 'logic_operation': {
      const op = block.getFieldValue('OP');
      const a = toBool(evalExpr(block.getInputTargetBlock('A'), ctx));
      if (op === 'AND') return a && toBool(evalExpr(block.getInputTargetBlock('B'), ctx));
      return a || toBool(evalExpr(block.getInputTargetBlock('B'), ctx));
    }

    case 'logic_compare': {
      const op = block.getFieldValue('OP');
      const a = evalExpr(block.getInputTargetBlock('A'), ctx);
      const b = evalExpr(block.getInputTargetBlock('B'), ctx);
      const bothNumeric = typeof a === 'number' && typeof b === 'number';
      if (op === 'EQ') return bothNumeric ? a === b : toStr(a) === toStr(b);
      if (op === 'NEQ') return bothNumeric ? a !== b : toStr(a) !== toStr(b);
      const na = toNum(a);
      const nb = toNum(b);
      if (op === 'LT') return na < nb;
      if (op === 'LTE') return na <= nb;
      if (op === 'GT') return na > nb;
      if (op === 'GTE') return na >= nb;
      return false;
    }

    // ── Math ──
    case 'math_arithmetic': {
      const op = block.getFieldValue('OP');
      const a = toNum(evalExpr(block.getInputTargetBlock('A'), ctx));
      const b = toNum(evalExpr(block.getInputTargetBlock('B'), ctx));
      switch (op) {
        case 'ADD':
          return a + b;
        case 'MINUS':
          return a - b;
        case 'MULTIPLY':
          return a * b;
        case 'DIVIDE':
          return b === 0 ? 0 : a / b;
        case 'POWER':
          return Math.pow(a, b);
        default:
          return 0;
      }
    }

    case 'math_random_int': {
      const from = Math.round(toNum(evalExpr(block.getInputTargetBlock('FROM'), ctx)));
      const to = Math.round(toNum(evalExpr(block.getInputTargetBlock('TO'), ctx)));
      const lo = Math.min(from, to);
      const hi = Math.max(from, to);
      return Math.floor(Math.random() * (hi - lo + 1)) + lo;
    }

    case 'math_random_float':
      return Math.random();

    case 'math_round': {
      const op = block.getFieldValue('OP');
      const n = toNum(evalExpr(block.getInputTargetBlock('NUM'), ctx));
      if (op === 'ROUNDUP') return Math.ceil(n);
      if (op === 'ROUNDDOWN') return Math.floor(n);
      return Math.round(n);
    }

    case 'math_single': {
      const op = block.getFieldValue('OP');
      const n = toNum(evalExpr(block.getInputTargetBlock('NUM'), ctx));
      switch (op) {
        case 'ROOT':
          return Math.sqrt(Math.max(0, n));
        case 'ABS':
          return Math.abs(n);
        case 'NEG':
          return -n;
        case 'LN':
          return n > 0 ? Math.log(n) : 0;
        case 'LOG10':
          return n > 0 ? Math.log10(n) : 0;
        case 'EXP':
          return Math.exp(n);
        case 'POW10':
          return Math.pow(10, n);
        default:
          return n;
      }
    }

    case 'math_trig': {
      const op = block.getFieldValue('OP');
      const n = toNum(evalExpr(block.getInputTargetBlock('NUM'), ctx));
      switch (op) {
        case 'SIN':
          return Math.sin((n * Math.PI) / 180);
        case 'COS':
          return Math.cos((n * Math.PI) / 180);
        case 'TAN':
          return Math.tan((n * Math.PI) / 180);
        case 'ASIN':
          return (Math.asin(Math.max(-1, Math.min(1, n))) * 180) / Math.PI;
        case 'ACOS':
          return (Math.acos(Math.max(-1, Math.min(1, n))) * 180) / Math.PI;
        case 'ATAN':
          return (Math.atan(n) * 180) / Math.PI;
        default:
          return 0;
      }
    }

    case 'math_constant': {
      const c = block.getFieldValue('CONSTANT');
      switch (c) {
        case 'PI':
          return Math.PI;
        case 'E':
          return Math.E;
        case 'GOLDEN_RATIO':
          return (1 + Math.sqrt(5)) / 2;
        case 'SQRT2':
          return Math.SQRT2;
        case 'SQRT1_2':
          return Math.SQRT1_2;
        case 'INFINITY':
          return Number.MAX_SAFE_INTEGER;
        default:
          return 0;
      }
    }

    case 'math_number_property': {
      const prop = block.getFieldValue('PROPERTY');
      const n = toNum(evalExpr(block.getInputTargetBlock('NUMBER_TO_CHECK'), ctx));
      switch (prop) {
        case 'EVEN':
          return n % 2 === 0;
        case 'ODD':
          return Math.abs(n % 2) === 1;
        case 'PRIME':
          return isPrime(n);
        case 'WHOLE':
          return n % 1 === 0;
        case 'POSITIVE':
          return n > 0;
        case 'NEGATIVE':
          return n < 0;
        case 'DIVISIBLE_BY': {
          const d = toNum(evalExpr(block.getInputTargetBlock('DIVISOR'), ctx));
          return d !== 0 && n % d === 0;
        }
        default:
          return false;
      }
    }

    case 'math_modulo': {
      const a = toNum(evalExpr(block.getInputTargetBlock('DIVIDEND'), ctx));
      const b = toNum(evalExpr(block.getInputTargetBlock('DIVISOR'), ctx));
      return b === 0 ? 0 : a % b;
    }

    case 'math_constrain': {
      const v = toNum(evalExpr(block.getInputTargetBlock('VALUE'), ctx));
      const lo = toNum(evalExpr(block.getInputTargetBlock('LOW'), ctx));
      const hi = toNum(evalExpr(block.getInputTargetBlock('HIGH'), ctx));
      return Math.max(lo, Math.min(hi, v));
    }

    case 'craft_lerp': {
      const a = toNum(evalExpr(block.getInputTargetBlock('A'), ctx));
      const b = toNum(evalExpr(block.getInputTargetBlock('B'), ctx));
      const t = toNum(evalExpr(block.getInputTargetBlock('T'), ctx));
      return a + (b - a) * t;
    }

    case 'craft_atan2': {
      const x1 = toNum(evalExpr(block.getInputTargetBlock('X1'), ctx));
      const y1 = toNum(evalExpr(block.getInputTargetBlock('Y1'), ctx));
      const x2 = toNum(evalExpr(block.getInputTargetBlock('X2'), ctx));
      const y2 = toNum(evalExpr(block.getInputTargetBlock('Y2'), ctx));
      return (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    }

    // ── Text ──
    case 'text_join': {
      let out = '';
      for (let i = 0; i < 32; i++) {
        const input = block.getInput(`ADD${i}`);
        if (!input) break;
        out += toStr(evalExpr(input.connection?.targetBlock() ?? null, ctx));
      }
      return out;
    }

    case 'text_length':
      return toStr(evalExpr(block.getInputTargetBlock('VALUE'), ctx)).length;

    case 'text_isEmpty':
      return toStr(evalExpr(block.getInputTargetBlock('VALUE'), ctx)).length === 0;

    case 'text_indexOf': {
      const text = toStr(evalExpr(block.getInputTargetBlock('VALUE'), ctx));
      const find = toStr(evalExpr(block.getInputTargetBlock('FIND'), ctx));
      const end = block.getFieldValue('END');
      const idx = end === 'LAST' ? text.lastIndexOf(find) : text.indexOf(find);
      return idx === -1 ? 0 : idx + 1;
    }

    case 'text_charAt': {
      const text = toStr(evalExpr(block.getInputTargetBlock('VALUE'), ctx));
      if (!text.length) return '';
      const where = String(block.getFieldValue('WHERE') ?? 'FROM_START');
      const at = toNum(evalExpr(block.getInputTargetBlock('AT'), ctx));
      const idx = resolveBlocklyIndex(where, text.length, at, false);
      return text.charAt(idx);
    }

    case 'text_getSubstring': {
      const text = toStr(evalExpr(block.getInputTargetBlock('STRING'), ctx));
      if (!text.length) return '';
      const where1 = String(block.getFieldValue('WHERE1') ?? 'FIRST');
      const where2 = String(block.getFieldValue('WHERE2') ?? 'LAST');
      const at1 = toNum(evalExpr(block.getInputTargetBlock('AT1'), ctx));
      const at2 = toNum(evalExpr(block.getInputTargetBlock('AT2'), ctx));
      const start = Math.max(0, resolveBlocklyIndex(where1, text.length, at1, false));
      const end = Math.min(text.length - 1, resolveBlocklyIndex(where2, text.length, at2, false));
      return end >= start ? text.slice(start, end + 1) : '';
    }

    case 'text_changeCase': {
      const text = toStr(evalExpr(block.getInputTargetBlock('TEXT'), ctx));
      const mode = block.getFieldValue('CASE');
      if (mode === 'UPPERCASE') return text.toUpperCase();
      if (mode === 'LOWERCASE') return text.toLowerCase();
      if (mode === 'TITLECASE') return toTitleCase(text);
      return text;
    }

    case 'text_trim': {
      const text = toStr(evalExpr(block.getInputTargetBlock('TEXT'), ctx));
      const mode = block.getFieldValue('MODE');
      if (mode === 'LEFT') return text.trimStart();
      if (mode === 'RIGHT') return text.trimEnd();
      return text.trim();
    }

    case 'craft_text_contains': {
      const text = toStr(evalExpr(block.getInputTargetBlock('TEXT'), ctx));
      const find = toStr(evalExpr(block.getInputTargetBlock('FIND'), ctx));
      return text.includes(find);
    }

    case 'craft_text_replace': {
      const find = toStr(evalExpr(block.getInputTargetBlock('FIND'), ctx));
      const replace = toStr(evalExpr(block.getInputTargetBlock('REPLACE'), ctx));
      const text = toStr(evalExpr(block.getInputTargetBlock('TEXT'), ctx));
      return find ? text.split(find).join(replace) : text;
    }

    case 'craft_text_split': {
      const text = toStr(evalExpr(block.getInputTargetBlock('TEXT'), ctx));
      const sep = toStr(evalExpr(block.getInputTargetBlock('SEP'), ctx));
      if (!text) return [];
      return text.split(sep);
    }

    case 'craft_list_join': {
      const list = evalExpr(block.getInputTargetBlock('LIST'), ctx);
      const sep = toStr(evalExpr(block.getInputTargetBlock('SEP'), ctx));
      return Array.isArray(list) ? list.map((x) => toStr(x)).join(sep) : toStr(list);
    }

    // ── Lists ──
    case 'lists_create_empty':
      return [];

    case 'lists_create_with': {
      const arr: Val[] = [];
      for (let i = 0; i < 64; i++) {
        const input = block.getInput(`ADD${i}`);
        if (!input) break;
        const target = input.connection?.targetBlock() ?? null;
        if (target) {
          arr.push(evalExpr(target, ctx));
        }
      }
      return arr;
    }

    case 'lists_repeat': {
      const item = evalExpr(block.getInputTargetBlock('ITEM'), ctx);
      const count = Math.max(0, Math.min(256, Math.floor(toNum(evalExpr(block.getInputTargetBlock('NUM'), ctx)))));
      const arr: Val[] = [];
      for (let i = 0; i < count; i++) arr.push(item);
      return arr;
    }

    case 'lists_length': {
      const list = evalExpr(block.getInputTargetBlock('VALUE'), ctx);
      if (Array.isArray(list)) return list.length;
      if (typeof list === 'string') return list.length;
      return 0;
    }

    case 'lists_isEmpty': {
      const list = evalExpr(block.getInputTargetBlock('VALUE'), ctx);
      if (Array.isArray(list)) return list.length === 0;
      if (typeof list === 'string') return list.length === 0;
      return true;
    }

    case 'lists_indexOf': {
      const list = evalExpr(block.getInputTargetBlock('VALUE'), ctx);
      if (!Array.isArray(list)) return 0;
      const find = evalExpr(block.getInputTargetBlock('FIND'), ctx);
      const end = block.getFieldValue('END');
      const idx =
        end === 'LAST'
          ? list.map((x) => toStr(x)).lastIndexOf(toStr(find))
          : list.map((x) => toStr(x)).indexOf(toStr(find));
      return idx === -1 ? 0 : idx + 1;
    }

    case 'lists_getIndex': {
      const list = evalExpr(block.getInputTargetBlock('VALUE'), ctx);
      if (!Array.isArray(list) || list.length === 0) return 0;
      const mode = String(block.getFieldValue('MODE') ?? 'GET');
      const where = String(block.getFieldValue('WHERE') ?? 'FROM_START');
      const at = toNum(evalExpr(block.getInputTargetBlock('AT'), ctx));
      const idx = resolveBlocklyIndex(where, list.length, at, false);
      if (idx < 0 || idx >= list.length) return 0;
      if (mode === 'GET_REMOVE') {
        const [removed] = list.splice(idx, 1);
        return removed ?? 0;
      }
      return list[idx] ?? 0;
    }

    // ── PULSAR Motion / Stage Reporters ──
    case 'craft_actor_prop': {
      const name = String(block.getFieldValue('ACTOR') ?? 'player');
      const prop = (block.getFieldValue('PROP') ?? 'x') as ActorPropKey;
      return ctx.api.getActorProp(name, prop);
    }

    case 'craft_actor_tag': {
      const name = String(block.getFieldValue('ACTOR') ?? 'player');
      return ctx.api.getActorTag(name);
    }

    case 'craft_actor_frame': {
      const name = String(block.getFieldValue('ACTOR') ?? 'player');
      return ctx.api.getActorFrame(name);
    }

    case 'craft_actor_frame_count': {
      const name = String(block.getFieldValue('ACTOR') ?? 'player');
      return ctx.api.getActorFrameCount(name);
    }

    case 'craft_actor_is_animating': {
      const name = String(block.getFieldValue('ACTOR') ?? 'player');
      return ctx.api.isActorAnimating(name);
    }

    case 'craft_actor_anim_state': {
      const name = String(block.getFieldValue('ACTOR') ?? 'player');
      return ctx.api.getActorAnimState(name);
    }

    case 'craft_actor_anim_finished': {
      const name = String(block.getFieldValue('ACTOR') ?? 'player');
      return ctx.api.isActorAnimFinished(name);
    }

    case 'craft_is_grounded': {
      const name = String(block.getFieldValue('ACTOR') ?? 'player');
      return ctx.api.isActorGrounded(name);
    }

    case 'craft_stage_size': {
      const dim = block.getFieldValue('DIM');
      return dim === 'height' ? ctx.api.getStageHeight() : ctx.api.getStageWidth();
    }

    case 'craft_world_size': {
      const dim = block.getFieldValue('DIM');
      return dim === 'height' ? ctx.api.getWorldHeight() : ctx.api.getWorldWidth();
    }

    case 'craft_camera_prop': {
      const axis = block.getFieldValue('AXIS') === 'y' ? 'y' : 'x';
      return ctx.api.getCameraProp(axis);
    }

    // ── PULSAR Scene Reporters ──
    case 'craft_current_scene_name':
      return ctx.api.getCurrentSceneName();

    case 'craft_current_scene_index':
      return ctx.api.getCurrentSceneIndex();

    case 'craft_scene_count':
      return ctx.api.getSceneCount();

    case 'craft_is_scene_active':
      return ctx.api.isSceneActive(String(block.getFieldValue('SCENE') ?? ''));

    // ── PULSAR Sensing & Joypad Reporters ──
    case 'craft_input_axis': {
      const axis = block.getFieldValue('AXIS') === 'vertical' ? 'vertical' : 'horizontal';
      return ctx.api.getInputAxis(axis);
    }

    case 'craft_gamepad_connected': {
      const pad = Number(block.getFieldValue('PAD') ?? 0);
      return ctx.api.isGamepadConnected(pad);
    }

    case 'craft_gamepad_button': {
      const pad = Number(block.getFieldValue('PAD') ?? 0);
      const btn = (block.getFieldValue('BTN') ?? 'a') as GamepadButtonId;
      return ctx.api.isGamepadButtonDown(pad, btn);
    }

    case 'craft_gamepad_axis': {
      const pad = Number(block.getFieldValue('PAD') ?? 0);
      const axis = (block.getFieldValue('AXIS') ?? 'lx') as GamepadAxisId;
      return ctx.api.getGamepadAxis(pad, axis);
    }

    case 'craft_key_held':
      return ctx.api.isKeyDown(String(block.getFieldValue('KEY') ?? ' '));

    case 'craft_any_key_held':
      return ctx.api.isAnyKeyDown();

    case 'craft_last_key_pressed':
      return ctx.api.getLastKeyPressed();

    case 'craft_music_is_playing':
      return ctx.api.isMusicPlaying();

    case 'craft_touching_actor':
      return ctx.api.isTouchingActor(
        String(block.getFieldValue('ACTOR_A') ?? 'player'),
        String(block.getFieldValue('ACTOR_B') ?? 'enemy')
      );

    case 'craft_touching_tag':
      return ctx.api.isTouchingTag(
        String(block.getFieldValue('ACTOR') ?? 'player'),
        String(block.getFieldValue('TAG') ?? 'enemy')
      );

    case 'craft_actor_touching_name':
      return ctx.api.getTouchedActorByTag(
        String(block.getFieldValue('ACTOR') ?? 'player'),
        String(block.getFieldValue('TAG') ?? 'enemy')
      );

    case 'craft_actor_get_data':
      return ctx.api.getActorData(
        toStr(evalExpr(block.getInputTargetBlock('ACTOR'), ctx)),
        toStr(evalExpr(block.getInputTargetBlock('KEY'), ctx))
      );

    case 'craft_list_actors_tag':
      return ctx.api.listActorsByTag(String(block.getFieldValue('TAG') ?? 'enemy'));

    case 'craft_raycast_tile_dist':
      return ctx.api.raycastTileDistance(
        toNum(evalExpr(block.getInputTargetBlock('X'), ctx)),
        toNum(evalExpr(block.getInputTargetBlock('Y'), ctx)),
        toNum(evalExpr(block.getInputTargetBlock('ANGLE'), ctx)),
        toNum(evalExpr(block.getInputTargetBlock('MAX'), ctx))
      );

    case 'craft_raycast_actor_hit':
      return ctx.api.raycastActorHit(
        toNum(evalExpr(block.getInputTargetBlock('X'), ctx)),
        toNum(evalExpr(block.getInputTargetBlock('Y'), ctx)),
        toNum(evalExpr(block.getInputTargetBlock('ANGLE'), ctx)),
        toNum(evalExpr(block.getInputTargetBlock('MAX'), ctx)),
        String(block.getFieldValue('TAG') ?? 'enemy')
      );

    case 'craft_touching_edge':
      return ctx.api.isTouchingEdge(String(block.getFieldValue('ACTOR') ?? 'player'));

    case 'craft_touching_mouse':
      return ctx.api.isTouchingMouse(String(block.getFieldValue('ACTOR') ?? 'player'));

    case 'craft_touching_solid_tile':
      return ctx.api.isTouchingSolidTile(String(block.getFieldValue('ACTOR') ?? 'player'));

    case 'craft_touching_tile_zone':
      return ctx.api.isTouchingTileZone(
        String(block.getFieldValue('ACTOR') ?? 'player'),
        (block.getFieldValue('ZONE') ?? 'water') as TileZoneKind
      );

    case 'craft_solid_tile_at':
      return ctx.api.isSolidTileAt(
        toNum(evalExpr(block.getInputTargetBlock('X'), ctx)),
        toNum(evalExpr(block.getInputTargetBlock('Y'), ctx))
      );

    case 'craft_tile_zone_at':
      return ctx.api.isTileZoneAt(
        toNum(evalExpr(block.getInputTargetBlock('X'), ctx)),
        toNum(evalExpr(block.getInputTargetBlock('Y'), ctx)),
        (block.getFieldValue('ZONE') ?? 'water') as TileZoneKind
      );

    case 'craft_is_tile_solid_cell':
      return ctx.api.isTileSolidAtCell(
        toNum(evalExpr(block.getInputTargetBlock('COL'), ctx)),
        toNum(evalExpr(block.getInputTargetBlock('ROW'), ctx))
      );

    case 'craft_world_to_tile':
      return ctx.api.worldToTile(toNum(evalExpr(block.getInputTargetBlock('PX'), ctx)));

    case 'craft_tilemap_size':
      return ctx.api.getTilemapSize(block.getFieldValue('DIM') === 'rows' ? 'rows' : 'cols');

    case 'craft_actor_exists':
      return ctx.api.actorExists(String(block.getFieldValue('ACTOR') ?? 'player'));

    case 'craft_actor_count':
      return ctx.api.countActors(String(block.getFieldValue('TAG') ?? ''));

    case 'craft_distance_actors':
      return ctx.api.distanceBetween(
        String(block.getFieldValue('ACTOR_A') ?? 'player'),
        String(block.getFieldValue('ACTOR_B') ?? 'enemy')
      );

    case 'craft_distance_point':
      return ctx.api.distanceToPoint(
        String(block.getFieldValue('ACTOR') ?? 'player'),
        toNum(evalExpr(block.getInputTargetBlock('X'), ctx)),
        toNum(evalExpr(block.getInputTargetBlock('Y'), ctx))
      );

    case 'craft_mouse_x':
      return ctx.api.getMouseX();

    case 'craft_mouse_y':
      return ctx.api.getMouseY();

    case 'craft_mouse_down':
      return ctx.api.isMouseDown();

    case 'craft_timer':
      return ctx.api.getTimer();

    case 'craft_frame_count':
      return ctx.api.getFrameCount();

    // ── PULSAR Filesystem, Disk Files & Save Data Reporters ──
    case 'craft_file_read':
      return ctx.api.readDiskFile(toStr(evalExpr(block.getInputTargetBlock('NAME'), ctx)));

    case 'craft_file_exists':
      return ctx.api.diskFileExists(toStr(evalExpr(block.getInputTargetBlock('NAME'), ctx)));

    case 'craft_file_list':
      return ctx.api.listDiskFiles();

    case 'craft_save_get': {
      const key = toStr(evalExpr(block.getInputTargetBlock('KEY'), ctx));
      const defRaw = evalExpr(block.getInputTargetBlock('DEF'), ctx);
      const fallback =
        typeof defRaw === 'number' || typeof defRaw === 'boolean' ? defRaw : toStr(defRaw);
      return ctx.api.loadData(key, fallback);
    }

    case 'craft_save_has':
      return ctx.api.hasSavedData(toStr(evalExpr(block.getInputTargetBlock('KEY'), ctx)));

    case 'craft_fs_list':
      return ctx.api.listPulsarFolder(String(block.getFieldValue('PATH') ?? '/cartridges'));

    case 'craft_fs_current_disk':
      return ctx.api.getCurrentDiskName();

    case 'craft_fs_disk_exists':
      return ctx.api.pulsarDiskExists(toStr(evalExpr(block.getInputTargetBlock('NAME'), ctx)));

    case 'craft_fs_list_assets':
      return ctx.api.listDiskAssets(String(block.getFieldValue('KIND') ?? 'all'));

    case 'craft_fs_asset_exists':
      return ctx.api.diskAssetExists(
        toStr(evalExpr(block.getInputTargetBlock('NAME'), ctx)),
        String(block.getFieldValue('KIND') ?? 'all')
      );

    // ── Action-Platformer & Turrican Helpers ──
    case 'craft_collision_actor': {
      const slot = block.getFieldValue('SLOT') === 'b' ? 'b' : 'a';
      return ctx.api.getCollisionActor(slot);
    }

    case 'craft_checkpoint_prop': {
      const prop = String(block.getFieldValue('PROP') ?? 'x') as 'x' | 'y' | 'name' | 'active';
      return ctx.api.getCheckpointProp(prop);
    }

    case 'craft_actor_offscreen': {
      const name = String(block.getFieldValue('ACTOR') ?? 'bullet');
      const margin = toNum(evalExpr(block.getInputTargetBlock('MARGIN'), ctx));
      return ctx.api.isActorOffscreen(name, margin);
    }

    case 'craft_is_actor_invulnerable': {
      const name = String(block.getFieldValue('ACTOR') ?? 'player');
      return ctx.api.isActorInvulnerable(name);
    }

    case 'craft_ceiling_above': {
      const name = String(block.getFieldValue('ACTOR') ?? 'player');
      const px = toNum(evalExpr(block.getInputTargetBlock('PX'), ctx));
      return ctx.api.hasActorCeilingAbove(name, px);
    }

    default:
      return 0;
  }
}

function getOrInitList(block: Blockly.Block | null, ctx: ExecContext): Val[] | null {
  if (!block) return null;
  if (block.type === 'variables_get') {
    const key = resolveVarKey(String(block.getFieldValue('VAR') ?? ''), ctx.varNamesById);
    const existing = ctx.vars.get(key);
    if (Array.isArray(existing)) return existing;
    const fresh: Val[] = [];
    ctx.vars.set(key, fresh);
    return fresh;
  }
  const evaluated = evalExpr(block, ctx);
  return Array.isArray(evaluated) ? evaluated : null;
}

function execChain(startBlock: Blockly.Block | null, ctx: ExecContext): void {
  let cur: Blockly.Block | null = startBlock;
  while (cur && !cur.disposed && ctx.stepsLeft > 0 && !ctx.signal) {
    ctx.stepsLeft -= 1;

    switch (cur.type) {
      // ── Events ──
      case 'craft_broadcast': {
        const msg = String(cur.getFieldValue('MSG') ?? '').trim();
        if (msg) ctx.api.broadcast(msg);
        break;
      }
      case 'craft_import_script':
        // Declarative module link resolved by getActiveUnits(); no-op here to avoid double execution.
        break;

      // ── Actors & Looks ──
      case 'craft_spawn_actor': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const spriteId = String(cur.getFieldValue('SPRITE') ?? '');
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const rawSize = toNum(evalExpr(cur.getInputTargetBlock('SIZE'), ctx));
        ctx.api.spawnActor(name, spriteId, x, y, rawSize > 0 ? rawSize : 0);
        break;
      }

      case 'craft_clone_actor': {
        const source = String(cur.getFieldValue('SOURCE') ?? 'enemy');
        const target = toStr(evalExpr(cur.getInputTargetBlock('TARGET'), ctx));
        if (target) ctx.api.cloneActor(source, target);
        break;
      }

      case 'craft_set_actor_sprite': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const spriteId = String(cur.getFieldValue('SPRITE') ?? '');
        ctx.api.setActorSprite(name, spriteId);
        break;
      }

      case 'craft_set_actor_visible': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const visible = cur.getFieldValue('MODE') !== 'HIDE';
        ctx.api.setActorVisible(name, visible);
        break;
      }

      case 'craft_set_actor_size': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const size = toNum(evalExpr(cur.getInputTargetBlock('SIZE'), ctx));
        ctx.api.setActorSize(name, size);
        break;
      }

      case 'craft_change_actor_size': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const delta = toNum(evalExpr(cur.getInputTargetBlock('DELTA'), ctx));
        ctx.api.changeActorSize(name, delta);
        break;
      }

      case 'craft_set_actor_opacity': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const opacity = toNum(evalExpr(cur.getInputTargetBlock('OPACITY'), ctx));
        ctx.api.setActorOpacity(name, opacity);
        break;
      }

      case 'craft_set_actor_flip': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const axis = (cur.getFieldValue('AXIS') === 'y' ? 'y' : 'x') as 'x' | 'y';
        const flipped = cur.getFieldValue('STATE') === 'ON';
        ctx.api.setActorFlip(name, axis, flipped);
        break;
      }

      case 'craft_set_actor_angle': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const angle = toNum(evalExpr(cur.getInputTargetBlock('ANGLE'), ctx));
        ctx.api.setActorAngle(name, angle);
        break;
      }

      case 'craft_turn_actor': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const deg = toNum(evalExpr(cur.getInputTargetBlock('DEG'), ctx));
        ctx.api.turnActor(name, deg);
        break;
      }

      case 'craft_point_towards': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const target = String(cur.getFieldValue('TARGET') ?? 'mouse');
        ctx.api.pointActorTowards(name, target);
        break;
      }

      case 'craft_actor_say': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const text = toStr(evalExpr(cur.getInputTargetBlock('TEXT'), ctx));
        const sec = toNum(evalExpr(cur.getInputTargetBlock('SEC'), ctx));
        ctx.api.actorSay(name, text, sec);
        break;
      }

      case 'craft_actor_clear_say': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        ctx.api.clearActorSay(name);
        break;
      }

      case 'craft_actor_layer': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const order = cur.getFieldValue('ORDER') === 'back' ? 'back' : 'front';
        ctx.api.setActorLayer(name, order);
        break;
      }

      case 'craft_actor_set_tag': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'enemy');
        const tag = String(cur.getFieldValue('TAG') ?? '');
        ctx.api.setActorTag(name, tag);
        break;
      }

      case 'craft_actor_scale_xy': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const sx = toNum(evalExpr(cur.getInputTargetBlock('SX'), ctx));
        const sy = toNum(evalExpr(cur.getInputTargetBlock('SY'), ctx));
        ctx.api.setActorScaleXY(name, sx, sy);
        break;
      }

      case 'craft_actor_flash': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 2);
        const sec = toNum(evalExpr(cur.getInputTargetBlock('SEC'), ctx));
        ctx.api.flashActor(name, colorIdx, sec);
        break;
      }

      case 'craft_actor_tint': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'enemy');
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 3);
        const strength = toNum(evalExpr(cur.getInputTargetBlock('STRENGTH'), ctx));
        ctx.api.setActorTint(name, colorIdx, strength);
        break;
      }

      case 'craft_actor_clear_tint': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'enemy');
        ctx.api.clearActorTint(name);
        break;
      }

      case 'craft_actor_afterimage': {
        const enabled = cur.getFieldValue('STATE') !== 'OFF';
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 14);
        const fadeSec = toNum(evalExpr(cur.getInputTargetBlock('FADE'), ctx)) || 0.22;
        ctx.api.setActorAfterimage(name, enabled, colorIdx, fadeSec);
        break;
      }

      case 'craft_attach_actor': {
        const child = String(cur.getFieldValue('CHILD') ?? 'thruster');
        const parent = String(cur.getFieldValue('PARENT') ?? 'player');
        const dx = toNum(evalExpr(cur.getInputTargetBlock('DX'), ctx));
        const dy = toNum(evalExpr(cur.getInputTargetBlock('DY'), ctx));
        const rot = cur.getFieldValue('ROT') !== 'OFF';
        ctx.api.attachActor(child, parent, dx, dy, rot);
        break;
      }

      case 'craft_detach_actor': {
        const child = String(cur.getFieldValue('CHILD') ?? 'thruster');
        ctx.api.detachActor(child);
        break;
      }

      case 'craft_remove_actor': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'enemy');
        ctx.api.removeActor(name);
        break;
      }

      case 'craft_remove_actor_expr': {
        const name = toStr(evalExpr(cur.getInputTargetBlock('ACTOR'), ctx));
        if (name) ctx.api.removeActor(name);
        break;
      }

      case 'craft_clear_actors': {
        ctx.api.clearActors();
        break;
      }

      // ── Sprite Animations ──
      case 'craft_actor_play_state': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const stateName = String(cur.getFieldValue('STATE') ?? 'idle');
        const restart = cur.getFieldValue('MODE') === 'RESTART';
        ctx.api.playActorAnimState(name, stateName, restart);
        break;
      }

      case 'craft_actor_play_state_expr': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const stateName = toStr(evalExpr(cur.getInputTargetBlock('STATE'), ctx));
        const restart = cur.getFieldValue('MODE') === 'RESTART';
        ctx.api.playActorAnimState(name, stateName, restart);
        break;
      }

      case 'craft_actor_play_anim': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const fps = toNum(evalExpr(cur.getInputTargetBlock('FPS'), ctx));
        const loop = cur.getFieldValue('LOOP') !== 'OFF';
        ctx.api.playActorAnimation(name, fps, loop);
        break;
      }

      case 'craft_actor_stop_anim': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        ctx.api.stopActorAnimation(name);
        break;
      }

      case 'craft_actor_set_frame': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const frame = toNum(evalExpr(cur.getInputTargetBlock('FRAME'), ctx));
        ctx.api.setActorFrame(name, frame);
        break;
      }

      case 'craft_actor_next_frame': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        ctx.api.nextActorFrame(name);
        break;
      }

      // ── Motion & Physics ──
      case 'craft_set_actor_pos': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        ctx.api.setActorPos(name, x, y);
        break;
      }

      case 'craft_set_actor_xy': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const axis = (cur.getFieldValue('AXIS') === 'y' ? 'y' : 'x') as 'x' | 'y';
        const val = toNum(evalExpr(cur.getInputTargetBlock('VAL'), ctx));
        ctx.api.setActorAxisPos(name, axis, val);
        break;
      }

      case 'craft_move_actor': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const dx = toNum(evalExpr(cur.getInputTargetBlock('DX'), ctx));
        const dy = toNum(evalExpr(cur.getInputTargetBlock('DY'), ctx));
        ctx.api.moveActor(name, dx, dy);
        break;
      }

      case 'craft_move_steps': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const steps = toNum(evalExpr(cur.getInputTargetBlock('STEPS'), ctx));
        ctx.api.moveActorSteps(name, steps);
        break;
      }

      case 'craft_glide_actor': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const sec = toNum(evalExpr(cur.getInputTargetBlock('SEC'), ctx));
        ctx.api.glideActorTo(name, x, y, sec);
        break;
      }

      case 'craft_go_to_target': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const target = (cur.getFieldValue('TARGET') ?? 'random') as 'random' | 'center' | 'mouse';
        ctx.api.goActorToTarget(name, target);
        break;
      }

      case 'craft_set_actor_vel': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const vx = toNum(evalExpr(cur.getInputTargetBlock('VX'), ctx));
        const vy = toNum(evalExpr(cur.getInputTargetBlock('VY'), ctx));
        ctx.api.setActorVelocity(name, vx, vy);
        break;
      }

      case 'craft_change_actor_vel': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const dvx = toNum(evalExpr(cur.getInputTargetBlock('DVX'), ctx));
        const dvy = toNum(evalExpr(cur.getInputTargetBlock('DVY'), ctx));
        ctx.api.changeActorVelocity(name, dvx, dvy);
        break;
      }

      case 'craft_set_actor_friction': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const friction = toNum(evalExpr(cur.getInputTargetBlock('FRICTION'), ctx));
        ctx.api.setActorFriction(name, friction);
        break;
      }

      case 'craft_set_actor_gravity': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const g = toNum(evalExpr(cur.getInputTargetBlock('GRAVITY'), ctx));
        ctx.api.setActorGravity(name, g);
        break;
      }

      case 'craft_set_actor_gravity_xy': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const gx = toNum(evalExpr(cur.getInputTargetBlock('GX'), ctx));
        const gy = toNum(evalExpr(cur.getInputTargetBlock('GY'), ctx));
        ctx.api.setActorGravityXY(name, gx, gy);
        break;
      }

      case 'craft_set_world_gravity': {
        const gx = toNum(evalExpr(cur.getInputTargetBlock('GX'), ctx));
        const gy = toNum(evalExpr(cur.getInputTargetBlock('GY'), ctx));
        ctx.api.setWorldGravity(gx, gy);
        break;
      }

      case 'craft_thrust_actor': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const speed = toNum(evalExpr(cur.getInputTargetBlock('SPEED'), ctx));
        ctx.api.thrustActor(name, speed);
        break;
      }

      case 'craft_set_actor_restitution': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const rest = toNum(evalExpr(cur.getInputTargetBlock('REST'), ctx));
        ctx.api.setActorRestitution(name, rest);
        break;
      }

      case 'craft_collide_solid_tiles': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        ctx.api.collideActorWithTiles(name);
        break;
      }

      case 'craft_actor_set_data': {
        const actor = toStr(evalExpr(cur.getInputTargetBlock('ACTOR'), ctx));
        const key = toStr(evalExpr(cur.getInputTargetBlock('KEY'), ctx));
        const val = evalExpr(cur.getInputTargetBlock('VAL'), ctx);
        ctx.api.setActorData(
          actor,
          key,
          typeof val === 'number' || typeof val === 'boolean' ? val : toStr(val)
        );
        break;
      }

      case 'craft_actor_change_data': {
        const actor = toStr(evalExpr(cur.getInputTargetBlock('ACTOR'), ctx));
        const key = toStr(evalExpr(cur.getInputTargetBlock('KEY'), ctx));
        const delta = toNum(evalExpr(cur.getInputTargetBlock('DELTA'), ctx));
        ctx.api.changeActorData(actor, key, delta);
        break;
      }

      case 'craft_set_actor_hitbox': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const w = toNum(evalExpr(cur.getInputTargetBlock('W'), ctx));
        const h = toNum(evalExpr(cur.getInputTargetBlock('H'), ctx));
        const ox = toNum(evalExpr(cur.getInputTargetBlock('OX'), ctx));
        const oy = toNum(evalExpr(cur.getInputTargetBlock('OY'), ctx));
        ctx.api.setActorHitbox(name, w, h, ox, oy);
        break;
      }

      case 'craft_clear_actor_hitbox': {
        ctx.api.clearActorHitbox(String(cur.getFieldValue('ACTOR') ?? 'player'));
        break;
      }

      case 'craft_gamepad_set_deadzone': {
        ctx.api.setGamepadDeadzone(toNum(evalExpr(cur.getInputTargetBlock('DZ'), ctx)));
        break;
      }

      case 'craft_gamepad_rumble': {
        const pad = Math.trunc(Number(cur.getFieldValue('PAD') ?? 0));
        const str = toNum(evalExpr(cur.getInputTargetBlock('STR'), ctx));
        const ms = toNum(evalExpr(cur.getInputTargetBlock('MS'), ctx));
        ctx.api.rumbleGamepad(pad, str, ms);
        break;
      }

      case 'craft_set_actor_bounce': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const on = cur.getFieldValue('STATE') === 'ON';
        ctx.api.setActorBounce(name, on);
        break;
      }

      case 'craft_set_actor_platform': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'lift');
        const mode = String(cur.getFieldValue('MODE') ?? 'oneway');
        ctx.api.setActorPlatform(name, mode !== 'off', mode === 'solid' ? 'solid' : 'oneway');
        break;
      }

      case 'craft_actor_patrol': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'lift');
        const x1 = toNum(evalExpr(cur.getInputTargetBlock('X1'), ctx));
        const y1 = toNum(evalExpr(cur.getInputTargetBlock('Y1'), ctx));
        const x2 = toNum(evalExpr(cur.getInputTargetBlock('X2'), ctx));
        const y2 = toNum(evalExpr(cur.getInputTargetBlock('Y2'), ctx));
        const speed = toNum(evalExpr(cur.getInputTargetBlock('SPEED'), ctx));
        ctx.api.patrolActor(name, x1, y1, x2, y2, speed);
        break;
      }

      case 'craft_stop_actor_patrol': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'lift');
        ctx.api.stopActorPatrol(name);
        break;
      }

      case 'craft_set_actor_wrap': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        const on = cur.getFieldValue('STATE') === 'ON';
        ctx.api.setActorWrap(name, on);
        break;
      }

      case 'craft_keep_in_bounds': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'player');
        ctx.api.keepActorInBounds(name);
        break;
      }

      case 'craft_push_towards': {
        const name = String(cur.getFieldValue('ACTOR') ?? 'enemy');
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const speed = toNum(evalExpr(cur.getInputTargetBlock('SPEED'), ctx));
        ctx.api.pushActorTowards(name, x, y, speed);
        break;
      }

      // ── Scene Switching, Pen & FX ──
      case 'craft_switch_scene': {
        const sceneId = String(cur.getFieldValue('SCENE') ?? '');
        const transition = (cur.getFieldValue('TRANSITION') ?? 'fade') as SceneTransitionKind;
        if (sceneId) {
          ctx.api.switchScene(sceneId, transition);
          ctx.signal = 'stop';
        }
        break;
      }

      case 'craft_step_scene': {
        const dir = (cur.getFieldValue('DIR') ?? 'next') as 'next' | 'prev' | 'first';
        const transition = (cur.getFieldValue('TRANSITION') ?? 'fade') as SceneTransitionKind;
        ctx.api.stepScene(dir, transition);
        ctx.signal = 'stop';
        break;
      }

      case 'craft_restart_scene': {
        const transition = (cur.getFieldValue('TRANSITION') ?? 'fade') as SceneTransitionKind;
        ctx.api.restartScene(transition);
        ctx.signal = 'stop';
        break;
      }

      case 'craft_set_bg_color': {
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 0);
        ctx.api.setBgColor(colorIdx);
        break;
      }

      case 'craft_set_backdrop': {
        const assetId = String(cur.getFieldValue('BACKDROP') ?? '');
        ctx.api.setBackdrop(assetId);
        break;
      }

      case 'craft_color_cycle_toggle': {
        const name = String(cur.getFieldValue('NAME') ?? '');
        const on = cur.getFieldValue('STATE') !== 'OFF';
        ctx.api.setColorCycleEnabled?.(name, on);
        break;
      }

      case 'craft_color_cycle_speed': {
        const name = String(cur.getFieldValue('NAME') ?? '');
        const fps = toNum(evalExpr(cur.getInputTargetBlock('FPS'), ctx));
        ctx.api.setColorCycleSpeed?.(name, fps);
        break;
      }

      case 'craft_color_cycle_all': {
        const on = cur.getFieldValue('STATE') !== 'OFF';
        ctx.api.setAllColorCyclesEnabled?.(on);
        break;
      }

      case 'craft_set_parallax': {
        const px = toNum(evalExpr(cur.getInputTargetBlock('PX'), ctx));
        const py = toNum(evalExpr(cur.getInputTargetBlock('PY'), ctx));
        ctx.api.setBackdropParallax(px, py);
        break;
      }

      case 'craft_camera_set_pos': {
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        ctx.api.setCameraPos(x, y);
        break;
      }

      case 'craft_camera_move': {
        const dx = toNum(evalExpr(cur.getInputTargetBlock('DX'), ctx));
        const dy = toNum(evalExpr(cur.getInputTargetBlock('DY'), ctx));
        ctx.api.moveCamera(dx, dy);
        break;
      }

      case 'craft_camera_follow': {
        const actor = String(cur.getFieldValue('ACTOR') ?? 'player');
        const smooth = toNum(evalExpr(cur.getInputTargetBlock('SMOOTH'), ctx));
        const clamp = cur.getFieldValue('CLAMP') !== 'OFF';
        ctx.api.followCameraActor(actor, smooth, clamp);
        break;
      }

      case 'craft_camera_stop': {
        ctx.api.stopCameraFollow();
        break;
      }

      case 'craft_camera_shake': {
        const px = toNum(evalExpr(cur.getInputTargetBlock('PX'), ctx));
        const sec = toNum(evalExpr(cur.getInputTargetBlock('SEC'), ctx));
        ctx.api.cameraShake(px, sec);
        break;
      }

      case 'craft_set_crt': {
        ctx.api.setCrtEnabled(cur.getFieldValue('STATE') !== 'OFF');
        break;
      }

      case 'craft_screen_flash': {
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 2);
        const sec = toNum(evalExpr(cur.getInputTargetBlock('SEC'), ctx));
        ctx.api.screenFlash(colorIdx, sec);
        break;
      }

      case 'craft_hitstop': {
        const sec = toNum(evalExpr(cur.getInputTargetBlock('SEC'), ctx));
        ctx.api.hitstop(sec);
        break;
      }

      case 'craft_set_time_scale': {
        const pct = toNum(evalExpr(cur.getInputTargetBlock('PCT'), ctx));
        ctx.api.setTimeScale(pct);
        break;
      }

      case 'craft_set_ambient_darkness': {
        const pct = toNum(evalExpr(cur.getInputTargetBlock('PCT'), ctx));
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 0);
        ctx.api.setAmbientDarkness(pct, colorIdx);
        break;
      }

      case 'craft_draw_light': {
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const r = toNum(evalExpr(cur.getInputTargetBlock('R'), ctx));
        const strength = toNum(evalExpr(cur.getInputTargetBlock('STRENGTH'), ctx));
        ctx.api.drawLight(x, y, r, strength);
        break;
      }

      case 'craft_spawn_particles': {
        const count = toNum(evalExpr(cur.getInputTargetBlock('COUNT'), ctx));
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 5);
        ctx.api.spawnParticles(x, y, count, colorIdx, 'sparks');
        break;
      }

      // ── Particle Emitters & Presets ──
      case 'craft_particle_burst_preset': {
        const style = (cur.getFieldValue('STYLE') ?? 'sparks') as ParticleStyleKind;
        const count = toNum(evalExpr(cur.getInputTargetBlock('COUNT'), ctx));
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 5);
        ctx.api.spawnParticles(x, y, count, colorIdx, style);
        break;
      }

      case 'craft_emitter_start': {
        const name = String(cur.getFieldValue('NAME') ?? 'fx1');
        const style = (cur.getFieldValue('STYLE') ?? 'fire') as ParticleStyleKind;
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const rate = toNum(evalExpr(cur.getInputTargetBlock('RATE'), ctx));
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 5);
        ctx.api.startEmitter(name, style, x, y, rate, colorIdx);
        break;
      }

      case 'craft_emitter_attach': {
        const name = String(cur.getFieldValue('NAME') ?? 'fx1');
        const actor = String(cur.getFieldValue('ACTOR') ?? 'player');
        const dx = toNum(evalExpr(cur.getInputTargetBlock('DX'), ctx));
        const dy = toNum(evalExpr(cur.getInputTargetBlock('DY'), ctx));
        const followRot = cur.getFieldValue('FOLLOW_ROT') !== 'OFF';
        ctx.api.attachEmitterToActor(name, actor, dx, dy, followRot);
        break;
      }

      case 'craft_particle_burst_actor': {
        const style = (cur.getFieldValue('STYLE') ?? 'sparks') as ParticleStyleKind;
        const count = toNum(evalExpr(cur.getInputTargetBlock('COUNT'), ctx));
        const actor = String(cur.getFieldValue('ACTOR') ?? 'player');
        const dx = toNum(evalExpr(cur.getInputTargetBlock('DX'), ctx));
        const dy = toNum(evalExpr(cur.getInputTargetBlock('DY'), ctx));
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 5);
        ctx.api.burstParticlesOnActor(actor, style, count, dx, dy, colorIdx);
        break;
      }

      case 'craft_emitter_set_rate': {
        const name = String(cur.getFieldValue('NAME') ?? 'fx1');
        const rate = toNum(evalExpr(cur.getInputTargetBlock('RATE'), ctx));
        ctx.api.setEmitterRate(name, rate);
        break;
      }

      case 'craft_emitter_move': {
        const name = String(cur.getFieldValue('NAME') ?? 'fx1');
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        ctx.api.moveEmitter(name, x, y);
        break;
      }

      case 'craft_emitter_stop': {
        const name = String(cur.getFieldValue('NAME') ?? 'fx1');
        ctx.api.stopEmitter(name);
        break;
      }

      case 'craft_particles_clear': {
        ctx.api.clearParticles();
        break;
      }

      case 'craft_draw_text': {
        const text = toStr(evalExpr(cur.getInputTargetBlock('TEXT'), ctx));
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const size = toNum(evalExpr(cur.getInputTargetBlock('SIZE'), ctx)) || 14;
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 2);
        ctx.api.drawText(text, x, y, colorIdx, size, false);
        break;
      }

      case 'craft_draw_hud_text': {
        const text = toStr(evalExpr(cur.getInputTargetBlock('TEXT'), ctx));
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const size = toNum(evalExpr(cur.getInputTargetBlock('SIZE'), ctx)) || 14;
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 2);
        ctx.api.drawText(text, x, y, colorIdx, size, true);
        break;
      }

      case 'craft_draw_rect': {
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const w = toNum(evalExpr(cur.getInputTargetBlock('W'), ctx));
        const h = toNum(evalExpr(cur.getInputTargetBlock('H'), ctx));
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 6);
        ctx.api.drawRect(x, y, w, h, colorIdx);
        break;
      }

      case 'craft_draw_rect_outline': {
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const w = toNum(evalExpr(cur.getInputTargetBlock('W'), ctx));
        const h = toNum(evalExpr(cur.getInputTargetBlock('H'), ctx));
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 2);
        ctx.api.drawRectOutline(x, y, w, h, colorIdx);
        break;
      }

      case 'craft_draw_circle': {
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const r = toNum(evalExpr(cur.getInputTargetBlock('R'), ctx));
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 5);
        ctx.api.drawCircle(x, y, r, colorIdx);
        break;
      }

      case 'craft_draw_circle_outline': {
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const r = toNum(evalExpr(cur.getInputTargetBlock('R'), ctx));
        const w = toNum(evalExpr(cur.getInputTargetBlock('W'), ctx)) || 1;
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 9);
        ctx.api.drawCircleOutline(x, y, r, colorIdx, w);
        break;
      }

      case 'craft_draw_line': {
        const x1 = toNum(evalExpr(cur.getInputTargetBlock('X1'), ctx));
        const y1 = toNum(evalExpr(cur.getInputTargetBlock('Y1'), ctx));
        const x2 = toNum(evalExpr(cur.getInputTargetBlock('X2'), ctx));
        const y2 = toNum(evalExpr(cur.getInputTargetBlock('Y2'), ctx));
        const width = toNum(evalExpr(cur.getInputTargetBlock('W'), ctx)) || 2;
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 2);
        ctx.api.drawLine(x1, y1, x2, y2, colorIdx, width);
        break;
      }

      case 'craft_draw_lightning': {
        const x1 = toNum(evalExpr(cur.getInputTargetBlock('X1'), ctx));
        const y1 = toNum(evalExpr(cur.getInputTargetBlock('Y1'), ctx));
        const x2 = toNum(evalExpr(cur.getInputTargetBlock('X2'), ctx));
        const y2 = toNum(evalExpr(cur.getInputTargetBlock('Y2'), ctx));
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 14);
        const width = toNum(evalExpr(cur.getInputTargetBlock('W'), ctx)) || 2;
        const jitter = toNum(evalExpr(cur.getInputTargetBlock('JITTER'), ctx));
        const sec = toNum(evalExpr(cur.getInputTargetBlock('SEC'), ctx));
        ctx.api.drawLightning(x1, y1, x2, y2, colorIdx, width, jitter, sec);
        break;
      }

      case 'craft_draw_pixel': {
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 2);
        ctx.api.drawPixel(x, y, colorIdx, 1);
        break;
      }

      case 'craft_draw_dot_sphere': {
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const r = toNum(evalExpr(cur.getInputTargetBlock('R'), ctx)) || 80;
        const label = toStr(evalExpr(cur.getInputTargetBlock('LABEL'), ctx));
        const speed = toNum(evalExpr(cur.getInputTargetBlock('SPEED'), ctx));
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 9);
        const accentColorIdx = Number(cur.getFieldValue('ACCENT') ?? 14);
        ctx.api.drawDotSphere(
          x,
          y,
          r,
          colorIdx,
          accentColorIdx,
          label,
          Number.isFinite(speed) && speed !== 0 ? speed : 0.9
        );
        break;
      }

      case 'craft_draw_pseudo3d_road': {
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const scroll = toNum(evalExpr(cur.getInputTargetBlock('SCROLL'), ctx));
        const curve = toNum(evalExpr(cur.getInputTargetBlock('CURVE'), ctx));
        const offset = toNum(evalExpr(cur.getInputTargetBlock('OFFSET'), ctx));
        const road = Number(cur.getFieldValue('ROAD') ?? 0);
        const grass = Number(cur.getFieldValue('GRASS') ?? 4);
        const curb = Number(cur.getFieldValue('CURB') ?? 3);
        ctx.api.drawPseudo3dRoad(y, scroll, curve, offset, road, grass, curb);
        break;
      }

      case 'craft_draw_mini_raycast': {
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const angle = toNum(evalExpr(cur.getInputTargetBlock('ANGLE'), ctx));
        const fov = toNum(evalExpr(cur.getInputTargetBlock('FOV'), ctx)) || 60;
        const wall = Number(cur.getFieldValue('WALL') ?? 9);
        const floor = Number(cur.getFieldValue('FLOOR') ?? 0);
        const ceil = Number(cur.getFieldValue('CEIL') ?? 11);
        ctx.api.drawMiniRaycast(x, y, angle, fov, wall, floor, ceil);
        break;
      }

      case 'craft_draw_bar': {
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const w = toNum(evalExpr(cur.getInputTargetBlock('W'), ctx));
        const h = toNum(evalExpr(cur.getInputTargetBlock('H'), ctx));
        const val = toNum(evalExpr(cur.getInputTargetBlock('VAL'), ctx));
        const max = toNum(evalExpr(cur.getInputTargetBlock('MAX'), ctx)) || 100;
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 4);
        ctx.api.drawBar(x, y, w, h, val, max, colorIdx, false);
        break;
      }

      case 'craft_draw_hud_bar': {
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const w = toNum(evalExpr(cur.getInputTargetBlock('W'), ctx));
        const h = toNum(evalExpr(cur.getInputTargetBlock('H'), ctx));
        const val = toNum(evalExpr(cur.getInputTargetBlock('VAL'), ctx));
        const max = toNum(evalExpr(cur.getInputTargetBlock('MAX'), ctx)) || 100;
        const colorIdx = Number(cur.getFieldValue('COLOR') ?? 4);
        ctx.api.drawBar(x, y, w, h, val, max, colorIdx, true);
        break;
      }

      case 'craft_clear_drawings': {
        ctx.api.clearDrawings();
        break;
      }

      case 'craft_set_tile_at': {
        const col = toNum(evalExpr(cur.getInputTargetBlock('COL'), ctx));
        const row = toNum(evalExpr(cur.getInputTargetBlock('ROW'), ctx));
        const spriteId = String(cur.getFieldValue('SPRITE') ?? '');
        const solid = cur.getFieldValue('SOLID') === 'ON';
        ctx.api.setTileAt(col, row, spriteId, solid);
        break;
      }

      case 'craft_clear_tile_at': {
        const col = toNum(evalExpr(cur.getInputTargetBlock('COL'), ctx));
        const row = toNum(evalExpr(cur.getInputTargetBlock('ROW'), ctx));
        ctx.api.clearTileAt(col, row);
        break;
      }

      case 'craft_set_tile_solid_at': {
        const col = toNum(evalExpr(cur.getInputTargetBlock('COL'), ctx));
        const row = toNum(evalExpr(cur.getInputTargetBlock('ROW'), ctx));
        const solid = cur.getFieldValue('SOLID') === 'ON';
        ctx.api.setTileSolidAt(col, row, solid);
        break;
      }

      case 'craft_set_tile_zone_at': {
        const col = toNum(evalExpr(cur.getInputTargetBlock('COL'), ctx));
        const row = toNum(evalExpr(cur.getInputTargetBlock('ROW'), ctx));
        const zone = (cur.getFieldValue('ZONE') ?? 'wall') as TileZoneKind;
        ctx.api.setTileZoneAt(col, row, zone);
        break;
      }

      // ── Sound & Music ──
      case 'craft_play_asset_sound': {
        const assetId = String(cur.getFieldValue('SOUND') ?? '');
        if (assetId) ctx.api.playAssetSound(assetId);
        break;
      }

      case 'craft_play_sfx': {
        const sfx = String(cur.getFieldValue('SFX') ?? 'jump');
        ctx.api.playSfx(sfx);
        break;
      }

      case 'craft_play_tone': {
        const wave = (cur.getFieldValue('WAVE') ?? 'square') as WaveKind;
        const freq = toNum(evalExpr(cur.getInputTargetBlock('FREQ'), ctx)) || 440;
        const dur = toNum(evalExpr(cur.getInputTargetBlock('DUR'), ctx)) || 140;
        ctx.api.playTone(wave, freq, dur);
        break;
      }

      case 'craft_play_note': {
        const freq = Number(cur.getFieldValue('NOTE') ?? 440);
        const wave = (cur.getFieldValue('WAVE') ?? 'square') as WaveKind;
        const dur = toNum(evalExpr(cur.getInputTargetBlock('DUR'), ctx)) || 180;
        ctx.api.playTone(wave, freq, dur);
        break;
      }

      case 'craft_play_drum': {
        const drum = (cur.getFieldValue('DRUM') ?? 'kick') as DrumKind;
        ctx.api.playDrum(drum);
        break;
      }

      case 'craft_set_volume': {
        const vol = toNum(evalExpr(cur.getInputTargetBlock('VOL'), ctx));
        ctx.api.setVolume(vol);
        break;
      }

      case 'craft_play_music': {
        const musicId = String(cur.getFieldValue('MUSIC') ?? '');
        const loop = cur.getFieldValue('LOOP') !== 'OFF';
        if (musicId) ctx.api.playMusicAsset(musicId, loop);
        break;
      }

      case 'craft_stop_music': {
        ctx.api.stopMusic();
        break;
      }

      // ── Sensing Actions ──
      case 'craft_reset_timer': {
        ctx.api.resetTimer();
        break;
      }

      // ── Control Flow ──
      case 'controls_if': {
        let matched = false;
        for (let i = 0; i < 32; i++) {
          const condInput = cur.getInput(`IF${i}`);
          if (!condInput) break;
          if (toBool(evalExpr(condInput.connection?.targetBlock() ?? null, ctx))) {
            execChain(cur.getInputTargetBlock(`DO${i}`), ctx);
            matched = true;
            break;
          }
        }
        if (!matched && cur.getInput('ELSE')) {
          execChain(cur.getInputTargetBlock('ELSE'), ctx);
        }
        break;
      }

      case 'controls_repeat_ext': {
        const times = Math.max(
          0,
          Math.min(500, Math.floor(toNum(evalExpr(cur.getInputTargetBlock('TIMES'), ctx))))
        );
        const body = cur.getInputTargetBlock('DO');
        for (let i = 0; i < times && ctx.stepsLeft > 0; i++) {
          execChain(body, ctx);
          if (ctx.signal === 'break') {
            ctx.signal = undefined;
            break;
          }
          if (ctx.signal === 'continue') {
            ctx.signal = undefined;
            continue;
          }
          if (ctx.signal) break;
        }
        break;
      }

      case 'controls_for': {
        const varKey = resolveVarKey(String(cur.getFieldValue('VAR') ?? ''), ctx.varNamesById);
        const from = toNum(evalExpr(cur.getInputTargetBlock('FROM'), ctx));
        const to = toNum(evalExpr(cur.getInputTargetBlock('TO'), ctx));
        const rawBy = Math.abs(toNum(evalExpr(cur.getInputTargetBlock('BY'), ctx)));
        const step = rawBy === 0 ? 1 : from <= to ? rawBy : -rawBy;
        const body = cur.getInputTargetBlock('DO');
        let iter = 0;
        for (
          let v = from;
          (step > 0 ? v <= to : v >= to) && iter < 500 && ctx.stepsLeft > 0;
          v += step, iter += 1
        ) {
          if (varKey) ctx.vars.set(varKey, v);
          execChain(body, ctx);
          if (ctx.signal === 'break') {
            ctx.signal = undefined;
            break;
          }
          if (ctx.signal === 'continue') {
            ctx.signal = undefined;
            continue;
          }
          if (ctx.signal) break;
        }
        break;
      }

      case 'controls_forEach': {
        const varKey = resolveVarKey(String(cur.getFieldValue('VAR') ?? ''), ctx.varNamesById);
        const listVal = evalExpr(cur.getInputTargetBlock('LIST'), ctx);
        const items = Array.isArray(listVal) ? [...listVal] : [];
        const body = cur.getInputTargetBlock('DO');
        for (let i = 0; i < Math.min(items.length, 500) && ctx.stepsLeft > 0; i++) {
          if (varKey) ctx.vars.set(varKey, items[i]);
          execChain(body, ctx);
          if (ctx.signal === 'break') {
            ctx.signal = undefined;
            break;
          }
          if (ctx.signal === 'continue') {
            ctx.signal = undefined;
            continue;
          }
          if (ctx.signal) break;
        }
        break;
      }

      case 'controls_whileUntil': {
        const mode = cur.getFieldValue('MODE');
        const body = cur.getInputTargetBlock('DO');
        let guard = 0;
        while (guard < 1000 && ctx.stepsLeft > 0) {
          const cond = toBool(evalExpr(cur.getInputTargetBlock('BOOL'), ctx));
          const shouldRun = mode === 'UNTIL' ? !cond : cond;
          if (!shouldRun) break;
          execChain(body, ctx);
          if (ctx.signal === 'break') {
            ctx.signal = undefined;
            break;
          }
          if (ctx.signal === 'continue') {
            ctx.signal = undefined;
          } else if (ctx.signal) {
            break;
          }
          guard += 1;
        }
        break;
      }

      case 'controls_flow_statements': {
        const flow = cur.getFieldValue('FLOW');
        ctx.signal = flow === 'CONTINUE' ? 'continue' : 'break';
        break;
      }

      case 'craft_every_n_frames': {
        const n = Math.max(1, Math.round(toNum(evalExpr(cur.getInputTargetBlock('N'), ctx))));
        if (ctx.api.getFrameCount() % n === 0) {
          execChain(cur.getInputTargetBlock('DO'), ctx);
        }
        break;
      }

      case 'craft_every_n_seconds': {
        const sec = Math.max(0.05, toNum(evalExpr(cur.getInputTargetBlock('SEC'), ctx)));
        const frames = Math.max(1, Math.round(sec * 60));
        if (ctx.api.getFrameCount() % frames === 0) {
          execChain(cur.getInputTargetBlock('DO'), ctx);
        }
        break;
      }

      case 'craft_after_seconds': {
        const sec = Math.max(0.01, toNum(evalExpr(cur.getInputTargetBlock('SEC'), ctx)));
        const body = cur.getInputTargetBlock('DO');
        if (body) {
          const sharedVars = ctx.vars;
          const sharedVarNames = ctx.varNamesById;
          const sharedProcs = ctx.procs;
          const stageApi = ctx.api;
          stageApi.scheduleAfter(sec, () => {
            execChain(body, {
              api: stageApi,
              vars: sharedVars,
              varNamesById: sharedVarNames,
              procs: sharedProcs,
              stepsLeft: 1800,
              callDepth: 0,
            });
          });
        }
        break;
      }

      case 'craft_stop_script': {
        ctx.signal = 'stop';
        break;
      }

      // ── Lists Statements ──
      case 'lists_setIndex': {
        const list = getOrInitList(cur.getInputTargetBlock('LIST'), ctx);
        if (list) {
          const mode = String(cur.getFieldValue('MODE') ?? 'SET');
          const where = String(cur.getFieldValue('WHERE') ?? 'FROM_START');
          const at = toNum(evalExpr(cur.getInputTargetBlock('AT'), ctx));
          const val = evalExpr(cur.getInputTargetBlock('TO'), ctx);
          if (mode === 'INSERT') {
            const idx = resolveBlocklyIndex(where, list.length, at, true);
            const clamped = Math.max(0, Math.min(list.length, idx));
            list.splice(clamped, 0, val);
          } else {
            const idx = resolveBlocklyIndex(where, list.length, at, false);
            if (idx >= 0 && idx < list.length) {
              list[idx] = val;
            } else if (list.length === 0) {
              list.push(val);
            }
          }
        }
        break;
      }

      case 'lists_getIndex': {
        // Statement mode: MODE === 'REMOVE'
        const list = getOrInitList(cur.getInputTargetBlock('VALUE'), ctx);
        if (list && list.length > 0) {
          const where = String(cur.getFieldValue('WHERE') ?? 'FROM_START');
          const at = toNum(evalExpr(cur.getInputTargetBlock('AT'), ctx));
          const idx = resolveBlocklyIndex(where, list.length, at, false);
          if (idx >= 0 && idx < list.length) {
            list.splice(idx, 1);
          }
        }
        break;
      }

      case 'craft_list_push': {
        const item = evalExpr(cur.getInputTargetBlock('ITEM'), ctx);
        const list = getOrInitList(cur.getInputTargetBlock('LIST'), ctx);
        if (list && list.length < 1000) {
          list.push(item);
        }
        break;
      }

      // ── PULSAR Filesystem, Disk Files & Save Data Statements ──
      case 'craft_file_write': {
        const name = toStr(evalExpr(cur.getInputTargetBlock('NAME'), ctx));
        const text = toStr(evalExpr(cur.getInputTargetBlock('TEXT'), ctx));
        ctx.api.writeDiskFile(name, text);
        break;
      }

      case 'craft_file_append': {
        const line = toStr(evalExpr(cur.getInputTargetBlock('TEXT'), ctx));
        const name = toStr(evalExpr(cur.getInputTargetBlock('NAME'), ctx));
        ctx.api.appendDiskFile(name, line);
        break;
      }

      case 'craft_file_delete': {
        const name = toStr(evalExpr(cur.getInputTargetBlock('NAME'), ctx));
        ctx.api.deleteDiskFile(name);
        break;
      }

      case 'craft_save_set': {
        const key = toStr(evalExpr(cur.getInputTargetBlock('KEY'), ctx));
        const raw = evalExpr(cur.getInputTargetBlock('VAL'), ctx);
        const val =
          typeof raw === 'number' || typeof raw === 'boolean' ? raw : toStr(raw);
        ctx.api.saveData(key, val);
        break;
      }

      case 'craft_save_delete': {
        const key = toStr(evalExpr(cur.getInputTargetBlock('KEY'), ctx));
        ctx.api.deleteSavedData(key);
        break;
      }

      case 'craft_save_clear': {
        ctx.api.clearSavedData();
        break;
      }

      case 'craft_os_open_app': {
        const appId = String(cur.getFieldValue('APP') ?? 'craft-stage');
        ctx.api.openPulsarApp(appId);
        break;
      }

      // ── Variables ──
      case 'variables_set': {
        const key = resolveVarKey(String(cur.getFieldValue('VAR') ?? ''), ctx.varNamesById);
        ctx.vars.set(key, evalExpr(cur.getInputTargetBlock('VALUE'), ctx));
        break;
      }

      case 'math_change': {
        const key = resolveVarKey(String(cur.getFieldValue('VAR') ?? ''), ctx.varNamesById);
        const delta = toNum(evalExpr(cur.getInputTargetBlock('DELTA'), ctx));
        const prev = toNum(ctx.vars.get(key) ?? 0);
        ctx.vars.set(key, prev + delta);
        break;
      }

      // ── Procedures / My Blocks ──
      case 'procedures_callnoreturn': {
        callProcedure(cur, ctx, false);
        break;
      }

      case 'procedures_ifreturn': {
        if (toBool(evalExpr(cur.getInputTargetBlock('CONDITION'), ctx))) {
          const valBlock = cur.getInputTargetBlock('VALUE');
          ctx.returnValue = valBlock ? evalExpr(valBlock, ctx) : 0;
          ctx.signal = 'return';
        }
        break;
      }

      // ── Action-Platformer & Turrican Helpers ──
      case 'craft_set_checkpoint': {
        const x = toNum(evalExpr(cur.getInputTargetBlock('X'), ctx));
        const y = toNum(evalExpr(cur.getInputTargetBlock('Y'), ctx));
        const name = String(cur.getFieldValue('NAME') ?? 'cp_1').trim() || 'cp_1';
        ctx.api.setCheckpoint(x, y, name);
        break;
      }

      case 'craft_respawn_checkpoint': {
        const actor = String(cur.getFieldValue('ACTOR') ?? 'player');
        ctx.api.respawnAtCheckpoint(actor);
        break;
      }

      case 'craft_fire_projectile': {
        const spriteId = String(cur.getFieldValue('SPRITE') ?? '');
        const source = String(cur.getFieldValue('SOURCE') ?? 'player');
        const tag = String(cur.getFieldValue('TAG') ?? 'bullet').trim() || 'bullet';
        const angle = toNum(evalExpr(cur.getInputTargetBlock('ANGLE'), ctx));
        const speed = toNum(evalExpr(cur.getInputTargetBlock('SPEED'), ctx));
        const life = toNum(evalExpr(cur.getInputTargetBlock('LIFE'), ctx));
        const destroyOnWall = cur.getFieldValue('WALL') !== 'OFF';
        ctx.api.fireProjectile(source, spriteId, tag, angle, speed, life, destroyOnWall);
        break;
      }

      case 'craft_set_actor_lifetime': {
        const actor = String(cur.getFieldValue('ACTOR') ?? 'bullet');
        const life = toNum(evalExpr(cur.getInputTargetBlock('LIFE'), ctx));
        const offscreen = cur.getFieldValue('OFFSCREEN') !== 'OFF';
        const wall = cur.getFieldValue('WALL') !== 'OFF';
        ctx.api.setActorLifetime(actor, life, offscreen, wall);
        break;
      }

      case 'craft_actor_invulnerable': {
        const actor = String(cur.getFieldValue('ACTOR') ?? 'player');
        const sec = toNum(evalExpr(cur.getInputTargetBlock('SEC'), ctx));
        ctx.api.setActorInvulnerable(actor, sec);
        break;
      }

      case 'craft_camera_lookahead': {
        const px = toNum(evalExpr(cur.getInputTargetBlock('PX'), ctx));
        ctx.api.setCameraLookAhead(px);
        break;
      }

      case 'craft_set_parallax_layer': {
        const layerOneBased = Math.round(toNum(evalExpr(cur.getInputTargetBlock('LAYER'), ctx)));
        const px = toNum(evalExpr(cur.getInputTargetBlock('PX'), ctx));
        const py = toNum(evalExpr(cur.getInputTargetBlock('PY'), ctx));
        ctx.api.setBackdropParallax(px, py, Math.max(0, layerOneBased - 1));
        break;
      }

      default:
        break;
    }

    cur = cur.getNextBlock();
  }
}

interface CompiledSceneUnit {
  sceneId: string;
  blockCount: number;
  varNamesById: Map<string, string>;
  startHats: Blockly.Block[];
  namedSceneHats: Array<{ targetSceneId: string; block: Blockly.Block }>;
  exitHats: Blockly.Block[];
  tickHats: Blockly.Block[];
  keyHats: Array<{ key: string; block: Blockly.Block }>;
  keyUpHats: Array<{ key: string; block: Blockly.Block }>;
  gamepadHats: Array<{ pad: number; button: GamepadButtonId; block: Blockly.Block }>;
  clickHats: Blockly.Block[];
  actorClickHats: Array<{ actor: string; block: Blockly.Block }>;
  broadcastHats: Array<{ msg: string; block: Blockly.Block }>;
  collisionHats: Array<{ tagA: string; tagB: string; block: Blockly.Block }>;
  importedModules: Set<string>;
  procs: Map<string, ProcDef>;
}

function extractSceneUnit(sceneId: string, workspace: Blockly.Workspace): CompiledSceneUnit {
  const varNamesById = new Map<string, string>();
  for (const model of workspace.getVariableMap().getAllVariables()) {
    varNamesById.set(model.getId(), model.getName());
  }

  const topBlocks = workspace.getTopBlocks(true);
  const startHats: Blockly.Block[] = [];
  const namedSceneHats: Array<{ targetSceneId: string; block: Blockly.Block }> = [];
  const exitHats: Blockly.Block[] = [];
  const tickHats: Blockly.Block[] = [];
  const keyHats: Array<{ key: string; block: Blockly.Block }> = [];
  const keyUpHats: Array<{ key: string; block: Blockly.Block }> = [];
  const gamepadHats: Array<{ pad: number; button: GamepadButtonId; block: Blockly.Block }> = [];
  const clickHats: Blockly.Block[] = [];
  const actorClickHats: Array<{ actor: string; block: Blockly.Block }> = [];
  const broadcastHats: Array<{ msg: string; block: Blockly.Block }> = [];
  const collisionHats: Array<{ tagA: string; tagB: string; block: Blockly.Block }> = [];
  const procs = new Map<string, ProcDef>();

  for (const b of topBlocks) {
    if (b.type === 'craft_event_start' || b.type === 'craft_event_scene_enter') {
      startHats.push(b);
    } else if (b.type === 'craft_event_scene_named_enter') {
      namedSceneHats.push({
        targetSceneId: String(b.getFieldValue('SCENE') ?? '').trim(),
        block: b,
      });
    } else if (b.type === 'craft_event_scene_exit') {
      exitHats.push(b);
    } else if (b.type === 'craft_event_tick') {
      tickHats.push(b);
    } else if (b.type === 'craft_event_key') {
      keyHats.push({ key: String(b.getFieldValue('KEY') ?? ' '), block: b });
    } else if (b.type === 'craft_event_key_up') {
      keyUpHats.push({ key: String(b.getFieldValue('KEY') ?? ' '), block: b });
    } else if (b.type === 'craft_event_gamepad') {
      gamepadHats.push({
        pad: Number(b.getFieldValue('PAD') ?? 0),
        button: (b.getFieldValue('BTN') ?? 'a') as GamepadButtonId,
        block: b,
      });
    } else if (b.type === 'craft_event_click') {
      clickHats.push(b);
    } else if (b.type === 'craft_event_actor_clicked') {
      actorClickHats.push({
        actor: String(b.getFieldValue('ACTOR') ?? 'player').trim(),
        block: b,
      });
    } else if (b.type === 'craft_event_broadcast') {
      broadcastHats.push({
        msg: String(b.getFieldValue('MSG') ?? '').trim(),
        block: b,
      });
    } else if (b.type === 'craft_event_collision') {
      const tagA = String(b.getFieldValue('TAG_A') ?? '').trim().toLowerCase();
      const tagB = String(b.getFieldValue('TAG_B') ?? '').trim().toLowerCase();
      if (tagA && tagB) {
        collisionHats.push({ tagA, tagB, block: b });
      }
    } else if (b.type === 'procedures_defnoreturn' || b.type === 'procedures_defreturn') {
      const name = String(b.getFieldValue('NAME') ?? '');
      const procBlock = b as Blockly.Block & {
        getVars?: () => string[];
        getVarModels?: () => Blockly.VariableModel[];
      };
      const models = typeof procBlock.getVarModels === 'function' ? procBlock.getVarModels() : [];
      const paramKeys =
        models.length > 0
          ? models.map((m) => m.getName())
          : typeof procBlock.getVars === 'function'
            ? procBlock.getVars()
            : [];
      if (name) {
        procs.set(name, {
          name,
          paramKeys,
          stack: b.getInputTargetBlock('STACK'),
          returnBlock: b.type === 'procedures_defreturn' ? b.getInputTargetBlock('RETURN') : null,
        });
      }
    }
  }

  const importedModules = new Set<string>();
  for (const blk of workspace.getAllBlocks(false)) {
    if (blk.type === 'craft_import_script') {
      const target = String(blk.getFieldValue('SCRIPT') ?? '').trim();
      if (isScriptModuleKey(target) && target !== sceneId) {
        importedModules.add(target);
      }
    }
  }

  return {
    sceneId,
    blockCount: workspace.getAllBlocks(false).length,
    varNamesById,
    startHats,
    namedSceneHats,
    exitHats,
    tickHats,
    keyHats,
    keyUpHats,
    gamepadHats,
    clickHats,
    actorClickHats,
    broadcastHats,
    collisionHats,
    importedModules,
    procs,
  };
}

let activeHeadlessWorkspaces: Blockly.Workspace[] = [];
const programHeadlessWorkspaces = new WeakMap<CompiledBlockProgram, Blockly.Workspace[]>();

export function disposeCompiledHeadlessWorkspaces(): void {
  for (const ws of activeHeadlessWorkspaces) {
    try {
      ws.dispose();
    } catch {
      // ignore disposal errors
    }
  }
  activeHeadlessWorkspaces = [];
}

export function disposeCompiledProgramWorkspaces(program: CompiledBlockProgram | null): void {
  if (!program) return;
  const list = programHeadlessWorkspaces.get(program);
  if (!list) return;
  programHeadlessWorkspaces.delete(program);
  for (const ws of list) {
    try {
      ws.dispose();
    } catch {
      // ignore disposal errors
    }
  }
  activeHeadlessWorkspaces = activeHeadlessWorkspaces.filter((w) => !list.includes(w));
}

function buildCompiledProgramFromUnits(
  units: Map<string, CompiledSceneUnit>,
  fallbackSceneId: string,
  ownedHeadlessWorkspaces?: Blockly.Workspace[]
): CompiledBlockProgram {
  const sharedVars = new Map<string, Val>();
  const explicitlyImportedModules = new Set<string>();
  let totalBlocks = 0;
  for (const unit of units.values()) {
    totalBlocks += unit.blockCount;
    for (const modKey of unit.importedModules) {
      explicitlyImportedModules.add(modKey);
    }
  }

  const getUnit = (sceneId?: string): CompiledSceneUnit | undefined => {
    if (sceneId && units.has(sceneId)) return units.get(sceneId);
    if (units.has(fallbackSceneId)) return units.get(fallbackSceneId);
    return units.values().next().value;
  };

  let lastBudgetWarnAt = 0;

  const runHat = (unit: CompiledSceneUnit, hat: Blockly.Block, api: StageRuntimeApi, budget: number) => {
    if (hat.disposed) return;
    const ctx: ExecContext = {
      api,
      vars: sharedVars,
      varNamesById: unit.varNamesById,
      procs: unit.procs,
      stepsLeft: budget,
      callDepth: 0,
    };
    execChain(hat.getNextBlock(), ctx);
    if (ctx.stepsLeft <= 0) {
      const now = Date.now();
      if (now - lastBudgetWarnAt > 2000) {
        lastBudgetWarnAt = now;
        console.warn(`[PULSAR Blocks] Step budget (${budget}) reached in "${unit.sceneId}".`);
      }
    }
  };

  const getActiveUnits = (sceneId?: string): CompiledSceneUnit[] => {
    const out: CompiledSceneUnit[] = [];
    const visited = new Set<string>();
    const enqueueUnit = (unit: CompiledSceneUnit | undefined) => {
      if (!unit || visited.has(unit.sceneId)) return;
      visited.add(unit.sceneId);
      out.push(unit);
    };
    enqueueUnit(units.get('__global__'));
    // Auto-run mod:* scripts that are NOT explicitly imported via craft_import_script
    // (100% backward-compatible with existing projects).
    for (const [id, unit] of units.entries()) {
      if (id.startsWith('mod:') && !explicitlyImportedModules.has(id)) {
        enqueueUnit(unit);
      }
    }
    const resolvedId = sceneId || fallbackSceneId;
    if (resolvedId !== '__global__' && !resolvedId.startsWith('mod:')) {
      enqueueUnit(getUnit(resolvedId));
    }
    // Transitively activate modules imported by any active unit (cycle-safe, runs once).
    for (let i = 0; i < out.length; i++) {
      for (const modKey of out[i].importedModules) {
        enqueueUnit(units.get(modKey));
      }
    }
    return out;
  };

  const runSceneEnter = (sceneId: string, api: StageRuntimeApi) => {
    for (const unit of getActiveUnits(sceneId)) {
      for (const hat of unit.startHats) {
        runHat(unit, hat, api, 6000);
      }
    }
    // Also trigger any cross-scene "when scene [X] starts" hooks across all scene scripts
    for (const candidate of units.values()) {
      for (const h of candidate.namedSceneHats) {
        if (h.targetSceneId === sceneId) {
          runHat(candidate, h.block, api, 6000);
        }
      }
    }
  };

  const compiled: CompiledBlockProgram = {
    id: `blk-${Date.now()}`,
    blockCount: totalBlocks,
    onStart(api, sceneId) {
      sharedVars.clear();
      const targetId = sceneId || api.getCurrentSceneId() || fallbackSceneId;
      runSceneEnter(targetId, api);
    },
    onSceneEnter(sceneId, api) {
      runSceneEnter(sceneId, api);
    },
    onSceneExit(sceneId, api) {
      for (const unit of getActiveUnits(sceneId)) {
        for (const hat of unit.exitHats) {
          runHat(unit, hat, api, 3000);
        }
      }
    },
    onTick(api, sceneId) {
      for (const unit of getActiveUnits(sceneId || api.getCurrentSceneId())) {
        for (const hat of unit.tickHats) {
          runHat(unit, hat, api, 6000);
        }
      }
    },
    onKey(key, api, sceneId) {
      const normalized = key.length === 1 ? key.toLowerCase() : key;
      for (const unit of getActiveUnits(sceneId || api.getCurrentSceneId())) {
        for (const h of unit.keyHats) {
          const expected = h.key.length === 1 ? h.key.toLowerCase() : h.key;
          if (normalized === expected) {
            runHat(unit, h.block, api, 4000);
          }
        }
      }
    },
    onKeyUp(key, api, sceneId) {
      const normalized = key.length === 1 ? key.toLowerCase() : key;
      for (const unit of getActiveUnits(sceneId || api.getCurrentSceneId())) {
        for (const h of unit.keyUpHats) {
          const expected = h.key.length === 1 ? h.key.toLowerCase() : h.key;
          if (normalized === expected) {
            runHat(unit, h.block, api, 4000);
          }
        }
      }
    },
    onGamepadButton(padIndex, button, api, sceneId) {
      for (const unit of getActiveUnits(sceneId || api.getCurrentSceneId())) {
        for (const h of unit.gamepadHats) {
          if (h.pad === padIndex && h.button === button) {
            runHat(unit, h.block, api, 4000);
          }
        }
      }
    },
    onClick(_x, _y, api, sceneId) {
      for (const unit of getActiveUnits(sceneId || api.getCurrentSceneId())) {
        for (const hat of unit.clickHats) {
          runHat(unit, hat, api, 4000);
        }
      }
    },
    onActorClick(actorName, api, sceneId) {
      for (const unit of getActiveUnits(sceneId || api.getCurrentSceneId())) {
        for (const h of unit.actorClickHats) {
          if (h.actor === actorName) {
            runHat(unit, h.block, api, 4000);
          }
        }
      }
    },
    onBroadcast(message, api, sceneId) {
      const trimmed = message.trim();
      for (const unit of getActiveUnits(sceneId || api.getCurrentSceneId())) {
        for (const h of unit.broadcastHats) {
          if (h.msg === trimmed) {
            runHat(unit, h.block, api, 4000);
          }
        }
      }
    },
    getCollisionPairs(sceneId) {
      const seen = new Set<string>();
      const out: Array<{ tagA: string; tagB: string }> = [];
      for (const unit of getActiveUnits(sceneId)) {
        for (const h of unit.collisionHats) {
          const key = `${h.tagA}\0${h.tagB}`;
          if (!seen.has(key)) {
            seen.add(key);
            out.push({ tagA: h.tagA, tagB: h.tagB });
          }
        }
      }
      return out;
    },
    onCollision(tagA, _actorA, tagB, _actorB, api, sceneId) {
      const ta = tagA.trim().toLowerCase();
      const tb = tagB.trim().toLowerCase();
      for (const unit of getActiveUnits(sceneId || api.getCurrentSceneId())) {
        for (const h of unit.collisionHats) {
          if (h.tagA === ta && h.tagB === tb) {
            runHat(unit, h.block, api, 4000);
          }
        }
      }
    },
    getVariablesSnapshot() {
      const out: Array<{ name: string; value: number | string | boolean }> = [];
      for (const [name, val] of sharedVars.entries()) {
        if (typeof val === 'number' || typeof val === 'string' || typeof val === 'boolean') {
          out.push({ name, value: val });
        } else {
          out.push({ name, value: Array.isArray(val) ? `[${val.length} items]` : String(val) });
        }
      }
      out.sort((a, b) => a.name.localeCompare(b.name));
      return out;
    },
    setVariableValue(name, value) {
      sharedVars.set(name, value);
    },
  };
  if (ownedHeadlessWorkspaces && ownedHeadlessWorkspaces.length > 0) {
    programHeadlessWorkspaces.set(compiled, ownedHeadlessWorkspaces);
  }
  return compiled;
}

export function compileBlocklyWorkspace(
  workspace: Blockly.Workspace,
  sceneId = 'scene_1'
): CompiledBlockProgram {
  const units = new Map<string, CompiledSceneUnit>();
  units.set(sceneId, extractSceneUnit(sceneId, workspace));
  return buildCompiledProgramFromUnits(units, sceneId);
}

/**
 * Compiles ALL scenes (plus optional shared __global__ script!) into a single unified multi-scene runtime program:
 * - Active tab compiles directly from the live Blockly SVG workspace.
 * - Inactive scenes & __global__ compile from their persisted Blockly JSON via lightweight headless workspaces.
 * - Variables with matching names are shared automatically across all scenes!
 */
export function compileMultiSceneProgram(
  sceneIds: string[],
  activeSceneId: string,
  liveWorkspace: Blockly.Workspace,
  loadSceneSnapshot: (sceneId: string) => Record<string, unknown> | null
): CompiledBlockProgram {
  const createdWorkspaces: Blockly.Workspace[] = [];
  const units = new Map<string, CompiledSceneUnit>();
  const allIds = Array.from(new Set(['__global__', activeSceneId, ...sceneIds]));

  for (const sid of allIds) {
    if (sid === activeSceneId) {
      units.set(sid, extractSceneUnit(sid, liveWorkspace));
      continue;
    }
    const snapshot = loadSceneSnapshot(sid);
    if (!snapshot) continue;
    try {
      const headless = new Blockly.Workspace();
      Blockly.serialization.workspaces.load(snapshot, headless);
      createdWorkspaces.push(headless);
      activeHeadlessWorkspaces.push(headless);
      units.set(sid, extractSceneUnit(sid, headless));
    } catch {
      // skip malformed inactive scene JSON
    }
  }

  return buildCompiledProgramFromUnits(units, activeSceneId, createdWorkspaces);
}

/**
 * Compiles ALL scenes purely from persisted Blockly JSON without requiring a live Blockly SVG workspace.
 * Used when loading Store cartridges, switching projects, or importing .pulsar.zip / .pulsar.json disks.
 */
export function compileHeadlessMultiSceneProgram(
  sceneIds: string[],
  activeSceneId: string,
  workspaces: Record<string, string> | undefined,
  options?: {
    assets?: ProjectAsset[];
    scenes?: ProjectScene[];
  }
): CompiledBlockProgram | null {
  if (!workspaces || Object.keys(workspaces).length === 0) {
    return null;
  }

  ensureCraftBlocksRegistered();
  if (options?.assets) {
    setBlocklyAssetCatalog(options.assets);
  }
  if (options?.scenes) {
    setBlocklySceneCatalog(options.scenes);
  }
  setBlocklyScriptCatalog(listScriptModules(workspaces));

  const createdWorkspaces: Blockly.Workspace[] = [];
  const units = new Map<string, CompiledSceneUnit>();
  const allIds = Array.from(new Set([activeSceneId, ...sceneIds, ...Object.keys(workspaces)]));

  for (const sid of allIds) {
    const rawJson = workspaces[sid];
    if (!rawJson) continue;
    try {
      const snapshot = JSON.parse(rawJson) as Record<string, unknown>;
      if (!snapshot || typeof snapshot !== 'object') continue;
      const headless = new Blockly.Workspace();
      Blockly.serialization.workspaces.load(snapshot, headless);
      createdWorkspaces.push(headless);
      activeHeadlessWorkspaces.push(headless);
      units.set(sid, extractSceneUnit(sid, headless));
    } catch {
      // skip malformed scene JSON
    }
  }

  if (units.size === 0) return null;
  return buildCompiledProgramFromUnits(units, activeSceneId, createdWorkspaces);
}

// ─────────────────────────────────────────────────────────────────────────────
// Readable Script Preview (for the Code Drawer)
// ─────────────────────────────────────────────────────────────────────────────
function formatExpr(block: Blockly.Block | null, workspace: Blockly.Workspace): string {
  if (!block) return '0';
  switch (block.type) {
    case 'math_number':
      return String(block.getFieldValue('NUM') ?? 0);
    case 'text':
      return JSON.stringify(String(block.getFieldValue('TEXT') ?? ''));
    case 'logic_boolean':
      return block.getFieldValue('BOOL') === 'TRUE' ? 'true' : 'false';
    case 'logic_null':
      return 'null';
    case 'variables_get': {
      const v = workspace.getVariableMap().getVariableById(String(block.getFieldValue('VAR') ?? ''));
      return v ? v.getName() : 'var';
    }
    case 'procedures_callreturn':
      return `${block.getFieldValue('NAME') ?? 'fn'}(...)`;
    case 'logic_negate':
      return `!${formatExpr(block.getInputTargetBlock('BOOL'), workspace)}`;
    case 'logic_ternary':
      return `(${formatExpr(block.getInputTargetBlock('IF'), workspace)} ? ${formatExpr(block.getInputTargetBlock('THEN'), workspace)} : ${formatExpr(block.getInputTargetBlock('ELSE'), workspace)})`;
    case 'logic_operation': {
      const op = block.getFieldValue('OP') === 'AND' ? '&&' : '||';
      return `(${formatExpr(block.getInputTargetBlock('A'), workspace)} ${op} ${formatExpr(block.getInputTargetBlock('B'), workspace)})`;
    }
    case 'logic_compare': {
      const ops: Record<string, string> = {
        EQ: '==',
        NEQ: '!=',
        LT: '<',
        LTE: '<=',
        GT: '>',
        GTE: '>=',
      };
      return `(${formatExpr(block.getInputTargetBlock('A'), workspace)} ${ops[block.getFieldValue('OP')] ?? '=='} ${formatExpr(block.getInputTargetBlock('B'), workspace)})`;
    }
    case 'math_arithmetic': {
      const ops: Record<string, string> = {
        ADD: '+',
        MINUS: '-',
        MULTIPLY: '*',
        DIVIDE: '/',
        POWER: '**',
      };
      return `(${formatExpr(block.getInputTargetBlock('A'), workspace)} ${ops[block.getFieldValue('OP')] ?? '+'} ${formatExpr(block.getInputTargetBlock('B'), workspace)})`;
    }
    case 'math_random_int':
      return `random(${formatExpr(block.getInputTargetBlock('FROM'), workspace)}, ${formatExpr(block.getInputTargetBlock('TO'), workspace)})`;
    case 'math_random_float':
      return 'random()';
    case 'math_round':
      return `${String(block.getFieldValue('OP') ?? 'ROUND').toLowerCase()}(${formatExpr(block.getInputTargetBlock('NUM'), workspace)})`;
    case 'math_single':
      return `${String(block.getFieldValue('OP') ?? 'ABS').toLowerCase()}(${formatExpr(block.getInputTargetBlock('NUM'), workspace)})`;
    case 'math_trig':
      return `${String(block.getFieldValue('OP') ?? 'SIN').toLowerCase()}(${formatExpr(block.getInputTargetBlock('NUM'), workspace)}°)`;
    case 'math_constant':
      return String(block.getFieldValue('CONSTANT') ?? 'PI');
    case 'math_number_property':
      return `is_${String(block.getFieldValue('PROPERTY') ?? 'EVEN').toLowerCase()}(${formatExpr(block.getInputTargetBlock('NUMBER_TO_CHECK'), workspace)})`;
    case 'math_modulo':
      return `(${formatExpr(block.getInputTargetBlock('DIVIDEND'), workspace)} % ${formatExpr(block.getInputTargetBlock('DIVISOR'), workspace)})`;
    case 'math_constrain':
      return `clamp(${formatExpr(block.getInputTargetBlock('VALUE'), workspace)}, ${formatExpr(block.getInputTargetBlock('LOW'), workspace)}, ${formatExpr(block.getInputTargetBlock('HIGH'), workspace)})`;
    case 'craft_lerp':
      return `lerp(${formatExpr(block.getInputTargetBlock('A'), workspace)}, ${formatExpr(block.getInputTargetBlock('B'), workspace)}, ${formatExpr(block.getInputTargetBlock('T'), workspace)})`;
    case 'craft_atan2':
      return `angleTo(${formatExpr(block.getInputTargetBlock('X1'), workspace)}, ${formatExpr(block.getInputTargetBlock('Y1'), workspace)}, ${formatExpr(block.getInputTargetBlock('X2'), workspace)}, ${formatExpr(block.getInputTargetBlock('Y2'), workspace)})`;
    case 'text_join': {
      const parts: string[] = [];
      for (let i = 0; i < 32; i++) {
        const inp = block.getInput(`ADD${i}`);
        if (!inp) break;
        parts.push(formatExpr(inp.connection?.targetBlock() ?? null, workspace));
      }
      return parts.join(' + ');
    }
    case 'text_length':
      return `${formatExpr(block.getInputTargetBlock('VALUE'), workspace)}.length`;
    case 'text_isEmpty':
      return `${formatExpr(block.getInputTargetBlock('VALUE'), workspace)}.isEmpty()`;
    case 'text_indexOf':
      return `${formatExpr(block.getInputTargetBlock('VALUE'), workspace)}.indexOf(${formatExpr(block.getInputTargetBlock('FIND'), workspace)})`;
    case 'text_charAt':
      return `${formatExpr(block.getInputTargetBlock('VALUE'), workspace)}.charAt(...)`;
    case 'text_getSubstring':
      return `${formatExpr(block.getInputTargetBlock('STRING'), workspace)}.slice(...)`;
    case 'text_changeCase':
      return `${formatExpr(block.getInputTargetBlock('TEXT'), workspace)}.${String(block.getFieldValue('CASE') ?? 'LOWERCASE').toLowerCase()}()`;
    case 'text_trim':
      return `${formatExpr(block.getInputTargetBlock('TEXT'), workspace)}.trim()`;
    case 'craft_text_contains':
      return `${formatExpr(block.getInputTargetBlock('TEXT'), workspace)}.includes(${formatExpr(block.getInputTargetBlock('FIND'), workspace)})`;
    case 'craft_text_replace':
      return `${formatExpr(block.getInputTargetBlock('TEXT'), workspace)}.replaceAll(${formatExpr(block.getInputTargetBlock('FIND'), workspace)}, ${formatExpr(block.getInputTargetBlock('REPLACE'), workspace)})`;
    case 'craft_text_split':
      return `${formatExpr(block.getInputTargetBlock('TEXT'), workspace)}.split(${formatExpr(block.getInputTargetBlock('SEP'), workspace)})`;
    case 'craft_list_join':
      return `${formatExpr(block.getInputTargetBlock('LIST'), workspace)}.join(${formatExpr(block.getInputTargetBlock('SEP'), workspace)})`;
    case 'lists_create_empty':
      return '[]';
    case 'lists_create_with':
      return '[...]';
    case 'lists_repeat':
      return `repeatList(${formatExpr(block.getInputTargetBlock('ITEM'), workspace)}, ${formatExpr(block.getInputTargetBlock('NUM'), workspace)})`;
    case 'lists_length':
      return `${formatExpr(block.getInputTargetBlock('VALUE'), workspace)}.length`;
    case 'lists_isEmpty':
      return `${formatExpr(block.getInputTargetBlock('VALUE'), workspace)}.isEmpty()`;
    case 'lists_indexOf':
      return `${formatExpr(block.getInputTargetBlock('VALUE'), workspace)}.indexOf(${formatExpr(block.getInputTargetBlock('FIND'), workspace)})`;
    case 'lists_getIndex':
      return `${formatExpr(block.getInputTargetBlock('VALUE'), workspace)}[...]`;
    case 'craft_actor_prop':
      return `${block.getFieldValue('ACTOR')}.${block.getFieldValue('PROP')}`;
    case 'craft_actor_tag':
      return `${block.getFieldValue('ACTOR')}.group`;
    case 'craft_actor_frame':
      return `${block.getFieldValue('ACTOR')}.frame`;
    case 'craft_actor_frame_count':
      return `${block.getFieldValue('ACTOR')}.frameCount`;
    case 'craft_actor_is_animating':
      return `isAnimating("${block.getFieldValue('ACTOR')}")`;
    case 'craft_actor_anim_state':
      return `${block.getFieldValue('ACTOR')}.animState`;
    case 'craft_actor_anim_finished':
      return `isAnimFinished("${block.getFieldValue('ACTOR')}")`;
    case 'craft_is_grounded':
      return `isGrounded("${block.getFieldValue('ACTOR')}")`;
    case 'craft_stage_size':
      return `stage.${block.getFieldValue('DIM')}`;
    case 'craft_current_scene_name':
      return 'scene.name';
    case 'craft_current_scene_index':
      return 'scene.index';
    case 'craft_scene_count':
      return 'scene.count';
    case 'craft_is_scene_active':
      return `isScene("${getSceneLabelById(String(block.getFieldValue('SCENE') ?? ''))}")`;
    case 'craft_input_axis':
      return `inputAxis("${block.getFieldValue('AXIS')}")`;
    case 'craft_gamepad_connected':
      return `gamepadConnected(${Number(block.getFieldValue('PAD') ?? 0) + 1})`;
    case 'craft_gamepad_button':
      return `gamepadButton(${Number(block.getFieldValue('PAD') ?? 0) + 1}, "${block.getFieldValue('BTN')}")`;
    case 'craft_gamepad_axis':
      return `gamepadAxis(${Number(block.getFieldValue('PAD') ?? 0) + 1}, "${block.getFieldValue('AXIS')}")`;
    case 'craft_key_held':
      return `keyHeld(${JSON.stringify(block.getFieldValue('KEY'))})`;
    case 'craft_any_key_held':
      return 'anyKeyHeld()';
    case 'craft_last_key_pressed':
      return 'lastKeyPressed()';
    case 'craft_music_is_playing':
      return 'musicPlaying()';
    case 'craft_touching_actor':
      return `touching("${block.getFieldValue('ACTOR_A')}", "${block.getFieldValue('ACTOR_B')}")`;
    case 'craft_touching_tag':
      return `touchingGroup("${block.getFieldValue('ACTOR')}", "${block.getFieldValue('TAG')}")`;
    case 'craft_actor_touching_name':
      return `touchedByGroup("${block.getFieldValue('ACTOR')}", "${block.getFieldValue('TAG')}")`;
    case 'craft_touching_edge':
      return `touchingEdge("${block.getFieldValue('ACTOR')}")`;
    case 'craft_touching_mouse':
      return `touchingMouse("${block.getFieldValue('ACTOR')}")`;
    case 'craft_touching_solid_tile':
      return `touchingSolidTile("${block.getFieldValue('ACTOR')}")`;
    case 'craft_touching_tile_zone':
      return `touchingTileZone("${block.getFieldValue('ACTOR')}", "${block.getFieldValue('ZONE') ?? 'water'}")`;
    case 'craft_solid_tile_at':
      return `solidTileAt(${formatExpr(block.getInputTargetBlock('X'), workspace)}, ${formatExpr(block.getInputTargetBlock('Y'), workspace)})`;
    case 'craft_tile_zone_at':
      return `tileZoneAt(${formatExpr(block.getInputTargetBlock('X'), workspace)}, ${formatExpr(block.getInputTargetBlock('Y'), workspace)}, "${block.getFieldValue('ZONE') ?? 'water'}")`;
    case 'craft_is_tile_solid_cell':
      return `isTileSolid(${formatExpr(block.getInputTargetBlock('COL'), workspace)}, ${formatExpr(block.getInputTargetBlock('ROW'), workspace)})`;
    case 'craft_world_to_tile':
      return `worldToTile(${formatExpr(block.getInputTargetBlock('PX'), workspace)})`;
    case 'craft_tilemap_size':
      return `tilemap.${block.getFieldValue('DIM')}`;
    case 'craft_actor_exists':
      return `exists("${block.getFieldValue('ACTOR')}")`;
    case 'craft_actor_count':
      return `countActors(${JSON.stringify(block.getFieldValue('TAG') ?? '')})`;
    case 'craft_distance_actors':
      return `distance("${block.getFieldValue('ACTOR_A')}", "${block.getFieldValue('ACTOR_B')}")`;
    case 'craft_distance_point':
      return `distanceTo("${block.getFieldValue('ACTOR')}", ${formatExpr(block.getInputTargetBlock('X'), workspace)}, ${formatExpr(block.getInputTargetBlock('Y'), workspace)})`;
    case 'craft_mouse_x':
      return 'mouse.x';
    case 'craft_mouse_y':
      return 'mouse.y';
    case 'craft_mouse_down':
      return 'mouse.down';
    case 'craft_timer':
      return 'timer()';
    case 'craft_frame_count':
      return 'frameCount()';
    case 'craft_file_read':
      return `readFile(${formatExpr(block.getInputTargetBlock('NAME'), workspace)})`;
    case 'craft_file_exists':
      return `fileExists(${formatExpr(block.getInputTargetBlock('NAME'), workspace)})`;
    case 'craft_file_list':
      return 'listDiskFiles()';
    case 'craft_save_get':
      return `loadData(${formatExpr(block.getInputTargetBlock('KEY'), workspace)}, ${formatExpr(block.getInputTargetBlock('DEF'), workspace)})`;
    case 'craft_save_has':
      return `hasSavedData(${formatExpr(block.getInputTargetBlock('KEY'), workspace)})`;
    case 'craft_fs_list':
      return `listFolder(${JSON.stringify(block.getFieldValue('PATH') ?? '/cartridges')})`;
    case 'craft_fs_current_disk':
      return 'currentDisk()';
    case 'craft_fs_disk_exists':
      return `diskExists(${formatExpr(block.getInputTargetBlock('NAME'), workspace)})`;
    case 'craft_fs_list_assets':
      return `listAssets(${JSON.stringify(block.getFieldValue('KIND') ?? 'all')})`;
    case 'craft_fs_asset_exists':
      return `assetExists(${formatExpr(block.getInputTargetBlock('NAME'), workspace)}, ${JSON.stringify(block.getFieldValue('KIND') ?? 'all')})`;
    default:
      return block.type.replace(/^craft_/, '');
  }
}

function formatChain(start: Blockly.Block | null, workspace: Blockly.Workspace, indent: string): string[] {
  const lines: string[] = [];
  let cur = start;
  while (cur) {
    switch (cur.type) {
      case 'craft_broadcast':
        lines.push(`${indent}broadcast(${JSON.stringify(cur.getFieldValue('MSG'))});`);
        break;
      case 'craft_import_script':
        lines.push(
          `${indent}importScript(${JSON.stringify(getScriptLabelById(String(cur.getFieldValue('SCRIPT') ?? '')))});`
        );
        break;
      case 'craft_switch_scene':
        lines.push(
          `${indent}switchScene("${getSceneLabelById(String(cur.getFieldValue('SCENE') ?? ''))}", "${cur.getFieldValue('TRANSITION') ?? 'fade'}");`
        );
        break;
      case 'craft_step_scene':
        lines.push(
          `${indent}stepScene("${cur.getFieldValue('DIR') ?? 'next'}", "${cur.getFieldValue('TRANSITION') ?? 'fade'}");`
        );
        break;
      case 'craft_restart_scene':
        lines.push(`${indent}restartScene("${cur.getFieldValue('TRANSITION') ?? 'fade'}");`);
        break;
      case 'craft_spawn_actor':
        lines.push(
          `${indent}spawn("${cur.getFieldValue('ACTOR')}", "${getAssetLabelById(String(cur.getFieldValue('SPRITE') ?? ''))}", ${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)}, ${formatExpr(cur.getInputTargetBlock('SIZE'), workspace)});`
        );
        break;
      case 'craft_clone_actor':
        lines.push(
          `${indent}clone("${cur.getFieldValue('SOURCE')}", ${formatExpr(cur.getInputTargetBlock('TARGET'), workspace)});`
        );
        break;
      case 'craft_set_actor_sprite':
        lines.push(
          `${indent}setSprite("${cur.getFieldValue('ACTOR')}", "${getAssetLabelById(String(cur.getFieldValue('SPRITE') ?? ''))}");`
        );
        break;
      case 'craft_set_actor_visible':
        lines.push(
          `${indent}${cur.getFieldValue('MODE') === 'HIDE' ? 'hide' : 'show'}("${cur.getFieldValue('ACTOR')}");`
        );
        break;
      case 'craft_set_actor_size':
        lines.push(
          `${indent}setSize("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('SIZE'), workspace)});`
        );
        break;
      case 'craft_change_actor_size':
        lines.push(
          `${indent}changeSize("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('DELTA'), workspace)});`
        );
        break;
      case 'craft_actor_scale_xy':
        lines.push(
          `${indent}setScaleXY("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('SX'), workspace)}, ${formatExpr(cur.getInputTargetBlock('SY'), workspace)});`
        );
        break;
      case 'craft_set_actor_opacity':
        lines.push(
          `${indent}setOpacity("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('OPACITY'), workspace)});`
        );
        break;
      case 'craft_actor_flash':
        lines.push(
          `${indent}flashActor("${cur.getFieldValue('ACTOR')}", color=${cur.getFieldValue('COLOR')}, ${formatExpr(cur.getInputTargetBlock('SEC'), workspace)}s);`
        );
        break;
      case 'craft_actor_tint':
        lines.push(
          `${indent}tintActor("${cur.getFieldValue('ACTOR')}", color=${cur.getFieldValue('COLOR')}, ${formatExpr(cur.getInputTargetBlock('STRENGTH'), workspace)}%);`
        );
        break;
      case 'craft_actor_clear_tint':
        lines.push(`${indent}clearActorTint("${cur.getFieldValue('ACTOR')}");`);
        break;
      case 'craft_actor_afterimage':
        lines.push(
          `${indent}setAfterimage("${cur.getFieldValue('ACTOR')}", ${cur.getFieldValue('STATE') !== 'OFF'}, color=${cur.getFieldValue('COLOR')}, fade=${formatExpr(cur.getInputTargetBlock('FADE'), workspace)}s);`
        );
        break;
      case 'craft_set_actor_flip':
        lines.push(
          `${indent}flip("${cur.getFieldValue('ACTOR')}", "${cur.getFieldValue('AXIS')}", ${cur.getFieldValue('STATE') === 'ON'});`
        );
        break;
      case 'craft_set_actor_angle':
        lines.push(
          `${indent}setAngle("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('ANGLE'), workspace)});`
        );
        break;
      case 'craft_turn_actor':
        lines.push(
          `${indent}turn("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('DEG'), workspace)});`
        );
        break;
      case 'craft_point_towards':
        lines.push(
          `${indent}pointTowards("${cur.getFieldValue('ACTOR')}", "${cur.getFieldValue('TARGET')}");`
        );
        break;
      case 'craft_attach_actor':
        lines.push(
          `${indent}attachActor("${cur.getFieldValue('CHILD')}", "${cur.getFieldValue('PARENT')}", dx=${formatExpr(cur.getInputTargetBlock('DX'), workspace)}, dy=${formatExpr(cur.getInputTargetBlock('DY'), workspace)}, rotate=${cur.getFieldValue('ROT') !== 'OFF'});`
        );
        break;
      case 'craft_detach_actor':
        lines.push(`${indent}detachActor("${cur.getFieldValue('CHILD')}");`);
        break;
      case 'craft_actor_say':
        lines.push(
          `${indent}say("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('TEXT'), workspace)}, ${formatExpr(cur.getInputTargetBlock('SEC'), workspace)});`
        );
        break;
      case 'craft_actor_clear_say':
        lines.push(`${indent}clearSay("${cur.getFieldValue('ACTOR')}");`);
        break;
      case 'craft_actor_layer':
        lines.push(`${indent}setLayer("${cur.getFieldValue('ACTOR')}", "${cur.getFieldValue('ORDER')}");`);
        break;
      case 'craft_actor_set_tag':
        lines.push(
          `${indent}setGroup("${cur.getFieldValue('ACTOR')}", "${cur.getFieldValue('TAG')}");`
        );
        break;
      case 'craft_remove_actor':
        lines.push(`${indent}remove("${cur.getFieldValue('ACTOR')}");`);
        break;
      case 'craft_remove_actor_expr':
        lines.push(`${indent}remove(${formatExpr(cur.getInputTargetBlock('ACTOR'), workspace)});`);
        break;
      case 'craft_clear_actors':
        lines.push(`${indent}clearActors();`);
        break;
      case 'craft_set_actor_pos':
        lines.push(
          `${indent}setPos("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)});`
        );
        break;
      case 'craft_set_actor_xy':
        lines.push(
          `${indent}set_${cur.getFieldValue('AXIS')}("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('VAL'), workspace)});`
        );
        break;
      case 'craft_move_actor':
        lines.push(
          `${indent}move("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('DX'), workspace)}, ${formatExpr(cur.getInputTargetBlock('DY'), workspace)});`
        );
        break;
      case 'craft_move_steps':
        lines.push(
          `${indent}moveSteps("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('STEPS'), workspace)});`
        );
        break;
      case 'craft_glide_actor':
        lines.push(
          `${indent}glide("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)}, ${formatExpr(cur.getInputTargetBlock('SEC'), workspace)});`
        );
        break;
      case 'craft_go_to_target':
        lines.push(`${indent}goTo("${cur.getFieldValue('ACTOR')}", "${cur.getFieldValue('TARGET')}");`);
        break;
      case 'craft_set_actor_vel':
        lines.push(
          `${indent}setVel("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('VX'), workspace)}, ${formatExpr(cur.getInputTargetBlock('VY'), workspace)});`
        );
        break;
      case 'craft_change_actor_vel':
        lines.push(
          `${indent}addVel("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('DVX'), workspace)}, ${formatExpr(cur.getInputTargetBlock('DVY'), workspace)});`
        );
        break;
      case 'craft_thrust_actor':
        lines.push(
          `${indent}thrust("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('SPEED'), workspace)});`
        );
        break;
      case 'craft_set_actor_friction':
        lines.push(
          `${indent}setFriction("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('FRICTION'), workspace)});`
        );
        break;
      case 'craft_set_actor_gravity':
        lines.push(
          `${indent}setGravity("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('GRAVITY'), workspace)});`
        );
        break;
      case 'craft_set_actor_gravity_xy':
        lines.push(
          `${indent}setGravityXY("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('GX'), workspace)}, ${formatExpr(cur.getInputTargetBlock('GY'), workspace)});`
        );
        break;
      case 'craft_set_world_gravity':
        lines.push(
          `${indent}setWorldGravity(${formatExpr(cur.getInputTargetBlock('GX'), workspace)}, ${formatExpr(cur.getInputTargetBlock('GY'), workspace)});`
        );
        break;
      case 'craft_set_actor_restitution':
        lines.push(
          `${indent}setBounceFactor("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('REST'), workspace)});`
        );
        break;
      case 'craft_collide_solid_tiles':
        lines.push(`${indent}collideSolidTiles("${cur.getFieldValue('ACTOR')}");`);
        break;
      case 'craft_set_actor_bounce':
        lines.push(`${indent}setWallBounce("${cur.getFieldValue('ACTOR')}", ${cur.getFieldValue('STATE') === 'ON'});`);
        break;
      case 'craft_set_actor_platform': {
        const mode = String(cur.getFieldValue('MODE') ?? 'oneway');
        lines.push(`${indent}setActorPlatform("${cur.getFieldValue('ACTOR')}", ${mode !== 'off'}, "${mode === 'solid' ? 'solid' : 'oneway'}");`);
        break;
      }
      case 'craft_actor_patrol':
        lines.push(
          `${indent}patrolActor("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('X1'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y1'), workspace)}, ${formatExpr(cur.getInputTargetBlock('X2'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y2'), workspace)}, ${formatExpr(cur.getInputTargetBlock('SPEED'), workspace)});`
        );
        break;
      case 'craft_stop_actor_patrol':
        lines.push(`${indent}stopActorPatrol("${cur.getFieldValue('ACTOR')}");`);
        break;
      case 'craft_set_actor_wrap':
        lines.push(`${indent}setEdgeWrap("${cur.getFieldValue('ACTOR')}", ${cur.getFieldValue('STATE') === 'ON'});`);
        break;
      case 'craft_keep_in_bounds':
        lines.push(`${indent}keepInBounds("${cur.getFieldValue('ACTOR')}");`);
        break;
      case 'craft_push_towards':
        lines.push(
          `${indent}pushTowards("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)}, ${formatExpr(cur.getInputTargetBlock('SPEED'), workspace)});`
        );
        break;
      case 'craft_set_bg_color':
        lines.push(`${indent}setBgColor(${cur.getFieldValue('COLOR')});`);
        break;
      case 'craft_set_backdrop':
        lines.push(
          `${indent}setBackdrop("${getAssetLabelById(String(cur.getFieldValue('BACKDROP') ?? ''))}");`
        );
        break;
      case 'craft_color_cycle_toggle':
        lines.push(
          `${indent}setColorCycle("${cur.getFieldValue('NAME')}", ${cur.getFieldValue('STATE') !== 'OFF'});`
        );
        break;
      case 'craft_color_cycle_speed':
        lines.push(
          `${indent}setColorCycleSpeed("${cur.getFieldValue('NAME')}", ${formatExpr(cur.getInputTargetBlock('FPS'), workspace)});`
        );
        break;
      case 'craft_color_cycle_all':
        lines.push(
          `${indent}setAllColorCycles(${cur.getFieldValue('STATE') !== 'OFF'});`
        );
        break;
      case 'craft_camera_shake':
        lines.push(
          `${indent}cameraShake(${formatExpr(cur.getInputTargetBlock('PX'), workspace)}, ${formatExpr(cur.getInputTargetBlock('SEC'), workspace)});`
        );
        break;
      case 'craft_screen_flash':
        lines.push(
          `${indent}screenFlash(color=${cur.getFieldValue('COLOR')}, ${formatExpr(cur.getInputTargetBlock('SEC'), workspace)}s);`
        );
        break;
      case 'craft_hitstop':
        lines.push(
          `${indent}hitstop(${formatExpr(cur.getInputTargetBlock('SEC'), workspace)}s);`
        );
        break;
      case 'craft_set_time_scale':
        lines.push(
          `${indent}setTimeScale(${formatExpr(cur.getInputTargetBlock('PCT'), workspace)}%);`
        );
        break;
      case 'craft_set_ambient_darkness':
        lines.push(
          `${indent}setAmbientDarkness(${formatExpr(cur.getInputTargetBlock('PCT'), workspace)}%, color=${cur.getFieldValue('COLOR')});`
        );
        break;
      case 'craft_draw_light':
        lines.push(
          `${indent}drawLight(${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)}, r=${formatExpr(cur.getInputTargetBlock('R'), workspace)}, ${formatExpr(cur.getInputTargetBlock('STRENGTH'), workspace)}%);`
        );
        break;
      case 'craft_set_crt':
        lines.push(`${indent}setCrtEnabled(${cur.getFieldValue('STATE') !== 'OFF'});`);
        break;
      case 'craft_actor_play_state':
        lines.push(
          `${indent}playState("${cur.getFieldValue('ACTOR')}", "${cur.getFieldValue('STATE')}", restart=${cur.getFieldValue('MODE') === 'RESTART'});`
        );
        break;
      case 'craft_actor_play_state_expr':
        lines.push(
          `${indent}playState("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('STATE'), workspace)}, restart=${cur.getFieldValue('MODE') === 'RESTART'});`
        );
        break;
      case 'craft_actor_play_anim':
        lines.push(
          `${indent}playAnim("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('FPS'), workspace)}fps, loop=${cur.getFieldValue('LOOP') !== 'OFF'});`
        );
        break;
      case 'craft_actor_stop_anim':
        lines.push(`${indent}stopAnim("${cur.getFieldValue('ACTOR')}");`);
        break;
      case 'craft_actor_set_frame':
        lines.push(
          `${indent}setFrame("${cur.getFieldValue('ACTOR')}", ${formatExpr(cur.getInputTargetBlock('FRAME'), workspace)});`
        );
        break;
      case 'craft_actor_next_frame':
        lines.push(`${indent}nextFrame("${cur.getFieldValue('ACTOR')}");`);
        break;
      case 'craft_spawn_particles':
        lines.push(
          `${indent}burstParticles(${formatExpr(cur.getInputTargetBlock('COUNT'), workspace)}, ${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)});`
        );
        break;
      case 'craft_particle_burst_preset':
        lines.push(
          `${indent}burst("${cur.getFieldValue('STYLE')}", ${formatExpr(cur.getInputTargetBlock('COUNT'), workspace)}, ${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)});`
        );
        break;
      case 'craft_particle_burst_actor':
        lines.push(
          `${indent}burstOnActor("${cur.getFieldValue('ACTOR')}", "${cur.getFieldValue('STYLE')}", ${formatExpr(cur.getInputTargetBlock('COUNT'), workspace)}, dx=${formatExpr(cur.getInputTargetBlock('DX'), workspace)}, dy=${formatExpr(cur.getInputTargetBlock('DY'), workspace)});`
        );
        break;
      case 'craft_emitter_start':
        lines.push(
          `${indent}startEmitter("${cur.getFieldValue('NAME')}", "${cur.getFieldValue('STYLE')}", ${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)}, rate=${formatExpr(cur.getInputTargetBlock('RATE'), workspace)});`
        );
        break;
      case 'craft_emitter_attach':
        lines.push(
          `${indent}attachEmitter("${cur.getFieldValue('NAME')}", "${cur.getFieldValue('ACTOR')}", dx=${formatExpr(cur.getInputTargetBlock('DX'), workspace)}, dy=${formatExpr(cur.getInputTargetBlock('DY'), workspace)}, rotate=${cur.getFieldValue('FOLLOW_ROT') !== 'OFF'});`
        );
        break;
      case 'craft_emitter_set_rate':
        lines.push(
          `${indent}setEmitterRate("${cur.getFieldValue('NAME')}", ${formatExpr(cur.getInputTargetBlock('RATE'), workspace)});`
        );
        break;
      case 'craft_emitter_move':
        lines.push(
          `${indent}moveEmitter("${cur.getFieldValue('NAME')}", ${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)});`
        );
        break;
      case 'craft_emitter_stop':
        lines.push(`${indent}stopEmitter("${cur.getFieldValue('NAME')}");`);
        break;
      case 'craft_particles_clear':
        lines.push(`${indent}clearParticles();`);
        break;
      case 'craft_draw_text':
        lines.push(
          `${indent}drawText(${formatExpr(cur.getInputTargetBlock('TEXT'), workspace)}, ${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)});`
        );
        break;
      case 'craft_draw_rect':
        lines.push(
          `${indent}drawRect(${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)}, ${formatExpr(cur.getInputTargetBlock('W'), workspace)}, ${formatExpr(cur.getInputTargetBlock('H'), workspace)});`
        );
        break;
      case 'craft_draw_rect_outline':
        lines.push(
          `${indent}drawRectOutline(${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)}, ${formatExpr(cur.getInputTargetBlock('W'), workspace)}, ${formatExpr(cur.getInputTargetBlock('H'), workspace)});`
        );
        break;
      case 'craft_draw_circle':
        lines.push(
          `${indent}drawCircle(${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)}, r=${formatExpr(cur.getInputTargetBlock('R'), workspace)});`
        );
        break;
      case 'craft_draw_circle_outline':
        lines.push(
          `${indent}drawCircleOutline(${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)}, r=${formatExpr(cur.getInputTargetBlock('R'), workspace)}, w=${formatExpr(cur.getInputTargetBlock('W'), workspace)});`
        );
        break;
      case 'craft_draw_line':
        lines.push(
          `${indent}drawLine(${formatExpr(cur.getInputTargetBlock('X1'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y1'), workspace)}, ${formatExpr(cur.getInputTargetBlock('X2'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y2'), workspace)});`
        );
        break;
      case 'craft_draw_lightning':
        lines.push(
          `${indent}drawLightning(${formatExpr(cur.getInputTargetBlock('X1'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y1'), workspace)}, ${formatExpr(cur.getInputTargetBlock('X2'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y2'), workspace)}, color=${cur.getFieldValue('COLOR')}, jitter=${formatExpr(cur.getInputTargetBlock('JITTER'), workspace)}, ${formatExpr(cur.getInputTargetBlock('SEC'), workspace)}s);`
        );
        break;
      case 'craft_draw_pixel':
        lines.push(
          `${indent}drawPixel(${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)});`
        );
        break;
      case 'craft_draw_dot_sphere':
        lines.push(
          `${indent}drawDotSphere(${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)}, r=${formatExpr(cur.getInputTargetBlock('R'), workspace)}, text=${formatExpr(cur.getInputTargetBlock('LABEL'), workspace)});`
        );
        break;
      case 'craft_draw_pseudo3d_road':
        lines.push(
          `${indent}drawPseudo3dRoad(y=${formatExpr(cur.getInputTargetBlock('Y'), workspace)}, scroll=${formatExpr(cur.getInputTargetBlock('SCROLL'), workspace)}, curve=${formatExpr(cur.getInputTargetBlock('CURVE'), workspace)}, offset=${formatExpr(cur.getInputTargetBlock('OFFSET'), workspace)});`
        );
        break;
      case 'craft_draw_mini_raycast':
        lines.push(
          `${indent}drawMiniRaycast(${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)}, angle=${formatExpr(cur.getInputTargetBlock('ANGLE'), workspace)}, fov=${formatExpr(cur.getInputTargetBlock('FOV'), workspace)});`
        );
        break;
      case 'craft_draw_bar':
        lines.push(
          `${indent}drawBar(${formatExpr(cur.getInputTargetBlock('X'), workspace)}, ${formatExpr(cur.getInputTargetBlock('Y'), workspace)}, ${formatExpr(cur.getInputTargetBlock('VAL'), workspace)} / ${formatExpr(cur.getInputTargetBlock('MAX'), workspace)});`
        );
        break;
      case 'craft_clear_drawings':
        lines.push(`${indent}clearDrawings();`);
        break;
      case 'craft_set_tile_at':
        lines.push(
          `${indent}setTile(${formatExpr(cur.getInputTargetBlock('COL'), workspace)}, ${formatExpr(cur.getInputTargetBlock('ROW'), workspace)}, "${getAssetLabelById(String(cur.getFieldValue('SPRITE') ?? ''))}", solid=${cur.getFieldValue('SOLID') === 'ON'});`
        );
        break;
      case 'craft_set_tile_solid_at':
        lines.push(
          `${indent}setTileSolid(${formatExpr(cur.getInputTargetBlock('COL'), workspace)}, ${formatExpr(cur.getInputTargetBlock('ROW'), workspace)}, ${cur.getFieldValue('SOLID') === 'ON'});`
        );
        break;
      case 'craft_set_tile_zone_at':
        lines.push(
          `${indent}setTileZone(${formatExpr(cur.getInputTargetBlock('COL'), workspace)}, ${formatExpr(cur.getInputTargetBlock('ROW'), workspace)}, "${cur.getFieldValue('ZONE') ?? 'wall'}");`
        );
        break;
      case 'craft_clear_tile_at':
        lines.push(
          `${indent}clearTile(${formatExpr(cur.getInputTargetBlock('COL'), workspace)}, ${formatExpr(cur.getInputTargetBlock('ROW'), workspace)});`
        );
        break;
      case 'craft_play_asset_sound':
        lines.push(
          `${indent}playAssetSound("${getAssetLabelById(String(cur.getFieldValue('SOUND') ?? ''))}");`
        );
        break;
      case 'craft_play_sfx':
        lines.push(`${indent}playSfx("${cur.getFieldValue('SFX')}");`);
        break;
      case 'craft_play_tone':
        lines.push(
          `${indent}playTone("${cur.getFieldValue('WAVE')}", ${formatExpr(cur.getInputTargetBlock('FREQ'), workspace)}Hz, ${formatExpr(cur.getInputTargetBlock('DUR'), workspace)}ms);`
        );
        break;
      case 'craft_play_drum':
        lines.push(`${indent}playDrum("${cur.getFieldValue('DRUM')}");`);
        break;
      case 'craft_play_note':
        lines.push(
          `${indent}playNote(${cur.getFieldValue('NOTE')}Hz, "${cur.getFieldValue('WAVE')}", ${formatExpr(cur.getInputTargetBlock('DUR'), workspace)}ms);`
        );
        break;
      case 'craft_set_volume':
        lines.push(`${indent}setVolume(${formatExpr(cur.getInputTargetBlock('VOL'), workspace)}%);`);
        break;
      case 'craft_play_music':
        lines.push(
          `${indent}playMusic("${getAssetLabelById(String(cur.getFieldValue('MUSIC') ?? ''))}", loop=${cur.getFieldValue('LOOP') !== 'OFF'});`
        );
        break;
      case 'craft_stop_music':
        lines.push(`${indent}stopMusic();`);
        break;
      case 'craft_reset_timer':
        lines.push(`${indent}resetTimer();`);
        break;
      case 'craft_every_n_frames':
        lines.push(`${indent}every (${formatExpr(cur.getInputTargetBlock('N'), workspace)} frames) {`);
        lines.push(...formatChain(cur.getInputTargetBlock('DO'), workspace, `${indent}  `));
        lines.push(`${indent}}`);
        break;
      case 'craft_every_n_seconds':
        lines.push(`${indent}every (${formatExpr(cur.getInputTargetBlock('SEC'), workspace)}s) {`);
        lines.push(...formatChain(cur.getInputTargetBlock('DO'), workspace, `${indent}  `));
        lines.push(`${indent}}`);
        break;
      case 'craft_after_seconds':
        lines.push(`${indent}after (${formatExpr(cur.getInputTargetBlock('SEC'), workspace)}s) {`);
        lines.push(...formatChain(cur.getInputTargetBlock('DO'), workspace, `${indent}  `));
        lines.push(`${indent}}`);
        break;
      case 'craft_stop_script':
        lines.push(`${indent}return;`);
        break;
      case 'controls_if': {
        for (let i = 0; i < 32; i++) {
          const inp = cur.getInput(`IF${i}`);
          if (!inp) break;
          lines.push(
            `${indent}${i === 0 ? 'if' : '} else if'} (${formatExpr(inp.connection?.targetBlock() ?? null, workspace)}) {`
          );
          lines.push(...formatChain(cur.getInputTargetBlock(`DO${i}`), workspace, `${indent}  `));
        }
        if (cur.getInput('ELSE')) {
          lines.push(`${indent}} else {`);
          lines.push(...formatChain(cur.getInputTargetBlock('ELSE'), workspace, `${indent}  `));
        }
        lines.push(`${indent}}`);
        break;
      }
      case 'controls_repeat_ext':
        lines.push(`${indent}repeat (${formatExpr(cur.getInputTargetBlock('TIMES'), workspace)}) {`);
        lines.push(...formatChain(cur.getInputTargetBlock('DO'), workspace, `${indent}  `));
        lines.push(`${indent}}`);
        break;
      case 'controls_for': {
        const v = workspace.getVariableMap().getVariableById(String(cur.getFieldValue('VAR') ?? ''));
        lines.push(
          `${indent}for (${v ? v.getName() : 'i'} = ${formatExpr(cur.getInputTargetBlock('FROM'), workspace)}..${formatExpr(cur.getInputTargetBlock('TO'), workspace)}) {`
        );
        lines.push(...formatChain(cur.getInputTargetBlock('DO'), workspace, `${indent}  `));
        lines.push(`${indent}}`);
        break;
      }
      case 'controls_forEach': {
        const v = workspace.getVariableMap().getVariableById(String(cur.getFieldValue('VAR') ?? ''));
        lines.push(
          `${indent}for (const ${v ? v.getName() : 'item'} of ${formatExpr(cur.getInputTargetBlock('LIST'), workspace)}) {`
        );
        lines.push(...formatChain(cur.getInputTargetBlock('DO'), workspace, `${indent}  `));
        lines.push(`${indent}}`);
        break;
      }
      case 'controls_whileUntil':
        lines.push(
          `${indent}${cur.getFieldValue('MODE') === 'UNTIL' ? 'until' : 'while'} (${formatExpr(cur.getInputTargetBlock('BOOL'), workspace)}) {`
        );
        lines.push(...formatChain(cur.getInputTargetBlock('DO'), workspace, `${indent}  `));
        lines.push(`${indent}}`);
        break;
      case 'controls_flow_statements':
        lines.push(`${indent}${cur.getFieldValue('FLOW') === 'CONTINUE' ? 'continue' : 'break'};`);
        break;
      case 'lists_setIndex':
        lines.push(
          `${indent}${formatExpr(cur.getInputTargetBlock('LIST'), workspace)}[...] = ${formatExpr(cur.getInputTargetBlock('TO'), workspace)};`
        );
        break;
      case 'lists_getIndex':
        lines.push(`${indent}${formatExpr(cur.getInputTargetBlock('VALUE'), workspace)}.remove(...);`);
        break;
      case 'craft_list_push':
        lines.push(
          `${indent}${formatExpr(cur.getInputTargetBlock('LIST'), workspace)}.push(${formatExpr(cur.getInputTargetBlock('ITEM'), workspace)});`
        );
        break;
      case 'craft_file_write':
        lines.push(
          `${indent}writeFile(${formatExpr(cur.getInputTargetBlock('NAME'), workspace)}, ${formatExpr(cur.getInputTargetBlock('TEXT'), workspace)});`
        );
        break;
      case 'craft_file_append':
        lines.push(
          `${indent}appendFile(${formatExpr(cur.getInputTargetBlock('NAME'), workspace)}, ${formatExpr(cur.getInputTargetBlock('TEXT'), workspace)});`
        );
        break;
      case 'craft_file_delete':
        lines.push(
          `${indent}deleteFile(${formatExpr(cur.getInputTargetBlock('NAME'), workspace)});`
        );
        break;
      case 'craft_save_set':
        lines.push(
          `${indent}saveData(${formatExpr(cur.getInputTargetBlock('KEY'), workspace)}, ${formatExpr(cur.getInputTargetBlock('VAL'), workspace)});`
        );
        break;
      case 'craft_save_delete':
        lines.push(
          `${indent}deleteSavedData(${formatExpr(cur.getInputTargetBlock('KEY'), workspace)});`
        );
        break;
      case 'craft_save_clear':
        lines.push(`${indent}clearSavedData();`);
        break;
      case 'craft_os_open_app':
        lines.push(`${indent}openApp(${JSON.stringify(cur.getFieldValue('APP') ?? 'craft-stage')});`);
        break;
      case 'variables_set': {
        const v = workspace.getVariableMap().getVariableById(String(cur.getFieldValue('VAR') ?? ''));
        lines.push(
          `${indent}${v ? v.getName() : 'var'} = ${formatExpr(cur.getInputTargetBlock('VALUE'), workspace)};`
        );
        break;
      }
      case 'math_change': {
        const v = workspace.getVariableMap().getVariableById(String(cur.getFieldValue('VAR') ?? ''));
        lines.push(
          `${indent}${v ? v.getName() : 'var'} += ${formatExpr(cur.getInputTargetBlock('DELTA'), workspace)};`
        );
        break;
      }
      case 'procedures_callnoreturn':
        lines.push(`${indent}${cur.getFieldValue('NAME') ?? 'fn'}();`);
        break;
      default:
        lines.push(`${indent}${cur.type.replace(/^craft_/, '')}();`);
        break;
    }
    cur = cur.getNextBlock();
  }
  return lines;
}

export function generateReadableBlockCode(workspace: Blockly.Workspace): string {
  const sections: string[] = [];
  for (const b of workspace.getTopBlocks(true)) {
    if (b.type === 'craft_event_start') {
      sections.push(
        `onStart(() => {\n${formatChain(b.getNextBlock(), workspace, '  ').join('\n')}\n});`
      );
    } else if (b.type === 'craft_event_scene_enter') {
      sections.push(
        `onSceneEnter(() => {\n${formatChain(b.getNextBlock(), workspace, '  ').join('\n')}\n});`
      );
    } else if (b.type === 'craft_event_scene_named_enter') {
      sections.push(
        `onSceneEnter("${getSceneLabelById(String(b.getFieldValue('SCENE') ?? ''))}", () => {\n${formatChain(b.getNextBlock(), workspace, '  ').join('\n')}\n});`
      );
    } else if (b.type === 'craft_event_scene_exit') {
      sections.push(
        `onSceneExit(() => {\n${formatChain(b.getNextBlock(), workspace, '  ').join('\n')}\n});`
      );
    } else if (b.type === 'craft_event_tick') {
      sections.push(
        `onFrame60Hz(() => {\n${formatChain(b.getNextBlock(), workspace, '  ').join('\n')}\n});`
      );
    } else if (b.type === 'craft_event_key') {
      sections.push(
        `onKeyDown(${JSON.stringify(b.getFieldValue('KEY'))}, () => {\n${formatChain(b.getNextBlock(), workspace, '  ').join('\n')}\n});`
      );
    } else if (b.type === 'craft_event_key_up') {
      sections.push(
        `onKeyUp(${JSON.stringify(b.getFieldValue('KEY'))}, () => {\n${formatChain(b.getNextBlock(), workspace, '  ').join('\n')}\n});`
      );
    } else if (b.type === 'craft_event_gamepad') {
      sections.push(
        `onGamepad(${Number(b.getFieldValue('PAD') ?? 0) + 1}, ${JSON.stringify(b.getFieldValue('BTN'))}, () => {\n${formatChain(b.getNextBlock(), workspace, '  ').join('\n')}\n});`
      );
    } else if (b.type === 'craft_event_click') {
      sections.push(
        `onStageClick(() => {\n${formatChain(b.getNextBlock(), workspace, '  ').join('\n')}\n});`
      );
    } else if (b.type === 'craft_event_actor_clicked') {
      sections.push(
        `onActorClick(${JSON.stringify(b.getFieldValue('ACTOR'))}, () => {\n${formatChain(b.getNextBlock(), workspace, '  ').join('\n')}\n});`
      );
    } else if (b.type === 'craft_event_broadcast') {
      sections.push(
        `onMessage(${JSON.stringify(b.getFieldValue('MSG'))}, () => {\n${formatChain(b.getNextBlock(), workspace, '  ').join('\n')}\n});`
      );
    } else if (b.type === 'procedures_defnoreturn' || b.type === 'procedures_defreturn') {
      const name = String(b.getFieldValue('NAME') ?? 'fn');
      const bodyLines = formatChain(b.getInputTargetBlock('STACK'), workspace, '  ');
      if (b.type === 'procedures_defreturn') {
        bodyLines.push(`  return ${formatExpr(b.getInputTargetBlock('RETURN'), workspace)};`);
      }
      sections.push(`function ${name}() {\n${bodyLines.join('\n')}\n}`);
    }
  }
  return sections.length > 0
    ? sections.join('\n\n')
    : '// Drag blocks from the left categories to start coding.';
}
