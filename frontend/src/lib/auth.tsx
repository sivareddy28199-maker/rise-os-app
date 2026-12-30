import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, setNativeBearerToken, setUnauthorizedHandler } from "@/lib/api";
import {
  clearSecureSessionToken,
  isNativeAndroid,
  loadSecureSessionToken,
  saveSecureSessionToken,
} from "@/lib/native";
import { useTheme } from "@/lib/theme";
import type { ProfilePayload, User, UserTargets } from "@/types/api";

interface AuthCtx {
  user: User | null;
  targets: UserTargets | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, timezone?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  applyProfile: (p: ProfilePayload) => void;
  updateSessionToken: (token: string | null | undefined) => Promise<void>;
}

const AuthContext = createContext<AuthCtx | null>(null);

function clearApiCache() {
  try {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.controller?.postMessage({ type: "CLEAR_API_CACHE" });
    }
    if (typeof caches !== "undefined") {
      caches.delete("rise-os-api-v1").catch(() => {});
    }
  } catch {
    // ignore environments without Cache API
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [targets, setTargets] = useState<UserTargets | null>(null);
  const [loading, setLoading] = useState(true);
  const qc = useQueryClient();
  const { setTheme, setGlassMode } = useTheme();

  const updateSessionToken = useCallback(async (token: string | null | undefined) => {
    if (!isNativeAndroid()) return;
    if (token) {
      setNativeBearerToken(token);
      await saveSecureSessionToken(token);
    } else {
      setNativeBearerToken(null);
      await clearSecureSessionToken();
    }
  }, []);

  const applyProfile = useCallback(
    (p: ProfilePayload) => {
      setUser(p.user);
      setTargets(p.targets);
      if (p.targets?.theme === "light" || p.targets?.theme === "dark" || p.targets?.theme === "system") {
        setTheme(p.targets.theme);
      }
      if (p.targets?.glass_mode) setGlassMode(p.targets.glass_mode);
    },
    [setTheme, setGlassMode]
  );

  const refreshProfile = useCallback(async () => {
    try {
      if (isNativeAndroid()) {
        const storedToken = await loadSecureSessionToken();
        setNativeBearerToken(storedToken);
        if (!storedToken) {
          setUser(null);
          setTargets(null);
          return;
        }
      }
      const data = await api.get<ProfilePayload>("/api/auth/me");
      applyProfile(data);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (isNativeAndroid() && (status === 401 || status === 403)) {
        setNativeBearerToken(null);
        await clearSecureSessionToken();
      }
      setUser(null);
      setTargets(null);
    } finally {
      setLoading(false);
    }
  }, [applyProfile]);

  useEffect(() => {
    void refreshProfile();
    setUnauthorizedHandler(() => {
      setUser(null);
      setTargets(null);
      setNativeBearerToken(null);
      void clearSecureSessionToken();
      qc.clear();
      clearApiCache();
    });
    return () => setUnauthorizedHandler(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = async (email: string, password: string) => {
    clearApiCache();
    const data = await api.post<ProfilePayload>("/api/auth/login", { email, password });
    await updateSessionToken(data.access_token);
    qc.clear();
    applyProfile(data);
  };

  const register = async (name: string, email: string, password: string, timezone = "Asia/Kolkata") => {
    clearApiCache();
    const data = await api.post<ProfilePayload>("/api/auth/register", {
      name,
      email,
      password,
      timezone,
    });
    await updateSessionToken(data.access_token);
    qc.clear();
    applyProfile(data);
  };

  const logout = async () => {
    try {
      await api.post("/api/auth/logout");
    } catch {
      // Clear local state regardless
    }
    await updateSessionToken(null);
    setUser(null);
    setTargets(null);
    qc.clear();
    clearApiCache();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        targets,
        loading,
        login,
        register,
        logout,
        refreshProfile,
        applyProfile,
        updateSessionToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
