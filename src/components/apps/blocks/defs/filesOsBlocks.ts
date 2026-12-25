import * as Blockly from 'blockly';

const PULSAR_FOLDER_OPTIONS: Blockly.MenuOption[] = [
  ['/cartridges (Disks)', '/cartridges'],
  ['/system', '/system'],
  ['/system/tools', '/system/tools'],
  ['/desktop', '/desktop'],
  ['/trash', '/trash'],
  ['/ (Root)', '/'],
];

const ASSET_KIND_FILTER_OPTIONS: Blockly.MenuOption[] = [
  ['all types', 'all'],
  ['text files', 'text'],
  ['sprites', 'sprite'],
  ['backdrops', 'backdrop'],
  ['music loops', 'music'],
  ['SFX', 'sfx'],
  ['samples', 'sample'],
  ['fonts', 'font'],
  ['code snippets', 'code'],
];

const PULSAR_APP_OPTIONS: Blockly.MenuOption[] = [
  ['Stage', 'craft-stage'],
  ['Paint', 'craft-paint'],
  ['Hitbox', 'craft-hitbox'],
  ['Assets', 'craft-assets'],
  ['Blocks', 'craft-blocks'],
  ['Sound', 'craft-sound'],
  ['Explorer', 'craft-system'],
  ['Project Properties', 'craft-project'],
  ['Monitor', 'craft-monitor'],
  ['Fonts', 'craft-fonts'],
  ['Notes / Text', 'craft-text'],
  ['Store', 'craft-store'],
  ['Preferences', 'desktop-prefs'],
];

export function registerFilesAndOsBlocks(): void {
  // ═══════════════════════════════════════════════════════════════════════════
  // 12. PULSAR FILESYSTEM, DISK TEXT FILES & SAVE DATA (Indigo #4F46E5)
  // ═══════════════════════════════════════════════════════════════════════════
  Blockly.Blocks['craft_file_write'] = {
    init() {
      this.appendValueInput('NAME').setCheck('String').appendField('write disk file');
      this.appendValueInput('TEXT').setCheck('String').appendField('text');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#4F46E5');
      this.setTooltip('Create or overwrite a Text file on the active PULSAR Disk (visible in Assets).');
    },
  };

  Blockly.Blocks['craft_file_append'] = {
    init() {
      this.appendValueInput('TEXT').setCheck('String').appendField('append line');
      this.appendValueInput('NAME').setCheck('String').appendField('to disk file');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#4F46E5');
      this.setTooltip('Append a new line to a Text file on the active PULSAR Disk.');
    },
  };

  Blockly.Blocks['craft_file_read'] = {
    init() {
      this.appendValueInput('NAME').setCheck('String').appendField('read disk file');
      this.setInputsInline(true);
      this.setOutput(true, 'String');
      this.setColour('#4F46E5');
      this.setTooltip('Read the contents of a Text file from the active PULSAR Disk.');
    },
  };

  Blockly.Blocks['craft_file_exists'] = {
    init() {
      this.appendValueInput('NAME').setCheck('String').appendField('disk file');
      this.appendDummyInput().appendField('exists?');
      this.setInputsInline(true);
      this.setOutput(true, 'Boolean');
      this.setColour('#4F46E5');
      this.setTooltip('True if a Text file with that name exists on the active PULSAR Disk.');
    },
  };

  Blockly.Blocks['craft_file_delete'] = {
    init() {
      this.appendValueInput('NAME').setCheck('String').appendField('delete disk file');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#4F46E5');
      this.setTooltip('Delete a Text file from the active PULSAR Disk.');
    },
  };

  Blockly.Blocks['craft_file_list'] = {
    init() {
      this.appendDummyInput().appendField('list disk text files');
      this.setOutput(true, 'Array');
      this.setColour('#4F46E5');
      this.setTooltip('Return a list of all Text file names stored on the active PULSAR Disk.');
    },
  };

  Blockly.Blocks['craft_save_set'] = {
    init() {
      this.appendValueInput('KEY').setCheck('String').appendField('save data');
      this.appendValueInput('VAL').appendField('=');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#4F46E5');
      this.setTooltip('Persist a value (e.g. highscore, level) for this Disk across restarts.');
    },
  };

  Blockly.Blocks['craft_save_get'] = {
    init() {
      this.appendValueInput('KEY').setCheck('String').appendField('load data');
      this.appendValueInput('DEF').appendField('default');
      this.setInputsInline(true);
      this.setOutput(true, null);
      this.setColour('#4F46E5');
      this.setTooltip('Load a saved value for this Disk, or return default if not saved yet.');
    },
  };

  Blockly.Blocks['craft_save_has'] = {
    init() {
      this.appendValueInput('KEY').setCheck('String').appendField('saved data');
      this.appendDummyInput().appendField('exists?');
      this.setInputsInline(true);
      this.setOutput(true, 'Boolean');
      this.setColour('#4F46E5');
      this.setTooltip('True if a persistent save key exists for this Disk.');
    },
  };

  Blockly.Blocks['craft_save_delete'] = {
    init() {
      this.appendValueInput('KEY').setCheck('String').appendField('delete saved data');
      this.setInputsInline(true);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#4F46E5');
      this.setTooltip('Remove one persistent save key for this Disk.');
    },
  };

  Blockly.Blocks['craft_save_clear'] = {
    init() {
      this.appendDummyInput().appendField('clear all saved data');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#4F46E5');
      this.setTooltip('Erase all persistent save keys stored for this Disk.');
    },
  };

  Blockly.Blocks['craft_fs_list'] = {
    init() {
      this.appendDummyInput()
        .appendField('list PULSAR folder')
        .appendField(new Blockly.FieldDropdown(PULSAR_FOLDER_OPTIONS), 'PATH');
      this.setOutput(true, 'Array');
      this.setColour('#4F46E5');
      this.setTooltip('List entries in a PULSAR 16 OS directory (/cartridges, /system, /system/tools, /desktop, /trash, /).');
    },
  };

  Blockly.Blocks['craft_fs_current_disk'] = {
    init() {
      this.appendDummyInput().appendField('current PULSAR disk name');
      this.setOutput(true, 'String');
      this.setColour('#4F46E5');
      this.setTooltip('Returns the title of the currently active PULSAR Disk / Project.');
    },
  };

  Blockly.Blocks['craft_fs_disk_exists'] = {
    init() {
      this.appendValueInput('NAME').setCheck('String').appendField('PULSAR disk');
      this.appendDummyInput().appendField('exists?');
      this.setInputsInline(true);
      this.setOutput(true, 'Boolean');
      this.setColour('#4F46E5');
      this.setTooltip('True if a Disk/Project with this title exists in PULSAR 16.');
    },
  };

  Blockly.Blocks['craft_fs_list_assets'] = {
    init() {
      this.appendDummyInput()
        .appendField('list disk assets')
        .appendField(new Blockly.FieldDropdown(ASSET_KIND_FILTER_OPTIONS), 'KIND');
      this.setOutput(true, 'Array');
      this.setColour('#4F46E5');
      this.setTooltip('List asset names stored in the active Disk (filtered by asset type).');
    },
  };

  Blockly.Blocks['craft_fs_asset_exists'] = {
    init() {
      this.appendValueInput('NAME').setCheck('String').appendField('disk asset');
      this.appendDummyInput()
        .appendField('of type')
        .appendField(new Blockly.FieldDropdown(ASSET_KIND_FILTER_OPTIONS), 'KIND')
        .appendField('exists?');
      this.setInputsInline(true);
      this.setOutput(true, 'Boolean');
      this.setColour('#4F46E5');
      this.setTooltip('True if the active Disk contains an asset with that name.');
    },
  };

  Blockly.Blocks['craft_os_open_app'] = {
    init() {
      this.appendDummyInput()
        .appendField('open PULSAR app')
        .appendField(new Blockly.FieldDropdown(PULSAR_APP_OPTIONS), 'APP');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#4F46E5');
      this.setTooltip('Open a PULSAR 16 system app or tool window.');
    },
  };
}
