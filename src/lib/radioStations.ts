import radioParalaxLogo from '../assets/radio/radio-paralax.png?inline';
import videogamesClassicLogo from '../assets/radio/videogames-classic.png?inline';

export interface RadioStation {
  id: string;
  name: string;
  streamUrl: string;
  genre: string;
  subtitle: string;
  artworkUrl?: string;
  accentColor: string;
  bandLabel: string;
  isCustom?: boolean;
}

export const BUILTIN_RADIO_STATIONS: RadioStation[] = [
  {
    id: 'radio-paralax',
    name: 'Radio PARALAX',
    streamUrl: 'https://ssl.radio-paralax.de:8443/;',
    genre: 'Chiptune · Retro Gaming',
    subtitle: 'C64, 16-Bit & Chiptune Classics · radio-paralax.de',
    artworkUrl: radioParalaxLogo,
    accentColor: '#0B6AA2',
    bandLabel: 'FM 64.0',
  },
  {
    id: 'videogames-classic',
    name: 'Videogames Classic',
    streamUrl: 'https://lead-server.de:1551/stream/2/',
    genre: 'Retro · Video Game Music',
    subtitle: 'Classic Game Soundtracks · lead-server.de',
    artworkUrl: videogamesClassicLogo,
    accentColor: '#D95D11',
    bandLabel: 'FM 92.4',
  },
];

const CUSTOM_STATIONS_STORAGE_KEY = 'craft_os_radio_custom_stations_v1';
const RADIO_PREFS_STORAGE_KEY = 'craft_os_radio_prefs_v1';

export interface RadioPrefs {
  activeStationId: string;
  volume: number;
  muted: boolean;
}

const DEFAULT_RADIO_PREFS: RadioPrefs = {
  activeStationId: 'radio-paralax',
  volume: 0.72,
  muted: false,
};

export function isValidRadioStreamUrl(rawUrl: string): boolean {
  try {
    const trimmed = rawUrl.trim();
    if (!trimmed || trimmed.length > 512) return false;
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function loadCustomRadioStations(): RadioStation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_STATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result: RadioStation[] = [];
    for (const item of parsed.slice(0, 24)) {
      if (!item || typeof item !== 'object') continue;
      const id = typeof item.id === 'string' && item.id.trim().length > 0 ? item.id.trim().slice(0, 64) : '';
      const name = typeof item.name === 'string' ? item.name.trim().slice(0, 48) : '';
      const streamUrl = typeof item.streamUrl === 'string' ? item.streamUrl.trim() : '';
      if (!id || !name || !isValidRadioStreamUrl(streamUrl)) continue;
      const genre =
        typeof item.genre === 'string' && item.genre.trim().length > 0
          ? item.genre.trim().slice(0, 40)
          : 'Web Radio';
      const subtitle =
        typeof item.subtitle === 'string' && item.subtitle.trim().length > 0
          ? item.subtitle.trim().slice(0, 80)
          : new URL(streamUrl).hostname;
      const artworkUrl =
        typeof item.artworkUrl === 'string' &&
        (item.artworkUrl.startsWith('data:image/') || item.artworkUrl.startsWith('/assets/'))
          ? item.artworkUrl
          : undefined;
      const accentColor =
        typeof item.accentColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(item.accentColor)
          ? item.accentColor
          : '#0B6AA2';
      const bandLabel =
        typeof item.bandLabel === 'string' && item.bandLabel.trim().length > 0
          ? item.bandLabel.trim().slice(0, 12)
          : 'WEB';
      result.push({
        id,
        name,
        streamUrl,
        genre,
        subtitle,
        artworkUrl,
        accentColor,
        bandLabel,
        isCustom: true,
      });
    }
    return result;
  } catch {
    return [];
  }
}

export function saveCustomRadioStations(stations: RadioStation[]): void {
  if (typeof window === 'undefined') return;
  try {
    const customOnly = stations.filter((s) => s.isCustom).slice(0, 24);
    window.localStorage.setItem(CUSTOM_STATIONS_STORAGE_KEY, JSON.stringify(customOnly));
  } catch {
    // ignore quota errors
  }
}

export function loadRadioPrefs(): RadioPrefs {
  if (typeof window === 'undefined') return DEFAULT_RADIO_PREFS;
  try {
    const raw = window.localStorage.getItem(RADIO_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_RADIO_PREFS;
    const parsed = JSON.parse(raw) as Partial<RadioPrefs>;
    return {
      activeStationId:
        typeof parsed.activeStationId === 'string' && parsed.activeStationId.trim().length > 0
          ? parsed.activeStationId
          : DEFAULT_RADIO_PREFS.activeStationId,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : DEFAULT_RADIO_PREFS.volume,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
    };
  } catch {
    return DEFAULT_RADIO_PREFS;
  }
}

export function saveRadioPrefs(prefs: RadioPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RADIO_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}
