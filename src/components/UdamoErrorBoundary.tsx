import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class UdamoErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('UDAMO boundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--ud-bg)] text-[var(--ud-text)] flex items-center justify-center p-6">
          <div className="ud-card max-w-md w-full p-7 text-center space-y-4">
            <h1 className="text-xl font-bold">Something went wrong</h1>
            <p className="text-sm text-[var(--ud-text-muted)] leading-relaxed">
              We hit an unexpected issue while rendering your workspace. Try reloading the page.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="ud-btn-primary px-5 py-2.5 text-sm cursor-pointer"
            >
              Reload UDAMO
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
