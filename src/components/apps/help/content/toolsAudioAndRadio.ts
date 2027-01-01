import type { HelpChapter } from '../types';

export const TOOLS_AUDIO_AND_RADIO_CHAPTERS: HelpChapter[] = [
  {
    id: 'music-tracker',
    category: 'audio',
    title: 'Music Tracker & ST-00..ST-115 Samples',
    subtitle: '4-Channel ProTracker-style composer & 10,000+ retro samples',
    appId: 'craft-sound',
    sections: [
      {
        id: 'tracker-overview',
        title: '4-Channel Music Tracker',
        tags: ['music', 'tracker', 'mod', 'protracker', '4 channels', 'patterns', 'song', 'audio'],
        blocks: [
          {
            type: 'paragraph',
            text: 'PULSAR includes a classic 4-channel ProTracker-style music studio. Compose looping background tracks using pattern rows, sample slots, tempo/BPM control, and effects—and import or export genuine .MOD files.',
          },
          {
            type: 'callout',
            tone: 'tip',
            title: 'Bundled Demo Module',
            text: 'A classic demo track (SPACE DEBRIS.MOD) is pre-seeded inside SYSTEM / ASSETS / MUSIC so you can explore real tracker patterns right away.',
          },
          {
            type: 'image',
            src: '/MusicEditor.webp',
            alt: 'PULSAR 4-Channel Music Tracker playing SPACE_DEBRIS with live Quadrascope',
            caption: 'Music Tracker — SPACE_DEBRIS.MOD playing with 4-channel Quadrascope & VU meters',
          },
          {
            type: 'actions',
            links: [{ label: 'Open Music Tracker', appId: 'craft-sound' }],
          },
        ],
      },
      {
        id: 'st-disk-library',
        title: '10,000+ Amiga ST-00 to ST-115 Sample Database',
        tags: ['st-00', 'st-01', 'st-115', 'amiga', 'samples', '10000', 'database', 'floppy', 'instruments', 'syn-tracker'],
        blocks: [
          {
            type: 'paragraph',
            text: 'One of PULSAR’s standout features is its integrated ST-Disk Browser inside Music: a searchable archive of 10,000+ classic retro samples sourced from the legendary Amiga Soundtracker ST-00 through ST-115 floppy disk collection.',
          },
          {
            type: 'list',
            items: [
              'Open Music and switch to the ST-Disks browser tab to browse individual disks (ST-01, ST-02, … up to ST-115) or toggle Search All across the entire library.',
              'Click Preview to audition any bass, drum, pad, synth, or SFX sample at your chosen octave before loading it.',
              'Click Load to drop the sample directly into your active instrument slot.',
              'Samples are downloaded on demand from the Syn-Tracker archive on GitHub/jsDelivr and cached locally in IndexedDB for instant offline reuse.',
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'sfx-and-wave',
    category: 'audio',
    title: 'SFX Generator & Wave Editor',
    subtitle: 'Retro sound effects and custom waveforms',
    appId: 'craft-sfx',
    sections: [
      {
        id: 'sfx-wave-overview',
        title: 'Sound Effects & Waveform Crafting',
        appId: 'craft-wave',
        tags: ['sfx', 'sound effects', 'wave', 'waveform', 'jump', 'coin', 'explosion', 'synth'],
        blocks: [
          {
            type: 'list',
            items: [
              'SFX Generator: Quickly dial in crisp jumps, coins, lasers, hits, power-ups, and explosions and save them straight into your project.',
              'Wave Editor: Draw, edit, preview, and trim raw waveforms and audio samples for custom tracker instruments or unique game effects.',
            ],
          },
          {
            type: 'image',
            src: '/SFXEditor.webp',
            alt: 'PULSAR SFX Generator for procedural retro sound effects',
            caption: 'SFX Generator — dial in jumps, coins, lasers, power-ups & explosions',
          },
          {
            type: 'image',
            src: '/WaveEditor.webp',
            alt: 'PULSAR Wave Editor displaying raw waveform sculpting tools',
            caption: 'Wave Editor — draw, trim & sculpt custom waveforms and samples',
          },
          {
            type: 'actions',
            links: [
              { label: 'Open SFX', appId: 'craft-sfx' },
              { label: 'Open Wave', appId: 'craft-wave' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'live-radio',
    category: 'audio',
    title: 'Live Retro Radio',
    subtitle: 'Built-in chiptune streams, custom stations & credits',
    sections: [
      {
        id: 'how-to-listen',
        title: 'How to Listen While You Build',
        tags: ['radio', 'music', 'stream', 'chiptune', 'taskbar', 'custom station', 'volume'],
        blocks: [
          {
            type: 'paragraph',
            text: 'PULSAR ships with an always-ready Live Radio tuner built right into the taskbar—so you can listen to classic game music and chiptunes while painting, mapping, or scripting.',
          },
          {
            type: 'list',
            items: [
              'Click the Radio button in the taskbar to open the compact tuner drawer.',
              'Press Play/Pause, adjust volume, mute, or switch between built-in stations.',
              'Want your own station? Add up to 24 custom HTTP/HTTPS audio stream URLs—they are saved locally in your browser.',
              'Radio prefs (active station, volume, mute state) persist automatically across visits.',
            ],
          },
        ],
      },
      {
        id: 'radio-sources',
        title: 'Station Credits & Stream Sources',
        tags: ['radio paralax', 'radio-paralax.de', 'classic videogames', 'classic-videogames.de', 'credits', 'stream url'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Live audio is streamed directly from dedicated community retro radio stations. Big thanks to both broadcasters for keeping classic video game and computer music alive:',
          },
          {
            type: 'radioCards',
          },
        ],
      },
    ],
  },
];
