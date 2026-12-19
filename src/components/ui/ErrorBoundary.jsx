import React from 'react';
import { Button } from './Button';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
          <p className="text-xs font-mono uppercase tracking-widest text-[#C2410C] mb-2">
            Something went wrong
          </p>
          <h2 className="font-serif text-3xl font-semibold text-[#141413] dark:text-[#F2F0EC]">
            Unexpected application error
          </h2>
          <p className="mt-2 text-sm text-[#5C5A55] dark:text-[#A3A098] max-w-md">
            {this.state.error?.message || 'Please reload the page and try again.'}
          </p>
          <Button className="mt-5" onClick={() => window.location.reload()}>
            Reload Page
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
