import { useState } from 'react';
import { CheckSquare, Lightbulb, RotateCcw, Square } from 'lucide-react';
import type { AppId } from '../../../types/craft';
import { HelpAppIcon } from './HelpAppIcon';
import { HELP_TUTORIAL_STEPS } from './content';

const TUTORIAL_PROGRESS_KEY = 'pulsar_help_tutorial_done_v1';

function loadDoneIds(): string[] {
  try {
    const raw = window.localStorage.getItem(TUTORIAL_PROGRESS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

interface HelpTutorialViewProps {
  onOpenApp?: (id: AppId) => void;
}

export function HelpTutorialView({ onOpenApp }: HelpTutorialViewProps) {
  const [doneIds, setDoneIds] = useState<string[]>(loadDoneIds);
  const doneSet = new Set(doneIds);
  const progressPct = Math.round((doneIds.length / HELP_TUTORIAL_STEPS.length) * 100);

  const toggleStep = (id: string) => {
    setDoneIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        window.localStorage.setItem(TUTORIAL_PROGRESS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const resetProgress = () => {
    setDoneIds([]);
    try {
      window.localStorage.removeItem(TUTORIAL_PROGRESS_KEY);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--craft-divider)] pb-3">
        <div>
          <h1 className="font-pixel text-[14px] font-bold text-[var(--craft-text)]">
            Quick-Start Tutorial
          </h1>
          <p className="mt-1 font-mono-tech text-[11.5px] text-[var(--craft-text-muted)]">
            Build, play, back up, and share your first PULSAR game in 6 guided steps.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono-tech text-[11px] font-bold text-[var(--craft-accent)]">
            {doneIds.length}/{HELP_TUTORIAL_STEPS.length} ({progressPct}%)
          </span>
          {doneIds.length > 0 && (
            <button
              type="button"
              onClick={resetProgress}
              className="neu-btn inline-flex items-center gap-1 px-2 py-1 font-mono-tech text-[10px] cursor-pointer"
            >
              <RotateCcw size={11} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </header>

      <div className="h-2 w-full overflow-hidden rounded bg-[var(--craft-surface-alt)] ring-1 ring-[var(--craft-divider)]">
        <div
          className="h-full bg-[var(--craft-accent)] transition-all duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="space-y-3">
        {HELP_TUTORIAL_STEPS.map((step) => {
          const isDone = doneSet.has(step.id);
          return (
            <article
              key={step.id}
              className={`neu-inset-sm space-y-2.5 p-3.5 transition-opacity ${
                isDone ? 'opacity-80' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => toggleStep(step.id)}
                  className="flex items-start gap-2 text-left cursor-pointer"
                >
                  {isDone ? (
                    <CheckSquare size={15} className="mt-0.5 shrink-0 text-[var(--craft-accent)]" />
                  ) : (
                    <Square size={15} className="mt-0.5 shrink-0 text-[var(--craft-text-muted)]" />
                  )}
                  <div>
                    <h2
                      className={`font-pixel text-[11px] font-bold ${
                        isDone ? 'line-through text-[var(--craft-text-muted)]' : 'text-[var(--craft-text)]'
                      }`}
                    >
                      Step {step.stepNumber}: {step.title}
                    </h2>
                    <p className="mt-0.5 font-mono-tech text-[11px] text-[var(--craft-text-muted)]">
                      {step.summary}
                    </p>
                  </div>
                </button>

                {step.appId && onOpenApp && (
                  <button
                    type="button"
                    onClick={() => onOpenApp(step.appId!)}
                    className="neu-btn inline-flex shrink-0 items-center gap-1.5 px-2.5 py-1 font-mono-tech text-[10.5px] font-semibold cursor-pointer"
                  >
                    <HelpAppIcon appId={step.appId} size="xs" />
                    <span>{step.actionLabel ?? 'Open'}</span>
                  </button>
                )}
              </div>

              <ol className="list-decimal space-y-1 pl-9 font-mono-tech text-[11.5px] leading-relaxed text-[var(--craft-text)]">
                {step.instructions.map((line, idx) => (
                  <li key={idx}>{line}</li>
                ))}
              </ol>

              <div className="ml-6 flex items-start gap-1.5 rounded bg-[var(--craft-surface-alt)]/70 px-2.5 py-1.5 font-mono-tech text-[10.5px] text-[var(--craft-text-muted)]">
                <Lightbulb size={12} className="mt-0.5 shrink-0 text-[var(--craft-accent)]" />
                <span>{step.tip}</span>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
