import { describe, expect, it } from 'vitest';
import {
  MAX_GAME_GENRES,
  getGameGenreLabel,
  resolveItemGameGenres,
  sanitizeGameGenres,
} from '../gameGenres';
import {
  buildStoreSubmissionPackage,
  sanitizeGitHubCatalogEntries,
} from '../githubStore';

describe('gameGenres', () => {
  it('normalizes known ids and aliases, deduplicates, and clamps to max 3', () => {
    expect(
      sanitizeGameGenres(['Action', 'jump & run', 'ACTION', 'shmup', 'puzzle', 'rpg'])
    ).toEqual(['action', 'platformer', 'shooter']);
    expect(MAX_GAME_GENRES).toBe(3);
    expect(getGameGenreLabel('board')).toBe('Board & Card');
  });

  it('ignores unknown genre strings', () => {
    expect(sanitizeGameGenres(['made-up-genre', '', 123, null])).toEqual([]);
  });

  it('resolves explicit genres first and falls back to legacy tags only for games', () => {
    expect(
      resolveItemGameGenres({
        category: 'game',
        genres: ['puzzle', 'board'],
        tags: ['action', 'arcade'],
      })
    ).toEqual(['puzzle', 'board']);

    expect(
      resolveItemGameGenres({
        category: 'game',
        tags: ['Retro', 'Arcade', 'Shooter'],
      })
    ).toEqual(['arcade', 'shooter']);

    expect(
      resolveItemGameGenres({
        category: 'tool',
        tags: ['Arcade', 'Puzzle'],
      })
    ).toEqual([]);
  });
});

describe('githubStore genre and arcade integration', () => {
  it('preserves explicit genres and legacy tag fallback in sanitizeGitHubCatalogEntries', () => {
    const items = sanitizeGitHubCatalogEntries([
      {
        id: 'star-racer',
        title: 'Star Racer',
        category: 'game',
        genres: ['racing', 'arcade'],
        arcade: true,
        tags: ['Neon'],
      },
      {
        id: 'legacy-hopper',
        title: 'Legacy Hopper',
        category: 'game',
        tags: ['Platformer', 'Action'],
      },
      {
        id: 'sprite-helper',
        title: 'Sprite Helper',
        category: 'tool',
        genres: ['action'],
        tags: ['Arcade'],
      },
    ]);

    expect(items).toHaveLength(3);
    expect(items[0].genres).toEqual(['racing', 'arcade']);
    expect(items[0].arcade).toBe(true);
    expect(items[1].genres).toEqual(['platformer', 'action']);
    expect(items[1].arcade).toBeUndefined();
    expect(items[2].genres).toBeUndefined();
  });

  it('includes genres and arcade flag in buildStoreSubmissionPackage for games only', () => {
    const gamePkg = buildStoreSubmissionPackage({
      title: 'Block Breaker',
      category: 'game',
      description: 'Retro brick puzzle game',
      authorName: 'Alice',
      iconKey: 'game',
      tags: ['Retro'],
      genres: ['puzzle', 'arcade'],
      arcade: true,
    });

    expect(gamePkg.fullDiskPayload.genres).toEqual(['puzzle', 'arcade']);
    expect(gamePkg.fullDiskPayload.arcade).toBe(true);
    expect(gamePkg.metadataItem.genres).toEqual(['puzzle', 'arcade']);
    expect(gamePkg.metadataItem.arcade).toBe(true);
    expect(gamePkg.issueBody).toContain('**Genres:** Puzzle, Arcade');
    expect(gamePkg.issueBody).toContain('**Mobile Arcade:** Yes');

    const toolPkg = buildStoreSubmissionPackage({
      title: 'Palette Helper',
      category: 'tool',
      description: 'Small utility disk',
      authorName: 'Bob',
      iconKey: 'tool',
      tags: ['Utility'],
      genres: ['action'],
      arcade: true,
    });

    expect(toolPkg.fullDiskPayload.genres).toBeUndefined();
    expect(toolPkg.fullDiskPayload.arcade).toBeUndefined();
    expect(toolPkg.metadataItem.genres).toBeUndefined();
    expect(toolPkg.metadataItem.arcade).toBeUndefined();
  });

  it('keeps GitHub Issue URL short when a large coverDataUrl screenshot is attached', () => {
    const fakeLargeCover = `data:image/jpeg;base64,${'A'.repeat(40_000)}`;
    const pkg = buildStoreSubmissionPackage({
      title: 'Pixel Runner',
      category: 'game',
      description: 'Action platformer with a large cover screenshot',
      authorName: 'Vectrex71',
      iconKey: 'game',
      tags: ['Retro'],
      genres: ['platformer', 'action'],
      arcade: true,
      coverDataUrl: fakeLargeCover,
    });

    expect(pkg.embedsFullJsonInUrl).toBe(false);
    expect(pkg.issueUrl.length).toBeLessThanOrEqual(5500);
    expect(pkg.issueUrl).not.toContain('data%3Aimage%2Fjpeg');
    expect(pkg.fullDiskPayload.coverDataUrl).toBe(fakeLargeCover);
    expect(pkg.compactJson).toContain(fakeLargeCover);
  });
});
