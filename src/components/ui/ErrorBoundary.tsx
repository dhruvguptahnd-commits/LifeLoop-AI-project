import React from 'react';
import { RefreshCw, Zap } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'An unexpected UI error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-ll-bg flex items-center justify-center p-6">
          <div className="ll-glass-card-strong max-w-md w-full p-8 text-center flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--ll-danger-bg)] text-ll-danger flex items-center justify-center">
              <Zap className="w-6 h-6" />
            </div>
            <h1 className="font-display font-bold text-xl text-ll-navy">Something went off-loop</h1>
            <p className="text-sm text-ll-muted">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="ll-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              Reload LifeLoop AI
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
