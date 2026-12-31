import * as Blockly from 'blockly';
import {
  ACTOR_PROP_OPTIONS,
  COLOR_OPTIONS,
  GAMEPAD_BUTTON_OPTIONS,
  GAMEPAD_INDEX_OPTIONS,
  KEY_OPTIONS,
  TRANSITION_OPTIONS,
  getBackdropDropdownOptions,
  getSceneDropdownOptions,
  getScriptDropdownOptions,
  getSpriteDropdownOptions,
  getTileDropdownOptions,
} from './catalogState';

export function registerCoreBlocks(): void {
  // ═══════════════════════════════════════════════════════════════════════════
  // 1. EVENTS (Gold #D9820B)
  // ═══════════════════════════════════════════════════════════════════════════
  Blockly.Blocks['craft_event_start'] = {
    init() {
      this.appendDummyInput().appendField('when Stage starts');
      this.setNextStatement(true, null);
      this.setColour('#D9820B');
      this.setTooltip('Runs once when Stage starts or resets.');
    },
  };

  Blockly.Blocks['craft_event_tick'] = {
    init() {
      this.appendDummyInput().appendField('every frame (60 Hz)');
      this.setNextStatement(true, null);
      this.setColour('#D9820B');
      this.setTooltip('Runs 60 times per second while Stage is playing.');
    },
  };

  Blockly.Blocks['craft_event_key'] = {
    init() {
      this.appendDummyInput()
        .appendField('when key')
        .appendField(new Blockly.FieldDropdown(KEY_OPTIONS), 'KEY')
        .appendField('pressed');
      this.setNextStatement(true, null);
      this.setColour('#D9820B');
      this.setTooltip('Runs once whenever the chosen key is pressed down.');
    },
  };

  Blockly.Blocks['craft_event_key_up'] = {
    init() {
      this.appendDummyInput()
        .appendField('when key')
        .appendField(new Blockly.FieldDropdown(KEY_OPTIONS), 'KEY')
        .appendField('released');
      this.setNextStatement(true, null);
      this.setColour('#D9820B');
      this.setTooltip('Runs once whenever the chosen key is released.');
    },
  };

  Blockly.Blocks['craft_event_click'] = {
    init() {
      this.appendDummyInput().appendField('when Stage clicked');
      this.setNextStatement(true, null);
      this.setColour('#D9820B');
      this.setTooltip('Runs whenever the user clicks anywhere on Stage.');
    },
  };

  Blockly.Blocks['craft_event_actor_clicked'] = {
    init() {
      this.appendDummyInput()
        .appendField('when actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('clicked');
      this.setNextStatement(true, null);
      this.setColour('#D9820B');
      this.setTooltip('Runs whenever the user clicks directly on this actor.');
    },
  };

  Blockly.Blocks['craft_event_broadcast'] = {
    init() {
      this.appendDummyInput()
        .appendField('when I receive')
        .appendField(new Blockly.FieldTextInput('game_over'), 'MSG');
      this.setNextStatement(true, null);
      this.setColour('#D9820B');
      this.setTooltip('Runs whenever another script broadcasts this message.');
    },
  };

  Blockly.Blocks['craft_broadcast'] = {
    init() {
      this.appendDummyInput()
        .appendField('broadcast')
        .appendField(new Blockly.FieldTextInput('game_over'), 'MSG');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#D9820B');
      this.setTooltip('Send a message to trigger all matching "when I receive" blocks.');
    },
  };

  Blockly.Blocks['craft_import_script'] = {
    init() {
      this.appendDummyInput()
        .appendField('import script')
        .appendField(new Blockly.FieldDropdown(getScriptDropdownOptions), 'SCRIPT');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0E7490');
      this.setTooltip(
        'Attach a reusable + Script tab (e.g. Controls, Enemies, HUD) to this scene. Imported modules run only in scenes that import them.'
      );
    },
  };

  Blockly.Blocks['craft_event_scene_enter'] = {
    init() {
      this.appendDummyInput().appendField('when this scene enters');
      this.setNextStatement(true, null);
      this.setColour('#D9820B');
      this.setTooltip('Runs whenever the game switches into this scene.');
    },
  };

  Blockly.Blocks['craft_event_scene_named_enter'] = {
    init() {
      this.appendDummyInput()
        .appendField('when scene')
        .appendField(new Blockly.FieldDropdown(() => getSceneDropdownOptions()), 'SCENE')
        .appendField('starts');
      this.setNextStatement(true, null);
      this.setColour('#D9820B');
      this.setTooltip('Runs whenever the selected scene becomes active.');
    },
  };

  Blockly.Blocks['craft_event_scene_exit'] = {
    init() {
      this.appendDummyInput().appendField('when leaving this scene');
      this.setNextStatement(true, null);
      this.setColour('#D9820B');
      this.setTooltip('Runs right before switching away to another scene.');
    },
  };

  Blockly.Blocks['craft_event_gamepad'] = {
    init() {
      this.appendDummyInput()
        .appendField('when')
        .appendField(new Blockly.FieldDropdown(GAMEPAD_INDEX_OPTIONS), 'PAD')
        .appendField('button')
        .appendField(new Blockly.FieldDropdown(GAMEPAD_BUTTON_OPTIONS), 'BTN')
        .appendField('pressed');
      this.setNextStatement(true, null);
      this.setColour('#D9820B');
      this.setTooltip('Runs once whenever a Joypad / Gamepad button is pressed.');
    },
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. ACTORS & LOOKS (Blue #2563EB)
  // ═══════════════════════════════════════════════════════════════════════════
  Blockly.Blocks['craft_spawn_actor'] = {
    init() {
      this.appendDummyInput()
        .appendField('spawn actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('sprite')
        .appendField(new Blockly.FieldDropdown(() => getSpriteDropdownOptions()), 'SPRITE');
      this.appendValueInput('X').setCheck('Number').appendField('at x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendValueInput('SIZE').setCheck('Number').appendField('size');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Create or replace a named sprite actor on Stage using a Project Sprite.');
    },
  };

  Blockly.Blocks['craft_clone_actor'] = {
    init() {
      this.appendDummyInput()
        .appendField('clone actor')
        .appendField(new Blockly.FieldTextInput('enemy'), 'SOURCE')
        .appendField('as');
      this.appendValueInput('TARGET');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Duplicate an existing actor (sprite, size, tag, and properties) under a new name.');
    },
  };

  Blockly.Blocks['craft_set_actor_sprite'] = {
    init() {
      this.appendDummyInput()
        .appendField('set actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('sprite to')
        .appendField(new Blockly.FieldDropdown(() => getSpriteDropdownOptions()), 'SPRITE');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Swap the sprite costume of an actor (great for animations).');
    },
  };

  Blockly.Blocks['craft_set_actor_visible'] = {
    init() {
      this.appendDummyInput()
        .appendField(
          new Blockly.FieldDropdown([
            ['show', 'SHOW'],
            ['hide', 'HIDE'],
          ]),
          'MODE'
        )
        .appendField('actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Show or hide a named actor on Stage.');
    },
  };

  Blockly.Blocks['craft_set_actor_size'] = {
    init() {
      this.appendValueInput('SIZE')
        .setCheck('Number')
        .appendField('set actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('size to');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Set the display size (px) of an actor.');
    },
  };

  Blockly.Blocks['craft_change_actor_size'] = {
    init() {
      this.appendValueInput('DELTA')
        .setCheck('Number')
        .appendField('change actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('size by');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Grow or shrink an actor by a pixel delta.');
    },
  };

  Blockly.Blocks['craft_set_actor_opacity'] = {
    init() {
      this.appendValueInput('OPACITY')
        .setCheck('Number')
        .appendField('set actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('opacity to');
      this.appendDummyInput().appendField('%');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Set actor transparency (0% invisible to 100% solid).');
    },
  };

  Blockly.Blocks['craft_set_actor_flip'] = {
    init() {
      this.appendDummyInput()
        .appendField('flip actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField(
          new Blockly.FieldDropdown([
            ['horizontal', 'x'],
            ['vertical', 'y'],
          ]),
          'AXIS'
        )
        .appendField(
          new Blockly.FieldDropdown([
            ['ON', 'ON'],
            ['OFF', 'OFF'],
          ]),
          'STATE'
        );
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Mirror an actor horizontally (left/right) or vertically.');
    },
  };

  Blockly.Blocks['craft_set_actor_angle'] = {
    init() {
      this.appendValueInput('ANGLE')
        .setCheck('Number')
        .appendField('point actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('direction');
      this.appendDummyInput().appendField('°');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Rotate an actor to an absolute angle in degrees (0° = right).');
    },
  };

  Blockly.Blocks['craft_turn_actor'] = {
    init() {
      this.appendValueInput('DEG')
        .setCheck('Number')
        .appendField('turn actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('by');
      this.appendDummyInput().appendField('°');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Rotate an actor clockwise (positive) or counter-clockwise (negative).');
    },
  };

  Blockly.Blocks['craft_point_towards'] = {
    init() {
      this.appendDummyInput()
        .appendField('point actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('towards')
        .appendField(new Blockly.FieldTextInput('mouse'), 'TARGET');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Aim an actor towards "mouse" or another actor name.');
    },
  };

  Blockly.Blocks['craft_actor_say'] = {
    init() {
      this.appendDummyInput()
        .appendField('actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('say');
      this.appendValueInput('TEXT');
      this.appendValueInput('SEC').setCheck('Number').appendField('for');
      this.appendDummyInput().appendField('sec');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Show a Scratch-style speech bubble above the actor.');
    },
  };

  Blockly.Blocks['craft_actor_clear_say'] = {
    init() {
      this.appendDummyInput()
        .appendField('clear speech on actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Hide the speech bubble on an actor.');
    },
  };

  Blockly.Blocks['craft_actor_layer'] = {
    init() {
      this.appendDummyInput()
        .appendField('move actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('to')
        .appendField(
          new Blockly.FieldDropdown([
            ['front layer', 'front'],
            ['back layer', 'back'],
          ]),
          'ORDER'
        );
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Bring an actor in front of or behind other actors.');
    },
  };

  Blockly.Blocks['craft_actor_set_tag'] = {
    init() {
      this.appendDummyInput()
        .appendField('set actor')
        .appendField(new Blockly.FieldTextInput('enemy'), 'ACTOR')
        .appendField('group / tag to')
        .appendField(new Blockly.FieldTextInput('enemy'), 'TAG');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Assign a group tag (e.g. enemy, coin, bullet) for group collision checks.');
    },
  };

  Blockly.Blocks['craft_actor_scale_xy'] = {
    init() {
      this.appendDummyInput()
        .appendField('set actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('scale');
      this.appendValueInput('SX').setCheck('Number').appendField('sx');
      this.appendValueInput('SY').setCheck('Number').appendField('sy');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Stretch or squash an actor independently on X and Y (1 = normal size).');
    },
  };

  Blockly.Blocks['craft_actor_flash'] = {
    init() {
      this.appendDummyInput()
        .appendField('flash actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.appendValueInput('SEC').setCheck('Number').appendField('for');
      this.appendDummyInput().appendField('sec');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Briefly tint/flash an actor with a highlight color (great for hit feedback).');
    },
  };

  Blockly.Blocks['craft_actor_tint'] = {
    init() {
      this.appendDummyInput()
        .appendField('tint actor')
        .appendField(new Blockly.FieldTextInput('enemy'), 'ACTOR')
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.appendValueInput('STRENGTH').setCheck('Number').appendField('strength');
      this.appendDummyInput().appendField('%');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Persistently tint opaque pixels of an actor (great for enemy variants or boss phases).');
    },
  };

  Blockly.Blocks['craft_actor_clear_tint'] = {
    init() {
      this.appendDummyInput()
        .appendField('clear tint on actor')
        .appendField(new Blockly.FieldTextInput('enemy'), 'ACTOR');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Restore an actor back to its original sprite palette colors.');
    },
  };

  Blockly.Blocks['craft_actor_afterimage'] = {
    init() {
      this.appendDummyInput()
        .appendField('afterimage trail')
        .appendField(
          new Blockly.FieldDropdown([
            ['ON', 'ON'],
            ['OFF', 'OFF'],
          ]),
          'STATE'
        )
        .appendField('on actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.appendValueInput('FADE').setCheck('Number').appendField('fade');
      this.appendDummyInput().appendField('sec');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Leave fading ghost copies behind a moving actor (great for gyro wheel, dash, or speed boosts).');
    },
  };

  Blockly.Blocks['craft_attach_actor'] = {
    init() {
      this.appendDummyInput()
        .appendField('attach actor')
        .appendField(new Blockly.FieldTextInput('thruster'), 'CHILD')
        .appendField('to')
        .appendField(new Blockly.FieldTextInput('player'), 'PARENT');
      this.appendValueInput('DX').setCheck('Number').appendField('dx');
      this.appendValueInput('DY').setCheck('Number').appendField('dy');
      this.appendDummyInput()
        .appendField('rotate')
        .appendField(
          new Blockly.FieldDropdown([
            ['ON', 'ON'],
            ['OFF', 'OFF'],
          ]),
          'ROT'
        );
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip(
        'Bind a child actor (e.g. shield, turret, flame) to travel and rotate with a parent actor.'
      );
    },
  };

  Blockly.Blocks['craft_detach_actor'] = {
    init() {
      this.appendDummyInput()
        .appendField('detach actor')
        .appendField(new Blockly.FieldTextInput('thruster'), 'CHILD')
        .appendField('from parent');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Release an attached actor so it moves independently again.');
    },
  };

  Blockly.Blocks['craft_remove_actor'] = {
    init() {
      this.appendDummyInput()
        .appendField('remove actor')
        .appendField(new Blockly.FieldTextInput('enemy'), 'ACTOR');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Remove a named actor from Stage.');
    },
  };

  Blockly.Blocks['craft_remove_actor_expr'] = {
    init() {
      this.appendValueInput('ACTOR').setCheck('String').appendField('remove actor');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Remove an actor from Stage by name expression (e.g. touched coin name).');
    },
  };

  Blockly.Blocks['craft_clear_actors'] = {
    init() {
      this.appendDummyInput().appendField('remove all actors');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Clear every actor from Stage.');
    },
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. MOTION & PHYSICS (Sky Blue #0284C7)
  // ═══════════════════════════════════════════════════════════════════════════
  Blockly.Blocks['craft_set_actor_pos'] = {
    init() {
      this.appendDummyInput()
        .appendField('set actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('to');
      this.appendValueInput('X').setCheck('Number').appendField('x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Teleport an actor immediately to (x, y) on Stage.');
    },
  };

  Blockly.Blocks['craft_set_actor_xy'] = {
    init() {
      this.appendDummyInput()
        .appendField('set actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField(
          new Blockly.FieldDropdown([
            ['x', 'x'],
            ['y', 'y'],
          ]),
          'AXIS'
        )
        .appendField('to');
      this.appendValueInput('VAL').setCheck('Number');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Set only the X or Y coordinate of an actor.');
    },
  };

  Blockly.Blocks['craft_move_actor'] = {
    init() {
      this.appendDummyInput()
        .appendField('move actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('by');
      this.appendValueInput('DX').setCheck('Number').appendField('dx');
      this.appendValueInput('DY').setCheck('Number').appendField('dy');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Shift an actor position by (dx, dy) pixels.');
    },
  };

  Blockly.Blocks['craft_move_steps'] = {
    init() {
      this.appendValueInput('STEPS')
        .setCheck('Number')
        .appendField('move actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('forward');
      this.appendDummyInput().appendField('steps');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Move an actor forward along its current facing angle.');
    },
  };

  Blockly.Blocks['craft_glide_actor'] = {
    init() {
      this.appendDummyInput()
        .appendField('glide actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('to');
      this.appendValueInput('X').setCheck('Number').appendField('x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendValueInput('SEC').setCheck('Number').appendField('in');
      this.appendDummyInput().appendField('sec');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Smoothly animate an actor to (x, y) over the given duration.');
    },
  };

  Blockly.Blocks['craft_go_to_target'] = {
    init() {
      this.appendDummyInput()
        .appendField('go actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('to')
        .appendField(
          new Blockly.FieldDropdown([
            ['random position', 'random'],
            ['Stage center', 'center'],
            ['mouse pointer', 'mouse'],
          ]),
          'TARGET'
        );
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Snap an actor to a random point, Stage center, or the mouse.');
    },
  };

  Blockly.Blocks['craft_set_actor_vel'] = {
    init() {
      this.appendDummyInput()
        .appendField('set actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('velocity');
      this.appendValueInput('VX').setCheck('Number').appendField('vx');
      this.appendValueInput('VY').setCheck('Number').appendField('vy');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Set continuous per-frame velocity for an actor.');
    },
  };

  Blockly.Blocks['craft_change_actor_vel'] = {
    init() {
      this.appendDummyInput()
        .appendField('change actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('velocity');
      this.appendValueInput('DVX').setCheck('Number').appendField('dvx');
      this.appendValueInput('DVY').setCheck('Number').appendField('dvy');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Add acceleration or impulse to an actor velocity.');
    },
  };

  Blockly.Blocks['craft_set_actor_friction'] = {
    init() {
      this.appendValueInput('FRICTION')
        .setCheck('Number')
        .appendField('set actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('friction');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Slow down actor velocity each frame (0 = slippery, 0.1 = smooth drag).');
    },
  };

  Blockly.Blocks['craft_set_actor_gravity'] = {
    init() {
      this.appendValueInput('GRAVITY')
        .setCheck('Number')
        .appendField('set actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('gravity');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Apply downward gravity per frame to an actor (0 = floating).');
    },
  };

  Blockly.Blocks['craft_set_actor_gravity_xy'] = {
    init() {
      this.appendDummyInput()
        .appendField('set actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('gravity');
      this.appendValueInput('GX').setCheck('Number').appendField('gx');
      this.appendValueInput('GY').setCheck('Number').appendField('gy');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Apply directional X/Y gravity or wind force to a specific actor.');
    },
  };

  Blockly.Blocks['craft_set_world_gravity'] = {
    init() {
      this.appendDummyInput().appendField('set world gravity');
      this.appendValueInput('GX').setCheck('Number').appendField('gx');
      this.appendValueInput('GY').setCheck('Number').appendField('gy');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Set global scene gravity affecting all unattached actors.');
    },
  };

  Blockly.Blocks['craft_thrust_actor'] = {
    init() {
      this.appendValueInput('SPEED')
        .setCheck('Number')
        .appendField('thrust actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('power');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Accelerate an actor forward in the direction it is facing (great for spaceships).');
    },
  };

  Blockly.Blocks['craft_set_actor_restitution'] = {
    init() {
      this.appendValueInput('REST')
        .setCheck('Number')
        .appendField('set actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('bounce factor (0–1)');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Set elasticity (0 = stop dead, 0.8 = bouncy) when hitting tiles or walls.');
    },
  };

  Blockly.Blocks['craft_collide_solid_tiles'] = {
    init() {
      this.appendDummyInput()
        .appendField('collide actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('with solid tiles');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Prevent an actor from passing through solid 16x16 tiles and resolve floor landings.');
    },
  };

  Blockly.Blocks['craft_is_grounded'] = {
    init() {
      this.appendDummyInput()
        .appendField('actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('on ground?');
      this.setOutput(true, 'Boolean');
      this.setColour('#0284C7');
      this.setTooltip('True when the actor is standing on a solid tile floor or bottom border.');
    },
  };

  Blockly.Blocks['craft_set_actor_bounce'] = {
    init() {
      this.appendDummyInput()
        .appendField('set actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('bounce walls')
        .appendField(
          new Blockly.FieldDropdown([
            ['ON', 'ON'],
            ['OFF', 'OFF'],
          ]),
          'STATE'
        );
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Make an actor bounce automatically off the Stage borders.');
    },
  };

  Blockly.Blocks['craft_set_actor_platform'] = {
    init() {
      this.appendDummyInput()
        .appendField('set actor')
        .appendField(new Blockly.FieldTextInput('lift'), 'ACTOR')
        .appendField('as platform')
        .appendField(
          new Blockly.FieldDropdown([
            ['One-Way', 'oneway'],
            ['Solid', 'solid'],
            ['Off', 'off'],
          ]),
          'MODE'
        );
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Turn an actor into a moving platform that carries riders on top.');
    },
  };

  Blockly.Blocks['craft_actor_patrol'] = {
    init() {
      this.appendDummyInput()
        .appendField('patrol actor')
        .appendField(new Blockly.FieldTextInput('lift'), 'ACTOR');
      this.appendValueInput('X1').setCheck('Number').appendField('from x');
      this.appendValueInput('Y1').setCheck('Number').appendField('y');
      this.appendValueInput('X2').setCheck('Number').appendField('to x');
      this.appendValueInput('Y2').setCheck('Number').appendField('y');
      this.appendValueInput('SPEED').setCheck('Number').appendField('speed');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Move an actor smoothly back and forth between two points (ideal for lifts & enemies).');
    },
  };

  Blockly.Blocks['craft_stop_actor_patrol'] = {
    init() {
      this.appendDummyInput()
        .appendField('stop patrol on actor')
        .appendField(new Blockly.FieldTextInput('lift'), 'ACTOR');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Stop an actor from patrolling back and forth.');
    },
  };

  Blockly.Blocks['craft_set_actor_wrap'] = {
    init() {
      this.appendDummyInput()
        .appendField('set actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('wrap edges')
        .appendField(
          new Blockly.FieldDropdown([
            ['ON', 'ON'],
            ['OFF', 'OFF'],
          ]),
          'STATE'
        );
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Wrap actor from one edge of the Stage to the opposite side.');
    },
  };

  Blockly.Blocks['craft_keep_in_bounds'] = {
    init() {
      this.appendDummyInput()
        .appendField('keep actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('inside Stage');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Clamp an actor so it cannot leave the visible Stage area.');
    },
  };

  Blockly.Blocks['craft_push_towards'] = {
    init() {
      this.appendDummyInput()
        .appendField('push actor')
        .appendField(new Blockly.FieldTextInput('enemy'), 'ACTOR')
        .appendField('towards');
      this.appendValueInput('X').setCheck('Number').appendField('x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendValueInput('SPEED').setCheck('Number').appendField('speed');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#0284C7');
      this.setTooltip('Set velocity towards (x, y) at a constant speed (great for enemies & bullets).');
    },
  };

  Blockly.Blocks['craft_actor_prop'] = {
    init() {
      this.appendDummyInput()
        .appendField('actor')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField(new Blockly.FieldDropdown(ACTOR_PROP_OPTIONS), 'PROP');
      this.setOutput(true, 'Number');
      this.setColour('#0284C7');
      this.setTooltip('Read x, y, vx, vy, size, angle, or opacity of a named actor.');
    },
  };

  Blockly.Blocks['craft_stage_size'] = {
    init() {
      this.appendDummyInput()
        .appendField('Stage')
        .appendField(
          new Blockly.FieldDropdown([
            ['width', 'width'],
            ['height', 'height'],
          ]),
          'DIM'
        );
      this.setOutput(true, 'Number');
      this.setColour('#0284C7');
      this.setTooltip('Current Stage viewport width or height in pixels.');
    },
  };

  Blockly.Blocks['craft_world_size'] = {
    init() {
      this.appendDummyInput()
        .appendField('world')
        .appendField(
          new Blockly.FieldDropdown([
            ['width', 'width'],
            ['height', 'height'],
          ]),
          'DIM'
        );
      this.setOutput(true, 'Number');
      this.setColour('#0284C7');
      this.setTooltip('Full scrolling level world width or height in pixels.');
    },
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. SCENE, PEN & FX (Purple #7C3AED)
  // ═══════════════════════════════════════════════════════════════════════════
  Blockly.Blocks['craft_switch_scene'] = {
    init() {
      this.appendDummyInput()
        .appendField('switch to scene')
        .appendField(new Blockly.FieldDropdown(() => getSceneDropdownOptions()), 'SCENE')
        .appendField('transition')
        .appendField(new Blockly.FieldDropdown(TRANSITION_OPTIONS), 'TRANSITION');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Switch Stage to another scene (keeps variables, resets scene actors).');
    },
  };

  Blockly.Blocks['craft_step_scene'] = {
    init() {
      this.appendDummyInput()
        .appendField('go to')
        .appendField(
          new Blockly.FieldDropdown([
            ['next scene', 'next'],
            ['previous scene', 'prev'],
            ['first scene', 'first'],
          ]),
          'DIR'
        )
        .appendField('transition')
        .appendField(new Blockly.FieldDropdown(TRANSITION_OPTIONS), 'TRANSITION');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Advance to the next scene, go back, or jump to the first scene.');
    },
  };

  Blockly.Blocks['craft_restart_scene'] = {
    init() {
      this.appendDummyInput()
        .appendField('restart current scene')
        .appendField('transition')
        .appendField(new Blockly.FieldDropdown(TRANSITION_OPTIONS), 'TRANSITION');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Reload the current scene from scratch while keeping game variables.');
    },
  };

  Blockly.Blocks['craft_current_scene_name'] = {
    init() {
      this.appendDummyInput().appendField('current scene name');
      this.setOutput(true, 'String');
      this.setColour('#7C3AED');
      this.setTooltip('Name of the currently active scene on Stage.');
    },
  };

  Blockly.Blocks['craft_current_scene_index'] = {
    init() {
      this.appendDummyInput().appendField('current scene #');
      this.setOutput(true, 'Number');
      this.setColour('#7C3AED');
      this.setTooltip('1-based number of the active scene (1 = first scene).');
    },
  };

  Blockly.Blocks['craft_scene_count'] = {
    init() {
      this.appendDummyInput().appendField('total scenes');
      this.setOutput(true, 'Number');
      this.setColour('#7C3AED');
      this.setTooltip('Total number of scenes in this project.');
    },
  };

  Blockly.Blocks['craft_is_scene_active'] = {
    init() {
      this.appendDummyInput()
        .appendField('is scene')
        .appendField(new Blockly.FieldDropdown(() => getSceneDropdownOptions()), 'SCENE')
        .appendField('active?');
      this.setOutput(true, 'Boolean');
      this.setColour('#7C3AED');
      this.setTooltip('True if the chosen scene is currently playing on Stage.');
    },
  };

  Blockly.Blocks['craft_set_bg_color'] = {
    init() {
      this.appendDummyInput()
        .appendField('set background color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Fill the Stage background with an EHB-64 palette color.');
    },
  };

  Blockly.Blocks['craft_set_backdrop'] = {
    init() {
      this.appendDummyInput()
        .appendField('set backdrop to')
        .appendField(new Blockly.FieldDropdown(() => getBackdropDropdownOptions()), 'BACKDROP');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Display a painted Backdrop from Project Assets (or clear it).');
    },
  };

  Blockly.Blocks['craft_color_cycle_toggle'] = {
    init() {
      this.appendDummyInput()
        .appendField('color cycle')
        .appendField(new Blockly.FieldTextInput('Waterfall'), 'NAME')
        .appendField(
          new Blockly.FieldDropdown([
            ['ON', 'ON'],
            ['OFF', 'OFF'],
          ]),
          'STATE'
        );
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Turn a named Color Cycling range from Paint on or off at runtime.');
    },
  };

  Blockly.Blocks['craft_color_cycle_speed'] = {
    init() {
      this.appendValueInput('FPS')
        .setCheck('Number')
        .appendField('set color cycle')
        .appendField(new Blockly.FieldTextInput('Waterfall'), 'NAME')
        .appendField('speed');
      this.appendDummyInput().appendField('fps');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Set the animation speed (1–30 fps) of a named Color Cycling range.');
    },
  };

  Blockly.Blocks['craft_color_cycle_all'] = {
    init() {
      this.appendDummyInput()
        .appendField('set all color cycles')
        .appendField(
          new Blockly.FieldDropdown([
            ['ON', 'ON'],
            ['OFF', 'OFF'],
          ]),
          'STATE'
        );
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Enable or pause all EHB-64 Color Cycling effects on Stage.');
    },
  };

  Blockly.Blocks['craft_set_parallax'] = {
    init() {
      this.appendValueInput('PX').setCheck('Number').appendField('set backdrop parallax x');
      this.appendValueInput('PY').setCheck('Number').appendField('% y');
      this.appendDummyInput().appendField('%');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Scroll the backdrop at a percentage of camera speed (0% = fixed, 50% = distant mountains).');
    },
  };

  Blockly.Blocks['craft_camera_set_pos'] = {
    init() {
      this.appendValueInput('X').setCheck('Number').appendField('set camera x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Jump the 2D camera top-left corner to (x, y) in the level world.');
    },
  };

  Blockly.Blocks['craft_camera_move'] = {
    init() {
      this.appendValueInput('DX').setCheck('Number').appendField('move camera dx');
      this.appendValueInput('DY').setCheck('Number').appendField('dy');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Pan the 2D camera by (dx, dy) pixels.');
    },
  };

  Blockly.Blocks['craft_camera_follow'] = {
    init() {
      this.appendDummyInput()
        .appendField('camera follow')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR');
      this.appendValueInput('SMOOTH').setCheck('Number').appendField('smooth');
      this.appendDummyInput().appendField(
        new Blockly.FieldDropdown([
          ['clamp to world', 'ON'],
          ['free', 'OFF'],
        ]),
        'CLAMP'
      );
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Smoothly center the 2D camera on an actor (smooth 1 = instant, 0.15 = smooth lag).');
    },
  };

  Blockly.Blocks['craft_camera_stop'] = {
    init() {
      this.appendDummyInput().appendField('stop camera follow');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Stop automatic actor camera following.');
    },
  };

  Blockly.Blocks['craft_camera_prop'] = {
    init() {
      this.appendDummyInput()
        .appendField('camera')
        .appendField(
          new Blockly.FieldDropdown([
            ['x', 'x'],
            ['y', 'y'],
          ]),
          'AXIS'
        );
      this.setOutput(true, 'Number');
      this.setColour('#7C3AED');
      this.setTooltip('Current 2D camera scroll offset in pixels.');
    },
  };

  Blockly.Blocks['craft_camera_shake'] = {
    init() {
      this.appendValueInput('PX').setCheck('Number').appendField('shake screen');
      this.appendValueInput('SEC').setCheck('Number').appendField('px for');
      this.appendDummyInput().appendField('sec');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Trigger arcade screen shake effect.');
    },
  };

  Blockly.Blocks['craft_screen_flash'] = {
    init() {
      this.appendDummyInput()
        .appendField('flash screen')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.appendValueInput('SEC').setCheck('Number').appendField('for');
      this.appendDummyInput().appendField('sec');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Flash the Stage briefly with a color (hit or explosion feedback).');
    },
  };

  Blockly.Blocks['craft_hitstop'] = {
    init() {
      this.appendValueInput('SEC').setCheck('Number').appendField('hitstop freeze for');
      this.appendDummyInput().appendField('sec');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Briefly freeze gameplay motion while shake and flash stay alive (punchy boss hits and explosions).');
    },
  };

  Blockly.Blocks['craft_set_time_scale'] = {
    init() {
      this.appendValueInput('PCT').setCheck('Number').appendField('set time scale to');
      this.appendDummyInput().appendField('%');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Slow down or speed up gameplay simulation (100 = normal, 35 = slow-mo).');
    },
  };

  Blockly.Blocks['craft_set_ambient_darkness'] = {
    init() {
      this.appendValueInput('PCT').setCheck('Number').appendField('set ambient darkness');
      this.appendDummyInput()
        .appendField('% tint')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Darken the scene (0 = full daylight, 80 = deep cave) and carve holes with draw light.');
    },
  };

  Blockly.Blocks['craft_draw_light'] = {
    init() {
      this.appendValueInput('X').setCheck('Number').appendField('draw light x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendValueInput('R').setCheck('Number').appendField('radius');
      this.appendValueInput('STRENGTH').setCheck('Number').appendField('strength');
      this.appendDummyInput().appendField('%');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Carve a soft radial light cone out of ambient darkness (call in every frame to follow actors).');
    },
  };

  Blockly.Blocks['craft_set_crt'] = {
    init() {
      this.appendDummyInput()
        .appendField('set CRT effect')
        .appendField(
          new Blockly.FieldDropdown([
            ['ON', 'ON'],
            ['OFF', 'OFF'],
          ]),
          'STATE'
        );
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Enable or disable the retro CRT scanlines & phosphor glow effect on Stage.');
    },
  };

  Blockly.Blocks['craft_spawn_particles'] = {
    init() {
      this.appendValueInput('COUNT').setCheck('Number').appendField('burst');
      this.appendValueInput('X').setCheck('Number').appendField('particles at x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendDummyInput()
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Emit a burst of retro pixel particles at (x, y).');
    },
  };

  Blockly.Blocks['craft_draw_text'] = {
    init() {
      this.appendValueInput('TEXT').appendField('draw text');
      this.appendValueInput('X').setCheck('Number').appendField('at x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendValueInput('SIZE').setCheck('Number').appendField('size');
      this.appendDummyInput()
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Draw text in world coordinates on Stage.');
    },
  };

  Blockly.Blocks['craft_draw_hud_text'] = {
    init() {
      this.appendValueInput('TEXT').appendField('draw HUD text');
      this.appendValueInput('X').setCheck('Number').appendField('at x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendValueInput('SIZE').setCheck('Number').appendField('size');
      this.appendDummyInput()
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Draw text pinned to the screen HUD (ignores camera scrolling).');
    },
  };

  Blockly.Blocks['craft_draw_rect'] = {
    init() {
      this.appendValueInput('X').setCheck('Number').appendField('draw rect x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendValueInput('W').setCheck('Number').appendField('w');
      this.appendValueInput('H').setCheck('Number').appendField('h');
      this.appendDummyInput()
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Draw a filled rectangle on Stage.');
    },
  };

  Blockly.Blocks['craft_draw_rect_outline'] = {
    init() {
      this.appendValueInput('X').setCheck('Number').appendField('draw outline rect x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendValueInput('W').setCheck('Number').appendField('w');
      this.appendValueInput('H').setCheck('Number').appendField('h');
      this.appendDummyInput()
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Draw an outlined rectangle frame on Stage.');
    },
  };

  Blockly.Blocks['craft_draw_circle'] = {
    init() {
      this.appendValueInput('X').setCheck('Number').appendField('draw circle x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendValueInput('R').setCheck('Number').appendField('radius');
      this.appendDummyInput()
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Draw a filled circle on Stage.');
    },
  };

  Blockly.Blocks['craft_draw_circle_outline'] = {
    init() {
      this.appendValueInput('X').setCheck('Number').appendField('draw ring x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendValueInput('R').setCheck('Number').appendField('radius');
      this.appendValueInput('W').setCheck('Number').appendField('width');
      this.appendDummyInput()
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Draw an outlined circle ring (sonar, shockwave, shield) on Stage.');
    },
  };

  Blockly.Blocks['craft_draw_line'] = {
    init() {
      this.appendValueInput('X1').setCheck('Number').appendField('draw line x1');
      this.appendValueInput('Y1').setCheck('Number').appendField('y1');
      this.appendValueInput('X2').setCheck('Number').appendField('to x2');
      this.appendValueInput('Y2').setCheck('Number').appendField('y2');
      this.appendValueInput('W').setCheck('Number').appendField('width');
      this.appendDummyInput()
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Draw a straight line between two coordinates on Stage.');
    },
  };

  Blockly.Blocks['craft_draw_lightning'] = {
    init() {
      this.appendValueInput('X1').setCheck('Number').appendField('lightning x1');
      this.appendValueInput('Y1').setCheck('Number').appendField('y1');
      this.appendValueInput('X2').setCheck('Number').appendField('to x2');
      this.appendValueInput('Y2').setCheck('Number').appendField('y2');
      this.appendDummyInput()
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.appendValueInput('W').setCheck('Number').appendField('width');
      this.appendValueInput('JITTER').setCheck('Number').appendField('jitter');
      this.appendValueInput('SEC').setCheck('Number').appendField('for');
      this.appendDummyInput().appendField('sec');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Fire a crackling jagged lightning/laser beam with glow and white-hot core (pairs great with raycasts).');
    },
  };

  Blockly.Blocks['craft_draw_pixel'] = {
    init() {
      this.appendValueInput('X').setCheck('Number').appendField('draw pixel x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendDummyInput()
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Plot a crisp 1x1 pixel dot on Stage.');
    },
  };

  Blockly.Blocks['craft_draw_dot_sphere'] = {
    init() {
      this.appendValueInput('X').setCheck('Number').appendField('3D dot sphere x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendValueInput('R').setCheck('Number').appendField('radius');
      this.appendValueInput('LABEL').setCheck('String').appendField('text');
      this.appendValueInput('SPEED').setCheck('Number').appendField('speed');
      this.appendDummyInput()
        .appendField('dots')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR')
        .appendField('text')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'ACCENT');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Render a fast rotating 3D dot-sphere with depth fading, orbiting sonar rings, and equator dot text.');
    },
  };

  Blockly.Blocks['craft_draw_pseudo3d_road'] = {
    init() {
      this.appendValueInput('Y').setCheck('Number').appendField('pseudo-3D road horizon y');
      this.appendValueInput('SCROLL').setCheck('Number').appendField('scroll');
      this.appendValueInput('CURVE').setCheck('Number').appendField('curve');
      this.appendValueInput('OFFSET').setCheck('Number').appendField('offset');
      this.appendDummyInput()
        .appendField('road')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'ROAD')
        .appendField('grass')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'GRASS')
        .appendField('curb')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'CURB');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Draw an OutRun / Lotus-style pseudo-3D racing road with perspective curves, rumble curbs, and lane stripes.');
    },
  };

  Blockly.Blocks['craft_draw_mini_raycast'] = {
    init() {
      this.appendValueInput('X').setCheck('Number').appendField('mini 3D raycast x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendValueInput('ANGLE').setCheck('Number').appendField('angle°');
      this.appendValueInput('FOV').setCheck('Number').appendField('fov°');
      this.appendDummyInput()
        .appendField('wall')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'WALL')
        .appendField('floor')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'FLOOR')
        .appendField('ceil')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'CEIL');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Render a fast Wolfenstein-style 3D corridor view from the scene tilemap (uses a built-in test room if empty).');
    },
  };

  Blockly.Blocks['craft_draw_bar'] = {
    init() {
      this.appendValueInput('X').setCheck('Number').appendField('draw bar x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendValueInput('W').setCheck('Number').appendField('w');
      this.appendValueInput('H').setCheck('Number').appendField('h');
      this.appendValueInput('VAL').setCheck('Number').appendField('val');
      this.appendValueInput('MAX').setCheck('Number').appendField('/');
      this.appendDummyInput()
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Draw a health, shield, or energy bar in world coordinates.');
    },
  };

  Blockly.Blocks['craft_draw_hud_bar'] = {
    init() {
      this.appendValueInput('X').setCheck('Number').appendField('draw HUD bar x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendValueInput('W').setCheck('Number').appendField('w');
      this.appendValueInput('H').setCheck('Number').appendField('h');
      this.appendValueInput('VAL').setCheck('Number').appendField('val');
      this.appendValueInput('MAX').setCheck('Number').appendField('/');
      this.appendDummyInput()
        .appendField('color')
        .appendField(new Blockly.FieldDropdown(COLOR_OPTIONS), 'COLOR');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Draw a health or energy bar pinned to the screen HUD (ignores camera scrolling).');
    },
  };

  Blockly.Blocks['craft_clear_drawings'] = {
    init() {
      this.appendDummyInput().appendField('clear drawings');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Clear all drawn shapes, bars, lines, and text from Stage.');
    },
  };

  Blockly.Blocks['craft_set_tile_at'] = {
    init() {
      this.appendValueInput('COL').setCheck('Number').appendField('set tile col');
      this.appendValueInput('ROW').setCheck('Number').appendField('row');
      this.appendDummyInput()
        .appendField('tile')
        .appendField(new Blockly.FieldDropdown(() => getTileDropdownOptions()), 'SPRITE')
        .appendField('solid')
        .appendField(
          new Blockly.FieldDropdown([
            ['ON', 'ON'],
            ['OFF', 'OFF'],
          ]),
          'SOLID'
        );
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Place or update a 16x16 tile at grid (col, row) during gameplay.');
    },
  };

  Blockly.Blocks['craft_clear_tile_at'] = {
    init() {
      this.appendValueInput('COL').setCheck('Number').appendField('clear tile col');
      this.appendValueInput('ROW').setCheck('Number').appendField('row');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Remove tile and solid wall flag at grid (col, row) during gameplay.');
    },
  };

  Blockly.Blocks['craft_set_tile_solid_at'] = {
    init() {
      this.appendValueInput('COL').setCheck('Number').appendField('set tile col');
      this.appendValueInput('ROW').setCheck('Number').appendField('row');
      this.appendDummyInput()
        .appendField('solid')
        .appendField(
          new Blockly.FieldDropdown([
            ['ON', 'ON'],
            ['OFF', 'OFF'],
          ]),
          'SOLID'
        );
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Toggle solid collision on a tile cell without changing its sprite graphic.');
    },
  };

  Blockly.Blocks['craft_set_tile_zone_at'] = {
    init() {
      this.appendValueInput('COL').setCheck('Number').appendField('set tile col');
      this.appendValueInput('ROW').setCheck('Number').appendField('row');
      this.appendDummyInput()
        .appendField('collision')
        .appendField(
          new Blockly.FieldDropdown([
            ['Walkable', 'walk'],
            ['Wall (Solid)', 'wall'],
            ['Water', 'water'],
            ['Hazard', 'hazard'],
            ['Platform', 'platform'],
            ['Slope ↗ (Up-Right)', 'slope_up'],
            ['Slope ↘ (Down-Right)', 'slope_down'],
          ]),
          'ZONE'
        );
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Set a tile cell collision zone (Walkable, Wall, Water, Hazard, Platform, or 45° Slope).');
    },
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // ACTION-PLATFORMER & TURRICAN HELPERS
  // ═══════════════════════════════════════════════════════════════════════════
  Blockly.Blocks['craft_event_collision'] = {
    init() {
      this.appendDummyInput()
        .appendField('when tag')
        .appendField(new Blockly.FieldTextInput('bullet'), 'TAG_A')
        .appendField('touches tag')
        .appendField(new Blockly.FieldTextInput('enemy'), 'TAG_B');
      this.setNextStatement(true, null);
      this.setColour('#D9820B');
      this.setTooltip('Runs whenever an actor with Tag A overlaps an actor with Tag B. Use "collision actor A / B" inside to get their names.');
    },
  };

  Blockly.Blocks['craft_collision_actor'] = {
    init() {
      this.appendDummyInput()
        .appendField('collision actor')
        .appendField(
          new Blockly.FieldDropdown([
            ['A (first tag)', 'a'],
            ['B (second tag)', 'b'],
          ]),
          'SLOT'
        );
      this.setOutput(true, 'String');
      this.setColour('#D9820B');
      this.setTooltip('Returns the exact actor name for Tag A or Tag B inside a "when tag touches tag" event.');
    },
  };

  Blockly.Blocks['craft_set_checkpoint'] = {
    init() {
      this.appendValueInput('X').setCheck('Number').appendField('set checkpoint x');
      this.appendValueInput('Y').setCheck('Number').appendField('y');
      this.appendDummyInput()
        .appendField('name')
        .appendField(new Blockly.FieldTextInput('cp_1'), 'NAME');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Save a respawn checkpoint at (x, y). Map checkpoint zones also update this automatically.');
    },
  };

  Blockly.Blocks['craft_respawn_checkpoint'] = {
    init() {
      this.appendDummyInput()
        .appendField('respawn')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('at checkpoint');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Teleport actor to the last reached checkpoint and reset its velocity to 0.');
    },
  };

  Blockly.Blocks['craft_checkpoint_prop'] = {
    init() {
      this.appendDummyInput()
        .appendField('checkpoint')
        .appendField(
          new Blockly.FieldDropdown([
            ['x', 'x'],
            ['y', 'y'],
            ['name', 'name'],
            ['active?', 'active'],
          ]),
          'PROP'
        );
      this.setOutput(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Read the last activated checkpoint position, name, or whether one is active.');
    },
  };

  Blockly.Blocks['craft_fire_projectile'] = {
    init() {
      this.appendDummyInput()
        .appendField('fire')
        .appendField(new Blockly.FieldDropdown(() => getSpriteDropdownOptions()), 'SPRITE')
        .appendField('from')
        .appendField(new Blockly.FieldTextInput('player'), 'SOURCE')
        .appendField('tag')
        .appendField(new Blockly.FieldTextInput('bullet'), 'TAG');
      this.appendValueInput('ANGLE').setCheck('Number').appendField('angle°');
      this.appendValueInput('SPEED').setCheck('Number').appendField('speed');
      this.appendValueInput('LIFE').setCheck('Number').appendField('life s');
      this.appendDummyInput().appendField(
        new Blockly.FieldDropdown([
          ['destroy on wall', 'ON'],
          ['pass through walls', 'OFF'],
        ]),
        'WALL'
      );
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Launch a self-cleaning projectile from the actor muzzle. Auto-removes offscreen, after life expires, or on wall hit.');
    },
  };

  Blockly.Blocks['craft_set_actor_lifetime'] = {
    init() {
      this.appendDummyInput()
        .appendField('auto-clean')
        .appendField(new Blockly.FieldTextInput('bullet'), 'ACTOR');
      this.appendValueInput('LIFE').setCheck('Number').appendField('life s');
      this.appendDummyInput()
        .appendField('offscreen')
        .appendField(
          new Blockly.FieldDropdown([
            ['ON', 'ON'],
            ['OFF', 'OFF'],
          ]),
          'OFFSCREEN'
        )
        .appendField('wall')
        .appendField(
          new Blockly.FieldDropdown([
            ['ON', 'ON'],
            ['OFF', 'OFF'],
          ]),
          'WALL'
        );
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Automatically remove an actor after N seconds (0 = never), when offscreen, or when hitting a solid wall.');
    },
  };

  Blockly.Blocks['craft_actor_offscreen'] = {
    init() {
      this.appendDummyInput()
        .appendField(new Blockly.FieldTextInput('bullet'), 'ACTOR')
        .appendField('is offscreen?');
      this.appendValueInput('MARGIN').setCheck('Number').appendField('margin px');
      this.setInputsInline(true);
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip('True when the actor is outside the current camera view (plus margin pixels).');
    },
  };

  Blockly.Blocks['craft_actor_invulnerable'] = {
    init() {
      this.appendDummyInput()
        .appendField('make')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('invulnerable for');
      this.appendValueInput('SEC').setCheck('Number');
      this.appendDummyInput().appendField('s');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#2563EB');
      this.setTooltip('Grant invulnerability frames (i-frames) with automatic retro blink feedback.');
    },
  };

  Blockly.Blocks['craft_is_actor_invulnerable'] = {
    init() {
      this.appendDummyInput()
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('is invulnerable?');
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip('True while the actor still has active invulnerability frames.');
    },
  };

  Blockly.Blocks['craft_ceiling_above'] = {
    init() {
      this.appendDummyInput()
        .appendField('ceiling within');
      this.appendValueInput('PX').setCheck('Number');
      this.appendDummyInput()
        .appendField('px above')
        .appendField(new Blockly.FieldTextInput('player'), 'ACTOR')
        .appendField('?');
      this.setInputsInline(true);
      this.setOutput(true, 'Boolean');
      this.setColour('#0891B2');
      this.setTooltip('True if a solid wall tile is directly above the actor (ideal before uncrouching from Morph-Ball).');
    },
  };

  Blockly.Blocks['craft_camera_lookahead'] = {
    init() {
      this.appendValueInput('PX').setCheck('Number').appendField('set camera look-ahead x');
      this.appendDummyInput().appendField('px');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Shift the follow camera ahead of the player movement direction (great for fast run-&-gun games).');
    },
  };

  Blockly.Blocks['craft_set_parallax_layer'] = {
    init() {
      this.appendValueInput('LAYER').setCheck('Number').appendField('set parallax layer #');
      this.appendValueInput('PX').setCheck('Number').appendField('x');
      this.appendValueInput('PY').setCheck('Number').appendField('% y');
      this.appendDummyInput().appendField('%');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#7C3AED');
      this.setTooltip('Override scroll speed for one specific parallax layer (1-based index) without affecting the others.');
    },
  };
}
