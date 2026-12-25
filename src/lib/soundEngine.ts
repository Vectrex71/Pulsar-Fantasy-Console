import {
  SFX_SAMPLE_RATE,
  renderSfxToPcmFloat,
  wavDataUrlToPcmFloat,
  type SfxSynthParams,
} from './sfxSynth';

export type SfxKind = 'jump' | 'coin' | 'laser' | 'explosion' | 'powerup' | 'bounce';

const BUILTIN_SFX_SET = new Set<string>(['jump', 'coin', 'laser', 'explosion', 'powerup', 'bounce']);

export interface CustomSfxOverride {
  audioDataUrl?: string;
  sfxParams?: SfxSynthParams;
}

export interface ChannelStealState {
  channel: number;
  stolen: boolean;
  label: string | null;
}

interface ActiveTrackerVoice {
  stopAt: (ctxTime: number) => void;
}

const CHANNEL_COUNT = 4;

class CraftSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private enabled = true;
  private volume = 0.8;

  private activeTrackerVoices: (ActiveTrackerVoice | null)[] = [null, null, null, null];
  private channelStolenUntilMs: number[] = [0, 0, 0, 0];
  private channelStealLabels: (string | null)[] = [null, null, null, null];
  private stealClearTimers: (number | null)[] = [null, null, null, null];
  private stealListeners = new Set<(states: ChannelStealState[]) => void>();
  private lastConsoleBootAtMs = 0;
  private lastCartridgeBootAtMs = 0;
  private pendingConsoleBootOnUnlock = false;
  private unlockListenerAttached = false;
  private customSfxOverrides: Record<string, CustomSfxOverride> = {};
  private decodedWavCache = new Map<string, { samples: Float32Array; sampleRate: number }>();

  setCustomSfxOverrides(overrides: Record<string, CustomSfxOverride>): void {
    this.customSfxOverrides = overrides;
  }

  private getDecodedWav(dataUrl: string): { samples: Float32Array; sampleRate: number } | null {
    const cached = this.decodedWavCache.get(dataUrl);
    if (cached) return cached;
    const decoded = wavDataUrlToPcmFloat(dataUrl);
    if (!decoded) return null;
    if (this.decodedWavCache.size >= 32) {
      const oldestKey = this.decodedWavCache.keys().next().value;
      if (oldestKey) this.decodedWavCache.delete(oldestKey);
    }
    this.decodedWavCache.set(dataUrl, decoded);
    return decoded;
  }

  playPcmFloat(samples: Float32Array, sampleRate = SFX_SAMPLE_RATE, label = 'SFX'): void {
    if (samples.length === 0) return;
    const audio = this.getContextAndOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const durMs = Math.max(40, Math.round((samples.length / Math.max(1, sampleRate)) * 1000));
    this.stealChannelForSfx(ctx, durMs, label);

    const buf = ctx.createBuffer(1, samples.length, Math.max(3000, Math.min(96000, sampleRate)));
    buf.getChannelData(0).set(samples);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = 0.34;
    src.connect(gain);
    gain.connect(out);
    src.start(ctx.currentTime);
  }

  playAudioDataUrl(dataUrl: string, label = 'WAV'): boolean {
    const decoded = this.getDecodedWav(dataUrl);
    if (!decoded) return false;
    this.playPcmFloat(decoded.samples, decoded.sampleRate, label);
    return true;
  }

  playSfxParams(params: SfxSynthParams, label = 'SFX'): void {
    const pcm = renderSfxToPcmFloat(params, SFX_SAMPLE_RATE);
    this.playPcmFloat(pcm, SFX_SAMPLE_RATE, label);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.syncMasterGain();
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.syncMasterGain();
  }

  getVolume(): number {
    return this.volume;
  }

  getChannelStealStates(): ChannelStealState[] {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return Array.from({ length: CHANNEL_COUNT }, (_, ch) => {
      const stolen = nowMs < this.channelStolenUntilMs[ch];
      return {
        channel: ch,
        stolen,
        label: stolen ? this.channelStealLabels[ch] : null,
      };
    });
  }

  subscribeChannelSteal(listener: (states: ChannelStealState[]) => void): () => void {
    this.stealListeners.add(listener);
    listener(this.getChannelStealStates());
    return () => {
      this.stealListeners.delete(listener);
    };
  }

  private emitChannelSteal(): void {
    if (this.stealListeners.size === 0) return;
    const snap = this.getChannelStealStates();
    for (const listener of this.stealListeners) {
      try {
        listener(snap);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  /**
   * Amiga Paula-style 4-channel SFX stealing:
   * Prefers CH4 (noise/percussion slot), falls back to CH3 if CH4 is busy mid-SFX.
   * Immediately interrupts any active tracker voice on the stolen channel.
   */
  private stealChannelForSfx(ctx: AudioContext, durationMs: number, label: string): number {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let ch = 3;
    if (nowMs < this.channelStolenUntilMs[3]) {
      if (nowMs >= this.channelStolenUntilMs[2]) {
        ch = 2;
      } else {
        ch = this.channelStolenUntilMs[3] <= this.channelStolenUntilMs[2] ? 3 : 2;
      }
    }

    const activeVoice = this.activeTrackerVoices[ch];
    if (activeVoice) {
      activeVoice.stopAt(ctx.currentTime);
      this.activeTrackerVoices[ch] = null;
    }

    const dur = Math.max(40, Math.round(durationMs));
    this.channelStolenUntilMs[ch] = nowMs + dur;
    this.channelStealLabels[ch] = label.slice(0, 12).toUpperCase();

    if (typeof window !== 'undefined') {
      const oldTimer = this.stealClearTimers[ch];
      if (oldTimer !== null) {
        window.clearTimeout(oldTimer);
      }
      this.stealClearTimers[ch] = window.setTimeout(() => {
        this.stealClearTimers[ch] = null;
        const curMs = performance.now();
        if (curMs >= this.channelStolenUntilMs[ch]) {
          this.channelStealLabels[ch] = null;
          this.emitChannelSteal();
        }
      }, dur + 20);
    }

    this.emitChannelSteal();
    return ch;
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const effective = this.enabled ? this.volume : 0;
    this.masterGain.gain.setTargetAtTime(effective, this.ctx.currentTime, 0.015);
  }

  private getContextAndOutput(): { ctx: AudioContext; out: AudioNode } | null {
    if (!this.enabled || this.volume <= 0 || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? this.volume : 0;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return { ctx: this.ctx, out: this.masterGain ?? this.ctx.destination };
  }

  /**
   * Plays a game SFX, honoring any project-level custom WAV or SFX-generator override first.
   * Keeps OS UI chimes (`playSfx`) clean and predictable.
   */
  playGameSfx(kind: string): void {
    const key = kind.trim().toLowerCase();
    const override = this.customSfxOverrides[key];
    if (override?.audioDataUrl && this.playAudioDataUrl(override.audioDataUrl, key)) {
      return;
    }
    if (override?.sfxParams) {
      this.playSfxParams(override.sfxParams, key);
      return;
    }
    if (BUILTIN_SFX_SET.has(key)) {
      this.playSfx(key as SfxKind);
    }
  }

  playSfx(kind: SfxKind): void {
    const audio = this.getContextAndOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const sfxDurationsMs: Record<SfxKind, number> = {
      explosion: 280,
      jump: 150,
      coin: 220,
      laser: 170,
      powerup: 300,
      bounce: 90,
    };
    this.stealChannelForSfx(ctx, sfxDurationsMs[kind], kind);

    if (kind === 'explosion') {
      const bufferSize = Math.floor(ctx.sampleRate * 0.28);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(680, now);
      filter.frequency.exponentialRampToValueAtTime(90, now + 0.26);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      noise.start(now);
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(out);

    switch (kind) {
      case 'jump':
        osc.type = 'square';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(580, now + 0.14);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.15);
        break;
      case 'coin':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(987.77, now);
        osc.frequency.setValueAtTime(1318.51, now + 0.06);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.22);
        break;
      case 'laser':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.16);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        osc.start(now);
        osc.stop(now + 0.17);
        break;
      case 'powerup':
        osc.type = 'square';
        osc.frequency.setValueAtTime(330, now);
        osc.frequency.setValueAtTime(440, now + 0.06);
        osc.frequency.setValueAtTime(554.37, now + 0.12);
        osc.frequency.setValueAtTime(659.25, now + 0.18);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
        break;
      case 'bounce':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.08);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.09);
        break;
    }
  }

  playTrackerNote(channel: number, frequency: number, durationSec = 0.14): void {
    const ch = ((Math.trunc(channel) % CHANNEL_COUNT) + CHANNEL_COUNT) % CHANNEL_COUNT;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // Amiga channel-stealing: skip tracker step while an SFX owns this channel's DMA slot
    if (nowMs < this.channelStolenUntilMs[ch]) return;

    const audio = this.getContextAndOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const existing = this.activeTrackerVoices[ch];
    if (existing) {
      existing.stopAt(now);
      this.activeTrackerVoices[ch] = null;
    }

    if (ch === 3) {
      // Percussion / Noise channel (CH4)
      const bufferSize = Math.floor(ctx.sampleRate * 0.07);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      src.connect(gain);
      gain.connect(out);
      src.start(now);

      const voice: ActiveTrackerVoice = {
        stopAt: (t) => {
          try {
            gain.gain.cancelScheduledValues(t);
            gain.gain.setTargetAtTime(0.0001, t, 0.004);
            src.stop(t + 0.015);
          } catch {
            // already stopped
          }
        },
      };
      this.activeTrackerVoices[ch] = voice;
      src.onended = () => {
        if (this.activeTrackerVoices[ch] === voice) {
          this.activeTrackerVoices[ch] = null;
        }
      };
      return;
    }

    const waveforms: OscillatorType[] = ['square', 'sawtooth', 'triangle'];
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = waveforms[ch % 3];
    osc.frequency.setValueAtTime(Math.max(40, frequency || 220), now);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + durationSec);

    const voice: ActiveTrackerVoice = {
      stopAt: (t) => {
        try {
          gain.gain.cancelScheduledValues(t);
          gain.gain.setTargetAtTime(0.0001, t, 0.004);
          osc.stop(t + 0.015);
        } catch {
          // already stopped
        }
      },
    };
    this.activeTrackerVoices[ch] = voice;
    osc.onended = () => {
      if (this.activeTrackerVoices[ch] === voice) {
        this.activeTrackerVoices[ch] = null;
      }
    };
  }

  playSample(
    waveform: 'square' | 'triangle' | 'sawtooth' | 'noise',
    freq = 440,
    durationMs = 180
  ): void {
    const audio = this.getContextAndOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const clampedMs = Math.max(30, Math.min(2000, durationMs));
    const durSec = clampedMs / 1000;

    this.stealChannelForSfx(ctx, clampedMs, waveform === 'noise' ? 'DRUM' : 'TONE');

    if (waveform === 'noise') {
      const bufferSize = Math.max(128, Math.floor(ctx.sampleRate * durSec));
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(Math.max(80, Math.min(4000, freq)), now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durSec);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start(now);
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = waveform;
    osc.frequency.setValueAtTime(Math.max(40, Math.min(4000, freq)), now);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durSec);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + durSec);
  }

  private scheduleBootVoice(
    ctx: AudioContext,
    out: AudioNode,
    type: OscillatorType,
    startOffsetSec: number,
    durationSec: number,
    freqStart: number,
    peakGain: number,
    freqEnd?: number
  ): void {
    const startAt = ctx.currentTime + startOffsetSec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startAt);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startAt + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(peakGain, startAt + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, startAt + durationSec);
    osc.connect(gain);
    gain.connect(out);
    osc.start(startAt);
    osc.stop(startAt + durationSec + 0.01);
  }

  private triggerConsoleBootAudio(ctx: AudioContext, out: AudioNode): void {
    // Classic PICO-8 / Picotron-inspired 4-voice crisp retro console startup chime (~0.82s)
    this.stealChannelForSfx(ctx, 820, 'OS BOOT');
    // Subtle power-on relay thump
    this.scheduleBootVoice(ctx, out, 'triangle', 0.0, 0.075, 160, 0.14, 72);
    // Bright 4-note ascending chip arpeggio (C5 -> E5 -> G5 -> C6) + warm triangle octave
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const offset = 0.07 + idx * 0.085;
      const dur = idx === notes.length - 1 ? 0.44 : 0.12;
      this.scheduleBootVoice(ctx, out, 'square', offset, dur, freq, idx === notes.length - 1 ? 0.095 : 0.075);
      this.scheduleBootVoice(ctx, out, 'triangle', offset, dur, freq * 0.5, 0.065);
    });
    // Final harmonic shimmer note (G5 quiet tail)
    this.scheduleBootVoice(ctx, out, 'sine', 0.34, 0.42, 1567.98, 0.045);
  }

  /**
   * Short (~0.82s) hardware boot chime for VICO 64 Console startup.
   * Respects browser autoplay rules: if AudioContext is locked on first page load,
   * unlocks safely if user interacts during the boot splash window.
   */
  playConsoleBootChime(): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastConsoleBootAtMs < 600) return;
    this.lastConsoleBootAtMs = nowMs;

    const audio = this.getContextAndOutput();
    if (!audio) return;
    const { ctx, out } = audio;

    if (ctx.state === 'running') {
      this.pendingConsoleBootOnUnlock = false;
      this.triggerConsoleBootAudio(ctx, out);
      return;
    }

    const windowExpiresAtMs = nowMs + 1300;
    this.pendingConsoleBootOnUnlock = true;

    const tryPlayIfUnlocked = () => {
      if (!this.pendingConsoleBootOnUnlock) return;
      const curMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (curMs > windowExpiresAtMs) {
        this.pendingConsoleBootOnUnlock = false;
        return;
      }
      if (this.ctx && this.ctx.state === 'running' && this.masterGain) {
        this.pendingConsoleBootOnUnlock = false;
        this.triggerConsoleBootAudio(this.ctx, this.masterGain);
      }
    };

    void ctx.resume().then(tryPlayIfUnlocked).catch(() => {});

    if (!this.unlockListenerAttached && typeof window !== 'undefined') {
      this.unlockListenerAttached = true;
      const unlockOnce = () => {
        window.removeEventListener('pointerdown', unlockOnce, true);
        window.removeEventListener('keydown', unlockOnce, true);
        this.unlockListenerAttached = false;
        if (!this.ctx || !this.enabled || this.volume <= 0) return;
        void this.ctx.resume().then(tryPlayIfUnlocked).catch(() => {});
      };
      window.addEventListener('pointerdown', unlockOnce, { capture: true, passive: true });
      window.addEventListener('keydown', unlockOnce, { capture: true, passive: true });
    }
  }

  /**
   * Uses the exact same VICO 64 hardware boot chime for cartridge launches.
   */
  playCartridgeBootChime(): void {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastCartridgeBootAtMs < 350) return;
    this.lastCartridgeBootAtMs = nowMs;

    const audio = this.getContextAndOutput();
    if (!audio) return;
    const { ctx, out } = audio;
    this.triggerConsoleBootAudio(ctx, out);
  }
}

export const soundEngine = new CraftSoundEngine();
