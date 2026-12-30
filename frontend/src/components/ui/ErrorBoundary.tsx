import React from "react";

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || "Something went wrong.",
    };
  }

  componentDidCatch(error: Error) {
    // Keep production diagnostics concise and avoid logging user data
    console.error("RISE OS UI error:", error?.name || "Error");
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: "" });
    window.location.assign("/");
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] flex items-center justify-center p-6 bg-[var(--bg)] text-[var(--ink)]">
          <div className="surface-card max-w-sm w-full rounded-[24px] p-6 text-left space-y-4">
            <h1 className="font-display text-xl font-bold">Rise OS hit an unexpected error</h1>
            <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
              Your saved data is safe on the server. Tap below to reload the workspace.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="pressable inline-flex items-center justify-center h-11 px-5 rounded-full bg-[var(--accent)] text-[var(--on-accent)] text-sm font-semibold cursor-pointer"
            >
              Reload Rise OS
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
