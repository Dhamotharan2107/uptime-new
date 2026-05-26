import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home, Sparkles } from 'lucide-react';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false
  };

  public static getDerivedStateFromError(_: Error): State {
    // Update state so the next render will show the fallback UI.
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // You can log the error to an analytics service here
    console.error('Uncaught application error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0F0F1E] flex flex-col items-center justify-center p-6 text-center text-foreground">
          <div className="pointer-events-none fixed inset-0 overflow-hidden">
            <div className="absolute -left-16 top-8 h-48 w-48 rounded-full bg-pink-500/10 blur-3xl" />
            <div className="absolute right-[-3rem] top-24 h-56 w-56 rounded-full bg-purple-500/10 blur-3xl" />
          </div>

          <div className="relative z-10">
            <div className="w-24 h-24 bg-destructive/10 rounded-3xl flex items-center justify-center text-destructive mb-8 mx-auto animate-[pulse_2s_infinite]">
              <AlertTriangle size={48} />
            </div>
            
            <h1 className="text-3xl font-bold mb-3 tracking-tight flex items-center justify-center gap-2">
              Something went wrong 
              <Sparkles className="text-yellow-400 animate-pulse" size={28} />
            </h1>
            <p className="text-base text-muted mb-8 max-w-sm mx-auto leading-relaxed">
              The application encountered an unexpected error. Please try refreshing the page or returning to the dashboard.
            </p>

            <div className="flex flex-col w-full max-w-xs gap-4 mx-auto">
              <button
                onClick={() => window.location.reload()}
                className="flex items-center justify-center gap-2 w-full py-4 bg-gradient-to-r from-pink-400 to-purple-400 text-white rounded-2xl font-bold shadow-[0_8px_25px_rgba(244,114,182,0.3)] transition-all active:scale-95 hover:opacity-90"
              >
                <RefreshCw size={20} />
                Try Again
              </button>
              <button
                onClick={() => window.location.href = '/dashboard'}
                className="flex items-center justify-center gap-2 w-full py-4 bg-card/50 border border-white/10 text-foreground rounded-2xl font-bold backdrop-blur-md transition-all active:scale-95 hover:bg-card"
              >
                <Home size={20} />
                Back to Dashboard
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;