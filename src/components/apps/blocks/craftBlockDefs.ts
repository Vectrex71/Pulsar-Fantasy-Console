import { registerCoreBlocks } from './defs/coreBlocks';
import { registerMediaControlBlocks } from './defs/mediaControlBlocks';
import { registerFilesAndOsBlocks } from './defs/filesOsBlocks';

export {
  setBlocklyAssetCatalog,
  setBlocklySceneCatalog,
  setBlocklyScriptCatalog,
  getAssetLabelById,
  getSceneLabelById,
  getScriptLabelById,
  TRANSITION_OPTIONS,
  KEY_OPTIONS,
  SFX_OPTIONS,
  WAVE_OPTIONS,
  DRUM_OPTIONS,
  NOTE_OPTIONS,
  COLOR_OPTIONS,
  ACTOR_PROP_OPTIONS,
  GAMEPAD_INDEX_OPTIONS,
  GAMEPAD_BUTTON_OPTIONS,
  GAMEPAD_AXIS_OPTIONS,
} from './defs/catalogState';

let registered = false;

export function ensureCraftBlocksRegistered(): void {
  if (registered) return;
  registered = true;
  registerCoreBlocks();
  registerMediaControlBlocks();
  registerFilesAndOsBlocks();
}
