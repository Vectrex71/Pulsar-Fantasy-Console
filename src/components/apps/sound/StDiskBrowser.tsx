import { memo, useEffect, useMemo, useState } from 'react';
import {
  PixelDownloadIcon,
  PixelPlayIcon,
  PixelRefreshIcon,
  PixelSearchIcon,
} from '../../os/PixelChromeIcons';
import { fetchStDiskManifest, loadStDiskSample } from '../../../lib/tracker/stDiskClient';
import { proTrackerEngine } from '../../../lib/tracker/proTrackerEngine';
import type { DecodedSampleResult } from '../../../lib/tracker/audioDecoder';
import type { StDiskEntry } from '../../../lib/tracker/types';

interface StDiskBrowserProps {
  activeSlot: number;
  previewOctave: number;
  onLoadSampleToSlot: (diskId: string, fileName: string, decoded: DecodedSampleResult) => void;
  onNotify?: (msg: string) => void;
}

export const StDiskBrowser = memo(function StDiskBrowser({
  activeSlot,
  previewOctave,
  onLoadSampleToSlot,
  onNotify,
}: StDiskBrowserProps) {
  const [disks, setDisks] = useState<StDiskEntry[]>([]);
  const [loadingManifest, setLoadingManifest] = useState(false);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [selectedDiskId, setSelectedDiskId] = useState<string>('ST-01');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchAll, setSearchAll] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const loadManifest = async (force = false) => {
    setLoadingManifest(true);
    setManifestError(null);
    try {
      const list = await fetchStDiskManifest(force);
      setDisks(list);
      if (list.length > 0 && !list.some((d) => d.id === selectedDiskId)) {
        setSelectedDiskId(list[0].id);
      }
    } catch (err) {
      setManifestError(err instanceof Error ? err.message : 'Failed to load ST-Disks manifest.');
    } finally {
      setLoadingManifest(false);
    }
  };

  useEffect(() => {
    void loadManifest(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totalSamples = useMemo(
    () => disks.reduce((acc, d) => acc + d.samples.length, 0),
    [disks]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const results: Array<{ diskId: string; fileName: string }> = [];
    if (searchAll && q.length > 0) {
      for (const disk of disks) {
        for (const s of disk.samples) {
          if (s.toLowerCase().includes(q)) {
            results.push({ diskId: disk.id, fileName: s });
            if (results.length >= 250) return results;
          }
        }
      }
      return results;
    }

    const activeDisk = disks.find((d) => d.id === selectedDiskId);
    if (!activeDisk) return results;
    for (const s of activeDisk.samples) {
      if (!q || s.toLowerCase().includes(q)) {
        results.push({ diskId: activeDisk.id, fileName: s });
      }
    }
    return results;
  }, [disks, selectedDiskId, searchQuery, searchAll]);

  const handlePreview = async (diskId: string, fileName: string) => {
    const key = `${diskId}/${fileName}`;
    setBusyKey(key);
    window.dispatchEvent(new CustomEvent('pulsar:fdd-activity'));
    try {
      const ctx = proTrackerEngine.ensureContext();
      const decoded = await loadStDiskSample(ctx, diskId, fileName, false);
      const previewNote = Math.max(1, Math.min(36, previewOctave * 12 + 1));
      proTrackerEngine.previewSample(
        {
          index: activeSlot,
          name: fileName,
          length: decoded.pcm8.length,
          finetune: 0,
          volume: 64,
          loopStart: decoded.loopStart,
          loopLength: decoded.loopLength,
          loopEnabled: decoded.loopEnabled,
          panning: 0,
          isAmigaModSample: false,
          pcm8: decoded.pcm8,
          buffer: decoded.buffer,
        },
        previewNote,
        0
      );
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : `Could not preview ${fileName}.`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleLoad = async (diskId: string, fileName: string) => {
    const key = `${diskId}/${fileName}`;
    setBusyKey(key);
    window.dispatchEvent(new CustomEvent('pulsar:fdd-activity'));
    try {
      const ctx = proTrackerEngine.ensureContext();
      const decoded = await loadStDiskSample(ctx, diskId, fileName, true);
      onLoadSampleToSlot(diskId, fileName, decoded);
      const previewNote = Math.max(1, Math.min(36, previewOctave * 12 + 1));
      proTrackerEngine.previewSample(
        {
          index: activeSlot,
          name: fileName,
          length: decoded.pcm8.length,
          finetune: 0,
          volume: 64,
          loopStart: decoded.loopStart,
          loopLength: decoded.loopLength,
          loopEnabled: decoded.loopEnabled,
          panning: 0,
          isAmigaModSample: false,
          pcm8: decoded.pcm8,
          buffer: decoded.buffer,
        },
        previewNote,
        0
      );
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : `Could not load ${fileName}.`);
    } finally {
      setBusyKey(null);
    }
  };

  const slotHex = activeSlot.toString(16).toUpperCase().padStart(2, '0');
  const archiveSummary =
    disks.length > 0
      ? `${disks.length} DISKS · ${totalSamples.toLocaleString()} SAMPLES`
      : 'GITHUB ST-XX ARCHIVE';

  return (
    <div className="flex h-full min-h-0 flex-col gap-1">
      {/* Compact single-row toolbar: disk selector, global search toggle, filter input & refresh */}
      <div className="flex shrink-0 items-center gap-1">
        <select
          aria-label="Select ST Disk"
          title={archiveSummary}
          value={selectedDiskId}
          onChange={(e) => setSelectedDiskId(e.target.value)}
          disabled={searchAll && searchQuery.trim().length > 0}
          className="h-6 w-[112px] shrink-0 border border-[var(--craft-ink-border)] bg-[var(--craft-inset-bg)] px-1.5 font-tracker-mono text-[10px] font-bold text-[var(--craft-text)] outline-none cursor-pointer disabled:opacity-50"
        >
          {disks.map((d) => (
            <option key={d.id} value={d.id}>
              {d.id} ({d.samples.length})
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setSearchAll((v) => !v)}
          style={
            searchAll
              ? { backgroundColor: 'var(--craft-accent)', color: '#FFFFFF' }
              : undefined
          }
          className={`h-6 shrink-0 border border-[var(--craft-ink-border)] px-1.5 font-pixel text-[8px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
            searchAll
              ? ''
              : 'bg-[var(--craft-elevated)] text-[var(--craft-text-muted)] hover:text-[var(--craft-text)]'
          }`}
          title="Search across all ST-XX disks"
        >
          ALL
        </button>

        <div className="relative min-w-0 flex-1">
          <PixelSearchIcon
            size={10}
            className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 text-[var(--craft-text-muted)]"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              searchAll
                ? `Search ${totalSamples > 0 ? totalSamples.toLocaleString() : 'all'} samples...`
                : `Filter ${selectedDiskId}...`
            }
            className="h-6 w-full border border-[var(--craft-ink-border)] bg-[var(--craft-inset-bg)] pl-5 pr-1.5 font-tracker-mono text-[10px] text-[var(--craft-text)] outline-none focus:border-[var(--craft-accent)]"
          />
        </div>

        <button
          type="button"
          onClick={() => void loadManifest(true)}
          disabled={loadingManifest}
          title={`Refresh ST-Disk manifest (${archiveSummary})`}
          className="flex h-6 w-6 shrink-0 items-center justify-center border border-[var(--craft-ink-border)] bg-[var(--craft-elevated)] text-[var(--craft-text)] transition-colors hover:brightness-110 cursor-pointer disabled:opacity-50"
        >
          <PixelRefreshIcon size={10} className={loadingManifest ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Theme-matched dense 2-column sample list screen well */}
      <div
        style={{
          backgroundColor: 'var(--craft-bay-screen-bg)',
          color: 'var(--craft-bay-screen-text)',
          boxShadow: 'inset 2px 2px 0 rgba(0,0,0,0.65)',
          contain: 'layout style paint',
        }}
        className="min-h-0 flex-1 overflow-y-auto border-2 border-[var(--craft-ink-border)] p-1"
      >
        {loadingManifest && disks.length === 0 && (
          <div className="flex h-full min-h-[100px] flex-col items-center justify-center gap-1.5 opacity-70">
            <PixelRefreshIcon size={14} className="animate-spin text-[var(--craft-bay-screen-trace)]" />
            <span className="font-tracker-mono text-[10px]">Loading ST-XX index...</span>
          </div>
        )}

        {manifestError && (
          <div className="p-2.5 text-center font-tracker-mono text-[10px] text-rose-300">
            <div>{manifestError}</div>
            <button
              type="button"
              onClick={() => void loadManifest(true)}
              className="mt-2 border border-[var(--craft-ink-border)] bg-[var(--craft-elevated)] px-2.5 py-1 font-pixel text-[8px] font-bold text-[var(--craft-text)] cursor-pointer"
            >
              RETRY
            </button>
          </div>
        )}

        {!loadingManifest && !manifestError && filteredEntries.length === 0 && (
          <div className="p-3 text-center font-tracker-mono text-[10px] opacity-60">
            No samples match your filter.
          </div>
        )}

        <div className="grid grid-cols-1 gap-x-1 gap-y-[2px] sm:grid-cols-2">
          {filteredEntries.map((entry) => {
            const key = `${entry.diskId}/${entry.fileName}`;
            const isBusy = busyKey === key;
            const displayLabel = entry.fileName.replace(/\.(aiff|aif|wav|iff)$/i, '');
            return (
              <div
                key={key}
                className="group flex h-[22px] min-w-0 items-center justify-between gap-1 px-1 transition-colors hover:bg-[var(--craft-bay-screen-trace)] hover:text-[var(--craft-bay-screen-bg)]"
              >
                <button
                  type="button"
                  onClick={() => void handlePreview(entry.diskId, entry.fileName)}
                  className="flex min-w-0 flex-1 items-center gap-1 text-left cursor-pointer"
                  title={`Preview ${entry.diskId}/${entry.fileName}`}
                >
                  {isBusy ? (
                    <PixelRefreshIcon
                      size={9}
                      className="shrink-0 animate-spin text-[var(--craft-bay-screen-trace)] group-hover:text-[var(--craft-bay-screen-bg)]"
                    />
                  ) : (
                    <PixelPlayIcon
                      size={9}
                      className="shrink-0 text-[var(--craft-bay-screen-trace)] group-hover:text-[var(--craft-bay-screen-bg)]"
                    />
                  )}
                  <span className="truncate font-tracker-mono text-[10px] leading-none text-[var(--craft-bay-screen-text)] group-hover:font-bold group-hover:text-[var(--craft-bay-screen-bg)]">
                    {displayLabel}
                  </span>
                  {searchAll && (
                    <span className="shrink-0 font-tracker-mono text-[8px] leading-none opacity-60 text-[var(--craft-bay-screen-text)] group-hover:text-[var(--craft-bay-screen-bg)] group-hover:opacity-85">
                      {entry.diskId}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleLoad(entry.diskId, entry.fileName)}
                  disabled={isBusy}
                  title={`Load into Slot #${slotHex}`}
                  className="flex h-[17px] shrink-0 items-center gap-0.5 border border-[var(--craft-bay-screen-grid)] bg-[var(--craft-bay-screen-fill)] px-1 font-tracker-mono text-[8px] font-bold leading-none text-[var(--craft-bay-screen-text)] transition-colors group-hover:border-[var(--craft-bay-screen-bg)] group-hover:bg-[var(--craft-bay-screen-bg)] group-hover:text-[var(--craft-bay-screen-trace)] hover:brightness-115 cursor-pointer disabled:opacity-50"
                >
                  <PixelDownloadIcon size={8} />
                  <span>#{slotHex}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tiny compact status footer with count */}
      {disks.length > 0 && (
        <div className="flex shrink-0 items-center justify-between px-0.5 font-tracker-mono text-[9px] leading-none text-[var(--craft-text-muted)]">
          <span>
            {searchAll && searchQuery.trim().length > 0
              ? `${filteredEntries.length} hits${filteredEntries.length >= 250 ? ' (max 250)' : ''}`
              : `${selectedDiskId} · ${filteredEntries.length} samples`}
          </span>
          <span>{archiveSummary}</span>
        </div>
      )}
    </div>
  );
});
