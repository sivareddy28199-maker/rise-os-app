import React, { Suspense, lazy, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { SplashScreen } from "@/components/ui/SplashScreen";
import { ShellSkeleton } from "@/components/ui/states";
import { useAuth } from "@/lib/auth";
import { AuthPage } from "@/pages/AuthPage";
import { HomePage } from "@/pages/HomePage";

const RoutinesPage = lazy(() =>
  import("@/pages/RoutinesPage").then((m) => ({ default: m.RoutinesPage }))
);
const LearnPage = lazy(() =>
  import("@/pages/LearnPage").then((m) => ({ default: m.LearnPage }))
);
const QuizPage = lazy(() =>
  import("@/pages/QuizPage").then((m) => ({ default: m.QuizPage }))
);
const ProgressPage = lazy(() =>
  import("@/pages/ProgressPage").then((m) => ({ default: m.ProgressPage }))
);
const ProfilePage = lazy(() =>
  import("@/pages/ProfilePage").then((m) => ({ default: m.ProfilePage }))
);

function ProtectedShell() {
  const { user, loading } = useAuth();
  if (loading) {
    return <ShellSkeleton />;
  }
  if (!user) return <Navigate to="/auth" replace />;
  return <AppShell />;
}

export function App() {
  const { loading } = useAuth();
  const [minSplashDone, setMinSplashDone] = useState(false);
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    const t = window.setTimeout(() => setMinSplashDone(true), 2200);
    return () => window.clearTimeout(t);
  }, []);

  const splashExiting = minSplashDone && !loading;

  useEffect(() => {
    if (!splashExiting) return;
    const t = window.setTimeout(() => setShowSplash(false), 480);
    return () => window.clearTimeout(t);
  }, [splashExiting]);

  return (
    <BrowserRouter>
      {showSplash && <SplashScreen exiting={splashExiting} />}
      <Suspense fallback={<ShellSkeleton />}>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
          <Route element={<ProtectedShell />}>
            <Route index element={<HomePage />} />
            <Route path="/routines" element={<RoutinesPage />} />
            <Route path="/learn" element={<LearnPage />} />
            <Route path="/learn/quiz" element={<QuizPage />} />
            <Route path="/progress" element={<ProgressPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
