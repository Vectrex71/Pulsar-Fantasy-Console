// Self-contained pure-JS 60Hz VBlank + Blockly JSON AST Runtime for Standalone HTML5 & PWA Exports.
// Zero external dependencies: interprets exported Blockly JSON workspaces directly in the browser.

export function buildOfflineRuntimeScript(): string {
  return String.raw`
    const cfg = CARTRIDGE.stageConfig || {};
    const pCfg = CARTRIDGE.projectConfig || {};
    const W = Math.max(160, Math.min(640, Math.trunc(Number(pCfg.stageWidth) || 640)));
    const H = Math.max(90, Math.min(360, Math.trunc(Number(pCfg.stageHeight) || 360)));
    const FPS = 60, FRAME_MS = 1000 / FPS;
    const TILE_SIZE = 16;

    const canvas = document.getElementById('craft-screen');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Crisp 16:9 Scaling Controls (1x / 2x / Fit / Built-in F=Fullscreen & ESC=Window)
    let viewMode = 'fit';
    let isFs = false;
    function applyScale() {
      const maxW = isFs ? window.innerWidth : Math.max(320, window.innerWidth - 40);
      const maxH = isFs ? window.innerHeight : Math.max(180, window.innerHeight - 76);
      let s = 1;
      if (isFs) s = Math.min(maxW / W, maxH / H);
      else if (viewMode === '1x') s = 1;
      else if (viewMode === '2x') s = Math.min(2, maxW / W, maxH / H);
      else s = Math.min(maxW / W, maxH / H);
      canvas.style.width = Math.floor(W * s) + 'px';
      canvas.style.height = Math.floor(H * s) + 'px';
      document.getElementById('btn-1x').className = viewMode === '1x' ? 'active' : '';
      document.getElementById('btn-2x').className = viewMode === '2x' ? 'active' : '';
      document.getElementById('btn-fit').className = viewMode === 'fit' ? 'active' : '';
    }
    function enterFullscreen(useNative) {
      isFs = true;
      document.body.classList.add('is-fs');
      applyScale();
      if (useNative && !document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      }
    }
    function exitFullscreen() {
      isFs = false;
      document.body.classList.remove('is-fs');
      applyScale();
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    }
    let crtOn = false;
    const btnCrt = document.getElementById('btn-crt');
    btnCrt.onclick = () => {
      crtOn = !crtOn;
      document.body.classList.toggle('is-crt', crtOn);
      btnCrt.className = crtOn ? 'active' : '';
    };
    document.getElementById('btn-1x').onclick = () => { viewMode = '1x'; applyScale(); };
    document.getElementById('btn-2x').onclick = () => { viewMode = '2x'; applyScale(); };
    document.getElementById('btn-fit').onclick = () => { viewMode = 'fit'; applyScale(); };
    document.getElementById('btn-fs').onclick = (e) => {
      if (!isFs) enterFullscreen(Boolean(e && e.shiftKey));
      else exitFullscreen();
    };
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && isFs) {
        isFs = false;
        document.body.classList.remove('is-fs');
      }
      applyScale();
    });
    window.addEventListener('resize', applyScale);
    applyScale();

    const col = (i) => PALETTE[(((Math.trunc(Number(i) || 0)) % 64) + 64) % 64] || '#000';

    function decodeRle(rle, len, minVal, maxVal) {
      const out = [];
      const minV = minVal === undefined ? -1 : minVal;
      const maxV = maxVal === undefined ? 63 : maxVal;
      if (typeof rle === 'string' && rle.trim()) {
        const toks = rle.split(',');
        for (let t = 0; t < toks.length && out.length < len; t++) {
          const parts = toks[t].split(':');
          const vRaw = parseInt(parts[0], 10);
          const v = Number.isFinite(vRaw) && vRaw >= minV && vRaw <= maxV ? vRaw : minV;
          const cRaw = parts[1] ? parseInt(parts[1], 10) : 1;
          const c = Number.isFinite(cRaw) && cRaw > 0 ? Math.min(cRaw, len - out.length) : 1;
          for (let i = 0; i < c; i++) out.push(v);
        }
      }
      while (out.length < len) out.push(minV);
      return out;
    }

    function renderLayersCanvas(layers, rw, rh) {
      const oc = document.createElement('canvas');
      oc.width = rw; oc.height = rh;
      const octx = oc.getContext('2d');
      if (!octx || !Array.isArray(layers)) return oc;
      const total = rw * rh;
      const flat = new Int16Array(total);
      flat.fill(-1);
      for (const layer of layers) {
        if (!layer || layer.visible === false || !layer.pixelsRle) continue;
        const dec = decodeRle(layer.pixelsRle, total, -1, 63);
        for (let i = 0; i < total; i++) {
          if (dec[i] >= 0) flat[i] = dec[i];
        }
      }
      for (let y = 0; y < rh; y++) {
        for (let x = 0; x < rw; x++) {
          const ci = flat[y * rw + x];
          if (ci >= 0) {
            octx.fillStyle = col(ci);
            octx.fillRect(x, y, 1, 1);
          }
        }
      }
      return oc;
    }

    // Build Sprite, Backdrop & Audio Asset Caches
    const assetsList = Array.isArray(CARTRIDGE.assets) ? CARTRIDGE.assets : [];
    const assetById = new Map();
    const spriteFramesCache = new Map();
    const backdropCache = new Map();
    const diskFiles = new Map();

    for (const a of assetsList) {
      if (!a || !a.id) continue;
      assetById.set(a.id, a);
      if (a.kind === 'sprite' || a.kind === 'tile') {
        const sw = a.width || 16;
        const sh = a.height || 16;
        if ((a.kind === 'sprite' || a.kind === 'tile') && Array.isArray(a.frames) && a.frames.length > 0) {
          spriteFramesCache.set(a.id, a.frames.map((fl) => renderLayersCanvas(fl, sw, sh)));
        } else {
          spriteFramesCache.set(a.id, [renderLayersCanvas(a.layers || [], sw, sh)]);
        }
      } else if (a.kind === 'backdrop') {
        const bw = a.width || 640;
        const bh = a.height || 360;
        backdropCache.set(a.id, renderLayersCanvas(a.layers || [], bw, bh));
      } else if (a.kind === 'text' || a.kind === 'code') {
        if (a.name) diskFiles.set(a.name, typeof a.textBody === 'string' ? a.textBody : '');
      }
    }

    // Fallback cartridge sprite canvas
    const cartSize = CARTRIDGE.sprite.size || 16;
    const cartPixels = decodeRle(CARTRIDGE.sprite.rle, cartSize * cartSize, -1, 63);
    const cartSpriteCanvas = (() => {
      const sc = document.createElement('canvas');
      sc.width = cartSize; sc.height = cartSize;
      const sctx = sc.getContext('2d');
      for (let y = 0; y < cartSize; y++) {
        for (let x = 0; x < cartSize; x++) {
          const ci = cartPixels[y * cartSize + x];
          if (ci >= 0) { sctx.fillStyle = col(ci); sctx.fillRect(x, y, 1, 1); }
        }
      }
      return sc;
    })();

    let cartBackdropCanvas = null;
    if (CARTRIDGE.backdrop && Array.isArray(CARTRIDGE.backdrop.layers) && CARTRIDGE.backdrop.layers.length > 0) {
      cartBackdropCanvas = renderLayersCanvas(
        CARTRIDGE.backdrop.layers,
        CARTRIDGE.backdrop.width || W,
        CARTRIDGE.backdrop.height || H
      );
    }

    function getSpriteFrames(assetId) {
      if (assetId && spriteFramesCache.has(assetId)) return spriteFramesCache.get(assetId);
      const sheetMatch = typeof assetId === 'string' ? /^(.+)__t(\d+)$/.exec(assetId) : null;
      if (sheetMatch) {
        const baseId = sheetMatch[1];
        const tileIdx = Number(sheetMatch[2]);
        const baseFrames = spriteFramesCache.get(baseId);
        if (baseFrames && baseFrames.length > 0) {
          const cols = Math.max(1, Math.floor(baseFrames[0].width / 16));
          const sx = (tileIdx % cols) * 16;
          const sy = Math.floor(tileIdx / cols) * 16;
          const sliced = baseFrames.map((sheet) => {
            const c = document.createElement('canvas');
            c.width = 16;
            c.height = 16;
            const cx = c.getContext('2d');
            if (cx) {
              cx.imageSmoothingEnabled = false;
              cx.drawImage(sheet, sx, sy, 16, 16, 0, 0, 16, 16);
            }
            return c;
          });
          spriteFramesCache.set(assetId, sliced);
          return sliced;
        }
      }
      for (const a of assetsList) {
        if ((a.kind === 'sprite' || a.kind === 'tile') && a.name === assetId && spriteFramesCache.has(a.id)) {
          return spriteFramesCache.get(a.id);
        }
      }
      return null;
    }

    function findAssetByIdOrName(idOrName, kind) {
      if (!idOrName) return null;
      if (assetById.has(idOrName)) {
        const direct = assetById.get(idOrName);
        if (!kind || direct.kind === kind) return direct;
      }
      for (const a of assetsList) {
        if ((!kind || a.kind === kind) && (a.id === idOrName || a.name === idOrName)) return a;
      }
      return null;
    }

    function normalizeAnimStateSlug(raw) {
      return String(raw || '').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, ' ').trim();
    }

    function resolveSpriteAnimClip(asset, stateQuery) {
      if (!asset) return null;
      const total = Math.max(1, Array.isArray(asset.frames) && asset.frames.length > 0 ? asset.frames.length : 1);
      const states = Array.isArray(asset.animStates) ? asset.animStates : [];
      if (states.length > 0) {
        const q = normalizeAnimStateSlug(stateQuery);
        if (q) {
          const exact = states.find((st) => normalizeAnimStateSlug(st.name) === q || normalizeAnimStateSlug(st.id) === q);
          if (exact) return exact;
          const pref = states.find((st) => normalizeAnimStateSlug(st.name).startsWith(q));
          if (pref) return pref;
          return null;
        }
        const idle = states.find((st) => normalizeAnimStateSlug(st.name) === 'idle');
        return idle || states[0];
      }
      const q = normalizeAnimStateSlug(stateQuery);
      if (q && q !== 'idle' && q !== 'default') return null;
      return {
        id: 'idle',
        name: 'Idle',
        startFrame: 0,
        endFrame: total - 1,
        fps: asset.animFps > 0 ? Math.max(1, Math.min(30, Math.round(asset.animFps))) : 8,
        loop: true,
      };
    }

    // WebAudio Synth & Tracker Playback
    let audioCtx = null;
    let masterGain = null;
    let masterVolume = 0.8;
    function getAudio() {
      try {
        if (!audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          audioCtx = new AC();
          masterGain = audioCtx.createGain();
          masterGain.gain.value = masterVolume;
          masterGain.connect(audioCtx.destination);
        }
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
        return { ctx: audioCtx, out: masterGain || audioCtx.destination };
      } catch {
        return null;
      }
    }

    function playTone(wave, freq, durMs) {
      const audio = getAudio();
      if (!audio) return;
      const { ctx: ac, out } = audio;
      const now = ac.currentTime;
      const dur = Math.max(0.03, Math.min(2, (durMs || 160) / 1000));
      const f = Math.max(40, Math.min(4000, freq || 440));
      if (wave === 'noise') {
        const len = Math.max(128, Math.floor(ac.sampleRate * dur));
        const buf = ac.createBuffer(1, len, ac.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = ac.createBufferSource();
        src.buffer = buf;
        const filt = ac.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(f, now);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.14, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        src.connect(filt); filt.connect(g); g.connect(out);
        src.start(now);
        return;
      }
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = (wave === 'triangle' || wave === 'sawtooth' || wave === 'sine') ? wave : 'square';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g); g.connect(out);
      osc.start(now); osc.stop(now + dur);
    }

    function playSfx(kind) {
      const audio = getAudio();
      if (!audio) return;
      const { ctx: ac, out } = audio;
      const now = ac.currentTime;
      if (kind === 'explosion') {
        const len = Math.floor(ac.sampleRate * 0.28);
        const buf = ac.createBuffer(1, len, ac.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = ac.createBufferSource(); src.buffer = buf;
        const filt = ac.createBiquadFilter(); filt.type = 'lowpass';
        filt.frequency.setValueAtTime(680, now);
        filt.frequency.exponentialRampToValueAtTime(90, now + 0.26);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.18, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        src.connect(filt); filt.connect(g); g.connect(out);
        src.start(now);
        return;
      }
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.connect(g); g.connect(out);
      if (kind === 'coin') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(987.77, now);
        osc.frequency.setValueAtTime(1318.51, now + 0.06);
        g.gain.setValueAtTime(0.12, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now); osc.stop(now + 0.22);
      } else if (kind === 'laser') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.16);
        g.gain.setValueAtTime(0.09, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        osc.start(now); osc.stop(now + 0.17);
      } else if (kind === 'powerup') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(330, now);
        osc.frequency.setValueAtTime(440, now + 0.06);
        osc.frequency.setValueAtTime(554.37, now + 0.12);
        osc.frequency.setValueAtTime(659.25, now + 0.18);
        g.gain.setValueAtTime(0.09, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.start(now); osc.stop(now + 0.3);
      } else if (kind === 'bounce') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.08);
        g.gain.setValueAtTime(0.12, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now); osc.stop(now + 0.09);
      } else {
        osc.type = 'square';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(580, now + 0.14);
        g.gain.setValueAtTime(0.1, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now); osc.stop(now + 0.15);
      }
    }

    function playDrum(kind) {
      if (kind === 'snare') playTone('noise', 1100, 110);
      else if (kind === 'hihat') playTone('noise', 2800, 50);
      else if (kind === 'beep') playTone('square', 880, 90);
      else {
        const audio = getAudio();
        if (!audio) return;
        const { ctx: ac, out } = audio;
        const now = ac.currentTime;
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(45, now + 0.14);
        g.gain.setValueAtTime(0.22, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(g); g.connect(out);
        osc.start(now); osc.stop(now + 0.16);
      }
    }

    // Decode tracker step character ('0' = rest, '1' = default freq, 'A'..'Z' = quantized chromatic/pentatonic pitch)
    const TRACKER_NOTE_TABLE = [
      130.81, 146.83, 164.81, 174.61, 196.00, 220.00, 246.94,
      261.63, 293.66, 329.63, 349.23, 392.00, 440.00, 493.88,
      523.25, 587.33, 659.25, 698.46, 783.99, 880.00, 987.77,
      1046.50, 1174.66, 1318.51, 1396.91, 1567.98
    ];
    const TRACKER_DEFAULTS = [523.25, 392.0, 130.81, 0];
    function decodeTrackerFreq(chChar, chIdx, stepIdx) {
      if (!chChar || chChar === '0') return 0;
      if (chChar === '1') {
        const base = TRACKER_DEFAULTS[chIdx] || 261.63;
        return base * (stepIdx % 8 >= 4 && chIdx < 2 ? 1.122 : 1);
      }
      const upper = chChar.toUpperCase().charCodeAt(0);
      if (upper >= 65 && upper <= 90) {
        return TRACKER_NOTE_TABLE[upper - 65] || 440;
      }
      return TRACKER_DEFAULTS[chIdx] || 440;
    }

    // Parse Scenes & Blockly Workspaces
    const scenes = (Array.isArray(pCfg.scenes) && pCfg.scenes.length > 0)
      ? pCfg.scenes
      : [{ id: 'scene_1', name: 'Scene 1', bgColorIndex: cfg.bgColorIndex ?? 1 }];
    const startSceneId = (pCfg.startSceneId && scenes.some((s) => s.id === pCfg.startSceneId))
      ? pCfg.startSceneId : scenes[0].id;
    const rawWorkspaces = (CARTRIDGE.blocklyWorkspaces && typeof CARTRIDGE.blocklyWorkspaces === 'object')
      ? CARTRIDGE.blocklyWorkspaces : {};
    const rawTilemaps = (CARTRIDGE.tilemaps && typeof CARTRIDGE.tilemaps === 'object')
      ? CARTRIDGE.tilemaps : {};

    function parseWorkspaceJson(jsonStr) {
      const unit = {
        blockCount: 0,
        varNamesById: new Map(),
        startHats: [],
        namedSceneHats: [],
        exitHats: [],
        tickHats: [],
        keyHats: [],
        keyUpHats: [],
        gamepadHats: [],
        clickHats: [],
        actorClickHats: [],
        broadcastHats: [],
        collisionHats: [],
        importedModules: new Set(),
        procs: new Map(),
      };
      if (typeof jsonStr !== 'string' || !jsonStr.trim()) return unit;
      let parsed = null;
      try { parsed = JSON.parse(jsonStr); } catch { return unit; }
      if (!parsed || typeof parsed !== 'object') return unit;

      const varsArr = Array.isArray(parsed.variables) ? parsed.variables : [];
      for (const v of varsArr) {
        if (v && v.id && v.name) unit.varNamesById.set(String(v.id), String(v.name));
      }

      const topBlocks = (parsed.blocks && Array.isArray(parsed.blocks.blocks)) ? parsed.blocks.blocks : [];
      function countTree(b) {
        if (!b || typeof b !== 'object') return 0;
        let n = 1;
        if (b.type === 'craft_import_script') {
          const modKey = String((b.fields && b.fields.SCRIPT) || '').trim();
          if (modKey.startsWith('mod:') && modKey.length > 4) unit.importedModules.add(modKey);
        }
        if (b.inputs && typeof b.inputs === 'object') {
          for (const k of Object.keys(b.inputs)) {
            const inp = b.inputs[k];
            if (inp && inp.block) n += countTree(inp.block);
          }
        }
        if (b.next && b.next.block) n += countTree(b.next.block);
        return n;
      }

      for (const b of topBlocks) {
        if (!b || !b.type) continue;
        unit.blockCount += countTree(b);
        const f = b.fields || {};
        if (b.type === 'craft_event_start' || b.type === 'craft_event_scene_enter') {
          unit.startHats.push(b);
        } else if (b.type === 'craft_event_scene_named_enter') {
          unit.namedSceneHats.push({ targetSceneId: String(f.SCENE ?? '').trim(), block: b });
        } else if (b.type === 'craft_event_scene_exit') {
          unit.exitHats.push(b);
        } else if (b.type === 'craft_event_tick') {
          unit.tickHats.push(b);
        } else if (b.type === 'craft_event_key') {
          unit.keyHats.push({ key: String(f.KEY ?? ' '), block: b });
        } else if (b.type === 'craft_event_key_up') {
          unit.keyUpHats.push({ key: String(f.KEY ?? ' '), block: b });
        } else if (b.type === 'craft_event_gamepad') {
          unit.gamepadHats.push({ pad: Number(f.PAD ?? 0), button: String(f.BTN ?? 'a'), block: b });
        } else if (b.type === 'craft_event_click') {
          unit.clickHats.push(b);
        } else if (b.type === 'craft_event_actor_clicked') {
          unit.actorClickHats.push({ actor: String(f.ACTOR ?? 'player').trim(), block: b });
        } else if (b.type === 'craft_event_broadcast') {
          unit.broadcastHats.push({ msg: String(f.MSG ?? '').trim(), block: b });
        } else if (b.type === 'craft_event_collision') {
          const tagA = String(f.TAG_A ?? '').trim().toLowerCase();
          const tagB = String(f.TAG_B ?? '').trim().toLowerCase();
          if (tagA && tagB) unit.collisionHats.push({ tagA, tagB, block: b });
        } else if (b.type === 'procedures_defnoreturn' || b.type === 'procedures_defreturn') {
          const pname = String(f.NAME ?? '');
          const params = (b.extraState && Array.isArray(b.extraState.params))
            ? b.extraState.params.map((p) => String(p.name || p))
            : [];
          if (pname) {
            unit.procs.set(pname, {
              name: pname,
              paramKeys: params,
              stack: (b.inputs && b.inputs.STACK && b.inputs.STACK.block) || null,
              returnBlock: (b.type === 'procedures_defreturn' && b.inputs && b.inputs.RETURN)
                ? (b.inputs.RETURN.block || b.inputs.RETURN.shadow || null) : null,
            });
          }
        }
      }
      return unit;
    }

    const sceneUnits = new Map();
    let totalBlocks = 0;
    for (const sc of scenes) {
      const u = parseWorkspaceJson(rawWorkspaces[sc.id]);
      sceneUnits.set(sc.id, u);
      totalBlocks += u.blockCount;
    }
    for (const sid of Object.keys(rawWorkspaces)) {
      if (!sceneUnits.has(sid)) {
        const u = parseWorkspaceJson(rawWorkspaces[sid]);
        sceneUnits.set(sid, u);
        totalBlocks += u.blockCount;
      }
    }

    const explicitlyImportedModules = new Set();
    for (const u of sceneUnits.values()) {
      for (const mk of u.importedModules) explicitlyImportedModules.add(mk);
    }

    // ───────────────────────────────────────────────────────────────────────────
    // MODE A: Full Blockly Stage Runtime (when >= 1 Block exists)
    // ───────────────────────────────────────────────────────────────────────────
    if (totalBlocks > 0) {
      const SAVE_PREFIX = 'craft_offline_save_' + (CARTRIDGE.meta.id || 'cart') + '_';
      const sharedVars = new Map();
      const actors = new Map();
      const drawings = [];
      let particles = [];
      const emitters = new Map();
      let scheduledTasks = [];
      const keys = new Set();
      let lastKeyPressed = '';
      const mouse = { x: W / 2, y: H / 2, down: false };
      const screenMouse = { x: W / 2, y: H / 2 };
      let currentSceneId = startSceneId;
      let bgColorOverride = null;
      let backdropOverride = null;
      let parallaxOverride = null;
      const parallaxLayerOverrides = new Map();
      let collisionCtx = { a: '', b: '' };
      let projectileSeq = 0;
      let cam = { x: 0, y: 0, followActor: '', followSmooth: 0.18, clampBounds: true, lookAheadX: 0, currentLookAheadX: 0 };
      let worldGravity = { gx: 0, gy: 0 };
      let frameCount = 0;
      let timerSec = 0;
      const shake = { intensity: 0, timer: 0, maxTimer: 0.1 };
      const flash = { colorIdx: 2, timer: 0, maxTimer: 0.1 };
      let transition = null;
      let musicPlayer = null;
      let modPlayer = null;
      const MOD_SIGS = new Set(['M.K.', 'M!K!', 'FLT4', '4CHN', '4FLT', 'EXO4', 'OCTA']);
      const MOD_VIB_SINE = [0,24,49,74,97,120,141,161,180,197,212,224,235,244,250,253,255,253,250,244,235,224,212,197,180,161,141,120,97,74,49,24];
      const MOD_PAULA_CLOCK = 7093789.2;
      const MOD_C3_RATE = 16574.2738;
      function stopModPlayer() {
        if (!modPlayer) return;
        const mp = modPlayer;
        modPlayer = null;
        if (mp.timer) { clearInterval(mp.timer); mp.timer = null; }
        if (mp.onVis) { try { document.removeEventListener('visibilitychange', mp.onVis); } catch {} mp.onVis = null; }
        const now = audioCtx ? audioCtx.currentTime : 0;
        for (const ch of mp.chs) {
          if (ch.voice) {
            try { ch.voice.g.gain.cancelScheduledValues(now); ch.voice.g.gain.setValueAtTime(0, now); ch.voice.src.stop(now + 0.01); } catch {}
            ch.voice = null;
          }
        }
        try { if (mp.ledFilter) mp.ledFilter.disconnect(); } catch {}
        try { if (mp.comp) mp.comp.disconnect(); } catch {}
      }
      function parseAndStartMod(dataUrl, loop) {
        if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:audio/x-mod;base64,')) return false;
        const audio = getAudio();
        if (!audio) return false;
        let bytes;
        try {
          const bin = atob(dataUrl.slice(24));
          if (bin.length < 600) return false;
          bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        } catch { return false; }
        const readStr = (off, len) => {
          let s = '';
          for (let i = off; i < Math.min(bytes.length, off + len); i++) {
            const c = bytes[i]; if (!c) break;
            s += c >= 32 && c < 127 ? String.fromCharCode(c) : ' ';
          }
          return s.trimEnd();
        };
        const view = new DataView(bytes.buffer);
        let sampleCount = 15;
        let sigOff = -1;
        if (bytes.length >= 1084) {
          const sig = readStr(1080, 4);
          if (MOD_SIGS.has(sig)) { sampleCount = 31; sigOff = 1080; }
          else if (sig.startsWith('6CHN') || sig.startsWith('8CHN') || sig.startsWith('FLT8')) return false;
        }
        const headers = [];
        let off = 20;
        for (let i = 0; i < sampleCount; i++) {
          const lenW = view.getUint16(off + 22, false);
          const rf = bytes[off + 24] & 0x0f;
          const ft = rf > 7 ? rf - 16 : rf;
          const vol = Math.min(64, bytes[off + 25]);
          const lsW = view.getUint16(off + 26, false);
          const llW = view.getUint16(off + 28, false);
          headers.push({ length: lenW * 2, finetune: ft, volume: vol, loopStart: lsW * 2, loopLength: llW * 2 });
          off += 30;
        }
        const songLen = Math.max(1, Math.min(128, bytes[off] || 1));
        const order = [];
        let maxPat = 0;
        for (let i = 0; i < 128; i++) {
          const p = bytes[off + 2 + i] || 0;
          if (i < songLen) { order.push(p); if (p > maxPat) maxPat = p; }
        }
        off = sigOff >= 0 ? sigOff + 4 : off + 130;
        const patCount = maxPat + 1;
        const patterns = [];
        for (let p = 0; p < patCount; p++) {
          const rows = [];
          for (let r = 0; r < 64; r++) {
            const cells = [];
            for (let c = 0; c < 4; c++) {
              if (off + 4 <= bytes.length) {
                const b0 = bytes[off], b1 = bytes[off + 1], b2 = bytes[off + 2], b3 = bytes[off + 3];
                cells.push({ s: (b0 & 0xf0) | (b2 >> 4), p: ((b0 & 0x0f) << 8) | b1, e: b2 & 0x0f, x: b3 });
              } else { cells.push({ s: 0, p: 0, e: 0, x: 0 }); }
              off += 4;
            }
            rows.push(cells);
          }
          patterns.push(rows);
        }
        const { ctx: ac, out } = audio;
        const samples = [];
        for (let i = 0; i < headers.length; i++) {
          const h = headers[i];
          const len = Math.max(0, Math.min(h.length, bytes.length - off));
          let buf = null;
          if (len > 2) {
            buf = ac.createBuffer(1, len, MOD_C3_RATE);
            const chData = buf.getChannelData(0);
            for (let k = 0; k < len; k++) {
              const v = bytes[off + k];
              chData[k] = (v > 127 ? v - 256 : v) / 128;
            }
          }
          off += h.length;
          samples.push({ buf, volume: h.volume, finetune: h.finetune, loopStart: h.loopStart, loopLength: h.loopLength, loop: h.loopLength > 2 });
        }
        stopModPlayer();
        musicPlayer = null;
        const ledFilter = ac.createBiquadFilter();
        ledFilter.type = 'lowpass';
        ledFilter.frequency.value = 20000;
        ledFilter.Q.value = 0.7;
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -6;
        comp.knee.value = 12;
        comp.ratio.value = 4;
        ledFilter.connect(comp);
        comp.connect(out);
        const pans = [-0.55, 0.55, 0.55, -0.55];
        const mp = {
          loop: !!loop, bpm: 125, speed: 6, orderPos: 0, row: 0, tick: 0,
          nextTime: ac.currentTime + 0.04, jumpOrder: null, breakRow: null,
          pendingLoopRow: null, patternDelayRows: 0, pausedHidden: false,
          ledFilter, comp, ledOn: false,
          chs: [0, 1, 2, 3].map(() => ({
            s: 0, p: 0, baseP: 0, targetP: 0, portaSpd: 0, vol: 64, ft: 0,
            vibPos: 0, vibSpd: 0, vibDep: 0, vibWave: 0,
            lastPU: 0, lastPD: 0, lastVS: 0, lastOff: 0,
            loopRow: 0, loopCount: 0, delayedCell: null, delayTicks: 0,
            e: 0, x: 0, voice: null
          })),
          timer: null,
          onVis: null,
        };
        const pRate = (period, ft) => {
          const eff = ft ? period * Math.pow(2, -ft / 96) : period;
          return Math.max(0.05, Math.min(8, (MOD_PAULA_CLOCK / (2 * Math.max(28, eff))) / MOD_C3_RATE));
        };
        const stopV = (ch, t) => {
          if (!ch.voice) return;
          try { ch.voice.g.gain.setValueAtTime(0, t); ch.voice.src.stop(t + 0.004); } catch {}
          ch.voice = null;
        };
        const trigV = (ch, ci, samp, period, t, byteOff) => {
          if (!samp || !samp.buf) return;
          stopV(ch, t);
          const src = ac.createBufferSource();
          src.buffer = samp.buf;
          src.playbackRate.setValueAtTime(pRate(period, ch.ft), t);
          if (samp.loop && samp.loopLength > 2) {
            const ls = Math.max(0, samp.loopStart / samp.buf.sampleRate);
            const le = Math.min(samp.buf.duration, (samp.loopStart + samp.loopLength) / samp.buf.sampleRate);
            if (le > ls) { src.loop = true; src.loopStart = ls; src.loopEnd = le; }
          }
          const g = ac.createGain();
          g.gain.setValueAtTime((ch.vol / 64) * 0.34, t);
          const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
          src.connect(g);
          if (pan) { pan.pan.setValueAtTime(pans[ci] || 0, t); g.connect(pan); pan.connect(ledFilter); }
          else { g.connect(ledFilter); }
          let oSec = 0;
          if (byteOff > 0) {
            oSec = byteOff / samp.buf.sampleRate;
            if (oSec >= samp.buf.duration) {
              if (src.loop) oSec = src.loopStart;
              else return;
            }
          }
          src.start(t, Math.max(0, oSec));
          ch.voice = { src, g, samp };
        };
        const triggerRowZero = (ch, ci, cell, t) => {
          const isTP = cell.e === 0x03 || cell.e === 0x05;
          if (cell.s > 0 && cell.s <= samples.length) {
            ch.s = cell.s;
            const sp = samples[cell.s - 1];
            if (sp) {
              ch.vol = sp.volume;
              ch.ft = sp.finetune;
              if (ch.voice && cell.e !== 0x0c) ch.voice.g.gain.setValueAtTime((ch.vol / 64) * 0.34, t);
            }
          }
          if (cell.e === 0x01 && cell.x) ch.lastPU = cell.x;
          if (cell.e === 0x02 && cell.x) ch.lastPD = cell.x;
          if (cell.e === 0x03 && cell.x) ch.portaSpd = cell.x;
          if ((cell.e === 0x05 || cell.e === 0x06 || cell.e === 0x0a) && cell.x) ch.lastVS = cell.x;
          if (cell.e === 0x04) { if (cell.x >> 4) ch.vibSpd = cell.x >> 4; if (cell.x & 0x0f) ch.vibDep = cell.x & 0x0f; }
          if (cell.e === 0x09 && cell.x > 0) ch.lastOff = cell.x;
          if (cell.p > 0) {
            if (isTP && ch.p > 0 && ch.voice) ch.targetP = cell.p;
            else {
              ch.p = cell.p; ch.baseP = cell.p;
              if ((ch.vibWave & 4) === 0) ch.vibPos = 0;
              const sp = samples[ch.s - 1];
              if (sp && sp.buf) trigV(ch, ci, sp, cell.p, t, cell.e === 0x09 ? (cell.x || ch.lastOff) * 256 : 0);
            }
          } else if (ch.voice && ch.baseP > 0 && cell.e !== 0x00 && cell.e !== 0x04 && cell.e !== 0x06) {
            ch.voice.src.playbackRate.setValueAtTime(pRate(ch.baseP, ch.ft), t);
          }
          if (cell.e === 0x0c) {
            ch.vol = Math.max(0, Math.min(64, cell.x));
            if (ch.voice) ch.voice.g.gain.setValueAtTime((ch.vol / 64) * 0.34, t);
          } else if (cell.e === 0x0e) {
            const sub = cell.x >> 4, val = cell.x & 0x0f;
            if (sub === 0x01) {
              ch.p = Math.max(108, ch.p - val); ch.baseP = ch.p;
              if (ch.voice) ch.voice.src.playbackRate.setValueAtTime(pRate(ch.p, ch.ft), t);
            } else if (sub === 0x02) {
              ch.p = Math.min(907, ch.p + val); ch.baseP = ch.p;
              if (ch.voice) ch.voice.src.playbackRate.setValueAtTime(pRate(ch.p, ch.ft), t);
            } else if (sub === 0x04) {
              ch.vibWave = val;
            } else if (sub === 0x05) {
              ch.ft = val > 7 ? val - 16 : val;
            } else if (sub === 0x0a) {
              ch.vol = Math.min(64, ch.vol + val);
              if (ch.voice) ch.voice.g.gain.setValueAtTime((ch.vol / 64) * 0.34, t);
            } else if (sub === 0x0b) {
              ch.vol = Math.max(0, ch.vol - val);
              if (ch.voice) ch.voice.g.gain.setValueAtTime((ch.vol / 64) * 0.34, t);
            }
          }
        };
        const tickFn = () => {
          if (modPlayer !== mp || mp.pausedHidden) return;
          const now = ac.currentTime;
          while (mp.nextTime < now + 0.12) {
            const t = mp.nextTime;
            const pat = patterns[order[mp.orderPos] || 0];
            const rowCells = pat ? pat[mp.row] : null;
            if (mp.tick === 0 && rowCells) {
              mp.jumpOrder = null; mp.breakRow = null; mp.pendingLoopRow = null;
              for (let c = 0; c < 4; c++) {
                const cell = rowCells[c];
                const ch = mp.chs[c];
                ch.e = cell.e; ch.x = cell.x;
                ch.delayedCell = null; ch.delayTicks = 0;
                if (cell.e === 0x0e && (cell.x >> 4) === 0x0d && (cell.x & 0x0f) > 0) {
                  ch.delayedCell = cell;
                  ch.delayTicks = cell.x & 0x0f;
                  continue;
                }
                triggerRowZero(ch, c, cell, t);
                if (cell.e === 0x0b) mp.jumpOrder = Math.max(0, Math.min(order.length - 1, cell.x));
                else if (cell.e === 0x0d) mp.breakRow = Math.max(0, Math.min(63, ((cell.x >> 4) * 10) + (cell.x & 0x0f)));
                else if (cell.e === 0x0f && cell.x > 0) { if (cell.x < 0x20) mp.speed = cell.x; else mp.bpm = cell.x; }
                else if (cell.e === 0x0e) {
                  const sub = cell.x >> 4, val = cell.x & 0x0f;
                  if (sub === 0x00) {
                    mp.ledOn = val === 0;
                    try { ledFilter.frequency.setTargetAtTime(mp.ledOn ? 3275 : 20000, t, 0.008); } catch {}
                  } else if (sub === 0x06) {
                    if (val === 0) ch.loopRow = mp.row;
                    else if (ch.loopCount === 0) { ch.loopCount = val; mp.pendingLoopRow = ch.loopRow; }
                    else { ch.loopCount -= 1; if (ch.loopCount > 0) mp.pendingLoopRow = ch.loopRow; }
                  } else if (sub === 0x0e) {
                    mp.patternDelayRows = val;
                  }
                }
              }
            } else {
              for (let c = 0; c < 4; c++) {
                const ch = mp.chs[c];
                if (ch.delayedCell && mp.tick === ch.delayTicks) {
                  triggerRowZero(ch, c, ch.delayedCell, t);
                  ch.delayedCell = null;
                  continue;
                }
                const e = ch.e, x = ch.x;
                if (e === 0x00 && x > 0 && ch.voice && ch.baseP > 0) {
                  const st = mp.tick % 3;
                  const semi = st === 1 ? (x >> 4) : st === 2 ? (x & 0x0f) : 0;
                  ch.voice.src.playbackRate.setValueAtTime(pRate(Math.max(108, Math.min(907, ch.baseP / Math.pow(2, semi / 12))), ch.ft), t);
                } else if (e === 0x01 && ch.voice) {
                  ch.p = Math.max(108, ch.p - (x || ch.lastPU)); ch.baseP = ch.p;
                  ch.voice.src.playbackRate.setValueAtTime(pRate(ch.p, ch.ft), t);
                } else if (e === 0x02 && ch.voice) {
                  ch.p = Math.min(907, ch.p + (x || ch.lastPD)); ch.baseP = ch.p;
                  ch.voice.src.playbackRate.setValueAtTime(pRate(ch.p, ch.ft), t);
                } else if ((e === 0x03 || e === 0x05) && ch.voice && ch.targetP > 0 && ch.portaSpd > 0) {
                  ch.p = ch.p < ch.targetP ? Math.min(ch.targetP, ch.p + ch.portaSpd) : Math.max(ch.targetP, ch.p - ch.portaSpd);
                  ch.baseP = ch.p; ch.voice.src.playbackRate.setValueAtTime(pRate(ch.p, ch.ft), t);
                } else if ((e === 0x04 || e === 0x06) && ch.voice && ch.baseP > 0) {
                  const idx = ch.vibPos & 31;
                  const sign = ch.vibPos < 32 ? 1 : -1;
                  const w = ch.vibWave & 3;
                  const d = w === 0
                    ? (MOD_VIB_SINE[idx] * ch.vibDep) / 128
                    : w === 1
                      ? ((31 - idx) * 8 * ch.vibDep) / 128
                      : (255 * ch.vibDep) / 128;
                  const p = Math.max(108, Math.min(907, ch.baseP + sign * d));
                  ch.voice.src.playbackRate.setValueAtTime(pRate(p, ch.ft), t);
                  ch.vibPos = (ch.vibPos + ch.vibSpd) & 63;
                } else if (e === 0x0e) {
                  const sub = x >> 4, val = x & 0x0f;
                  if (sub === 0x09 && val > 0 && mp.tick % val === 0 && ch.s > 0 && ch.p > 0) {
                    const sp = samples[ch.s - 1];
                    if (sp && sp.buf) trigV(ch, c, sp, ch.p, t, 0);
                  } else if (sub === 0x0c && mp.tick === val) {
                    ch.vol = 0;
                    if (ch.voice) ch.voice.g.gain.setValueAtTime(0, t);
                  }
                }
                if (e === 0x05 || e === 0x06 || e === 0x0a) {
                  const vp = x || ch.lastVS;
                  const up = vp >> 4, dn = vp & 0x0f;
                  if (up) ch.vol = Math.min(64, ch.vol + up); else if (dn) ch.vol = Math.max(0, ch.vol - dn);
                  if (ch.voice) ch.voice.g.gain.setValueAtTime((ch.vol / 64) * 0.34, t);
                }
              }
            }
            let ended = false;
            mp.tick++;
            if (mp.tick >= Math.max(1, mp.speed)) {
              mp.tick = 0;
              if (mp.patternDelayRows > 0) {
                mp.patternDelayRows -= 1;
              } else if (mp.jumpOrder !== null || mp.breakRow !== null) {
                if (mp.jumpOrder !== null) mp.orderPos = mp.jumpOrder;
                else { mp.orderPos++; if (mp.orderPos >= order.length) { mp.orderPos = 0; ended = true; } }
                mp.row = mp.breakRow !== null ? mp.breakRow : 0;
                mp.patternDelayRows = 0;
                for (const chState of mp.chs) { chState.loopRow = 0; chState.loopCount = 0; }
                mp.jumpOrder = null; mp.breakRow = null; mp.pendingLoopRow = null;
              } else if (mp.pendingLoopRow !== null) {
                mp.row = mp.pendingLoopRow;
                mp.pendingLoopRow = null;
              } else {
                mp.row++;
                if (mp.row >= 64) {
                  mp.row = 0; mp.orderPos++;
                  if (mp.orderPos >= order.length) { mp.orderPos = 0; ended = true; }
                  for (const chState of mp.chs) { chState.loopRow = 0; chState.loopCount = 0; }
                }
              }
            }
            if (ended && !mp.loop) { stopModPlayer(); return; }
            mp.nextTime += 2.5 / Math.max(32, Math.min(255, mp.bpm));
          }
        };
        mp.onVis = () => {
          if (modPlayer !== mp) return;
          if (document.hidden) {
            if (mp.pausedHidden) return;
            mp.pausedHidden = true;
            if (mp.timer) { clearInterval(mp.timer); mp.timer = null; }
            const now = ac.currentTime;
            for (const ch of mp.chs) {
              if (ch.voice) {
                try { ch.voice.g.gain.cancelScheduledValues(now); ch.voice.g.gain.setValueAtTime(0, now); ch.voice.src.stop(now + 0.01); } catch {}
                ch.voice = null;
              }
            }
          } else if (mp.pausedHidden) {
            mp.pausedHidden = false;
            try { if (ac.state === 'suspended') ac.resume(); } catch {}
            mp.nextTime = ac.currentTime + 0.04;
            if (!mp.timer) mp.timer = setInterval(tickFn, 25);
          }
        };
        modPlayer = mp;
        if (typeof document !== 'undefined' && document.addEventListener) {
          document.addEventListener('visibilitychange', mp.onVis);
        }
        mp.timer = setInterval(tickFn, 25);
        return true;
      }
      const GLOBAL_SCENE_ID = '__global__';
      const MAX_TC = 256;
      const MAX_TR = 128;
      const MAX_PAL = 128;
      const tileCols = Math.max(1, Math.min(40, Math.floor(W / TILE_SIZE)));
      const tileRows = Math.max(1, Math.min(40, Math.floor(H / TILE_SIZE)));
      let runtimeTilemap = {
        cols: tileCols,
        rows: tileRows,
        palette: [],
        tiles: new Array(tileCols * tileRows).fill(0),
        fgTiles: new Array(tileCols * tileRows).fill(0),
        solid: new Array(tileCols * tileRows).fill(0),
        objects: [],
        triggers: [],
      };
      const firedTriggers = new Set();
      const insideTriggers = new Set();
      let lastCheckpoint = null;
      let tintScratch = null;
      let lightMaskCanvas = null;
      let hitstopTimer = 0;
      let timeScale = 1;
      let patrolAccum = 0;
      let afterimages = [];
      let bolts = [];
      let boltSeed = 1;
      let ambientDarkness = { amount: 0, colorIdx: 0 };
      let lights = [];

      function buildBoltPoints(x1, y1, x2, y2, jitterPx, seed) {
        const dx = x2 - x1, dy = y2 - y1, dist = Math.hypot(dx, dy);
        if (dist < 2) return [{ x: x1, y: y1 }, { x: x2, y: y2 }];
        const segs = Math.max(3, Math.min(20, Math.round(dist / 16)));
        const nx = -dy / dist, ny = dx / dist;
        const pts = [{ x: x1, y: y1 }];
        let s = (Math.floor(seed * 9973) || 1) >>> 0;
        const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0xffffffff; };
        for (let i = 1; i < segs; i++) {
          const t = i / segs;
          const env = Math.sin(Math.PI * t);
          const off = (rnd() * 2 - 1) * jitterPx * (0.45 + 0.55 * env);
          pts.push({ x: x1 + dx * t + nx * off, y: y1 + dy * t + ny * off });
        }
        pts.push({ x: x2, y: y2 });
        return pts;
      }

      function worldDims() {
        return {
          worldW: Math.max(W, runtimeTilemap.cols * TILE_SIZE),
          worldH: Math.max(H, runtimeTilemap.rows * TILE_SIZE),
        };
      }
      function clampCam(nx, ny) {
        const wd = worldDims();
        return {
          x: Math.max(0, Math.min(Math.max(0, wd.worldW - W), nx)),
          y: Math.max(0, Math.min(Math.max(0, wd.worldH - H), ny)),
        };
      }
      function worldMouse() {
        return {
          x: screenMouse.x + Math.round(cam.x),
          y: screenMouse.y + Math.round(cam.y),
        };
      }

      function loadSceneTilemap(sid) {
        const tm = rawTilemaps[sid];
        if (!tm) {
          const len = tileCols * tileRows;
          runtimeTilemap = {
            cols: tileCols,
            rows: tileRows,
            palette: [],
            tiles: new Array(len).fill(0),
            fgTiles: new Array(len).fill(0),
            solid: new Array(len).fill(0),
            objects: [],
            triggers: [],
          };
          return;
        }
        const sc = Math.max(1, Math.min(MAX_TC, Math.trunc(tm.cols || tileCols)));
        const sr = Math.max(1, Math.min(MAX_TR, Math.trunc(tm.rows || tileRows)));
        const cols = Math.max(tileCols, sc);
        const rows = Math.max(tileRows, sr);
        const len = cols * rows;
        const pal = Array.isArray(tm.palette) ? tm.palette.slice(0, MAX_PAL) : [];
        const srcTiles = decodeRle(tm.tilesRle || '', sc * sr, 0, pal.length);
        const srcFg = decodeRle(tm.fgTilesRle || '', sc * sr, 0, pal.length);
        const srcSolid = decodeRle(tm.solidRle || '', sc * sr, 0, 6);
        const tiles = new Array(len).fill(0);
        const fgTiles = new Array(len).fill(0);
        const solid = new Array(len).fill(0);
        for (let r = 0; r < sr; r++) {
          for (let c = 0; c < sc; c++) {
            tiles[r * cols + c] = srcTiles[r * sc + c];
            fgTiles[r * cols + c] = srcFg[r * sc + c];
            solid[r * cols + c] = srcSolid[r * sc + c];
          }
        }
        const objects = Array.isArray(tm.objects)
          ? tm.objects.filter((o) => o && typeof o.name === 'string' && typeof o.assetId === 'string')
          : [];
        const triggers = Array.isArray(tm.triggers)
          ? tm.triggers.filter((t) => t && typeof t.id === 'string' && typeof t.name === 'string')
          : [];
        runtimeTilemap = { cols, rows, palette: pal, tiles, fgTiles, solid, objects, triggers };
      }

      function spawnSceneObjects() {
        const list = runtimeTilemap && Array.isArray(runtimeTilemap.objects) ? runtimeTilemap.objects : [];
        for (const obj of list) {
          const sp = findAssetByIdOrName(obj.assetId, 'sprite');
          const sz = obj.size > 0 ? obj.size : (sp && sp.width ? sp.width : 16);
          api.spawnActor(obj.name, obj.assetId, obj.x, obj.y, sz);
          if (obj.tag) api.setActorTag(obj.name, obj.tag);
          if (typeof obj.patrolToX === 'number' && Number.isFinite(obj.patrolToX) && typeof obj.patrolToY === 'number' && Number.isFinite(obj.patrolToY)) {
            api.patrolActor(obj.name, obj.x, obj.y, obj.patrolToX, obj.patrolToY, typeof obj.patrolSpeed === 'number' && obj.patrolSpeed > 0 ? obj.patrolSpeed : 48);
          }
        }
      }

      const getActiveScene = () => scenes.find((s) => s.id === currentSceneId) || scenes[0];
      const slug = (n) => String(n || 'player').trim().toLowerCase() || 'player';
      const actorHalf = (a) => {
        const bw = a.hitboxW > 0 ? a.hitboxW : a.size;
        const bh = a.hitboxH > 0 ? a.hitboxH : a.size;
        return {
          hw: Math.max(2, Math.abs(bw * (a.scaleX ?? 1)) * 0.5),
          hh: Math.max(2, Math.abs(bh * (a.scaleY ?? 1)) * 0.5),
        };
      };
      const actorHitboxCenter = (a) => ({
        cx: a.x + (a.hitboxOffX || 0) * (a.flipX ? -1 : 1),
        cy: a.y + (a.hitboxOffY || 0) * (a.flipY ? -1 : 1),
      });
      const getTileAnimFps = (assetKey) => {
        if (!assetKey) return 6;
        const m = typeof assetKey === 'string' ? /^(.+)__t(\d+)$/.exec(assetKey) : null;
        const base = findAssetByIdOrName(m ? m[1] : assetKey);
        return (base && base.animFps > 0) ? base.animFps : 6;
      };

      const ZONE_CODES = { walk: 0, wall: 1, water: 2, hazard: 3, platform: 4, slope_up: 5, slope_down: 6 };
      function zoneToCode(z) {
        if (typeof z === 'number' && Number.isFinite(z)) return Math.max(0, Math.min(6, Math.trunc(z)));
        return z in ZONE_CODES ? ZONE_CODES[z] : 0;
      }
      function slopeSurfaceY(worldX, c, r) {
        if (c < 0 || r < 0 || c >= runtimeTilemap.cols || r >= runtimeTilemap.rows) return null;
        const z = runtimeTilemap.solid[r * runtimeTilemap.cols + c];
        if (z !== 5 && z !== 6) return null;
        const localX = Math.max(0, Math.min(TILE_SIZE, worldX - c * TILE_SIZE));
        return z === 5 ? (r + 1) * TILE_SIZE - localX : r * TILE_SIZE + localX;
      }
      function stepPatrolActors() {
        const list = Array.from(actors.values());
        for (const p of list) {
          if (!p.patrol) continue;
          const pat = p.patrol;
          const dist = Math.hypot(pat.x2 - pat.x1, pat.y2 - pat.y1);
          const oldX = p.x, oldY = p.y;
          p.prevX = oldX; p.prevY = oldY;
          if (dist < 0.001 || pat.speed <= 0) { p.vx = 0; p.vy = 0; continue; }
          let nt = pat.t + pat.dir * (pat.speed / dist);
          if (nt >= 1) { nt = 1; pat.dir = -1; } else if (nt <= 0) { nt = 0; pat.dir = 1; }
          pat.t = nt;
          const nx = pat.x1 + (pat.x2 - pat.x1) * nt;
          const ny = pat.y1 + (pat.y2 - pat.y1) * nt;
          const dx = nx - oldX, dy = ny - oldY;
          p.x = nx; p.y = ny; p.vx = dx; p.vy = dy;
          if (!p.isPlatform || !p.visible || (dx === 0 && dy === 0)) continue;
          const pExt = actorHalf(p);
          const pCO = { cx: oldX + (p.hitboxOffX || 0) * (p.flipX ? -1 : 1), cy: oldY + (p.hitboxOffY || 0) * (p.flipY ? -1 : 1) };
          const pTopOld = pCO.cy - pExt.hh;
          for (const r of list) {
            if (r === p || r.isPlatform || r.parentActor || !r.visible || r.vy < -0.1) continue;
            const rExt = actorHalf(r);
            const rC = actorHitboxCenter(r);
            if (Math.abs(rC.cx - pCO.cx) < rExt.hw + pExt.hw - 1 && Math.abs((rC.cy + rExt.hh) - pTopOld) <= 3.5) {
              r.x += dx; r.y += dy;
              r.prevX = (r.prevX !== undefined ? r.prevX : r.x - dx) + dx;
              r.prevY = (r.prevY !== undefined ? r.prevY : r.y - dy) + dy;
              r.grounded = true;
            }
          }
        }
      }
      function resolveActorPlatforms(ac) {
        if (ac.isPlatform || !ac.visible) return false;
        const extA = actorHalf(ac);
        const cA = actorHitboxCenter(ac);
        const ox = cA.cx - ac.x, oy = cA.cy - ac.y;
        const prevBottom = (ac.prevY !== undefined ? ac.prevY : ac.y - ac.vy) + oy + extA.hh;
        const motionDy = ac.prevY !== undefined ? ac.y - ac.prevY : ac.vy;
        let hit = false;
        for (const p of actors.values()) {
          if (p === ac || !p.isPlatform || !p.visible) continue;
          const extP = actorHalf(p);
          const cP = actorHitboxCenter(p);
          const dx = cA.cx - cP.cx, dy = cA.cy - cP.cy;
          const sumW = extA.hw + extP.hw, sumH = extA.hh + extP.hh;
          const ovX = sumW - Math.abs(dx);
          if (ovX <= 0) continue;
          const pTop = cP.cy - extP.hh, pBottom = cP.cy + extP.hh;
          const curBottom = ac.y + oy + extA.hh;
          if (p.platformMode === 'solid') {
            const ovY = sumH - Math.abs(dy);
            if (ovY <= 0) continue;
            if (ovY <= ovX) {
              if (dy <= 0) { ac.y = pTop - extA.hh - oy; ac.grounded = true; if (ac.vy >= 0) ac.vy = 0; }
              else { ac.y = pBottom + extA.hh - oy; if (ac.vy < 0) ac.vy = 0; }
            } else {
              if (dx < 0) ac.x = cP.cx - sumW - ox; else ac.x = cP.cx + sumW - ox;
              ac.vx = 0;
            }
            hit = true;
          } else if (motionDy >= 0 && ac.vy >= 0 && prevBottom <= pTop + 4 && curBottom >= pTop) {
            ac.y = pTop - extA.hh - oy; ac.grounded = true; ac.vy = 0; hit = true;
          }
        }
        return hit;
      }

      function solidCell(c, r) {
        if (c < 0 || r < 0 || c >= runtimeTilemap.cols || r >= runtimeTilemap.rows) return false;
        return runtimeTilemap.solid[r * runtimeTilemap.cols + c] === 1;
      }

      function zoneCell(c, r, zc) {
        if (c < 0 || r < 0 || c >= runtimeTilemap.cols || r >= runtimeTilemap.rows) return false;
        return runtimeTilemap.solid[r * runtimeTilemap.cols + c] === zc;
      }

      function findActorRectHit(cx, cy, hw, hh, zc) {
        const code = zc === undefined ? 1 : zc;
        const minC = Math.max(0, Math.floor((cx - hw + 0.5) / TILE_SIZE));
        const maxC = Math.min(runtimeTilemap.cols - 1, Math.floor((cx + hw - 0.5) / TILE_SIZE));
        const minR = Math.max(0, Math.floor((cy - hh + 0.5) / TILE_SIZE));
        const maxR = Math.min(runtimeTilemap.rows - 1, Math.floor((cy + hh - 0.5) / TILE_SIZE));
        for (let r = minR; r <= maxR; r++) {
          for (let c = minC; c <= maxC; c++) {
            if (zoneCell(c, r, code)) return { c, r };
          }
        }
        return null;
      }

      function findPlatformLanding(cx, prevBottom, nextBottom, hw) {
        const minC = Math.max(0, Math.floor((cx - hw + 0.5) / TILE_SIZE));
        const maxC = Math.min(runtimeTilemap.cols - 1, Math.floor((cx + hw - 0.5) / TILE_SIZE));
        const minR = Math.max(0, Math.floor(prevBottom / TILE_SIZE));
        const maxR = Math.min(runtimeTilemap.rows - 1, Math.floor(nextBottom / TILE_SIZE));
        for (let r = minR; r <= maxR; r++) {
          const rowTop = r * TILE_SIZE;
          if (prevBottom <= rowTop + 3 && nextBottom >= rowTop) {
            for (let c = minC; c <= maxC; c++) {
              if (zoneCell(c, r, 4)) return rowTop;
            }
          }
        }
        return null;
      }

      function pushParticles(x, y, count, colorIdx, style, overrideAngle) {
        const cap = 320;
        const n = Math.max(1, Math.min(60, Math.round(count || 8)));
        const confPal = [3, 4, 5, 6, 7, 13, 14, 15, 21, 22, 23];
        const firePal = [5, 7, 14, 21];
        for (let i = 0; i < n && particles.length < cap; i++) {
          let ang = Math.random() * Math.PI * 2;
          if (overrideAngle !== undefined) ang = (overrideAngle * Math.PI) / 180 + (Math.random() - 0.5) * 0.65;
          let spd = 1 + Math.random() * 3.2;
          let grav = 0.06, drag = 0.02, sz = 3, life = 0.45 + Math.random() * 0.35, ci = colorIdx;
          if (style === 'fire') {
            spd = 0.6 + Math.random() * 1.8; grav = -0.06;
            ci = firePal[Math.floor(Math.random() * firePal.length)]; sz = 4; life = 0.35 + Math.random() * 0.3;
          } else if (style === 'smoke') {
            spd = 0.4 + Math.random() * 1.0; grav = -0.03; sz = 5; life = 0.7 + Math.random() * 0.5;
          } else if (style === 'rain') {
            ang = Math.PI / 2 + 0.2; spd = 5 + Math.random() * 3; grav = 0.1; drag = 0; life = 0.5;
          } else if (style === 'snow') {
            ang = Math.PI / 2; spd = 0.7 + Math.random() * 0.9; grav = 0; drag = 0; sz = 2.5; life = 1.4;
          } else if (style === 'bubbles') {
            ang = -Math.PI / 2; spd = 0.7 + Math.random() * 1.2; grav = -0.02; sz = 4; life = 0.9;
          } else if (style === 'confetti') {
            ci = confPal[Math.floor(Math.random() * confPal.length)];
            grav = 0.12; sz = 4; life = 0.8 + Math.random() * 0.4;
          }
          particles.push({
            x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
            gravity: grav, drag, size: sz, colorIdx: ci, life, maxLife: life,
            style: style || 'sparks', phase: Math.random() * 6.28,
          });
        }
      }

      // Gamepad helpers (Bluetooth/USB + D-pad axis fallback + configurable deadzone + rumble)
      const GP_BTN = { a: 0, b: 1, x: 2, y: 3, l1: 4, r1: 5, l2: 6, r2: 7, select: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };
      const GP_AXIS = { lx: 0, ly: 1, rx: 2, ry: 3 };
      const prevPadButtons = new Map();
      let gamepadDeadzone = 0.15;
      function readPad(idx) {
        try {
          const pads = navigator.getGamepads ? navigator.getGamepads() : [];
          const p = pads && pads[idx];
          return p && p.connected ? p : null;
        } catch { return null; }
      }
      function isPadBtnDown(p, bName) {
        if (!p) return false;
        const btn = p.buttons[GP_BTN[bName] ?? 0];
        if (btn && (btn.pressed || btn.value > 0.5)) return true;
        if (bName === 'left' && p.axes[6] < -0.5) return true;
        if (bName === 'right' && p.axes[6] > 0.5) return true;
        if (bName === 'up' && p.axes[7] < -0.5) return true;
        if (bName === 'down' && p.axes[7] > 0.5) return true;
        return false;
      }

      // Stage Runtime API (mirrors CraftStageApp StageRuntimeApi)
      const api = {
        spawnActor(name, spriteId, x, y, size) {
          const k = slug(name);
          const a = findAssetByIdOrName(spriteId, 'sprite');
          const resolvedId = a ? a.id : spriteId;
          const frames = getSpriteFrames(resolvedId);
          const frameCount = frames ? frames.length : 1;
          const defaultClip = resolveSpriteAnimClip(a);
          const startFrame = defaultClip ? Math.max(0, Math.min(frameCount - 1, defaultClip.startFrame)) : 0;
          const endFrame = defaultClip ? Math.max(startFrame, Math.min(frameCount - 1, defaultClip.endFrame)) : Math.max(0, frameCount - 1);
          actors.set(k, {
            name: String(name || 'player'), assetId: resolvedId, tag: '',
            x: x || W / 2, y: y || H / 2, vx: 0, vy: 0,
            size: size > 0 ? size : 32, scaleX: 1, scaleY: 1, angle: 0, opacity: 100,
            flipX: false, flipY: false, friction: 0, gravity: 0, gravityX: 0, restitution: null,
            grounded: false, bounceWalls: false, wrapWalls: false, visible: true,
            attachOffsetX: 0, attachOffsetY: 0, attachFollowRotation: true,
            flashColorIdx: 2, flashTimer: 0, tintColorIdx: null, tintStrength: 0, sayText: '', sayTimer: 0,
            frameIndex: startFrame,
            animState: defaultClip ? String(defaultClip.name || '').toLowerCase() : '',
            animStartFrame: startFrame,
            animEndFrame: endFrame,
            animFinished: false,
            animPlaying: endFrame > startFrame,
            animFps: defaultClip ? defaultClip.fps : (a && a.animFps ? a.animFps : 8),
            animLoop: defaultClip ? !!defaultClip.loop : true,
            animAccum: 0,
            data: {},
          });
        },
        cloneActor(src, dst) {
          const s = actors.get(slug(src));
          if (!s) return;
          const k = slug(dst);
          actors.set(k, { ...s, name: String(dst), glide: undefined, parentActor: undefined, patrol: s.patrol ? { ...s.patrol } : undefined, data: s.data ? { ...s.data } : {} });
        },
        removeActor(name) { actors.delete(slug(name)); },
        clearActors() { actors.clear(); },
        setActorSprite(name, spriteId) {
          const ac = actors.get(slug(name));
          if (!ac) return;
          const found = findAssetByIdOrName(spriteId, 'sprite');
          ac.assetId = found ? found.id : spriteId;
          const frames = getSpriteFrames(ac.assetId);
          const frameCount = frames ? frames.length : 1;
          const defaultClip = resolveSpriteAnimClip(found);
          const startFrame = defaultClip ? Math.max(0, Math.min(frameCount - 1, defaultClip.startFrame)) : 0;
          const endFrame = defaultClip ? Math.max(startFrame, Math.min(frameCount - 1, defaultClip.endFrame)) : Math.max(0, frameCount - 1);
          ac.frameIndex = startFrame;
          ac.animState = defaultClip ? String(defaultClip.name || '').toLowerCase() : '';
          ac.animStartFrame = startFrame;
          ac.animEndFrame = endFrame;
          ac.animFinished = false;
          ac.animAccum = 0;
          ac.animPlaying = endFrame > startFrame;
          ac.animLoop = defaultClip ? !!defaultClip.loop : true;
          if (defaultClip && defaultClip.fps) ac.animFps = defaultClip.fps;
          else if (found && found.animFps) ac.animFps = found.animFps;
        },
        setActorVisible(name, v) { const ac = actors.get(slug(name)); if (ac) ac.visible = !!v; },
        setActorSize(name, sz) { const ac = actors.get(slug(name)); if (ac) ac.size = Math.max(4, Math.min(256, sz)); },
        changeActorSize(name, d) { const ac = actors.get(slug(name)); if (ac) ac.size = Math.max(4, Math.min(256, ac.size + d)); },
        setActorScaleXY(name, sx, sy) { const ac = actors.get(slug(name)); if (ac) { ac.scaleX = sx; ac.scaleY = sy; } },
        setActorOpacity(name, op) { const ac = actors.get(slug(name)); if (ac) ac.opacity = Math.max(0, Math.min(100, op)); },
        flashActor(name, ci, sec) { const ac = actors.get(slug(name)); if (ac) { ac.flashColorIdx = ci; ac.flashTimer = Math.max(0.05, sec || 0.15); } },
        setActorTint(name, ci, pct) { const ac = actors.get(slug(name)); if (ac) { ac.tintColorIdx = Math.max(0, Math.min(63, Math.round(ci))); ac.tintStrength = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 65)); } },
        clearActorTint(name) { const ac = actors.get(slug(name)); if (ac) { ac.tintColorIdx = null; ac.tintStrength = 0; } },
        setActorAfterimage(name, enabled, ci, fadeSec) { const ac = actors.get(slug(name)); if (ac) { ac.afterimageEnabled = !!enabled; ac.afterimageColorIdx = Math.max(0, Math.min(63, Math.round(ci ?? 14))); ac.afterimageFadeSec = Math.max(0.05, Math.min(2, Number.isFinite(fadeSec) ? fadeSec : 0.22)); if (!enabled) ac.afterimageAccum = 0; } },
        setActorFlip(name, axis, fl) { const ac = actors.get(slug(name)); if (ac) { if (axis === 'y') ac.flipY = !!fl; else ac.flipX = !!fl; } },
        setActorAngle(name, ang) { const ac = actors.get(slug(name)); if (ac) ac.angle = ang; },
        turnActor(name, deg) { const ac = actors.get(slug(name)); if (ac) ac.angle = (ac.angle + deg) % 360; },
        pointActorTowards(name, target) {
          const ac = actors.get(slug(name));
          if (!ac) return;
          const wm = worldMouse();
          let tx = wm.x, ty = wm.y;
          if (target !== 'mouse') {
            const other = actors.get(slug(target));
            if (!other) return;
            tx = other.x; ty = other.y;
          }
          ac.angle = (Math.atan2(ty - ac.y, tx - ac.x) * 180) / Math.PI;
        },
        attachActor(child, parent, dx, dy, rot) {
          const ch = actors.get(slug(child));
          if (ch) { ch.parentActor = slug(parent); ch.attachOffsetX = dx; ch.attachOffsetY = dy; ch.attachFollowRotation = !!rot; }
        },
        detachActor(child) { const ch = actors.get(slug(child)); if (ch) ch.parentActor = undefined; },
        actorSay(name, text, sec) {
          const ac = actors.get(slug(name));
          if (ac) { ac.sayText = String(text || ''); ac.sayTimer = sec > 0 ? sec : 9999; }
        },
        clearActorSay(name) { const ac = actors.get(slug(name)); if (ac) { ac.sayText = ''; ac.sayTimer = 0; } },
        setActorLayer(name, order) {
          const k = slug(name);
          const ac = actors.get(k);
          if (!ac) return;
          actors.delete(k);
          if (order === 'back') {
            const entries = [[k, ac], ...Array.from(actors.entries())];
            actors.clear();
            for (const [ek, ev] of entries) actors.set(ek, ev);
          } else actors.set(k, ac);
        },
        setActorTag(name, tag) { const ac = actors.get(slug(name)); if (ac) ac.tag = String(tag || ''); },
        getActorTag(name) { const ac = actors.get(slug(name)); return ac ? ac.tag : ''; },
        setActorData(name, key, val) {
          const ac = actors.get(slug(name));
          const k = String(key || '').trim();
          if (!ac || !k) return;
          if (!ac.data) ac.data = {};
          ac.data[k] = val;
        },
        getActorData(name, key) {
          const ac = actors.get(slug(name));
          const k = String(key || '').trim();
          if (!ac || !k || !ac.data) return 0;
          return ac.data[k] !== undefined ? ac.data[k] : 0;
        },
        changeActorData(name, key, delta) {
          const ac = actors.get(slug(name));
          const k = String(key || '').trim();
          if (!ac || !k) return;
          if (!ac.data) ac.data = {};
          const prev = Number(ac.data[k]);
          ac.data[k] = (Number.isFinite(prev) ? prev : 0) + (Number.isFinite(delta) ? delta : 0);
        },
        setActorHitbox(name, w, h, offX, offY) {
          const ac = actors.get(slug(name));
          if (!ac) return;
          if (Number.isFinite(w) && w > 0) ac.hitboxW = Math.max(2, Math.min(256, w));
          if (Number.isFinite(h) && h > 0) ac.hitboxH = Math.max(2, Math.min(256, h));
          ac.hitboxOffX = Number.isFinite(offX) ? offX : 0;
          ac.hitboxOffY = Number.isFinite(offY) ? offY : 0;
        },
        clearActorHitbox(name) {
          const ac = actors.get(slug(name));
          if (!ac) return;
          delete ac.hitboxW; delete ac.hitboxH; delete ac.hitboxOffX; delete ac.hitboxOffY;
        },
        listActorsByTag(tag) {
          const clean = String(tag || '').trim().toLowerCase();
          const out = [];
          for (const a of actors.values()) {
            if (!clean || a.tag === clean) out.push(a.name);
          }
          return out;
        },
        playActorAnimation(name, fps, loop) {
          const ac = actors.get(slug(name));
          if (!ac) return;
          const frames = getSpriteFrames(ac.assetId);
          const total = frames ? frames.length : 1;
          const a = findAssetByIdOrName(ac.assetId, 'sprite');
          const targetFps = fps > 0 ? Math.max(1, Math.min(30, fps)) : ((a && a.animFps) || ac.animFps || 8);
          ac.animState = '';
          ac.animStartFrame = 0;
          ac.animEndFrame = Math.max(0, total - 1);
          ac.animFinished = false;
          ac.animPlaying = true;
          ac.animFps = targetFps;
          ac.animLoop = !!loop;
          ac.animAccum = 0;
        },
        playActorAnimState(name, stateName, restart) {
          const ac = actors.get(slug(name));
          if (!ac) return;
          const a = findAssetByIdOrName(ac.assetId, 'sprite');
          const clip = resolveSpriteAnimClip(a, stateName);
          if (!clip) return;
          const key = String(clip.name || '').toLowerCase();
          const frames = getSpriteFrames(ac.assetId);
          const total = frames ? frames.length : 1;
          const startFrame = Math.max(0, Math.min(total - 1, clip.startFrame));
          const endFrame = Math.max(startFrame, Math.min(total - 1, clip.endFrame));
          if (!restart && ac.animState === key && ac.animStartFrame === startFrame && ac.animEndFrame === endFrame) return;
          ac.animState = key;
          ac.animStartFrame = startFrame;
          ac.animEndFrame = endFrame;
          ac.frameIndex = startFrame;
          ac.animFps = Math.max(1, Math.min(30, clip.fps));
          ac.animLoop = !!clip.loop;
          ac.animAccum = 0;
          ac.animFinished = endFrame <= startFrame && !clip.loop;
          ac.animPlaying = endFrame > startFrame;
        },
        stopActorAnimation(name) { const ac = actors.get(slug(name)); if (ac) ac.animPlaying = false; },
        isActorAnimating(name) { const ac = actors.get(slug(name)); return !!(ac && ac.animPlaying); },
        isActorAnimFinished(name) { const ac = actors.get(slug(name)); return !!(ac && ac.animFinished); },
        getActorAnimState(name) { const ac = actors.get(slug(name)); return (ac && ac.animState) || ''; },
        setActorFrame(name, f1) {
          const ac = actors.get(slug(name));
          if (!ac) return;
          const frames = getSpriteFrames(ac.assetId);
          const len = frames ? frames.length : 1;
          ac.frameIndex = Math.max(0, Math.min(len - 1, Math.round(f1) - 1));
          ac.animAccum = 0;
        },
        nextActorFrame(name) {
          const ac = actors.get(slug(name));
          if (!ac) return;
          const frames = getSpriteFrames(ac.assetId);
          const len = frames ? frames.length : 1;
          const start = Math.max(0, Math.min(len - 1, ac.animStartFrame || 0));
          const end = Math.max(start, Math.min(len - 1, typeof ac.animEndFrame === 'number' ? ac.animEndFrame : len - 1));
          const span = Math.max(1, end - start + 1);
          const rel = Math.max(0, ac.frameIndex - start);
          ac.frameIndex = start + ((rel + 1) % span);
          ac.animAccum = 0;
        },
        getActorFrame(name) { const ac = actors.get(slug(name)); return ac ? ac.frameIndex + 1 : 1; },
        getActorFrameCount(name) {
          const ac = actors.get(slug(name));
          if (!ac) return 0;
          const fr = getSpriteFrames(ac.assetId);
          return fr ? fr.length : 1;
        },
        setActorPos(name, x, y) { const ac = actors.get(slug(name)); if (ac) { ac.x = x; ac.y = y; ac.prevX = x; ac.prevY = y; ac.glide = undefined; } },
        setActorAxisPos(name, axis, val) { const ac = actors.get(slug(name)); if (ac) { ac[axis === 'y' ? 'y' : 'x'] = val; ac[axis === 'y' ? 'prevY' : 'prevX'] = val; ac.glide = undefined; } },
        moveActor(name, dx, dy) { const ac = actors.get(slug(name)); if (ac) { ac.prevX = ac.x; ac.prevY = ac.y; ac.x += dx; ac.y += dy; } },
        moveActorSteps(name, steps) {
          const ac = actors.get(slug(name));
          if (!ac) return;
          const rad = (ac.angle * Math.PI) / 180;
          ac.x += Math.cos(rad) * steps;
          ac.y += Math.sin(rad) * steps;
        },
        glideActorTo(name, x, y, sec) {
          const ac = actors.get(slug(name));
          if (!ac) return;
          if (sec <= 0) { ac.x = x; ac.y = y; return; }
          ac.glide = { startX: ac.x, startY: ac.y, targetX: x, targetY: y, elapsed: 0, duration: sec };
        },
        goActorToTarget(name, target) {
          const ac = actors.get(slug(name));
          if (!ac) return;
          const wd = worldDims();
          if (target === 'center') { ac.x = Math.round(cam.x + W / 2); ac.y = Math.round(cam.y + H / 2); }
          else if (target === 'mouse') { const wm = worldMouse(); ac.x = wm.x; ac.y = wm.y; }
          else {
            const margin = Math.min(ac.size / 2, Math.min(wd.worldW, wd.worldH) / 4);
            ac.x = Math.round(margin + Math.random() * Math.max(1, wd.worldW - margin * 2));
            ac.y = Math.round(margin + Math.random() * Math.max(1, wd.worldH - margin * 2));
          }
        },
        setActorVelocity(name, vx, vy) { const ac = actors.get(slug(name)); if (ac) { ac.vx = vx; ac.vy = vy; } },
        changeActorVelocity(name, dvx, dvy) { const ac = actors.get(slug(name)); if (ac) { ac.vx += dvx; ac.vy += dvy; } },
        thrustActor(name, speed) {
          const ac = actors.get(slug(name));
          if (!ac) return;
          const rad = (ac.angle * Math.PI) / 180;
          ac.vx += Math.cos(rad) * speed;
          ac.vy += Math.sin(rad) * speed;
        },
        setActorFriction(name, fr) { const ac = actors.get(slug(name)); if (ac) ac.friction = Math.max(0, Math.min(1, fr)); },
        setActorGravity(name, g) { const ac = actors.get(slug(name)); if (ac) ac.gravity = g; },
        setActorGravityXY(name, gx, gy) { const ac = actors.get(slug(name)); if (ac) { ac.gravityX = gx; ac.gravity = gy; } },
        setWorldGravity(gx, gy) { worldGravity = { gx, gy }; },
        setActorRestitution(name, r) { const ac = actors.get(slug(name)); if (ac) ac.restitution = Math.max(0, Math.min(1.5, r)); },
        setActorBounce(name, on) { const ac = actors.get(slug(name)); if (ac) ac.bounceWalls = !!on; },
        setActorWrap(name, on) { const ac = actors.get(slug(name)); if (ac) ac.wrapWalls = !!on; },
        keepActorInBounds(name) {
          const ac = actors.get(slug(name));
          if (!ac) return;
          const { hw, hh } = actorHalf(ac);
          const wd = worldDims();
          ac.x = Math.max(hw, Math.min(wd.worldW - hw, ac.x));
          ac.y = Math.max(hh, Math.min(wd.worldH - hh, ac.y));
        },
        collideActorWithTiles(name) {
          const ac = actors.get(slug(name));
          if (!ac) return false;
          const { hw, hh } = actorHalf(ac);
          const offX = (ac.hitboxOffX || 0) * (ac.flipX ? -1 : 1);
          const offY = (ac.hitboxOffY || 0) * (ac.flipY ? -1 : 1);
          let prevCY = (ac.prevY !== undefined ? ac.prevY : ac.y - ac.vy) + offY;
          const curCX = ac.x + offX;
          const curCY = ac.y + offY;
          const motionDy = ac.prevY !== undefined ? ac.y - ac.prevY : ac.vy;
          let hit = false;
          let slopeGrounded = false;
          if (ac.vy >= 0 && motionDy >= -1) {
            const col = Math.floor(curCX / TILE_SIZE);
            const curFeetY = curCY + hh, prevFeetY = prevCY + hh;
            const minR = Math.max(0, Math.floor((curFeetY - TILE_SIZE * 0.75) / TILE_SIZE));
            const maxR = Math.min(runtimeTilemap.rows - 1, Math.floor((curFeetY + 8) / TILE_SIZE));
            let bestY = null;
            for (let r = minR; r <= maxR; r++) {
              const sy = slopeSurfaceY(curCX, col, r);
              if (sy !== null) {
                const touch = curFeetY >= sy - 1 && prevFeetY <= (r + 1) * TILE_SIZE + 2;
                const stick = sy > curFeetY && sy - curFeetY <= 10 && prevFeetY <= sy + 4 && prevFeetY >= sy - 12;
                if ((touch || stick) && (bestY === null || sy < bestY)) bestY = sy;
                continue;
              }
              if (solidCell(col, r)) {
                const topY = r * TILE_SIZE;
                if (curFeetY >= topY - 1 && curFeetY <= topY + TILE_SIZE * 0.75 && prevFeetY <= (r + 1) * TILE_SIZE + 2) {
                  const leftUp = col > 0 && zoneCell(col - 1, r, 5);
                  const rightDn = col + 1 < runtimeTilemap.cols && zoneCell(col + 1, r, 6);
                  if ((leftUp && curCX - col * TILE_SIZE <= hw + 1) || (rightDn && (col + 1) * TILE_SIZE - curCX <= hw + 1)) {
                    if (bestY === null || topY < bestY) bestY = topY;
                  }
                }
              }
            }
            if (bestY !== null) {
              const liftedCY = bestY - hh;
              if (liftedCY < prevCY) prevCY = liftedCY;
              ac.y = liftedCY - offY; ac.grounded = true; ac.vy = 0; slopeGrounded = true; hit = true;
            }
          }
          const hitX = findActorRectHit(curCX, prevCY, hw, hh, 1);
          if (hitX) {
            if (ac.vx > 0) ac.x = hitX.c * TILE_SIZE - hw - offX;
            else if (ac.vx < 0) ac.x = (hitX.c + 1) * TILE_SIZE + hw - offX;
            ac.vx = 0; hit = true;
          }
          const hitY = findActorRectHit(ac.x + offX, ac.y + offY, hw, hh, 1);
          if (hitY) {
            const overlapFloor = ac.y + offY + hh - hitY.r * TILE_SIZE;
            const overlapCeil = (hitY.r + 1) * TILE_SIZE - (ac.y + offY - hh);
            const resolveAsFloor = motionDy > 0 || (motionDy === 0 && (ac.vy >= 0 || overlapFloor <= overlapCeil));
            if (resolveAsFloor) {
              ac.y = hitY.r * TILE_SIZE - hh - offY;
              ac.grounded = true;
              if (ac.vy >= 0) ac.vy = 0;
            } else {
              ac.y = (hitY.r + 1) * TILE_SIZE + hh - offY;
              if (ac.vy < 0) ac.vy = 0;
            }
            hit = true;
          } else if (!slopeGrounded && motionDy >= 0 && ac.vy >= 0) {
            const platY = findPlatformLanding(ac.x + offX, prevCY + hh, ac.y + offY + hh, hw);
            if (platY !== null) {
              ac.y = platY - hh - offY; ac.grounded = true; ac.vy = 0; hit = true;
            }
          }
          const platHit = resolveActorPlatforms(ac);
          ac.prevX = ac.x;
          ac.prevY = ac.y;
          return hit || platHit;
        },
        isActorGrounded(name) {
          const ac = actors.get(slug(name));
          if (!ac) return false;
          if (ac.grounded) return true;
          const { hw, hh } = actorHalf(ac);
          const { cx, cy } = actorHitboxCenter(ac);
          const feetY = cy + hh;
          const probeR = Math.floor((feetY + 2) / TILE_SIZE);
          const rowTop = probeR * TILE_SIZE;
          const minC = Math.max(0, Math.floor((cx - hw + 1) / TILE_SIZE));
          const maxC = Math.min(runtimeTilemap.cols - 1, Math.floor((cx + hw - 1) / TILE_SIZE));
          for (let c = minC; c <= maxC; c++) {
            if (solidCell(c, probeR)) return true;
            if (zoneCell(c, probeR, 4) && Math.abs(feetY - rowTop) <= 2) return true;
          }
          const fc = Math.floor(cx / TILE_SIZE);
          for (let r = Math.max(0, Math.floor((feetY - 4) / TILE_SIZE)); r <= Math.min(runtimeTilemap.rows - 1, Math.floor((feetY + 4) / TILE_SIZE)); r++) {
            const sy = slopeSurfaceY(cx, fc, r);
            if (sy !== null && Math.abs(feetY - sy) <= 3) return true;
          }
          for (const p of actors.values()) {
            if (p === ac || !p.isPlatform || !p.visible) continue;
            const pExt = actorHalf(p), pC = actorHitboxCenter(p);
            if (Math.abs(cx - pC.cx) < hw + pExt.hw - 1 && Math.abs(feetY - (pC.cy - pExt.hh)) <= 2.5) return true;
          }
          return feetY >= worldDims().worldH - 1;
        },
        setActorPlatform(name, enabled, mode) {
          const ac = actors.get(slug(name));
          if (!ac) return;
          ac.isPlatform = !!enabled;
          ac.platformMode = mode === 'solid' ? 'solid' : 'oneway';
        },
        patrolActor(name, x1, y1, x2, y2, speed) {
          const ac = actors.get(slug(name));
          if (!ac) return;
          ac.glide = undefined;
          ac.patrol = { x1: Number.isFinite(x1) ? x1 : ac.x, y1: Number.isFinite(y1) ? y1 : ac.y, x2: Number.isFinite(x2) ? x2 : ac.x, y2: Number.isFinite(y2) ? y2 : ac.y, speed: Math.max(0, Math.min(24, Number.isFinite(speed) ? speed : 1.5)), t: 0, dir: 1 };
          ac.x = ac.patrol.x1; ac.y = ac.patrol.y1; ac.prevX = ac.x; ac.prevY = ac.y;
        },
        stopActorPatrol(name) {
          const ac = actors.get(slug(name));
          if (!ac) return;
          ac.patrol = undefined; ac.vx = 0; ac.vy = 0;
        },
        pushActorTowards(name, x, y, spd) {
          const ac = actors.get(slug(name));
          if (!ac) return;
          const d = Math.hypot(x - ac.x, y - ac.y);
          if (d > 0.001) { ac.x += ((x - ac.x) / d) * spd; ac.y += ((y - ac.y) / d) * spd; }
        },
        getActorProp(name, prop) {
          const ac = actors.get(slug(name));
          if (!ac) return 0;
          if (prop === 'muzzleX' || prop === 'muzzleY') {
            const sp = findAssetByIdOrName(ac.assetId, 'sprite');
            if (!sp || !sp.anchor) return prop === 'muzzleX' ? Math.round(ac.x * 100) / 100 : Math.round(ac.y * 100) / 100;
            const sw = Math.max(1, sp.width || ac.size);
            const sh = Math.max(1, sp.height || ac.size);
            const dw = Math.max(1, ac.size);
            const dh = Math.max(1, Math.round(ac.size * (sh / sw)));
            const rx = (sp.anchor.x - sw * 0.5) * (dw / sw) * (ac.scaleX ?? 1);
            const ry = (sp.anchor.y - sh * 0.5) * (dh / sh) * (ac.scaleY ?? 1);
            const dx = ac.flipX ? -rx : rx;
            const dy = ac.flipY ? -ry : ry;
            return Math.round((prop === 'muzzleX' ? ac.x + dx : ac.y + dy) * 100) / 100;
          }
          if (prop === 'restitution') return ac.restitution ?? 1;
          return Number(ac[prop]) || 0;
        },
        actorExists(name) { return actors.has(slug(name)); },
        getStageWidth() { return W; },
        getStageHeight() { return H; },
        getWorldWidth() { return worldDims().worldW; },
        getWorldHeight() { return worldDims().worldH; },
        setCameraPos(x, y) {
          cam.followActor = '';
          const nx = Number.isFinite(x) ? x : cam.x;
          const ny = Number.isFinite(y) ? y : cam.y;
          const pos = cam.clampBounds ? clampCam(nx, ny) : { x: nx, y: ny };
          cam.x = pos.x; cam.y = pos.y;
        },
        moveCamera(dx, dy) {
          const nx = cam.x + (Number.isFinite(dx) ? dx : 0);
          const ny = cam.y + (Number.isFinite(dy) ? dy : 0);
          const pos = cam.clampBounds ? clampCam(nx, ny) : { x: nx, y: ny };
          cam.x = pos.x; cam.y = pos.y;
        },
        followCameraActor(actorName, smooth, clampBounds, lookAheadX) {
          cam.followActor = slug(actorName);
          cam.followSmooth = Math.max(0.05, Math.min(1, Number.isFinite(smooth) ? smooth : 0.18));
          cam.clampBounds = clampBounds !== false;
          if (typeof lookAheadX === 'number' && Number.isFinite(lookAheadX)) {
            cam.lookAheadX = Math.max(-240, Math.min(240, lookAheadX));
          }
          const target = actors.get(cam.followActor);
          if (target) {
            const tx = target.x - W / 2;
            const ty = target.y - H / 2;
            const pos = cam.clampBounds ? clampCam(tx, ty) : { x: tx, y: ty };
            cam.x = pos.x; cam.y = pos.y;
          }
        },
        setCameraLookAhead(lookAheadX) {
          cam.lookAheadX = Math.max(-240, Math.min(240, Number.isFinite(lookAheadX) ? lookAheadX : 0));
        },
        stopCameraFollow() { cam.followActor = ''; },
        getCameraProp(axis) { return Math.round(axis === 'y' ? cam.y : cam.x); },
        setBackdropParallax(pxPct, pyPct, layerIndex) {
          const px = Math.max(0, Math.min(200, Math.round(Number.isFinite(pxPct) ? pxPct : 0)));
          const py = Math.max(0, Math.min(200, Math.round(Number.isFinite(pyPct) ? pyPct : 0)));
          if (typeof layerIndex === 'number' && Number.isFinite(layerIndex) && layerIndex >= 0) {
            parallaxLayerOverrides.set(Math.trunc(layerIndex), { x: px, y: py });
          } else {
            parallaxOverride = { x: px, y: py };
          }
        },
        setCheckpoint(x, y, name) {
          lastCheckpoint = {
            x: Math.round(Number.isFinite(x) ? x : 0),
            y: Math.round(Number.isFinite(y) ? y : 0),
            name: String(name || 'cp').trim() || 'cp',
          };
        },
        getCheckpointProp(prop) {
          if (prop === 'active') return Boolean(lastCheckpoint);
          if (prop === 'name') return lastCheckpoint ? lastCheckpoint.name : '';
          if (prop === 'y') return lastCheckpoint ? lastCheckpoint.y : 0;
          return lastCheckpoint ? lastCheckpoint.x : 0;
        },
        respawnAtCheckpoint(actorName) {
          const a = actors.get(slug(actorName));
          if (!lastCheckpoint || !a) return false;
          a.x = lastCheckpoint.x; a.y = lastCheckpoint.y;
          a.prevX = lastCheckpoint.x; a.prevY = lastCheckpoint.y;
          a.vx = 0; a.vy = 0; a.glide = undefined;
          if (cam.followActor === slug(a.name)) {
            const pos = cam.clampBounds ? clampCam(a.x - W / 2, a.y - H / 2) : { x: a.x - W / 2, y: a.y - H / 2 };
            cam.x = pos.x; cam.y = pos.y;
          }
          return true;
        },
        fireProjectile(sourceActor, templateOrSpriteId, tag, angleDeg, speed, lifeSec, destroyOnWall) {
          const src = actors.get(slug(sourceActor));
          projectileSeq += 1;
          const name = 'proj_' + projectileSeq;
          const sx = src ? api.getActorProp(src.name, 'muzzleX') : W / 2;
          const sy = src ? api.getActorProp(src.name, 'muzzleY') : H / 2;
          const tpl = actors.get(slug(templateOrSpriteId));
          if (tpl) {
            api.cloneActor(tpl.name, name);
          } else {
            const asset = spriteAssets.get(templateOrSpriteId);
            const sz = asset && asset.width ? Math.min(48, Math.max(4, asset.width)) : 12;
            api.spawnActor(name, templateOrSpriteId, sx, sy, sz);
          }
          const proj = actors.get(slug(name));
          if (!proj) return '';
          const rad = (angleDeg * Math.PI) / 180;
          const spd = Number.isFinite(speed) ? speed : 8;
          proj.x = sx; proj.y = sy; proj.prevX = sx; proj.prevY = sy;
          proj.angle = angleDeg;
          proj.vx = Math.cos(rad) * spd;
          proj.vy = Math.sin(rad) * spd;
          proj.visible = true;
          proj.tag = String(tag || 'bullet').trim().toLowerCase() || 'bullet';
          proj.ttl = lifeSec > 0 && Number.isFinite(lifeSec) ? lifeSec : 1.6;
          proj.destroyOnOffscreen = true;
          proj.destroyOnWall = Boolean(destroyOnWall);
          return proj.name;
        },
        setActorLifetime(name, lifeSec, destroyOffscreen, destroyOnWall) {
          const a = actors.get(slug(name));
          if (!a) return;
          a.ttl = lifeSec > 0 && Number.isFinite(lifeSec) ? lifeSec : undefined;
          a.destroyOnOffscreen = Boolean(destroyOffscreen);
          a.destroyOnWall = Boolean(destroyOnWall);
        },
        isActorOffscreen(name, marginPx) {
          const a = actors.get(slug(name));
          if (!a) return true;
          const m = Number.isFinite(marginPx) ? marginPx : 24;
          const { hw, hh } = actorHalf(a);
          return a.x + hw < cam.x - m || a.x - hw > cam.x + W + m || a.y + hh < cam.y - m || a.y - hh > cam.y + H + m;
        },
        setActorInvulnerable(name, durationSec) {
          const a = actors.get(slug(name));
          if (!a) return;
          a.invulnTimer = Math.max(0, Math.min(30, Number.isFinite(durationSec) ? durationSec : 0));
        },
        isActorInvulnerable(name) {
          const a = actors.get(slug(name));
          return Boolean(a && a.invulnTimer > 0);
        },
        hasActorCeilingAbove(name, clearancePx) {
          const a = actors.get(slug(name));
          if (!a) return false;
          const clr = Math.max(1, Number.isFinite(clearancePx) ? clearancePx : 12);
          const { cx, cy } = actorHitboxCenter(a);
          const { hw, hh } = actorHalf(a);
          const c0 = Math.floor((cx - Math.max(1, hw - 2)) / TILE_SIZE);
          const c1 = Math.floor((cx + Math.max(1, hw - 2)) / TILE_SIZE);
          const r0 = Math.floor((cy - hh - clr) / TILE_SIZE);
          const r1 = Math.floor((cy - hh - 0.5) / TILE_SIZE);
          for (let r = r0; r <= r1; r++) {
            for (let c = c0; c <= c1; c++) {
              if (solidCell(c, r)) return true;
            }
          }
          return false;
        },
        getCollisionActor(slot) { return slot === 'b' ? collisionCtx.b : collisionCtx.a; },
        isTouchingActor(a, b) {
          const A = actors.get(slug(a)), B = actors.get(slug(b));
          if (!A || !B || !A.visible || !B.visible) return false;
          const ha = actorHalf(A), hb = actorHalf(B);
          const ca = actorHitboxCenter(A), cb = actorHitboxCenter(B);
          return Math.abs(ca.cx - cb.cx) < ha.hw + hb.hw && Math.abs(ca.cy - cb.cy) < ha.hh + hb.hh;
        },
        isTouchingTag(name, tag) {
          const A = actors.get(slug(name));
          if (!A || !A.visible) return false;
          const ha = actorHalf(A), ca = actorHitboxCenter(A);
          for (const B of actors.values()) {
            if (B === A || !B.visible || B.tag !== tag) continue;
            const hb = actorHalf(B), cb = actorHitboxCenter(B);
            if (Math.abs(ca.cx - cb.cx) < ha.hw + hb.hw && Math.abs(ca.cy - cb.cy) < ha.hh + hb.hh) return true;
          }
          return false;
        },
        getTouchedActorByTag(name, tag) {
          const A = actors.get(slug(name));
          if (!A || !A.visible) return '';
          const ha = actorHalf(A), ca = actorHitboxCenter(A);
          for (const B of actors.values()) {
            if (B === A || !B.visible || B.tag !== tag) continue;
            const hb = actorHalf(B), cb = actorHitboxCenter(B);
            if (Math.abs(ca.cx - cb.cx) < ha.hw + hb.hw && Math.abs(ca.cy - cb.cy) < ha.hh + hb.hh) return B.name;
          }
          return '';
        },
        isTouchingEdge(name) {
          const A = actors.get(slug(name));
          if (!A) return false;
          const { hw, hh } = actorHalf(A);
          const { cx, cy } = actorHitboxCenter(A);
          const wd = worldDims();
          return cx - hw <= 0 || cx + hw >= wd.worldW || cy - hh <= 0 || cy + hh >= wd.worldH;
        },
        isTouchingMouse(name) {
          const A = actors.get(slug(name));
          if (!A || !A.visible) return false;
          const { hw, hh } = actorHalf(A);
          const { cx, cy } = actorHitboxCenter(A);
          const wm = worldMouse();
          return Math.abs(wm.x - cx) <= hw && Math.abs(wm.y - cy) <= hh;
        },
        isTouchingSolidTile(name) {
          const A = actors.get(slug(name));
          if (!A) return false;
          const { hw, hh } = actorHalf(A);
          const { cx, cy } = actorHitboxCenter(A);
          return !!findActorRectHit(cx, cy, hw * 0.85, hh * 0.85);
        },
        isSolidTileAt(x, y) { return solidCell(Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE)); },
        isTileSolidAtCell(c, r) { return solidCell(Math.floor(c), Math.floor(r)); },
        isTouchingTileZone(name, zone) {
          const A = actors.get(slug(name));
          if (!A) return false;
          const { hw, hh } = actorHalf(A);
          const { cx, cy } = actorHitboxCenter(A);
          return !!findActorRectHit(cx, cy, hw * 0.85, hh * 0.85, zoneToCode(zone));
        },
        isTileZoneAt(x, y, zone) {
          return zoneCell(Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE), zoneToCode(zone));
        },
        setTileAt(c, r, spriteId, solid) {
          const colI = Math.floor(c), rowI = Math.floor(r);
          if (colI < 0 || rowI < 0 || colI >= runtimeTilemap.cols || rowI >= runtimeTilemap.rows) return;
          const idx = rowI * runtimeTilemap.cols + colI;
          const sp =
            findAssetByIdOrName(spriteId, 'tile') ||
            findAssetByIdOrName(spriteId, 'sprite');
          const id = sp ? sp.id : spriteId;
          let palIdx = runtimeTilemap.palette.indexOf(id) + 1;
          if (palIdx === 0 && id && runtimeTilemap.palette.length < MAX_PAL) {
            runtimeTilemap.palette.push(id);
            palIdx = runtimeTilemap.palette.length;
          }
          runtimeTilemap.tiles[idx] = palIdx;
          runtimeTilemap.solid[idx] = solid ? 1 : 0;
        },
        setTileSolidAt(c, r, solid) {
          const colI = Math.floor(c), rowI = Math.floor(r);
          if (colI < 0 || rowI < 0 || colI >= runtimeTilemap.cols || rowI >= runtimeTilemap.rows) return;
          runtimeTilemap.solid[rowI * runtimeTilemap.cols + colI] = solid ? 1 : 0;
        },
        setTileZoneAt(c, r, zone) {
          const colI = Math.floor(c), rowI = Math.floor(r);
          if (colI < 0 || rowI < 0 || colI >= runtimeTilemap.cols || rowI >= runtimeTilemap.rows) return;
          runtimeTilemap.solid[rowI * runtimeTilemap.cols + colI] = zoneToCode(zone);
        },
        clearTileAt(c, r) {
          const colI = Math.floor(c), rowI = Math.floor(r);
          if (colI < 0 || rowI < 0 || colI >= runtimeTilemap.cols || rowI >= runtimeTilemap.rows) return;
          const idx = rowI * runtimeTilemap.cols + colI;
          runtimeTilemap.tiles[idx] = 0; runtimeTilemap.solid[idx] = 0;
        },
        worldToTile(px) { return Math.floor((Number(px) || 0) / TILE_SIZE); },
        getTilemapSize(dim) { return dim === 'rows' ? runtimeTilemap.rows : runtimeTilemap.cols; },
        countActors(tag) {
          if (!tag) return actors.size;
          let n = 0;
          for (const a of actors.values()) if (a.tag === tag) n++;
          return n;
        },
        distanceBetween(a, b) {
          const A = actors.get(slug(a)), B = actors.get(slug(b));
          return A && B ? Math.hypot(A.x - B.x, A.y - B.y) : 0;
        },
        distanceToPoint(a, x, y) {
          const A = actors.get(slug(a));
          return A ? Math.hypot(A.x - x, A.y - y) : 0;
        },
        isKeyDown(key) { return keys.has(String(key || '').toLowerCase()); },
        isAnyKeyDown() { return keys.size > 0; },
        getLastKeyPressed() { return lastKeyPressed; },
        getInputAxis(axis) {
          if (axis === 'vertical') {
            return (keys.has('arrowdown') || keys.has('s') ? 1 : 0) - (keys.has('arrowup') || keys.has('w') ? 1 : 0);
          }
          return (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
        },
        isGamepadConnected(idx) { return !!readPad(idx); },
        isGamepadButtonDown(idx, btn) {
          return isPadBtnDown(readPad(idx), btn);
        },
        getGamepadAxis(idx, ax) {
          const p = readPad(idx);
          if (!p) return 0;
          const v = p.axes[GP_AXIS[ax] ?? 0] || 0;
          return Math.abs(v) < gamepadDeadzone ? 0 : Math.round(Math.max(-1, Math.min(1, v)) * 100) / 100;
        },
        setGamepadDeadzone(dz) {
          gamepadDeadzone = Math.max(0, Math.min(0.6, Number.isFinite(dz) ? dz : 0.15));
        },
        rumbleGamepad(idx, strength, durationMs) {
          const p = readPad(idx);
          const act = p && p.vibrationActuator;
          if (act && typeof act.playEffect === 'function') {
            const s = Math.max(0, Math.min(1, Number.isFinite(strength) ? strength : 0.5));
            const ms = Math.max(20, Math.min(2000, Math.round(Number.isFinite(durationMs) ? durationMs : 120)));
            try { act.playEffect('dual-rumble', { startDelay: 0, duration: ms, weakMagnitude: s, strongMagnitude: s }); } catch {}
          }
        },
        raycastTileDistance(x, y, angleDeg, maxDist) {
          const limit = Math.max(1, Math.min(1600, Number.isFinite(maxDist) ? maxDist : 320));
          const rad = (angleDeg * Math.PI) / 180;
          const dx = Math.cos(rad), dy = Math.sin(rad);
          for (let d = 0; d <= limit; d += 4) {
            const colI = Math.floor((x + dx * d) / TILE_SIZE);
            const rowI = Math.floor((y + dy * d) / TILE_SIZE);
            if (colI < 0 || rowI < 0 || colI >= runtimeTilemap.cols || rowI >= runtimeTilemap.rows) return Math.round(d);
            if (runtimeTilemap.solid[rowI * runtimeTilemap.cols + colI] === 1) return Math.round(d);
          }
          return Math.round(limit);
        },
        raycastActorHit(x, y, angleDeg, maxDist, tag) {
          const limit = Math.max(1, Math.min(1600, Number.isFinite(maxDist) ? maxDist : 320));
          const cleanTag = String(tag || '').trim().toLowerCase();
          const rad = (angleDeg * Math.PI) / 180;
          const dx = Math.cos(rad), dy = Math.sin(rad);
          for (let d = 4; d <= limit; d += 4) {
            const px = x + dx * d, py = y + dy * d;
            const colI = Math.floor(px / TILE_SIZE), rowI = Math.floor(py / TILE_SIZE);
            if (colI < 0 || rowI < 0 || colI >= runtimeTilemap.cols || rowI >= runtimeTilemap.rows) return '';
            if (runtimeTilemap.solid[rowI * runtimeTilemap.cols + colI] === 1) return '';
            for (const a of actors.values()) {
              if (!a.visible) continue;
              if (cleanTag && a.tag !== cleanTag) continue;
              const { hw, hh } = actorHalf(a);
              const { cx, cy } = actorHitboxCenter(a);
              if (Math.abs(px - cx) <= hw && Math.abs(py - cy) <= hh) return a.name;
            }
          }
          return '';
        },
        getMouseX() { return worldMouse().x; },
        getMouseY() { return worldMouse().y; },
        isMouseDown() { return mouse.down; },
        getTimer() { return Math.round(timerSec * 100) / 100; },
        resetTimer() { timerSec = 0; },
        getFrameCount() { return frameCount; },
        switchScene(target, trans) {
          const found = scenes.find((s) => s.id === target || s.name.toLowerCase() === String(target).toLowerCase());
          if (!found) return;
          runSceneExit(currentSceneId);
          currentSceneId = found.id;
          bgColorOverride = null; backdropOverride = null; parallaxOverride = null;
          parallaxLayerOverrides.clear();
          cam = { x: 0, y: 0, followActor: '', followSmooth: 0.18, clampBounds: true, lookAheadX: 0, currentLookAheadX: 0 };
          worldGravity = { gx: 0, gy: 0 };
          actors.clear(); particles = []; emitters.clear(); drawings.length = 0; scheduledTasks = [];
          hitstopTimer = 0; timeScale = 1; patrolAccum = 0; afterimages = []; bolts = []; ambientDarkness = { amount: 0, colorIdx: 0 }; lights = [];
          firedTriggers.clear(); insideTriggers.clear(); lastCheckpoint = null; collisionCtx = { a: '', b: '' };
          loadSceneTilemap(found.id);
          spawnSceneObjects();
          if (trans && trans !== 'none') transition = { kind: trans, timer: 0.35, duration: 0.35 };
          runSceneEnter(found.id);
        },
        stepScene(dir, trans) {
          const idx = scenes.findIndex((s) => s.id === currentSceneId);
          let nextIdx = 0;
          if (dir === 'next') nextIdx = (idx + 1) % scenes.length;
          else if (dir === 'prev') nextIdx = (idx - 1 + scenes.length) % scenes.length;
          api.switchScene(scenes[nextIdx].id, trans);
        },
        restartScene(trans) { api.switchScene(currentSceneId, trans); },
        getCurrentSceneId() { return currentSceneId; },
        getCurrentSceneName() { return getActiveScene().name; },
        getCurrentSceneIndex() { return Math.max(1, scenes.findIndex((s) => s.id === currentSceneId) + 1); },
        getSceneCount() { return scenes.length; },
        isSceneActive(t) {
          const s = getActiveScene();
          return s.id === t || s.name.toLowerCase() === String(t).toLowerCase();
        },
        broadcast(msg) { runBroadcast(msg); },
        scheduleAfter(sec, fn) { scheduledTasks.push({ remainingSec: Math.max(0.01, sec), fn }); },
        setBgColor(ci) { bgColorOverride = Math.max(0, Math.min(63, Math.trunc(ci))); },
        setBackdrop(id) { backdropOverride = id || ''; },
        cameraShake(px, sec) { shake.intensity = Math.max(0, px); shake.timer = Math.max(0.05, sec); shake.maxTimer = shake.timer; },
        screenFlash(ci, sec) { flash.colorIdx = ci; flash.timer = Math.max(0.05, sec); flash.maxTimer = flash.timer; },
        hitstop(sec) { hitstopTimer = Math.max(hitstopTimer, Math.max(0, Math.min(2, Number.isFinite(sec) ? sec : 0.06))); },
        setTimeScale(pct) { timeScale = Math.max(0.1, Math.min(3, (Number.isFinite(pct) ? pct : 100) / 100)); },
        setAmbientDarkness(pct, ci) { ambientDarkness = { amount: Math.max(0, Math.min(0.98, (Number.isFinite(pct) ? pct : 0) / 100)), colorIdx: Math.max(0, Math.min(63, Math.round(ci ?? 0))) }; },
        drawLight(x, y, r, strPct) { if (lights.length >= 64) return; lights.push({ x, y, radius: Math.max(4, Math.min(480, Number.isFinite(r) ? r : 80)), strength: Math.max(0, Math.min(1, (Number.isFinite(strPct) ? strPct : 100) / 100)) }); },
        drawLightning(x1, y1, x2, y2, ci, w, jitter, sec) { if (bolts.length >= 48) bolts.shift(); const ml = Math.max(1 / 60, Math.min(2, Number.isFinite(sec) && sec > 0 ? sec : 0.1)); boltSeed++; bolts.push({ x1, y1, x2, y2, colorIdx: Math.max(0, Math.min(63, Math.round(ci ?? 14))), width: Math.max(1, Math.min(12, Number.isFinite(w) && w > 0 ? w : 2)), jitterPx: Math.max(0, Math.min(48, Number.isFinite(jitter) ? jitter : 10)), life: ml, maxLife: ml, seed: boltSeed }); },
        setCrtEnabled(enabled) {
          crtOn = !!enabled;
          document.body.classList.toggle('is-crt', crtOn);
          if (btnCrt) btnCrt.className = crtOn ? 'active' : '';
        },
        setColorCycleEnabled() {},
        setColorCycleSpeed() {},
        setAllColorCyclesEnabled() {},
        spawnParticles(x, y, cnt, ci, style) { pushParticles(x, y, cnt, ci, style); },
        burstParticlesOnActor(actorName, style, cnt, dx, dy, ci) {
          const ac = actors.get(slug(actorName));
          if (ac) pushParticles(ac.x + dx, ac.y + dy, cnt, ci, style);
        },
        startEmitter(name, style, x, y, rate, ci) {
          emitters.set(String(name), { name, style, x, y, ratePerFrame: Math.max(0, rate), colorIdx: ci, accum: 0, offsetX: 0, offsetY: 0, followRotation: true });
        },
        attachEmitterToActor(name, actorName, dx, dy, rot) {
          const em = emitters.get(String(name));
          if (em) { em.attachActor = slug(actorName); em.offsetX = dx; em.offsetY = dy; em.followRotation = !!rot; }
        },
        setEmitterRate(name, r) { const em = emitters.get(String(name)); if (em) em.ratePerFrame = Math.max(0, r); },
        moveEmitter(name, x, y) { const em = emitters.get(String(name)); if (em) { em.attachActor = undefined; em.x = x; em.y = y; } },
        stopEmitter(name) { emitters.delete(String(name)); },
        clearParticles() { particles = []; emitters.clear(); },
        clearDrawings() { drawings.length = 0; },
        drawRect(x, y, w, h, ci) { if (drawings.length >= 2600) drawings.splice(0, 200); drawings.push({ kind: 'rect', x, y, w, h, colorIdx: ci }); },
        drawRectOutline(x, y, w, h, ci) { if (drawings.length >= 2600) drawings.splice(0, 200); drawings.push({ kind: 'rect-outline', x, y, w, h, colorIdx: ci }); },
        drawCircle(x, y, r, ci) { if (drawings.length >= 2600) drawings.splice(0, 200); drawings.push({ kind: 'circle', x, y, r, colorIdx: ci }); },
        drawCircleOutline(x, y, r, ci, lw) { if (drawings.length >= 2600) drawings.splice(0, 200); drawings.push({ kind: 'circle-outline', x, y, r: Math.max(1, r), colorIdx: ci, width: Math.max(1, Math.min(12, Math.round(lw || 1))) }); },
        drawLine(x1, y1, x2, y2, ci, lw) { if (drawings.length >= 2600) drawings.splice(0, 200); drawings.push({ kind: 'line', x1, y1, x2, y2, colorIdx: ci, width: lw || 2 }); },
        drawPixel(x, y, ci, sz) { if (drawings.length >= 2600) drawings.splice(0, 200); drawings.push({ kind: 'pixel', x, y, colorIdx: ci, size: sz ? Math.max(1, Math.min(8, Math.round(sz))) : 1 }); },
        drawDotSphere(x, y, r, ci, aci, lbl, spd) { if (drawings.length >= 2600) drawings.splice(0, 200); drawings.push({ kind: 'dot-sphere', x, y, r: Math.max(12, Math.min(240, r || 80)), colorIdx: ci, accentColorIdx: aci == null ? 14 : aci, label: String(lbl || '').slice(0, 12), speed: Number.isFinite(spd) ? spd : 0.9 }); },
        drawPseudo3dRoad(hy, sc, cv, off, rci, gci, cci) { if (drawings.length >= 2600) drawings.splice(0, 200); drawings.push({ kind: 'pseudo3d-road', horizonY: Number.isFinite(hy) ? hy : 150, scroll: Number.isFinite(sc) ? sc : 0, curve: Number.isFinite(cv) ? cv : 0, offset: Number.isFinite(off) ? off : 0, colorIdx: rci == null ? 0 : rci, grassColorIdx: gci == null ? 4 : gci, curbColorIdx: cci == null ? 3 : cci }); },
        drawMiniRaycast(x, y, ang, fov, wci, fci, cci) { if (drawings.length >= 2600) drawings.splice(0, 200); drawings.push({ kind: 'mini-raycast', x: Number.isFinite(x) ? x : 48, y: Number.isFinite(y) ? y : 144, angleDeg: Number.isFinite(ang) ? ang : 0, fovDeg: Number.isFinite(fov) ? fov : 60, colorIdx: wci == null ? 9 : wci, floorColorIdx: fci == null ? 0 : fci, ceilColorIdx: cci == null ? 11 : cci }); },
        drawBar(x, y, w, h, val, max, ci, hud) { if (drawings.length >= 2600) drawings.splice(0, 200); drawings.push({ kind: 'bar', x, y, w, h, value: val, max: max || 100, colorIdx: ci, hud: !!hud }); },
        drawText(text, x, y, ci, sz, hud) { if (drawings.length >= 2600) drawings.splice(0, 200); drawings.push({ kind: 'text', text: String(text), x, y, colorIdx: ci, fontSize: sz || 14, hud: !!hud }); },
        // Audio
        playAssetSound(assetId) {
          const a = findAssetByIdOrName(assetId);
          if (!a) return;
          if (a.kind === 'sfx') playSfx(a.sfxKind || 'jump');
          else if (a.kind === 'sample') playTone(a.sampleWaveform || 'square', a.sampleFreq || 440, a.sampleDurationMs || 180);
          else if (a.kind === 'music') api.playMusicAsset(a.id, false);
        },
        playMusicAsset(assetId, loop) {
          const a = findAssetByIdOrName(assetId, 'music');
          if (!a) return;
          if (a.audioDataUrl && parseAndStartMod(a.audioDataUrl, loop)) return;
          stopModPlayer();
          const rows = Array.isArray(a.patternRows) && a.patternRows.length === 4 ? a.patternRows : ['1001001001001010','0010001010010010','1000100010001010','0010001000100011'];
          musicPlayer = { bpm: a.bpm || 120, rows, step: -1, accumMs: 9999, loop: !!loop };
        },
        stopMusic() { musicPlayer = null; stopModPlayer(); },
        isMusicPlaying() { return !!musicPlayer || !!modPlayer; },
        playSfx,
        playTone,
        playDrum,
        setVolume(pct) {
          masterVolume = Math.max(0, Math.min(1, pct / 100));
          if (masterGain && audioCtx) masterGain.gain.setTargetAtTime(masterVolume, audioCtx.currentTime, 0.015);
        },
        // Files & Save Data
        writeDiskFile(name, content) { if (name) diskFiles.set(String(name), String(content)); },
        appendDiskFile(name, line) {
          if (!name) return;
          const prev = diskFiles.get(String(name)) || '';
          diskFiles.set(String(name), prev ? prev + '\\n' + String(line) : String(line));
        },
        readDiskFile(name) { return diskFiles.get(String(name)) || ''; },
        diskFileExists(name) { return diskFiles.has(String(name)); },
        deleteDiskFile(name) { diskFiles.delete(String(name)); },
        listDiskFiles() { return Array.from(diskFiles.keys()); },
        saveData(k, v) { try { localStorage.setItem(SAVE_PREFIX + String(k), JSON.stringify(v)); } catch {} },
        loadData(k, fallback) {
          try {
            const raw = localStorage.getItem(SAVE_PREFIX + String(k));
            return raw === null ? fallback : JSON.parse(raw);
          } catch { return fallback; }
        },
        hasSavedData(k) { try { return localStorage.getItem(SAVE_PREFIX + String(k)) !== null; } catch { return false; } },
        deleteSavedData(k) { try { localStorage.removeItem(SAVE_PREFIX + String(k)); } catch {} },
        clearSavedData() {
          try {
            for (let i = localStorage.length - 1; i >= 0; i--) {
              const k = localStorage.key(i);
              if (k && k.startsWith(SAVE_PREFIX)) localStorage.removeItem(k);
            }
          } catch {}
        },
        listPulsarFolder() { return [CARTRIDGE.meta.title || 'Game']; },
        getCurrentDiskName() { return CARTRIDGE.meta.title || 'Game'; },
        pulsarDiskExists(n) { return String(n) === (CARTRIDGE.meta.title || 'Game'); },
        listDiskAssets(kind) { return assetsList.filter((a) => !kind || kind === 'all' || a.kind === kind).map((a) => a.name); },
        diskAssetExists(n, kind) { return !!findAssetByIdOrName(n, kind === 'all' ? undefined : kind); },
        openPulsarApp() {},
      };

      // JSON AST Helpers
      const fVal = (b, k, def) => (b && b.fields && b.fields[k] !== undefined ? b.fields[k] : def);
      const inBlock = (b, k) => (b && b.inputs && b.inputs[k] ? (b.inputs[k].block || b.inputs[k].shadow || null) : null);
      const nextBlock = (b) => (b && b.next && b.next.block ? b.next.block : null);
      const varKey = (b, k, map) => {
        const fv = b && b.fields ? b.fields[k] : null;
        if (!fv) return '';
        if (typeof fv === 'object') {
          const id = fv.id ? String(fv.id) : '';
          return (id && map.get(id)) || String(fv.name || id || '');
        }
        return map.get(String(fv)) || String(fv);
      };
      const toNum = (v) => (typeof v === 'number' ? (Number.isFinite(v) ? v : 0) : typeof v === 'boolean' ? (v ? 1 : 0) : typeof v === 'string' ? (Number.isFinite(Number(v)) ? Number(v) : 0) : 0);
      const toBool = (v) => (typeof v === 'boolean' ? v : typeof v === 'number' ? v !== 0 && !Number.isNaN(v) : typeof v === 'string' ? v.length > 0 && v !== '0' && v.toLowerCase() !== 'false' : Array.isArray(v) ? v.length > 0 : false);
      const toStr = (v) => (v === null || v === undefined ? '' : typeof v === 'string' ? v : typeof v === 'number' ? (Number.isFinite(v) ? (Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100)) : '0') : typeof v === 'boolean' ? (v ? 'true' : 'false') : Array.isArray(v) ? v.map(toStr).join(', ') : '');

      function resolveIdx(where, len, at, ins) {
        const max = ins ? len : len - 1;
        if (where === 'FIRST') return 0;
        if (where === 'LAST') return ins ? len : len - 1;
        if (where === 'RANDOM') return len <= 0 ? 0 : Math.floor(Math.random() * (ins ? len + 1 : len));
        if (where === 'FROM_END') return ins ? len - Math.floor(at) + 1 : len - Math.floor(at);
        return Math.max(0, Math.min(max, Math.floor(at) - 1));
      }

      function callProc(b, ctx, expectsReturn) {
        const name = String(fVal(b, 'NAME', ''));
        const def = ctx.procs.get(name);
        if (!def || ctx.callDepth >= 16 || ctx.stepsLeft <= 0) return expectsReturn ? 0 : null;
        const args = def.paramKeys.map((_, idx) => evalExpr(inBlock(b, 'ARG' + idx), ctx));
        const saved = new Map();
        for (let i = 0; i < def.paramKeys.length; i++) {
          const key = def.paramKeys[i];
          saved.set(key, { had: ctx.vars.has(key), val: ctx.vars.get(key) });
          ctx.vars.set(key, args[i] ?? 0);
        }
        const ps = ctx.signal, pr = ctx.returnValue;
        ctx.signal = undefined; ctx.returnValue = undefined; ctx.callDepth++;
        let res = 0;
        try {
          execChain(def.stack, ctx);
          if (ctx.signal === 'return') res = ctx.returnValue ?? 0;
          else if (expectsReturn && def.returnBlock) res = evalExpr(def.returnBlock, ctx);
        } finally {
          ctx.callDepth--; ctx.signal = ps; ctx.returnValue = pr;
          for (const [k, ent] of saved.entries()) {
            if (ent.had) ctx.vars.set(k, ent.val); else ctx.vars.delete(k);
          }
        }
        return res;
      }

      function evalExpr(b, ctx) {
        if (!b || ctx.stepsLeft <= 0) return 0;
        ctx.stepsLeft--;
        switch (b.type) {
          case 'math_number': return Number(fVal(b, 'NUM', 0));
          case 'text': return String(fVal(b, 'TEXT', ''));
          case 'logic_boolean': return fVal(b, 'BOOL', 'FALSE') === 'TRUE';
          case 'logic_null': return null;
          case 'variables_get': return ctx.vars.get(varKey(b, 'VAR', ctx.varNamesById)) ?? 0;
          case 'procedures_callreturn': return callProc(b, ctx, true);
          case 'logic_negate': return !toBool(evalExpr(inBlock(b, 'BOOL'), ctx));
          case 'logic_ternary': return evalExpr(inBlock(b, toBool(evalExpr(inBlock(b, 'IF'), ctx)) ? 'THEN' : 'ELSE'), ctx);
          case 'logic_operation': {
            const a = toBool(evalExpr(inBlock(b, 'A'), ctx));
            return fVal(b, 'OP', 'AND') === 'AND' ? a && toBool(evalExpr(inBlock(b, 'B'), ctx)) : a || toBool(evalExpr(inBlock(b, 'B'), ctx));
          }
          case 'logic_compare': {
            const op = fVal(b, 'OP', 'EQ');
            const a = evalExpr(inBlock(b, 'A'), ctx), bv = evalExpr(inBlock(b, 'B'), ctx);
            const bothN = typeof a === 'number' && typeof bv === 'number';
            if (op === 'EQ') return bothN ? a === bv : toStr(a) === toStr(bv);
            if (op === 'NEQ') return bothN ? a !== bv : toStr(a) !== toStr(bv);
            const na = toNum(a), nb = toNum(bv);
            if (op === 'LT') return na < nb;
            if (op === 'LTE') return na <= nb;
            if (op === 'GT') return na > nb;
            if (op === 'GTE') return na >= nb;
            return false;
          }
          case 'math_arithmetic': {
            const op = fVal(b, 'OP', 'ADD'), a = toNum(evalExpr(inBlock(b, 'A'), ctx)), bv = toNum(evalExpr(inBlock(b, 'B'), ctx));
            if (op === 'ADD') return a + bv;
            if (op === 'MINUS') return a - bv;
            if (op === 'MULTIPLY') return a * bv;
            if (op === 'DIVIDE') return bv === 0 ? 0 : a / bv;
            if (op === 'POWER') return Math.pow(a, bv);
            return 0;
          }
          case 'math_random_int': {
            const f = Math.round(toNum(evalExpr(inBlock(b, 'FROM'), ctx))), t = Math.round(toNum(evalExpr(inBlock(b, 'TO'), ctx)));
            const lo = Math.min(f, t), hi = Math.max(f, t);
            return Math.floor(Math.random() * (hi - lo + 1)) + lo;
          }
          case 'math_random_float': return Math.random();
          case 'math_round': {
            const op = fVal(b, 'OP', 'ROUND'), n = toNum(evalExpr(inBlock(b, 'NUM'), ctx));
            return op === 'ROUNDUP' ? Math.ceil(n) : op === 'ROUNDDOWN' ? Math.floor(n) : Math.round(n);
          }
          case 'math_single': {
            const op = fVal(b, 'OP', 'ABS'), n = toNum(evalExpr(inBlock(b, 'NUM'), ctx));
            if (op === 'ROOT') return Math.sqrt(Math.max(0, n));
            if (op === 'ABS') return Math.abs(n);
            if (op === 'NEG') return -n;
            if (op === 'LN') return n > 0 ? Math.log(n) : 0;
            if (op === 'LOG10') return n > 0 ? Math.log10(n) : 0;
            if (op === 'EXP') return Math.exp(n);
            if (op === 'POW10') return Math.pow(10, n);
            return n;
          }
          case 'math_trig': {
            const op = fVal(b, 'OP', 'SIN'), n = toNum(evalExpr(inBlock(b, 'NUM'), ctx));
            if (op === 'SIN') return Math.sin((n * Math.PI) / 180);
            if (op === 'COS') return Math.cos((n * Math.PI) / 180);
            if (op === 'TAN') return Math.tan((n * Math.PI) / 180);
            if (op === 'ASIN') return (Math.asin(Math.max(-1, Math.min(1, n))) * 180) / Math.PI;
            if (op === 'ACOS') return (Math.acos(Math.max(-1, Math.min(1, n))) * 180) / Math.PI;
            if (op === 'ATAN') return (Math.atan(n) * 180) / Math.PI;
            return 0;
          }
          case 'math_constant': {
            const c = fVal(b, 'CONSTANT', 'PI');
            if (c === 'PI') return Math.PI;
            if (c === 'E') return Math.E;
            if (c === 'GOLDEN_RATIO') return (1 + Math.sqrt(5)) / 2;
            if (c === 'SQRT2') return Math.SQRT2;
            if (c === 'SQRT1_2') return Math.SQRT1_2;
            if (c === 'INFINITY') return Number.MAX_SAFE_INTEGER;
            return 0;
          }
          case 'math_number_property': {
            const prop = fVal(b, 'PROPERTY', 'EVEN'), n = toNum(evalExpr(inBlock(b, 'NUMBER_TO_CHECK'), ctx));
            if (prop === 'EVEN') return n % 2 === 0;
            if (prop === 'ODD') return Math.abs(n % 2) === 1;
            if (prop === 'WHOLE') return n % 1 === 0;
            if (prop === 'POSITIVE') return n > 0;
            if (prop === 'NEGATIVE') return n < 0;
            if (prop === 'DIVISIBLE_BY') { const d = toNum(evalExpr(inBlock(b, 'DIVISOR'), ctx)); return d !== 0 && n % d === 0; }
            return false;
          }
          case 'math_modulo': {
            const a = toNum(evalExpr(inBlock(b, 'DIVIDEND'), ctx)), bv = toNum(evalExpr(inBlock(b, 'DIVISOR'), ctx));
            return bv === 0 ? 0 : a % bv;
          }
          case 'math_constrain': {
            const v = toNum(evalExpr(inBlock(b, 'VALUE'), ctx)), lo = toNum(evalExpr(inBlock(b, 'LOW'), ctx)), hi = toNum(evalExpr(inBlock(b, 'HIGH'), ctx));
            return Math.max(lo, Math.min(hi, v));
          }
          case 'craft_lerp': {
            const a = toNum(evalExpr(inBlock(b, 'A'), ctx)), bv = toNum(evalExpr(inBlock(b, 'B'), ctx)), t = toNum(evalExpr(inBlock(b, 'T'), ctx));
            return a + (bv - a) * t;
          }
          case 'craft_atan2': {
            const x1 = toNum(evalExpr(inBlock(b, 'X1'), ctx)), y1 = toNum(evalExpr(inBlock(b, 'Y1'), ctx));
            const x2 = toNum(evalExpr(inBlock(b, 'X2'), ctx)), y2 = toNum(evalExpr(inBlock(b, 'Y2'), ctx));
            return (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
          }
          case 'text_join': {
            let out = '';
            for (let i = 0; i < 32; i++) {
              if (!b.inputs || !b.inputs['ADD' + i]) break;
              out += toStr(evalExpr(inBlock(b, 'ADD' + i), ctx));
            }
            return out;
          }
          case 'text_length': return toStr(evalExpr(inBlock(b, 'VALUE'), ctx)).length;
          case 'text_isEmpty': return toStr(evalExpr(inBlock(b, 'VALUE'), ctx)).length === 0;
          case 'text_indexOf': {
            const txt = toStr(evalExpr(inBlock(b, 'VALUE'), ctx)), find = toStr(evalExpr(inBlock(b, 'FIND'), ctx));
            const idx = fVal(b, 'END', 'FIRST') === 'LAST' ? txt.lastIndexOf(find) : txt.indexOf(find);
            return idx === -1 ? 0 : idx + 1;
          }
          case 'text_charAt': {
            const txt = toStr(evalExpr(inBlock(b, 'VALUE'), ctx));
            if (!txt.length) return '';
            const idx = resolveIdx(fVal(b, 'WHERE', 'FROM_START'), txt.length, toNum(evalExpr(inBlock(b, 'AT'), ctx)), false);
            return txt.charAt(idx);
          }
          case 'text_getSubstring': {
            const txt = toStr(evalExpr(inBlock(b, 'STRING'), ctx));
            if (!txt.length) return '';
            const s = Math.max(0, resolveIdx(fVal(b, 'WHERE1', 'FIRST'), txt.length, toNum(evalExpr(inBlock(b, 'AT1'), ctx)), false));
            const e = Math.min(txt.length - 1, resolveIdx(fVal(b, 'WHERE2', 'LAST'), txt.length, toNum(evalExpr(inBlock(b, 'AT2'), ctx)), false));
            return e >= s ? txt.slice(s, e + 1) : '';
          }
          case 'text_changeCase': {
            const txt = toStr(evalExpr(inBlock(b, 'TEXT'), ctx)), m = fVal(b, 'CASE', 'UPPERCASE');
            return m === 'UPPERCASE' ? txt.toUpperCase() : m === 'LOWERCASE' ? txt.toLowerCase() : txt;
          }
          case 'text_trim': {
            const txt = toStr(evalExpr(inBlock(b, 'TEXT'), ctx)), m = fVal(b, 'MODE', 'BOTH');
            return m === 'LEFT' ? txt.trimStart() : m === 'RIGHT' ? txt.trimEnd() : txt.trim();
          }
          case 'craft_text_contains': return toStr(evalExpr(inBlock(b, 'TEXT'), ctx)).includes(toStr(evalExpr(inBlock(b, 'FIND'), ctx)));
          case 'craft_text_replace': {
            const find = toStr(evalExpr(inBlock(b, 'FIND'), ctx)), rep = toStr(evalExpr(inBlock(b, 'REPLACE'), ctx)), txt = toStr(evalExpr(inBlock(b, 'TEXT'), ctx));
            return find ? txt.split(find).join(rep) : txt;
          }
          case 'craft_text_split': {
            const txt = toStr(evalExpr(inBlock(b, 'TEXT'), ctx)), sep = toStr(evalExpr(inBlock(b, 'SEP'), ctx));
            return txt ? txt.split(sep) : [];
          }
          case 'craft_list_join': {
            const l = evalExpr(inBlock(b, 'LIST'), ctx), sep = toStr(evalExpr(inBlock(b, 'SEP'), ctx));
            return Array.isArray(l) ? l.map(toStr).join(sep) : toStr(l);
          }
          case 'lists_create_empty': return [];
          case 'lists_create_with': {
            const arr = [];
            for (let i = 0; i < 64; i++) {
              if (!b.inputs || !b.inputs['ADD' + i]) break;
              const t = inBlock(b, 'ADD' + i);
              if (t) arr.push(evalExpr(t, ctx));
            }
            return arr;
          }
          case 'lists_repeat': {
            const item = evalExpr(inBlock(b, 'ITEM'), ctx), cnt = Math.max(0, Math.min(256, Math.floor(toNum(evalExpr(inBlock(b, 'NUM'), ctx)))));
            return new Array(cnt).fill(item);
          }
          case 'lists_length': { const l = evalExpr(inBlock(b, 'VALUE'), ctx); return Array.isArray(l) || typeof l === 'string' ? l.length : 0; }
          case 'lists_isEmpty': { const l = evalExpr(inBlock(b, 'VALUE'), ctx); return Array.isArray(l) || typeof l === 'string' ? l.length === 0 : true; }
          case 'lists_indexOf': {
            const l = evalExpr(inBlock(b, 'VALUE'), ctx);
            if (!Array.isArray(l)) return 0;
            const f = toStr(evalExpr(inBlock(b, 'FIND'), ctx));
            const idx = fVal(b, 'END', 'FIRST') === 'LAST' ? l.map(toStr).lastIndexOf(f) : l.map(toStr).indexOf(f);
            return idx === -1 ? 0 : idx + 1;
          }
          case 'lists_getIndex': {
            const l = evalExpr(inBlock(b, 'VALUE'), ctx);
            if (!Array.isArray(l) || !l.length) return 0;
            const idx = resolveIdx(fVal(b, 'WHERE', 'FROM_START'), l.length, toNum(evalExpr(inBlock(b, 'AT'), ctx)), false);
            if (idx < 0 || idx >= l.length) return 0;
            if (fVal(b, 'MODE', 'GET') === 'GET_REMOVE') return l.splice(idx, 1)[0] ?? 0;
            return l[idx] ?? 0;
          }
          case 'craft_actor_prop': return api.getActorProp(fVal(b, 'ACTOR', 'player'), fVal(b, 'PROP', 'x'));
          case 'craft_actor_tag': return api.getActorTag(fVal(b, 'ACTOR', 'player'));
          case 'craft_actor_get_data': return api.getActorData(toStr(evalExpr(inBlock(b, 'ACTOR'), ctx)), toStr(evalExpr(inBlock(b, 'KEY'), ctx)));
          case 'craft_list_actors_tag': return api.listActorsByTag(fVal(b, 'TAG', 'enemy'));
          case 'craft_raycast_tile_dist': return api.raycastTileDistance(toNum(evalExpr(inBlock(b, 'X'), ctx)), toNum(evalExpr(inBlock(b, 'Y'), ctx)), toNum(evalExpr(inBlock(b, 'ANGLE'), ctx)), toNum(evalExpr(inBlock(b, 'MAX'), ctx)));
          case 'craft_raycast_actor_hit': return api.raycastActorHit(toNum(evalExpr(inBlock(b, 'X'), ctx)), toNum(evalExpr(inBlock(b, 'Y'), ctx)), toNum(evalExpr(inBlock(b, 'ANGLE'), ctx)), toNum(evalExpr(inBlock(b, 'MAX'), ctx)), fVal(b, 'TAG', 'enemy'));
          case 'craft_actor_frame': return api.getActorFrame(fVal(b, 'ACTOR', 'player'));
          case 'craft_actor_frame_count': return api.getActorFrameCount(fVal(b, 'ACTOR', 'player'));
          case 'craft_actor_is_animating': return api.isActorAnimating(fVal(b, 'ACTOR', 'player'));
          case 'craft_actor_anim_state': return api.getActorAnimState(fVal(b, 'ACTOR', 'player'));
          case 'craft_actor_anim_finished': return api.isActorAnimFinished(fVal(b, 'ACTOR', 'player'));
          case 'craft_is_grounded': return api.isActorGrounded(fVal(b, 'ACTOR', 'player'));
          case 'craft_stage_size': return fVal(b, 'DIM', 'width') === 'height' ? H : W;
          case 'craft_world_size': return fVal(b, 'DIM', 'width') === 'height' ? api.getWorldHeight() : api.getWorldWidth();
          case 'craft_camera_prop': return api.getCameraProp(fVal(b, 'AXIS', 'x') === 'y' ? 'y' : 'x');
          case 'craft_current_scene_name': return api.getCurrentSceneName();
          case 'craft_current_scene_index': return api.getCurrentSceneIndex();
          case 'craft_scene_count': return api.getSceneCount();
          case 'craft_is_scene_active': return api.isSceneActive(fVal(b, 'SCENE', ''));
          case 'craft_input_axis': return api.getInputAxis(fVal(b, 'AXIS', 'horizontal'));
          case 'craft_gamepad_connected': return api.isGamepadConnected(Number(fVal(b, 'PAD', 0)));
          case 'craft_gamepad_button': return api.isGamepadButtonDown(Number(fVal(b, 'PAD', 0)), fVal(b, 'BTN', 'a'));
          case 'craft_gamepad_axis': return api.getGamepadAxis(Number(fVal(b, 'PAD', 0)), fVal(b, 'AXIS', 'lx'));
          case 'craft_key_held': return api.isKeyDown(fVal(b, 'KEY', ' '));
          case 'craft_any_key_held': return api.isAnyKeyDown();
          case 'craft_last_key_pressed': return api.getLastKeyPressed();
          case 'craft_music_is_playing': return api.isMusicPlaying();
          case 'craft_touching_actor': return api.isTouchingActor(fVal(b, 'ACTOR_A', 'player'), fVal(b, 'ACTOR_B', 'enemy'));
          case 'craft_touching_tag': return api.isTouchingTag(fVal(b, 'ACTOR', 'player'), fVal(b, 'TAG', 'enemy'));
          case 'craft_actor_touching_name': return api.getTouchedActorByTag(fVal(b, 'ACTOR', 'player'), fVal(b, 'TAG', 'enemy'));
          case 'craft_touching_edge': return api.isTouchingEdge(fVal(b, 'ACTOR', 'player'));
          case 'craft_touching_mouse': return api.isTouchingMouse(fVal(b, 'ACTOR', 'player'));
          case 'craft_touching_solid_tile': return api.isTouchingSolidTile(fVal(b, 'ACTOR', 'player'));
          case 'craft_touching_tile_zone': return api.isTouchingTileZone(fVal(b, 'ACTOR', 'player'), fVal(b, 'ZONE', 'water'));
          case 'craft_solid_tile_at': return api.isSolidTileAt(toNum(evalExpr(inBlock(b, 'X'), ctx)), toNum(evalExpr(inBlock(b, 'Y'), ctx)));
          case 'craft_tile_zone_at': return api.isTileZoneAt(toNum(evalExpr(inBlock(b, 'X'), ctx)), toNum(evalExpr(inBlock(b, 'Y'), ctx)), fVal(b, 'ZONE', 'water'));
          case 'craft_is_tile_solid_cell': return api.isTileSolidAtCell(toNum(evalExpr(inBlock(b, 'COL'), ctx)), toNum(evalExpr(inBlock(b, 'ROW'), ctx)));
          case 'craft_world_to_tile': return api.worldToTile(toNum(evalExpr(inBlock(b, 'PX'), ctx)));
          case 'craft_tilemap_size': return api.getTilemapSize(fVal(b, 'DIM', 'cols'));
          case 'craft_actor_exists': return api.actorExists(fVal(b, 'ACTOR', 'player'));
          case 'craft_actor_count': return api.countActors(fVal(b, 'TAG', ''));
          case 'craft_distance_actors': return api.distanceBetween(fVal(b, 'ACTOR_A', 'player'), fVal(b, 'ACTOR_B', 'enemy'));
          case 'craft_distance_point': return api.distanceToPoint(fVal(b, 'ACTOR', 'player'), toNum(evalExpr(inBlock(b, 'X'), ctx)), toNum(evalExpr(inBlock(b, 'Y'), ctx)));
          case 'craft_mouse_x': return api.getMouseX();
          case 'craft_mouse_y': return api.getMouseY();
          case 'craft_mouse_down': return api.isMouseDown();
          case 'craft_timer': return api.getTimer();
          case 'craft_frame_count': return api.getFrameCount();
          case 'craft_file_read': return api.readDiskFile(toStr(evalExpr(inBlock(b, 'NAME'), ctx)));
          case 'craft_file_exists': return api.diskFileExists(toStr(evalExpr(inBlock(b, 'NAME'), ctx)));
          case 'craft_file_list': return api.listDiskFiles();
          case 'craft_save_get': {
            const k = toStr(evalExpr(inBlock(b, 'KEY'), ctx));
            const dv = evalExpr(inBlock(b, 'DEF'), ctx);
            return api.loadData(k, (typeof dv === 'number' || typeof dv === 'boolean') ? dv : toStr(dv));
          }
          case 'craft_save_has': return api.hasSavedData(toStr(evalExpr(inBlock(b, 'KEY'), ctx)));
          case 'craft_fs_list': return api.listPulsarFolder(fVal(b, 'PATH', '/cartridges'));
          case 'craft_fs_current_disk': return api.getCurrentDiskName();
          case 'craft_fs_disk_exists': return api.pulsarDiskExists(toStr(evalExpr(inBlock(b, 'NAME'), ctx)));
          case 'craft_fs_list_assets': return api.listDiskAssets(fVal(b, 'KIND', 'all'));
          case 'craft_fs_asset_exists': return api.diskAssetExists(toStr(evalExpr(inBlock(b, 'NAME'), ctx)), fVal(b, 'KIND', 'all'));
          case 'craft_collision_actor': return api.getCollisionActor(fVal(b, 'SLOT', 'a') === 'b' ? 'b' : 'a');
          case 'craft_checkpoint_prop': return api.getCheckpointProp(String(fVal(b, 'PROP', 'x')));
          case 'craft_actor_offscreen': return api.isActorOffscreen(fVal(b, 'ACTOR', 'bullet'), toNum(evalExpr(inBlock(b, 'MARGIN'), ctx)));
          case 'craft_is_actor_invulnerable': return api.isActorInvulnerable(fVal(b, 'ACTOR', 'player'));
          case 'craft_ceiling_above': return api.hasActorCeilingAbove(fVal(b, 'ACTOR', 'player'), toNum(evalExpr(inBlock(b, 'PX'), ctx)));
          default: return 0;
        }
      }

      function getListRef(b, ctx) {
        if (!b) return null;
        if (b.type === 'variables_get') {
          const k = varKey(b, 'VAR', ctx.varNamesById);
          const cur = ctx.vars.get(k);
          if (Array.isArray(cur)) return cur;
          const arr = [];
          ctx.vars.set(k, arr);
          return arr;
        }
        const ev = evalExpr(b, ctx);
        return Array.isArray(ev) ? ev : null;
      }

      function execChain(start, ctx) {
        let cur = start;
        while (cur && ctx.stepsLeft > 0 && !ctx.signal) {
          ctx.stepsLeft--;
          switch (cur.type) {
            case 'craft_broadcast': { const m = String(fVal(cur, 'MSG', '')).trim(); if (m) api.broadcast(m); break; }
            case 'craft_spawn_actor': api.spawnActor(fVal(cur, 'ACTOR', 'player'), fVal(cur, 'SPRITE', ''), toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), toNum(evalExpr(inBlock(cur, 'SIZE'), ctx))); break;
            case 'craft_clone_actor': { const t = toStr(evalExpr(inBlock(cur, 'TARGET'), ctx)); if (t) api.cloneActor(fVal(cur, 'SOURCE', 'enemy'), t); break; }
            case 'craft_set_actor_sprite': api.setActorSprite(fVal(cur, 'ACTOR', 'player'), fVal(cur, 'SPRITE', '')); break;
            case 'craft_set_actor_visible': api.setActorVisible(fVal(cur, 'ACTOR', 'player'), fVal(cur, 'MODE', 'SHOW') !== 'HIDE'); break;
            case 'craft_set_actor_size': api.setActorSize(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'SIZE'), ctx))); break;
            case 'craft_change_actor_size': api.changeActorSize(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'DELTA'), ctx))); break;
            case 'craft_set_actor_opacity': api.setActorOpacity(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'OPACITY'), ctx))); break;
            case 'craft_set_actor_flip': api.setActorFlip(fVal(cur, 'ACTOR', 'player'), fVal(cur, 'AXIS', 'x'), fVal(cur, 'STATE', 'OFF') === 'ON'); break;
            case 'craft_set_actor_angle': api.setActorAngle(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'ANGLE'), ctx))); break;
            case 'craft_turn_actor': api.turnActor(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'DEG'), ctx))); break;
            case 'craft_point_towards': api.pointActorTowards(fVal(cur, 'ACTOR', 'player'), fVal(cur, 'TARGET', 'mouse')); break;
            case 'craft_actor_say': api.actorSay(fVal(cur, 'ACTOR', 'player'), toStr(evalExpr(inBlock(cur, 'TEXT'), ctx)), toNum(evalExpr(inBlock(cur, 'SEC'), ctx))); break;
            case 'craft_actor_clear_say': api.clearActorSay(fVal(cur, 'ACTOR', 'player')); break;
            case 'craft_actor_layer': api.setActorLayer(fVal(cur, 'ACTOR', 'player'), fVal(cur, 'ORDER', 'front') === 'back' ? 'back' : 'front'); break;
            case 'craft_actor_set_tag': api.setActorTag(fVal(cur, 'ACTOR', 'enemy'), fVal(cur, 'TAG', '')); break;
            case 'craft_actor_set_data': { const av = evalExpr(inBlock(cur, 'VAL'), ctx); api.setActorData(toStr(evalExpr(inBlock(cur, 'ACTOR'), ctx)), toStr(evalExpr(inBlock(cur, 'KEY'), ctx)), (typeof av === 'number' || typeof av === 'boolean') ? av : toStr(av)); break; }
            case 'craft_actor_change_data': api.changeActorData(toStr(evalExpr(inBlock(cur, 'ACTOR'), ctx)), toStr(evalExpr(inBlock(cur, 'KEY'), ctx)), toNum(evalExpr(inBlock(cur, 'DELTA'), ctx))); break;
            case 'craft_set_actor_hitbox': api.setActorHitbox(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'W'), ctx)), toNum(evalExpr(inBlock(cur, 'H'), ctx)), toNum(evalExpr(inBlock(cur, 'OX'), ctx)), toNum(evalExpr(inBlock(cur, 'OY'), ctx))); break;
            case 'craft_clear_actor_hitbox': api.clearActorHitbox(fVal(cur, 'ACTOR', 'player')); break;
            case 'craft_gamepad_set_deadzone': api.setGamepadDeadzone(toNum(evalExpr(inBlock(cur, 'DZ'), ctx))); break;
            case 'craft_gamepad_rumble': api.rumbleGamepad(Math.trunc(Number(fVal(cur, 'PAD', 0))), toNum(evalExpr(inBlock(cur, 'STR'), ctx)), toNum(evalExpr(inBlock(cur, 'MS'), ctx))); break;
            case 'craft_actor_scale_xy': api.setActorScaleXY(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'SX'), ctx)), toNum(evalExpr(inBlock(cur, 'SY'), ctx))); break;
            case 'craft_actor_flash': api.flashActor(fVal(cur, 'ACTOR', 'player'), Number(fVal(cur, 'COLOR', 2)), toNum(evalExpr(inBlock(cur, 'SEC'), ctx))); break;
            case 'craft_actor_tint': api.setActorTint(fVal(cur, 'ACTOR', 'enemy'), Number(fVal(cur, 'COLOR', 3)), toNum(evalExpr(inBlock(cur, 'STRENGTH'), ctx))); break;
            case 'craft_actor_clear_tint': api.clearActorTint(fVal(cur, 'ACTOR', 'enemy')); break;
            case 'craft_actor_afterimage': api.setActorAfterimage(fVal(cur, 'ACTOR', 'player'), fVal(cur, 'STATE', 'ON') !== 'OFF', Number(fVal(cur, 'COLOR', 14)), toNum(evalExpr(inBlock(cur, 'FADE'), ctx)) || 0.22); break;
            case 'craft_attach_actor': api.attachActor(fVal(cur, 'CHILD', 'thruster'), fVal(cur, 'PARENT', 'player'), toNum(evalExpr(inBlock(cur, 'DX'), ctx)), toNum(evalExpr(inBlock(cur, 'DY'), ctx)), fVal(cur, 'ROT', 'ON') !== 'OFF'); break;
            case 'craft_detach_actor': api.detachActor(fVal(cur, 'CHILD', 'thruster')); break;
            case 'craft_remove_actor': api.removeActor(fVal(cur, 'ACTOR', 'enemy')); break;
            case 'craft_remove_actor_expr': { const n = toStr(evalExpr(inBlock(cur, 'ACTOR'), ctx)); if (n) api.removeActor(n); break; }
            case 'craft_clear_actors': api.clearActors(); break;
            case 'craft_actor_play_anim': api.playActorAnimation(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'FPS'), ctx)), fVal(cur, 'LOOP', 'ON') !== 'OFF'); break;
            case 'craft_actor_play_state': api.playActorAnimState(fVal(cur, 'ACTOR', 'player'), fVal(cur, 'STATE', 'Idle'), fVal(cur, 'RESTART', 'IF_CHANGED') === 'RESTART'); break;
            case 'craft_actor_play_state_expr': api.playActorAnimState(fVal(cur, 'ACTOR', 'player'), toStr(evalExpr(inBlock(cur, 'STATE'), ctx)), fVal(cur, 'RESTART', 'IF_CHANGED') === 'RESTART'); break;
            case 'craft_actor_stop_anim': api.stopActorAnimation(fVal(cur, 'ACTOR', 'player')); break;
            case 'craft_actor_set_frame': api.setActorFrame(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'FRAME'), ctx))); break;
            case 'craft_actor_next_frame': api.nextActorFrame(fVal(cur, 'ACTOR', 'player')); break;
            case 'craft_set_actor_pos': api.setActorPos(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx))); break;
            case 'craft_set_actor_xy': api.setActorAxisPos(fVal(cur, 'ACTOR', 'player'), fVal(cur, 'AXIS', 'x'), toNum(evalExpr(inBlock(cur, 'VAL'), ctx))); break;
            case 'craft_move_actor': api.moveActor(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'DX'), ctx)), toNum(evalExpr(inBlock(cur, 'DY'), ctx))); break;
            case 'craft_move_steps': api.moveActorSteps(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'STEPS'), ctx))); break;
            case 'craft_glide_actor': api.glideActorTo(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), toNum(evalExpr(inBlock(cur, 'SEC'), ctx))); break;
            case 'craft_go_to_target': api.goActorToTarget(fVal(cur, 'ACTOR', 'player'), fVal(cur, 'TARGET', 'random')); break;
            case 'craft_set_actor_vel': api.setActorVelocity(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'VX'), ctx)), toNum(evalExpr(inBlock(cur, 'VY'), ctx))); break;
            case 'craft_change_actor_vel': api.changeActorVelocity(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'DVX'), ctx)), toNum(evalExpr(inBlock(cur, 'DVY'), ctx))); break;
            case 'craft_set_actor_friction': api.setActorFriction(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'FRICTION'), ctx))); break;
            case 'craft_set_actor_gravity': api.setActorGravity(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'GRAVITY'), ctx))); break;
            case 'craft_set_actor_gravity_xy': api.setActorGravityXY(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'GX'), ctx)), toNum(evalExpr(inBlock(cur, 'GY'), ctx))); break;
            case 'craft_set_world_gravity': api.setWorldGravity(toNum(evalExpr(inBlock(cur, 'GX'), ctx)), toNum(evalExpr(inBlock(cur, 'GY'), ctx))); break;
            case 'craft_thrust_actor': api.thrustActor(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'SPEED'), ctx))); break;
            case 'craft_set_actor_restitution': api.setActorRestitution(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'REST'), ctx))); break;
            case 'craft_collide_solid_tiles': api.collideActorWithTiles(fVal(cur, 'ACTOR', 'player')); break;
            case 'craft_set_actor_platform': { const m = fVal(cur, 'MODE', 'oneway'); api.setActorPlatform(fVal(cur, 'ACTOR', 'lift'), m !== 'off', m === 'solid' ? 'solid' : 'oneway'); break; }
            case 'craft_actor_patrol': api.patrolActor(fVal(cur, 'ACTOR', 'lift'), toNum(evalExpr(inBlock(cur, 'X1'), ctx)), toNum(evalExpr(inBlock(cur, 'Y1'), ctx)), toNum(evalExpr(inBlock(cur, 'X2'), ctx)), toNum(evalExpr(inBlock(cur, 'Y2'), ctx)), toNum(evalExpr(inBlock(cur, 'SPEED'), ctx))); break;
            case 'craft_stop_actor_patrol': api.stopActorPatrol(fVal(cur, 'ACTOR', 'lift')); break;
            case 'craft_set_actor_bounce': api.setActorBounce(fVal(cur, 'ACTOR', 'player'), fVal(cur, 'STATE', 'OFF') === 'ON'); break;
            case 'craft_set_actor_wrap': api.setActorWrap(fVal(cur, 'ACTOR', 'player'), fVal(cur, 'STATE', 'OFF') === 'ON'); break;
            case 'craft_keep_in_bounds': api.keepActorInBounds(fVal(cur, 'ACTOR', 'player')); break;
            case 'craft_push_towards': api.pushActorTowards(fVal(cur, 'ACTOR', 'enemy'), toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), toNum(evalExpr(inBlock(cur, 'SPEED'), ctx))); break;
            case 'craft_switch_scene': { const sid = String(fVal(cur, 'SCENE', '')); if (sid) { api.switchScene(sid, fVal(cur, 'TRANSITION', 'fade')); ctx.signal = 'stop'; } break; }
            case 'craft_step_scene': api.stepScene(fVal(cur, 'DIR', 'next'), fVal(cur, 'TRANSITION', 'fade')); ctx.signal = 'stop'; break;
            case 'craft_restart_scene': api.restartScene(fVal(cur, 'TRANSITION', 'fade')); ctx.signal = 'stop'; break;
            case 'craft_set_bg_color': api.setBgColor(Number(fVal(cur, 'COLOR', 0))); break;
            case 'craft_set_backdrop': api.setBackdrop(fVal(cur, 'BACKDROP', '')); break;
            case 'craft_color_cycle_toggle': api.setColorCycleEnabled(fVal(cur, 'NAME', ''), fVal(cur, 'STATE', 'ON') !== 'OFF'); break;
            case 'craft_color_cycle_speed': api.setColorCycleSpeed(fVal(cur, 'NAME', ''), toNum(evalExpr(inBlock(cur, 'FPS'), ctx))); break;
            case 'craft_color_cycle_all': api.setAllColorCyclesEnabled(fVal(cur, 'STATE', 'ON') !== 'OFF'); break;
            case 'craft_set_parallax': api.setBackdropParallax(toNum(evalExpr(inBlock(cur, 'PX'), ctx)), toNum(evalExpr(inBlock(cur, 'PY'), ctx))); break;
            case 'craft_set_parallax_layer': api.setBackdropParallax(toNum(evalExpr(inBlock(cur, 'PX'), ctx)), toNum(evalExpr(inBlock(cur, 'PY'), ctx)), Math.max(0, Math.round(toNum(evalExpr(inBlock(cur, 'LAYER'), ctx))) - 1)); break;
            case 'craft_camera_set_pos': api.setCameraPos(toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx))); break;
            case 'craft_camera_move': api.moveCamera(toNum(evalExpr(inBlock(cur, 'DX'), ctx)), toNum(evalExpr(inBlock(cur, 'DY'), ctx))); break;
            case 'craft_camera_follow': api.followCameraActor(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'SMOOTH'), ctx)), fVal(cur, 'CLAMP', 'ON') !== 'OFF'); break;
            case 'craft_camera_lookahead': api.setCameraLookAhead(toNum(evalExpr(inBlock(cur, 'PX'), ctx))); break;
            case 'craft_camera_stop': api.stopCameraFollow(); break;
            case 'craft_set_checkpoint': api.setCheckpoint(toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), String(fVal(cur, 'NAME', 'cp_1'))); break;
            case 'craft_respawn_checkpoint': api.respawnAtCheckpoint(fVal(cur, 'ACTOR', 'player')); break;
            case 'craft_fire_projectile': api.fireProjectile(fVal(cur, 'SOURCE', 'player'), fVal(cur, 'SPRITE', ''), String(fVal(cur, 'TAG', 'bullet')), toNum(evalExpr(inBlock(cur, 'ANGLE'), ctx)), toNum(evalExpr(inBlock(cur, 'SPEED'), ctx)), toNum(evalExpr(inBlock(cur, 'LIFE'), ctx)), fVal(cur, 'WALL', 'ON') !== 'OFF'); break;
            case 'craft_set_actor_lifetime': api.setActorLifetime(fVal(cur, 'ACTOR', 'bullet'), toNum(evalExpr(inBlock(cur, 'LIFE'), ctx)), fVal(cur, 'OFFSCREEN', 'ON') !== 'OFF', fVal(cur, 'WALL', 'ON') !== 'OFF'); break;
            case 'craft_actor_invulnerable': api.setActorInvulnerable(fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'SEC'), ctx))); break;
            case 'craft_camera_shake': api.cameraShake(toNum(evalExpr(inBlock(cur, 'PX'), ctx)), toNum(evalExpr(inBlock(cur, 'SEC'), ctx))); break;
            case 'craft_screen_flash': api.screenFlash(Number(fVal(cur, 'COLOR', 2)), toNum(evalExpr(inBlock(cur, 'SEC'), ctx))); break;
            case 'craft_hitstop': api.hitstop(toNum(evalExpr(inBlock(cur, 'SEC'), ctx))); break;
            case 'craft_set_time_scale': api.setTimeScale(toNum(evalExpr(inBlock(cur, 'PCT'), ctx))); break;
            case 'craft_set_ambient_darkness': api.setAmbientDarkness(toNum(evalExpr(inBlock(cur, 'PCT'), ctx)), Number(fVal(cur, 'COLOR', 0))); break;
            case 'craft_draw_light': api.drawLight(toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), toNum(evalExpr(inBlock(cur, 'R'), ctx)), toNum(evalExpr(inBlock(cur, 'STRENGTH'), ctx))); break;
            case 'craft_set_crt': api.setCrtEnabled(fVal(cur, 'STATE', 'ON') !== 'OFF'); break;
            case 'craft_spawn_particles': api.spawnParticles(toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), toNum(evalExpr(inBlock(cur, 'COUNT'), ctx)), Number(fVal(cur, 'COLOR', 5)), 'sparks'); break;
            case 'craft_particle_burst_preset': api.spawnParticles(toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), toNum(evalExpr(inBlock(cur, 'COUNT'), ctx)), Number(fVal(cur, 'COLOR', 5)), fVal(cur, 'STYLE', 'sparks')); break;
            case 'craft_emitter_start': api.startEmitter(fVal(cur, 'NAME', 'fx1'), fVal(cur, 'STYLE', 'fire'), toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), toNum(evalExpr(inBlock(cur, 'RATE'), ctx)), Number(fVal(cur, 'COLOR', 5))); break;
            case 'craft_emitter_attach': api.attachEmitterToActor(fVal(cur, 'NAME', 'fx1'), fVal(cur, 'ACTOR', 'player'), toNum(evalExpr(inBlock(cur, 'DX'), ctx)), toNum(evalExpr(inBlock(cur, 'DY'), ctx)), fVal(cur, 'FOLLOW_ROT', 'ON') !== 'OFF'); break;
            case 'craft_particle_burst_actor': api.burstParticlesOnActor(fVal(cur, 'ACTOR', 'player'), fVal(cur, 'STYLE', 'sparks'), toNum(evalExpr(inBlock(cur, 'COUNT'), ctx)), toNum(evalExpr(inBlock(cur, 'DX'), ctx)), toNum(evalExpr(inBlock(cur, 'DY'), ctx)), Number(fVal(cur, 'COLOR', 5))); break;
            case 'craft_emitter_set_rate': api.setEmitterRate(fVal(cur, 'NAME', 'fx1'), toNum(evalExpr(inBlock(cur, 'RATE'), ctx))); break;
            case 'craft_emitter_move': api.moveEmitter(fVal(cur, 'NAME', 'fx1'), toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx))); break;
            case 'craft_emitter_stop': api.stopEmitter(fVal(cur, 'NAME', 'fx1')); break;
            case 'craft_particles_clear': api.clearParticles(); break;
            case 'craft_draw_text': api.drawText(toStr(evalExpr(inBlock(cur, 'TEXT'), ctx)), toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), Number(fVal(cur, 'COLOR', 2)), toNum(evalExpr(inBlock(cur, 'SIZE'), ctx)) || 14, false); break;
            case 'craft_draw_hud_text': api.drawText(toStr(evalExpr(inBlock(cur, 'TEXT'), ctx)), toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), Number(fVal(cur, 'COLOR', 2)), toNum(evalExpr(inBlock(cur, 'SIZE'), ctx)) || 14, true); break;
            case 'craft_draw_rect': api.drawRect(toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), toNum(evalExpr(inBlock(cur, 'W'), ctx)), toNum(evalExpr(inBlock(cur, 'H'), ctx)), Number(fVal(cur, 'COLOR', 6))); break;
            case 'craft_draw_rect_outline': api.drawRectOutline(toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), toNum(evalExpr(inBlock(cur, 'W'), ctx)), toNum(evalExpr(inBlock(cur, 'H'), ctx)), Number(fVal(cur, 'COLOR', 2))); break;
            case 'craft_draw_circle': api.drawCircle(toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), toNum(evalExpr(inBlock(cur, 'R'), ctx)), Number(fVal(cur, 'COLOR', 5))); break;
            case 'craft_draw_circle_outline': api.drawCircleOutline(toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), toNum(evalExpr(inBlock(cur, 'R'), ctx)), Number(fVal(cur, 'COLOR', 9)), toNum(evalExpr(inBlock(cur, 'W'), ctx)) || 1); break;
            case 'craft_draw_line': api.drawLine(toNum(evalExpr(inBlock(cur, 'X1'), ctx)), toNum(evalExpr(inBlock(cur, 'Y1'), ctx)), toNum(evalExpr(inBlock(cur, 'X2'), ctx)), toNum(evalExpr(inBlock(cur, 'Y2'), ctx)), Number(fVal(cur, 'COLOR', 2)), toNum(evalExpr(inBlock(cur, 'W'), ctx)) || 2); break;
            case 'craft_draw_lightning': api.drawLightning(toNum(evalExpr(inBlock(cur, 'X1'), ctx)), toNum(evalExpr(inBlock(cur, 'Y1'), ctx)), toNum(evalExpr(inBlock(cur, 'X2'), ctx)), toNum(evalExpr(inBlock(cur, 'Y2'), ctx)), Number(fVal(cur, 'COLOR', 14)), toNum(evalExpr(inBlock(cur, 'W'), ctx)) || 2, toNum(evalExpr(inBlock(cur, 'JITTER'), ctx)), toNum(evalExpr(inBlock(cur, 'SEC'), ctx))); break;
            case 'craft_draw_pixel': api.drawPixel(toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), Number(fVal(cur, 'COLOR', 2)), 1); break;
            case 'craft_draw_dot_sphere': { const spd = toNum(evalExpr(inBlock(cur, 'SPEED'), ctx)); api.drawDotSphere(toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), toNum(evalExpr(inBlock(cur, 'R'), ctx)) || 80, Number(fVal(cur, 'COLOR', 9)), Number(fVal(cur, 'ACCENT', 14)), toStr(evalExpr(inBlock(cur, 'LABEL'), ctx)), Number.isFinite(spd) && spd !== 0 ? spd : 0.9); break; }
            case 'craft_draw_pseudo3d_road': api.drawPseudo3dRoad(toNum(evalExpr(inBlock(cur, 'Y'), ctx)), toNum(evalExpr(inBlock(cur, 'SCROLL'), ctx)), toNum(evalExpr(inBlock(cur, 'CURVE'), ctx)), toNum(evalExpr(inBlock(cur, 'OFFSET'), ctx)), Number(fVal(cur, 'ROAD', 0)), Number(fVal(cur, 'GRASS', 4)), Number(fVal(cur, 'CURB', 3))); break;
            case 'craft_draw_mini_raycast': api.drawMiniRaycast(toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), toNum(evalExpr(inBlock(cur, 'ANGLE'), ctx)), toNum(evalExpr(inBlock(cur, 'FOV'), ctx)) || 60, Number(fVal(cur, 'WALL', 9)), Number(fVal(cur, 'FLOOR', 0)), Number(fVal(cur, 'CEIL', 11))); break;
            case 'craft_draw_bar': api.drawBar(toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), toNum(evalExpr(inBlock(cur, 'W'), ctx)), toNum(evalExpr(inBlock(cur, 'H'), ctx)), toNum(evalExpr(inBlock(cur, 'VAL'), ctx)), toNum(evalExpr(inBlock(cur, 'MAX'), ctx)) || 100, Number(fVal(cur, 'COLOR', 4)), false); break;
            case 'craft_draw_hud_bar': api.drawBar(toNum(evalExpr(inBlock(cur, 'X'), ctx)), toNum(evalExpr(inBlock(cur, 'Y'), ctx)), toNum(evalExpr(inBlock(cur, 'W'), ctx)), toNum(evalExpr(inBlock(cur, 'H'), ctx)), toNum(evalExpr(inBlock(cur, 'VAL'), ctx)), toNum(evalExpr(inBlock(cur, 'MAX'), ctx)) || 100, Number(fVal(cur, 'COLOR', 4)), true); break;
            case 'craft_clear_drawings': api.clearDrawings(); break;
            case 'craft_set_tile_at': api.setTileAt(toNum(evalExpr(inBlock(cur, 'COL'), ctx)), toNum(evalExpr(inBlock(cur, 'ROW'), ctx)), fVal(cur, 'SPRITE', ''), fVal(cur, 'SOLID', 'OFF') === 'ON'); break;
            case 'craft_clear_tile_at': api.clearTileAt(toNum(evalExpr(inBlock(cur, 'COL'), ctx)), toNum(evalExpr(inBlock(cur, 'ROW'), ctx))); break;
            case 'craft_set_tile_solid_at': api.setTileSolidAt(toNum(evalExpr(inBlock(cur, 'COL'), ctx)), toNum(evalExpr(inBlock(cur, 'ROW'), ctx)), fVal(cur, 'SOLID', 'OFF') === 'ON'); break;
            case 'craft_set_tile_zone_at': api.setTileZoneAt(toNum(evalExpr(inBlock(cur, 'COL'), ctx)), toNum(evalExpr(inBlock(cur, 'ROW'), ctx)), fVal(cur, 'ZONE', 'wall')); break;
            case 'craft_play_asset_sound': api.playAssetSound(fVal(cur, 'SOUND', '')); break;
            case 'craft_play_sfx': api.playSfx(fVal(cur, 'SFX', 'jump')); break;
            case 'craft_play_tone': api.playTone(fVal(cur, 'WAVE', 'square'), toNum(evalExpr(inBlock(cur, 'FREQ'), ctx)) || 440, toNum(evalExpr(inBlock(cur, 'DUR'), ctx)) || 140); break;
            case 'craft_play_note': api.playTone(fVal(cur, 'WAVE', 'square'), Number(fVal(cur, 'NOTE', 440)), toNum(evalExpr(inBlock(cur, 'DUR'), ctx)) || 180); break;
            case 'craft_play_drum': api.playDrum(fVal(cur, 'DRUM', 'kick')); break;
            case 'craft_set_volume': api.setVolume(toNum(evalExpr(inBlock(cur, 'VOL'), ctx))); break;
            case 'craft_play_music': api.playMusicAsset(fVal(cur, 'MUSIC', ''), fVal(cur, 'LOOP', 'ON') !== 'OFF'); break;
            case 'craft_stop_music': api.stopMusic(); break;
            case 'craft_reset_timer': api.resetTimer(); break;
            case 'controls_if': {
              let matched = false;
              for (let i = 0; i < 32; i++) {
                if (!cur.inputs || !cur.inputs['IF' + i]) break;
                if (toBool(evalExpr(inBlock(cur, 'IF' + i), ctx))) {
                  execChain(inBlock(cur, 'DO' + i), ctx);
                  matched = true; break;
                }
              }
              if (!matched && cur.inputs && cur.inputs.ELSE) execChain(inBlock(cur, 'ELSE'), ctx);
              break;
            }
            case 'controls_repeat_ext': {
              const t = Math.max(0, Math.min(500, Math.floor(toNum(evalExpr(inBlock(cur, 'TIMES'), ctx)))));
              const body = inBlock(cur, 'DO');
              for (let i = 0; i < t && ctx.stepsLeft > 0; i++) {
                execChain(body, ctx);
                if (ctx.signal === 'break') { ctx.signal = undefined; break; }
                if (ctx.signal === 'continue') { ctx.signal = undefined; continue; }
                if (ctx.signal) break;
              }
              break;
            }
            case 'controls_for': {
              const vk = varKey(cur, 'VAR', ctx.varNamesById);
              const f = toNum(evalExpr(inBlock(cur, 'FROM'), ctx)), t = toNum(evalExpr(inBlock(cur, 'TO'), ctx));
              const rb = Math.abs(toNum(evalExpr(inBlock(cur, 'BY'), ctx)));
              const st = rb === 0 ? 1 : f <= t ? rb : -rb;
              const body = inBlock(cur, 'DO');
              let it = 0;
              for (let v = f; (st > 0 ? v <= t : v >= t) && it < 500 && ctx.stepsLeft > 0; v += st, it++) {
                if (vk) ctx.vars.set(vk, v);
                execChain(body, ctx);
                if (ctx.signal === 'break') { ctx.signal = undefined; break; }
                if (ctx.signal === 'continue') { ctx.signal = undefined; continue; }
                if (ctx.signal) break;
              }
              break;
            }
            case 'controls_forEach': {
              const vk = varKey(cur, 'VAR', ctx.varNamesById);
              const lv = evalExpr(inBlock(cur, 'LIST'), ctx);
              const items = Array.isArray(lv) ? [...lv] : [];
              const body = inBlock(cur, 'DO');
              for (let i = 0; i < Math.min(items.length, 500) && ctx.stepsLeft > 0; i++) {
                if (vk) ctx.vars.set(vk, items[i]);
                execChain(body, ctx);
                if (ctx.signal === 'break') { ctx.signal = undefined; break; }
                if (ctx.signal === 'continue') { ctx.signal = undefined; continue; }
                if (ctx.signal) break;
              }
              break;
            }
            case 'controls_whileUntil': {
              const m = fVal(cur, 'MODE', 'WHILE'), body = inBlock(cur, 'DO');
              let g = 0;
              while (g < 1000 && ctx.stepsLeft > 0) {
                const cond = toBool(evalExpr(inBlock(cur, 'BOOL'), ctx));
                if (!(m === 'UNTIL' ? !cond : cond)) break;
                execChain(body, ctx);
                if (ctx.signal === 'break') { ctx.signal = undefined; break; }
                if (ctx.signal === 'continue') ctx.signal = undefined;
                else if (ctx.signal) break;
                g++;
              }
              break;
            }
            case 'controls_flow_statements': ctx.signal = fVal(cur, 'FLOW', 'BREAK') === 'CONTINUE' ? 'continue' : 'break'; break;
            case 'craft_every_n_frames': { const n = Math.max(1, Math.round(toNum(evalExpr(inBlock(cur, 'N'), ctx)))); if (frameCount % n === 0) execChain(inBlock(cur, 'DO'), ctx); break; }
            case 'craft_every_n_seconds': { const s = Math.max(0.05, toNum(evalExpr(inBlock(cur, 'SEC'), ctx))); if (frameCount % Math.max(1, Math.round(s * 60)) === 0) execChain(inBlock(cur, 'DO'), ctx); break; }
            case 'craft_after_seconds': {
              const sec = Math.max(0.01, toNum(evalExpr(inBlock(cur, 'SEC'), ctx)));
              const body = inBlock(cur, 'DO');
              const snapVars = ctx.varNamesById, snapProcs = ctx.procs;
              if (body) api.scheduleAfter(sec, () => execChain(body, { vars: sharedVars, varNamesById: snapVars, procs: snapProcs, stepsLeft: 1800, callDepth: 0 }));
              break;
            }
            case 'craft_stop_script': ctx.signal = 'stop'; break;
            case 'lists_setIndex': {
              const list = getListRef(inBlock(cur, 'LIST'), ctx);
              if (list) {
                const m = fVal(cur, 'MODE', 'SET'), w = fVal(cur, 'WHERE', 'FROM_START');
                const at = toNum(evalExpr(inBlock(cur, 'AT'), ctx)), val = evalExpr(inBlock(cur, 'TO'), ctx);
                if (m === 'INSERT') list.splice(Math.max(0, Math.min(list.length, resolveIdx(w, list.length, at, true))), 0, val);
                else {
                  const idx = resolveIdx(w, list.length, at, false);
                  if (idx >= 0 && idx < list.length) list[idx] = val; else if (list.length === 0) list.push(val);
                }
              }
              break;
            }
            case 'lists_getIndex': {
              const list = getListRef(inBlock(cur, 'VALUE'), ctx);
              if (list && list.length > 0) {
                const idx = resolveIdx(fVal(cur, 'WHERE', 'FROM_START'), list.length, toNum(evalExpr(inBlock(cur, 'AT'), ctx)), false);
                if (idx >= 0 && idx < list.length) list.splice(idx, 1);
              }
              break;
            }
            case 'craft_list_push': { const item = evalExpr(inBlock(cur, 'ITEM'), ctx); const l = getListRef(inBlock(cur, 'LIST'), ctx); if (l && l.length < 1000) l.push(item); break; }
            case 'craft_file_write': api.writeDiskFile(toStr(evalExpr(inBlock(cur, 'NAME'), ctx)), toStr(evalExpr(inBlock(cur, 'TEXT'), ctx))); break;
            case 'craft_file_append': api.appendDiskFile(toStr(evalExpr(inBlock(cur, 'NAME'), ctx)), toStr(evalExpr(inBlock(cur, 'TEXT'), ctx))); break;
            case 'craft_file_delete': api.deleteDiskFile(toStr(evalExpr(inBlock(cur, 'NAME'), ctx))); break;
            case 'craft_save_set': { const k = toStr(evalExpr(inBlock(cur, 'KEY'), ctx)), rv = evalExpr(inBlock(cur, 'VAL'), ctx); api.saveData(k, (typeof rv === 'number' || typeof rv === 'boolean') ? rv : toStr(rv)); break; }
            case 'craft_save_delete': api.deleteSavedData(toStr(evalExpr(inBlock(cur, 'KEY'), ctx))); break;
            case 'craft_save_clear': api.clearSavedData(); break;
            case 'variables_set': { const vk = varKey(cur, 'VAR', ctx.varNamesById); if (vk) ctx.vars.set(vk, evalExpr(inBlock(cur, 'VALUE'), ctx)); break; }
            case 'math_change': { const vk = varKey(cur, 'VAR', ctx.varNamesById); if (vk) ctx.vars.set(vk, toNum(ctx.vars.get(vk) ?? 0) + toNum(evalExpr(inBlock(cur, 'DELTA'), ctx))); break; }
            case 'procedures_callnoreturn': callProc(cur, ctx, false); break;
            case 'procedures_ifreturn': { if (toBool(evalExpr(inBlock(cur, 'CONDITION'), ctx))) { const vb = inBlock(cur, 'VALUE'); ctx.returnValue = vb ? evalExpr(vb, ctx) : 0; ctx.signal = 'return'; } break; }
            case 'craft_import_script': break;
            default: break;
          }
          cur = nextBlock(cur);
        }
      }

      const getActiveUnits = (sid) => {
        const list = [];
        const visited = new Set();
        const addUnit = (key, unit) => {
          if (!unit || visited.has(key)) return;
          visited.add(key);
          list.push(unit);
        };
        addUnit(GLOBAL_SCENE_ID, sceneUnits.get(GLOBAL_SCENE_ID));
        for (const [id, unit] of sceneUnits.entries()) {
          if (String(id).startsWith('mod:') && !explicitlyImportedModules.has(id)) {
            addUnit(id, unit);
          }
        }
        if (sid !== GLOBAL_SCENE_ID && !String(sid).startsWith('mod:')) {
          addUnit(sid, sceneUnits.get(sid));
        }
        for (let i = 0; i < list.length; i++) {
          for (const mk of list[i].importedModules) {
            if (mk && sceneUnits.has(mk)) addUnit(mk, sceneUnits.get(mk));
          }
        }
        return list;
      };
      const runHat = (u, hat, budget) => execChain(nextBlock(hat), { vars: sharedVars, varNamesById: u.varNamesById, procs: u.procs, stepsLeft: budget, callDepth: 0 });
      function runSceneEnter(sid) {
        for (const u of getActiveUnits(sid)) for (const h of u.startHats) runHat(u, h, 6000);
        for (const cand of sceneUnits.values()) {
          for (const h of cand.namedSceneHats) if (h.targetSceneId === sid) runHat(cand, h.block, 6000);
        }
      }
      function runSceneExit(sid) { for (const u of getActiveUnits(sid)) for (const h of u.exitHats) runHat(u, h, 3000); }
      function runBroadcast(msg) {
        const trimmed = String(msg || '').trim();
        for (const u of getActiveUnits(currentSceneId)) for (const h of u.broadcastHats) if (h.msg === trimmed) runHat(u, h.block, 4000);
      }

      function resolveParents() {
        for (const ch of actors.values()) {
          if (!ch.parentActor) continue;
          const p = actors.get(ch.parentActor);
          if (!p) continue;
          let ox = ch.attachOffsetX, oy = ch.attachOffsetY;
          if (ch.attachFollowRotation && p.angle !== 0) {
            const rad = (p.angle * Math.PI) / 180;
            const c = Math.cos(rad), s = Math.sin(rad);
            const nx = ox * c - oy * s, ny = ox * s + oy * c;
            ox = nx; oy = ny;
            ch.angle = p.angle;
          }
          ch.x = p.x + ox; ch.y = p.y + oy;
        }
      }

      // Input Listeners
      let lastFsToggleAt = 0;
      window.addEventListener('keydown', (e) => {
        const k = e.key.toLowerCase();
        const isCtrlF = k === 'f' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
        const now = performance.now();
        if (e.key === 'Escape' && isFs) { e.preventDefault(); lastFsToggleAt = now; exitFullscreen(); return; }
        if (isCtrlF && isFs) { e.preventDefault(); if (!e.repeat && now - lastFsToggleAt >= 450) { lastFsToggleAt = now; exitFullscreen(); } return; }
        if (isCtrlF || (k === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey)) { e.preventDefault(); if (!e.repeat && now - lastFsToggleAt >= 450) { lastFsToggleAt = now; enterFullscreen(); } return; }
        if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k)) e.preventDefault();
        const was = keys.has(k);
        keys.add(k); lastKeyPressed = e.key;
        if (!was) {
          const norm = e.key.length === 1 ? e.key.toLowerCase() : e.key;
          for (const u of getActiveUnits(currentSceneId)) for (const h of u.keyHats) {
            const exp = h.key.length === 1 ? h.key.toLowerCase() : h.key;
            if (norm === exp) runHat(u, h.block, 4000);
          }
        }
      });
      window.addEventListener('keyup', (e) => {
        const k = e.key.toLowerCase();
        if (keys.has(k)) {
          keys.delete(k);
          const norm = e.key.length === 1 ? e.key.toLowerCase() : e.key;
          for (const u of getActiveUnits(currentSceneId)) for (const h of u.keyUpHats) {
            const exp = h.key.length === 1 ? h.key.toLowerCase() : h.key;
            if (norm === exp) runHat(u, h.block, 4000);
          }
        }
      });
      function updateMouse(e) {
        const rect = canvas.getBoundingClientRect();
        screenMouse.x = Math.max(0, Math.min(W, ((e.clientX - rect.left) / Math.max(1, rect.width)) * W));
        screenMouse.y = Math.max(0, Math.min(H, ((e.clientY - rect.top) / Math.max(1, rect.height)) * H));
        const wm = worldMouse();
        mouse.x = wm.x;
        mouse.y = wm.y;
      }
      canvas.addEventListener('pointermove', updateMouse);
      canvas.addEventListener('pointerdown', (e) => {
        updateMouse(e); mouse.down = true;
        if (bootTicks > 0) { bootTicks = 0; playCartBoot(); return; }
        const wm = worldMouse();
        const activeUnits = getActiveUnits(currentSceneId);
        for (const u of activeUnits) for (const h of u.clickHats) runHat(u, h, 4000);
        for (const ac of Array.from(actors.values()).reverse()) {
          if (!ac.visible) continue;
          const { hw, hh } = actorHalf(ac);
          const { cx, cy } = actorHitboxCenter(ac);
          if (Math.abs(wm.x - cx) <= hw && Math.abs(wm.y - cy) <= hh) {
            for (const u of activeUnits) for (const h of u.actorClickHats) if (slug(h.actor) === slug(ac.name)) runHat(u, h.block, 4000);
            break;
          }
        }
      });
      window.addEventListener('pointerup', () => { mouse.down = false; });

      // Start First Scene
      loadSceneTilemap(currentSceneId);
      spawnSceneObjects();
      runSceneEnter(currentSceneId);

      function step() {
        const dt = 1 / 60;
        if (transition) { transition.timer = Math.max(0, transition.timer - dt); if (transition.timer <= 0) transition = null; }
        frameCount++;
        timerSec += dt;

        // Tracker Music Step
        if (musicPlayer) {
          const msPerStep = (60 / musicPlayer.bpm / 4) * 1000;
          musicPlayer.accumMs += dt * 1000;
          if (musicPlayer.accumMs >= msPerStep) {
            musicPlayer.accumMs -= msPerStep;
            const nextStep = musicPlayer.step + 1;
            if (nextStep >= 16 && !musicPlayer.loop) musicPlayer = null;
            else {
              musicPlayer.step = nextStep % 16;
              const s = musicPlayer.step;
              for (let chIdx = 0; chIdx < 4; chIdx++) {
                const chChar = (musicPlayer.rows[chIdx] || '')[s];
                if (chChar && chChar !== '0') {
                  if (chIdx === 3) playDrum('hihat');
                  else {
                    const wf = chIdx === 0 ? 'square' : chIdx === 1 ? 'sawtooth' : 'triangle';
                    playTone(wf, decodeTrackerFreq(chChar, chIdx, s), 120);
                  }
                }
              }
            }
          }
        }

        if (shake.timer > 0) shake.timer = Math.max(0, shake.timer - dt);
        if (flash.timer > 0) flash.timer = Math.max(0, flash.timer - dt);
        if (bolts.length > 0) {
          bolts = bolts.filter((b) => { b.life -= dt; if (b.life > 0 && frameCount % 2 === 0) b.seed++; return b.life > 0; });
        }
        if (hitstopTimer > 0) { hitstopTimer = Math.max(0, hitstopTimer - dt); return; }
        const simScale = timeScale;
        const simDt = dt * simScale;

        // Gamepad events (runs both global and active scene units, includes D-pad axis fallback)
        const gpUnits = getActiveUnits(currentSceneId);
        if (gpUnits.some((u) => u.gamepadHats.length > 0)) {
          for (let padIdx = 0; padIdx < 4; padIdx++) {
            const p = readPad(padIdx);
            const prev = prevPadButtons.get(padIdx) || new Set();
            const nxt = new Set();
            if (p) {
              for (const bName of Object.keys(GP_BTN)) {
                if (isPadBtnDown(p, bName)) {
                  nxt.add(bName);
                  if (!prev.has(bName)) {
                    for (const u of gpUnits) for (const h of u.gamepadHats) if (h.pad === padIdx && h.button === bName) runHat(u, h.block, 4000);
                  }
                }
              }
            }
            prevPadButtons.set(padIdx, nxt);
          }
        }

        // Scheduled tasks
        if (scheduledTasks.length > 0) {
          const due = [], rem = [];
          for (const tk of scheduledTasks) {
            tk.remainingSec -= simDt;
            if (tk.remainingSec <= 0) due.push(tk.fn); else rem.push(tk);
          }
          scheduledTasks = rem;
          for (const fn of due) try { fn(); } catch {}
        }

        if (afterimages.length > 0) {
          afterimages = afterimages.filter((g) => { g.life -= simDt; return g.life > 0; });
        }

        // Patrol platforms & rider carry
        if (simScale === 1) stepPatrolActors();
        else { patrolAccum += simScale; while (patrolAccum >= 1) { patrolAccum -= 1; stepPatrolActors(); } }

        // Actors
        const autoDead = [];
        for (const ac of actors.values()) {
          ac.grounded = false;
          if (ac.flashTimer > 0) ac.flashTimer = Math.max(0, ac.flashTimer - simDt);
          if (ac.invulnTimer > 0) ac.invulnTimer = Math.max(0, ac.invulnTimer - simDt);
          if (ac.ttl !== undefined) {
            ac.ttl -= simDt;
            if (ac.ttl <= 0) { autoDead.push(slug(ac.name)); continue; }
          }
          if (ac.sayTimer > 0 && ac.sayTimer < 9000) { ac.sayTimer = Math.max(0, ac.sayTimer - simDt); if (ac.sayTimer <= 0) ac.sayText = ''; }
          if (ac.animPlaying) {
            const fr = getSpriteFrames(ac.assetId);
            const tot = fr ? fr.length : 1;
            const start = Math.max(0, Math.min(tot - 1, ac.animStartFrame || 0));
            const end = Math.max(start, Math.min(tot - 1, typeof ac.animEndFrame === 'number' ? ac.animEndFrame : tot - 1));
            if (end > start) {
              ac.animAccum += simDt;
              const fdur = 1 / Math.max(1, ac.animFps);
              while (ac.animAccum >= fdur) {
                ac.animAccum -= fdur;
                if (ac.frameIndex < start || ac.frameIndex > end) ac.frameIndex = start;
                else if (ac.frameIndex + 1 <= end) ac.frameIndex++;
                else if (ac.animLoop) ac.frameIndex = start;
                else { ac.frameIndex = end; ac.animPlaying = false; ac.animFinished = true; break; }
              }
            } else {
              ac.frameIndex = start;
              ac.animPlaying = false;
              if (!ac.animLoop) ac.animFinished = true;
            }
          }
          if (ac.parentActor || ac.patrol) continue;
          ac.prevX = ac.x;
          ac.prevY = ac.y;
          if (ac.glide) {
            ac.glide.elapsed += simDt;
            const t = Math.min(1, ac.glide.elapsed / ac.glide.duration);
            ac.x = ac.glide.startX + (ac.glide.targetX - ac.glide.startX) * t;
            ac.y = ac.glide.startY + (ac.glide.targetY - ac.glide.startY) * t;
            if (t >= 1) ac.glide = undefined;
          } else {
            ac.vx += (worldGravity.gx + ac.gravityX) * simScale;
            ac.vy += (worldGravity.gy + ac.gravity) * simScale;
            if (ac.friction > 0) { const damp = Math.pow(Math.max(0, 1 - ac.friction), simScale); ac.vx *= damp; ac.vy *= damp; }
            ac.x += ac.vx * simScale; ac.y += ac.vy * simScale;
          }
          if (ac.afterimageEnabled && ac.visible) {
            ac.afterimageAccum = (ac.afterimageAccum || 0) + simDt;
            const mv = Math.hypot(ac.x - ac.prevX, ac.y - ac.prevY);
            if (ac.afterimageAccum >= 0.045 && mv > 0.25) {
              ac.afterimageAccum = 0;
              if (afterimages.length >= 120) afterimages.shift();
              const fs = ac.afterimageFadeSec || 0.22;
              afterimages.push({ x: ac.x, y: ac.y, assetId: ac.assetId, frameIndex: ac.frameIndex, size: ac.size, scaleX: ac.scaleX ?? 1, scaleY: ac.scaleY ?? 1, angle: ac.angle, flipX: ac.flipX, flipY: ac.flipY, colorIdx: ac.afterimageColorIdx ?? 14, life: fs, maxLife: fs });
            }
          }
          const { hw, hh } = actorHalf(ac);
          const wdWalls = worldDims();
          if (ac.bounceWalls) {
            const bf = ac.restitution ?? 1;
            if (ac.x < hw) { ac.x = hw; ac.vx = Math.abs(ac.vx) * bf; }
            else if (ac.x > wdWalls.worldW - hw) { ac.x = wdWalls.worldW - hw; ac.vx = -Math.abs(ac.vx) * bf; }
            if (ac.y < hh) { ac.y = hh; ac.vy = Math.abs(ac.vy) * bf; }
            else if (ac.y > wdWalls.worldH - hh) { ac.y = wdWalls.worldH - hh; ac.vy = -Math.abs(ac.vy) * bf; }
          } else if (ac.wrapWalls) {
            if (ac.x < -hw) ac.x = wdWalls.worldW + hw; else if (ac.x > wdWalls.worldW + hw) ac.x = -hw;
            if (ac.y < -hh) ac.y = wdWalls.worldH + hh; else if (ac.y > wdWalls.worldH + hh) ac.y = -hh;
          }
          if (ac.destroyOnOffscreen) {
            const m = 32;
            if (ac.x + hw < cam.x - m || ac.x - hw > cam.x + W + m || ac.y + hh < cam.y - m || ac.y - hh > cam.y + H + m) {
              autoDead.push(slug(ac.name)); continue;
            }
          }
          if (ac.destroyOnWall) {
            const { cx, cy } = actorHitboxCenter(ac);
            const rhw = Math.max(1, hw * 0.7), rhh = Math.max(1, hh * 0.7);
            const c0 = Math.floor((cx - rhw) / TILE_SIZE), c1 = Math.floor((cx + rhw) / TILE_SIZE);
            const r0 = Math.floor((cy - rhh) / TILE_SIZE), r1 = Math.floor((cy + rhh) / TILE_SIZE);
            let wallHit = false;
            for (let rr = r0; rr <= r1 && !wallHit; rr++) for (let cc = c0; cc <= c1; cc++) if (solidCell(cc, rr)) { wallHit = true; break; }
            if (wallHit) { api.spawnParticles(ac.x, ac.y, 4, 2, 'sparks'); autoDead.push(slug(ac.name)); continue; }
          }
        }
        if (autoDead.length > 0) for (const dk of autoDead) actors.delete(dk);
        resolveParents();

        // Emitters & Particles
        for (const em of emitters.values()) {
          let exAngle = undefined;
          if (em.attachActor) {
            const host = actors.get(em.attachActor);
            if (!host || !host.visible) continue;
            const rad = em.followRotation ? (host.angle * Math.PI) / 180 : 0;
            em.x = host.x + em.offsetX * Math.cos(rad) - em.offsetY * Math.sin(rad);
            em.y = host.y + em.offsetX * Math.sin(rad) + em.offsetY * Math.cos(rad);
            if (em.followRotation && host.angle !== 0) exAngle = host.angle + 180;
          }
          em.accum += em.ratePerFrame * simScale;
          const cnt = Math.floor(em.accum);
          if (cnt > 0) { em.accum -= cnt; pushParticles(em.x, em.y, Math.min(8, cnt), em.colorIdx, em.style, exAngle); }
        }
        if (particles.length > 0) {
          const nextP = [];
          for (const p of particles) {
            p.life -= simDt;
            if (p.life <= 0) continue;
            p.vy += p.gravity * simScale;
            if (p.drag > 0) { const pd = Math.pow(1 - p.drag, simScale); p.vx *= pd; p.vy *= pd; }
            p.x += ((p.style === 'snow' || p.style === 'bubbles') ? p.vx + Math.sin(timerSec * 4 + p.phase) * 0.45 : p.vx) * simScale;
            p.y += p.vy * simScale;
            nextP.push(p);
          }
          particles = nextP;
        }

        lights = [];
        const tickUnits = getActiveUnits(currentSceneId);
        for (const uTick of tickUnits) for (const h of uTick.tickHats) runHat(uTick, h, 6000);
        // Dispatch declarative "when tag [A] touches tag [B]" collision hats
        let firedCols = 0;
        const prevColCtx = collisionCtx;
        for (const uCol of tickUnits) {
          if (!uCol.collisionHats || uCol.collisionHats.length === 0) continue;
          for (const h of uCol.collisionHats) {
            if (firedCols >= 64) break;
            const listA = [], listB = [];
            for (const act of actors.values()) {
              if (!act.visible) continue;
              const t = String(act.tag || '').toLowerCase();
              if (t === h.tagA) listA.push(act);
              if (t === h.tagB) listB.push(act);
            }
            for (const a of listA) {
              if (firedCols >= 64) break;
              if (!actors.has(slug(a.name))) continue;
              const ha = actorHalf(a), ca = actorHitboxCenter(a);
              for (const b of listB) {
                if (firedCols >= 64) break;
                if (a === b || !actors.has(slug(a.name)) || !actors.has(slug(b.name))) continue;
                const hb = actorHalf(b), cb = actorHitboxCenter(b);
                if (Math.abs(ca.cx - cb.cx) < (ha.hw + hb.hw) * 0.9 && Math.abs(ca.cy - cb.cy) < (ha.hh + hb.hh) * 0.9) {
                  collisionCtx = { a: a.name, b: b.name };
                  runHat(uCol, h.block, 4000);
                  firedCols++;
                }
              }
            }
          }
        }
        collisionCtx = prevColCtx;
        resolveParents();

        // Trigger zone evaluation (broadcast / checkpoint / camera_lock)
        let activeCamLock = null;
        const zoneList = runtimeTilemap && Array.isArray(runtimeTilemap.triggers) ? runtimeTilemap.triggers : [];
        if (zoneList.length > 0 && actors.size > 0) {
          let pActor = actors.get('player');
          if (!pActor) {
            for (const aCand of actors.values()) {
              if ((aCand.tag || '').toLowerCase() === 'player') { pActor = aCand; break; }
            }
          }
          if (pActor) {
            const pHalf = actorHalf(pActor);
            const pCenter = actorHitboxCenter(pActor);
            for (const trg of zoneList) {
              const inside =
                pCenter.cx + pHalf.hw >= trg.x &&
                pCenter.cx - pHalf.hw <= trg.x + trg.w &&
                pCenter.cy + pHalf.hh >= trg.y &&
                pCenter.cy - pHalf.hh <= trg.y + trg.h;
              const wasInside = insideTriggers.has(trg.id);
              if (inside) {
                insideTriggers.add(trg.id);
                if (trg.kind === 'camera_lock') activeCamLock = trg;
                if (!wasInside && (!trg.once || !firedTriggers.has(trg.id))) {
                  firedTriggers.add(trg.id);
                  if (trg.kind === 'checkpoint') {
                    lastCheckpoint = { x: Math.round(trg.x + trg.w / 2), y: Math.round(trg.y + trg.h / 2), name: trg.name };
                  }
                  runBroadcast(trg.name);
                }
              } else if (wasInside) {
                insideTriggers.delete(trg.id);
              }
            }
          }
        }

        if (cam.followActor) {
          const target = actors.get(cam.followActor);
          if (target) {
            const desiredLook = cam.lookAheadX
              ? (Math.abs(target.vx) > 0.2 ? Math.sign(target.vx) * cam.lookAheadX : (target.flipX ? -cam.lookAheadX : cam.lookAheadX))
              : 0;
            cam.currentLookAheadX = (cam.currentLookAheadX || 0) + (desiredLook - (cam.currentLookAheadX || 0)) * 0.08;
            let tx = target.x + (cam.currentLookAheadX || 0) - W / 2;
            let ty = target.y - H / 2;
            if (activeCamLock) {
              const maxLX = Math.max(activeCamLock.x, activeCamLock.x + activeCamLock.w - W);
              const maxLY = Math.max(activeCamLock.y, activeCamLock.y + activeCamLock.h - H);
              tx = Math.max(activeCamLock.x, Math.min(maxLX, tx));
              ty = Math.max(activeCamLock.y, Math.min(maxLY, ty));
            } else if (cam.clampBounds) {
              const clamped = clampCam(tx, ty);
              tx = clamped.x; ty = clamped.y;
            }
            const s = Math.max(0.05, Math.min(1, cam.followSmooth));
            cam.x += (tx - cam.x) * s;
            cam.y += (ty - cam.y) * s;
            if (Math.abs(tx - cam.x) < 0.2) cam.x = tx;
            if (Math.abs(ty - cam.y) < 0.2) cam.y = ty;
          }
        }
      }

      const MINI_FONT_3X5 = { '0': 31599, '1': 11415, '2': 29671, '3': 29647, '4': 23497, '5': 31183, '6': 31215, '7': 29258, '8': 31727, '9': 31695, A: 11245, B: 27566, C: 29263, D: 27502, E: 31143, F: 31140, G: 29423, H: 23533, I: 29847, J: 4719, K: 23469, L: 18727, M: 24429, N: 31597, O: 31599, P: 31716, Q: 31609, R: 27565, S: 31183, T: 29842, U: 23407, V: 23402, W: 23549, X: 23213, Y: 23186, Z: 29351, '.': 2, '-': 448, '!': 9346, ':': 1040, ' ': 0 };
      function drawDotSphere(cx, cy, radius, colorHex, accentHex, label, timeSec, speed) {
        const r = Math.max(12, Math.min(240, radius));
        const yaw = timeSec * (Number.isFinite(speed) ? speed : 0.9);
        const tilt = 0.32 + Math.sin(timeSec * 0.45) * 0.08;
        const cosTilt = Math.cos(tilt), sinTilt = Math.sin(tilt), cosY = Math.cos(yaw), sinY = Math.sin(yaw);
        ctx.save(); ctx.fillStyle = colorHex; ctx.strokeStyle = colorHex;
        for (let i = 1; i < 13; i++) {
          const phi = (i / 13) * Math.PI - Math.PI * 0.5, cosPhi = Math.cos(phi), sinPhi = Math.sin(phi);
          const lonCount = Math.max(8, Math.round(26 * cosPhi));
          for (let j = 0; j < lonCount; j++) {
            const theta = (j / lonCount) * Math.PI * 2, lx = cosPhi * Math.cos(theta), lz = cosPhi * Math.sin(theta);
            const rx = lx * cosY - lz * sinY, rz0 = lx * sinY + lz * cosY;
            const ry = sinPhi * cosTilt - rz0 * sinTilt, rz = sinPhi * sinTilt + rz0 * cosTilt;
            const depth = (rz + 1) * 0.5, sz = depth > 0.68 ? 2 : 1;
            ctx.globalAlpha = 0.16 + depth * 0.72;
            ctx.fillRect(Math.round(cx + rx * r), Math.round(cy + ry * r), sz, sz);
          }
        }
        const cleanLabel = String(label || '').toUpperCase().slice(0, 12);
        if (cleanLabel.length > 0) {
          ctx.fillStyle = accentHex;
          const cols = cleanLabel.length * 4, arcSpan = Math.min(Math.PI * 1.45, Math.max(0.9, cleanLabel.length * 0.24));
          const startAngle = -yaw * 1.15, dotSize = Math.max(2, Math.round(r / 30));
          for (let ci = 0; ci < cleanLabel.length; ci++) {
            const glyph = MINI_FONT_3X5[cleanLabel[ci]] || 0; if (!glyph) continue;
            for (let gx = 0; gx < 3; gx++) {
              const theta = startAngle + ((ci * 4 + gx) / cols - 0.5) * arcSpan, cosT = Math.cos(theta), sinT = Math.sin(theta);
              for (let gy = 0; gy < 5; gy++) {
                if ((glyph & (1 << ((4 - gy) * 3 + (2 - gx)))) === 0) continue;
                const phi = (gy - 2) * 0.105, cosPhi = Math.cos(phi), ry0 = Math.sin(phi);
                const rx = cosPhi * sinT, rz0 = cosPhi * cosT;
                const ry = ry0 * cosTilt - rz0 * sinTilt, rz = ry0 * sinTilt + rz0 * cosTilt;
                if (rz < -0.55) continue;
                const depth = (rz + 1) * 0.5;
                ctx.globalAlpha = rz > 0 ? 0.45 + depth * 0.55 : 0.14 + depth * 0.22;
                ctx.fillRect(Math.round(cx + rx * (r * 1.03)) - (dotSize >> 1), Math.round(cy + ry * (r * 1.03)) - (dotSize >> 1), dotSize, dotSize);
              }
            }
          }
        }
        ctx.lineWidth = 1;
        for (let b = 0; b < 4; b++) {
          const phi = (b % 2 === 0 ? -0.58 : 0.52) + Math.sin(timeSec * 0.8 + b * 1.7) * 0.14;
          const theta = yaw * 0.85 + b * (Math.PI * 0.5) + 0.4, cosPhi = Math.cos(phi);
          const lx = cosPhi * Math.cos(theta), lz = cosPhi * Math.sin(theta), ry0 = Math.sin(phi);
          const ry = ry0 * cosTilt - lz * sinTilt, rz = ry0 * sinTilt + lz * cosTilt;
          if (rz < -0.2) continue;
          const bx = cx + lx * r, by = cy + ry * r, pulse = (timeSec * 0.9 + b * 0.25) % 1, vis = Math.max(0.25, (rz + 0.2) / 1.2);
          ctx.strokeStyle = b % 2 === 0 ? '#ffffff' : colorHex;
          for (let ring = 0; ring < 3; ring++) {
            const rp = (pulse + ring * 0.33) % 1;
            ctx.globalAlpha = (1 - rp) * 0.7 * vis;
            ctx.beginPath(); ctx.arc(bx, by, 3 + rp * (r * 0.28), 0, Math.PI * 2); ctx.stroke();
          }
          ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.95 * vis;
          ctx.fillRect(Math.round(bx - 1), Math.round(by - 1), 3, 3);
        }
        ctx.restore();
      }

      const FALLBACK_RAY_SOLID = new Uint8Array([1,1,1,1,1,1,1,1,1,1, 1,0,0,0,0,0,0,0,0,1, 1,0,1,1,0,0,1,0,0,1, 1,0,1,0,0,0,1,0,0,1, 1,0,0,0,0,0,0,0,0,1, 1,0,0,0,1,0,0,1,0,1, 1,0,1,0,1,0,0,1,0,1, 1,0,1,0,0,0,0,0,0,1, 1,0,0,0,0,0,0,0,0,1, 1,1,1,1,1,1,1,1,1,1]);
      function drawPseudo3dRoad(horizonY, scroll, curve, offset, roadHex, grassHex, curbHex) {
        const hy = Math.max(0, Math.min(H - 8, Math.round(horizonY))), roadH = H - hy; if (roadH <= 0) return;
        const bandH = roadH > 180 ? 3 : 2;
        const safeCurve = Number.isFinite(curve) ? Math.max(-2.5, Math.min(2.5, curve)) : 0;
        const safeOffset = Number.isFinite(offset) ? Math.max(-2, Math.min(2, offset)) : 0;
        const safeScroll = Number.isFinite(scroll) ? scroll : 0;
        ctx.save();
        for (let sy = 0; sy < roadH; sy += bandH) {
          const y = hy + sy, p = (sy + bandH * 0.5) / roadH, z = 1 / (p + 0.08);
          const stripe = Math.floor(z * 1.15 + safeScroll * 0.08) & 1;
          ctx.globalAlpha = 1; ctx.fillStyle = grassHex; ctx.fillRect(0, y, W, bandH);
          if (stripe === 1) { ctx.globalAlpha = 0.2; ctx.fillStyle = '#000000'; ctx.fillRect(0, y, W, bandH); ctx.globalAlpha = 1; }
          const persp = 1 - p, cx = W * 0.5 + safeCurve * persp * persp * W * 0.28 - safeOffset * p * W * 0.3;
          const halfW = (0.045 + p * 0.52) * W, curbW = Math.max(2, halfW * 0.11);
          ctx.fillStyle = stripe === 0 ? curbHex : '#f4f8fc';
          ctx.fillRect(Math.round(cx - halfW - curbW), y, Math.round(halfW * 2 + curbW * 2), bandH);
          ctx.fillStyle = roadHex; ctx.fillRect(Math.round(cx - halfW), y, Math.round(halfW * 2), bandH);
          if (stripe === 1) { ctx.globalAlpha = 0.16; ctx.fillStyle = '#000000'; ctx.fillRect(Math.round(cx - halfW), y, Math.round(halfW * 2), bandH); ctx.globalAlpha = 1; }
          if (stripe === 0) { const dashW = Math.max(1, Math.round(halfW * 0.045)); ctx.fillStyle = '#f4f8fc'; ctx.globalAlpha = 0.85; ctx.fillRect(Math.round(cx - dashW * 0.5), y, dashW, bandH); }
        }
        const hazeH = Math.min(26, Math.round(roadH * 0.16));
        if (hazeH > 2) { ctx.globalAlpha = 0.28; ctx.fillStyle = '#0a0f1c'; ctx.fillRect(0, hy, W, Math.round(hazeH * 0.45)); ctx.globalAlpha = 0.12; ctx.fillRect(0, hy + Math.round(hazeH * 0.45), W, Math.round(hazeH * 0.55)); }
        ctx.restore();
      }
      function drawMiniRaycast(worldX, worldY, angleDeg, fovDeg, wallHex, floorHex, ceilHex) {
        const hasWalls = runtimeTilemap && runtimeTilemap.cols >= 2 && runtimeTilemap.rows >= 2 && runtimeTilemap.solid.some((v) => v === 1);
        const cols = hasWalls ? runtimeTilemap.cols : 10, rows = hasWalls ? runtimeTilemap.rows : 10;
        const solid = hasWalls ? runtimeTilemap.solid : FALLBACK_RAY_SOLID;
        const tileSize = hasWalls ? TILE_SIZE : 32;
        let posX = (Number.isFinite(worldX) ? worldX : tileSize * 1.5) / tileSize;
        let posY = (Number.isFinite(worldY) ? worldY : tileSize * 1.5) / tileSize;
        if (!hasWalls && (posX < 1 || posX > cols - 1 || posY < 1 || posY > rows - 1)) { posX = 1.5; posY = 4.5; }
        else { posX = Math.max(0.2, Math.min(cols - 0.2, posX)); posY = Math.max(0.2, Math.min(rows - 0.2, posY)); }
        const baseAngle = ((Number.isFinite(angleDeg) ? angleDeg : 0) * Math.PI) / 180;
        const fovRad = ((Number.isFinite(fovDeg) ? Math.max(20, Math.min(120, fovDeg)) : 60) * Math.PI) / 180;
        const halfH = H * 0.5, colW = W > 420 ? 4 : 3, maxDist = Math.max(12, Math.min(28, Math.max(cols, rows) * 1.4));
        ctx.save();
        ctx.fillStyle = ceilHex; ctx.fillRect(0, 0, W, Math.ceil(halfH));
        ctx.fillStyle = floorHex; ctx.fillRect(0, Math.floor(halfH), W, Math.ceil(halfH));
        ctx.fillStyle = '#000000'; ctx.globalAlpha = 0.42; ctx.fillRect(0, Math.round(halfH - H * 0.14), W, Math.round(H * 0.28)); ctx.globalAlpha = 1;
        const rayCount = Math.ceil(W / colW);
        for (let i = 0; i < rayCount; i++) {
          const camX = (i / Math.max(1, rayCount - 1)) * 2 - 1, rayAng = baseAngle + camX * (fovRad * 0.5);
          const dirX = Math.cos(rayAng), dirY = Math.sin(rayAng);
          let mapX = Math.floor(posX), mapY = Math.floor(posY);
          const deltaDistX = dirX === 0 ? 1e30 : Math.abs(1 / dirX), deltaDistY = dirY === 0 ? 1e30 : Math.abs(1 / dirY);
          let stepX = dirX < 0 ? -1 : 1, sideDistX = dirX < 0 ? (posX - mapX) * deltaDistX : (mapX + 1 - posX) * deltaDistX;
          let stepY = dirY < 0 ? -1 : 1, sideDistY = dirY < 0 ? (posY - mapY) * deltaDistY : (mapY + 1 - posY) * deltaDistY;
          let hit = false, side = 0, steps = 0;
          while (!hit && steps < 48) {
            steps += 1;
            if (sideDistX < sideDistY) { sideDistX += deltaDistX; mapX += stepX; side = 0; } else { sideDistY += deltaDistY; mapY += stepY; side = 1; }
            if (mapX < 0 || mapY < 0 || mapX >= cols || mapY >= rows || solid[mapY * cols + mapX] === 1) hit = true;
          }
          if (!hit) continue;
          const rawDist = side === 0 ? sideDistX - deltaDistX : sideDistY - deltaDistY;
          const perpDist = Math.max(0.08, rawDist * Math.cos(rayAng - baseAngle)); if (perpDist > maxDist) continue;
          const lineH = Math.min(H * 2, Math.round(H / perpDist)), drawY = Math.round(halfH - lineH * 0.5);
          const wallX = side === 0 ? posY + rawDist * dirY : posX + rawDist * dirX, frac = wallX - Math.floor(wallX);
          ctx.globalAlpha = 1; ctx.fillStyle = wallHex; ctx.fillRect(i * colW, drawY, colW, lineH);
          const shade = Math.min(0.9, Math.min(0.84, (perpDist / maxDist) * 0.88) + (side === 1 ? 0.28 : 0) + (frac < 0.06 || frac > 0.94 ? 0.24 : 0));
          if (shade > 0.02) { ctx.fillStyle = '#070b14'; ctx.globalAlpha = shade; ctx.fillRect(i * colW, drawY, colW, lineH); }
        }
        ctx.restore();
      }

      function drawCmdList(hudOnly) {
        let lastCi = -1, c = '';
        for (const cmd of drawings) {
          if (!!cmd.hud !== hudOnly) continue;
          if (cmd.colorIdx !== lastCi) { lastCi = cmd.colorIdx; c = col(cmd.colorIdx); ctx.fillStyle = c; ctx.strokeStyle = c; }
          if (cmd.kind === 'pixel') { const s = cmd.size || 1; ctx.fillRect(Math.round(cmd.x), Math.round(cmd.y), s, s); }
          else if (cmd.kind === 'rect') ctx.fillRect(Math.round(cmd.x), Math.round(cmd.y), Math.round(cmd.w), Math.round(cmd.h));
          else if (cmd.kind === 'rect-outline') { ctx.lineWidth = 2; ctx.strokeRect(Math.round(cmd.x) + 1, Math.round(cmd.y) + 1, Math.max(0, Math.round(cmd.w) - 2), Math.max(0, Math.round(cmd.h) - 2)); }
          else if (cmd.kind === 'circle') { ctx.beginPath(); ctx.arc(cmd.x, cmd.y, cmd.r, 0, Math.PI * 2); ctx.fill(); }
          else if (cmd.kind === 'circle-outline') { ctx.lineWidth = cmd.width || 1; ctx.beginPath(); ctx.arc(cmd.x, cmd.y, cmd.r, 0, Math.PI * 2); ctx.stroke(); }
          else if (cmd.kind === 'line') { ctx.lineWidth = cmd.width; ctx.beginPath(); ctx.moveTo(cmd.x1, cmd.y1); ctx.lineTo(cmd.x2, cmd.y2); ctx.stroke(); }
          else if (cmd.kind === 'dot-sphere') { drawDotSphere(cmd.x, cmd.y, cmd.r, c, col(cmd.accentColorIdx), cmd.label, performance.now() * 0.001, cmd.speed); lastCi = -1; }
          else if (cmd.kind === 'pseudo3d-road') { drawPseudo3dRoad(cmd.horizonY, cmd.scroll, cmd.curve, cmd.offset, c, col(cmd.grassColorIdx), col(cmd.curbColorIdx)); lastCi = -1; }
          else if (cmd.kind === 'mini-raycast') { drawMiniRaycast(cmd.x, cmd.y, cmd.angleDeg, cmd.fovDeg, c, col(cmd.floorColorIdx), col(cmd.ceilColorIdx)); lastCi = -1; }
          else if (cmd.kind === 'bar') {
            const ratio = Math.max(0, Math.min(1, cmd.max > 0 ? cmd.value / cmd.max : 0));
            const rx = Math.round(cmd.x), ry = Math.round(cmd.y), rw = Math.max(4, Math.round(cmd.w)), rh = Math.max(4, Math.round(cmd.h));
            ctx.fillStyle = 'rgba(15,23,42,0.72)'; ctx.fillRect(rx, ry, rw, rh);
            ctx.fillStyle = c; ctx.fillRect(rx + 1, ry + 1, Math.round((rw - 2) * ratio), rh - 2);
            ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
            lastCi = -1;
          } else if (cmd.kind === 'text') {
            ctx.font = 'bold ' + cmd.fontSize + 'px monospace';
            ctx.fillText(cmd.text, Math.round(cmd.x), Math.round(cmd.y));
          }
        }
      }

      function render() {
        const sc = getActiveScene();
        const camX = Math.round(cam.x);
        const camY = Math.round(cam.y);
        ctx.save();
        if (shake.timer > 0) {
          const mag = shake.intensity * (shake.timer / Math.max(0.01, shake.maxTimer));
          ctx.translate(Math.round((Math.random() * 2 - 1) * mag), Math.round((Math.random() * 2 - 1) * mag));
        }
        const bgIdx = bgColorOverride !== null ? bgColorOverride : (scenes.length > 1 ? (sc.bgColorIndex ?? 0) : (cfg.bgColorIndex ?? 0));
        ctx.fillStyle = col(bgIdx);
        ctx.fillRect(-32, -32, W + 64, H + 64);

        function drawParallaxLayer(layerCanvas, pxPct, pyPct) {
          const px = Math.max(0, Math.min(2, pxPct / 100));
          const py = Math.max(0, Math.min(2, pyPct / 100));
          if (px === 0 && py === 0) {
            ctx.drawImage(layerCanvas, 0, 0, W, H);
          } else {
            const rawOx = (cam.x * px) % W;
            const rawOy = (cam.y * py) % H;
            const ox = -((rawOx + W) % W);
            const oy = -((rawOy + H) % H);
            ctx.drawImage(layerCanvas, Math.round(ox), Math.round(oy), W, H);
            if (ox !== 0) ctx.drawImage(layerCanvas, Math.round(ox + W), Math.round(oy), W, H);
            if (oy !== 0) ctx.drawImage(layerCanvas, Math.round(ox), Math.round(oy + H), W, H);
            if (ox !== 0 && oy !== 0) ctx.drawImage(layerCanvas, Math.round(ox + W), Math.round(oy + H), W, H);
          }
        }

        ctx.imageSmoothingEnabled = false;
        if (backdropOverride === null && Array.isArray(sc.parallaxLayers) && sc.parallaxLayers.length > 0) {
          for (let li = 0; li < sc.parallaxLayers.length; li++) {
            const layer = sc.parallaxLayers[li];
            const lc = layer && layer.assetId ? backdropCache.get(layer.assetId) : null;
            if (!lc) continue;
            const lov = parallaxLayerOverrides.get(li);
            const pxPct = lov ? lov.x : (parallaxOverride ? parallaxOverride.x : (layer.parallaxX ?? 0));
            const pyPct = lov ? lov.y : (parallaxOverride ? parallaxOverride.y : (layer.parallaxY ?? 0));
            drawParallaxLayer(lc, pxPct, pyPct);
          }
        } else {
          let bdCanvas = null;
          if (backdropOverride !== null) bdCanvas = backdropCache.get(backdropOverride) || null;
          else if (sc.backdropAssetId) bdCanvas = backdropCache.get(sc.backdropAssetId) || null;
          else bdCanvas = cartBackdropCanvas;
          if (bdCanvas) {
            const pxPct = parallaxOverride ? parallaxOverride.x : (sc.parallaxX ?? 0);
            const pyPct = parallaxOverride ? parallaxOverride.y : (sc.parallaxY ?? 0);
            drawParallaxLayer(bdCanvas, pxPct, pyPct);
          }
        }

        // 2D World Camera Transform
        ctx.save();
        ctx.translate(-camX, -camY);

        // Viewport-culled Background Tilemap (with animated multi-frame tiles)
        ctx.imageSmoothingEnabled = false;
        const startC = Math.max(0, Math.floor(camX / TILE_SIZE));
        const endC = Math.min(runtimeTilemap.cols - 1, Math.floor((camX + W) / TILE_SIZE));
        const startR = Math.max(0, Math.floor(camY / TILE_SIZE));
        const endR = Math.min(runtimeTilemap.rows - 1, Math.floor((camY + H) / TILE_SIZE));
        function drawTileCell(assetKey, tx, ty) {
          const fr = getSpriteFrames(assetKey);
          if (!fr || !fr.length) return;
          const img = fr.length > 1
            ? fr[Math.floor(timerSec * Math.max(1, getTileAnimFps(assetKey))) % fr.length]
            : fr[0];
          if (img) ctx.drawImage(img, tx, ty, TILE_SIZE, TILE_SIZE);
        }
        for (let r = startR; r <= endR; r++) {
          for (let c = startC; c <= endC; c++) {
            const tv = runtimeTilemap.tiles[r * runtimeTilemap.cols + c];
            if (tv > 0) {
              const ak = runtimeTilemap.palette[tv - 1];
              if (ak) drawTileCell(ak, c * TILE_SIZE, r * TILE_SIZE);
            }
          }
        }

        // World Drawings
        drawCmdList(false);

        // Actor Afterimage Ghost Trails
        if (afterimages.length > 0) {
          ctx.imageSmoothingEnabled = false;
          for (const g of afterimages) {
            const gfr = getSpriteFrames(g.assetId);
            const gsc = gfr ? gfr[g.frameIndex % gfr.length] : cartSpriteCanvas;
            if (!gsc) continue;
            const gr = Math.max(0, Math.min(1, g.life / Math.max(0.01, g.maxLife)));
            const gdw = g.size, gdh = Math.max(1, Math.round(g.size * (gsc.height / Math.max(1, gsc.width))));
            if (!tintScratch) tintScratch = document.createElement('canvas');
            const sw = Math.max(1, gsc.width), sh = Math.max(1, gsc.height);
            if (tintScratch.width !== sw) tintScratch.width = sw;
            if (tintScratch.height !== sh) tintScratch.height = sh;
            const sctx = tintScratch.getContext('2d');
            if (!sctx) continue;
            sctx.clearRect(0, 0, sw, sh); sctx.globalCompositeOperation = 'source-over'; sctx.imageSmoothingEnabled = false;
            sctx.drawImage(gsc, 0, 0, sw, sh); sctx.globalCompositeOperation = 'source-in'; sctx.fillStyle = col(g.colorIdx);
            sctx.fillRect(0, 0, sw, sh); sctx.globalCompositeOperation = 'source-over';
            ctx.save(); ctx.globalAlpha = gr * 0.55; ctx.translate(Math.round(g.x), Math.round(g.y));
            if (g.angle !== 0) ctx.rotate((g.angle * Math.PI) / 180);
            const gsx = g.scaleX * (g.flipX ? -1 : 1), gsy = g.scaleY * (g.flipY ? -1 : 1);
            if (gsx !== 1 || gsy !== 1) ctx.scale(gsx, gsy);
            ctx.drawImage(tintScratch, -Math.round(gdw / 2), -Math.round(gdh / 2), gdw, gdh);
            ctx.restore();
          }
        }

        // Actors
        ctx.imageSmoothingEnabled = false;
        for (const ac of actors.values()) {
          if (!ac.visible || ac.opacity <= 0) continue;
          if (ac.invulnTimer > 0 && Math.floor(ac.invulnTimer * 16) % 2 === 1) continue;
          const fr = getSpriteFrames(ac.assetId);
          const spCanvas = fr ? fr[ac.frameIndex % fr.length] : cartSpriteCanvas;
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, ac.opacity / 100));
          ctx.translate(Math.round(ac.x), Math.round(ac.y));
          if (ac.angle !== 0) ctx.rotate((ac.angle * Math.PI) / 180);
          const sx = (ac.scaleX ?? 1) * (ac.flipX ? -1 : 1), sy = (ac.scaleY ?? 1) * (ac.flipY ? -1 : 1);
          if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
          const dw = ac.size;
          const dh = spCanvas ? Math.max(1, Math.round(ac.size * (spCanvas.height / Math.max(1, spCanvas.width)))) : ac.size;
          const hw = Math.round(dw / 2), hh = Math.round(dh / 2);
          if (spCanvas) ctx.drawImage(spCanvas, -hw, -hh, dw, dh);
          const drawMaskedTint = (hexColor, alpha) => {
            if (!spCanvas) {
              ctx.save(); ctx.globalAlpha = ctx.globalAlpha * alpha; ctx.fillStyle = hexColor; ctx.fillRect(-hw, -hh, dw, dh); ctx.restore();
              return;
            }
            if (!tintScratch) tintScratch = document.createElement('canvas');
            const sw = Math.max(1, spCanvas.width), sh = Math.max(1, spCanvas.height);
            if (tintScratch.width !== sw) tintScratch.width = sw;
            if (tintScratch.height !== sh) tintScratch.height = sh;
            const sctx = tintScratch.getContext('2d');
            if (!sctx) return;
            sctx.clearRect(0, 0, sw, sh);
            sctx.globalCompositeOperation = 'source-over';
            sctx.imageSmoothingEnabled = false;
            sctx.drawImage(spCanvas, 0, 0, sw, sh);
            sctx.globalCompositeOperation = 'source-in';
            sctx.fillStyle = hexColor;
            sctx.fillRect(0, 0, sw, sh);
            sctx.globalCompositeOperation = 'source-over';
            ctx.save();
            ctx.globalAlpha = ctx.globalAlpha * Math.max(0, Math.min(1, alpha));
            ctx.drawImage(tintScratch, -hw, -hh, dw, dh);
            ctx.restore();
          };
          if (ac.tintColorIdx != null && ac.tintStrength > 0) drawMaskedTint(col(ac.tintColorIdx), ac.tintStrength / 100);
          if (ac.flashTimer > 0) drawMaskedTint(col(ac.flashColorIdx), 0.85);
          ctx.restore();
          if (ac.sayText) {
            ctx.save(); ctx.font = 'bold 11px sans-serif';
            const tw = ctx.measureText(ac.sayText).width, bw = Math.max(28, Math.round(tw + 16)), bh = 22;
            const bx = Math.max(camX + 4, Math.min(camX + W - bw - 4, Math.round(ac.x - bw / 2)));
            const by = Math.max(camY + 4, Math.round(ac.y - ac.size / 2 - bh - 8));
            ctx.fillStyle = '#FFF'; ctx.strokeStyle = '#1E293B'; ctx.lineWidth = 1.5;
            ctx.fillRect(bx, by, bw, bh); ctx.strokeRect(bx, by, bw, bh);
            ctx.fillStyle = '#0F172A'; ctx.fillText(ac.sayText, bx + 8, by + 15);
            ctx.restore();
          }
        }

        // Particles
        for (const p of particles) {
          const lr = Math.max(0, Math.min(1, p.life / p.maxLife));
          ctx.save();
          ctx.globalAlpha = p.style === 'smoke' ? lr * 0.55 : lr;
          ctx.fillStyle = col(p.colorIdx); ctx.strokeStyle = col(p.colorIdx);
          const px = Math.round(p.x), py = Math.round(p.y);
          if (p.style === 'rain') { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 2, py - 8); ctx.stroke(); }
          else if (p.style === 'bubbles') { ctx.beginPath(); ctx.arc(px, py, Math.max(1.5, p.size * 0.7), 0, Math.PI * 2); ctx.stroke(); }
          else if (p.style === 'stars') { const sr = Math.max(2, Math.round(p.size * (0.6 + 0.5 * lr))); ctx.fillRect(px - sr, py, sr * 2 + 1, 1); ctx.fillRect(px, py - sr, 1, sr * 2 + 1); }
          else if (p.style === 'smoke') { const sr = Math.max(2, p.size * (1.5 - lr * 0.6)); ctx.beginPath(); ctx.arc(px, py, sr, 0, Math.PI * 2); ctx.fill(); }
          else ctx.fillRect(px, py, p.size, p.size);
          ctx.restore();
        }
        // Crackling Jagged Lightning Bolts
        if (bolts.length > 0) {
          for (const bolt of bolts) {
            const br = Math.max(0, Math.min(1, bolt.life / Math.max(0.01, bolt.maxLife)));
            const pts = buildBoltPoints(bolt.x1, bolt.y1, bolt.x2, bolt.y2, bolt.jitterPx, bolt.seed);
            if (pts.length < 2) continue;
            const trace = () => { ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); };
            ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            ctx.strokeStyle = col(bolt.colorIdx); ctx.globalAlpha = br * 0.35; ctx.lineWidth = bolt.width * 2.6; trace(); ctx.stroke();
            ctx.globalAlpha = br; ctx.lineWidth = bolt.width; trace(); ctx.stroke();
            ctx.strokeStyle = '#FFFFFF'; ctx.globalAlpha = br * 0.92; ctx.lineWidth = Math.max(1, bolt.width * 0.45); trace(); ctx.stroke();
            ctx.restore();
          }
        }
        // Foreground Tile Layer (drawn above actors & particles)
        if (runtimeTilemap.fgTiles && runtimeTilemap.fgTiles.length > 0) {
          ctx.imageSmoothingEnabled = false;
          for (let r = startR; r <= endR; r++) {
            for (let c = startC; c <= endC; c++) {
              const fv = runtimeTilemap.fgTiles[r * runtimeTilemap.cols + c];
              if (fv > 0) {
                const ak = runtimeTilemap.palette[fv - 1];
                if (ak) drawTileCell(ak, c * TILE_SIZE, r * TILE_SIZE);
              }
            }
          }
        }
        ctx.restore();

        // Ambient Darkness Mask with Radial Light Cutouts
        if (ambientDarkness.amount > 0.005) {
          if (!lightMaskCanvas) lightMaskCanvas = document.createElement('canvas');
          if (lightMaskCanvas.width !== W) lightMaskCanvas.width = W;
          if (lightMaskCanvas.height !== H) lightMaskCanvas.height = H;
          const mctx = lightMaskCanvas.getContext('2d');
          if (mctx) {
            mctx.globalCompositeOperation = 'source-over'; mctx.clearRect(0, 0, W, H);
            mctx.globalAlpha = ambientDarkness.amount; mctx.fillStyle = col(ambientDarkness.colorIdx); mctx.fillRect(0, 0, W, H);
            mctx.globalCompositeOperation = 'destination-out';
            for (const lt of lights) {
              const lx = lt.x - camX, ly = lt.y - camY, lr = lt.radius;
              const grad = mctx.createRadialGradient(lx, ly, lr * 0.12, lx, ly, lr);
              grad.addColorStop(0, 'rgba(0,0,0,' + lt.strength + ')');
              grad.addColorStop(0.55, 'rgba(0,0,0,' + (lt.strength * 0.65).toFixed(3) + ')');
              grad.addColorStop(1, 'rgba(0,0,0,0)');
              mctx.globalAlpha = 1; mctx.fillStyle = grad; mctx.beginPath(); mctx.arc(lx, ly, lr, 0, Math.PI * 2); mctx.fill();
            }
            mctx.globalCompositeOperation = 'source-over';
            ctx.drawImage(lightMaskCanvas, 0, 0);
          }
        }

        // Screen-pinned HUD Drawings
        drawCmdList(true);
        ctx.restore();

        if (flash.timer > 0) {
          ctx.save(); ctx.globalAlpha = (flash.timer / Math.max(0.01, flash.maxTimer)) * 0.65;
          ctx.fillStyle = col(flash.colorIdx); ctx.fillRect(0, 0, W, H); ctx.restore();
        }
        if (transition && transition.timer > 0) {
          const t = transition.timer / Math.max(0.01, transition.duration);
          ctx.save();
          if (transition.kind === 'flash') { ctx.globalAlpha = Math.min(1, t * 0.85); ctx.fillStyle = '#FFF'; ctx.fillRect(0, 0, W, H); }
          else if (transition.kind === 'wipe') { const cw = Math.ceil(W * t); ctx.fillStyle = '#090D16'; ctx.fillRect(W - cw, 0, cw, H); }
          else { ctx.globalAlpha = Math.min(1, t); ctx.fillStyle = '#090D16'; ctx.fillRect(0, 0, W, H); }
          ctx.restore();
        }
      }

      // Boot splash & VBlank Loop
      var bootTicks = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 18 : 54;
      var bootSoundPlayed = false;
      function playCartBoot() {
        if (bootSoundPlayed) return;
        bootSoundPlayed = true;
        const audio = getAudio();
        if (!audio) return;
        const now = audio.ctx.currentTime;
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          const osc = audio.ctx.createOscillator(), g = audio.ctx.createGain();
          osc.type = 'square'; osc.frequency.setValueAtTime(f, now + idx * 0.08);
          g.gain.setValueAtTime(0.06, now + idx * 0.08);
          g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.16);
          osc.connect(g); g.connect(audio.out);
          osc.start(now + idx * 0.08); osc.stop(now + idx * 0.08 + 0.17);
        });
      }
      function renderBootOverlay() {
        const p = 1 - bootTicks / 54;
        ctx.save();
        ctx.globalAlpha = bootTicks < 12 ? bootTicks / 12 : 1;
        ctx.fillStyle = '#0a0e18'; ctx.fillRect(0, 0, W, H);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(cartSpriteCanvas, (W - 40) / 2, (H - 120) / 2, 40, 40);
        ctx.textAlign = 'center'; ctx.font = 'bold 13px monospace'; ctx.fillStyle = '#F8FAFC';
        ctx.fillText((CARTRIDGE.meta.title || 'PULSAR').slice(0, 24).toUpperCase(), W / 2, (H - 120) / 2 + 64);
        ctx.font = 'bold 10px monospace'; ctx.fillStyle = '#94A3B8';
        ctx.fillText('PULSAR · ' + W + 'x' + H + ' · 60HZ', W / 2, (H - 120) / 2 + 82);
        const bars = 8, lit = Math.min(bars, Math.max(1, Math.ceil(p * (bars + 1))));
        const sq = 12, gap = 6, tw = bars * sq + (bars - 1) * gap;
        for (let i = 0; i < bars; i++) {
          ctx.fillStyle = i < lit ? '#CBD5E1' : '#1b2436';
          ctx.fillRect(W / 2 - tw / 2 + i * (sq + gap), (H - 120) / 2 + 98, sq, sq);
        }
        ctx.restore();
      }
      playCartBoot();
      let last = performance.now(), acc = 0;
      render(); if (bootTicks > 0) renderBootOverlay();
      function loop(now) {
        const dt = Math.max(0, Math.min(now - last, 100));
        last = now; acc += dt;
        let steps = 0;
        while (acc >= FRAME_MS - 0.75 && steps < 4) {
          acc -= FRAME_MS;
          if (bootTicks > 0) bootTicks--; else step();
          steps++;
        }
        if (steps === 4 && acc > FRAME_MS) acc = 0;
        if (steps > 0) { render(); if (bootTicks > 0) renderBootOverlay(); }
        requestAnimationFrame(loop);
      }
      requestAnimationFrame(loop);
      return;
    }

    // ───────────────────────────────────────────────────────────────────────────
    // MODE B: Interactive Sprite & Backdrop Preview Sandbox (when 0 Blocks exist)
    // ───────────────────────────────────────────────────────────────────────────
    const keys = new Set();
    const sim = { x: W / 2 - 24, y: H * 0.35, vx: 2.2, vy: 0, tick: 0 };
    const floorY = Math.round(H * 0.78);
    const spDraw = Math.max(24, Math.min(64, Math.round(H * 0.17)));
    let lastFsToggleAt = 0;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      const isCtrlF = k === 'f' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
      const now = performance.now();
      if (e.key === 'Escape' && isFs) { e.preventDefault(); lastFsToggleAt = now; exitFullscreen(); return; }
      if (isCtrlF && isFs) { e.preventDefault(); if (!e.repeat && now - lastFsToggleAt >= 450) { lastFsToggleAt = now; exitFullscreen(); } return; }
      if (isCtrlF || (k === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey)) { e.preventDefault(); if (!e.repeat && now - lastFsToggleAt >= 450) { lastFsToggleAt = now; enterFullscreen(); } return; }
      if (['arrowup','arrowdown','arrowleft','arrowright',' ','w','a','s','d'].includes(k)) {
        e.preventDefault(); keys.add(k);
        if (k === ' ') { sim.vy = -6.8; playSfx('jump'); }
      }
    });
    window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

    function stepSandbox() {
      sim.tick++;
      const spd = (cfg.spriteSpeed || 4) * 0.8;
      const mx = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
      const my = (keys.has('arrowdown') || keys.has('s') ? 1 : 0) - (keys.has('arrowup') || keys.has('w') ? 1 : 0);
      if (mx !== 0) sim.vx = mx * spd * 1.4; else sim.vx *= 0.88;
      if (my !== 0) sim.vy = my * spd * 1.3; else if (cfg.bounceEnabled) sim.vy += 0.3; else sim.vy *= 0.88;
      sim.x += sim.vx; sim.y += sim.vy;
      if (sim.x < 16) { sim.x = 16; sim.vx = Math.abs(sim.vx); }
      else if (sim.x > W - spDraw - 16) { sim.x = W - spDraw - 16; sim.vx = -Math.abs(sim.vx); }
      if (sim.y < 16) { sim.y = 16; sim.vy = 0; }
      else if (sim.y > floorY - spDraw) {
        sim.y = floorY - spDraw;
        if (cfg.bounceEnabled) sim.vy = -Math.max(5.5, Math.min(8.5, (cfg.spriteSpeed || 4) * 1.5));
        else sim.vy = 0;
      }
    }

    function renderSandbox() {
      ctx.fillStyle = col(cfg.bgColorIndex ?? 1);
      ctx.fillRect(0, 0, W, H);
      if (cartBackdropCanvas) { ctx.imageSmoothingEnabled = false; ctx.drawImage(cartBackdropCanvas, 0, 0, W, H); }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(cartSpriteCanvas, Math.round(sim.x), Math.round(sim.y), spDraw, spDraw);
      ctx.fillStyle = 'rgba(16,20,31,0.6)';
      ctx.fillRect(10, 10, 210, 22);
      ctx.font = 'bold 11px monospace'; ctx.fillStyle = '#F4F8FC';
      ctx.fillText((CARTRIDGE.meta.title || 'PULSAR').slice(0, 18).toUpperCase() + ' · PREVIEW', 18, 25);
    }

    let sbLast = performance.now(), sbAcc = 0;
    renderSandbox();
    function sbLoop(now) {
      const dt = Math.max(0, Math.min(now - sbLast, 100));
      sbLast = now; sbAcc += dt;
      let steps = 0;
      while (sbAcc >= FRAME_MS - 0.75 && steps < 4) { sbAcc -= FRAME_MS; stepSandbox(); steps++; }
      if (steps > 0) renderSandbox();
      requestAnimationFrame(sbLoop);
    }
    requestAnimationFrame(sbLoop);
`;
}
