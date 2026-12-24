import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected rendering error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-20 max-w-lg rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-soft dark:border-rose-500/30 dark:bg-navy-900">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Something went wrong</h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{this.state.message}</p>
          <button
            className="btn-primary mt-6"
            onClick={() => {
              this.setState({ hasError: false, message: '' });
              window.location.href = '/';
            }}
          >
            <RotateCcw className="h-4 w-4" />
            Return Home
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
