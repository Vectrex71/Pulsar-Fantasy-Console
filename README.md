# PULSAR
<img width="2900" height="1207" alt="751414256-35f6a87e-8c90-47b8-9966-65a2a29ff7d3" src="https://github.com/user-attachments/assets/de0d1cb1-a69e-435a-94fa-5343413e350f" />

A standalone 16-bit virtual home computer and creative tool workstation that runs entirely in the browser. Inspired by classic European home computers, PULSAR combines a windowed retro desktop with a pixel editor, visual scripting, live stage, audio tools, portable disk storage, and zero-login offline persistence.

<img width="2900" height="1207" alt="Screenshot_2026-12-21_12 47 21_e4225c9b" src="https://github.com/user-attachments/assets/35f6a87e-8c90-47b8-9966-65a2a29ff7d3" />

## Highlights

- **640×360 Widescreen Stage (60 Hz)** — Run and test games, demos, and interactive cartridges in real time with optional CRT scanlines, phosphor aperture mask, and live hot-reload from Paint and Blocks.
- **Authentic EHB-64 Color Palette** — 32 hand-tuned master colors paired with 32 Extra-Halfbrite (50% brightness) shadow tones for 64 colors total.
- **Integrated Tool Suite**
  - **Explorer & Disks** — Browse virtual drives (`SYSTEM`, `DISKS`, `DESKTOP`, `DH0:`, `TRASH`), organize folders, and manage project disks.
  - **Paint** — Edit sprites, map tiles, and multi-layer parallax backdrops with a classic Deluxe Paint-inspired toolbar and EHB-64 swatches.
  - **Blocks** — Build game logic visually with Blockly-powered blocks covering movement, physics, cameras, particles, sensing, audio, and UI.
  - **Stage** — Preview, playtest, capture screenshots, and switch between Dev and Play modes.
  - **Assets, Fonts, Notes & Audio** — Manage project assets, bitmap fonts, project notes, sound effects, and 4-channel chiptune music.
- **Taskbar Radio Deck** — Built-in slide-out web radio selector with **Radio PARALAX** and **Videogames Classic**, plus a VFD equalizer and live FPS oscilloscope.
- **Six OS Chassis Themes & Wobbly Windows** — Switch between *Retro Beige '87* (default), *Dark Obsidian*, *Pixel Studio Slate*, *Slab Dark*, *Slab Cream*, and *Slab Sage*, complete with cooling louvers, notched window titlebar ribs, and toggleable spring-physics wobbly window dragging.
- **Zero-Login Local Storage & Export**
  - Automatic browser persistence via **IndexedDB**
  - Mountable real local folder as **`DH0:`** (File System Access API where supported)
  - Export projects as **single-file offline `.html`**, **installable offline PWA `.zip`**, **`.pulsar.zip`**, or **`.craft.json`**
  - GitHub-powered Cartridge Store for browsing and remixing community disks
- **Installable PWA** — Ships with a Web App Manifest, service worker caching, offline indicator, and pixel-crisp app icons for desktop, Android, and iOS.

## Default First-Run Experience

New visitors land on the PULSAR overview page and can launch directly into the workstation or jump straight into the playable **Pixel Runner** starter demo. On first boot, the desktop starts clean with:

- **Theme:** Retro Beige '87 (`retro-beige`)
- **Wallpaper:** Raster Horizon (`synthwave-horizon`, parallax starfield disabled)
- **Windows:** Empty desktop (no windows opened automatically)
- **App Dock:** Left sidepanel expanded and pinned open

You can return to the landing page at any time via **System → Overview / Landing Page**, or pass `?view=os` / `#os` to boot directly into the desktop.

## Tech Stack

- **UI & Framework:** React 19, TypeScript, Vite 8
- **Styling:** Tailwind CSS v4, custom CSS chassis theme variables
- **Visual Scripting:** Blockly
- **Motion & Icons:** Motion, Lucide React
- **PWA:** `vite-plugin-pwa` (Workbox service worker + auto-update)

## Getting Started

```bash
# Install dependencies
npm install

# Run the production build and preview server on port 3000
npm run dev

# Or run the Vite dev server with HMR
npm run dev:hmr
```

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Builds with Vite and starts the preview server on port `3000` |
| `npm run dev:hmr` | Starts the Vite development server with HMR |
| `npm run build` | Builds the production bundle into `dist/` |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) |
| `npm run test` | Runs Vitest unit tests |
| `npm run clean` | Removes build output |

## Project Structure

```text
src/
├── App.tsx                  # Root shell switching between Landing Page and OS
├── index.css                # 6 OS chassis themes, CRT/scanline rules, landing utilities
├── components/
│   ├── landing/             # Product landing page with live screenshots & EHB-64 inspector
│   ├── os/                  # Top bar, taskbar radio deck, dock, windows, boot splash, PWA UI
│   └── apps/                # Paint, Stage, Blocks, Explorer, Preferences, Assets, Sound, etc.
├── lib/                     # EHB-64 palette, storage adapter, radio stations, starter demo
├── os/                      # Window manager, cartridge format, PWA/ZIP exporters, hooks
├── modules/tools/           # Lazy-loaded Store tools (Palette Mixer, Font Forge, Copper Lab)
└── types/                   # Shared TypeScript definitions
```

## Radio Stream Attribution

- **Radio PARALAX** — C64, 16-bit, and chiptune classics (`https://ssl.radio-paralax.de:8443/;`)
- **Videogames Classic** — Classic video game soundtracks (`https://lead-server.de:1551/stream/2/`)

## Support

If you enjoy PULSAR and want to support independent development:

- [Buy Me a Coffee](https://buymeacoffee.com/hj_wuethrich)

## License

MIT License. See the repository license file for details.
