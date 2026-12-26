import React, { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { SplashScreen } from "@/components/ui/SplashScreen";
import { Skeleton } from "@/components/ui/primitives";
import { useAuth } from "@/lib/auth";
import { AuthPage } from "@/pages/AuthPage";
import { HomePage } from "@/pages/HomePage";
import { LearnPage } from "@/pages/LearnPage";
import { MaxAIPage } from "@/pages/MaxAIPage";
import { ProfilePage } from "@/pages/ProfilePage";
import { ProgressPage } from "@/pages/ProgressPage";
import { QuizPage } from "@/pages/QuizPage";
import { RoutinesPage } from "@/pages/RoutinesPage";

function ProtectedShell() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-3">
          <Skeleton className="h-12 w-32 mx-auto" />
          <Skeleton className="h-44 w-full" />
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" replace />;
  return <AppShell />;
}

export function App() {
  const { loading } = useAuth();
  const [minSplashDone, setMinSplashDone] = useState(false);
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    const t = window.setTimeout(() => setMinSplashDone(true), 1350);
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
      <Routes>
        <Route path="/auth" element={<AuthPage />} />
        <Route element={<ProtectedShell />}>
          <Route index element={<HomePage />} />
          <Route path="/routines" element={<RoutinesPage />} />
          <Route path="/learn" element={<LearnPage />} />
          <Route path="/learn/quiz" element={<QuizPage />} />
          <Route path="/max" element={<MaxAIPage />} />
          <Route path="/progress" element={<ProgressPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
