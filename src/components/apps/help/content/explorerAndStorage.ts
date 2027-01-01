import type { HelpChapter } from '../types';

export const EXPLORER_AND_STORAGE_CHAPTERS: HelpChapter[] = [
  {
    id: 'explorer-guide',
    category: 'storage',
    title: 'Explorer & File System',
    subtitle: 'Virtual folders, SYSTEM/ASSETS, DISKS, and Trash',
    appId: 'craft-system',
    sections: [
      {
        id: 'explorer-layout',
        title: 'How Explorer Works',
        tags: ['explorer', 'files', 'folders', 'system', 'assets', 'disks', 'trash', 'drag and drop'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Explorer is the central file manager for PULSAR. It organizes your desktop shortcuts, custom folders, editable game projects, downloaded Store disks, and shared library assets in a single tree.',
          },
          {
            type: 'list',
            items: [
              'DESKTOP: Mirrors folders and items placed on your desktop.',
              'SYSTEM / ASSETS: Shared library bins for Music (.mod), SoundFX, Blocks, Sprites, Backdrops, Wallpaper, Tiles, Fonts, Text, and Samples.',
              'DISKS: Holds your editable projects and installed Store cartridges. Drag any disk onto the Desktop or into a custom folder like DISKS:/Games.',
              'DH0:: Shows your connected local hard disk mirror status and quick sync/import controls.',
              'Trash: Soft-deleted folders and Store cartridges can be restored individually or all at once before emptying.',
            ],
          },
          {
            type: 'image',
            src: '/Explorer.webp',
            alt: 'PULSAR Explorer window showing PULSAR directory tree, SYSTEM, DESKTOP, DISKS, DH0:, and TRASH',
            caption: 'Explorer — browse SYSTEM, DESKTOP, DISKS, mounted DH0: drive & Trash',
          },
          {
            type: 'actions',
            links: [
              { label: 'Open Explorer', appId: 'craft-system' },
              { label: 'Open DH0: Drive', appId: 'craft-drive' },
              { label: 'Open Assets Bin', appId: 'craft-assets' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'storage-architecture',
    category: 'storage',
    title: 'Storage: IndexedDB, localStorage & DH0:',
    subtitle: 'What is saved where, when, and how syncing works',
    appId: 'craft-drive',
    sections: [
      {
        id: 'three-layers',
        title: 'The Three Local Storage Layers',
        tags: ['storage', 'indexeddb', 'localstorage', 'dh0', 'backup', 'zip', 'sync', 'autosave', 'offline'],
        blocks: [
          {
            type: 'paragraph',
            text: 'PULSAR is strictly local-first: your browser always stores your workspace first, even if you never connect a folder on your hard drive. Connecting DH0: adds an automatic mirror onto your real computer.',
          },
          {
            type: 'specs',
            rows: [
              {
                label: '1. localStorage',
                value: 'Lightweight Profile',
                detail: 'Theme, icon grid positions, folder tree, active wallpaper setting, radio prefs, and quick cache.',
              },
              {
                label: '2. IndexedDB',
                value: 'Primary Database',
                detail: 'All editable projects, project properties, shared ASSETS (uploaded wallpapers, .mod music, sprites, fonts), and the DH0: folder handle. Runs automatically without DH0:.',
              },
              {
                label: '3. DH0: Local Folder',
                value: 'Hard Disk Mirror',
                detail: 'Optional real folder on your computer containing desktop-profile.json, projects/*.pulsar.json, and library/*.json.',
              },
              {
                label: '4. ZIP Backup',
                value: 'Portable Archive',
                detail: 'Download or restore your full workspace as a .pulsar-backup.zip file at any time—great for moving between computers or browsers.',
              },
            ],
          },
          {
            type: 'callout',
            tone: 'info',
            title: 'What about the Cloud / Firebase?',
            text: 'Firestore is used exclusively for the PULSAR BBS message board. Your projects, sprites, music, wallpapers, and personal disks are never stored in Firestore.',
          },
        ],
      },
      {
        id: 'dh0-auto-sync',
        title: 'DH0: Auto-Sync Timing',
        tags: ['dh0', 'auto-sync', 'debounce', 'mirror', 'iframe', 'permission', 'hard disk'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Once you mount a folder as DH0: and grant read/write permission in a Chromium desktop browser, mirroring happens fully automatically. Every time your profile, folders, projects, or assets change, PULSAR waits 1.5 seconds (debounce) and writes the updated JSON files to your disk.',
          },
          {
            type: 'list',
            items: [
              'No manual button press needed during normal work—though a manual Sync Now button is available in DH0: and Preferences.',
              'If you clear browser cache or switch machines, re-mount the same DH0: folder to pull everything back.',
              'Inside restricted iframes (such as preview embeds), browsers block direct folder access for security. Open PULSAR in a normal browser tab or installed PWA to use DH0:.',
            ],
          },
        ],
      },
      {
        id: 'store-games-dh0',
        title: 'Downloaded Store Games & Wallpapers',
        tags: ['store games', 'games folder', 'wallpaper', 'custom wallpaper', 'upload', 'dev mode'],
        blocks: [
          {
            type: 'list',
            items: [
              'Downloaded Store Games (e.g., organized in DISKS:/Games): Your installation list, custom folder placement, icon position, and cartridge shell color are saved in desktop-profile.json and mirrored to DH0:.',
              'Game Payload Caching: Untouched Store games load directly from GitHub Store so your hard disk stays clean. The moment you open a Store game in DEV Mode or save it as your own project, it is written as a full editable .pulsar.json inside DH0:/projects/.',
              'Built-in Wallpapers (01–05): Bundled directly with PULSAR and versioned so updates deliver fresh artwork automatically without breaking custom backgrounds.',
              'Custom Wallpapers: Upload via Preferences or drag-and-drop into SYSTEM / ASSETS / Wallpaper. Images are stored locally in IndexedDB as base64 data URLs (max ~1.8 MB)—never uploaded to a server—and are mirrored to DH0: inside library/.',
            ],
          },
        ],
      },
    ],
  },
];
