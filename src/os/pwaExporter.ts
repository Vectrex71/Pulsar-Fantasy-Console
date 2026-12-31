// PULSAR Standalone Offline WebApp & Installable PWA Bundle Exporter
// Generates 100% self-contained 640x360 · 60Hz · EHB-64 builds that run offline
// on Windows, macOS, and Linux without PULSAR (ready for PWA install or EXE/Steam wrapping).

import { EHB_PALETTE } from '../lib/ehbPalette';
import { COMPRESSED_LAYER_PREFIX, expandLayerRleToLegacy } from '../lib/layerCodec';
import {
  serializeCartridgeV1,
  slugifyFilename,
  type CraftCartridgeFileV1,
} from './cartridgeFormat';
import { buildOfflineRuntimeScript } from './pwaRuntimeScript';
import type { CraftCartridge } from '../types/craft';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

/** Generate a crisp 512x512 SVG app icon rendered from disk cover art or the EHB-64 sprite. */
function buildCartridgeIconSvg(cartridge: CraftCartridge): string {
  const coverUrl = cartridge.projectConfig?.iconDataUrl;
  if (coverUrl && /^data:image\/(png|jpeg|webp);base64,/.test(coverUrl)) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="#141c28"/>
  <defs><clipPath id="c"><rect x="32" y="32" width="448" height="448" rx="68"/></clipPath></defs>
  <image href="${escapeHtml(coverUrl)}" x="32" y="32" width="448" height="448" preserveAspectRatio="xMidYMid slice" clip-path="url(#c)" />
  <rect x="20" y="20" width="472" height="472" rx="80" fill="none" stroke="#38bdf8" stroke-width="10"/>
</svg>`;
  }

  const size = cartridge.spriteSize;
  const cell = Math.floor(384 / size);
  const offset = Math.floor((512 - cell * size) / 2);
  const rects: string[] = [];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = cartridge.spritePixels[y * size + x];
      if (idx >= 0 && idx < EHB_PALETTE.length) {
        rects.push(
          `<rect x="${offset + x * cell}" y="${offset + y * cell}" width="${cell}" height="${cell}" fill="${EHB_PALETTE[idx].hex}"/>`
        );
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" shape-rendering="crispEdges">
  <rect width="512" height="512" rx="96" fill="#141c28"/>
  <rect x="20" y="20" width="472" height="472" rx="80" fill="#1e293b" stroke="#38bdf8" stroke-width="10"/>
  ${rects.join('\n  ')}
</svg>`;
}

/** Build the 100% self-contained offline 60Hz VBlank HTML5 WebApp / PWA entry file. */
export function buildStandaloneWebAppHtml(
  cartridge: CraftCartridge,
  copperStops: number[],
  authorName = 'PULSAR Creator',
  options: { pwaBundleMode?: boolean } = {}
): string {
  const fileV1: CraftCartridgeFileV1 = serializeCartridgeV1(cartridge, copperStops, authorName);
  const expandLayers = (
    layers: Array<{ id: string; name: string; visible: boolean; pixelsRle: string }> | undefined,
    expectedLen: number
  ) =>
    layers?.map((l) =>
      l.pixelsRle?.startsWith(COMPRESSED_LAYER_PREFIX)
        ? { ...l, pixelsRle: expandLayerRleToLegacy(l.pixelsRle, expectedLen) }
        : l
    );
  const spriteLen = Math.max(1, fileV1.sprite.size * fileV1.sprite.size);
  const exportFileV1: CraftCartridgeFileV1 = {
    ...fileV1,
    sprite: {
      ...fileV1.sprite,
      layers: expandLayers(fileV1.sprite.layers, spriteLen),
    },
    ...(fileV1.backdrop
      ? {
          backdrop: {
            ...fileV1.backdrop,
            layers:
              expandLayers(fileV1.backdrop.layers, fileV1.backdrop.width * fileV1.backdrop.height) ??
              fileV1.backdrop.layers,
          },
        }
      : {}),
    ...(fileV1.assets
      ? {
          assets: fileV1.assets.map((a) => {
            const len = Math.max(
              1,
              (a.width ?? fileV1.sprite.size) * (a.height ?? fileV1.sprite.size)
            );
            return {
              ...a,
              ...(a.layers ? { layers: expandLayers(a.layers, len) } : {}),
              ...(a.frames ? { frames: a.frames.map((fr) => expandLayers(fr, len) ?? fr) } : {}),
            };
          }),
        }
      : {}),
  };
  const stageW = Math.max(160, Math.min(640, Math.trunc(cartridge.projectConfig?.stageWidth ?? 640)));
  const stageH = Math.max(90, Math.min(360, Math.trunc(cartridge.projectConfig?.stageHeight ?? 360)));
  const titleEsc = escapeHtml(fileV1.meta.title);
  const authorEsc = escapeHtml(fileV1.meta.author);
  const paletteHex = EHB_PALETTE.map((c) => c.hex);
  const iconSvg = buildCartridgeIconSvg(cartridge);
  const inlineIconUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconSvg)}`;

  const manifestLink = options.pwaBundleMode
    ? `<link rel="manifest" href="./manifest.webmanifest" />
  <link rel="icon" type="image/svg+xml" href="./icon.svg" />`
    : `<link rel="icon" type="image/svg+xml" href="${inlineIconUri}" />`;

  const swRegistration = options.pwaBundleMode
    ? `if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#141c28" />
  <meta name="description" content="${titleEsc} — Built with PULSAR (${stageW}x${stageH} · 60Hz · EHB-64)" />
  <title>${titleEsc}</title>
  ${manifestLink}
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%; height: 100%; overflow: hidden;
      background: #101622; color: #e2e8f0;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      user-select: none;
    }
    .shell {
      display: flex; flex-direction: column; align-items: center; gap: 10px;
      padding: 12px; max-width: 100vw; max-height: 100vh;
    }
    .screen-frame {
      position: relative;
      background: #0b1019; border: 2px solid #334155; border-radius: 10px;
      padding: 6px; box-shadow: 0 18px 40px rgba(0,0,0,0.55);
      display: flex; align-items: center; justify-content: center;
    }
    .screen-stage { position: relative; display: flex; overflow: hidden; border-radius: 4px; }
    canvas {
      display: block; background: #10141f;
      image-rendering: pixelated; image-rendering: crisp-edges;
    }
    .crt-overlay {
      display: none; pointer-events: none; position: absolute; inset: 0;
      background-image:
        repeating-linear-gradient(180deg, rgba(0,0,0,0) 0px, rgba(0,0,0,0) 2px, rgba(0,0,0,0.28) 2px, rgba(0,0,0,0.28) 3px),
        repeating-linear-gradient(90deg, rgba(255,64,64,0.045) 0px, rgba(255,64,64,0.045) 1px, rgba(64,255,128,0.04) 1px, rgba(64,255,128,0.04) 2px, rgba(64,160,255,0.05) 2px, rgba(64,160,255,0.05) 3px);
      box-shadow: inset 0 0 18px rgba(0,0,0,0.62);
    }
    body.is-crt canvas { filter: brightness(1.06) contrast(1.08) saturate(1.12); }
    body.is-crt .crt-overlay { display: block; }
    .hud {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      width: 100%; font-size: 11px; color: #94a3b8;
    }
    .controls { display: flex; align-items: center; gap: 6px; }
    button {
      background: #1e293b; color: #e2e8f0; border: 1px solid #334155;
      border-radius: 6px; padding: 4px 8px; font: inherit; font-size: 11px;
      cursor: pointer;
    }
    button:hover { background: #334155; color: #fff; }
    button.active { background: #0369a1; border-color: #38bdf8; color: #fff; }
    body.is-fs { background: #090d14; }
    body.is-fs .shell { padding: 0; gap: 0; width: 100vw; height: 100vh; justify-content: center; }
    body.is-fs .screen-frame { border: 0; border-radius: 0; padding: 0; box-shadow: none; background: transparent; }
    body.is-fs .screen-stage { border-radius: 0; }
    body.is-fs .hud { display: none; }
  </style>
</head>
<body>
  <div class="shell">
    <div class="screen-frame">
      <div class="screen-stage">
        <canvas id="craft-screen" width="${stageW}" height="${stageH}"></canvas>
        <div class="crt-overlay" aria-hidden="true"></div>
      </div>
    </div>
    <div class="hud">
      <span>${titleEsc} · by ${authorEsc} · ${stageW}×${stageH} · 60Hz</span>
      <div class="controls">
        <button id="btn-crt" type="button">CRT</button>
        <button id="btn-1x" type="button">1×</button>
        <button id="btn-2x" type="button">2×</button>
        <button id="btn-fit" type="button" class="active">Fit</button>
        <button id="btn-fs" type="button">Fullscreen (F)</button>
      </div>
    </div>
  </div>
  <script>
  (function () {
    const CARTRIDGE = ${safeJsonForScript(exportFileV1)};
    const PALETTE = ${safeJsonForScript(paletteHex)};
    ${buildOfflineRuntimeScript()}
    ${swRegistration}
  })();
  </script>
</body>
</html>
`;


}

// ============================================================================
// Pure TypeScript Zero-Dependency PKZIP Store Archive Builder (CRC32 + ZIP)
// ============================================================================
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipBlob(files: { name: string; content: string }[]): Blob {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = encoder.encode(file.content);
    const checksum = crc32(dataBytes);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Compression method: 0 (store)
    lv.setUint16(10, 0, true); // Mod time
    lv.setUint16(12, 0, true); // Mod date
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // Method: store
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralChunks.reduce((sum, c) => sum + c.length, 0);
  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true); // End of central directory signature
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const allChunks = [...localChunks, ...centralChunks, endRecord];
  const totalBytes = allChunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const output = new Uint8Array(new ArrayBuffer(totalBytes));
  let writeOffset = 0;
  for (const chunk of allChunks) {
    output.set(chunk, writeOffset);
    writeOffset += chunk.length;
  }

  return new Blob([output], {
    type: 'application/zip',
  });
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadCartridgeV1File(
  cartridge: CraftCartridge,
  copperStops: number[],
  authorName?: string
): string {
  const file = serializeCartridgeV1(cartridge, copperStops, authorName);
  const filename = `${slugifyFilename(cartridge.title)}.pulsar.json`;
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
  triggerBlobDownload(blob, filename);
  return filename;
}

export function downloadStandaloneWebApp(
  cartridge: CraftCartridge,
  copperStops: number[],
  authorName?: string
): string {
  const html = buildStandaloneWebAppHtml(cartridge, copperStops, authorName, {
    pwaBundleMode: false,
  });
  const filename = `${slugifyFilename(cartridge.title)}-offline.html`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerBlobDownload(blob, filename);
  return filename;
}

export function downloadOfflinePwaZip(
  cartridge: CraftCartridge,
  copperStops: number[],
  authorName?: string
): string {
  const slug = slugifyFilename(cartridge.title);
  const fileV1 = serializeCartridgeV1(cartridge, copperStops, authorName);
  const indexHtml = buildStandaloneWebAppHtml(cartridge, copperStops, authorName, {
    pwaBundleMode: true,
  });
  const iconSvg = buildCartridgeIconSvg(cartridge);

  const manifest = JSON.stringify(
    {
      name: fileV1.meta.title,
      short_name: fileV1.meta.title.slice(0, 12),
      description: `${fileV1.meta.title} — Built with PULSAR (320x240 · Max 512x384 · 60Hz · EHB-64)`,
      start_url: './index.html',
      display: 'standalone',
      orientation: 'landscape',
      background_color: '#101622',
      theme_color: '#141c28',
      icons: [
        {
          src: './icon.svg',
          sizes: 'any',
          type: 'image/svg+xml',
          purpose: 'any maskable',
        },
      ],
    },
    null,
    2
  );

  const serviceWorker = `const CACHE_NAME = 'pulsar-pwa-${slug}-v1';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon.svg', './cartridge.pulsar.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
`;

  const readme = `${fileV1.meta.title} — PULSAR Offline PWA & Desktop Export Bundle
==================================================================
Hardware Contract: 320x240 Default (4:3) · Max 512x384 · 60Hz Fixed VBlank · PULSAR EHB-64
Cartridge Format : PULSAR Cartridge v1 (cartridge.pulsar.json)
Dependencies     : NONE (100% Standalone & Offline)

1) INSTANT PLAY (Windows / macOS / Linux)
   - Unzip this folder and double-click "index.html" to play offline in any browser.

2) INSTALL AS OFFLINE PWA
   - Serve this folder via any static host (Netlify, GitHub Pages, itch.io, or locally via
     "npx serve .") and click "Install App" in Chrome/Edge to install as a standalone app.

3) WRAP AS NATIVE .EXE / .APP / LINUX FOR STEAM OR ITCH.IO
   - Because this bundle has zero external runtime dependencies, you can drop this folder
     directly into Tauri, Electron, NW.js, or Neutralinojs as the web dist directory to
     build a native Windows .exe, macOS .app, or Linux binary ready for Steam!
`;

  const zipBlob = buildZipBlob([
    { name: 'index.html', content: indexHtml },
    { name: 'manifest.webmanifest', content: manifest },
    { name: 'sw.js', content: serviceWorker },
    { name: 'icon.svg', content: iconSvg },
    { name: 'cartridge.pulsar.json', content: JSON.stringify(fileV1, null, 2) },
    { name: 'README-STEAM-PWA.txt', content: readme },
  ]);

  const filename = `${slug}-pwa-bundle.zip`;
  triggerBlobDownload(zipBlob, filename);
  return filename;
}
