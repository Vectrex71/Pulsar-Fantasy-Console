import * as Blockly from 'blockly';
import { CRAFT_TOOLBOX } from './craftToolbox';

export interface IndexedBlockEntry {
  categoryName: string;
  categoryColour: string;
  blockJson: Blockly.utils.toolbox.BlockInfo;
  searchText: string;
}

export interface BlockSearchResult {
  items: Blockly.utils.toolbox.FlyoutItemInfo[];
  totalMatches: number;
  matchesVariables: boolean;
  matchesFunctions: boolean;
}

const KEYWORD_SYNONYMS: Array<[RegExp, string]> = [
  [/craft_event_/, 'event start key click mouse gamepad trigger broadcast message ereignis taste klick nachricht'],
  [/craft_.*actor|craft_spawn_actor|craft_clone_actor|craft_remove_actor|craft_clear_actors/, 'actor sprite figur char player gegner enemy clone klon tag gruppe'],
  [/anim|frame|play_state/, 'animation state zustand clip walk attack hit death idle jump laufbild sprite sheet'],
  [/craft_move|craft_glide|craft_set_actor_pos|craft_set_actor_xy|craft_go_to|craft_set_actor_vel|craft_change_actor_vel|craft_thrust|craft_set_actor_friction|gravity|restitution|bounce|wrap|keep_in_bounds|push_towards|grounded/, 'motion physics bewegung geschwindigkeit speed velocity gravitation gravity sprung jump wand wall kollision collision'],
  [/craft_switch_scene|craft_step_scene|craft_restart_scene|scene/, 'scene level szene levelwechsel neustart'],
  [/backdrop|bg_color|parallax|camera|screen_flash|draw_|clear_drawings|tile|world_size/, 'scene fx pen draw text rect circle line pixel bar health hud tilemap hintergrund parallax scroll scrolling kamera camera follow folge welt world level schütteln zeichnen'],
  [/particle|emitter/, 'particle emitter explosion spark trail rauch feuer partikel'],
  [/music|sound|sfx|tone|note|drum|volume/, 'sound audio musik music tracker loop ton note schlagzeug drum lautstärke'],
  [/gamepad|joypad|key|mouse|touching|distance|timer|frame_count|tile/, 'sensing input tastatur keyboard gamepad controller maus collision abstand distanz berührt'],
  [/controls_|every_n|after_|stop_script/, 'control loop schleife repeat while for if else timer warten wait'],
  [/logic_/, 'logic logik vergleich compare and or not true false'],
  [/math_|craft_lerp|craft_atan2/, 'math mathe rechnung zahl random zufall winkel sinus cosinus'],
  [/text|craft_text_/, 'text string zeichenkette wort split join replace contains suche'],
  [/lists_|craft_list_/, 'list liste array sammlung eintrag item'],
  [/craft_file_|craft_save_|craft_fs_|craft_os_/, 'file datei lesen schreiben speichern savegame highscore ordner folder disk vfs explorer os app öffnen open'],
];

const EXTRA_QUERY_ALIASES: Record<string, string[]> = {
  datei: ['file', 'disk', 'read', 'write'],
  dateien: ['file', 'disk'],
  ordner: ['folder', 'vfs', '/cartridges'],
  speichern: ['save', 'write'],
  spielstand: ['save', 'highscore'],
  laden: ['load', 'read'],
  musik: ['music', 'tracker'],
  geräusch: ['sound', 'sfx', 'tone'],
  ton: ['sound', 'tone', 'note'],
  schleife: ['repeat', 'while', 'for', 'every'],
  taste: ['key', 'gamepad'],
  tastatur: ['key'],
  figur: ['actor', 'sprite'],
  gegner: ['actor', 'clone'],
  gravitation: ['gravity'],
  schwerkraft: ['gravity'],
  kollision: ['touching', 'collide', 'bounce'],
  berührt: ['touching'],
  szene: ['scene'],
  hintergrund: ['backdrop', 'background', 'bg', 'parallax'],
  parallax: ['parallax', 'backdrop', 'scroll'],
  scrolling: ['camera', 'parallax', 'world'],
  scrollen: ['camera', 'parallax', 'world'],
  folge: ['follow', 'camera'],
  folgen: ['follow', 'camera'],
  welt: ['world', 'level'],
  hud: ['hud', 'text', 'bar'],
  zufall: ['random'],
  nachricht: ['broadcast', 'say'],
  textdatei: ['file', 'text'],
  löschen: ['delete', 'remove', 'clear'],
  anzeigen: ['visible', 'draw', 'say'],
  verstecken: ['visible'],
  kamera: ['camera', 'shake', 'follow'],
  bildschirm: ['screen', 'stage'],
};

let cachedIndex: IndexedBlockEntry[] | null = null;

function extractBlockSearchableText(
  ws: Blockly.Workspace,
  type: string
): string {
  const parts: string[] = [type.replace(/^(craft|controls|logic|math|text|lists)_/, '').replace(/_/g, ' ')];
  try {
    const block = ws.newBlock(type);
    try {
      for (const input of block.inputList) {
        if (input.name) parts.push(input.name.toLowerCase());
        for (const field of input.fieldRow) {
          const txt = field.getText?.();
          if (txt && typeof txt === 'string') {
            parts.push(txt.toLowerCase());
          }
          if (field instanceof Blockly.FieldDropdown) {
            try {
              const opts = field.getOptions(false);
              for (const opt of opts) {
                if (typeof opt[0] === 'string') {
                  parts.push(opt[0].toLowerCase());
                }
              }
            } catch {
              // ignore dynamic dropdown failures in headless index
            }
          }
        }
      }
      const tooltip = block.getTooltip();
      if (tooltip && typeof tooltip === 'string') {
        parts.push(tooltip.toLowerCase());
      }
    } finally {
      block.dispose(false);
    }
  } catch {
    // ignore block instantiation errors
  }

  for (const [re, tags] of KEYWORD_SYNONYMS) {
    if (re.test(type)) {
      parts.push(tags);
    }
  }
  return parts.join(' ').toLowerCase();
}

function buildSearchIndex(): IndexedBlockEntry[] {
  if (cachedIndex) return cachedIndex;

  const entries: IndexedBlockEntry[] = [];
  const headless = new Blockly.Workspace();
  Blockly.Events.disable();
  try {
    const toolboxDef = CRAFT_TOOLBOX as Blockly.utils.toolbox.ToolboxInfo;
    const contents = toolboxDef.contents ?? [];
    for (const item of contents) {
      if (item.kind !== 'category') continue;
      const cat = item as Blockly.utils.toolbox.StaticCategoryInfo;
      const categoryName = cat.name || 'Blocks';
      const categoryColour = typeof cat.colour === 'string' ? cat.colour : '#475569';
      const catContents = cat.contents ?? [];
      for (const child of catContents) {
        if (child.kind !== 'block') continue;
        const blk = child as Blockly.utils.toolbox.BlockInfo;
        if (!blk.type) continue;
        const text = extractBlockSearchableText(headless, blk.type);
        entries.push({
          categoryName,
          categoryColour,
          blockJson: blk,
          searchText: `${categoryName.toLowerCase()} ${text}`,
        });
      }
    }
  } finally {
    Blockly.Events.enable();
    headless.dispose();
  }

  cachedIndex = entries;
  return entries;
}

function expandTokenVariants(token: string): string[] {
  const variants = [token];
  const extra = EXTRA_QUERY_ALIASES[token];
  if (extra) {
    variants.push(...extra);
  }
  return variants;
}

export function buildBlockSearchFlyout(rawQuery: string): BlockSearchResult {
  const normalized = rawQuery.trim().toLowerCase();
  if (!normalized) {
    return {
      items: [],
      totalMatches: 0,
      matchesVariables: false,
      matchesFunctions: false,
    };
  }

  const tokens = normalized.split(/\s+/).filter(Boolean);
  const index = buildSearchIndex();

  const matches = index.filter((entry) =>
    tokens.every((token) => {
      const variants = expandTokenVariants(token);
      return variants.some((v) => entry.searchText.includes(v));
    })
  );

  const matchesVariables = tokens.some((t) =>
    ['var', 'variable', 'variables', 'wert', 'score', 'speicher'].some((kw) =>
      kw.includes(t) || t.includes(kw)
    )
  );
  const matchesFunctions = tokens.some((t) =>
    ['func', 'function', 'functions', 'funktion', 'funktionen', 'my', 'block', 'define', 'prozedur'].some(
      (kw) => kw.includes(t) || t.includes(kw)
    )
  );

  const items: Blockly.utils.toolbox.FlyoutItemInfo[] = [];
  if (matches.length === 0) {
    items.push({
      kind: 'label',
      text: `No blocks found for "${rawQuery.trim()}"`,
    });
  } else {
    let lastCategory = '';
    const capped = matches.slice(0, 48);
    for (const m of capped) {
      if (m.categoryName !== lastCategory) {
        items.push({
          kind: 'label',
          text: m.categoryName.toUpperCase(),
        });
        lastCategory = m.categoryName;
      }
      items.push(m.blockJson);
    }
    if (matches.length > capped.length) {
      items.push({
        kind: 'label',
        text: `+ ${matches.length - capped.length} more (refine search)`,
      });
    }
  }

  return {
    items,
    totalMatches: matches.length,
    matchesVariables,
    matchesFunctions,
  };
}
