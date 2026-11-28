import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

interface ErrorBoundaryState {
  error: Error | null;
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[OpenGravity RootErrorBoundary]', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-screen w-screen items-center justify-center bg-[#262624] p-6 text-[#ECEAE4]">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#30302E] p-6 shadow-2xl">
            <h1 className="font-serif text-lg font-medium">OpenGravity encountered a UI error</h1>
            <p className="mt-2 break-words rounded-lg bg-black/30 p-3 font-mono text-xs text-red-300">
              {this.state.error.message || String(this.state.error)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-xl bg-[#D97757] px-4 py-2 text-xs font-medium text-white hover:opacity-90"
            >
              Reload OpenGravity
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </React.StrictMode>
);
