import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Film,
  Layers,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { SpriteAnimClip } from '../../../types/craft';
import { MAX_SPRITE_ANIM_STATES, MAX_SPRITE_FRAMES } from '../../../types/craft';
import {
  blitBufferToImageData,
  compositeLayersToBuffer,
  type PaintLayer,
} from './paintEngine';

interface PaintAnimationBarProps {
  mode?: 'sprite' | 'tile';
  frames: PaintLayer[][];
  activeFrameIndex: number;
  animStates: SpriteAnimClip[];
  activeStateId: string;
  canvasW: number;
  canvasH: number;
  isPlaying: boolean;
  onionSkin: boolean;
  onSelectState: (stateId: string) => void;
  onAddState: (name: string) => void;
  onAddStarterSet: () => void;
  onRenameState: (stateId: string, name: string) => void;
  onDeleteState: (stateId: string) => void;
  onUpdateActiveStateMeta: (patch: { fps?: number; loop?: boolean }) => void;
  onSelectFrame: (index: number) => void;
  onAddFrame: () => void;
  onDuplicateFrame: () => void;
  onDeleteFrame: () => void;
  onTogglePlay: () => void;
  onToggleOnionSkin: () => void;
}

const FPS_OPTIONS = [2, 3, 4, 6, 8, 10, 12, 14, 16, 20, 24] as const;
const PRESET_STATE_NAMES = ['Idle', 'Walk', 'Attack', 'Hit', 'Death', 'Jump', 'Run'] as const;

function FrameThumbCanvas({
  layers,
  width,
  height,
}: {
  layers: PaintLayer[];
  width: number;
  height: number;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const flat = compositeLayersToBuffer(layers, width, height);
    const img = ctx.createImageData(width, height);
    blitBufferToImageData(flat, img);
    ctx.putImageData(img, 0, 0);
  }, [layers, width, height]);

  const isWideSheet = width > height * 1.5;

  return (
    <canvas
      ref={ref}
      style={{ imageRendering: 'pixelated' }}
      className={`h-5 shrink-0 border border-[#17161C] bg-[#1A1D26] object-contain ${
        isWideSheet ? 'w-10' : 'w-5'
      }`}
    />
  );
}

export function PaintAnimationBar({
  mode = 'sprite',
  frames,
  activeFrameIndex,
  animStates,
  activeStateId,
  canvasW,
  canvasH,
  isPlaying,
  onionSkin,
  onSelectState,
  onAddState,
  onAddStarterSet,
  onRenameState,
  onDeleteState,
  onUpdateActiveStateMeta,
  onSelectFrame,
  onAddFrame,
  onDuplicateFrame,
  onDeleteFrame,
  onTogglePlay,
  onToggleOnionSkin,
}: PaintAnimationBarProps) {
  const isTileMode = mode === 'tile';
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [customStateName, setCustomStateName] = useState('');
  const [renamingStateId, setRenamingStateId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const menuRef = useRef<HTMLDivElement | null>(null);

  const activeClip =
    animStates.find((s) => s.id === activeStateId) ??
    animStates[0] ?? {
      id: 'idle',
      name: 'Idle',
      startFrame: 0,
      endFrame: Math.max(0, frames.length - 1),
      fps: isTileMode ? 4 : 8,
      loop: true,
    };

  const clipStart = isTileMode ? 0 : Math.max(0, Math.min(frames.length - 1, activeClip.startFrame));
  const clipEnd = isTileMode
    ? Math.max(0, frames.length - 1)
    : Math.max(clipStart, Math.min(frames.length - 1, activeClip.endFrame));
  const clipFrames = frames.slice(clipStart, clipEnd + 1);
  const existingNamesLower = new Set(animStates.map((s) => s.name.trim().toLowerCase()));

  useEffect(() => {
    if (!showAddMenu) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowAddMenu(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [showAddMenu]);

  const submitCustomState = () => {
    const clean = customStateName.trim();
    if (!clean) return;
    onAddState(clean);
    setCustomStateName('');
    setShowAddMenu(false);
  };

  const commitRename = () => {
    if (!renamingStateId) return;
    const clean = renameDraft.trim();
    if (clean) {
      onRenameState(renamingStateId, clean);
    }
    setRenamingStateId(null);
    setRenameDraft('');
  };

  return (
    <div className="neu-bar relative flex shrink-0 flex-col border-t-2 text-[var(--craft-text)] select-none">
      {/* Inline Add State Popover (Sprites only) */}
      {!isTileMode && showAddMenu && (
        <div
          ref={menuRef}
          className="neu-panel absolute bottom-full left-2 z-30 mb-1.5 flex w-[340px] max-w-[calc(100%-16px)] flex-col gap-2 border-2 border-[var(--craft-ink-border)] p-2.5 shadow-xl"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-pixel text-[9px] font-bold uppercase tracking-wide text-[var(--craft-text-muted)]">
              Add Animation State
            </span>
            <button
              type="button"
              onClick={() => setShowAddMenu(false)}
              aria-label="Close state menu"
              className="neu-btn flex h-5 w-5 items-center justify-center cursor-pointer"
            >
              <X size={11} />
            </button>
          </div>

          <div className="flex flex-wrap gap-1">
            {PRESET_STATE_NAMES.map((preset) => {
              const alreadyExists = existingNamesLower.has(preset.toLowerCase());
              return (
                <button
                  key={preset}
                  type="button"
                  disabled={
                    frames.length >= MAX_SPRITE_FRAMES ||
                    animStates.length >= MAX_SPRITE_ANIM_STATES
                  }
                  onClick={() => {
                    onAddState(preset);
                    setShowAddMenu(false);
                  }}
                  title={
                    alreadyExists
                      ? `Add another ${preset} variant`
                      : `Add ${preset} animation state`
                  }
                  className={`neu-btn h-[26px] px-2 font-pixel text-[9px] font-bold whitespace-nowrap cursor-pointer disabled:opacity-40 ${
                    alreadyExists ? 'opacity-70' : ''
                  }`}
                >
                  + {preset}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={
              frames.length >= MAX_SPRITE_FRAMES ||
              animStates.length >= MAX_SPRITE_ANIM_STATES
            }
            onClick={() => {
              onAddStarterSet();
              setShowAddMenu(false);
            }}
            className="neu-btn flex h-[28px] w-full items-center justify-center gap-1.5 px-2 font-pixel text-[9px] font-bold text-[var(--craft-accent-ink)] whitespace-nowrap cursor-pointer disabled:opacity-40"
          >
            <Sparkles size={11} />
            <span>Quick Set: Idle · Walk · Attack · Hit · Death</span>
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitCustomState();
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={customStateName}
              maxLength={24}
              onChange={(e) => setCustomStateName(e.target.value)}
              placeholder="Custom state (e.g. Cast, Fly)..."
              className="neu-inset-sm h-[28px] min-w-0 flex-1 px-2 font-mono-tech text-[11px] text-[var(--craft-text)]"
            />
            <button
              type="submit"
              disabled={!customStateName.trim()}
              className="neu-btn h-[28px] px-2.5 font-pixel text-[9px] font-bold whitespace-nowrap cursor-pointer disabled:opacity-40"
            >
              ADD
            </button>
          </form>
        </div>
      )}

      {/* Row 1: Animation States Strip & Per-State Settings (Sprites only) */}
      {!isTileMode && (
      <div className="flex h-[36px] items-center justify-between gap-2 border-b border-[var(--craft-border-soft)] px-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <span className="flex h-[24px] shrink-0 items-center gap-1 border-[1.5px] border-[var(--craft-ink-border)] bg-[var(--craft-titlebar-active)] px-2 font-pixel text-[9px] font-bold text-white whitespace-nowrap">
            <Film size={11} />
            <span className="hidden sm:inline">STATES</span>
          </span>

          <div className="craft-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-0.5">
            {animStates.map((clip) => {
              const isActive = clip.id === activeClip.id;
              const count = Math.max(1, clip.endFrame - clip.startFrame + 1);
              if (renamingStateId === clip.id) {
                return (
                  <div key={clip.id} className="flex shrink-0 items-center gap-1">
                    <input
                      type="text"
                      autoFocus
                      maxLength={24}
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename();
                        if (e.key === 'Escape') {
                          setRenamingStateId(null);
                          setRenameDraft('');
                        }
                      }}
                      className="neu-inset-sm h-[24px] w-24 px-1.5 font-mono-tech text-[10px] text-[var(--craft-text)]"
                    />
                    <button
                      type="button"
                      onClick={commitRename}
                      title="Save state name"
                      className="neu-btn flex h-[24px] w-[24px] items-center justify-center text-[var(--craft-success)] cursor-pointer"
                    >
                      <Check size={11} />
                    </button>
                  </div>
                );
              }
              return (
                <div key={clip.id} className="flex shrink-0 items-center">
                  <button
                    type="button"
                    onClick={() => onSelectState(clip.id)}
                    onDoubleClick={() => {
                      setRenamingStateId(clip.id);
                      setRenameDraft(clip.name);
                    }}
                    title={`${clip.name} (${count} ${count === 1 ? 'frame' : 'frames'} · ${clip.fps} FPS · ${clip.loop ? 'Loop' : 'Once'}). Double-click to rename.`}
                    className={`flex h-[24px] shrink-0 items-center gap-1.5 px-2 font-pixel text-[9px] font-bold whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'border-[1.5px] border-[var(--craft-ink-border)] bg-[var(--craft-accent)] text-white'
                        : 'neu-btn'
                    }`}
                  >
                    <span>{clip.name}</span>
                    <span className="font-mono-tech text-[9px] opacity-80 tabular-nums">
                      {count}f
                    </span>
                  </button>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => setShowAddMenu((v) => !v)}
              disabled={
                frames.length >= MAX_SPRITE_FRAMES ||
                animStates.length >= MAX_SPRITE_ANIM_STATES
              }
              title="Add animation state (Walk, Attack, Hit, Death, or custom)"
              className="neu-btn flex h-[24px] shrink-0 items-center gap-1 px-2 font-pixel text-[9px] font-bold whitespace-nowrap cursor-pointer disabled:opacity-40"
            >
              <Plus size={11} />
              <span>STATE</span>
            </button>
          </div>
        </div>

        {/* Right: Active State Metadata Controls */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setRenamingStateId(activeClip.id);
              setRenameDraft(activeClip.name);
            }}
            title={`Rename "${activeClip.name}" state`}
            aria-label="Rename Active State"
            className="neu-btn hidden h-[24px] w-[24px] items-center justify-center sm:flex cursor-pointer"
          >
            <Pencil size={10} />
          </button>

          <select
            value={activeClip.fps}
            onChange={(e) => onUpdateActiveStateMeta({ fps: Number(e.target.value) })}
            title={`Playback speed for ${activeClip.name}`}
            aria-label="State FPS"
            className="neu-inset-sm h-[24px] px-1.5 font-mono-tech text-[10px] font-semibold text-[var(--craft-text)] tabular-nums cursor-pointer"
          >
            {FPS_OPTIONS.map((v) => (
              <option key={v} value={v}>
                {v} FPS
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onUpdateActiveStateMeta({ loop: !activeClip.loop })}
            title={
              activeClip.loop
                ? 'Looping playback (e.g. Idle / Walk). Click for Play Once.'
                : 'Play once and stop on last frame (e.g. Attack / Hit / Death). Click for Loop.'
            }
            className={`flex h-[24px] shrink-0 items-center gap-1 px-2 font-pixel text-[9px] font-bold whitespace-nowrap cursor-pointer ${
              activeClip.loop
                ? 'border-[1.5px] border-[var(--craft-ink-border)] bg-[var(--craft-accent)] text-white'
                : 'neu-btn'
            }`}
          >
            <Repeat size={10} />
            <span>{activeClip.loop ? 'LOOP' : 'ONCE'}</span>
          </button>

          <button
            type="button"
            disabled={animStates.length <= 1}
            onClick={() => onDeleteState(activeClip.id)}
            title={`Delete "${activeClip.name}" state`}
            aria-label="Delete State"
            className="neu-btn flex h-[24px] w-[24px] items-center justify-center text-[var(--craft-danger)] disabled:opacity-35 cursor-pointer"
          >
            <Trash2 size={11} />
          </button>
        </div>
      </div>
      )}

      {/* Row 2: Transport, Onion Skin & Scoped Frame Strip */}
      <div className="flex h-[40px] items-center justify-between gap-2 px-2.5">
        <div className="flex shrink-0 items-center gap-1.5">
          {isTileMode && (
            <span className="flex h-[26px] shrink-0 items-center gap-1 border-[1.5px] border-[var(--craft-ink-border)] bg-[var(--craft-titlebar-active)] px-2 font-pixel text-[9px] font-bold text-white whitespace-nowrap">
              <Film size={11} />
              <span className="hidden sm:inline">TILE ANIM</span>
            </span>
          )}
          <button
            type="button"
            disabled={clipFrames.length <= 1}
            onClick={onTogglePlay}
            title={
              isPlaying
                ? isTileMode
                  ? 'Stop tile animation preview'
                  : `Stop "${activeClip.name}" preview`
                : isTileMode
                  ? 'Play tile animation preview'
                  : `Play "${activeClip.name}" preview`
            }
            aria-label={isPlaying ? 'Pause Animation' : 'Play Animation'}
            className={`flex h-[26px] w-[26px] items-center justify-center disabled:opacity-35 cursor-pointer ${
              isPlaying
                ? 'border-[1.5px] border-[var(--craft-ink-border)] bg-[var(--craft-success)] text-white'
                : 'neu-btn'
            }`}
          >
            {isPlaying ? <Pause size={11} /> : <Play size={11} />}
          </button>

          {isTileMode && (
            <select
              value={activeClip.fps}
              onChange={(e) => onUpdateActiveStateMeta({ fps: Number(e.target.value) })}
              title="Tile animation speed (FPS)"
              aria-label="Tile Animation FPS"
              className="neu-inset-sm h-[26px] px-1.5 font-mono-tech text-[10px] font-semibold text-[var(--craft-text)] tabular-nums cursor-pointer"
            >
              {FPS_OPTIONS.map((v) => (
                <option key={v} value={v}>
                  {v} FPS
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={onToggleOnionSkin}
            title={isTileMode ? 'Onion Skin (ghost previous tile frame)' : 'Onion Skin (ghost previous frame in this state)'}
            className={`flex h-[26px] items-center gap-1 px-2 font-pixel text-[9px] font-bold whitespace-nowrap cursor-pointer ${
              onionSkin
                ? 'border-[1.5px] border-[var(--craft-ink-border)] bg-[var(--craft-accent)] text-white'
                : 'neu-btn'
            }`}
          >
            <Layers size={11} />
            <span className="hidden md:inline">ONION</span>
          </button>
        </div>

        {/* Center: Active State Frame Strip */}
        <div className="craft-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
          {clipFrames.map((frameLayers, localIdx) => {
            const globalIdx = clipStart + localIdx;
            const isActive = globalIdx === activeFrameIndex;
            return (
              <button
                key={globalIdx}
                type="button"
                onClick={() => onSelectFrame(globalIdx)}
                title={`${activeClip.name} · Frame ${localIdx + 1}`}
                className={`flex h-[30px] shrink-0 items-center gap-1.5 px-2 font-pixel text-[9px] font-bold whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'border-[1.5px] border-[var(--craft-ink-border)] bg-[var(--craft-accent)] text-white'
                    : 'neu-btn'
                }`}
              >
                <FrameThumbCanvas layers={frameLayers} width={canvasW} height={canvasH} />
                <span className="tabular-nums">#{localIdx + 1}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Frame Actions within Active State */}
        <div className="flex shrink-0 items-center gap-1">
          <span className="hidden font-mono-tech text-[10px] text-[var(--craft-text-muted)] tabular-nums lg:inline">
            {frames.length}/{MAX_SPRITE_FRAMES}
          </span>
          <button
            type="button"
            disabled={frames.length >= MAX_SPRITE_FRAMES}
            onClick={onAddFrame}
            title={`Add blank frame to "${activeClip.name}"`}
            aria-label="Add Blank Frame"
            className="neu-btn flex h-[26px] items-center gap-1 px-2 font-pixel text-[9px] font-bold whitespace-nowrap disabled:opacity-35 cursor-pointer"
          >
            <Plus size={11} />
            <span className="hidden sm:inline">FRAME</span>
          </button>
          <button
            type="button"
            disabled={frames.length >= MAX_SPRITE_FRAMES}
            onClick={onDuplicateFrame}
            title={`Duplicate frame inside "${activeClip.name}"`}
            aria-label="Duplicate Frame"
            className="neu-btn flex h-[26px] w-[26px] items-center justify-center disabled:opacity-35 cursor-pointer"
          >
            <Copy size={11} />
          </button>
          <button
            type="button"
            disabled={clipFrames.length <= 1}
            onClick={onDeleteFrame}
            title={`Delete current frame from "${activeClip.name}"`}
            aria-label="Delete Frame"
            className="neu-btn flex h-[26px] w-[26px] items-center justify-center text-[var(--craft-danger)] disabled:opacity-35 cursor-pointer"
          >
            <Trash2 size={11} />
          </button>
        </div>
      </div>
    </div>
  );
}
