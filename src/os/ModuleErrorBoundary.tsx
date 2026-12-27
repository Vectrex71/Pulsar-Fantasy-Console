import { Component, type ErrorInfo, type ReactNode } from 'react';
import { forceReloadFreshApp, isChunkLoadError } from './appRegistry';

interface ModuleErrorBoundaryProps {
  moduleName: string;
  onClose: () => void;
  children: ReactNode;
}

interface ModuleErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

// Per-window isolation boundary so one crashing module never brings down PULSAR
export class ModuleErrorBoundary extends Component<
  ModuleErrorBoundaryProps,
  ModuleErrorBoundaryState
> {
  state: ModuleErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): ModuleErrorBoundaryState {
    return { hasError: true, errorMessage: error.message || 'Module failed to render.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`PULSAR Module "${this.props.moduleName}" error:`, error, info);
  }

  render() {
    if (this.state.hasError) {
      const staleChunk = isChunkLoadError(this.state.errorMessage);
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center">
          <p className="text-xs font-bold text-[var(--craft-text)]">
            {staleChunk
              ? `${this.props.moduleName} needs a reload after an update`
              : `${this.props.moduleName} stopped unexpectedly`}
          </p>
          <p className="neu-inset-sm max-w-xs p-2 font-mono-tech text-[10px] text-[var(--craft-danger)]">
            {this.state.errorMessage.slice(0, 140)}
          </p>
          <div className="flex items-center gap-2">
            {staleChunk ? (
              <button
                type="button"
                onClick={() => forceReloadFreshApp()}
                className="neu-btn px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Reload App
              </button>
            ) : (
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, errorMessage: '' })}
                className="neu-btn px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Retry Module
              </button>
            )}
            <button
              type="button"
              onClick={this.props.onClose}
              className="neu-btn px-3 py-1.5 text-xs font-medium text-[var(--craft-danger)] cursor-pointer"
            >
              Close Window
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
