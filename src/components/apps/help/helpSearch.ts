import { BUILTIN_RADIO_STATIONS } from '../../../lib/radioStations';
import { HELP_CHAPTERS, HELP_KEYWORD_INDEX, HELP_TUTORIAL_STEPS } from './content';
import type { HelpContentBlock, HelpSearchResult } from './types';

function extractBlockText(block: HelpContentBlock): string {
  switch (block.type) {
    case 'paragraph':
      return block.text;
    case 'list':
      return block.items.join(' ');
    case 'specs':
      return block.rows.map((r) => `${r.label} ${r.value} ${r.detail ?? ''}`).join(' ');
    case 'callout':
      return `${block.title} ${block.text}`;
    case 'actions':
      return block.links.map((l) => l.label).join(' ');
    case 'shortcuts':
      return block.items.map((i) => `${i.keys} ${i.description}`).join(' ');
    case 'radioCards':
      return BUILTIN_RADIO_STATIONS.map((s) => `${s.name} ${s.genre} ${s.subtitle} ${s.bandLabel}`).join(' ');
    case 'image':
      return `${block.alt} ${block.caption ?? ''}`;
  }
}

export function searchHelpContent(rawQuery: string): HelpSearchResult[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];
  const terms = query.split(/\s+/).filter(Boolean);
  const results: HelpSearchResult[] = [];

  for (const kw of HELP_KEYWORD_INDEX) {
    const termLower = kw.term.toLowerCase();
    const haystack = `${termLower} ${kw.summary.toLowerCase()} ${(kw.keywords ?? []).join(' ').toLowerCase()}`;
    if (!terms.every((t) => haystack.includes(t))) continue;
    let score = 50;
    if (termLower === query) score += 100;
    else if (termLower.startsWith(query)) score += 60;
    else if (termLower.includes(query)) score += 35;
    results.push({
      id: `kw-${kw.term}`,
      kind: 'keyword',
      title: kw.term,
      subtitle: kw.summary,
      chapterId: kw.chapterId,
      sectionId: kw.sectionId,
      targetMode: kw.targetMode ?? 'manual',
      score,
    });
  }

  for (const chapter of HELP_CHAPTERS) {
    const chapterTitleLower = chapter.title.toLowerCase();
    for (const section of chapter.sections) {
      const titleLower = section.title.toLowerCase();
      const tagsText = section.tags.join(' ').toLowerCase();
      const bodyText = section.blocks.map(extractBlockText).join(' ').toLowerCase();
      const haystack = `${chapterTitleLower} ${titleLower} ${tagsText} ${bodyText}`;
      if (!terms.every((t) => haystack.includes(t))) continue;

      let score = 15;
      if (titleLower.includes(query)) score += 45;
      if (tagsText.includes(query)) score += 25;
      if (chapterTitleLower.includes(query)) score += 15;

      results.push({
        id: `sec-${chapter.id}-${section.id}`,
        kind: 'section',
        title: section.title,
        subtitle: chapter.title,
        chapterId: chapter.id,
        sectionId: section.id,
        targetMode: 'manual',
        score,
      });
    }
  }

  for (const step of HELP_TUTORIAL_STEPS) {
    const titleLower = step.title.toLowerCase();
    const haystack = `${titleLower} ${step.summary.toLowerCase()} ${step.instructions.join(' ').toLowerCase()} ${step.tip.toLowerCase()}`;
    if (!terms.every((t) => haystack.includes(t))) continue;
    results.push({
      id: `tut-${step.id}`,
      kind: 'tutorial',
      title: `Step ${step.stepNumber}: ${step.title}`,
      subtitle: step.summary,
      targetMode: 'tutorial',
      score: titleLower.includes(query) ? 55 : 20,
    });
  }

  return results.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, 30);
}
