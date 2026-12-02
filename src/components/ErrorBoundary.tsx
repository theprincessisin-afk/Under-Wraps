import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = 'Something unexpected happened while loading your gifting board.';
    if (error.message.includes('Quota exceeded')) {
      readable = 'Daily database read limit reached. Quota resets tomorrow.';
    } else if (error.message.includes('Missing or insufficient permissions')) {
      readable = 'You do not have permission to view or change that record.';
    } else if (error.message.includes('client is offline')) {
      readable = 'Under Wraps requires an active internet connection.';
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Under Wraps ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--uw-bg)] text-[var(--uw-text)]">
          <div className="max-w-md w-full rounded-2xl bg-[var(--uw-surface)] border border-[var(--uw-border)] p-8 text-center shadow-sm">
            <h1 className="text-xl font-bold mb-2">Unable to continue</h1>
            <p className="text-sm text-[var(--uw-text-muted)] mb-6">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[var(--uw-primary)] text-[var(--uw-primary-fg)] text-sm font-semibold hover:opacity-95 transition-opacity"
            >
              Reload Under Wraps
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
