import type { HelpChapter } from '../types';

export const TOOLS_CORE_CHAPTERS: HelpChapter[] = [
  {
    id: 'tools-creation',
    category: 'tools',
    title: 'Game Creation Tools',
    subtitle: 'Project, Stage, Map, Paint, Hitbox, Assets & Blocks',
    appId: 'craft-stage',
    sections: [
      {
        id: 'tool-project',
        title: 'Project Properties',
        appId: 'craft-project',
        tags: ['project', 'properties', 'resolution', 'video mode', 'scenes', 'icon', 'metadata'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Configure your game title, author name, description, disk icon artwork, cartridge shell color, video mode (MODE 0–3), tile size, and multi-scene setup.',
          },
          {
            type: 'image',
            src: '/ProjectManager.webp',
            alt: 'Project Properties window showing resolution, metadata, and scene settings',
            caption: 'Project Properties — configure disk metadata, icon artwork & video mode',
          },
          {
            type: 'actions',
            links: [{ label: 'Open Project', appId: 'craft-project' }],
          },
        ],
      },
      {
        id: 'tool-stage',
        title: 'Stage (Live Preview & Play)',
        appId: 'craft-stage',
        tags: ['stage', 'preview', 'play', 'pause', 'reset', 'parallax', 'gamepad', 'touch', 'hud'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Stage executes your active project in real time at 60 FPS with live updates whenever you edit sprites, maps, hitboxes, or logic. It supports parallax background layers (including continuous drifting clouds), animated tiles, HUD counters, keyboard controls, connected USB/Bluetooth gamepads, and adaptive portrait/landscape touch controls with RESET / PAUSE / PLAY on mobile & tablet devices. Keyboard input only goes to the currently focused window so background editors like Paint or Map stay still while playtesting.',
          },
          {
            type: 'image',
            src: '/Stage.webp',
            alt: 'PULSAR Stage running the Pixel Runner platformer demo at 60 FPS',
            caption: 'Stage — live 60 FPS preview running Pixel Runner',
          },
          {
            type: 'actions',
            links: [{ label: 'Open Stage', appId: 'craft-stage' }],
          },
        ],
      },
      {
        id: 'tool-paint',
        title: 'Paint (64-Color EHB Studio)',
        appId: 'craft-paint',
        tags: ['paint', 'sprite', 'tile', 'backdrop', 'pixel art', 'animation', 'ehb', 'layers', 'color cycle'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Draw crisp sprites, tile sheets, animated frames, and backdrops using the authentic 64-color Extra-Halfbrite palette. Includes layers, animation previews, mirror tools, fill/line/shape tools, and live color cycling ranges.',
          },
          {
            type: 'image',
            src: '/Paint.webp',
            alt: 'PULSAR Paint editor showing a 16x16 robot sprite and the 64-color EHB palette',
            caption: 'Paint — sprite animation frames, onion skinning & EHB-64 palette',
          },
          {
            type: 'actions',
            links: [{ label: 'Open Paint', appId: 'craft-paint' }],
          },
        ],
      },
      {
        id: 'tool-map',
        title: 'Map Editor',
        appId: 'craft-map',
        tags: ['map', 'tilemap', 'level', 'collision', 'solid', 'layers', 'tiles'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Assemble multi-screen levels from your tile sheets, paint solid walls, hazards, water, platforms, and spawn markers, and switch between scenes seamlessly.',
          },
          {
            type: 'image',
            src: '/MapEditor.webp',
            alt: 'PULSAR Map Editor displaying collision zones, actors, triggers, and minimap',
            caption: 'Map Editor — tile layers, collision zones, triggers & live minimap',
          },
          {
            type: 'actions',
            links: [{ label: 'Open Map Editor', appId: 'craft-map' }],
          },
        ],
      },
      {
        id: 'tool-hitbox',
        title: 'Hitbox Editor',
        appId: 'craft-hitbox',
        tags: ['hitbox', 'collision', 'bounds', 'physics', 'sprites', 'tiles'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Fine-tune exact collision boxes for sprites and tiles so platforming, jumping, walls, and pickups feel tight and never glitch or clip.',
          },
          {
            type: 'image',
            src: '/HitBoxEditor.webp',
            alt: 'PULSAR Hitbox Editor adjusting sprite collision bounds and anchors',
            caption: 'Hitbox Editor — precise per-sprite collision bounds and anchors',
          },
          {
            type: 'actions',
            links: [{ label: 'Open Hitbox', appId: 'craft-hitbox' }],
          },
        ],
      },
      {
        id: 'tool-assets',
        title: 'Assets (Project Bin)',
        appId: 'craft-assets',
        tags: ['assets', 'bin', 'sprites', 'tiles', 'music', 'sfx', 'import', 'export'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Inspect and manage every asset inside the currently active project disk—sprites, backdrops, tilemaps, scripts, fonts, music, and sound effects—and drag them to or from the global SYSTEM / ASSETS library.',
          },
          {
            type: 'image',
            src: '/Assets.webp',
            alt: 'PULSAR Assets bin listing sprites, tiles, music, and SFX inside a project disk',
            caption: 'Assets Bin — manage every sprite, backdrop, font & audio file in your project',
          },
          {
            type: 'actions',
            links: [{ label: 'Open Assets', appId: 'craft-assets' }],
          },
        ],
      },
      {
        id: 'tool-blocks',
        title: 'Blocks (Visual Scripting)',
        appId: 'craft-blocks',
        tags: ['blocks', 'blockly', 'code', 'logic', 'scripting', 'events', 'variables', 'physics', 'draw', 'pixel', 'ring', 'dot sphere', 'pseudo-3d', 'road', 'raycast', '2400'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Build game logic visually by snapping together event, movement, physics, tile collision, audio, UI, drawing, and scene-switching blocks—no boilerplate setup needed.',
          },
          {
            type: 'list',
            items: [
              'Fast Draw Engine: Up to 2,400 draw commands per frame with crisp 1×1 pixel plotting and low memory overhead for 60 FPS even on modest Chromebooks.',
              'Demoscene & Pseudo-3D Blocks: Built-in draw ring, 3D dot sphere (with rotating equator text & beacons), pseudo-3D road (OutRun/Lotus scanline style), and mini 3D raycast (DDA room renderer reading your live tilemap).',
            ],
          },
          {
            type: 'image',
            src: '/CodeBlockEditor.webp',
            alt: 'PULSAR Blocks visual scripting workspace with event, motion, and HUD scripts',
            caption: 'Blocks — visual scripting organized by Global, Controls, Enemies & HUD tabs',
          },
          {
            type: 'actions',
            links: [{ label: 'Open Blocks', appId: 'craft-blocks' }],
          },
        ],
      },
    ],
  },
  {
    id: 'tools-utility',
    category: 'tools',
    title: 'Utility & System Tools',
    subtitle: 'Fonts, Notes, Monitor, Preferences & Trash',
    appId: 'desktop-prefs',
    sections: [
      {
        id: 'tool-fonts',
        title: 'Fonts (Bitmap Font Forge)',
        appId: 'craft-fonts',
        tags: ['fonts', 'bitmap font', 'typography', 'text', 'hud', 'glyphs'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Create custom pixel bitmap fonts for crisp retro scores, menus, dialogs, and in-game HUD text, then save them right into your Project Assets or shared Fonts folder.',
          },
          {
            type: 'image',
            src: '/Fonts.webp',
            alt: 'PULSAR Bitmap Font editor for creating custom retro HUD glyphs',
            caption: 'Fonts — craft crisp pixel bitmap fonts for HUDs, scores & menus',
          },
          {
            type: 'actions',
            links: [{ label: 'Open Fonts', appId: 'craft-fonts' }],
          },
        ],
      },
      {
        id: 'tool-notes',
        title: 'Notes (Project Text)',
        appId: 'craft-text',
        tags: ['notes', 'text', 'docs', 'todo', 'design document', 'readme'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Keep design notes, level ideas, credits, or changelogs embedded right inside your project disk.',
          },
          {
            type: 'image',
            src: '/Notes.webp',
            alt: 'PULSAR Notes editor storing design documents and credits inside a project disk',
            caption: 'Notes — store design docs, TODO lists & credits right inside the cartridge',
          },
          {
            type: 'actions',
            links: [{ label: 'Open Notes', appId: 'craft-text' }],
          },
        ],
      },
      {
        id: 'tool-monitor',
        title: 'Monitor (FPS & State Profiler)',
        appId: 'craft-monitor',
        tags: ['monitor', 'fps', 'memory', 'performance', 'profiler', 'debug', 'export'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Track live frame rate, active disk stats, copper stops, memory usage, and quick export actions while testing your game.',
          },
          {
            type: 'image',
            src: '/Monitor.webp',
            alt: 'PULSAR Monitor profiler displaying live FPS, memory, and disk telemetry',
            caption: 'Monitor — live FPS, disk telemetry & performance profiler',
          },
          {
            type: 'actions',
            links: [{ label: 'Open Monitor', appId: 'craft-monitor' }],
          },
        ],
      },
      {
        id: 'tool-prefs',
        title: 'Preferences & Trash',
        appId: 'desktop-prefs',
        tags: ['preferences', 'settings', 'theme', 'wallpaper', 'grid snap', 'crt', 'wobbly', 'trash'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Customize all 9 hardware chassis themes, built-in or uploaded wallpapers, tile-grid snapping, CRT scanlines, Wobbly Windows, Compiz Window Dodge, sound toggle, screensaver, DH0: sync, and ZIP backups. Trash safely holds deleted folders and Store cartridges until restored or permanently emptied.',
          },
          {
            type: 'image',
            src: '/Preferences.webp',
            alt: 'PULSAR Preferences showing chassis themes, wallpapers, parallax starfield, screensaver, and CRT settings',
            caption: 'Preferences — themes, wallpapers, starfield effects, screensaver & display options',
          },
          {
            type: 'image',
            src: '/Trashbin.webp',
            alt: 'PULSAR Trash window with Restore All and Empty Trash controls',
            caption: 'Trash — safely recover deleted folders and Store cartridges before emptying',
          },
          {
            type: 'actions',
            links: [
              { label: 'Open Preferences', appId: 'desktop-prefs' },
              { label: 'Open Trash', appId: 'craft-trash' },
            ],
          },
        ],
      },
    ],
  },
];
