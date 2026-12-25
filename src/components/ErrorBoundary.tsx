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
    return {
      hasError: true,
      message: error?.message || 'Er is een onverwachte fout opgetreden.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Het Vrije Filmhuis ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090706] text-[#f5efe6] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#16110e] border border-[#332922] rounded-xl p-6 space-y-4">
            <h1 className="font-serif-cinema text-2xl text-[#e2b659]">
              Projectie tijdelijk onderbroken
            </h1>
            <p className="text-sm text-[#b5a795] leading-relaxed">
              Er trad een fout op bij het laden of synchroniseren van de gegevens. Je lokale
              filmarchief in IndexedDB blijft bewaard.
            </p>
            <pre className="text-xs font-mono-cinema bg-[#090706] border border-[#332922] rounded-lg p-3 overflow-auto max-h-40 text-[#b5a795]">
              {this.state.message}
            </pre>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-4 py-2 bg-[#e2b659] text-[#090706] font-medium text-sm rounded-lg hover:bg-[#ecd088] transition-colors cursor-pointer"
            >
              Herlaad het theater
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
