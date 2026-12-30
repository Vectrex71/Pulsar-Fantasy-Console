import type { AppId } from '../../../types/craft';

export type HelpViewMode = 'manual' | 'tutorial' | 'index';

export type HelpCategoryId =
  | 'overview'
  | 'storage'
  | 'tools'
  | 'audio'
  | 'community'
  | 'tutorial';

export interface HelpSpecRow {
  label: string;
  value: string;
  detail?: string;
}

export interface HelpActionLink {
  label: string;
  appId?: AppId;
  href?: string;
}

export type HelpContentBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'list'; items: string[]; ordered?: boolean }
  | { type: 'specs'; rows: HelpSpecRow[] }
  | { type: 'callout'; tone: 'info' | 'tip' | 'note'; title: string; text: string }
  | { type: 'actions'; links: HelpActionLink[] }
  | { type: 'shortcuts'; items: Array<{ keys: string; description: string }> }
  | { type: 'radioCards' }
  | { type: 'image'; src: string; alt: string; caption?: string };

export interface HelpSection {
  id: string;
  title: string;
  summary?: string;
  appId?: AppId;
  tags: string[];
  blocks: HelpContentBlock[];
}

export interface HelpChapter {
  id: string;
  category: HelpCategoryId;
  title: string;
  subtitle: string;
  appId?: AppId;
  heroLogo?: 'pulsar';
  sections: HelpSection[];
}

export interface HelpTutorialStep {
  id: string;
  stepNumber: number;
  title: string;
  summary: string;
  instructions: string[];
  tip: string;
  appId?: AppId;
  actionLabel?: string;
}

export interface HelpKeywordEntry {
  term: string;
  summary: string;
  chapterId: string;
  sectionId?: string;
  keywords?: string[];
  targetMode?: HelpViewMode;
}

export interface HelpSearchResult {
  id: string;
  kind: 'section' | 'tutorial' | 'keyword';
  title: string;
  subtitle: string;
  chapterId?: string;
  sectionId?: string;
  targetMode: HelpViewMode;
  score: number;
}
