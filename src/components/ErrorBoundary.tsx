import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Something unexpected happened.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Learn to Code ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let displayMsg = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          displayMsg = `Cloud sync encountered a permission or connection issue (${parsed.operationType || 'sync'}): ${parsed.error}`;
        }
      } catch {
        // Plain message
      }

      return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-6 shadow-sm">
            <h1 className="text-xl font-bold text-[var(--ink)] mb-2">Something hit a snag</h1>
            <p className="text-sm text-[var(--dim)] mb-4 leading-relaxed">{displayMsg}</p>
            <p className="text-xs text-[var(--dim)] mb-5">
              Your local lesson progress is kept safe in your browser. Reloading usually clears temporary sync issues.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-primary text-sm"
            >
              Reload Learn to Code
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
