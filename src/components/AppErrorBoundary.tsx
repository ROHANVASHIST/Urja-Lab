import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error captured for graceful UI recovery
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen w-full items-center justify-center bg-[#f4f6f9] p-6 text-slate-900">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-wide text-blue-700">
              Urja Lab
            </div>
            <h1 className="mt-1.5 text-lg font-bold text-slate-900">
              Workspace failed to render
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {this.state.error.message || 'An unexpected rendering or module loading error occurred.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-md bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                Reload Preview
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    window.location.hash = '';
                  } catch {
                    // ignore
                  }
                  window.location.reload();
                }}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Reset URL State
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
