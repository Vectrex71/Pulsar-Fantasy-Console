import type { HelpChapter } from '../types';

export const TOOLS_CORE_CHAPTERS: HelpChapter[] = [
  {
    id: 'tools-creation',
    category: 'tools',
    title: 'Game Creation Tools',
    subtitle: 'Project, Stage, Map, Paint, Hitbox, Assets & Blocks',
    sections: [
      {
        id: 'tool-project',
        title: 'Project Properties',
        tags: ['project', 'properties', 'resolution', 'video mode', 'scenes', 'icon', 'metadata'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Configure your game title, author name, description, disk icon artwork, cartridge shell color, video mode (MODE 0–3), tile size, and multi-scene setup.',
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
        tags: ['stage', 'preview', 'play', 'pause', 'reset', 'parallax', 'gamepad', 'touch', 'hud'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Stage executes your active project in real time at 60 FPS with live updates whenever you edit sprites, maps, hitboxes, or logic. It supports parallax background layers (including continuous drifting clouds), animated tiles, HUD counters, keyboard controls, connected USB/Bluetooth gamepads, and automatic touch controls on mobile & tablet devices.',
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
        tags: ['paint', 'sprite', 'tile', 'backdrop', 'pixel art', 'animation', 'ehb', 'layers', 'color cycle'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Draw crisp sprites, tile sheets, animated frames, and backdrops using the authentic 64-color Extra-Halfbrite palette. Includes layers, animation previews, mirror tools, fill/line/shape tools, and live color cycling ranges.',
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
        tags: ['map', 'tilemap', 'level', 'collision', 'solid', 'layers', 'tiles'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Assemble multi-screen levels from your tile sheets, paint solid walls, hazards, water, platforms, and spawn markers, and switch between scenes seamlessly.',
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
        tags: ['hitbox', 'collision', 'bounds', 'physics', 'sprites', 'tiles'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Fine-tune exact collision boxes for sprites and tiles so platforming, jumping, walls, and pickups feel tight and never glitch or clip.',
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
        tags: ['assets', 'bin', 'sprites', 'tiles', 'music', 'sfx', 'import', 'export'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Inspect and manage every asset inside the currently active project disk—sprites, backdrops, tilemaps, scripts, fonts, music, and sound effects—and drag them to or from the global SYSTEM / ASSETS library.',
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
        tags: ['blocks', 'blockly', 'code', 'logic', 'scripting', 'events', 'variables', 'physics'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Build game logic visually by snapping together event, movement, physics, tile collision, audio, UI, and scene-switching blocks—no boilerplate setup needed.',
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
    sections: [
      {
        id: 'tool-fonts',
        title: 'Fonts (Bitmap Font Forge)',
        tags: ['fonts', 'bitmap font', 'typography', 'text', 'hud', 'glyphs'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Create custom pixel bitmap fonts for crisp retro scores, menus, dialogs, and in-game HUD text, then save them right into your Project Assets or shared Fonts folder.',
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
        tags: ['notes', 'text', 'docs', 'todo', 'design document', 'readme'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Keep design notes, level ideas, credits, or changelogs embedded right inside your project disk.',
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
        tags: ['monitor', 'fps', 'memory', 'performance', 'profiler', 'debug', 'export'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Track live frame rate, active disk stats, copper stops, memory usage, and quick export actions while testing your game.',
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
        tags: ['preferences', 'settings', 'theme', 'wallpaper', 'grid snap', 'crt', 'wobbly', 'trash'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Customize all 9 hardware chassis themes, built-in or uploaded wallpapers, tile-grid snapping, CRT scanlines, Wobbly Windows, Compiz Window Dodge, sound toggle, screensaver, DH0: sync, and ZIP backups. Trash safely holds deleted folders and Store cartridges until restored or permanently emptied.',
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
