import React, { useState } from "react";
import { Navigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
import { toast } from "sonner";
import { RiseLogoMark } from "@/components/ui/BrandArt";
import { TextDecode } from "@/components/ui/motion";
import { Button, Input, ModalSheet } from "@/components/ui/primitives";
import { DisabledHint, InlineError, SuccessNotice } from "@/components/ui/states";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useOnlineStatus } from "@/lib/pwa";

type AuthMethod = "apple" | "google" | "email";
const LAST_AUTH_KEY = "rise_last_auth_method";

function readLastAuthMethod(): AuthMethod | null {
  try {
    const v = localStorage.getItem(LAST_AUTH_KEY);
    if (v === "apple" || v === "google" || v === "email") return v;
    return null;
  } catch {
    return null;
  }
}

function saveLastAuthMethod(method: AuthMethod) {
  try {
    localStorage.setItem(LAST_AUTH_KEY, method);
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function AuthPage() {
  const { user, login, register } = useAuth();
  const online = useOnlineStatus();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [succeeded, setSucceeded] = useState(false);
  const [error, setError] = useState("");
  const [lastMethod, setLastMethod] = useState<AuthMethod | null>(readLastAuthMethod);
  const [legalSheet, setLegalSheet] = useState<"privacy" | "terms" | null>(null);

  if (user) return <Navigate to="/" replace />;

  const switchMode = (next: "login" | "signup") => {
    setMode(next);
    setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!online) {
      setError("You're offline. Reconnect to sign in.");
      return;
    }
    if (mode === "signup" && name.trim().length < 1) {
      setError("Please enter your name.");
      return;
    }
    if (!email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < (mode === "signup" ? 8 : 1)) {
      setError(
        mode === "signup"
          ? "Password must be at least 8 characters."
          : "Please enter your password."
      );
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(email.trim(), password);
        saveLastAuthMethod("email");
        setLastMethod("email");
        setSucceeded(true);
        toast.success("Welcome back to Rise OS.");
      } else {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
        await register(name.trim(), email.trim(), password, tz);
        saveLastAuthMethod("email");
        setLastMethod("email");
        setSucceeded(true);
        toast.success("Account created. Welcome to Rise OS.");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Authentication failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const isLogin = mode === "login";

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center relative pt-safe pb-safe px-safe">
      {/* Ambient Atmospheric Backdrop Orbs */}
      <div aria-hidden="true" className="rise-ambient-bg">
        <div className="rise-ambient-orb rise-ambient-orb--1" />
        <div className="rise-ambient-orb rise-ambient-orb--2" />
        <div className="rise-ambient-orb rise-ambient-orb--3" />
      </div>

      <main className="relative z-10 w-full max-w-[440px] px-4 py-8 sm:px-6 flex flex-col gap-6">
        {/* Centered App Icon & Heading (exact match to reference) */}
        <header className="flex flex-col items-center text-center gap-3">
          <RiseLogoMark size={80} className="rounded-[24px]" />
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-[32px] font-bold leading-[1.18] tracking-[-0.02em] text-[var(--ink)]">
              <TextDecode text={isLogin ? "Welcome back" : "Create your account"} durationMs={420} />
            </h1>
            <p className="text-[14px] font-normal text-[var(--ink-muted)]">
              Become better, every day.
            </p>
          </div>
        </header>

        {!online && (
          <InlineError
            offline
            message="You're offline. Reconnect to sign in or create an account."
          />
        )}

        {/* Frosted Glass Auth Card */}
        <section aria-label={isLogin ? "Sign in form" : "Sign up form"}>
          <form
            onSubmit={handleSubmit}
            noValidate
            className="surface-card rounded-[28px] p-6 flex flex-col gap-4"
          >
            {lastMethod === "email" && (
              <div className="flex items-center justify-between gap-2 pb-1">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--ink-muted)]">
                  <Mail className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Email account</span>
                </span>
                <span className="inline-flex items-center rounded-full bg-[var(--secondary-container)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--on-secondary-container)]">
                  Last used
                </span>
              </div>
            )}

            {!isLogin && (
              <div className="flex flex-col gap-1.5 text-left">
                <label htmlFor="auth-name" className="text-[12px] font-semibold text-[var(--ink)]">
                  Full name
                </label>
                <div className="relative flex items-center">
                  <User
                    className="h-[18px] w-[18px] text-[var(--ink-muted)] absolute left-3.5 pointer-events-none"
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />
                  <Input
                    id="auth-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    autoComplete="name"
                    disabled={submitting || succeeded}
                    className="pl-10"
                    required
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1.5 text-left">
              <label htmlFor="auth-email" className="text-[12px] font-semibold text-[var(--ink)]">
                Email address
              </label>
              <div className="relative flex items-center">
                <Mail
                  className="h-[18px] w-[18px] text-[var(--ink-muted)] absolute left-3.5 pointer-events-none"
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
                <Input
                  id="auth-email"
                  type="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  disabled={submitting || succeeded}
                  className="pl-10"
                  required
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5 text-left">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="auth-password" className="text-[12px] font-semibold text-[var(--ink)]">
                  Password
                </label>
                {!isLogin && (
                  <span className="text-[12px] font-normal text-[var(--ink-muted)]">
                    Min. 8 chars
                  </span>
                )}
              </div>
              <div className="relative flex items-center">
                <Lock
                  className="h-[18px] w-[18px] text-[var(--ink-muted)] absolute left-3.5 pointer-events-none"
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
                <Input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isLogin ? "Enter your password" : "Create a password"}
                  autoComplete={isLogin ? "current-password" : "new-password"}
                  disabled={submitting || succeeded}
                  className="pl-10 pr-11"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={submitting || succeeded}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="pressable absolute right-2 h-8 w-8 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--card-inset)] cursor-pointer disabled:opacity-45"
                >
                  {showPassword ? (
                    <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.9} />
                  ) : (
                    <Eye className="h-[18px] w-[18px]" strokeWidth={1.9} />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <InlineError
                message={error}
                onDismiss={() => setError("")}
              />
            )}

            {succeeded && (
              <SuccessNotice
                message={isLogin ? "Signed in — opening Rise OS…" : "Welcome to Rise OS! Your workspace is ready."}
              />
            )}

            <div className="space-y-1.5 pt-1">
              <Button
                type="submit"
                size="lg"
                className="w-full"
                loading={submitting}
                disabled={!online || succeeded}
              >
                <span>
                  {succeeded
                    ? "Opening…"
                    : submitting
                    ? isLogin
                      ? "Signing in…"
                      : "Creating account…"
                    : isLogin
                    ? "Sign in"
                    : "Create account"}
                </span>
                {!submitting && !succeeded && (
                  <ArrowRight className="h-[18px] w-[18px]" strokeWidth={2.2} />
                )}
              </Button>
              {!online && (
                <DisabledHint>Requires an internet connection.</DisabledHint>
              )}
            </div>
          </form>
        </section>

        {/* Centered Footer Switch & Legal Notice */}
        <footer className="flex flex-col items-center gap-2 text-center">
          <p className="text-[14px] text-[var(--ink-muted)]">
            {isLogin ? "New to Rise OS?" : "Already have an account?"}{" "}
            <button
              type="button"
              onClick={() => switchMode(isLogin ? "signup" : "login")}
              disabled={submitting || succeeded}
              className="font-semibold text-[var(--accent-text)] underline-offset-4 hover:underline cursor-pointer disabled:opacity-50"
            >
              {isLogin ? "Create account" : "Sign in"}
            </button>
          </p>
          <p className="text-[12px] text-[var(--ink-muted)] max-w-[300px] leading-snug">
            By continuing, you agree to our{" "}
            <button
              type="button"
              onClick={() => setLegalSheet("terms")}
              className="underline underline-offset-2 hover:text-[var(--ink)] cursor-pointer"
            >
              Terms
            </button>{" "}
            and{" "}
            <button
              type="button"
              onClick={() => setLegalSheet("privacy")}
              className="underline underline-offset-2 hover:text-[var(--ink)] cursor-pointer"
            >
              Privacy Policy
            </button>
            .
          </p>
        </footer>
      </main>

      {/* Privacy Policy Sheet */}
      <ModalSheet
        open={legalSheet === "privacy"}
        onClose={() => setLegalSheet(null)}
        title="Privacy Policy"
      >
        <div className="space-y-3 text-[13.5px] text-[var(--ink-muted)] leading-relaxed">
          <p>
            Rise OS keeps your workspace private per account. Tasks, habits, goals, notes, study
            sessions, and quiz history are stored in your configured SQLite database and protected
            by session cookies and salted password hashing.
          </p>
          <p>
            Smart quizzes, structured notes, and progress analysis run through the backend using
            your server-side Gemini API key, which is never exposed to the browser or stored in
            client code.
          </p>
          <p>
            You can reset your progress or permanently delete your account and associated records
            at any time under Profile → Account &amp; Security.
          </p>
          <p className="pt-1 flex flex-wrap gap-3 text-[12.5px]">
            <a href="/privacy-policy.html" target="_blank" rel="noopener noreferrer" className="text-[var(--accent-text)] font-semibold underline underline-offset-2">
              Full Privacy Policy
            </a>
            <a href="/account-deletion.html" target="_blank" rel="noopener noreferrer" className="text-[var(--accent-text)] font-semibold underline underline-offset-2">
              Account Deletion Guide
            </a>
          </p>
        </div>
      </ModalSheet>

      {/* Terms of Service Sheet */}
      <ModalSheet
        open={legalSheet === "terms"}
        onClose={() => setLegalSheet(null)}
        title="Terms of Service"
      >
        <div className="space-y-3 text-[13.5px] text-[var(--ink-muted)] leading-relaxed">
          <p>
            Rise OS is a personal productivity and study workspace. You are responsible for keeping
            your sign-in password secure and verifying any study notes or generated suggestions
            before relying on them.
          </p>
          <p>
            You can update your password inside Profile → Privacy &amp; Security while signed in.
            Generated quizzes and study notes are saved directly to your account so you can review
            or delete them anytime.
          </p>
          <p>
            Please avoid entering sensitive credentials or confidential third-party documents into
            your study notes or custom topics.
          </p>
        </div>
      </ModalSheet>
    </div>
  );
}
