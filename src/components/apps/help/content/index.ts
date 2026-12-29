import type { HelpCategoryId, HelpChapter } from '../types';
import { OVERVIEW_AND_SPECS_CHAPTERS } from './overviewAndSpecs';
import { EXPLORER_AND_STORAGE_CHAPTERS } from './explorerAndStorage';
import { TOOLS_CORE_CHAPTERS } from './toolsCore';
import { TOOLS_AUDIO_AND_RADIO_CHAPTERS } from './toolsAudioAndRadio';
import { COMMUNITY_AND_OPEN_SOURCE_CHAPTERS } from './communityAndOpenSource';

export { HELP_TUTORIAL_STEPS } from './tutorials';
export { HELP_KEYWORD_INDEX } from './keywordIndex';

export const HELP_CATEGORY_LABELS: Record<Exclude<HelpCategoryId, 'tutorial'>, string> = {
  overview: 'System & Specs',
  storage: 'Explorer & Storage',
  tools: 'Tools & Editors',
  audio: 'Music, SFX & Radio',
  community: 'Store, BBS & Open Source',
};

export const HELP_CATEGORY_ORDER: Array<Exclude<HelpCategoryId, 'tutorial'>> = [
  'overview',
  'storage',
  'tools',
  'audio',
  'community',
];

export const HELP_CHAPTERS: HelpChapter[] = [
  ...OVERVIEW_AND_SPECS_CHAPTERS,
  ...EXPLORER_AND_STORAGE_CHAPTERS,
  ...TOOLS_CORE_CHAPTERS,
  ...TOOLS_AUDIO_AND_RADIO_CHAPTERS,
  ...COMMUNITY_AND_OPEN_SOURCE_CHAPTERS,
];
