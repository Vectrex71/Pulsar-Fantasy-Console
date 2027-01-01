# PULSAR

A standalone 16-bit virtual home computer, creative tool workstation, and arcade player that runs entirely in the browser. Inspired by classic European home computers, PULSAR combines a windowed retro desktop with a pixel editor, tilemap & hitbox editors, visual scripting, live stage, 4-channel ProTracker audio, portable disk storage, and zero-login offline persistence.

<img width="2900" height="1207" alt="751414256-35f6a87e-8c90-47b8-9966-65a2a29ff7d3" src="https://github.com/user-attachments/assets/de0d1cb1-a69e-435a-94fa-5343413e350f" />

## Highlights

- **4 Classic 60 Hz Video Modes** — Run and test games, demos, and interactive cartridges in real time with optional CRT scanlines, phosphor aperture mask, and live hot-reload from Paint, Map, and Blocks:
  - `320×240` default `4:3`
  - `256×192` retro `4:3`
  - `256×256` square `1:1`
  - `512×384` Hi-Res `4:3`
- **Authentic EHB-64 Color Palette** — 32 hand-tuned master colors paired with 32 automatic Extra-Halfbrite (50% brightness) shadow tones for 64 colors total, plus real-time color cycling.
- **Integrated Tool Suite**
  - **Explorer & Disks** — Browse virtual drives (`SYSTEM`, `DISKS`, `DESKTOP`, `DH0:`, `TRASH`), organize folders, and manage portable project disks.
  - **Paint** — Edit sprites (`4–128 px`, up to `48 frames`, `16 states`, `8 layers`), map tiles, and multi-layer parallax backdrops with a classic Deluxe Paint-inspired toolbar and EHB-64 swatches.
  - **Map & Hitbox Editors** — Build scrollable `BG + FG` tilemaps (up to `256×128 tiles`, animated tiles, `7 tile zones` incl. `45°` slopes) and pixel-tight collision boxes.
  - **Blocks** — Build game logic visually with Blockly-powered blocks covering movement, physics, cameras, particles, draw/pseudo-3D effects, sensing, audio, and UI.
  - **Stage** — Preview, playtest, capture screenshots, and switch between Dev and Play modes with shared draw and color-cycle kernels matching exported builds.
  - **Assets, Fonts, Notes & Monitor** — Manage project assets, bitmap fonts, project notes, live FPS, copper stops, and memory stats.
  - **Audio Suite** — 4-channel ProTracker `.MOD` music tracker (31 samples, LED filter) and WAV SFX synthesizer.
  - **Store, Publish & BBS** — Browse and remix community disks via the GitHub-powered Store (`Vectrex71/Pulsar-Store`), submit cartridges, and chat on the PULSAR BBS.
- **PULSAR Arcade** — Dedicated mobile & desktop game player featuring compact `4:3` game cards with overlaid metadata, search, genre filters, ratings, local **My Favs** bookmarks (saved in IndexedDB), and a handheld touch deck.
- **Universal Layout-Safe Controls** — Identical physical bindings across `QWERTY`, `QWERTZ`, and `AZERTY`:
  - **Move (D-Pad):** Arrow keys
  - **Button A (Jump / Confirm):** `Space`
  - **Button B (Fire / Secondary):** `X`
  - **Button C (Interact / Beam):** `C`
  - Plus USB/Bluetooth gamepads and portrait/landscape touch controls (`Esc` clears selection, closes menus, or exits Fullscreen).
- **Taskbar Radio Deck** — Built-in slide-out web radio selector with **Radio PARALAX** and **Videogames Classic**, plus custom stream support, VFD equalizer, and live FPS oscilloscope.
- **9 OS Chassis Themes & 15 Animated Wallpapers** — Switch between *Graphite Steel* (default), *Dark Obsidian*, *Retro Beige '87*, *Pixel Slate*, *Slab Dark*, *Slab Cream*, *Slab Sage*, *Classic Bright*, and *Arctic Frost*, paired with 15 procedural retro wallpapers or custom images.
- **Zero-Login Local Storage & Export**
  - Automatic browser persistence via **IndexedDB** (no account required; Firestore is used exclusively for the community BBS)
  - Mountable real local folder as **`DH0:`** (File System Access API where supported)
  - Export projects as **standalone single-file `.html`**, **offline installable PWA `.zip`**, **`.pulsar.zip`**, **`.pulsar.json`**, or **`.pulsar-backup.zip`**
- **Installable PWA** — Ships with a Web App Manifest, service worker caching, offline indicator, and pixel-crisp app icons for desktop, Android, and iOS.

## Hardware Specs & Limits

| Subsystem | Limit / Capability |
| --- | --- |
| **Video output** | `320×240` default 4:3 · `256×192` retro 4:3 · `256×256` square 1:1 · `512×384` Hi-Res 4:3 at `60 Hz` |
| **Color palette** | `EHB-64` — 32 master tones + 32 automatic 50% halfbrite shadows, color cycling |
| **Sprites & anim** | `4–128 px`, up to `48 frames`, `16 states`, `8 paint layers` |
| **Parallax backdrops** | Up to `640×640 px`, `4 parallax layers` per scene |
| **Scenes & assets** | `64 scenes` and `256 assets` per project (sprites, tiles, audio, backdrops, fonts, text/code) |
| **Scrollable maps** | Up to `256×128 tiles` (`4096×2048 px`), `2 layers` (`BG + FG`), `128` animated tiles/map |
| **Physics & actors** | `512 objects` per scene, moving platforms, `7 tile zones` (`6` special incl. `45°` slopes) |
| **Logic & controls** | Visual blocks (`~500 KB` per scene), Arrows + `Space / X / C`, mouse, USB/BT gamepads, touch deck |
| **Draw & Pseudo-3D** | `2,400 cmds/frame`, crisp `1×1` pixels, draw ring, 3D dot sphere, pseudo-3D road & mini 3D raycast |
| **Audio chip** | 4-ch ProTracker `.MOD` (31 samples, LED filter, `~900 KB`) + WAV SFX (`~96 KB`) |
| **Storage & export** | IndexedDB + mountable `DH0:`; `.html`, offline PWA `.zip`, `.pulsar.json`, `.pulsar.zip`, `.pulsar-backup.zip` |

## Default First-Run Experience

New visitors land on the PULSAR overview page and can launch directly into the workstation, jump straight into the playable **Pixel Runner** starter demo, or open **PULSAR Arcade**. On first boot, the desktop starts with:

- **Theme:** Graphite Steel (`graphite-dark`)
- **Wallpaper:** PULSAR Robot Wallpaper 03 (bundled custom image)
- **Pinned Shortcuts:** Explorer, Project, Stage, Map, Paint, Assets, Blocks, Sound, and Trash
- **Windows:** Clean desktop (no windows opened automatically)

You can return to the landing page at any time via **System → Overview / Landing Page**, or pass `?view=os` / `#os` to boot directly into the desktop (or `?view=arcade` for the Arcade view).

## Tech Stack

- **UI & Framework:** React 19, TypeScript, Vite 8
- **Styling:** Tailwind CSS v4, custom CSS chassis theme variables, `Jersey 10` pixel typography
- **Visual Scripting:** Blockly
- **Motion & Icons:** Motion, Lucide React
- **Archives & Storage:** IndexedDB, `fflate` (ZIP packaging), File System Access API (`DH0:`)
- **Community BBS:** Firebase Firestore
- **PWA & Testing:** `vite-plugin-pwa` (Workbox service worker), Vitest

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
├── App.tsx                  # Root shell switching between Landing Page, Arcade, and OS
├── PulsarDesktopApp.tsx     # Main desktop workstation orchestrator
├── index.css                # 9 OS chassis themes, CRT/scanline rules, landing utilities
├── engine/                  # Shared minifier-safe draw & color-cycle kernels (Stage + PWA parity)
├── components/
│   ├── arcade/              # PULSAR Arcade catalog, My Favs bookmarks & Handheld player
│   ├── landing/             # Product landing page with screenshots, specs & EHB-64 inspector
│   ├── os/                  # Top bar, taskbar radio deck, dock, windows, boot splash, PWA UI
│   └── apps/                # Paint, Stage, Map, Hitbox, Blocks, Explorer, Store, BBS, Help, etc.
├── lib/                     # EHB-64 palette, IndexedDB & storage adapter, radio stations, starter demo
├── os/                      # Window manager, cartridge format, PWA/ZIP exporters, runtime scripts
├── modules/tools/           # Lazy-loaded Store tools (Palette Mixer, Font Forge, Copper Lab, Launcher)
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
