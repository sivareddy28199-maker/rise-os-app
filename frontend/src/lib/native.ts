import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { Keyboard } from "@capacitor/keyboard";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Network } from "@capacitor/network";
import { SplashScreen } from "@capacitor/splash-screen";
import { StatusBar, Style } from "@capacitor/status-bar";

export const isNativeAndroid = () =>
  Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

/** Configure native Android status bar colors to match Rise OS light/dark theme. */
export async function syncNativeStatusBar(theme: "light" | "dark"): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setBackgroundColor({
      color: theme === "dark" ? "#171614" : "#f5f1e8",
    });
    // Style.Dark = light icons (for dark bg); Style.Light = dark icons (for light bg)
    await StatusBar.setStyle({
      style: theme === "dark" ? Style.Dark : Style.Light,
    });
  } catch {
    // Ignore on emulators/environments without status bar control
  }
}

/** Hide native splash screen cleanly once web UI has painted. */
export async function hideNativeSplash(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await SplashScreen.hide({ fadeOutDuration: 180 });
  } catch {
    // Ignore if already hidden
  }
}

/**
 * Initialize Android hardware back button, keyboard safe-scrolling, and
 * foreground/network callbacks for reliable online/offline synchronization.
 */
export function initNativeLifecycle(options: {
  onResume?: () => void;
  onNetworkChange?: (connected: boolean) => void;
}): () => void {
  if (!isNativeAndroid()) return () => {};

  const handles: Array<{ remove: () => Promise<void> }> = [];

  CapApp.addListener("backButton", ({ canGoBack }) => {
    if (canGoBack && window.history.length > 1) {
      window.history.back();
    } else {
      CapApp.exitApp();
    }
  }).then((h) => handles.push(h));

  if (options.onResume) {
    CapApp.addListener("appStateChange", ({ isActive }) => {
      if (isActive) options.onResume?.();
    }).then((h) => handles.push(h));
  }

  if (options.onNetworkChange) {
    Network.getStatus()
      .then((s) => options.onNetworkChange?.(s.connected))
      .catch(() => {});
    Network.addListener("networkStatusChange", (s) => {
      options.onNetworkChange?.(s.connected);
    }).then((h) => handles.push(h));
  }

  Keyboard.addListener("keyboardDidShow", () => {
    const active = document.activeElement as HTMLElement | null;
    if (active && typeof active.scrollIntoView === "function") {
      active.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }).then((h) => handles.push(h));

  return () => {
    handles.forEach((h) => {
      h.remove().catch(() => {});
    });
  };
}

/** Request Android 13+ POST_NOTIFICATIONS runtime permission safely. */
export async function requestNativeNotificationPermission(): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const current = await LocalNotifications.checkPermissions();
    if (current.display === "granted") return true;
    const requested = await LocalNotifications.requestPermissions();
    return requested.display === "granted";
  } catch {
    return false;
  }
}

/** Schedule a daily local notification on Android (no server push required). */
export async function scheduleDailyStudyReminder(options: {
  id: number;
  title: string;
  body: string;
  hour: number;
  minute: number;
}): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    const ok = await requestNativeNotificationPermission();
    if (!ok) return false;
    await LocalNotifications.schedule({
      notifications: [
        {
          id: options.id,
          title: options.title,
          body: options.body,
          schedule: {
            on: { hour: options.hour, minute: options.minute },
            repeats: true,
            allowWhileIdle: false,
          },
          smallIcon: "ic_stat_rise_os",
          iconColor: "#ffb547",
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}
