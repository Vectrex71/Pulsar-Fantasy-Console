import { useCallback, useEffect, useRef, useState } from 'react';
import type { LocalDriveStatus } from '../../lib/localDriveSync';
import { soundEngine } from '../../lib/soundEngine';

export interface HardwareStatusDockProps {
  isSyncing: boolean;
  fddActivityNonce?: number;
  activeDiskTitle: string;
  localDriveStatus: LocalDriveStatus;
  localDriveFolderName: string | null;
  onOpenDisks: () => void;
  onOpenHardDrive: () => void;
}

/**
 * Crisp 2× Bayer checkerboard pixel dithering pattern id per hardware SVG.
 * Uses pure integer coordinates on low-res pixel grids (`viewBox="0 0 86 20"` / `0 0 84 20`)
 * with `shapeRendering="crispEdges"` so every bevel, louver, LED, and silkscreen letter
 * renders as sharp 16-bit pixel art.
 */
export function HardwareStatusDock({
  isSyncing,
  fddActivityNonce = 0,
  activeDiskTitle,
  localDriveStatus,
  localDriveFolderName,
  onOpenDisks,
  onOpenHardDrive,
}: HardwareStatusDockProps) {
  const [fddReadLit, setFddReadLit] = useState(false);
  const [hddActivityLit, setHddActivityLit] = useState(false);
  const fddPulseTimersRef = useRef<number[]>([]);
  const hddPulseTimersRef = useRef<number[]>([]);
  const lastFddNonceRef = useRef<number>(fddActivityNonce);

  const clearFddTimers = useCallback(() => {
    for (const id of fddPulseTimersRef.current) {
      window.clearTimeout(id);
    }
    fddPulseTimersRef.current = [];
  }, []);

  const clearHddTimers = useCallback(() => {
    for (const id of hddPulseTimersRef.current) {
      window.clearTimeout(id);
    }
    hddPulseTimersRef.current = [];
  }, []);

  const triggerFddSeekPulse = useCallback(() => {
    clearFddTimers();
    setFddReadLit(true);
    const t1 = window.setTimeout(() => setFddReadLit(false), 165);
    const t2 = window.setTimeout(() => setFddReadLit(true), 230);
    const t3 = window.setTimeout(() => setFddReadLit(false), 540);
    fddPulseTimersRef.current = [t1, t2, t3];
  }, [clearFddTimers]);

  const triggerHddSeekPulse = useCallback(() => {
    clearHddTimers();
    setHddActivityLit(true);
    const t1 = window.setTimeout(() => setHddActivityLit(false), 130);
    const t2 = window.setTimeout(() => setHddActivityLit(true), 195);
    const t3 = window.setTimeout(() => setHddActivityLit(false), 480);
    hddPulseTimersRef.current = [t1, t2, t3];
  }, [clearHddTimers]);

  useEffect(() => {
    return () => {
      clearFddTimers();
      clearHddTimers();
    };
  }, [clearFddTimers, clearHddTimers]);

  useEffect(() => {
    if (fddActivityNonce === lastFddNonceRef.current) return;
    lastFddNonceRef.current = fddActivityNonce;
    if (fddActivityNonce > 0) {
      triggerFddSeekPulse();
    }
  }, [fddActivityNonce, triggerFddSeekPulse]);

  useEffect(() => {
    const onFddActivity = () => triggerFddSeekPulse();
    window.addEventListener('pulsar:fdd-activity', onFddActivity);
    return () => window.removeEventListener('pulsar:fdd-activity', onFddActivity);
  }, [triggerFddSeekPulse]);

  const triggerDiskDriveClick = () => {
    soundEngine.playSfx('bounce');
    triggerFddSeekPulse();
    onOpenDisks();
  };

  const triggerHardDriveClick = () => {
    soundEngine.playSfx('bounce');
    triggerHddSeekPulse();
    onOpenHardDrive();
  };

  const fddState: 'syncing' | 'active' | 'idle' = isSyncing
    ? 'syncing'
    : fddReadLit
      ? 'active'
      : 'idle';

  const hddState: 'syncing' | 'active' | 'idle' = isSyncing
    ? 'syncing'
    : hddActivityLit
      ? 'active'
      : 'idle';

  const hddTooltip =
    localDriveStatus === 'connected'
      ? `DH0: Hard Disk · Mounted (${localDriveFolderName || 'Local Folder'}) · Click to open in Explorer`
      : localDriveStatus === 'needs-permission'
        ? `DH0: Hard Disk · Reconnect "${localDriveFolderName || 'Local Folder'}" · Click to open in Explorer`
        : 'DH0: 16-Bit Hard Disk & Local Backup · Click to open in Explorer';

  return (
    <div
      aria-label="System Hardware Deck"
      className="flex items-center select-none"
    >
      {/* Bay 1: 16-Bit Pixel-Art 3.5" Floppy Disk Drive Bezel (DF0:) on 86×20 integer grid */}
      <button
        type="button"
        onClick={triggerDiskDriveClick}
        aria-label={`DF0: 3.5" Floppy Drive (${activeDiskTitle}) — Open Disks`}
        title={`DF0: 3.5" Floppy Drive · Disk: ${activeDiskTitle} · FDD: ${
          fddState === 'syncing' ? 'SYNC' : fddState === 'active' ? 'READ' : 'IDLE'
        } · Click to open DISKS`}
        className="group relative flex h-[42px] w-[172px] shrink-0 items-center justify-center overflow-hidden rounded-[3px] border-2 border-[var(--craft-ink-border)] bg-[var(--craft-fdd-chassis)] cursor-pointer"
      >
        <svg
          viewBox="0 0 86 20"
          width="172"
          height="40"
          shapeRendering="crispEdges"
          aria-hidden="true"
          className="pixelated block h-full w-full"
        >
          <defs>
            <pattern id="fdd-px-dither" width="2" height="2" patternUnits="userSpaceOnUse">
              <rect x="0" y="0" width="1" height="1" fill="var(--craft-fdd-face-bot)" />
              <rect x="1" y="1" width="1" height="1" fill="var(--craft-fdd-face-bot)" />
            </pattern>
            <pattern id="fdd-recess-dither" width="2" height="2" patternUnits="userSpaceOnUse">
              <rect x="0" y="0" width="1" height="1" fill="var(--craft-fdd-recess-top)" />
              <rect x="1" y="1" width="1" height="1" fill="var(--craft-fdd-recess-top)" />
            </pattern>
          </defs>

          {/* Stepped Pixel Faceplate Bands + 1px 16-Bit Bevel */}
          <rect x="0" y="0" width="86" height="20" fill="var(--craft-fdd-face-mid)" />
          <rect x="0" y="0" width="86" height="3" fill="var(--craft-fdd-face-top)" />
          <rect x="0" y="14" width="86" height="3" fill="url(#fdd-px-dither)" />
          <rect x="0" y="17" width="86" height="3" fill="var(--craft-fdd-face-bot)" />
          {/* Top-left bright bevel, bottom-right dark bevel */}
          <rect x="0" y="0" width="86" height="1" fill="var(--craft-bevel-hi)" />
          <rect x="0" y="0" width="1" height="20" fill="var(--craft-bevel-hi)" />
          <rect x="0" y="19" width="86" height="1" fill="var(--craft-bevel-lo)" />
          <rect x="85" y="0" width="1" height="20" fill="var(--craft-bevel-lo)" />

          {/* Upper 3.5" Disk Insertion Slot */}
          <rect x="5" y="3" width="76" height="4" fill="var(--craft-ink-border)" />
          <rect x="6" y="4" width="74" height="2" fill="var(--craft-fdd-slot)" />
          {/* Inserted metallic disk shutter rim */}
          <rect x="17" y="5" width="52" height="1" fill="var(--craft-fdd-slot-inner)" />
          {/* Highlight lip below outer disk slot flanks */}
          <rect x="5" y="7" width="26" height="1" fill="var(--craft-bevel-hi)" />
          <rect x="55" y="7" width="26" height="1" fill="var(--craft-bevel-hi)" />

          {/* Pixel-Stepped Finger Recess Notch */}
          <rect x="31" y="7" width="24" height="2" fill="var(--craft-ink-border)" />
          <rect x="32" y="9" width="22" height="4" fill="var(--craft-ink-border)" />
          <rect x="33" y="13" width="20" height="4" fill="var(--craft-ink-border)" />

          <rect x="32" y="7" width="22" height="2" fill="var(--craft-fdd-recess-top)" />
          <rect x="33" y="9" width="20" height="3" fill="var(--craft-fdd-recess-mid)" />
          <rect x="33" y="9" width="20" height="1" fill="url(#fdd-recess-dither)" />
          <rect x="34" y="12" width="18" height="4" fill="var(--craft-fdd-recess-mid)" />
          <rect x="34" y="15" width="18" height="1" fill="var(--craft-fdd-recess-bot)" />
          <rect x="33" y="17" width="20" height="1" fill="var(--craft-bevel-hi)" />

          {/* Bottom-Left Round FDD Activity LED + Housing */}
          <g shapeRendering="geometricPrecision">
            <circle cx="10.5" cy="13.5" r="3" fill="var(--craft-fdd-led-frame)" />
            <circle cx="10.5" cy="13.5" r="2.2" fill="var(--craft-fdd-slot)" />
            <circle
              cx="10.5"
              cy="13.5"
              r="1.7"
              fill={
                fddState === 'syncing'
                  ? '#EF4444'
                  : fddState === 'active'
                    ? '#F97316'
                    : 'var(--craft-fdd-led-off)'
              }
              opacity={fddState === 'idle' ? 0.68 : 1}
            />
            {fddState !== 'idle' && (
              <circle
                cx="9.8"
                cy="12.8"
                r="0.6"
                fill={fddState === 'syncing' ? '#FCA5A5' : '#FDBA74'}
              />
            )}
          </g>

          {/* Crisp 3×5 Pixel Bitmap Silkscreen: F D D */}
          <g fill="var(--craft-fdd-silk)">
            {/* F */}
            <rect x="16" y="11" width="3" height="1" />
            <rect x="16" y="12" width="1" height="4" />
            <rect x="17" y="13" width="1" height="1" />
            {/* D */}
            <rect x="20" y="11" width="2" height="1" />
            <rect x="20" y="12" width="1" height="3" />
            <rect x="22" y="12" width="1" height="3" />
            <rect x="20" y="15" width="2" height="1" />
            {/* D */}
            <rect x="24" y="11" width="2" height="1" />
            <rect x="24" y="12" width="1" height="3" />
            <rect x="26" y="12" width="1" height="3" />
            <rect x="24" y="15" width="2" height="1" />
          </g>

          {/* Bottom-Right Chunky Pixel Eject Pushbutton */}
          <g className="group-active:translate-y-[1px]">
            <rect x="67" y="11" width="14" height="6" fill="var(--craft-ink-border)" />
            <rect x="68" y="12" width="12" height="4" fill="var(--craft-fdd-btn-bot)" />
            <rect x="68" y="12" width="12" height="2" fill="var(--craft-fdd-btn-top)" />
            <rect x="68" y="12" width="12" height="1" fill="var(--craft-bevel-hi)" />
            <rect x="68" y="12" width="1" height="4" fill="var(--craft-bevel-hi)" />
            {/* Crisp 5×3 Pixel Eject Pyramid ▲ */}
            <rect x="73" y="13" width="1" height="1" fill="var(--craft-fdd-eject-ink)" />
            <rect x="72" y="14" width="3" height="1" fill="var(--craft-fdd-eject-ink)" />
          </g>
        </svg>
      </button>

      {/* Bay Divider (10px total column seam) */}
      <div className="flex w-[10px] shrink-0 items-center justify-center" aria-hidden="true">
        <div className="h-9 w-[2px] bg-[var(--craft-divider)]" />
      </div>

      {/* Bay 2: 16-Bit Pixel-Art SCSI Hard Disk Drive Bezel (DH0:) on 84×20 integer grid */}
      <button
        type="button"
        onClick={triggerHardDriveClick}
        aria-label="DH0: Hard Disk — Open in Explorer"
        title={hddTooltip}
        className="group relative flex h-[42px] w-[168px] shrink-0 items-center justify-center overflow-hidden rounded-[3px] border-2 border-[var(--craft-ink-border)] bg-[var(--craft-fdd-chassis)] cursor-pointer"
      >
        <svg
          viewBox="0 0 84 20"
          width="168"
          height="40"
          shapeRendering="crispEdges"
          aria-hidden="true"
          className="pixelated block h-full w-full"
        >
          <defs>
            <pattern id="hdd-px-dither" width="2" height="2" patternUnits="userSpaceOnUse">
              <rect x="0" y="0" width="1" height="1" fill="var(--craft-fdd-face-bot)" />
              <rect x="1" y="1" width="1" height="1" fill="var(--craft-fdd-face-bot)" />
            </pattern>
            <pattern id="hdd-bay-dither" width="2" height="2" patternUnits="userSpaceOnUse">
              <rect x="0" y="0" width="1" height="1" fill="var(--craft-fdd-recess-top)" />
              <rect x="1" y="1" width="1" height="1" fill="var(--craft-fdd-recess-top)" />
            </pattern>
          </defs>

          {/* Stepped Pixel Faceplate Bands + 1px 16-Bit Bevel */}
          <rect x="0" y="0" width="84" height="20" fill="var(--craft-fdd-face-mid)" />
          <rect x="0" y="0" width="84" height="3" fill="var(--craft-fdd-face-top)" />
          <rect x="0" y="14" width="84" height="3" fill="url(#hdd-px-dither)" />
          <rect x="0" y="17" width="84" height="3" fill="var(--craft-fdd-face-bot)" />
          <rect x="0" y="0" width="84" height="1" fill="var(--craft-bevel-hi)" />
          <rect x="0" y="0" width="1" height="20" fill="var(--craft-bevel-hi)" />
          <rect x="0" y="19" width="84" height="1" fill="var(--craft-bevel-lo)" />
          <rect x="83" y="0" width="1" height="20" fill="var(--craft-bevel-lo)" />

          {/* Left Intake Cooling Louver Grille */}
          <rect x="4" y="3" width="18" height="14" fill="var(--craft-ink-border)" />
          <rect x="5" y="4" width="16" height="12" fill="var(--craft-fdd-recess-mid)" />
          <rect x="5" y="4" width="16" height="2" fill="url(#hdd-bay-dither)" />
          <rect x="4" y="17" width="18" height="1" fill="var(--craft-bevel-hi)" />
          {[5, 8, 11, 14].map((ly) => (
            <g key={ly}>
              <rect x="7" y={ly} width="12" height="1" fill="var(--craft-fdd-slot)" />
              <rect x="7" y={ly + 1} width="12" height="1" fill="var(--craft-bevel-hi)" opacity="0.45" />
            </g>
          ))}

          {/* Center Recessed SCSI Nameplate & Pixel Platter Bay */}
          <rect x="25" y="3" width="36" height="14" fill="var(--craft-ink-border)" />
          <rect x="26" y="4" width="34" height="12" fill="var(--craft-fdd-recess-mid)" />
          <rect x="25" y="17" width="36" height="1" fill="var(--craft-bevel-hi)" />

          {/* Inner Mounted SCSI Plate */}
          <rect x="27" y="5" width="32" height="10" fill="var(--craft-fdd-btn-bot)" />
          <rect x="27" y="5" width="32" height="5" fill="var(--craft-fdd-btn-top)" />
          <rect x="27" y="5" width="32" height="1" fill="var(--craft-bevel-hi)" />
          {/* 4 Corner Pixel Screw Heads */}
          <rect x="28" y="6" width="1" height="1" fill="var(--craft-fdd-silk)" />
          <rect x="57" y="6" width="1" height="1" fill="var(--craft-fdd-silk)" />
          <rect x="28" y="13" width="1" height="1" fill="var(--craft-fdd-silk)" />
          <rect x="57" y="13" width="1" height="1" fill="var(--craft-fdd-silk)" />

          {/* Dark Phosphor Readout Window */}
          <rect x="30" y="6" width="26" height="8" fill="var(--craft-fdd-led-frame)" />
          <rect x="31" y="7" width="24" height="6" fill="var(--craft-fdd-slot)" />

          {/* Pixel-Art Octagonal Harddisk Platter + Spindle + Read Arm */}
          <g fill="var(--craft-bay-screen-trace)">
            <rect x="33" y="8" width="3" height="1" />
            <rect x="32" y="9" width="1" height="2" />
            <rect x="36" y="9" width="1" height="2" />
            <rect x="33" y="11" width="3" height="1" />
            <rect x="34" y="9" width="1" height="2" />
            <rect x="35" y="11" width="2" height="1" />
          </g>

          {/* Crisp 3×5 Pixel Bitmap Text: DH0: */}
          <g fill="var(--craft-bay-screen-text)">
            {/* D */}
            <rect x="39" y="8" width="2" height="1" />
            <rect x="39" y="9" width="1" height="2" />
            <rect x="41" y="9" width="1" height="2" />
            <rect x="39" y="11" width="2" height="1" />
            {/* H */}
            <rect x="43" y="8" width="1" height="4" />
            <rect x="45" y="8" width="1" height="4" />
            <rect x="44" y="9" width="1" height="1" />
            {/* 0 */}
            <rect x="47" y="8" width="3" height="1" />
            <rect x="47" y="9" width="1" height="2" />
            <rect x="49" y="9" width="1" height="2" />
            <rect x="47" y="11" width="3" height="1" />
            {/* : */}
            <rect x="51" y="9" width="1" height="1" />
            <rect x="51" y="11" width="1" height="1" />
          </g>

          {/* Right Centered Round HDD Activity LED + Bitmap Silkscreen (main Power LED sits left of FDD) */}
          <g shapeRendering="geometricPrecision">
            <circle cx="65.8" cy="9.5" r="2.8" fill="var(--craft-fdd-led-frame)" />
            <circle cx="65.8" cy="9.5" r="2" fill="var(--craft-fdd-slot)" />
            <circle
              cx="65.8"
              cy="9.5"
              r="1.55"
              fill={
                hddState === 'syncing'
                  ? '#EF4444'
                  : hddState === 'active'
                    ? '#F97316'
                    : 'var(--craft-fdd-led-off)'
              }
              opacity={hddState === 'idle' ? 0.68 : 1}
            />
            {hddState !== 'idle' && (
              <circle
                cx="65.2"
                cy="8.9"
                r="0.55"
                fill={hddState === 'syncing' ? '#FCA5A5' : '#FDBA74'}
              />
            )}
          </g>
          {/* Crisp Pixel Silkscreen: H D D */}
          <g fill="var(--craft-fdd-silk)">
            {/* H (3x5) */}
            <rect x="70" y="7" width="1" height="5" />
            <rect x="72" y="7" width="1" height="5" />
            <rect x="71" y="9" width="1" height="1" />
            {/* D (3x5) */}
            <rect x="74" y="7" width="2" height="1" />
            <rect x="74" y="8" width="1" height="3" />
            <rect x="76" y="8" width="1" height="3" />
            <rect x="74" y="11" width="2" height="1" />
            {/* D (3x5) */}
            <rect x="78" y="7" width="2" height="1" />
            <rect x="78" y="8" width="1" height="3" />
            <rect x="80" y="8" width="1" height="3" />
            <rect x="78" y="11" width="2" height="1" />
          </g>
        </svg>
      </button>
    </div>
  );
}
