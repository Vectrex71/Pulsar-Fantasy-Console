import type { HelpChapter } from '../types';

export const OVERVIEW_AND_SPECS_CHAPTERS: HelpChapter[] = [
  {
    id: 'welcome',
    category: 'overview',
    title: 'Welcome to PULSAR',
    subtitle: 'Virtual retro workstation, game OS & fantasy console',
    heroLogo: 'pulsar',
    sections: [
      {
        id: 'welcome-intro',
        title: 'What is PULSAR?',
        tags: ['pulsar', 'intro', 'overview', 'workstation', 'fantasy console', 'retro'],
        blocks: [
          {
            type: 'paragraph',
            text: 'PULSAR is a browser-based retro home computer, game-making workstation, and arcade console inspired by classic 16-bit European hardware. Every creative tool—Paint, Map Editor, Hitbox, Blocks, 4-Channel Tracker, SFX, Wave, Fonts, Notes, Monitor, Explorer, Store, Publish, and BBS—lives together on one virtual desktop.',
          },
          {
            type: 'callout',
            tone: 'tip',
            title: 'Local-first & Open',
            text: 'You can build, paint, compose, test, and export complete games completely offline with zero account required. Sign-in is only needed when you post in the BBS or publish disks to the public Store.',
          },
          {
            type: 'image',
            src: '/Help.webp',
            alt: 'PULSAR Help Manual window with chapters, tutorials, and searchable A-Z index',
            caption: 'Built-in PULSAR Manual & Help — click any screenshot to enlarge',
          },
          {
            type: 'actions',
            links: [
              { label: 'Open Stage', appId: 'craft-stage' },
              { label: 'Open Explorer', appId: 'craft-system' },
              { label: 'Open Preferences', appId: 'desktop-prefs' },
            ],
          },
        ],
      },
      {
        id: 'desktop-navigation',
        title: 'Desktop, Windows & Controls',
        tags: ['window', 'desktop', 'sidebar', 'taskbar', 'wobbly', 'crt', 'themes', 'shortcuts'],
        blocks: [
          {
            type: 'list',
            items: [
              'Top Menu Bar: Access System actions, Project management, Export/Backup tools, Help Manual, and central Play / Pause / Restart Stage controls.',
              'Left Sidebar Dock: Holds pinned core apps, folders, or docked disks. Drag icons in or out—it automatically packs neatly with zero crooked positions or gaps.',
              'Desktop Tile Grid: Drag freely on the desktop; with Grid Snap enabled, icons snap into a clean 112×88 px tile grid without overlapping.',
              'Taskbar & Start Menu: Switch open windows, open grouped apps, launch Monitor, control Live Radio, and jump into the Screensaver.',
              'Visual Polish: Choose from 9 hardware chassis themes, optional CRT PVM scanlines, Wobbly Windows, Compiz Window Dodge, and 5 built-in Robot Wallpapers.',
            ],
          },
          {
            type: 'shortcuts',
            items: [
              { keys: 'Arrows / WASD', description: 'Move player (D-Pad) in Stage' },
              { keys: 'Space', description: 'Button A — Jump / confirm' },
              { keys: 'X', description: 'Button B — Fire / secondary action' },
              { keys: 'C', description: 'Button C — Interact / beam / open doors' },
              { keys: 'Esc', description: 'Clear icon selection, close menus, or exit Fullscreen' },
              { keys: 'Right-click', description: 'Context menu on desktop, icons, folders, trash, or titlebars' },
              { keys: 'Shift / Ctrl + Click', description: 'Multi-select desktop icons or align in column / row / grid' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'hardware-specs',
    category: 'overview',
    title: 'Hardware Specifications',
    subtitle: 'Video modes, 64-color EHB palette, audio & display contract',
    heroLogo: 'pulsar',
    sections: [
      {
        id: 'video-modes',
        title: 'Display & Video Modes',
        tags: ['hardware', 'specs', 'resolution', '320x240', '256x192', '256x256', '512x384', '4:3', '1:1', 'mode', 'fps', '60hz'],
        blocks: [
          {
            type: 'paragraph',
            text: 'PULSAR renders pixel-crisp tile-aligned stages at 60 Hz VBlank. Every video mode divides evenly by both 8 and 16 pixels and can be selected inside Project Properties.',
          },
          {
            type: 'specs',
            rows: [
              { label: 'MODE 0 (Default)', value: '320×240 (4:3)', detail: '20×15 tiles (16px) — classic retro standard' },
              { label: 'MODE 1', value: '256×192 (4:3)', detail: '16×12 tiles (16px) — compact 8-bit frame' },
              { label: 'MODE 2', value: '256×256 (1:1)', detail: '16×16 tiles (16px) — square pocket & CRT frame' },
              { label: 'MODE 3', value: '512×384 (4:3)', detail: '32×24 tiles (16px) — Hi-Res retro stage' },
              { label: 'Refresh Rate', value: '60 Hz VBlank', detail: 'Fixed-timestep simulation loop' },
              { label: 'Draw & Pseudo-3D', value: '2,400 cmds / frame', detail: '1×1 pixels, draw ring, 3D dot sphere, pseudo-3D road & mini 3D raycast' },
              { label: 'Fullscreen Bezel', value: 'Hardware Framing', detail: 'Exact aspect ratio with metallic PULSAR side rails on 16:9 / ultrawide monitors' },
            ],
          },
        ],
      },
      {
        id: 'ehb-palette',
        title: '64-Color Extra-Halfbrite (EHB) Palette',
        tags: ['ehb', 'palette', '64 colors', 'halfbrite', 'color cycling', 'paint', 'rgb'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Just like classic European 16-bit workstations, PULSAR uses a 64-color Extra-Halfbrite architecture: 32 hand-tuned master colors paired automatically with 32 hardware-halved shadow tones (50% brightness per RGB channel).',
          },
          {
            type: 'specs',
            rows: [
              { label: 'Master Colors', value: 'Indices 0–31', detail: 'Full RGB brightness' },
              { label: 'Halfbrite Shadows', value: 'Indices 32–63', detail: 'Exact 50% darkened twin of each master color' },
              { label: 'Color Cycling', value: 'Live EHB ranges', detail: 'Animate water, fire, and neon gradients without redrawing frames' },
            ],
          },
        ],
      },
      {
        id: 'audio-specs',
        title: 'Audio & Input Architecture',
        tags: ['audio', 'channels', '4-channel', 'tracker', 'gamepad', 'touch', 'mobile', 'tablet'],
        blocks: [
          {
            type: 'specs',
            rows: [
              { label: 'Music Engine', value: '4-Channel Tracker', detail: 'ProTracker-style .MOD synthesis & playback' },
              { label: 'Sample Archive', value: '10,000+ Samples', detail: 'Classic Amiga ST-00 to ST-115 floppy disk library' },
              { label: 'SFX & Wave', value: 'Built-in Synths', detail: 'Retro procedural sound effects & custom waveform editor' },
              { label: 'Live Radio', value: 'Web Streams', detail: 'Chiptune & retro game stations + custom stream URLs' },
              { label: 'Input Devices', value: 'Keyboard · Gamepad · Touch', detail: 'Portrait & landscape handheld deck on mobile/tablet with RESET / PAUSE / PLAY and ON/OFF power switch' },
            ],
          },
        ],
      },
    ],
  },
];
