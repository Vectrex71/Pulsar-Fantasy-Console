import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BUILTIN_RADIO_STATIONS,
  isValidRadioStreamUrl,
  loadCustomRadioStations,
  loadRadioPrefs,
  saveCustomRadioStations,
  saveRadioPrefs,
  type RadioStation,
} from '../../lib/radioStations';

export type RadioPlaybackStatus = 'idle' | 'connecting' | 'playing' | 'paused' | 'error';

export interface RadioAudioTelemetry {
  active: boolean;
  level: number;
  bass: number;
  mid: number;
  treble: number;
  beat: boolean;
  snare: boolean;
  bands: number[];
}

export interface AddStationInput {
  name: string;
  streamUrl: string;
  genre?: string;
  artworkUrl?: string;
}

export interface RadioPlayerController {
  stations: RadioStation[];
  activeStation: RadioStation;
  status: RadioPlaybackStatus;
  errorMessage: string | null;
  volume: number;
  muted: boolean;
  systemSoundEnabled: boolean;
  elapsedSec: number;
  getAudioTelemetry: () => RadioAudioTelemetry;
  playStation: (stationId?: string) => void;
  stop: () => void;
  togglePlayPause: () => void;
  selectStation: (stationId: string, autoplay?: boolean) => void;
  nextStation: () => void;
  prevStation: () => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  addCustomStation: (input: AddStationInput) => { ok: boolean; error?: string; station?: RadioStation };
  removeCustomStation: (stationId: string) => void;
}

const CUSTOM_ACCENTS = ['#0B6AA2', '#059669', '#7C3AED', '#D97706', '#0891B2', '#E11D48'];

const EMPTY_BANDS: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

const IDLE_TELEMETRY: RadioAudioTelemetry = {
  active: false,
  level: 0,
  bass: 0,
  mid: 0,
  treble: 0,
  beat: false,
  snare: false,
  bands: EMPTY_BANDS,
};

export function useRadioPlayer(
  systemSoundEnabled: boolean,
  onNotify?: (msg: string) => void,
  masterVolume = 1
): RadioPlayerController {
  const [customStations, setCustomStations] = useState<RadioStation[]>(() =>
    loadCustomRadioStations()
  );
  const initialPrefs = useMemo(() => loadRadioPrefs(), []);
  const [activeStationId, setActiveStationId] = useState<string>(initialPrefs.activeStationId);
  const [volume, setVolumeState] = useState<number>(initialPrefs.volume);
  const [muted, setMuted] = useState<boolean>(initialPrefs.muted);
  const [status, setStatus] = useState<RadioPlaybackStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState<number>(0);

  const stations = useMemo(
    () => [...BUILTIN_RADIO_STATIONS, ...customStations],
    [customStations]
  );

  const activeStation = useMemo(
    () => stations.find((s) => s.id === activeStationId) ?? stations[0],
    [stations, activeStationId]
  );

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioModeRef = useRef<'cors' | 'plain'>('cors');
  const cleanupAudioListenersRef = useRef<(() => void) | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const mediaSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const freqBufferRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const bassAvgRef = useRef<number>(0);
  const prevBassRef = useRef<number>(0);
  const snareAvgRef = useRef<number>(0);
  const prevSnareRef = useRef<number>(0);
  const peakEnvRef = useRef<number>(0.42);
  const lastBeatMsRef = useRef<number>(0);
  const lastSnareMsRef = useRef<number>(0);
  const lastTelemetryMsRef = useRef<number>(0);
  const cachedTelemetryRef = useRef<RadioAudioTelemetry>(IDLE_TELEMETRY);
  const cachedTelemetryTimeRef = useRef<number>(-1);

  const stationsRef = useRef<RadioStation[]>(stations);
  stationsRef.current = stations;
  const activeStationRef = useRef<RadioStation>(activeStation);
  activeStationRef.current = activeStation;
  const statusRef = useRef<RadioPlaybackStatus>(status);
  statusRef.current = status;
  const volumeRef = useRef<number>(volume);
  volumeRef.current = volume;
  const masterVolumeRef = useRef<number>(masterVolume);
  masterVolumeRef.current = masterVolume;
  const mutedRef = useRef<boolean>(muted);
  mutedRef.current = muted;
  const systemSoundEnabledRef = useRef<boolean>(systemSoundEnabled);
  systemSoundEnabledRef.current = systemSoundEnabled;
  const intentionalStopRef = useRef<boolean>(false);
  const corsRetryAttemptedRef = useRef<boolean>(false);

  // Persist user prefs
  useEffect(() => {
    saveRadioPrefs({
      activeStationId: activeStation.id,
      volume,
      muted,
    });
  }, [activeStation.id, volume, muted]);

  // Persist custom stations
  useEffect(() => {
    saveCustomRadioStations(customStations);
  }, [customStations]);

  const disconnectAnalyzerNodes = useCallback(() => {
    try {
      mediaSourceRef.current?.disconnect();
    } catch {
      // ignore disconnect errors
    }
    try {
      analyserRef.current?.disconnect();
    } catch {
      // ignore disconnect errors
    }
    try {
      gainNodeRef.current?.disconnect();
    } catch {
      // ignore disconnect errors
    }
    mediaSourceRef.current = null;
    analyserRef.current = null;
    gainNodeRef.current = null;
    freqBufferRef.current = null;
    cachedTelemetryRef.current = IDLE_TELEMETRY;
    cachedTelemetryTimeRef.current = -1;
  }, []);

  const ensureAudioAnalyzer = useCallback((audio: HTMLAudioElement) => {
    if (audioModeRef.current !== 'cors') return;
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;

    if (!analyserRef.current) {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.72;
      analyser.minDecibels = -76;
      analyser.maxDecibels = -12;
      analyserRef.current = analyser;
      freqBufferRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    }

    if (!gainNodeRef.current) {
      const gain = ctx.createGain();
      const isMuted =
        mutedRef.current || !systemSoundEnabledRef.current || masterVolumeRef.current <= 0;
      const targetVol = Math.max(0, Math.min(1, volumeRef.current * masterVolumeRef.current));
      gain.gain.value = isMuted ? 0 : targetVol;
      gainNodeRef.current = gain;
    }

    if (!mediaSourceRef.current) {
      const source = ctx.createMediaElementSource(audio);
      source.connect(analyserRef.current);
      analyserRef.current.connect(gainNodeRef.current);
      gainNodeRef.current.connect(ctx.destination);
      mediaSourceRef.current = source;
    }

    // Keep element unattenuated so FFT sees full-scale unquantized audio while GainNode controls output level
    audio.volume = 1;
    audio.muted = false;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }, []);

  const mountAudioElement = useCallback(
    (mode: 'cors' | 'plain'): HTMLAudioElement => {
      if (cleanupAudioListenersRef.current) {
        cleanupAudioListenersRef.current();
        cleanupAudioListenersRef.current = null;
      }
      disconnectAnalyzerNodes();

      const audio = new Audio();
      audio.preload = 'none';
      if (mode === 'cors') {
        audio.crossOrigin = 'anonymous';
        // Analyser + GainNode handle user volume in CORS mode once attached
        audio.volume = 1;
        audio.muted = false;
      } else {
        audio.volume = Math.max(0, Math.min(1, volumeRef.current * masterVolumeRef.current));
        audio.muted =
          mutedRef.current || !systemSoundEnabledRef.current || masterVolumeRef.current <= 0;
      }

      audioModeRef.current = mode;
      audioRef.current = audio;

      const handleLoadStart = () => {
        if (intentionalStopRef.current) return;
        setStatus('connecting');
        setErrorMessage(null);
      };

      const handleWaiting = () => {
        if (intentionalStopRef.current) return;
        setStatus('connecting');
      };

      const handlePlaying = () => {
        if (intentionalStopRef.current) {
          audio.pause();
          return;
        }
        setStatus('playing');
        setErrorMessage(null);
        if (audioModeRef.current === 'cors') {
          try {
            ensureAudioAnalyzer(audio);
          } catch {
            // ignore Web Audio routing errors
          }
        }
      };

      const handlePause = () => {
        if (intentionalStopRef.current) {
          setStatus('paused');
        } else {
          setStatus((prev) => (prev === 'error' ? 'error' : 'paused'));
        }
      };

      const handleError = () => {
        if (intentionalStopRef.current) return;
        const current = activeStationRef.current;

        // If a custom stream server lacks CORS headers, seamlessly fall back to plain non-CORS playback
        if (audioModeRef.current === 'cors' && !corsRetryAttemptedRef.current && current) {
          corsRetryAttemptedRef.current = true;
          const plainAudio = mountAudioElement('plain');
          intentionalStopRef.current = false;
          setStatus('connecting');
          setErrorMessage(null);
          plainAudio.src = current.streamUrl;
          plainAudio.load();
          plainAudio.play().catch(() => {});
          return;
        }

        setStatus('error');
        const isHttpOnHttps =
          window.location.protocol === 'https:' && current.streamUrl.startsWith('http://');
        setErrorMessage(
          isHttpOnHttps
            ? 'Stream uses HTTP on an HTTPS page — use an https:// stream URL.'
            : `Could not connect to ${current.name}. Stream may be offline or blocked.`
        );
      };

      audio.addEventListener('loadstart', handleLoadStart);
      audio.addEventListener('waiting', handleWaiting);
      audio.addEventListener('playing', handlePlaying);
      audio.addEventListener('pause', handlePause);
      audio.addEventListener('error', handleError);

      cleanupAudioListenersRef.current = () => {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        audio.removeEventListener('loadstart', handleLoadStart);
        audio.removeEventListener('waiting', handleWaiting);
        audio.removeEventListener('playing', handlePlaying);
        audio.removeEventListener('pause', handlePause);
        audio.removeEventListener('error', handleError);
      };

      return audio;
    },
    [disconnectAnalyzerNodes, ensureAudioAnalyzer]
  );

  // Create persistent background HTMLAudioElement (CORS-enabled for Radio PARALAX FFT visualizer with automatic plain fallback)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    mountAudioElement('cors');

    return () => {
      intentionalStopRef.current = true;
      if (cleanupAudioListenersRef.current) {
        cleanupAudioListenersRef.current();
        cleanupAudioListenersRef.current = null;
      }
      disconnectAnalyzerNodes();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
      audioCtxRef.current = null;
      audioRef.current = null;
    };
  }, [mountAudioElement, disconnectAnalyzerNodes]);

  // Keep volume & system mute synchronized live
  useEffect(() => {
    const audio = audioRef.current;
    const gainNode = gainNodeRef.current;
    const targetVol = Math.max(0, Math.min(1, volume * masterVolume));
    const isMuted = muted || !systemSoundEnabled || masterVolume <= 0;

    if (gainNode && audioModeRef.current === 'cors' && mediaSourceRef.current) {
      const ctx = audioCtxRef.current;
      const nextGain = isMuted ? 0 : targetVol;
      if (ctx) {
        gainNode.gain.setTargetAtTime(nextGain, ctx.currentTime, 0.015);
      } else {
        gainNode.gain.value = nextGain;
      }
      if (audio) {
        audio.volume = 1;
        audio.muted = false;
      }
    } else if (audio) {
      audio.volume = targetVol;
      audio.muted = isMuted;
    }
  }, [volume, muted, systemSoundEnabled, masterVolume]);

  // Live listening elapsed timer while playing
  useEffect(() => {
    if (status !== 'playing') return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  const getAudioTelemetry = useCallback((): RadioAudioTelemetry => {
    const effectiveVol = volumeRef.current * masterVolumeRef.current;
    if (
      statusRef.current !== 'playing' ||
      mutedRef.current ||
      !systemSoundEnabledRef.current ||
      effectiveVol <= 0.01 ||
      audioModeRef.current !== 'cors'
    ) {
      cachedTelemetryRef.current = IDLE_TELEMETRY;
      cachedTelemetryTimeRef.current = -1;
      return IDLE_TELEMETRY;
    }

    const now = performance.now();
    // Share identical per-frame analysis across all canvases (wallpaper, color orbs, taskbar VFD EQ)
    if (
      cachedTelemetryTimeRef.current >= 0 &&
      now - cachedTelemetryTimeRef.current < 15
    ) {
      return cachedTelemetryRef.current;
    }

    const analyser = analyserRef.current;
    const buf = freqBufferRef.current;
    if (!analyser || !buf) {
      return IDLE_TELEMETRY;
    }

    analyser.getByteFrequencyData(buf);

    let nonZero = 0;
    for (let i = 1; i < 200; i++) {
      nonZero += buf[i];
    }
    if (nonZero === 0) {
      cachedTelemetryRef.current = IDLE_TELEMETRY;
      cachedTelemetryTimeRef.current = now;
      return IDLE_TELEMETRY;
    }

    // FFT 1024 @ 44.1-48 kHz -> ~43-47 Hz per bin (skip bin 0 DC offset)
    // Bass: ~43-215 Hz (bins 1..4)
    const rawBass =
      (buf[1] * 1.15 + buf[2] * 1.2 + buf[3] * 1.0 + buf[4] * 0.75) / (4.1 * 255);

    // Mid: ~215-2100 Hz (bins 5..46)
    let midSum = 0;
    for (let i = 5; i <= 46; i++) midSum += buf[i];
    const rawMid = midSum / (42 * 255);

    // Treble: ~2100-9500 Hz (bins 47..200)
    let trebleSum = 0;
    for (let i = 47; i <= 200; i++) trebleSum += buf[i];
    const rawTreble = trebleSum / (154 * 255);

    // Time-normalized bounded AGC so quiet sections stay calm and loud tracks don't clip
    const dtMs =
      lastTelemetryMsRef.current > 0
        ? Math.min(120, Math.max(8, now - lastTelemetryMsRef.current))
        : 33;
    lastTelemetryMsRef.current = now;

    const framePeak = Math.max(rawBass, rawMid * 1.25, rawTreble * 1.55);
    if (framePeak > peakEnvRef.current) {
      peakEnvRef.current = peakEnvRef.current * 0.65 + framePeak * 0.35;
    } else {
      const decay = Math.pow(0.996, dtMs / 16.67);
      peakEnvRef.current = Math.max(0.42, peakEnvRef.current * decay);
    }
    const agc = Math.min(2.2, 1 / Math.max(0.42, peakEnvRef.current));

    const shapeEnergy = (raw: number, gain: number) => {
      const gated = Math.max(0, raw * gain * agc - 0.055) / 0.945;
      return Math.min(1, Math.pow(Math.min(1, gated), 1.22));
    };

    const bass = shapeEnergy(rawBass, 1.0);
    const mid = shapeEnergy(rawMid, 1.32);
    const treble = shapeEnergy(rawTreble, 1.72);
    const level = Math.min(1, bass * 0.44 + mid * 0.36 + treble * 0.2);

    // 16 logarithmically-spaced spectrum bands across ~43 Hz .. 9.5 kHz (0..1)
    const bands = new Array<number>(16);
    const binRanges = [
      [1, 2], [2, 3], [3, 5], [5, 7],
      [7, 10], [10, 14], [14, 19], [19, 25],
      [25, 33], [33, 43], [43, 56], [56, 72],
      [72, 92], [92, 118], [118, 154], [154, 200],
    ];
    for (let b = 0; b < 16; b++) {
      const [start, end] = binRanges[b];
      let sum = 0;
      for (let i = start; i < end; i++) sum += buf[i];
      const avg = sum / Math.max(1, (end - start) * 255);
      const bandBoost = 1 + b * 0.055;
      const gated = Math.max(0, avg * bandBoost * agc - 0.05) / 0.95;
      bands[b] = Math.min(1, Math.pow(Math.min(1, gated), 1.15));
    }

    const avgSmooth = Math.pow(0.88, dtMs / 16.67);
    bassAvgRef.current = bassAvgRef.current * avgSmooth + bass * (1 - avgSmooth);
    const bassJump = bass - prevBassRef.current;
    prevBassRef.current = bass;

    let beat = false;
    if (
      now - lastBeatMsRef.current > 195 &&
      ((bass > bassAvgRef.current * 1.22 && bass > 0.24) || (bassJump > 0.17 && bass > 0.3))
    ) {
      beat = true;
      lastBeatMsRef.current = now;
    }

    const snareEnergy = mid * 0.56 + treble * 0.44;
    snareAvgRef.current = snareAvgRef.current * avgSmooth + snareEnergy * (1 - avgSmooth);
    const snareJump = snareEnergy - prevSnareRef.current;
    prevSnareRef.current = snareEnergy;

    let snare = false;
    if (
      now - lastSnareMsRef.current > 165 &&
      ((snareEnergy > snareAvgRef.current * 1.24 && snareEnergy > 0.22) ||
        (snareJump > 0.16 && snareEnergy > 0.27))
    ) {
      snare = true;
      lastSnareMsRef.current = now;
    }

    const snapshot: RadioAudioTelemetry = {
      active: true,
      level,
      bass,
      mid,
      treble,
      beat,
      snare,
      bands,
    };
    cachedTelemetryRef.current = snapshot;
    cachedTelemetryTimeRef.current = now;
    return snapshot;
  }, []);

  const stop = useCallback(() => {
    const audio = audioRef.current;
    intentionalStopRef.current = true;
    corsRetryAttemptedRef.current = false;
    cachedTelemetryRef.current = IDLE_TELEMETRY;
    cachedTelemetryTimeRef.current = -1;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    setStatus('paused');
    setErrorMessage(null);
  }, []);

  const playStation = useCallback(
    (stationId?: string) => {
      const target =
        (stationId ? stationsRef.current.find((s) => s.id === stationId) : null) ??
        activeStationRef.current;
      if (!target) return;

      const changedStation = target.id !== activeStationRef.current.id;
      setActiveStationId(target.id);
      if (changedStation) {
        setElapsedSec(0);
      }

      corsRetryAttemptedRef.current = false;
      const audio =
        audioModeRef.current === 'cors' && audioRef.current
          ? audioRef.current
          : mountAudioElement('cors');

      try {
        ensureAudioAnalyzer(audio);
      } catch {
        // ignore analyzer setup errors; playback continues
      }

      intentionalStopRef.current = false;
      setErrorMessage(null);
      setStatus('connecting');

      // Reset stream so live Shoutcast/Icecast buffers always jump to the live broadcast edge
      audio.pause();
      audio.src = target.streamUrl;
      audio.load();

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err: unknown) => {
          if (intentionalStopRef.current) return;
          const errName = err instanceof Error ? err.name : '';
          if (errName === 'AbortError') return;
          setStatus('error');
          setErrorMessage(
            errName === 'NotAllowedError'
              ? 'Browser blocked playback — click Play once more to start audio.'
              : `Stream "${target.name}" could not be started.`
          );
        });
      }
    },
    [mountAudioElement, ensureAudioAnalyzer]
  );

  const togglePlayPause = useCallback(() => {
    if (statusRef.current === 'playing' || statusRef.current === 'connecting') {
      stop();
    } else {
      playStation(activeStationRef.current.id);
    }
  }, [stop, playStation]);

  const selectStation = useCallback(
    (stationId: string, autoplay = true) => {
      const found = stationsRef.current.find((s) => s.id === stationId);
      if (!found) return;
      if (autoplay) {
        playStation(found.id);
      } else {
        setActiveStationId(found.id);
        setElapsedSec(0);
        setErrorMessage(null);
      }
    },
    [playStation]
  );

  const nextStation = useCallback(() => {
    const list = stationsRef.current;
    if (list.length <= 1) return;
    const idx = list.findIndex((s) => s.id === activeStationRef.current.id);
    const next = list[(idx + 1) % list.length];
    const shouldPlay = status === 'playing' || status === 'connecting';
    selectStation(next.id, shouldPlay);
  }, [status, selectStation]);

  const prevStation = useCallback(() => {
    const list = stationsRef.current;
    if (list.length <= 1) return;
    const idx = list.findIndex((s) => s.id === activeStationRef.current.id);
    const prev = list[(idx - 1 + list.length) % list.length];
    const shouldPlay = status === 'playing' || status === 'connecting';
    selectStation(prev.id, shouldPlay);
  }, [status, selectStation]);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setVolumeState(clamped);
    if (clamped > 0 && muted) {
      setMuted(false);
    }
  }, [muted]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => !prev);
  }, []);

  const addCustomStation = useCallback(
    (input: AddStationInput): { ok: boolean; error?: string; station?: RadioStation } => {
      const cleanName = input.name.trim().slice(0, 48);
      const cleanUrl = input.streamUrl.trim();
      if (!cleanName) {
        return { ok: false, error: 'Please enter a station name.' };
      }
      if (!isValidRadioStreamUrl(cleanUrl)) {
        return { ok: false, error: 'Please enter a valid http:// or https:// stream URL.' };
      }
      if (customStations.length >= 24) {
        return { ok: false, error: 'Maximum of 24 custom stations reached.' };
      }

      const host = new URL(cleanUrl).hostname;
      const newStation: RadioStation = {
        id: `custom-radio-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        name: cleanName,
        streamUrl: cleanUrl,
        genre: input.genre?.trim().slice(0, 40) || 'Custom Stream',
        subtitle: host,
        artworkUrl: input.artworkUrl,
        accentColor: CUSTOM_ACCENTS[customStations.length % CUSTOM_ACCENTS.length],
        bandLabel: 'WEB',
        isCustom: true,
      };

      setCustomStations((prev) => [...prev, newStation]);
      onNotify?.(`Added radio station "${cleanName}".`);
      return { ok: true, station: newStation };
    },
    [customStations.length, onNotify]
  );

  const removeCustomStation = useCallback(
    (stationId: string) => {
      const target = customStations.find((s) => s.id === stationId);
      if (!target) return;
      if (activeStationRef.current.id === stationId) {
        stop();
        setActiveStationId(BUILTIN_RADIO_STATIONS[0].id);
        setElapsedSec(0);
      }
      setCustomStations((prev) => prev.filter((s) => s.id !== stationId));
      onNotify?.(`Removed station "${target.name}".`);
    },
    [customStations, stop, onNotify]
  );

  return {
    stations,
    activeStation,
    status,
    errorMessage,
    volume,
    muted,
    systemSoundEnabled,
    elapsedSec,
    getAudioTelemetry,
    playStation,
    stop,
    togglePlayPause,
    selectStation,
    nextStation,
    prevStation,
    setVolume,
    toggleMute,
    addCustomStation,
    removeCustomStation,
  };
}
