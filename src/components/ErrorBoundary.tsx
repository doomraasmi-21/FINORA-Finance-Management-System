import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      let displayDetail = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage) as { error?: string; operationType?: string; path?: string };
        if (parsed && parsed.error) {
          displayDetail = `${parsed.error}${parsed.path ? ` (${parsed.operationType ?? 'operation'} at ${parsed.path})` : ''}`;
        }
      } catch {
        // Use plain message if not structured JSON
      }

      return (
        <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center p-6 text-[#0F2942]">
          <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-[#0F2942]">FINORA – Data Synchronization Notice</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              A database operation could not be completed. Your existing saved data remains safe.
            </p>
            <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-800 break-words font-mono-num">
              {displayDetail}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-semibold bg-[#0F2942] text-white rounded-md hover:bg-[#163A5C]"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
