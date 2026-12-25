import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class CraftErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected workstation error.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('PULSAR ErrorBoundary caught:', error, info);
  }

  private handleReboot = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          onClick={this.handleReboot}
          className="flex h-screen w-screen flex-col items-center justify-start bg-black pt-10 px-6 text-[#ff2b2b] select-none cursor-pointer"
        >
          <div className="guru-meditation-box w-full max-w-2xl border-[6px] border-[#ff1e1e] bg-black px-6 py-5 text-center shadow-[0_0_0_4px_#000000]">
            <p className="font-pixel text-[13px] tracking-[0.12em] text-[#ff2b2b] sm:text-[15px]">
              Software Failure. Press left mouse button to continue.
            </p>
            <p className="mt-3 font-pixel text-[12px] tracking-[0.14em] text-[#ff2b2b] tabular-nums">
              Guru Meditation #00000004.00000010
            </p>
            <p className="mt-4 border-t-2 border-[#ff1e1e]/35 pt-3 font-mono-tech text-[11px] break-all text-[#ff8a8a]">
              {this.state.message.slice(0, 260)}
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                this.handleReboot();
              }}
              className="mt-4 border-2 border-[#ff1e1e] bg-black px-4 py-1.5 font-pixel text-[10px] font-bold tracking-wider text-[#ff2b2b] hover:bg-[#ff1e1e] hover:text-black cursor-pointer"
            >
              REBOOT PULSAR
            </button>
          </div>
          <p className="mt-4 font-mono-tech text-[10px] text-[#ff2b2b]/65">
            Your local cartridge data remains safe.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}
