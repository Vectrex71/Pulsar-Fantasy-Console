import {
  AMIGA_C2_RATE,
  PATTERN_ROWS,
  TRACKER_CHANNELS,
  noteIndexToPeriod,
  periodToPaulaHz,
  type TrackerNoteCell,
  type TrackerSample,
  type TrackerSong,
} from './types';

// ProTracker standard 32-entry sine vibrato table (half-cycle, 0..255)
const VIBRATO_SINE_TABLE: readonly number[] = [
  0, 24, 49, 74, 97, 120, 141, 161, 180, 197, 212, 224, 235, 244, 250, 253,
  255, 253, 250, 244, 235, 224, 212, 197, 180, 161, 141, 120, 97, 74, 49, 24,
];

interface ActiveChannelVoice {
  src: AudioBufferSourceNode;
  gain: GainNode;
  pan: StereoPannerNode;
  sample: TrackerSample;
}

interface ChannelState {
  sampleIndex: number; // 1..31
  period: number;
  basePeriod: number;
  portaTarget: number;
  portaSpeed: number;
  volume: number; // 0..64
  finetune: number;
  vibratoPos: number;
  vibratoSpeed: number;
  vibratoDepth: number;
  vibratoWave: number;
  lastOffset: number;
  lastPortaUp: number;
  lastPortaDown: number;
  lastVolSlide: number;
  loopRow: number;
  loopCount: number;
  effect: number;
  param: number;
  voice: ActiveChannelVoice | null;
  delayedCell: TrackerNoteCell | null;
  delayTicks: number;
}

export interface PlaybackPositionSnapshot {
  isPlaying: boolean;
  orderPos: number;
  patternIndex: number;
  row: number;
  bpm: number;
  speed: number;
  ledFilter: boolean;
  peaks: [number, number, number, number];
}

function createChannelState(): ChannelState {
  return {
    sampleIndex: 0,
    period: 0,
    basePeriod: 0,
    portaTarget: 0,
    portaSpeed: 0,
    volume: 64,
    finetune: 0,
    vibratoPos: 0,
    vibratoSpeed: 0,
    vibratoDepth: 0,
    vibratoWave: 0,
    lastOffset: 0,
    lastPortaUp: 0,
    lastPortaDown: 0,
    lastVolSlide: 0,
    loopRow: 0,
    loopCount: 0,
    effect: 0,
    param: 0,
    voice: null,
    delayedCell: null,
    delayTicks: 0,
  };
}

function computePlaybackRate(sample: TrackerSample, period: number, finetune = sample.finetune): number {
  if (!period || period <= 0 || !sample.buffer) return 1;
  // Each ProTracker finetune step is 1/8 semitone = 1/96 octave
  const effectivePeriod = finetune ? period * Math.pow(2, -finetune / 96) : period;
  const paulaHz = periodToPaulaHz(effectivePeriod);
  if (sample.isAmigaModSample) {
    return Math.max(0.05, Math.min(8, paulaHz / sample.buffer.sampleRate));
  }
  return Math.max(0.05, Math.min(8, paulaHz / AMIGA_C2_RATE));
}

function shiftPeriodBySemitones(period: number, semitones: number): number {
  if (semitones === 0 || period <= 0) return period;
  return Math.max(108, Math.min(907, Math.round(period / Math.pow(2, semitones / 12))));
}

export class ProTrackerEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ledFilterNode: BiquadFilterNode | null = null;
  private channelAnalysers: (AnalyserNode | null)[] = [null, null, null, null];
  private song: TrackerSong | null = null;
  private channels: ChannelState[] = Array.from({ length: TRACKER_CHANNELS }, createChannelState);
  private muted: boolean[] = [false, false, false, false];
  private solo: boolean[] = [false, false, false, false];
  private peaks: [number, number, number, number] = [0, 0, 0, 0];
  private playStartedAtSec = 0;

  private playing = false;
  private paused = false;
  private patternLoop = false;
  private songLoop = true;
  private masterVolScale = 1;
  private ledFilter = false;
  private orderPos = 0;
  private row = 0;
  private tick = 0;
  private bpm = 125;
  private speed = 6;
  private patternDelayRows = 0;
  private pendingJumpOrder: number | null = null;
  private pendingBreakRow: number | null = null;
  private pendingPatternLoopRow: number | null = null;
  private nextTickTime = 0;
  private schedulerTimer: number | null = null;
  private positionListeners = new Set<(snap: PlaybackPositionSnapshot) => void>();
  private visualQueue: Array<{
    time: number;
    orderPos: number;
    patternIndex: number;
    row: number;
    bpm: number;
    speed: number;
    ledFilter: boolean;
    peaks: [number, number, number, number];
  }> = [];
  private rafId: number | null = null;

  ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.ledFilterNode = this.ctx.createBiquadFilter();
      this.ledFilterNode.type = 'lowpass';
      this.ledFilterNode.frequency.value = 20000;
      this.ledFilterNode.Q.value = 0.7;

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -6;
      compressor.knee.value = 12;
      compressor.ratio.value = 4;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.9 * this.masterVolScale;

      this.ledFilterNode.connect(compressor);
      compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.channelAnalysers = Array.from({ length: TRACKER_CHANNELS }, () => {
        const analyser = this.ctx!.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.65;
        analyser.connect(this.ledFilterNode!);
        return analyser;
      });
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  getChannelAnalyser(ch: number): AnalyserNode | null {
    return this.channelAnalysers[ch] ?? null;
  }

  getElapsedSeconds(): number {
    if (!this.playing || !this.ctx || this.playStartedAtSec <= 0) return 0;
    return Math.max(0, this.ctx.currentTime - this.playStartedAtSec);
  }

  setSong(song: TrackerSong): void {
    this.song = song;
    if (!this.playing) {
      this.bpm = song.bpm || 125;
      this.speed = song.speed || 6;
    }
  }

  setPatternLoop(enabled: boolean): void {
    this.patternLoop = enabled;
  }

  setSongLoop(enabled: boolean): void {
    this.songLoop = enabled;
  }

  setMasterVolume(vol0to1: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(vol0to1) ? vol0to1 : 0.8));
    this.masterVolScale = clamped;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0.9 * clamped, this.ctx.currentTime, 0.01);
    }
  }

  isPlaying(): boolean {
    return this.playing;
  }

  setLedFilter(enabled: boolean): void {
    this.ledFilter = enabled;
    if (this.ctx && this.ledFilterNode) {
      this.ledFilterNode.frequency.setTargetAtTime(enabled ? 3275 : 20000, this.ctx.currentTime, 0.01);
    }
  }

  setChannelMute(ch: number, isMuted: boolean): void {
    if (ch >= 0 && ch < TRACKER_CHANNELS) {
      this.muted[ch] = isMuted;
      this.updateActiveChannelGains();
    }
  }

  setChannelSolo(ch: number, isSolo: boolean): void {
    if (ch >= 0 && ch < TRACKER_CHANNELS) {
      this.solo[ch] = isSolo;
      this.updateActiveChannelGains();
    }
  }

  getMuted(): boolean[] {
    return [...this.muted];
  }

  getSolo(): boolean[] {
    return [...this.solo];
  }

  isChannelAudible(ch: number): boolean {
    const anySolo = this.solo.some(Boolean);
    if (anySolo) return this.solo[ch] && !this.muted[ch];
    return !this.muted[ch];
  }

  private updateActiveChannelGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (let ch = 0; ch < TRACKER_CHANNELS; ch += 1) {
      const state = this.channels[ch];
      if (state.voice) {
        const gainVal = this.isChannelAudible(ch) ? (state.volume / 64) * 0.38 : 0;
        state.voice.gain.gain.setTargetAtTime(gainVal, now, 0.008);
      }
    }
  }

  subscribePosition(listener: (snap: PlaybackPositionSnapshot) => void): () => void {
    this.positionListeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.positionListeners.delete(listener);
    };
  }

  getSnapshot(): PlaybackPositionSnapshot {
    const patIdx = this.song?.order[this.orderPos] ?? 0;
    return {
      isPlaying: this.playing,
      orderPos: this.orderPos,
      patternIndex: patIdx,
      row: this.row,
      bpm: this.bpm,
      speed: this.speed,
      ledFilter: this.ledFilter,
      peaks: [...this.peaks] as [number, number, number, number],
    };
  }

  private emitSnapshot(snap: PlaybackPositionSnapshot): void {
    for (const listener of this.positionListeners) {
      try {
        listener(snap);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  previewSample(sample: TrackerSample, note = 13, channelIdx = 0): void {
    if (!sample.buffer) return;
    const ctx = this.ensureContext();
    const out = this.ledFilterNode ?? ctx.destination;
    const period = noteIndexToPeriod(Math.max(1, Math.min(36, note)), sample.finetune);
    const src = ctx.createBufferSource();
    src.buffer = sample.buffer;
    src.playbackRate.value = computePlaybackRate(sample, period, 0);

    if (sample.loopEnabled && sample.loopLength > 2 && sample.buffer.sampleRate > 0) {
      src.loop = true;
      src.loopStart = Math.max(0, sample.loopStart / sample.buffer.sampleRate);
      src.loopEnd = Math.min(
        sample.buffer.duration,
        (sample.loopStart + sample.loopLength) / sample.buffer.sampleRate
      );
    }

    const gain = ctx.createGain();
    gain.gain.value = (Math.max(0, Math.min(64, sample.volume)) / 64) * 0.42;

    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, sample.panning ?? (channelIdx % 2 === 0 ? -0.5 : 0.5)));

    src.connect(gain);
    gain.connect(pan);
    const analyser = this.channelAnalysers[Math.max(0, Math.min(TRACKER_CHANNELS - 1, channelIdx))];
    pan.connect(analyser ?? out);
    src.start(ctx.currentTime);
    if (src.loop) {
      src.stop(ctx.currentTime + 1.8);
    }
  }

  start(song: TrackerSong, startOrder = 0, startRow = 0): void {
    this.stop();
    const ctx = this.ensureContext();
    this.song = song;
    this.bpm = song.bpm || 125;
    this.speed = song.speed || 6;
    this.orderPos = Math.max(0, Math.min(song.order.length - 1, startOrder));
    this.row = Math.max(0, Math.min(PATTERN_ROWS - 1, startRow));
    this.tick = 0;
    this.patternDelayRows = 0;
    this.pendingJumpOrder = null;
    this.pendingBreakRow = null;
    this.pendingPatternLoopRow = null;
    this.channels = Array.from({ length: TRACKER_CHANNELS }, createChannelState);
    this.visualQueue = [];
    this.paused = false;
    this.playing = true;
    this.playStartedAtSec = ctx.currentTime;
    this.nextTickTime = ctx.currentTime + 0.04;

    this.schedulerTimer = window.setInterval(() => this.runScheduler(), 25);
    this.runVisualLoop();
  }

  pause(): void {
    if (!this.playing || this.paused) return;
    this.paused = true;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    const now = this.ctx?.currentTime ?? 0;
    for (const ch of this.channels) {
      if (ch.voice) {
        try {
          ch.voice.gain.gain.cancelScheduledValues(now);
          ch.voice.gain.gain.setValueAtTime(0, now);
          ch.voice.src.stop(now + 0.01);
        } catch {
          // already stopped
        }
        ch.voice = null;
      }
    }
    this.visualQueue = [];
    this.peaks = [0, 0, 0, 0];
    this.emitSnapshot(this.getSnapshot());
  }

  resume(): void {
    if (!this.playing || !this.paused || !this.song) return;
    const ctx = this.ensureContext();
    this.paused = false;
    this.nextTickTime = ctx.currentTime + 0.04;
    if (this.schedulerTimer === null) {
      this.schedulerTimer = window.setInterval(() => this.runScheduler(), 25);
    }
    this.runVisualLoop();
  }

  stop(): void {
    this.playing = false;
    this.paused = false;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    const now = this.ctx?.currentTime ?? 0;
    for (const ch of this.channels) {
      if (ch.voice) {
        try {
          ch.voice.gain.gain.cancelScheduledValues(now);
          ch.voice.gain.gain.setValueAtTime(0, now);
          ch.voice.src.stop(now + 0.01);
        } catch {
          // already stopped
        }
        ch.voice = null;
      }
    }
    this.visualQueue = [];
    this.peaks = [0, 0, 0, 0];
    this.emitSnapshot(this.getSnapshot());
  }

  private runVisualLoop = (): void => {
    if (!this.playing || !this.ctx) return;
    const now = this.ctx.currentTime;
    let latest = null;
    while (this.visualQueue.length > 0 && this.visualQueue[0].time <= now + 0.015) {
      latest = this.visualQueue.shift()!;
    }
    if (latest) {
      this.peaks = latest.peaks;
      this.emitSnapshot({
        isPlaying: true,
        orderPos: latest.orderPos,
        patternIndex: latest.patternIndex,
        row: latest.row,
        bpm: latest.bpm,
        speed: latest.speed,
        ledFilter: latest.ledFilter,
        peaks: latest.peaks,
      });
    } else {
      // Smooth VU decay
      this.peaks = this.peaks.map((p) => (p > 0.02 ? p * 0.92 : 0)) as [number, number, number, number];
    }
    this.rafId = window.requestAnimationFrame(this.runVisualLoop);
  };

  private runScheduler(): void {
    if (!this.playing || !this.ctx || !this.song) return;
    const lookahead = 0.12;
    while (this.nextTickTime < this.ctx.currentTime + lookahead) {
      const { songEnded } = this.processTick(
        this.ctx,
        this.ledFilterNode ?? this.ctx.destination,
        this.song,
        this.nextTickTime,
        true
      );
      if (songEnded && !this.songLoop) {
        this.stop();
        return;
      }
      const tickDur = 2.5 / Math.max(32, Math.min(255, this.bpm));
      this.nextTickTime += tickDur;
    }
  }

  private stopVoiceAt(state: ChannelState, time: number): void {
    if (!state.voice) return;
    try {
      state.voice.gain.gain.setValueAtTime(0, time);
      state.voice.src.stop(time + 0.004);
    } catch {
      // ignore
    }
    state.voice = null;
  }

  private triggerVoice(
    ctx: BaseAudioContext,
    out: AudioNode,
    state: ChannelState,
    chIdx: number,
    sample: TrackerSample,
    period: number,
    time: number,
    offsetBytes: number,
    isRealtime: boolean
  ): void {
    if (!sample.buffer) return;
    this.stopVoiceAt(state, time);

    const src = ctx.createBufferSource();
    src.buffer = sample.buffer;
    src.playbackRate.setValueAtTime(computePlaybackRate(sample, period), time);

    const sampleRate = sample.buffer.sampleRate;
    if (sample.loopEnabled && sample.loopLength > 2 && sampleRate > 0) {
      const startSec = Math.max(0, sample.loopStart / sampleRate);
      const endSec = Math.min(sample.buffer.duration, (sample.loopStart + sample.loopLength) / sampleRate);
      if (endSec > startSec) {
        src.loop = true;
        src.loopStart = startSec;
        src.loopEnd = endSec;
      }
    }

    const gain = ctx.createGain();
    const audible = !isRealtime || this.isChannelAudible(chIdx);
    gain.gain.setValueAtTime(audible ? (state.volume / 64) * 0.38 : 0, time);

    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(Math.max(-1, Math.min(1, sample.panning)), time);

    src.connect(gain);
    gain.connect(pan);
    const analyser = isRealtime ? this.channelAnalysers[chIdx] : null;
    pan.connect(analyser ?? out);

    let offsetSec = 0;
    if (offsetBytes > 0 && sampleRate > 0) {
      offsetSec = offsetBytes / sampleRate;
      if (offsetSec >= sample.buffer.duration) {
        if (src.loop) {
          offsetSec = src.loopStart;
        } else {
          return;
        }
      }
    }

    src.start(time, offsetSec);
    state.voice = { src, gain, pan, sample };
    if (isRealtime && audible) {
      this.peaks[chIdx] = Math.min(1, state.volume / 64);
    }
  }

  private applyVibrato(state: ChannelState, time: number): void {
    if (!state.voice || state.basePeriod <= 0) return;
    const idx = state.vibratoPos & 31;
    const sign = state.vibratoPos < 32 ? 1 : -1;
    let delta = 0;
    if ((state.vibratoWave & 3) === 0) {
      delta = (VIBRATO_SINE_TABLE[idx] * state.vibratoDepth) / 128;
    } else if ((state.vibratoWave & 3) === 1) {
      delta = ((31 - idx) * 8 * state.vibratoDepth) / 128;
    } else {
      delta = (255 * state.vibratoDepth) / 128;
    }
    const p = Math.max(108, Math.min(907, state.basePeriod + sign * delta));
    state.voice.src.playbackRate.setValueAtTime(computePlaybackRate(state.voice.sample, p), time);
    state.vibratoPos = (state.vibratoPos + state.vibratoSpeed) & 63;
  }

  private applyVolumeSlide(state: ChannelState, chIdx: number, param: number, time: number, isRealtime: boolean): void {
    const up = (param >> 4) & 0x0f;
    const down = param & 0x0f;
    if (up > 0) state.volume = Math.min(64, state.volume + up);
    else if (down > 0) state.volume = Math.max(0, state.volume - down);
    if (state.voice) {
      const audible = !isRealtime || this.isChannelAudible(chIdx);
      state.voice.gain.gain.setValueAtTime(audible ? (state.volume / 64) * 0.38 : 0, time);
    }
  }

  private applyTonePorta(state: ChannelState, time: number): void {
    if (state.portaTarget <= 0 || state.portaSpeed <= 0) return;
    if (state.period < state.portaTarget) {
      state.period = Math.min(state.portaTarget, state.period + state.portaSpeed);
    } else if (state.period > state.portaTarget) {
      state.period = Math.max(state.portaTarget, state.period - state.portaSpeed);
    }
    state.basePeriod = state.period;
    if (state.voice) {
      state.voice.src.playbackRate.setValueAtTime(computePlaybackRate(state.voice.sample, state.period), time);
    }
  }

  private processTick(
    ctx: BaseAudioContext,
    out: AudioNode,
    song: TrackerSong,
    time: number,
    isRealtime: boolean
  ): { songEnded: boolean } {
    const patIdx = song.order[this.orderPos] ?? 0;
    const pattern = song.patterns[patIdx];
    const rowCells = pattern?.rows[this.row];

    if (this.tick === 0 && rowCells) {
      this.pendingJumpOrder = null;
      this.pendingBreakRow = null;
      this.pendingPatternLoopRow = null;
      if (isRealtime) {
        this.peaks = this.peaks.map((p) => p * 0.72) as [number, number, number, number];
      }

      for (let ch = 0; ch < TRACKER_CHANNELS; ch += 1) {
        const cell = rowCells[ch];
        const st = this.channels[ch];
        st.effect = cell.effect;
        st.param = cell.param;
        st.delayedCell = null;
        st.delayTicks = 0;

        // EDx: Note delay
        if (cell.effect === 0x0e && (cell.param >> 4) === 0x0d && (cell.param & 0x0f) > 0) {
          st.delayedCell = cell;
          st.delayTicks = cell.param & 0x0f;
          continue;
        }

        this.triggerRowZeroChannel(ctx, out, song, st, ch, cell, time, isRealtime);

        // Flow / global effects on tick 0 (executed at end of row when tick === speed)
        if (cell.effect === 0x0b) {
          this.pendingJumpOrder = Math.max(0, Math.min(song.order.length - 1, cell.param));
        } else if (cell.effect === 0x0d) {
          const bcd = ((cell.param >> 4) * 10) + (cell.param & 0x0f);
          this.pendingBreakRow = Math.max(0, Math.min(PATTERN_ROWS - 1, bcd));
        } else if (cell.effect === 0x0f) {
          if (cell.param > 0 && cell.param < 0x20) {
            this.speed = cell.param;
          } else if (cell.param >= 0x20) {
            this.bpm = cell.param;
          }
        } else if (cell.effect === 0x0e) {
          const sub = cell.param >> 4;
          const val = cell.param & 0x0f;
          if (sub === 0x00) {
            this.ledFilter = val === 0;
            if (out instanceof BiquadFilterNode) {
              out.frequency.setTargetAtTime(this.ledFilter ? 3275 : 20000, time, 0.008);
            }
          } else if (sub === 0x06) {
            if (val === 0) {
              st.loopRow = this.row;
            } else {
              if (st.loopCount === 0) {
                st.loopCount = val;
                this.pendingPatternLoopRow = st.loopRow;
              } else {
                st.loopCount -= 1;
                if (st.loopCount > 0) {
                  this.pendingPatternLoopRow = st.loopRow;
                }
              }
            }
          } else if (sub === 0x0e) {
            this.patternDelayRows = val;
          }
        }
      }

      if (isRealtime) {
        this.visualQueue.push({
          time,
          orderPos: this.orderPos,
          patternIndex: patIdx,
          row: this.row,
          bpm: this.bpm,
          speed: this.speed,
          ledFilter: this.ledFilter,
          peaks: [...this.peaks] as [number, number, number, number],
        });
      }
    } else {
      // Non-zero ticks (continuous effects)
      for (let ch = 0; ch < TRACKER_CHANNELS; ch += 1) {
        const st = this.channels[ch];

        if (st.delayedCell && this.tick === st.delayTicks) {
          this.triggerRowZeroChannel(ctx, out, song, st, ch, st.delayedCell, time, isRealtime);
          st.delayedCell = null;
          continue;
        }

        const eff = st.effect;
        const param = st.param;

        if (eff === 0x00 && param !== 0) {
          // Arpeggio
          const mod = this.tick % 3;
          const semi = mod === 1 ? (param >> 4) & 0x0f : mod === 2 ? param & 0x0f : 0;
          if (st.voice && st.basePeriod > 0) {
            const p = shiftPeriodBySemitones(st.basePeriod, semi);
            st.voice.src.playbackRate.setValueAtTime(computePlaybackRate(st.voice.sample, p), time);
          }
        } else if (eff === 0x01) {
          const step = param || st.lastPortaUp;
          st.period = Math.max(108, st.period - step);
          st.basePeriod = st.period;
          if (st.voice) {
            st.voice.src.playbackRate.setValueAtTime(computePlaybackRate(st.voice.sample, st.period), time);
          }
        } else if (eff === 0x02) {
          const step = param || st.lastPortaDown;
          st.period = Math.min(907, st.period + step);
          st.basePeriod = st.period;
          if (st.voice) {
            st.voice.src.playbackRate.setValueAtTime(computePlaybackRate(st.voice.sample, st.period), time);
          }
        } else if (eff === 0x03) {
          this.applyTonePorta(st, time);
        } else if (eff === 0x04) {
          this.applyVibrato(st, time);
        } else if (eff === 0x05) {
          this.applyTonePorta(st, time);
          this.applyVolumeSlide(st, ch, param || st.lastVolSlide, time, isRealtime);
        } else if (eff === 0x06) {
          this.applyVibrato(st, time);
          this.applyVolumeSlide(st, ch, param || st.lastVolSlide, time, isRealtime);
        } else if (eff === 0x0a) {
          this.applyVolumeSlide(st, ch, param || st.lastVolSlide, time, isRealtime);
        } else if (eff === 0x0e) {
          const sub = param >> 4;
          const val = param & 0x0f;
          if (sub === 0x09 && val > 0 && this.tick % val === 0 && st.sampleIndex > 0 && st.period > 0) {
            const sample = song.samples[st.sampleIndex - 1];
            if (sample) this.triggerVoice(ctx, out, st, ch, sample, st.period, time, 0, isRealtime);
          } else if (sub === 0x0c && this.tick === val) {
            st.volume = 0;
            if (st.voice) st.voice.gain.gain.setValueAtTime(0, time);
          }
        }
      }
    }

    // Advance tick / row
    let songEnded = false;
    this.tick += 1;
    if (this.tick >= Math.max(1, this.speed)) {
      this.tick = 0;

      if (this.patternDelayRows > 0) {
        // EEx pattern delay repeats the row's tick-1..speed-1 duration before advancing
        this.patternDelayRows -= 1;
      } else if (this.pendingJumpOrder !== null || this.pendingBreakRow !== null) {
        if (this.pendingJumpOrder !== null) {
          this.orderPos = this.pendingJumpOrder;
        } else if (!this.patternLoop) {
          this.orderPos += 1;
          if (this.orderPos >= song.order.length) {
            this.orderPos = 0;
            songEnded = true;
          }
        }
        this.row = this.pendingBreakRow ?? 0;
        this.patternDelayRows = 0;
        for (const chState of this.channels) {
          chState.loopRow = 0;
          chState.loopCount = 0;
        }
        this.pendingJumpOrder = null;
        this.pendingBreakRow = null;
        this.pendingPatternLoopRow = null;
      } else if (this.pendingPatternLoopRow !== null) {
        this.row = this.pendingPatternLoopRow;
        this.pendingPatternLoopRow = null;
      } else {
        this.row += 1;
        if (this.row >= PATTERN_ROWS) {
          this.row = 0;
          if (!this.patternLoop) {
            this.orderPos += 1;
            if (this.orderPos >= song.order.length) {
              this.orderPos = 0;
              songEnded = true;
            }
          }
          for (const chState of this.channels) {
            chState.loopRow = 0;
            chState.loopCount = 0;
          }
        }
      }
    }

    return { songEnded };
  }

  private triggerRowZeroChannel(
    ctx: BaseAudioContext,
    out: AudioNode,
    song: TrackerSong,
    st: ChannelState,
    ch: number,
    cell: TrackerNoteCell,
    time: number,
    isRealtime: boolean
  ): void {
    const isTonePorta = cell.effect === 0x03 || cell.effect === 0x05;

    if (cell.sample > 0 && cell.sample <= song.samples.length) {
      st.sampleIndex = cell.sample;
      const sample = song.samples[cell.sample - 1];
      if (sample) {
        st.volume = sample.volume;
        st.finetune = sample.finetune;
        if (st.voice && cell.effect !== 0x0c) {
          const audible = !isRealtime || this.isChannelAudible(ch);
          st.voice.gain.gain.setValueAtTime(audible ? (st.volume / 64) * 0.38 : 0, time);
        }
      }
    }

    // Remember effect parameters
    if (cell.effect === 0x01 && cell.param > 0) st.lastPortaUp = cell.param;
    if (cell.effect === 0x02 && cell.param > 0) st.lastPortaDown = cell.param;
    if (cell.effect === 0x03 && cell.param > 0) st.portaSpeed = cell.param;
    if (cell.effect === 0x0a && cell.param > 0) st.lastVolSlide = cell.param;
    if ((cell.effect === 0x05 || cell.effect === 0x06) && cell.param > 0) st.lastVolSlide = cell.param;
    if (cell.effect === 0x04) {
      if ((cell.param >> 4) > 0) st.vibratoSpeed = cell.param >> 4;
      if ((cell.param & 0x0f) > 0) st.vibratoDepth = cell.param & 0x0f;
    }
    if (cell.effect === 0x09 && cell.param > 0) {
      st.lastOffset = cell.param;
    }

    const notePeriod =
      cell.period > 0
        ? cell.period
        : cell.note > 0
          ? noteIndexToPeriod(cell.note, st.finetune)
          : 0;

    if (notePeriod > 0) {
      if (isTonePorta && st.period > 0 && st.voice) {
        st.portaTarget = notePeriod;
      } else {
        st.period = notePeriod;
        st.basePeriod = notePeriod;
        if ((st.vibratoWave & 4) === 0) {
          st.vibratoPos = 0;
        }
        const sample = song.samples[st.sampleIndex - 1];
        if (sample && sample.buffer) {
          const offsetBytes = cell.effect === 0x09 ? (cell.param || st.lastOffset) * 256 : 0;
          this.triggerVoice(ctx, out, st, ch, sample, notePeriod, time, offsetBytes, isRealtime);
        }
      }
    } else if (
      st.voice &&
      st.basePeriod > 0 &&
      cell.effect !== 0x00 &&
      cell.effect !== 0x04 &&
      cell.effect !== 0x06
    ) {
      // Restore base pitch cleanly once an arpeggio or vibrato row finishes
      st.voice.src.playbackRate.setValueAtTime(
        computePlaybackRate(st.voice.sample, st.basePeriod, st.finetune),
        time
      );
    }

    // Immediate tick-0 effects
    if (cell.effect === 0x0c) {
      st.volume = Math.max(0, Math.min(64, cell.param));
      if (st.voice) {
        const audible = !isRealtime || this.isChannelAudible(ch);
        st.voice.gain.gain.setValueAtTime(audible ? (st.volume / 64) * 0.38 : 0, time);
      }
    } else if (cell.effect === 0x0e) {
      const sub = cell.param >> 4;
      const val = cell.param & 0x0f;
      if (sub === 0x01) {
        st.period = Math.max(108, st.period - val);
        st.basePeriod = st.period;
        if (st.voice) st.voice.src.playbackRate.setValueAtTime(computePlaybackRate(st.voice.sample, st.period), time);
      } else if (sub === 0x02) {
        st.period = Math.min(907, st.period + val);
        st.basePeriod = st.period;
        if (st.voice) st.voice.src.playbackRate.setValueAtTime(computePlaybackRate(st.voice.sample, st.period), time);
      } else if (sub === 0x04) {
        st.vibratoWave = val;
      } else if (sub === 0x05) {
        st.finetune = val > 7 ? val - 16 : val;
      } else if (sub === 0x0a) {
        st.volume = Math.min(64, st.volume + val);
        if (st.voice) {
          const audible = !isRealtime || this.isChannelAudible(ch);
          st.voice.gain.gain.setValueAtTime(audible ? (st.volume / 64) * 0.38 : 0, time);
        }
      } else if (sub === 0x0b) {
        st.volume = Math.max(0, st.volume - val);
        if (st.voice) {
          const audible = !isRealtime || this.isChannelAudible(ch);
          st.voice.gain.gain.setValueAtTime(audible ? (st.volume / 64) * 0.38 : 0, time);
        }
      }
    }
  }
}

export const proTrackerEngine = new ProTrackerEngine();
