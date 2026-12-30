import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  CircleDot,
  ClipboardCopy,
  ClipboardPaste,
  Disc3,
  Download,
  Eraser,
  FilePlus2,
  FolderOpen,
  ListOrdered,
  Play,
  Plus,
  Repeat,
  Save,
  SlidersHorizontal,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_CHANNEL_PANNING,
  PATTERN_ROWS,
  TRACKER_CHANNELS,
  createEmptyCell,
  createEmptyPattern,
  createEmptySample,
  createEmptySong,
  formatEffect,
  formatNote,
  formatSampleHex,
  noteIndexToPeriod,
  type TrackerNoteCell,
  type TrackerPattern,
  type TrackerSample,
  type TrackerSong,
} from '../../../lib/tracker/types';
import { decodeAudioBufferSafe, type DecodedSampleResult } from '../../../lib/tracker/audioDecoder';
import { exportMODFile, parseMODFile, triggerBinaryDownload } from '../../../lib/tracker/modCodec';
import {
  arrayBufferToModDataUrl,
  isModMusicAsset,
  modDataUrlToArrayBuffer,
} from '../../../lib/tracker/modAssetUtils';
import { MAX_MOD_DATA_URL_LEN } from '../../../lib/sfxSynth';
import { SYSTEM_ASSETS_MUSIC_ID } from '../../../lib/systemAssets';
import type { DesktopFolder, LibraryAsset, ProjectAsset } from '../../../types/craft';
import { proTrackerEngine, type PlaybackPositionSnapshot } from '../../../lib/tracker/proTrackerEngine';
import { SampleInspector } from './SampleInspector';
import { StDiskBrowser } from './StDiskBrowser';
import { Quadrascope } from './Quadrascope';
import { ProTrackerVuOverlay } from './ProTrackerVuOverlay';
import { CassetteDeck } from './CassetteDeck';
import { PulsarLogo } from '../../os/PulsarLogo';

// Classic ProTracker physical key code -> semitone offset from active octave
// Using e.code (physical key positions) keeps Z-M / Q-I strictly ascending on QWERTZ, QWERTY & AZERTY.
const KEY_CODE_TO_SEMITONE: Record<string, number> = {
  // Lower octave (physical bottom row, C..B)
  KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6, KeyB: 7, KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11,
  // Upper octave (physical top row, C..C)
  KeyQ: 12, Digit2: 13, KeyW: 14, Digit3: 15, KeyE: 16, KeyR: 17, Digit5: 18, KeyT: 19, Digit6: 20, KeyY: 21, Digit7: 22, KeyU: 23, KeyI: 24,
};

function normalizeModAssetKey(name: string): string {
  return name.trim().replace(/\.mod$/i, '').toLowerCase();
}

type DeckView = 'main' | 'diskop' | 'modbrowser' | 'posed' | 'stdisks' | 'sampler';

const PT_BEVEL_PANEL = {
  backgroundColor: 'var(--craft-surface)',
  borderColor: 'var(--craft-ink-border)',
  boxShadow: 'inset 2px 2px 0 var(--craft-bevel-hi), inset -2px -2px 0 var(--craft-bevel-lo)',
};

const PT_BEVEL_BTN =
  'border border-[var(--craft-ink-border)] bg-[var(--craft-elevated)] text-[var(--craft-text)] font-pixel text-[9.5px] font-bold tracking-wide shadow-[inset_1.5px_1.5px_0_var(--craft-bevel-hi),inset_-1.5px_-1.5px_0_var(--craft-bevel-lo)] active:shadow-[inset_1.5px_1.5px_0_var(--craft-bevel-lo),inset_-1.5px_-1.5px_0_var(--craft-bevel-hi)] hover:bg-[var(--craft-bevel-hi)] cursor-pointer whitespace-nowrap select-none flex items-center justify-center transition-colors';

const PT_BEVEL_BTN_ACTIVE =
  'border border-[var(--craft-ink-border)] bg-[var(--craft-accent)] text-white font-pixel text-[9.5px] font-bold tracking-wide shadow-[inset_1.5px_1.5px_0_rgba(255,255,255,0.34),inset_-1.5px_-1.5px_0_rgba(0,0,0,0.34)] cursor-pointer whitespace-nowrap select-none flex items-center justify-center transition-colors';

const PT_BEVEL_BTN_REC =
  'border border-[var(--craft-ink-border)] bg-[var(--craft-danger)] text-white font-pixel text-[9.5px] font-bold tracking-wide shadow-[inset_1.5px_1.5px_0_rgba(255,255,255,0.34),inset_-1.5px_-1.5px_0_rgba(0,0,0,0.34)] cursor-pointer whitespace-nowrap select-none flex items-center justify-center transition-colors';

const PT_LED_WELL =
  'border border-[var(--craft-ink-border)] bg-[var(--craft-bay-screen-bg)] text-[var(--craft-bay-screen-text)] font-tracker-mono text-[11px] font-bold tabular-nums shadow-[inset_1px_1px_0_rgba(0,0,0,0.75)]';

const PT_MINI_STEP =
  'h-full w-4 border-l border-[var(--craft-ink-border)] bg-[var(--craft-elevated)] font-tracker-mono text-[11px] leading-none font-bold text-[var(--craft-text)] shadow-[inset_1px_1px_0_var(--craft-bevel-hi),inset_-1px_-1px_0_var(--craft-bevel-lo)] active:shadow-[inset_1px_1px_0_var(--craft-bevel-lo)] hover:bg-[var(--craft-bevel-hi)] cursor-pointer flex items-center justify-center select-none';

function formatHex4(n: number): string {
  return Math.max(0, Math.min(0xffff, Math.round(n))).toString(16).toUpperCase().padStart(4, '0');
}

function formatClock(sec: number): string {
  const s = Math.floor(Math.max(0, sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

interface PtReadoutRowProps {
  label: string;
  value: string;
  onDec?: () => void;
  onInc?: () => void;
  valueColor?: string;
}

const PtReadoutRow = memo(function PtReadoutRow({
  label,
  value,
  onDec,
  onInc,
  valueColor,
}: PtReadoutRowProps) {
  return (
    <div className="flex h-[20px] items-stretch border border-[var(--craft-ink-border)] bg-[var(--craft-topbar)]">
      <span className="flex w-[76px] shrink-0 items-center px-1.5 font-pixel text-[8.5px] font-bold tracking-tight whitespace-nowrap text-[var(--craft-text)]">
        {label}
      </span>
      <span
        style={valueColor ? { color: valueColor } : undefined}
        className={`${PT_LED_WELL} flex flex-1 items-center justify-end px-1 tracking-wider`}
      >
        {value}
      </span>
      {onDec && onInc ? (
        <div className="flex shrink-0">
          <button
            type="button"
            onClick={onDec}
            className={PT_MINI_STEP}
            title={`Decrease ${label}`}
            aria-label={`Decrease ${label}`}
          >
            -
          </button>
          <button
            type="button"
            onClick={onInc}
            className={PT_MINI_STEP}
            title={`Increase ${label}`}
            aria-label={`Increase ${label}`}
          >
            +
          </button>
        </div>
      ) : (
        <div className="w-[32px] shrink-0 border-l border-[var(--craft-ink-border)] bg-[var(--craft-inset-bg)]" />
      )}
    </div>
  );
});

interface ProTrackerRowProps {
  rIdx: number;
  cells: TrackerNoteCell[] | null;
  isCenter: boolean;
  activeCh: number;
  muted: boolean[];
  rowHeight: number;
  onSelectRow: (rIdx: number) => void;
  onSelectCell: (rIdx: number, chIdx: number) => void;
}

const ProTrackerRow = memo(function ProTrackerRow({
  rIdx,
  cells,
  isCenter,
  activeCh,
  muted,
  rowHeight,
  onSelectRow,
  onSelectCell,
}: ProTrackerRowProps) {
  const valid = rIdx >= 0 && rIdx < PATTERN_ROWS && cells !== null;
  const isBeat = valid && rIdx % 4 === 0;

  return (
    <div
      style={{
        height: rowHeight,
        ...(isCenter
          ? {
              backgroundColor: 'var(--craft-elevated)',
              borderTop: '2px solid var(--craft-bevel-hi)',
              borderBottom: '2px solid var(--craft-bevel-lo)',
              boxShadow: 'inset 0 1px 0 var(--craft-bevel-hi)',
            }
          : undefined),
      }}
      className={`grid shrink-0 grid-cols-[36px_repeat(4,minmax(0,1fr))] items-center gap-1 px-1 font-tracker-mono ${
        isCenter ? 'relative z-10 text-[13px] font-bold' : 'text-[12px]'
      }`}
    >
      {/* Row number */}
      <button
        type="button"
        disabled={!valid}
        onClick={() => valid && onSelectRow(rIdx)}
        style={
          valid && !isCenter
            ? {
                color: isBeat
                  ? 'var(--craft-bay-screen-trace)'
                  : 'color-mix(in srgb, var(--craft-bay-screen-text) 56%, transparent)',
              }
            : undefined
        }
        className={`flex h-full items-center justify-center tabular-nums leading-none ${
          !valid
            ? 'opacity-0 pointer-events-none'
            : isCenter
              ? 'font-bold text-[var(--craft-text)] cursor-pointer'
              : isBeat
                ? 'font-bold cursor-pointer hover:brightness-125'
                : 'cursor-pointer hover:brightness-150'
        }`}
      >
        {valid ? rIdx.toString().padStart(2, '0') : '00'}
      </button>

      {/* 4 Channel Columns */}
      {Array.from({ length: TRACKER_CHANNELS }, (_, chIdx) => {
        if (!valid || !cells) {
          return <div key={chIdx} className="h-full" />;
        }
        const cell = cells[chIdx];
        const isCursor = isCenter && chIdx === activeCh;
        const noteText = formatNote(cell.note);
        const sampText = formatSampleHex(cell.sample);
        const effText = formatEffect(cell.effect, cell.param);
        const hasNote = cell.note > 0;
        const hasSamp = cell.sample > 0;
        const hasEff = cell.effect !== 0 || cell.param !== 0;

        // Compact ProTracker style: e.g. "C-201A10" or "---00000"
        return (
          <button
            key={chIdx}
            type="button"
            onClick={() => onSelectCell(rIdx, chIdx)}
            style={
              isCenter
                ? {
                    backgroundColor: 'var(--craft-bay-screen-bg)',
                    borderColor: isCursor
                      ? 'var(--craft-danger)'
                      : 'var(--craft-ink-border)',
                  }
                : {
                    borderRightColor:
                      chIdx < TRACKER_CHANNELS - 1
                        ? 'color-mix(in srgb, var(--craft-bay-screen-grid) 18%, transparent)'
                        : 'transparent',
                  }
            }
            className={`relative flex h-full items-center justify-center gap-[3px] px-1 tracking-tight tabular-nums leading-none cursor-pointer ${
              isCenter
                ? isCursor
                  ? 'border-2'
                  : 'border'
                : 'border-r last:border-r-0 hover:bg-white/[0.04]'
            } ${muted[chIdx] ? 'opacity-35' : ''}`}
          >
            {/* Note */}
            <span
              style={{
                color: isCenter
                  ? hasNote
                    ? 'var(--craft-bay-screen-text)'
                    : 'color-mix(in srgb, var(--craft-bay-screen-text) 58%, transparent)'
                  : hasNote
                    ? 'var(--craft-bay-screen-text)'
                    : isBeat
                      ? 'color-mix(in srgb, var(--craft-bay-screen-text) 38%, transparent)'
                      : 'color-mix(in srgb, var(--craft-bay-screen-text) 24%, transparent)',
              }}
              className={`w-[3ch] text-center ${hasNote ? 'font-bold' : ''}`}
            >
              {noteText}
            </span>
            {/* Sample hex */}
            <span
              style={{
                color: isCenter
                  ? hasSamp
                    ? 'var(--craft-bay-screen-trace)'
                    : 'color-mix(in srgb, var(--craft-bay-screen-text) 48%, transparent)'
                  : hasSamp
                    ? 'var(--craft-bay-screen-grid)'
                    : isBeat
                      ? 'color-mix(in srgb, var(--craft-bay-screen-text) 34%, transparent)'
                      : 'color-mix(in srgb, var(--craft-bay-screen-text) 22%, transparent)',
              }}
              className="w-[2ch] text-center"
            >
              {sampText === '..' ? '00' : sampText}
            </span>
            {/* Effect hex */}
            <span
              style={{
                color: isCenter
                  ? hasEff
                    ? 'var(--craft-accent-bright)'
                    : 'color-mix(in srgb, var(--craft-bay-screen-text) 48%, transparent)'
                  : hasEff
                    ? 'var(--craft-bay-screen-trace)'
                    : isBeat
                      ? 'color-mix(in srgb, var(--craft-bay-screen-text) 34%, transparent)'
                      : 'color-mix(in srgb, var(--craft-bay-screen-text) 22%, transparent)',
              }}
              className="w-[3ch] text-center"
            >
              {effText === '...' ? '000' : effText}
            </span>
          </button>
        );
      })}
    </div>
  );
});

interface ProTrackerPanelProps {
  assetRequest?: { asset: ProjectAsset; nonce: number } | null;
  projectAssets?: ProjectAsset[];
  libraryAssets?: LibraryAsset[];
  folders?: DesktopFolder[];
  confirmAssetOverwrite?: boolean;
  onToggleConfirmAssetOverwrite?: () => void;
  onSaveAssetToLibrary?: (
    asset: Omit<ProjectAsset, 'id' | 'updatedAtMs'> & { id?: string; folderId?: string }
  ) => LibraryAsset | null;
  onNotify?: (msg: string) => void;
}

interface PendingOverwriteSave {
  existingAsset: LibraryAsset;
  modName: string;
  bpm: number;
  dataUrl: string;
}

export const ProTrackerPanel = memo(function ProTrackerPanel({
  assetRequest,
  projectAssets,
  libraryAssets,
  folders,
  confirmAssetOverwrite = true,
  onToggleConfirmAssetOverwrite,
  onSaveAssetToLibrary,
  onNotify,
}: ProTrackerPanelProps) {
  const [song, setSong] = useState<TrackerSong>(() => createEmptySong('PULSAR MOD'));
  const [activeOrderIdx, setActiveOrderIdx] = useState(0);
  const [activeRow, setActiveRow] = useState(0);
  const [activeCh, setActiveCh] = useState(0);
  const [activeSlot, setActiveSlot] = useState(1);
  const [editMode, setEditMode] = useState(false);
  const [patternLoop, setPatternLoop] = useState(false);
  const [octave, setOctave] = useState(1); // 0=C-1, 1=C-2, 2=C-3
  const [editStep, setEditStep] = useState(1);
  const [deckView, setDeckView] = useState<DeckView>('main');
  const [statusMsg, setStatusMsg] = useState('ALL RIGHT');
  const [muted, setMuted] = useState<boolean[]>([false, false, false, false]);
  const [solo, setSolo] = useState<boolean[]>([false, false, false, false]);
  const [clipboardPattern, setClipboardPattern] = useState<TrackerPattern | null>(null);
  const [pendingOverwrite, setPendingOverwrite] = useState<PendingOverwriteSave | null>(null);
  const [dontAskAgainChecked, setDontAskAgainChecked] = useState(false);
  const [clockText, setClockText] = useState('00:00');
  const [visibleRows, setVisibleRows] = useState(15);
  const [playSnap, setPlaySnap] = useState<PlaybackPositionSnapshot>(() =>
    proTrackerEngine.getSnapshot()
  );

  const modInputRef = useRef<HTMLInputElement | null>(null);
  const patternAreaRef = useRef<HTMLDivElement | null>(null);

  const activePatternIdx = song.order[activeOrderIdx] ?? 0;
  const activePattern = song.patterns[activePatternIdx] ?? song.patterns[0];
  const activeSample = song.samples[activeSlot - 1] ?? song.samples[0];

  const pushStatus = useCallback(
    (msg: string) => {
      setStatusMsg(msg.toUpperCase());
      onNotify?.(msg);
    },
    [onNotify]
  );

  useEffect(() => {
    proTrackerEngine.setSong(song);
  }, [song]);

  useEffect(() => {
    return proTrackerEngine.subscribePosition((snap) => {
      setPlaySnap(snap);
      if (snap.isPlaying) {
        setActiveOrderIdx(snap.orderPos);
        setActiveRow(snap.row);
      }
    });
  }, []);

  // Update elapsed playback clock only once every 250ms while playing
  useEffect(() => {
    if (!playSnap.isPlaying) return;
    const id = window.setInterval(() => {
      setClockText(formatClock(proTrackerEngine.getElapsedSeconds()));
    }, 250);
    return () => window.clearInterval(id);
  }, [playSnap.isPlaying]);

  useEffect(() => {
    return () => {
      proTrackerEngine.stop();
    };
  }, []);

  // Keep an odd number of rows matching the exact height of the pattern display
  const ROW_H = 20;
  const CENTER_ROW_H = 24;
  useEffect(() => {
    const el = patternAreaRef.current;
    if (!el) return;
    const measure = () => {
      const h = el.clientHeight;
      const sideSpace = Math.max(0, h - CENTER_ROW_H);
      const half = Math.max(3, Math.floor(sideSpace / (ROW_H * 2)));
      setVisibleRows(half * 2 + 1);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleSelectRow = useCallback((rIdx: number) => {
    setActiveRow(rIdx);
  }, []);

  const handleSelectCell = useCallback((rIdx: number, chIdx: number) => {
    setActiveRow(rIdx);
    setActiveCh(chIdx);
  }, []);

  const updatePatternCell = useCallback(
    (rowIdx: number, chIdx: number, patch: Partial<TrackerNoteCell>) => {
      setSong((prev) => {
        const patIdx = prev.order[activeOrderIdx] ?? 0;
        const patterns = prev.patterns.map((p, idx) => {
          if (idx !== patIdx) return p;
          const rows = p.rows.map((r, rI) => {
            if (rI !== rowIdx) return r;
            return r.map((c, cI) => (cI === chIdx ? { ...c, ...patch } : c));
          });
          return { rows };
        });
        return { ...prev, patterns };
      });
    },
    [activeOrderIdx]
  );

  // Classic ProTracker keyboard navigation & note entry
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (playSnap.isPlaying) {
          proTrackerEngine.stop();
          setStatusMsg('STOPPED');
        } else {
          proTrackerEngine.start(song, activeOrderIdx, activeRow);
          setStatusMsg('PLAYING');
        }
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveRow((r) => (r + 1) % PATTERN_ROWS);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveRow((r) => (r - 1 + PATTERN_ROWS) % PATTERN_ROWS);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveCh((c) => (c + 1) % TRACKER_CHANNELS);
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveCh((c) => (c - 1 + TRACKER_CHANNELS) % TRACKER_CHANNELS);
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (!editMode) return;
        e.preventDefault();
        updatePatternCell(activeRow, activeCh, createEmptyCell());
        setActiveRow((r) => (r + editStep) % PATTERN_ROWS);
        return;
      }

      if (e.code in KEY_CODE_TO_SEMITONE && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.repeat) return;
        e.preventDefault();
        const semi = KEY_CODE_TO_SEMITONE[e.code];
        const note = Math.max(1, Math.min(36, octave * 12 + 1 + semi));
        const sample = song.samples[activeSlot - 1];
        if (sample?.buffer) {
          proTrackerEngine.previewSample(sample, note, activeCh);
        }
        if (editMode) {
          const period = noteIndexToPeriod(note, sample?.finetune ?? 0);
          updatePatternCell(activeRow, activeCh, {
            note,
            period,
            sample: activeSlot,
          });
          setActiveRow((r) => (r + editStep) % PATTERN_ROWS);
        } else {
          setStatusMsg(sample?.buffer ? `AUDITION ${formatNote(note)}` : `NO SAMPLE #${formatSampleHex(activeSlot)}`);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editMode, octave, activeRow, activeCh, activeSlot, activeOrderIdx, editStep, song, playSnap.isPlaying, updatePatternCell]);

  const handlePlay = () => {
    proTrackerEngine.start(song, activeOrderIdx, activeRow);
    setStatusMsg('PLAYING SONG');
  };

  const handleStop = () => {
    proTrackerEngine.stop();
    setStatusMsg('ALL RIGHT');
  };

  const handleTogglePatLoop = () => {
    const next = !patternLoop;
    setPatternLoop(next);
    proTrackerEngine.setPatternLoop(next);
    setStatusMsg(next ? 'PATTERN LOOP ON' : 'SONG PLAY MODE');
  };

  const handleToggleLed = () => {
    const next = !playSnap.ledFilter;
    proTrackerEngine.setLedFilter(next);
    setPlaySnap((prev) => ({ ...prev, ledFilter: next }));
    setStatusMsg(next ? 'LED FILTER ON' : 'LED FILTER OFF');
  };

  const handleToggleMute = useCallback((ch: number) => {
    setMuted((prev) => {
      const next = prev.map((m, i) => (i === ch ? !m : m));
      proTrackerEngine.setChannelMute(ch, next[ch]);
      setStatusMsg(next[ch] ? `CH${ch + 1} MUTED` : `CH${ch + 1} ON`);
      return next;
    });
  }, []);

  const handleToggleSolo = useCallback((ch: number) => {
    setSolo((prev) => {
      const next = prev.map((s, i) => (i === ch ? !s : s));
      proTrackerEngine.setChannelSolo(ch, next[ch]);
      setStatusMsg(next[ch] ? `CH${ch + 1} SOLO` : 'ALL RIGHT');
      return next;
    });
  }, []);

  const handleLoadModFile = async (file: File) => {
    try {
      proTrackerEngine.stop();
      const buf = await file.arrayBuffer();
      const ctx = proTrackerEngine.ensureContext();
      const parsed = parseMODFile(ctx, buf);
      loadedModAssetIdRef.current = null;
      setSong(parsed);
      setActiveOrderIdx(0);
      setActiveRow(0);
      setActiveSlot(1);
      setClockText('00:00');
      setDeckView('main');
      window.dispatchEvent(new CustomEvent('pulsar:fdd-activity'));
      pushStatus(`Loaded MOD "${parsed.title}"`);
    } catch (err) {
      pushStatus(err instanceof Error ? err.message : 'Failed to parse .MOD file.');
    }
  };

  const handleExportMod = () => {
    try {
      const buf = exportMODFile(song);
      const cleanName = (song.title || 'pulsar_mod').replace(/[^a-zA-Z0-9_-]+/g, '_');
      triggerBinaryDownload(buf, `${cleanName}.mod`, 'audio/x-mod');
      window.dispatchEvent(new CustomEvent('pulsar:fdd-activity'));
      pushStatus(`Exported "${cleanName}.mod"`);
    } catch (err) {
      pushStatus(err instanceof Error ? err.message : 'Failed to export .MOD file.');
    }
  };

  const commitLibraryModSave = (
    modName: string,
    bpm: number,
    dataUrl: string,
    overwriteId?: string
  ) => {
    if (!onSaveAssetToLibrary) return;
    const saved = onSaveAssetToLibrary({
      ...(overwriteId ? { id: overwriteId } : {}),
      kind: 'music',
      name: modName,
      folderId: SYSTEM_ASSETS_MUSIC_ID,
      bpm,
      audioDataUrl: dataUrl,
    });
    if (saved) {
      window.dispatchEvent(new CustomEvent('pulsar:fdd-activity'));
      pushStatus(
        overwriteId
          ? `Overwrote "${saved.name}" in ASSETS / MUSIC`
          : `Saved "${saved.name}" to ASSETS / MUSIC`
      );
    }
  };

  const handleSaveModToAssets = () => {
    if (!onSaveAssetToLibrary) {
      pushStatus('Explorer Asset Library unavailable.');
      return;
    }
    try {
      const buf = exportMODFile(song);
      const dataUrl = arrayBufferToModDataUrl(buf);
      if (dataUrl.length > MAX_MOD_DATA_URL_LEN) {
        const kb = Math.round(buf.byteLength / 1024);
        pushStatus(`.MOD too large for library asset (${kb} KB, max ~900 KB).`);
        return;
      }
      const rawTitle = (song.title || 'Untitled').trim().slice(0, 28) || 'Untitled';
      const modName = /\.mod$/i.test(rawTitle) ? rawTitle : `${rawTitle}.MOD`;
      const bpm = Math.max(40, Math.min(260, song.bpm || 125));
      const needle = normalizeModAssetKey(modName);
      const existing = (libraryAssets ?? []).find(
        (a) =>
          isModMusicAsset(a) &&
          a.folderId === SYSTEM_ASSETS_MUSIC_ID &&
          normalizeModAssetKey(a.name) === needle
      );

      if (existing && confirmAssetOverwrite) {
        setDontAskAgainChecked(false);
        setPendingOverwrite({ existingAsset: existing, modName: existing.name, bpm, dataUrl });
        return;
      }

      commitLibraryModSave(existing ? existing.name : modName, bpm, dataUrl, existing?.id);
    } catch (err) {
      pushStatus(err instanceof Error ? err.message : 'Failed to save .MOD to ASSETS / MUSIC.');
    }
  };

  const handleConfirmOverwrite = () => {
    if (!pendingOverwrite) return;
    if (dontAskAgainChecked && confirmAssetOverwrite && onToggleConfirmAssetOverwrite) {
      onToggleConfirmAssetOverwrite();
    }
    commitLibraryModSave(
      pendingOverwrite.modName,
      pendingOverwrite.bpm,
      pendingOverwrite.dataUrl,
      pendingOverwrite.existingAsset.id
    );
    setPendingOverwrite(null);
  };

  const handleSaveOverwriteAsCopy = () => {
    if (!pendingOverwrite) return;
    const base = pendingOverwrite.modName.replace(/\.mod$/i, '').trim();
    const existingKeys = new Set(
      (libraryAssets ?? [])
        .filter((a) => isModMusicAsset(a) && a.folderId === SYSTEM_ASSETS_MUSIC_ID)
        .map((a) => normalizeModAssetKey(a.name))
    );
    let n = 2;
    let candidate = `${base} ${n}.MOD`;
    while (existingKeys.has(normalizeModAssetKey(candidate)) && n < 99) {
      n += 1;
      candidate = `${base} ${n}.MOD`;
    }
    commitLibraryModSave(candidate, pendingOverwrite.bpm, pendingOverwrite.dataUrl);
    setPendingOverwrite(null);
  };

  const loadedModAssetIdRef = useRef<string | null>(null);
  const lastAssetReqNonceRef = useRef<number | null>(null);

  const loadModFromAsset = useCallback(
    (asset: ProjectAsset | LibraryAsset, sourceLabel = 'asset') => {
      if (!isModMusicAsset(asset) || !asset.audioDataUrl) return;
      const buf = modDataUrlToArrayBuffer(asset.audioDataUrl);
      if (!buf) {
        pushStatus(`Could not decode MOD ${sourceLabel} "${asset.name}".`);
        return;
      }
      try {
        proTrackerEngine.stop();
        const ctx = proTrackerEngine.ensureContext();
        const parsed = parseMODFile(ctx, buf);
        loadedModAssetIdRef.current = sourceLabel === 'project' ? asset.id : null;
        setSong(parsed);
        setActiveOrderIdx(0);
        setActiveRow(0);
        setActiveSlot(1);
        setClockText('00:00');
        setDeckView('main');
        window.dispatchEvent(new CustomEvent('pulsar:fdd-activity'));
        pushStatus(`Loaded "${asset.name}" (.MOD)`);
      } catch (err) {
        pushStatus(err instanceof Error ? err.message : 'Failed to load .MOD asset.');
      }
    },
    [pushStatus]
  );

  const internalModEntries = useMemo(() => {
    const folderNameById = new Map<string, string>();
    for (const f of folders ?? []) {
      folderNameById.set(f.id, f.name);
    }

    const entries: Array<{
      key: string;
      asset: ProjectAsset | LibraryAsset;
      source: 'project' | 'library';
      locationLabel: string;
      sizeKb: number;
      priority: number;
    }> = [];

    for (const asset of libraryAssets ?? []) {
      if (!isModMusicAsset(asset) || !asset.audioDataUrl) continue;
      const isMusicFolder = asset.folderId === SYSTEM_ASSETS_MUSIC_ID;
      const folderName = asset.folderId ? folderNameById.get(asset.folderId) : undefined;
      const b64Idx = asset.audioDataUrl.indexOf(',');
      const approxBytes = b64Idx >= 0 ? Math.floor(((asset.audioDataUrl.length - b64Idx - 1) * 3) / 4) : 0;
      entries.push({
        key: `lib-${asset.id}`,
        asset,
        source: 'library',
        locationLabel: folderName ?? 'LIBRARY',
        sizeKb: Math.max(1, Math.round(approxBytes / 1024)),
        priority: isMusicFolder ? 0 : 1,
      });
    }

    for (const asset of projectAssets ?? []) {
      if (!isModMusicAsset(asset) || !asset.audioDataUrl) continue;
      const b64Idx = asset.audioDataUrl.indexOf(',');
      const approxBytes = b64Idx >= 0 ? Math.floor(((asset.audioDataUrl.length - b64Idx - 1) * 3) / 4) : 0;
      entries.push({
        key: `proj-${asset.id}`,
        asset,
        source: 'project',
        locationLabel: 'PROJECT',
        sizeKb: Math.max(1, Math.round(approxBytes / 1024)),
        priority: 2,
      });
    }

    entries.sort(
      (a, b) =>
        a.priority - b.priority ||
        a.asset.name.localeCompare(b.asset.name, undefined, { sensitivity: 'base' })
    );
    return entries;
  }, [libraryAssets, projectAssets, folders]);

  useEffect(() => {
    if (!assetRequest || assetRequest.nonce === lastAssetReqNonceRef.current) return;
    lastAssetReqNonceRef.current = assetRequest.nonce;
    loadModFromAsset(assetRequest.asset, 'project');
  }, [assetRequest, loadModFromAsset]);

  const handleLoadStSample = useCallback(
    (diskId: string, fileName: string, decoded: DecodedSampleResult) => {
      const cleanLabel = fileName.replace(/\.(aiff|aif|wav|iff)$/i, '').slice(0, 22);
      setSong((prev) => {
        const samples = prev.samples.map((s) => {
          if (s.index !== activeSlot) return s;
          return {
            ...s,
            name: cleanLabel,
            length: decoded.pcm8.length,
            finetune: 0,
            volume: 64,
            loopStart: decoded.loopStart,
            loopLength: decoded.loopLength,
            loopEnabled: decoded.loopEnabled,
            panning: DEFAULT_CHANNEL_PANNING[(activeSlot - 1) % 4] ?? 0,
            isAmigaModSample: false,
            sourceDiskId: diskId,
            sourceFileName: fileName,
            pcm8: decoded.pcm8,
            buffer: decoded.buffer,
          };
        });
        return { ...prev, samples };
      });
      const hex = activeSlot.toString(16).toUpperCase().padStart(2, '0');
      pushStatus(`Loaded ${diskId}:${cleanLabel} -> #${hex}`);
    },
    [activeSlot, pushStatus]
  );

  const handleUploadSampleFile = useCallback(
    async (file: File) => {
      try {
        const buf = await file.arrayBuffer();
        const ctx = proTrackerEngine.ensureContext();
        const decoded = await decodeAudioBufferSafe(ctx, buf);
        handleLoadStSample('LOCAL', file.name, decoded);
      } catch (err) {
        pushStatus(err instanceof Error ? err.message : 'Could not decode audio file.');
      }
    },
    [handleLoadStSample, pushStatus]
  );

  const handleUpdateSample = useCallback(
    (slot: number, updater: (prev: TrackerSample) => TrackerSample) => {
      setSong((prev) => ({
        ...prev,
        samples: prev.samples.map((s) => (s.index === slot ? updater(s) : s)),
      }));
    },
    []
  );

  const handleClearSlot = useCallback((slot: number) => {
    setSong((prev) => ({
      ...prev,
      samples: prev.samples.map((s) => (s.index === slot ? createEmptySample(slot) : s)),
    }));
    setStatusMsg('SAMPLE CLEARED');
  }, []);

  const handleClearPattern = () => {
    setSong((prev) => {
      const patIdx = prev.order[activeOrderIdx] ?? 0;
      const patterns = prev.patterns.map((p, idx) =>
        idx === patIdx ? createEmptyPattern() : p
      );
      return { ...prev, patterns };
    });
    setStatusMsg('PATTERN CLEARED');
  };

  const handleNewSong = () => {
    proTrackerEngine.stop();
    loadedModAssetIdRef.current = null;
    setSong(createEmptySong('Untitled Module'));
    setActiveOrderIdx(0);
    setActiveRow(0);
    setClockText('00:00');
    setStatusMsg('NEW MODULE');
  };

  const handleCopyPattern = () => {
    setClipboardPattern({
      rows: activePattern.rows.map((r) => r.map((c) => ({ ...c }))),
    });
    setStatusMsg(`COPIED P${activePatternIdx.toString(16).toUpperCase().padStart(2, '0')}`);
  };

  const handlePastePattern = () => {
    if (!clipboardPattern) return;
    setSong((prev) => {
      const patIdx = prev.order[activeOrderIdx] ?? 0;
      const patterns = prev.patterns.map((p, idx) =>
        idx === patIdx
          ? { rows: clipboardPattern.rows.map((r) => r.map((c) => ({ ...c }))) }
          : p
      );
      return { ...prev, patterns };
    });
    setStatusMsg(`PASTED P${activePatternIdx.toString(16).toUpperCase().padStart(2, '0')}`);
  };

  const handleAddOrderStep = () => {
    setSong((prev) => {
      const nextPatIdx = prev.patterns.length;
      return {
        ...prev,
        patterns: [...prev.patterns, createEmptyPattern()],
        order: [...prev.order, nextPatIdx],
      };
    });
    setActiveOrderIdx(song.order.length);
  };

  const handleMoveOrder = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= song.order.length) return;
    setSong((prev) => {
      const order = [...prev.order];
      const tmp = order[idx];
      order[idx] = order[target];
      order[target] = tmp;
      return { ...prev, order };
    });
    if (activeOrderIdx === idx) setActiveOrderIdx(target);
  };

  const handleDeleteOrder = (idx: number) => {
    if (song.order.length <= 1) return;
    setSong((prev) => ({
      ...prev,
      order: prev.order.filter((_, i) => i !== idx),
    }));
    setActiveOrderIdx((cur) => Math.max(0, Math.min(song.order.length - 2, cur)));
  };

  const stepActivePattern = (delta: number) => {
    setSong((prev) => {
      const cur = prev.order[activeOrderIdx] ?? 0;
      const maxPat = Math.max(0, prev.patterns.length - 1);
      const nextPat = Math.max(0, Math.min(maxPat, cur + delta));
      if (nextPat === cur) return prev;
      const order = [...prev.order];
      order[activeOrderIdx] = nextPat;
      return { ...prev, order };
    });
  };

  const handlePatternWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const dir = e.deltaY > 0 ? 1 : -1;
    setActiveRow((r) => (r + dir + PATTERN_ROWS) % PATTERN_ROWS);
  };

  const halfWindow = Math.floor(visibleRows / 2);
  const windowIndices = Array.from({ length: visibleRows }, (_, i) => activeRow - halfWindow + i);
  const sampleDisplayName = activeSample.sourceDiskId
    ? `${activeSample.sourceDiskId}:${activeSample.name || 'EMPTY'}`
    : activeSample.name || '---';

  return (
    <div
      style={{
        backgroundColor: 'var(--craft-surface)',
        borderColor: 'var(--craft-ink-border)',
      }}
      className="flex h-full min-h-0 w-full flex-col overflow-hidden border-2 select-none"
    >
      {/* Hidden MOD file picker */}
      <input
        ref={modInputRef}
        type="file"
        accept=".mod,.MOD"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleLoadModFile(f);
          e.target.value = '';
        }}
      />

      {/* === 1. UPPER PROTRACKER HARDWARE DECK === */}
      <div
        style={PT_BEVEL_PANEL}
        className="grid shrink-0 grid-cols-1 gap-1.5 border-b-2 p-1.5 md:grid-cols-[184px_minmax(0,1fr)]"
      >
        {/* Left: Authentic ProTracker Numeric Readout Column */}
        <div className="flex flex-col gap-[2px]">
          <PtReadoutRow
            label="POS"
            value={formatHex4(activeOrderIdx)}
            onDec={() => setActiveOrderIdx((p) => Math.max(0, p - 1))}
            onInc={() => setActiveOrderIdx((p) => Math.min(song.order.length - 1, p + 1))}
          />
          <PtReadoutRow
            label="PATTERN"
            value={formatHex4(activePatternIdx)}
            onDec={() => stepActivePattern(-1)}
            onInc={() => stepActivePattern(1)}
          />
          <PtReadoutRow
            label="LENGTH"
            value={formatHex4(song.order.length)}
            onDec={() => handleDeleteOrder(song.order.length - 1)}
            onInc={handleAddOrderStep}
          />
          <PtReadoutRow
            label="FINETUNE"
            value={activeSample.finetune > 0 ? `+${activeSample.finetune}` : String(activeSample.finetune)}
            onDec={() =>
              handleUpdateSample(activeSlot, (s) => ({
                ...s,
                finetune: Math.max(-8, s.finetune - 1),
              }))
            }
            onInc={() =>
              handleUpdateSample(activeSlot, (s) => ({
                ...s,
                finetune: Math.min(7, s.finetune + 1),
              }))
            }
          />
          <PtReadoutRow
            label="SAMPLE"
            value={formatHex4(activeSlot)}
            valueColor="var(--craft-bay-screen-trace)"
            onDec={() => setActiveSlot((s) => (s <= 1 ? 31 : s - 1))}
            onInc={() => setActiveSlot((s) => (s >= 31 ? 1 : s + 1))}
          />
          <PtReadoutRow
            label="VOLUME"
            value={formatHex4(activeSample.volume)}
            onDec={() =>
              handleUpdateSample(activeSlot, (s) => ({
                ...s,
                volume: Math.max(0, s.volume - 1),
              }))
            }
            onInc={() =>
              handleUpdateSample(activeSlot, (s) => ({
                ...s,
                volume: Math.min(64, s.volume + 1),
              }))
            }
          />
          <PtReadoutRow label="SMPLEN" value={formatHex4(activeSample.length)} />
          <PtReadoutRow
            label="REPEAT"
            value={formatHex4(activeSample.loopEnabled ? activeSample.loopStart : 0)}
          />
          <PtReadoutRow
            label="REPLEN"
            value={formatHex4(activeSample.loopEnabled ? activeSample.loopLength : 2)}
          />
        </div>

        {/* Right: Compact Icon Keypad + Animated Cassette Deck / Speaker Bay + Quadrascope */}
        <div className="flex min-h-[196px] flex-col gap-1.5">
          <div className="flex shrink-0 items-stretch gap-1.5">
            {/* Compact Paint-style Beveled Icon Keypad (2 rows × 6 keys) */}
            <div className="grid shrink-0 grid-cols-6 gap-[3px]">
              <button
                type="button"
                onClick={handlePlay}
                className={`h-[28px] w-[28px] ${playSnap.isPlaying ? PT_BEVEL_BTN_ACTIVE : PT_BEVEL_BTN}`}
                title="Play module (Space)"
                aria-label="Play module"
                aria-pressed={playSnap.isPlaying}
              >
                <Play size={13} fill="currentColor" strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={handleStop}
                className={`h-[28px] w-[28px] ${PT_BEVEL_BTN}`}
                title="Stop playback"
                aria-label="Stop playback"
              >
                <Square size={11} fill="currentColor" strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={handleTogglePatLoop}
                className={`h-[28px] w-[28px] ${patternLoop ? PT_BEVEL_BTN_ACTIVE : PT_BEVEL_BTN}`}
                title={patternLoop ? 'Pattern loop ON (click for song loop)' : 'Loop active pattern'}
                aria-label="Loop active pattern"
                aria-pressed={patternLoop}
              >
                <Repeat size={13} strokeWidth={2.2} />
              </button>
              <button
                type="button"
                onClick={() => setEditMode((e) => !e)}
                className={`h-[28px] w-[28px] ${editMode ? PT_BEVEL_BTN_REC : PT_BEVEL_BTN}`}
                title={editMode ? 'Record ON — keys play & write notes (Z–M / Q–I)' : 'Record OFF — keys audition active sample (Z–M / Q–I)'}
                aria-label="Toggle record mode"
                aria-pressed={editMode}
              >
                <CircleDot size={13} strokeWidth={2.2} />
              </button>
              <button
                type="button"
                onClick={handleToggleLed}
                className={`relative h-[28px] w-[28px] ${playSnap.ledFilter ? PT_BEVEL_BTN_REC : PT_BEVEL_BTN}`}
                title={playSnap.ledFilter ? 'Amiga LED 3.2 kHz lowpass filter ON' : 'Amiga LED 3.2 kHz lowpass filter OFF'}
                aria-label="Toggle Amiga LED lowpass filter"
                aria-pressed={playSnap.ledFilter}
              >
                <SlidersHorizontal size={12} strokeWidth={2.2} />
                <span
                  aria-hidden="true"
                  className="absolute right-[3px] top-[3px] h-[4px] w-[4px] rounded-full"
                  style={{
                    backgroundColor: playSnap.ledFilter ? '#ffffff' : 'var(--craft-bevel-lo)',
                    boxShadow: playSnap.ledFilter ? '0 0 3px #fff' : 'none',
                  }}
                />
              </button>
              <button
                type="button"
                onClick={handleClearPattern}
                className={`h-[28px] w-[28px] ${PT_BEVEL_BTN}`}
                title="Clear current pattern"
                aria-label="Clear current pattern"
              >
                <Eraser size={13} strokeWidth={2.1} />
              </button>

              <button
                type="button"
                onClick={() => setDeckView((v) => (v === 'diskop' ? 'main' : 'diskop'))}
                className={`h-[28px] w-[28px] ${deckView === 'diskop' ? PT_BEVEL_BTN_ACTIVE : PT_BEVEL_BTN}`}
                title="Disk Op. — Load / Save .MOD (PULSAR) · Import / Export (DH0:)"
                aria-label="Disk operations"
                aria-pressed={deckView === 'diskop'}
              >
                <FolderOpen size={13} strokeWidth={2.1} />
              </button>
              <button
                type="button"
                onClick={() => setDeckView((v) => (v === 'posed' ? 'main' : 'posed'))}
                className={`h-[28px] w-[28px] ${deckView === 'posed' ? PT_BEVEL_BTN_ACTIVE : PT_BEVEL_BTN}`}
                title="Position Editor — Song pattern order list"
                aria-label="Position editor"
                aria-pressed={deckView === 'posed'}
              >
                <ListOrdered size={13} strokeWidth={2.2} />
              </button>
              <button
                type="button"
                onClick={() => setDeckView((v) => (v === 'stdisks' ? 'main' : 'stdisks'))}
                className={`h-[28px] w-[28px] ${deckView === 'stdisks' ? PT_BEVEL_BTN_ACTIVE : PT_BEVEL_BTN}`}
                title="ST-Disks — Browse 115 Amiga ST-XX sample disks"
                aria-label="Browse ST sample disks"
                aria-pressed={deckView === 'stdisks'}
              >
                <Disc3 size={13} strokeWidth={2.1} />
              </button>
              <button
                type="button"
                onClick={() => setDeckView((v) => (v === 'sampler' ? 'main' : 'sampler'))}
                className={`h-[28px] w-[28px] ${deckView === 'sampler' ? PT_BEVEL_BTN_ACTIVE : PT_BEVEL_BTN}`}
                title="Sampler — Waveform editor & 31 sample slots"
                aria-label="Sampler"
                aria-pressed={deckView === 'sampler'}
              >
                <Activity size={13} strokeWidth={2.2} />
              </button>
              <button
                type="button"
                onClick={handleSaveModToAssets}
                disabled={!onSaveAssetToLibrary}
                className={`h-[28px] w-[28px] ${PT_BEVEL_BTN} disabled:opacity-45`}
                title="Save .MOD to Explorer → SYSTEM / ASSETS / MUSIC"
                aria-label="Save MOD to Explorer Assets"
              >
                <Save size={14} strokeWidth={2.1} />
              </button>
              <button
                type="button"
                onClick={handleNewSong}
                className={`h-[28px] w-[28px] ${PT_BEVEL_BTN}`}
                title="New empty module"
                aria-label="New empty module"
              >
                <FilePlus2 size={13} strokeWidth={2.1} />
              </button>
            </div>

            {/* Retro PULSAR TRACKER Hardware Logo Marquee */}
            <div
              style={{
                borderColor: 'var(--craft-ink-border)',
                backgroundColor: 'var(--craft-bay-screen-bg)',
                boxShadow:
                  'inset 2px 2px 0 rgba(0,0,0,0.75), inset -1px -1px 0 var(--craft-bevel-hi)',
              }}
              className="relative hidden h-[59px] min-w-0 flex-1 items-center justify-between overflow-hidden border-2 px-3 sm:flex"
            >
              {/* Subtle CRT scanline sheen */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.08) 2px, rgba(255,255,255,0.08) 3px)',
                }}
              />
              {/* Subtle glow accent behind star emblem */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-4 top-1/2 h-20 w-24 -translate-y-1/2 rounded-full opacity-25 blur-xl"
                style={{ backgroundColor: 'var(--craft-bay-screen-trace)' }}
              />
              <div className="relative z-10 flex min-w-0 items-center gap-2.5">
                <PulsarLogo
                  size={34}
                  pulse={playSnap.isPlaying ? 'active' : 'idle'}
                  className="shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-baseline gap-1.5">
                    <span
                      style={{
                        color: 'var(--craft-bay-screen-text)',
                        textShadow: '0 0 10px color-mix(in srgb, var(--craft-bay-screen-trace) 45%, transparent)',
                      }}
                      className="truncate font-pixel text-[14px] font-bold tracking-[0.16em] leading-none"
                    >
                      PULSAR
                    </span>
                    <span
                      style={{ color: 'var(--craft-bay-screen-trace)' }}
                      className="truncate font-pixel text-[11px] font-bold tracking-[0.14em] leading-none"
                    >
                      TRACKER
                    </span>
                  </div>
                  <p
                    style={{
                      color: 'color-mix(in srgb, var(--craft-bay-screen-grid) 82%, transparent)',
                    }}
                    className="mt-1 truncate font-tracker-mono text-[8.5px] font-bold tracking-[0.18em] leading-none"
                  >
                    4-CHANNEL · AMIGA .MOD AUDIO ENGINE
                  </p>
                </div>
              </div>
              <div className="relative z-10 hidden shrink-0 flex-col items-end gap-1 font-tracker-mono text-[8.5px] font-bold leading-none md:flex">
                <span
                  style={{
                    borderColor: playSnap.isPlaying
                      ? 'var(--craft-bay-screen-trace)'
                      : 'color-mix(in srgb, var(--craft-bay-screen-text) 28%, transparent)',
                    color: playSnap.isPlaying
                      ? 'var(--craft-bay-screen-trace)'
                      : 'color-mix(in srgb, var(--craft-bay-screen-text) 65%, transparent)',
                  }}
                  className="border px-1.5 py-[2px] tracking-widest"
                >
                  {playSnap.isPlaying ? 'ON AIR' : 'MK II'}
                </span>
                <span
                  style={{ color: 'color-mix(in srgb, var(--craft-bay-screen-text) 52%, transparent)' }}
                  className="tabular-nums tracking-wider"
                >
                  PAULA 4CH
                </span>
              </div>
            </div>
          </div>

          {/* Deck Content Area: Default = Narrower Quadrascope + Full-Proportion CassetteDeck */}
          {deckView === 'main' && (
            <div className="flex min-h-0 flex-1 items-stretch gap-1.5">
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <Quadrascope
                  muted={muted}
                  solo={solo}
                  isPlaying={playSnap.isPlaying}
                  onToggleMute={handleToggleMute}
                  onToggleSolo={handleToggleSolo}
                />
              </div>
              <CassetteDeck
                title={song.title}
                isPlaying={playSnap.isPlaying}
                progress={
                  song.order.length > 1 ? activeOrderIdx / (song.order.length - 1) : 0
                }
                ledFilter={playSnap.ledFilter}
                editMode={editMode}
                activeOrderHex={activeOrderIdx.toString(16).toUpperCase().padStart(2, '0')}
                activePatternHex={activePatternIdx.toString(16).toUpperCase().padStart(2, '0')}
              />
            </div>
          )}

          {deckView === 'diskop' && (
            <div
              style={{
                borderColor: 'var(--craft-ink-border)',
                backgroundColor: 'var(--craft-bay-screen-bg)',
                color: 'var(--craft-bay-screen-text)',
                boxShadow: 'inset 2px 2px 0 rgba(0,0,0,0.75)',
              }}
              className="flex min-h-0 flex-1 flex-col justify-between gap-2 border-2 p-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-pixel text-[9.5px] text-[var(--craft-bay-screen-trace)]">
                  DISK OPERATION · AMIGA .MOD / PATTERN
                </span>
                <button
                  type="button"
                  onClick={() => setDeckView('main')}
                  className={`${PT_BEVEL_BTN} h-5 px-2`}
                >
                  BACK
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setDeckView('modbrowser')}
                  className={`${PT_BEVEL_BTN_ACTIVE} h-8 min-w-[92px] flex-1 gap-1 px-2`}
                  title="Load a .MOD module from PULSAR (Explorer → SYSTEM / ASSETS / MUSIC)"
                >
                  <FolderOpen size={11} />
                  <span>LOAD .MOD</span>
                </button>
                <button
                  type="button"
                  onClick={() => modInputRef.current?.click()}
                  className={`${PT_BEVEL_BTN} h-8 min-w-[98px] flex-1 gap-1 px-2`}
                  title="Import a .MOD file from DH0: (your computer)"
                >
                  <Upload size={11} />
                  <span>IMPORT .MOD</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportMod}
                  className={`${PT_BEVEL_BTN} h-8 min-w-[98px] flex-1 gap-1 px-2`}
                  title="Export the current song as a .MOD file to DH0: (your computer)"
                >
                  <Download size={11} />
                  <span>EXPORT .MOD</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveModToAssets}
                  disabled={!onSaveAssetToLibrary}
                  className={`${PT_BEVEL_BTN_ACTIVE} h-8 min-w-[88px] flex-1 gap-1 px-2 disabled:opacity-45`}
                  title="Save this .MOD to PULSAR (Explorer → SYSTEM / ASSETS / MUSIC)"
                >
                  <Save size={11} />
                  <span>SAVE .MOD</span>
                </button>
                <button
                  type="button"
                  onClick={handleNewSong}
                  className={`${PT_BEVEL_BTN} h-8 min-w-[88px] flex-1 gap-1 px-2`}
                >
                  <FilePlus2 size={11} />
                  <span>NEW SONG</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
                <span
                  style={{ color: 'color-mix(in srgb, var(--craft-bay-screen-text) 72%, transparent)' }}
                  className="font-tracker-mono text-[10px]"
                >
                  PAT {activePatternIdx.toString(16).toUpperCase().padStart(2, '0')} ·{' '}
                  {song.patterns.length} patterns · {song.order.length} positions
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyPattern}
                    className={`${PT_BEVEL_BTN} h-6 gap-1 px-2`}
                  >
                    <ClipboardCopy size={10} />
                    <span>COPY PAT</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePastePattern}
                    disabled={!clipboardPattern}
                    className={`${PT_BEVEL_BTN} h-6 gap-1 px-2 disabled:opacity-45`}
                  >
                    <ClipboardPaste size={10} />
                    <span>PASTE PAT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeckView('stdisks')}
                    className={`${PT_BEVEL_BTN_ACTIVE} h-6 px-2`}
                  >
                    ST-DISKS
                  </button>
                </div>
              </div>
            </div>
          )}

          {deckView === 'modbrowser' && (
            <div
              style={{
                borderColor: 'var(--craft-ink-border)',
                backgroundColor: 'var(--craft-bay-screen-bg)',
                color: 'var(--craft-bay-screen-text)',
                boxShadow: 'inset 2px 2px 0 rgba(0,0,0,0.75)',
              }}
              className="flex min-h-0 flex-1 flex-col gap-2 border-2 p-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-pixel text-[9.5px] text-[var(--craft-bay-screen-trace)]">
                  LOAD .MOD · PULSAR ({internalModEntries.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => modInputRef.current?.click()}
                    className={`${PT_BEVEL_BTN} h-5 gap-1 px-2`}
                    title="Import a .MOD file from DH0: (your computer)"
                  >
                    <Upload size={10} />
                    <span>IMPORT .MOD</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeckView('diskop')}
                    className={`${PT_BEVEL_BTN} h-5 px-2`}
                  >
                    BACK
                  </button>
                </div>
              </div>
              {internalModEntries.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
                  <span
                    style={{ color: 'color-mix(in srgb, var(--craft-bay-screen-text) 72%, transparent)' }}
                    className="font-mono-tech text-[11px]"
                  >
                    No .MOD files found in PULSAR yet.
                  </span>
                  <button
                    type="button"
                    onClick={() => modInputRef.current?.click()}
                    className={`${PT_BEVEL_BTN_ACTIVE} h-7 gap-1 px-3`}
                  >
                    <Upload size={11} />
                    <span>IMPORT .MOD (DH0:)</span>
                  </button>
                </div>
              ) : (
                <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
                  {internalModEntries.map((entry) => (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => loadModFromAsset(entry.asset, entry.source)}
                      style={{
                        borderColor: 'color-mix(in srgb, var(--craft-bay-screen-text) 20%, transparent)',
                        backgroundColor: 'color-mix(in srgb, var(--craft-bay-screen-text) 6%, transparent)',
                        color: 'var(--craft-bay-screen-text)',
                      }}
                      className="flex w-full items-center justify-between gap-2 border px-2 py-1.5 text-left transition-colors hover:border-[var(--craft-bay-screen-trace)] hover:bg-[var(--craft-accent)]/35 cursor-pointer"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Disc3 size={12} className="shrink-0 text-[var(--craft-bay-screen-trace)]" />
                        <span className="truncate font-mono-tech text-[11px] font-semibold">
                          {entry.asset.name}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2 font-tracker-mono text-[10px] opacity-85">
                        <span className="border border-current/35 px-1 py-0.5 text-[9px] uppercase leading-none">
                          {entry.locationLabel}
                        </span>
                        {entry.asset.bpm ? <span>{entry.asset.bpm} BPM</span> : null}
                        <span>{entry.sizeKb} KB</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {deckView === 'posed' && (
            <div
              style={{
                borderColor: 'var(--craft-ink-border)',
                backgroundColor: 'var(--craft-bay-screen-bg)',
                color: 'var(--craft-bay-screen-text)',
                contain: 'layout style paint',
              }}
              className="flex min-h-0 flex-1 flex-col gap-1.5 border-2 p-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-pixel text-[9.5px] text-[var(--craft-bay-screen-trace)]">
                  POSITION EDITOR ({song.order.length})
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleAddOrderStep}
                    className={`${PT_BEVEL_BTN} h-5 gap-0.5 px-2`}
                  >
                    <Plus size={9} />
                    <span>ADD</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeckView('main')}
                    className={`${PT_BEVEL_BTN} h-5 px-2`}
                  >
                    BACK
                  </button>
                </div>
              </div>
              <div className="grid min-h-0 flex-1 grid-cols-2 gap-1 overflow-y-auto sm:grid-cols-4">
                {song.order.map((patIdx, idx) => {
                  const isSel = idx === activeOrderIdx;
                  return (
                    <div
                      key={`${idx}-${patIdx}`}
                      style={
                        isSel
                          ? {
                              borderColor: 'var(--craft-bay-screen-trace)',
                              backgroundColor: 'var(--craft-accent)',
                              color: '#FFFFFF',
                            }
                          : {
                              borderColor: 'color-mix(in srgb, var(--craft-bay-screen-text) 18%, transparent)',
                              backgroundColor: 'color-mix(in srgb, var(--craft-bay-screen-text) 6%, transparent)',
                              color: 'var(--craft-bay-screen-text)',
                            }
                      }
                      className="flex items-center justify-between border px-1.5 py-0.5 font-tracker-mono text-[10px]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveOrderIdx(idx);
                          setActiveRow(0);
                        }}
                        className="flex-1 text-left cursor-pointer"
                      >
                        {idx.toString().padStart(2, '0')}:P{patIdx.toString(16).toUpperCase().padStart(2, '0')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveOrder(idx, -1)}
                        disabled={idx === 0}
                        className="opacity-65 hover:opacity-100 disabled:opacity-20 cursor-pointer"
                      >
                        <ArrowUp size={9} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveOrder(idx, 1)}
                        disabled={idx === song.order.length - 1}
                        className="opacity-65 hover:opacity-100 disabled:opacity-20 cursor-pointer"
                      >
                        <ArrowDown size={9} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteOrder(idx)}
                        disabled={song.order.length <= 1}
                        className="opacity-65 hover:text-rose-400 hover:opacity-100 disabled:opacity-20 cursor-pointer"
                      >
                        <Trash2 size={9} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {deckView === 'stdisks' && (
            <div className="flex h-[236px] min-h-0 flex-col border-2 border-[var(--craft-ink-border)] bg-[var(--craft-surface)] p-1 text-[var(--craft-text)]">
              <div className="mb-1 flex shrink-0 items-center justify-between px-0.5">
                <span className="font-pixel text-[9.5px] font-bold text-[var(--craft-accent-ink)]">
                  ST-XX SAMPLE DISKS · SLOT #{activeSlot.toString(16).toUpperCase().padStart(2, '0')}
                </span>
                <button
                  type="button"
                  onClick={() => setDeckView('main')}
                  className={`${PT_BEVEL_BTN} h-[18px] px-2`}
                >
                  SCOPE
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-hidden">
                <StDiskBrowser
                  activeSlot={activeSlot}
                  previewOctave={octave}
                  onLoadSampleToSlot={handleLoadStSample}
                  onNotify={pushStatus}
                />
              </div>
            </div>
          )}

          {deckView === 'sampler' && (
            <div className="flex h-[220px] min-h-0 flex-col border-2 border-[var(--craft-ink-border)] bg-[var(--craft-surface)] p-1.5 text-[var(--craft-text)]">
              <div className="mb-1 flex shrink-0 items-center justify-between">
                <span className="font-pixel text-[9.5px] font-bold text-[var(--craft-accent-ink)]">
                  SAMPLER · 31 SLOTS
                </span>
                <button
                  type="button"
                  onClick={() => setDeckView('main')}
                  className={`${PT_BEVEL_BTN} h-5 px-2`}
                >
                  SCOPE
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                <SampleInspector
                  samples={song.samples}
                  activeSlot={activeSlot}
                  previewOctave={octave}
                  onSelectSlot={setActiveSlot}
                  onUpdateSample={handleUpdateSample}
                  onUploadFile={(f) => void handleUploadSampleFile(f)}
                  onClearSlot={handleClearSlot}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* === 2. MIDDLE PROTRACKER LCD METADATA STRIP === */}
      <div
        style={{
          backgroundColor: 'var(--craft-topbar)',
          borderColor: 'var(--craft-ink-border)',
        }}
        className="flex shrink-0 flex-col gap-[2px] border-b-2 p-1"
      >
        {/* Row 1: SONGNAME + Clock */}
        <div className="flex h-[20px] items-stretch gap-1">
          <span className="flex w-[100px] shrink-0 items-center border border-[var(--craft-ink-border)] bg-[var(--craft-inset-bg)] px-1.5 font-pixel text-[9px] font-bold text-[var(--craft-text)]">
            SONGNAME:
          </span>
          <input
            type="text"
            value={song.title}
            maxLength={20}
            aria-label="Module title"
            onChange={(e) => setSong((prev) => ({ ...prev, title: e.target.value }))}
            className={`${PT_LED_WELL} min-w-0 flex-1 px-2 uppercase tracking-wider outline-none focus:border-[var(--craft-bay-screen-trace)]`}
          />
          <span className={`${PT_LED_WELL} flex w-[60px] shrink-0 items-center justify-center text-[var(--craft-bay-screen-trace)]`}>
            {clockText}
          </span>
        </div>

        {/* Row 2: SAMPLENAME + LOAD */}
        <div className="flex h-[20px] items-stretch gap-1">
          <span className="flex w-[100px] shrink-0 items-center border border-[var(--craft-ink-border)] bg-[var(--craft-inset-bg)] px-1.5 font-pixel text-[9px] font-bold text-[var(--craft-text)]">
            SAMPLENAME:
          </span>
          <div className={`${PT_LED_WELL} flex min-w-0 flex-1 items-center truncate px-2 uppercase tracking-wider text-[var(--craft-bay-screen-grid)]`}>
            {sampleDisplayName}
          </div>
          <button
            type="button"
            onClick={() => setDeckView('stdisks')}
            className={`${PT_BEVEL_BTN} w-[60px] shrink-0 gap-1`}
            title="Load sample from ST-XX disks"
            aria-label="Load sample from ST-XX disks"
          >
            <Disc3 size={11} strokeWidth={2.2} />
            <span>ST</span>
          </button>
        </div>

        {/* Row 3: TEMPO / SPD / STATUS / OCT / STEP / TIMING */}
        <div className="flex h-[22px] flex-wrap items-stretch gap-1 font-tracker-mono text-[10px]">
          <div className="flex items-stretch border border-[var(--craft-ink-border)] bg-[var(--craft-inset-bg)]">
            <span className="flex items-center px-1.5 font-pixel text-[9px] font-bold text-[var(--craft-text)]">
              TEMPO
            </span>
            <input
              type="number"
              min={32}
              max={255}
              value={playSnap.isPlaying ? playSnap.bpm : song.bpm}
              onChange={(e) => {
                const v = Math.max(32, Math.min(255, Number(e.target.value) || 125));
                setSong((prev) => ({ ...prev, bpm: v }));
              }}
              className={`${PT_LED_WELL} w-[42px] text-center outline-none`}
            />
          </div>
          <div className="flex items-stretch border border-[var(--craft-ink-border)] bg-[var(--craft-inset-bg)]">
            <span className="flex items-center px-1.5 font-pixel text-[9px] font-bold text-[var(--craft-text)]">
              SPD
            </span>
            <input
              type="number"
              min={1}
              max={31}
              value={playSnap.isPlaying ? playSnap.speed : song.speed}
              onChange={(e) => {
                const v = Math.max(1, Math.min(31, Number(e.target.value) || 6));
                setSong((prev) => ({ ...prev, speed: v }));
              }}
              className={`${PT_LED_WELL} w-[34px] text-center outline-none`}
            />
          </div>
          <div className="flex min-w-[110px] flex-1 items-stretch border border-[var(--craft-ink-border)] bg-[var(--craft-inset-bg)]">
            <span className="flex items-center px-1.5 font-pixel text-[9px] font-bold text-[var(--craft-text)]">
              STATUS:
            </span>
            <span className={`${PT_LED_WELL} flex flex-1 items-center truncate px-2 text-[var(--craft-bay-screen-text)]`}>
              {statusMsg}
            </span>
          </div>
          <div className="flex items-stretch border border-[var(--craft-ink-border)] bg-[var(--craft-inset-bg)]">
            <span className="flex items-center px-1 font-pixel text-[9px] font-bold text-[var(--craft-text)]">
              OCT
            </span>
            <select
              value={octave}
              onChange={(e) => setOctave(Number(e.target.value))}
              className={`${PT_LED_WELL} px-1 outline-none cursor-pointer`}
            >
              <option value={0}>1</option>
              <option value={1}>2</option>
              <option value={2}>3</option>
            </select>
          </div>
          <div className="hidden items-stretch border border-[var(--craft-ink-border)] bg-[var(--craft-inset-bg)] sm:flex">
            <span className="flex items-center px-1 font-pixel text-[9px] font-bold text-[var(--craft-text)]">
              STEP
            </span>
            <select
              value={editStep}
              onChange={(e) => setEditStep(Number(e.target.value))}
              className={`${PT_LED_WELL} px-1 outline-none cursor-pointer`}
            >
              {[0, 1, 2, 4, 8].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="hidden items-center border border-[var(--craft-ink-border)] bg-[var(--craft-bay-screen-bg)] px-2 font-pixel text-[9px] font-bold text-[var(--craft-bay-screen-trace)] md:flex">
            CIA
          </div>
        </div>
      </div>

      {/* Inline overwrite confirmation when saving same-name .MOD to Explorer → ASSETS / MUSIC */}
      {pendingOverwrite && (
        <div
          data-esc-local="true"
          style={{
            backgroundColor: 'var(--craft-topbar)',
            borderColor: 'var(--craft-danger)',
          }}
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 px-2.5 py-1.5"
        >
          <div className="min-w-0">
            <p className="font-pixel text-[9px] font-bold text-[var(--craft-text)]">
              &quot;{pendingOverwrite.existingAsset.name}&quot; ALREADY EXISTS IN ASSETS / MUSIC
            </p>
            <label className="mt-0.5 inline-flex items-center gap-1.5 font-mono-tech text-[10px] text-[var(--craft-text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={dontAskAgainChecked}
                onChange={(e) => setDontAskAgainChecked(e.target.checked)}
                className="h-3 w-3 accent-[var(--craft-accent)]"
              />
              <span>Don&apos;t ask again (re-enable in Preferences)</span>
            </label>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleConfirmOverwrite}
              className={`${PT_BEVEL_BTN_REC} h-6 px-2.5`}
            >
              OVERWRITE
            </button>
            <button
              type="button"
              onClick={handleSaveOverwriteAsCopy}
              className={`${PT_BEVEL_BTN_ACTIVE} h-6 px-2.5`}
            >
              SAVE COPY
            </button>
            <button
              type="button"
              onClick={() => setPendingOverwrite(null)}
              className={`${PT_BEVEL_BTN} h-6 px-2`}
            >
              CANCEL
            </button>
          </div>
        </div>
      )}

      {/* === 3. ICONIC PROTRACKER 4-TRACK PATTERN VIEW WITH CENTERED PLAYHEAD & VERTICAL LED VU === */}
      <div
        ref={patternAreaRef}
        onWheel={handlePatternWheel}
        style={{
          backgroundColor: 'var(--craft-bay-screen-bg)',
          contain: 'layout style paint',
        }}
        className="relative flex min-h-0 flex-1 flex-col justify-center overflow-hidden"
      >
        {/* Top half of rows (before playhead) + anchored vertical LED VU overlay */}
        <div className="relative flex flex-col">
          <ProTrackerVuOverlay muted={muted} solo={solo} />
          {windowIndices.slice(0, halfWindow).map((rIdx) => (
            <ProTrackerRow
              key={rIdx}
              rIdx={rIdx}
              cells={rIdx >= 0 && rIdx < PATTERN_ROWS ? activePattern.rows[rIdx] : null}
              isCenter={false}
              activeCh={-1}
              muted={muted}
              rowHeight={ROW_H}
              onSelectRow={handleSelectRow}
              onSelectCell={handleSelectCell}
            />
          ))}
        </div>

        {/* Locked Center Playhead Row */}
        <ProTrackerRow
          rIdx={activeRow}
          cells={activePattern.rows[activeRow] ?? null}
          isCenter
          activeCh={activeCh}
          muted={muted}
          rowHeight={CENTER_ROW_H}
          onSelectRow={handleSelectRow}
          onSelectCell={handleSelectCell}
        />

        {/* Bottom half of rows (after playhead) */}
        <div className="flex flex-col">
          {windowIndices.slice(halfWindow + 1).map((rIdx) => (
            <ProTrackerRow
              key={rIdx}
              rIdx={rIdx}
              cells={rIdx >= 0 && rIdx < PATTERN_ROWS ? activePattern.rows[rIdx] : null}
              isCenter={false}
              activeCh={-1}
              muted={muted}
              rowHeight={ROW_H}
              onSelectRow={handleSelectRow}
              onSelectCell={handleSelectCell}
            />
          ))}
        </div>
      </div>
    </div>
  );
});
