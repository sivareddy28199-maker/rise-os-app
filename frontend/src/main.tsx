import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { Toaster } from "sonner";
import { App } from "@/App";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { AuthProvider } from "@/lib/auth";
import { hideNativeSplash, initNativeLifecycle, syncNativeStatusBar } from "@/lib/native";
import { ThemeProvider, useTheme } from "@/lib/theme";
import "@fontsource/red-hat-text/600.css";
import "@fontsource/red-hat-text/700.css";
import "@fontsource/instrument-sans/400.css";
import "@fontsource/instrument-sans/500.css";
import "@fontsource/instrument-sans/600.css";
import "@fontsource/instrument-sans/700.css";
import "@fontsource/source-code-pro/600.css";
import "@/index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: "offlineFirst",
      retry: (failureCount, err) => {
        if (!navigator.onLine) return false;
        const status = (err as { status?: number })?.status;
        if (status && status >= 400 && status < 500) return false;
        return failureCount < 1;
      },
      staleTime: 20_000,
      gcTime: 30 * 60_000,
      refetchOnReconnect: true,
    },
    mutations: {
      networkMode: "online",
    },
  },
});

function NativeBridge() {
  const { resolvedTheme } = useTheme();
  React.useEffect(() => {
    void syncNativeStatusBar(resolvedTheme);
  }, [resolvedTheme]);
  React.useEffect(() => {
    void hideNativeSplash();
    return initNativeLifecycle({
      onResume: () => {
        queryClient.invalidateQueries({ refetchType: "active" }).catch(() => {});
      },
      onNetworkChange: (connected) => {
        if (connected) {
          queryClient.invalidateQueries({ refetchType: "active" }).catch(() => {});
        }
      },
    });
  }, []);
  return null;
}

function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Toaster
      position="top-center"
      theme={resolvedTheme}
      gap={10}
      duration={3600}
      visibleToasts={3}
      swipeDirections={["left", "right", "top"]}
      offset={{ top: "max(env(safe-area-inset-top, 0px), 16px)" }}
      mobileOffset={{
        top: "max(env(safe-area-inset-top, 0px), 14px)",
        left: 16,
        right: 16,
      }}
      closeButton
      icons={{
        success: (
          <span className="rise-toast__icon rise-toast__icon--success">
            <CheckCircle2 className="h-[17px] w-[17px]" strokeWidth={2.2} />
          </span>
        ),
        error: (
          <span className="rise-toast__icon rise-toast__icon--error">
            <XCircle className="h-[17px] w-[17px]" strokeWidth={2.2} />
          </span>
        ),
        warning: (
          <span className="rise-toast__icon rise-toast__icon--warning">
            <AlertTriangle className="h-[17px] w-[17px]" strokeWidth={2.2} />
          </span>
        ),
        info: (
          <span className="rise-toast__icon rise-toast__icon--info">
            <Info className="h-[17px] w-[17px]" strokeWidth={2.2} />
          </span>
        ),
      }}
      toastOptions={{
        classNames: {
          toast: "rise-toast",
          title: "rise-toast__title",
          description: "rise-toast__desc",
          closeButton: "rise-toast__close",
        },
      }}
    />
  );
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Service worker registration skipped on unsupported origins
    });
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <NativeBridge />
          <AuthProvider>
            <App />
            <ThemedToaster />
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
