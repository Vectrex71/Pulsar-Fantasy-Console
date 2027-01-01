import type { HelpChapter } from '../types';

export const COMMUNITY_AND_OPEN_SOURCE_CHAPTERS: HelpChapter[] = [
  {
    id: 'store-and-arcade',
    category: 'community',
    title: 'App Store & Arcade',
    subtitle: 'GitHub-powered community disks and playable handheld arcade',
    appId: 'craft-store',
    sections: [
      {
        id: 'store-overview',
        title: 'How Store & Arcade Work Together',
        tags: ['store', 'arcade', 'github', 'disks', 'download', 'games', 'mobile', 'tablet', 'portrait', 'landscape', 'handheld', 'power switch', 'reset', 'pause'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Both the PULSAR Store and the PULSAR Arcade pull from a single open GitHub repository (Vectrex71/Pulsar-Store). Disks marked for Arcade appear instantly inside the playable Arcade view as well as in the Store catalog.',
          },
          {
            type: 'list',
            items: [
              'Download any game, tool, or asset disk directly onto your virtual desktop or into a folder like DISKS:/Games.',
              'Open a downloaded Store game directly to play, or launch Edit This Disk (DEV Mode) to inspect how it was built and fork your own copy.',
              'On smartphones and tablets, PULSAR opens into the Arcade with both portrait and landscape handheld grips, RESET / PAUSE / PLAY controls, an ON/OFF power slide switch to return to the catalog, and a genre menu.',
              'On desktop and tablet browsers, connected gamepads and keyboard controls work seamlessly (D-Pad = Arrows, A = Space, B = X, C = C — identical on QWERTY, QWERTZ, and AZERTY).',
            ],
          },
          {
            type: 'image',
            src: '/Store.webp',
            alt: 'PULSAR Store showcasing community games and downloadable disks',
            caption: 'PULSAR Store — browse, install & fork community disks from GitHub',
          },
          {
            type: 'actions',
            links: [
              { label: 'Open Store', appId: 'craft-store' },
              { label: 'GitHub Store Repo', href: 'https://github.com/Vectrex71/Pulsar-Store' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'publish-and-exports',
    category: 'community',
    title: 'Publishing & Exports',
    subtitle: 'Share to Store/Arcade or export standalone offline files',
    appId: 'craft-publish',
    sections: [
      {
        id: 'publish-flow',
        title: 'Publishing to the Community Store',
        tags: ['publish', 'submit', 'github issue', 'upload', 'share', 'account'],
        blocks: [
          {
            type: 'paragraph',
            text: 'Use the Publish app to prepare and submit your cartridge or shared asset pack directly to the community catalog. Submissions go through a pre-filled GitHub Issue and automated validation workflow before appearing live in Store and Arcade.',
          },
          {
            type: 'image',
            src: '/Publish.webp',
            alt: 'PULSAR Publish tool preparing a disk submission for Store and Arcade',
            caption: 'Publish — submit your cartridge or asset pack straight to the Store',
          },
          {
            type: 'actions',
            links: [{ label: 'Open Publish', appId: 'craft-publish' }],
          },
        ],
      },
      {
        id: 'export-options',
        title: 'Export Formats (Project Menu)',
        tags: ['export', 'html', 'standalone', 'pwa', 'zip', 'json', 'backup', 'offline'],
        blocks: [
          {
            type: 'specs',
            rows: [
              { label: 'Offline WebApp (.html)', value: '1-File Bundle', detail: 'Double-click to run offline on Windows, macOS, or Linux' },
              { label: 'Offline PWA (.zip)', value: 'Installable Folder', detail: 'Complete offline Progressive Web App package' },
              { label: 'Backup Disk (.pulsar.zip)', value: 'Structured Archive', detail: 'Editable project cartridge backup with assets' },
              { label: 'Backup Disk (.pulsar.json)', value: 'Compact JSON', detail: 'Lightweight shareable disk file' },
              { label: 'Workspace Backup (.pulsar-backup.zip)', value: 'Full OS Backup', detail: 'All projects, shared assets & profile settings' },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'bbs-and-community',
    category: 'community',
    title: 'PULSAR BBS & Community',
    subtitle: 'Retro message board, channels & account policy',
    appId: 'craft-bbs',
    sections: [
      {
        id: 'bbs-overview',
        title: 'PULSAR BBS',
        tags: ['bbs', 'forum', 'chat', 'community', 'account', 'login', 'firestore', 'help board'],
        blocks: [
          {
            type: 'paragraph',
            text: 'PULSAR BBS is the built-in retro bulletin board system for discussing games, sharing work-in-progress tips, asking for help, reporting bugs, and connecting with fellow creators.',
          },
          {
            type: 'callout',
            tone: 'note',
            title: 'When Do You Need an Account?',
            text: 'Building, painting, composing, playing, and backing up to DH0: require zero accounts. You only need to sign in when posting on the PULSAR BBS or publishing to the community Store.',
          },
          {
            type: 'image',
            src: '/BBS.webp',
            alt: 'PULSAR BBS retro bulletin board system with community channels',
            caption: 'PULSAR BBS — discuss builds, ask for help & share progress',
          },
          {
            type: 'actions',
            links: [{ label: 'Open BBS', appId: 'craft-bbs' }],
          },
        ],
      },
    ],
  },
  {
    id: 'open-source',
    category: 'community',
    title: 'Free & Open Source',
    subtitle: 'MIT License, source code, philosophy & feedback',
    sections: [
      {
        id: 'oss-philosophy',
        title: 'Built Open & Subscription-Free',
        tags: [
          'open source',
          'free',
          'mit',
          'license',
          'github',
          'pull request',
          'issues',
          'feedback',
          'email',
          'no subscription',
          'portable',
          'support',
        ],
        blocks: [
          {
            type: 'paragraph',
            text: 'PULSAR is completely free to use with no subscriptions, no paywalls, and no hidden cloud lock-in. Every project, asset, sprite, font, and song stays yours in open, human-readable JSON and standard .MOD formats.',
          },
          {
            type: 'list',
            items: [
              'MIT License: The full source code is open on GitHub — fork it, study it, modify it, and build whatever you like with it.',
              'Zero vendor lock-in: Export games as single-file .html, installable PWA .zip, or plain .pulsar.json / .zip archives.',
              'Community-driven Store & Arcade catalog hosted transparently on GitHub (Vectrex71/Pulsar-Store).',
              'Built with love for retro computing, 16-bit creativity, and accessible game making.',
            ],
          },
          {
            type: 'callout',
            tone: 'note',
            title: 'Source Code & Pull Request Policy',
            text: 'While the codebase is completely open under the MIT License for everyone to use and fork freely, pull requests are intentionally disabled to keep PULSAR cohesive and true to a single clear vision. Bug reports, feature ideas, feedback, and wishes are warmly welcomed via GitHub Issues, the PULSAR BBS, or email (hj.wuethrich@gmail.com) — every message is read and handled personally.',
          },
          {
            type: 'actions',
            links: [
              {
                label: 'GitHub Source Repo',
                href: 'https://github.com/Vectrex71/Pulsar-Fantasy-Console',
              },
              {
                label: 'GitHub Store Repo',
                href: 'https://github.com/Vectrex71/Pulsar-Store',
              },
              {
                label: 'GitHub Issues',
                href: 'https://github.com/Vectrex71/Pulsar-Fantasy-Console/issues',
              },
              { label: 'Open BBS', appId: 'craft-bbs' },
              {
                label: 'Email hj.wuethrich@gmail.com',
                href: 'mailto:hj.wuethrich@gmail.com',
              },
            ],
          },
        ],
      },
    ],
  },
];
