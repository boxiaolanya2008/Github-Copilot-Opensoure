import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[shell] Unhandled render error', error, info.componentStack);
  }

  private handleRetry = (): void => {
    this.setState({ error: null });
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="shell-crash" role="alert">
        <div className="shell-crash-card">
          <span className="shell-crash-mark" aria-hidden="true">
            ◈
          </span>
          <h1>Something went wrong</h1>
          <p>Copilot Desktop ran into an unexpected error while rendering this view.</p>
          <pre className="shell-crash-detail">{error.message}</pre>
          <div className="shell-crash-actions">
            <button type="button" className="ui-btn" onClick={this.handleRetry}>
              Try again
            </button>
            <button type="button" className="ui-btn ui-btn--primary" onClick={this.handleReload}>
              Reload app
            </button>
          </div>
        </div>
      </div>
    );
  }
}
