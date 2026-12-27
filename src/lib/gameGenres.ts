export const GAME_GENRE_OPTIONS = [
  { id: 'action', label: 'Action' },
  { id: 'arcade', label: 'Arcade' },
  { id: 'platformer', label: 'Platformer' },
  { id: 'puzzle', label: 'Puzzle' },
  { id: 'adventure', label: 'Adventure' },
  { id: 'shooter', label: 'Shooter' },
  { id: 'racing', label: 'Racing' },
  { id: 'board', label: 'Board & Card' },
  { id: 'rpg', label: 'RPG' },
  { id: 'sports', label: 'Sports' },
  { id: 'strategy', label: 'Strategy' },
  { id: 'simulation', label: 'Simulation' },
  { id: 'rhythm', label: 'Rhythm' },
] as const;

export type GameGenreId = (typeof GAME_GENRE_OPTIONS)[number]['id'];

export const MAX_GAME_GENRES = 3;

const VALID_GENRE_IDS = new Set<string>(GAME_GENRE_OPTIONS.map((g) => g.id));

const LABEL_TO_GENRE_ID: Record<string, GameGenreId> = {
  action: 'action',
  arcade: 'arcade',
  platformer: 'platformer',
  'jump n run': 'platformer',
  'jump & run': 'platformer',
  puzzle: 'puzzle',
  adventure: 'adventure',
  shooter: 'shooter',
  shmup: 'shooter',
  racing: 'racing',
  racer: 'racing',
  board: 'board',
  card: 'board',
  'board & card': 'board',
  rpg: 'rpg',
  sports: 'sports',
  sport: 'sports',
  strategy: 'strategy',
  simulation: 'simulation',
  sim: 'simulation',
  rhythm: 'rhythm',
  music: 'rhythm',
};

export function getGameGenreLabel(id: GameGenreId): string {
  return GAME_GENRE_OPTIONS.find((g) => g.id === id)?.label ?? id;
}

export function sanitizeGameGenres(raw: unknown): GameGenreId[] {
  if (!Array.isArray(raw)) return [];
  const out: GameGenreId[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const key = entry.trim().toLowerCase();
    const normalized = VALID_GENRE_IDS.has(key)
      ? (key as GameGenreId)
      : LABEL_TO_GENRE_ID[key];
    if (normalized && !out.includes(normalized)) {
      out.push(normalized);
      if (out.length >= MAX_GAME_GENRES) break;
    }
  }
  return out;
}

/**
 * Resolves game genres from explicit `genres` first, falling back to matching
 * legacy `tags` so older Store entries still appear under the right genre menus.
 */
export function resolveItemGameGenres(item: {
  category?: string;
  genres?: readonly string[];
  tags?: readonly string[];
}): GameGenreId[] {
  const explicit = sanitizeGameGenres(item.genres);
  if (explicit.length > 0) return explicit;
  if (item.category !== 'game') return [];
  return sanitizeGameGenres(item.tags);
}
