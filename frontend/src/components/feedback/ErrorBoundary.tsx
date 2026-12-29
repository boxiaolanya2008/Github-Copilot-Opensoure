import { Component, type ErrorInfo, type ReactNode } from 'react';
import './feedback.css';

export interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode | ((error: Error, reset: () => void) => ReactNode);
  onError?: (error: Error, info: ErrorInfo) => void;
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
    this.props.onError?.(error, info);
  }

  reset = (): void => {
    this.setState({ error: null });
  };

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    const { fallback } = this.props;
    if (typeof fallback === 'function') return fallback(error, this.reset);
    if (fallback) return fallback;
    return (
      <div className="feedback-error-state" role="alert">
        <h2 className="feedback-error-state-title">Something went wrong</h2>
        <p className="feedback-error-state-description">{error.message || 'An unexpected error occurred.'}</p>
        <div className="feedback-error-state-actions">
          <button type="button" className="ui-btn ui-btn--primary" onClick={this.reset}>
            Try again
          </button>
        </div>
      </div>
    );
  }
}
