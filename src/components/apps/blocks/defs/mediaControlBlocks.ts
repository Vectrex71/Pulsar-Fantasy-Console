import * as Blockly from 'blockly';
import {
  COLOR_OPTIONS,
  DRUM_OPTIONS,
  GAMEPAD_AXIS_OPTIONS,
  GAMEPAD_BUTTON_OPTIONS,
  GAMEPAD_INDEX_OPTIONS,
  KEY_OPTIONS,
  NOTE_OPTIONS,
  WAVE_OPTIONS,
  getAnimStateDropdownOptions,
  getMusicDropdownOptions,
  getSfxSlotDropdownOptions,
  getSoundDropdownOptions,
} from './catalogState';

const PARTICLE_STYLE_OPTIONS: Blockly.MenuOption[] = [
  ['Sparks', 'sparks'],
  ['Fire', 'fire'],
  ['Smoke', 'smoke'],
  ['Stars', 'stars'],
  ['Rain', 'rain'],
  ['Snow', 'snow'],
  ['Bubbles', 'bubbles'],
  ['Confetti', 'confetti'],
];

export function registerMediaControlBlocks(): void {
  // ═══════════════════════════════════════════════════════════════════════════
  // 5. SOUND & MUSIC (Magenta #C83596)
  // ═══════════════════════════════════════════════════════════════════════════
  Blockly.Blocks['craft_play_asset_sound'] = {
    init() {
      this.appendDummyInput()
        .appendField('play sound')
        .appendField(new Blockly.FieldDropdown(() => getSoundDropdownOptions()), 'SOUND');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#C83596');
      this.setTooltip('Play an SFX or Sample saved in Project Assets.');
    },
  };

  Blockly.Blocks['craft_play_sfx'] = {
    init() {
      this.appendDummyInput()
        .appendField('play SFX')
        .appendField(new Blockly.FieldDropdown(() => getSfxSlotDropdownOptions()), 'SFX');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#C83596');
      this.setTooltip('Play a built-in or custom SFX slot.');
    },
  };

  Blockly.Blocks['craft_play_tone'] = {
    init() {
      this.appendDummyInput()
        .appendField('play')
        .appendField(new Blockly.FieldDropdown(WAVE_OPTIONS), 'WAVE')
        .appendField('tone');
      this.appendValueInput('FREQ').setCheck('Number');
      this.appendDummyInput().appendField('Hz for');
      this.appendValueInput('DUR').setCheck('Number');
      this.appendDummyInput().appendField('ms');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#C83596');
      this.setTooltip('Play a custom synthesized oscillator note.');
    },
  };

  Blockly.Blocks['craft_play_note'] = {
    init() {
      this.appendDummyInput()
        .appendField('play note')
        .appendField(new Blockly.FieldDropdown(NOTE_OPTIONS), 'NOTE')
        .appendField(new Blockly.FieldDropdown(WAVE_OPTIONS), 'WAVE');
      this.appendValueInput('DUR').setCheck('Number').appendField('for');
      this.appendDummyInput().appendField('ms');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#C83596');
      this.setTooltip('Play a musical pitch (C4–C6) with the selected retro waveform.');
    },
  };

  Blockly.Blocks['craft_play_drum'] = {
    init() {
      this.appendDummyInput()
        .appendField('play drum')
        .appendField(new Blockly.FieldDropdown(DRUM_OPTIONS), 'DRUM');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#C83596');
      this.setTooltip('Trigger a synthesized retro percussion hit.');
    },
  };

  Blockly.Blocks['craft_set_volume'] = {
    init() {
      this.appendValueInput('VOL').setCheck('Number').appendField('set volume to');
      this.appendDummyInput().appendField('%');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#C83596');
      this.setTooltip('Set PULSAR 16 audio engine output volume (0–100%).');
    },
  };

  Blockly.Blocks['craft_play_music'] = {
    init() {
      this.appendDummyInput()
        .appendField('play music')
        .appendField(new Blockly.FieldDropdown(() => getMusicDropdownOptions()), 'MUSIC')
        .appendField('loop')
        .appendField(
          new Blockly.FieldDropdown([
            ['on', 'ON'],
            ['once', 'OFF'],
          ]),
          'LOOP'
        );
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#C83596');
      this.setTooltip('Play a 4-channel Music Loop composed in Sound and saved in Assets.');
    },
  };

  Blockly.Blocks['craft_stop_music'] = {
    init() {
      this.appendDummyInput().appendField('stop music');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#C83596');
      this.setTooltip('Stop the currently playing 4-channel tracker music loop.');
    },
  };

  Blockly.Blocks['craft_music_is_playing'] = {
    init() {
      this.appendDummyInput().appendField('music is playing?');
      this.setOutput(true, 'Boolean');
      this.setColour('#C83596');
      this.setTooltip('True while a tracker music asset is playing on Stage.');
    },
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. SENSING & INPUT (Cyan #0891B2)
  // ═══════════════════════════════════════════════════════════════════════════
  Blockly.Blocks['craft_key_held'] = {
    init() {
      this.appendDummyInput()
        .appendField('key')
        .appendField(new Blockly.FieldDropdown(KEY_OPTIONS), 'KEY')
        .appendField('is held?');
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip('True while the chosen key is held down.');
    },
  };

  Blockly.Blocks['craft_any_key_held'] = {
    init() {
      this.appendDummyInput().appendField('any key is held?');
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip('True while any keyboard key is pressed.');
    },
  };

  Blockly.Blocks['craft_last_key_pressed'] = {
    init() {
      this.appendDummyInput().appendField('last key pressed');
      this.setOutput(true, 'String');
      this.setColour('#0891B2');
      this.setTooltip('Returns the name of the most recent keyboard key pressed on Stage.');
    },
  };

  Blockly.Blocks['craft_actor_tag'] = {
    init() {
      this.appendDummyInput()
        .appendField('actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('group / tag');
      this.setOutput(true, 'String');
      this.setColour('#2563EB');
      this.setTooltip('Returns the group/tag assigned to an actor.');
    },
  };

  Blockly.Blocks['craft_touching_actor'] = {
    init() {
      this.appendDummyInput()
        .appendField('actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR_A')
        .appendField('touching')
        .appendField(new Blockly.FieldTextInput('enemy'), 'ACTOR_B')
        .appendField('?');
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip('True when the two actors overlap on Stage.');
    },
  };

  Blockly.Blocks['craft_touching_tag'] = {
    init() {
      this.appendDummyInput()
        .appendField('actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('touching any group')
        .appendField(new Blockly.FieldTextInput('enemy'), 'TAG')
        .appendField('?');
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip('True when the actor touches any actor with the given group/tag.');
    },
  };

  Blockly.Blocks['craft_actor_touching_name'] = {
    init() {
      this.appendDummyInput()
        .appendField('name of group')
        .appendField(new Blockly.FieldTextInput('enemy'), 'TAG')
        .appendField('touched by')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR');
      this.setOutput(true, 'String');
      this.setColour('#0891B2');
      this.setTooltip('Returns the exact actor name of the touched enemy/coin (or empty text).');
    },
  };

  Blockly.Blocks['craft_touching_edge'] = {
    init() {
      this.appendDummyInput()
        .appendField('actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('touching edge?');
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip('True when the actor touches any border of the Stage.');
    },
  };

  Blockly.Blocks['craft_touching_mouse'] = {
    init() {
      this.appendDummyInput()
        .appendField('actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('touching mouse?');
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip('True when the mouse pointer is hovering over this actor.');
    },
  };

  Blockly.Blocks['craft_touching_solid_tile'] = {
    init() {
      this.appendDummyInput()
        .appendField('actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('touching solid tile?');
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip('True when this actor overlaps any solid 16x16 wall tile on Stage.');
    },
  };

  Blockly.Blocks['craft_touching_tile_zone'] = {
    init() {
      this.appendDummyInput()
        .appendField('actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('touching')
        .appendField(
          new Blockly.FieldDropdown([
            ['Water', 'water'],
            ['Hazard', 'hazard'],
            ['Wall (Solid)', 'wall'],
            ['Platform', 'platform'],
            ['Slope ↗ (Up-Right)', 'slope_up'],
            ['Slope ↘ (Down-Right)', 'slope_down'],
            ['Walkable', 'walk'],
          ]),
          'ZONE'
        )
        .appendField('tile?');
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip(
        'True when this actor overlaps a 16x16 map cell marked with the selected collision zone.'
      );
    },
  };

  Blockly.Blocks['craft_solid_tile_at'] = {
    init() {
      this.appendValueInput('X').setCheck('Number').appendField('solid tile at x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.setInputsInline(true);
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip('True if the 16x16 tile at Stage pixel (x, y) is marked solid.');
    },
  };

  Blockly.Blocks['craft_tile_zone_at'] = {
    init() {
      this.appendValueInput('X').setCheck('Number').appendField('tile at x');
      this.appendValueInput('Y').setCheck('Number').appendField('y is');
      this.appendDummyInput().appendField(
        new Blockly.FieldDropdown([
          ['Water', 'water'],
          ['Hazard', 'hazard'],
          ['Wall (Solid)', 'wall'],
          ['Platform', 'platform'],
          ['Slope ↗ (Up-Right)', 'slope_up'],
          ['Slope ↘ (Down-Right)', 'slope_down'],
          ['Walkable', 'walk'],
        ]),
        'ZONE'
      );
      this.setInputsInline(true);
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip('True if the 16x16 map tile at Stage pixel (x, y) has the chosen collision zone.');
    },
  };

  Blockly.Blocks['craft_is_tile_solid_cell'] = {
    init() {
      this.appendValueInput('COL').setCheck('Number').appendField('tile col');
      this.appendValueInput('ROW').setCheck('Number').appendField('row is solid?');
      this.setInputsInline(true);
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip('True if tile grid cell (col, row) is marked solid.');
    },
  };

  Blockly.Blocks['craft_world_to_tile'] = {
    init() {
      this.appendValueInput('PX').setCheck('Number').appendField('pixel');
      this.appendDummyInput().appendField('to tile grid index');
      this.setInputsInline(true);
      this.setOutput(true, 'Number');
      this.setColour('#0891B2');
      this.setTooltip('Convert a Stage X or Y pixel coordinate into its 16px tile column or row.');
    },
  };

  Blockly.Blocks['craft_tilemap_size'] = {
    init() {
      this.appendDummyInput()
        .appendField('tilemap')
        .appendField(
          new Blockly.FieldDropdown([
            ['columns', 'cols'],
            ['rows', 'rows'],
          ]),
          'DIM'
        );
      this.setOutput(true, 'Number');
      this.setColour('#0891B2');
      this.setTooltip('Total number of 16px tile columns or rows on Stage.');
    },
  };

  Blockly.Blocks['craft_input_axis'] = {
    init() {
      this.appendDummyInput()
        .appendField('input axis')
        .appendField(
          new Blockly.FieldDropdown([
            ['horizontal (Left/Right)', 'horizontal'],
            ['vertical (Up/Down)', 'vertical'],
          ]),
          'AXIS'
        );
      this.setOutput(true, 'Number');
      this.setColour('#0891B2');
      this.setTooltip('Unified -1 to +1 axis combining Arrow Keys, WASD, and Gamepad 1 D-Pad/Stick.');
    },
  };

  Blockly.Blocks['craft_gamepad_connected'] = {
    init() {
      this.appendDummyInput()
        .appendField('gamepad')
        .appendField(new Blockly.FieldDropdown(GAMEPAD_INDEX_OPTIONS), 'PAD')
        .appendField('connected?');
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip('True if a USB/Bluetooth Gamepad controller is connected in that slot.');
    },
  };

  Blockly.Blocks['craft_gamepad_button'] = {
    init() {
      this.appendDummyInput()
        .appendField('gamepad')
        .appendField(new Blockly.FieldDropdown(GAMEPAD_INDEX_OPTIONS), 'PAD')
        .appendField('button')
        .appendField(new Blockly.FieldDropdown(GAMEPAD_BUTTON_OPTIONS), 'BTN')
        .appendField('held?');
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip('True while the selected Gamepad button or D-Pad direction is held.');
    },
  };

  Blockly.Blocks['craft_gamepad_axis'] = {
    init() {
      this.appendDummyInput()
        .appendField('gamepad')
        .appendField(new Blockly.FieldDropdown(GAMEPAD_INDEX_OPTIONS), 'PAD')
        .appendField(new Blockly.FieldDropdown(GAMEPAD_AXIS_OPTIONS), 'AXIS');
      this.setOutput(true, 'Number');
      this.setColour('#0891B2');
      this.setTooltip('Read analog thumbstick position from -1.0 to +1.0 (with deadzone).');
    },
  };

  Blockly.Blocks['craft_actor_exists'] = {
    init() {
      this.appendDummyInput()
        .appendField('actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('exists?');
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip('True if the named actor currently exists on Stage.');
    },
  };

  Blockly.Blocks['craft_actor_count'] = {
    init() {
      this.appendDummyInput()
        .appendField('count actors with group')
        .appendField(new Blockly.FieldTextInput(''), 'TAG');
      this.setOutput(true, 'Number');
      this.setColour('#0891B2');
      this.setTooltip('Count all actors (leave blank) or actors matching a group/tag.');
    },
  };

  Blockly.Blocks['craft_distance_actors'] = {
    init() {
      this.appendDummyInput()
        .appendField('distance from')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR_A')
        .appendField('to')
        .appendField(new Blockly.FieldTextInput('enemy'), 'ACTOR_B');
      this.setOutput(true, 'Number');
      this.setColour('#0891B2');
      this.setTooltip('Pixel distance between the centers of two actors.');
    },
  };

  Blockly.Blocks['craft_distance_point'] = {
    init() {
      this.appendDummyInput()
        .appendField('distance from')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('to');
      this.appendValueInput('X').setCheck('Number').appendField('x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.setInputsInline(true);
      this.setOutput(true, 'Number');
      this.setColour('#0891B2');
      this.setTooltip('Pixel distance from an actor to coordinates (x, y).');
    },
  };

  Blockly.Blocks['craft_mouse_x'] = {
    init() {
      this.appendDummyInput().appendField('mouse X');
      this.setOutput(true, 'Number');
      this.setColour('#0891B2');
      this.setTooltip('Current mouse X coordinate on Stage.');
    },
  };

  Blockly.Blocks['craft_mouse_y'] = {
    init() {
      this.appendDummyInput().appendField('mouse Y');
      this.setOutput(true, 'Number');
      this.setColour('#0891B2');
      this.setTooltip('Current mouse Y coordinate on Stage.');
    },
  };

  Blockly.Blocks['craft_mouse_down'] = {
    init() {
      this.appendDummyInput().appendField('mouse is down?');
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip('True while mouse button is pressed on Stage.');
    },
  };

  Blockly.Blocks['craft_timer'] = {
    init() {
      this.appendDummyInput().appendField('timer (sec)');
      this.setOutput(true, 'Number');
      this.setColour('#0891B2');
      this.setTooltip('Elapsed seconds since Stage started or timer was reset.');
    },
  };

  Blockly.Blocks['craft_reset_timer'] = {
    init() {
      this.appendDummyInput().appendField('reset timer');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0891B2');
      this.setTooltip('Reset the Stage timer back to 0 seconds.');
    },
  };

  Blockly.Blocks['craft_frame_count'] = {
    init() {
      this.appendDummyInput().appendField('frame count');
      this.setOutput(true, 'Number');
      this.setColour('#0891B2');
      this.setTooltip('Number of 60 Hz frames elapsed since Stage started.');
    },
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. CONTROL & TIMERS (Orange #EA580C)
  // ═══════════════════════════════════════════════════════════════════════════
  Blockly.Blocks['craft_every_n_frames'] = {
    init() {
      this.appendValueInput('N').setCheck('Number').appendField('every');
      this.appendDummyInput().appendField('frames');
      this.appendStatementInput('DO').appendField('do');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#EA580C');
      this.setTooltip('Run inner blocks once every N frames (60 frames = 1 second).');
    },
  };

  Blockly.Blocks['craft_every_n_seconds'] = {
    init() {
      this.appendValueInput('SEC').setCheck('Number').appendField('every');
      this.appendDummyInput().appendField('seconds');
      this.appendStatementInput('DO').appendField('do');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#EA580C');
      this.setTooltip('Run inner blocks repeatedly once every N seconds (inside every frame).');
    },
  };

  Blockly.Blocks['craft_after_seconds'] = {
    init() {
      this.appendValueInput('SEC').setCheck('Number').appendField('after');
      this.appendDummyInput().appendField('seconds');
      this.appendStatementInput('DO').appendField('do');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#EA580C');
      this.setTooltip('Schedule the inner blocks to run after a delay without freezing Stage.');
    },
  };

  Blockly.Blocks['craft_stop_script'] = {
    init() {
      this.appendDummyInput().appendField('stop this script');
      this.setPreviousStatement(true, null);
      this.setColour('#EA580C');
      this.setTooltip('Stop executing the rest of the current block chain.');
    },
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 8. EXTRA MATH & LIST HELPERS
  // ═══════════════════════════════════════════════════════════════════════════
  Blockly.Blocks['craft_lerp'] = {
    init() {
      this.appendValueInput('A').setCheck('Number').appendField('lerp from');
      this.appendValueInput('B').setCheck('Number').appendField('to');
      this.appendValueInput('T').setCheck('Number').appendField('by');
      this.setInputsInline(true);
      this.setOutput(true, 'Number');
      this.setColour('#0D9488');
      this.setTooltip('Smoothly blend between A and B by factor T (0.0 to 1.0).');
    },
  };

  Blockly.Blocks['craft_atan2'] = {
    init() {
      this.appendValueInput('X1').setCheck('Number').appendField('angle from x1');
      this.appendValueInput('Y1').setCheck('Number').appendField('y1');
      this.appendValueInput('X2').setCheck('Number').appendField('to x2');
      this.appendValueInput('Y2').setCheck('Number').appendField('y2');
      this.setInputsInline(true);
      this.setOutput(true, 'Number');
      this.setColour('#0D9488');
      this.setTooltip('Angle in degrees from point (x1, y1) to (x2, y2).');
    },
  };

  Blockly.Blocks['craft_list_push'] = {
    init() {
      this.appendValueInput('ITEM').appendField('add');
      this.appendValueInput('LIST').setCheck('Array').appendField('to list');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#6366F1');
      this.setTooltip('Append an item to the end of a list.');
    },
  };

  Blockly.Blocks['craft_text_contains'] = {
    init() {
      this.appendValueInput('TEXT').setCheck('String').appendField('text');
      this.appendValueInput('FIND').setCheck('String').appendField('contains');
      this.appendDummyInput().appendField('?');
      this.setInputsInline(true);
      this.setOutput(true, 'Boolean');
      this.setColour('#475569');
      this.setTooltip('True if the text contains the given substring.');
    },
  };

  Blockly.Blocks['craft_text_replace'] = {
    init() {
      this.appendValueInput('FIND').setCheck('String').appendField('replace');
      this.appendValueInput('REPLACE').setCheck('String').appendField('with');
      this.appendValueInput('TEXT').setCheck('String').appendField('in');
      this.setInputsInline(true);
      this.setOutput(true, 'String');
      this.setColour('#475569');
      this.setTooltip('Replace every occurrence of a word or pattern inside text.');
    },
  };

  Blockly.Blocks['craft_text_split'] = {
    init() {
      this.appendValueInput('TEXT').setCheck('String').appendField('split text');
      this.appendValueInput('SEP').setCheck('String').appendField('by');
      this.appendDummyInput().appendField('to list');
      this.setInputsInline(true);
      this.setOutput(true, 'Array');
      this.setColour('#475569');
      this.setTooltip('Split text (e.g. comma-separated or lines) into a list.');
    },
  };

  Blockly.Blocks['craft_list_join'] = {
    init() {
      this.appendValueInput('LIST').setCheck('Array').appendField('join list');
      this.appendValueInput('SEP').setCheck('String').appendField('with');
      this.appendDummyInput().appendField('to text');
      this.setInputsInline(true);
      this.setOutput(true, 'String');
      this.setColour('#6366F1');
      this.setTooltip('Join all items of a list into one text string.');
    },
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 9. SPRITE ANIMATIONS (Blue #2563EB)
  // ═══════════════════════════════════════════════════════════════════════════
  Blockly.Blocks['craft_actor_play_state'] = {
    init() {
      this.appendDummyInput()
        .appendField('play state')
        .appendField(new Blockly.FieldDropdown(() => getAnimStateDropdownOptions()), 'STATE')
        .appendField('on actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField(
          new Blockly.FieldDropdown([
            ['if changed', 'IF_CHANGED'],
            ['restart', 'RESTART'],
          ]),
          'MODE'
        );
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip(
        'Switch actor to a named Paint animation state (Idle, Walk, Attack, Hit, Death, etc.) using its configured FPS & Loop.'
      );
    },
  };

  Blockly.Blocks['craft_actor_play_state_expr'] = {
    init() {
      this.appendValueInput('STATE')
        .setCheck('String')
        .appendField('play state name');
      this.appendDummyInput()
        .appendField('on actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField(
          new Blockly.FieldDropdown([
            ['if changed', 'IF_CHANGED'],
            ['restart', 'RESTART'],
          ]),
          'MODE'
        );
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Play any custom animation state by name (text value or variable).');
    },
  };

  Blockly.Blocks['craft_actor_play_anim'] = {
    init() {
      this.appendDummyInput()
        .appendField('play animation on actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR');
      this.appendValueInput('FPS').setCheck('Number').appendField('at');
      this.appendDummyInput()
        .appendField('fps loop')
        .appendField(
          new Blockly.FieldDropdown([
            ['ON', 'ON'],
            ['OFF', 'OFF'],
          ]),
          'LOOP'
        );
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Play multi-frame sprite animation created in Paint.');
    },
  };

  Blockly.Blocks['craft_actor_stop_anim'] = {
    init() {
      this.appendDummyInput()
        .appendField('stop animation on actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Pause sprite frame playback on an actor.');
    },
  };

  Blockly.Blocks['craft_actor_set_frame'] = {
    init() {
      this.appendValueInput('FRAME')
        .setCheck('Number')
        .appendField('set actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('frame to');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Jump directly to a specific animation frame (1 = first frame).');
    },
  };

  Blockly.Blocks['craft_actor_next_frame'] = {
    init() {
      this.appendDummyInput()
        .appendField('next frame on actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Advance an actor sprite by one animation frame (loops at end).');
    },
  };

  Blockly.Blocks['craft_actor_frame'] = {
    init() {
      this.appendDummyInput()
        .appendField('actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('current frame');
      this.setOutput(true, 'Number');
      this.setColour('#2563EB');
      this.setTooltip('Current 1-based animation frame number of the actor.');
    },
  };

  Blockly.Blocks['craft_actor_frame_count'] = {
    init() {
      this.appendDummyInput()
        .appendField('actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('frame count');
      this.setOutput(true, 'Number');
      this.setColour('#2563EB');
      this.setTooltip('Total number of animation frames in the actor sprite.');
    },
  };

  Blockly.Blocks['craft_actor_is_animating'] = {
    init() {
      this.appendDummyInput()
        .appendField('actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('animation playing?');
      this.setOutput(true, 'Boolean');
      this.setColour('#2563EB');
      this.setTooltip('True while sprite frame animation playback is running on this actor.');
    },
  };

  Blockly.Blocks['craft_actor_anim_state'] = {
    init() {
      this.appendDummyInput()
        .appendField('actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('anim state');
      this.setOutput(true, 'String');
      this.setColour('#2563EB');
      this.setTooltip('Current active animation state name (e.g. idle, walk, attack, death).');
    },
  };

  Blockly.Blocks['craft_actor_anim_finished'] = {
    init() {
      this.appendDummyInput()
        .appendField('actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('anim finished?');
      this.setOutput(true, 'Boolean');
      this.setColour('#2563EB');
      this.setTooltip(
        'True once a non-looping animation state (like Attack, Hit, or Death) reaches its final frame.'
      );
    },
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 10. PARTICLE EMITTERS & PRESETS (Coral #C2410C)
  // ═══════════════════════════════════════════════════════════════════════════
  Blockly.Blocks['craft_particle_burst_preset'] = {
    init() {
      this.appendDummyInput()
        .appendField('burst')
        .appendField(new Blockly.FieldDropdown(PARTICLE_STYLE_OPTIONS), 'STYLE');
      this.appendValueInput('COUNT').setCheck('Number').appendField('count');
      this.appendValueInput('X').setCheck('Number').appendField('at x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendDummyInput()
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#C2410C');
      this.setTooltip('Emit a styled particle burst (sparks, fire, stars, confetti, smoke, bubbles).');
    },
  };

  Blockly.Blocks['craft_emitter_start'] = {
    init() {
      this.appendDummyInput()
        .appendField('start emitter')
        .appendField(new Blockly.FieldTextInput('fx1'), 'NAME')
        .appendField('style')
        .appendField(new Blockly.FieldDropdown(PARTICLE_STYLE_OPTIONS), 'STYLE');
      this.appendValueInput('X').setCheck('Number').appendField('at x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendValueInput('RATE').setCheck('Number').appendField('rate');
      this.appendDummyInput()
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#C2410C');
      this.setTooltip('Create a continuous particle emitter (fire, snow, rain, thruster sparks, etc.).');
    },
  };

  Blockly.Blocks['craft_emitter_attach'] = {
    init() {
      this.appendDummyInput()
        .appendField('attach emitter')
        .appendField(new Blockly.FieldTextInput('fx1'), 'NAME')
        .appendField('to actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR');
      this.appendValueInput('DX').setCheck('Number').appendField('dx');
      this.appendValueInput('DY').setCheck('Number').appendField('dy');
      this.appendDummyInput()
        .appendField('rotate')
        .appendField(
          new Blockly.FieldDropdown([
            ['ON', 'ON'],
            ['OFF', 'OFF'],
          ]),
          'FOLLOW_ROT'
        );
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#C2410C');
      this.setTooltip(
        'Bind emitter to an actor with local offset (dx, dy); when rotate=ON it spins with the actor (e.g. rocket nozzle exhaust).'
      );
    },
  };

  Blockly.Blocks['craft_particle_burst_actor'] = {
    init() {
      this.appendDummyInput()
        .appendField('burst')
        .appendField(new Blockly.FieldDropdown(PARTICLE_STYLE_OPTIONS), 'STYLE');
      this.appendValueInput('COUNT').setCheck('Number').appendField('count');
      this.appendDummyInput()
        .appendField('on actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR');
      this.appendValueInput('DX').setCheck('Number').appendField('dx');
      this.appendValueInput('DY').setCheck('Number').appendField('dy');
      this.appendDummyInput()
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#C2410C');
      this.setTooltip('Emit particles at a rotated local offset relative to a moving/rotating actor.');
    },
  };

  Blockly.Blocks['craft_emitter_set_rate'] = {
    init() {
      this.appendDummyInput()
        .appendField('set emitter')
        .appendField(new Blockly.FieldTextInput('fx1'), 'NAME');
      this.appendValueInput('RATE').setCheck('Number').appendField('rate to');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#C2410C');
      this.setTooltip('Change particle emission rate on an active emitter (e.g. engine throttle).');
    },
  };

  Blockly.Blocks['craft_emitter_move'] = {
    init() {
      this.appendDummyInput()
        .appendField('move emitter')
        .appendField(new Blockly.FieldTextInput('fx1'), 'NAME')
        .appendField('to');
      this.appendValueInput('X').setCheck('Number').appendField('x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#C2410C');
      this.setTooltip('Move a particle emitter to new coordinates on Stage.');
    },
  };

  Blockly.Blocks['craft_emitter_stop'] = {
    init() {
      this.appendDummyInput()
        .appendField('stop emitter')
        .appendField(new Blockly.FieldTextInput('fx1'), 'NAME');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#C2410C');
      this.setTooltip('Stop and remove a named particle emitter.');
    },
  };

  Blockly.Blocks['craft_particles_clear'] = {
    init() {
      this.appendDummyInput().appendField('clear all particles & emitters');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#C2410C');
      this.setTooltip('Remove all active particles and emitters from Stage.');
    },
  };

  // ── Action-Game Power Blocks: Per-Actor Data, Custom Hitbox, Tag Lists, Raycast, Rumble ──
  Blockly.Blocks['craft_actor_set_data'] = {
    init() {
      this.appendValueInput('ACTOR').setCheck('String').appendField('set actor');
      this.appendValueInput('KEY').setCheck('String').appendField('data');
      this.appendValueInput('VAL').appendField('=');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Store a custom property (e.g. hp, state, cooldown) on an actor or clone.');
    },
  };

  Blockly.Blocks['craft_actor_change_data'] = {
    init() {
      this.appendValueInput('ACTOR').setCheck('String').appendField('change actor');
      this.appendValueInput('KEY').setCheck('String').appendField('data');
      this.appendValueInput('DELTA').setCheck('Number').appendField('by');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Add or subtract a number on an actor custom property (e.g. hp by -1).');
    },
  };

  Blockly.Blocks['craft_actor_get_data'] = {
    init() {
      this.appendValueInput('ACTOR').setCheck('String').appendField('actor');
      this.appendValueInput('KEY').setCheck('String').appendField('data');
      this.setInputsInline(true);
      this.setOutput(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Read a custom property from an actor or clone.');
    },
  };

  Blockly.Blocks['craft_set_actor_hitbox'] = {
    init() {
      this.appendDummyInput()
        .appendField('set hitbox of')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR');
      this.appendValueInput('W').setCheck('Number').appendField('w');
      this.appendValueInput('H').setCheck('Number').appendField('h');
      this.appendValueInput('OX').setCheck('Number').appendField('offX');
      this.appendValueInput('OY').setCheck('Number').appendField('offY');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Decouple collision hitbox width, height, and pixel offset from render size.');
    },
  };

  Blockly.Blocks['craft_clear_actor_hitbox'] = {
    init() {
      this.appendDummyInput()
        .appendField('reset hitbox of')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Reset an actor hitbox back to its default sprite size.');
    },
  };

  Blockly.Blocks['craft_list_actors_tag'] = {
    init() {
      this.appendDummyInput()
        .appendField('all actors with tag')
        .appendField(new Blockly.FieldTextInput('enemy'), 'TAG');
      this.setOutput(true, 'Array');
      this.setColour('#0891B2');
      this.setTooltip('Returns a list of active actor names matching the tag (great with "for each item").');
    },
  };

  Blockly.Blocks['craft_raycast_tile_dist'] = {
    init() {
      this.appendValueInput('X').setCheck('Number').appendField('laser dist from x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendValueInput('ANGLE').setCheck('Number').appendField('angle°');
      this.appendValueInput('MAX').setCheck('Number').appendField('max');
      this.setInputsInline(true);
      this.setOutput(true, 'Number');
      this.setColour('#0891B2');
      this.setTooltip('Cast a beam from (x, y) along angle° and return distance in pixels to the first solid tile.');
    },
  };

  Blockly.Blocks['craft_raycast_actor_hit'] = {
    init() {
      this.appendValueInput('X').setCheck('Number').appendField('laser hit from x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendValueInput('ANGLE').setCheck('Number').appendField('angle°');
      this.appendValueInput('MAX').setCheck('Number').appendField('max');
      this.appendDummyInput()
        .appendField('tag')
        .appendField(new Blockly.FieldTextInput('enemy'), 'TAG');
      this.setInputsInline(true);
      this.setOutput(true, 'String');
      this.setColour('#0891B2');
      this.setTooltip('Cast a beam stopped by solid walls and return the first matching actor name (or empty).');
    },
  };

  Blockly.Blocks['craft_gamepad_set_deadzone'] = {
    init() {
      this.appendValueInput('DZ').setCheck('Number').appendField('set gamepad deadzone');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0891B2');
      this.setTooltip('Adjust analog stick deadzone (0.02 to 0.60, default 0.15).');
    },
  };

  Blockly.Blocks['craft_gamepad_rumble'] = {
    init() {
      this.appendDummyInput()
        .appendField('rumble gamepad')
        .appendField(new Blockly.FieldDropdown(GAMEPAD_INDEX_OPTIONS), 'PAD');
      this.appendValueInput('STR').setCheck('Number').appendField('strength');
      this.appendValueInput('MS').setCheck('Number').appendField('ms');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0891B2');
      this.setTooltip('Vibrate a supported USB/Bluetooth controller (strength 0.0 to 1.0).');
    },
  };
}
