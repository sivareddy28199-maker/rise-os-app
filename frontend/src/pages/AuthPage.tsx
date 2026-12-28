import React, { useState } from "react";
import { Navigate } from "react-router-dom";
import { Eye, EyeOff, Mail } from "lucide-react";
import { toast } from "sonner";
import { RiseLogoMark } from "@/components/ui/BrandArt";
import { Button, Field, Input, ModalSheet } from "@/components/ui/primitives";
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

// Only list social providers that are genuinely configured on the backend.
// Currently the standalone FastAPI + SQLite backend configures email/password auth only.
const CONFIGURED_SOCIAL_PROVIDERS: ReadonlyArray<"apple" | "google"> = [];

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
    <div className="min-h-[100dvh] flex flex-col items-center justify-center pt-safe pb-safe px-safe">
      <main className="w-full max-w-[432px] px-4 py-8 sm:px-6 space-y-6">
        {/* Official Brand Header */}
        <header className="space-y-4 text-left px-0.5">
          <div className="inline-flex items-center gap-3">
            <RiseLogoMark size={48} />
            <div className="min-w-0">
              <div className="font-display text-[22px] font-bold tracking-[-0.03em] leading-[1.05] text-[var(--ink)]">
                Rise OS
              </div>
              <div className="text-[10.5px] font-medium tracking-[0.12em] uppercase text-[var(--accent-text)] mt-0.5">
                Become Better, Every Day.
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <h1 className="text-[26px] sm:text-[28px] font-bold tracking-[-0.03em] leading-tight text-[var(--ink)]">
              {isLogin ? "Welcome Back" : "Create Account"}
            </h1>
            <p className="text-[13.5px] font-normal text-[var(--ink-muted)] leading-snug">
              {isLogin
                ? "Sign in to continue to your workspace."
                : "Set up your private Rise OS workspace."}
            </p>
          </div>
        </header>

        {!online && (
          <InlineError
            offline
            message="You're offline. Reconnect to sign in or create an account."
          />
        )}

        {/* Auth Card */}
        <section className="surface-card rounded-[20px] p-5 sm:p-6 space-y-5">
          {CONFIGURED_SOCIAL_PROVIDERS.length > 0 && (
            <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-[var(--ink-subtle)]">
              <span className="h-px flex-1 bg-[var(--line)]" />
              <span>or</span>
              <span className="h-px flex-1 bg-[var(--line)]" />
            </div>
          )}

          {/* Email Sign-In / Sign-Up Method Header */}
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--ink-muted)]">
              <Mail className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span>Continue with email</span>
            </span>
            {lastMethod === "email" && (
              <span className="inline-flex items-center rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--accent-text)]">
                Last used
              </span>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {!isLogin && (
              <Field label="Name">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  autoComplete="name"
                  disabled={submitting || succeeded}
                  required
                />
              </Field>
            )}

            <Field label="Email">
              <Input
                type="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                disabled={submitting || succeeded}
                required
              />
            </Field>

            <Field
              label="Password"
              hint={!isLogin ? "Minimum 8 characters." : undefined}
            >
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isLogin ? "Enter password" : "Create password"}
                  autoComplete={isLogin ? "current-password" : "new-password"}
                  disabled={submitting || succeeded}
                  className="pr-11"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={submitting || succeeded}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="pressable absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-[var(--ink-subtle)] hover:text-[var(--ink)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {showPassword ? (
                    <EyeOff className="h-[18px] w-[18px]" strokeWidth={2} />
                  ) : (
                    <Eye className="h-[18px] w-[18px]" strokeWidth={2} />
                  )}
                </button>
              </div>
            </Field>

            {error && (
              <InlineError
                message={error}
                onDismiss={() => setError("")}
              />
            )}

            {succeeded && (
              <SuccessNotice
                message={isLogin ? "Signed in — opening Rise OS…" : "Account created — opening Rise OS…"}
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
                {succeeded
                  ? "Opening…"
                  : submitting
                  ? isLogin
                    ? "Signing in…"
                    : "Creating account…"
                  : isLogin
                  ? "Sign In"
                  : "Create Account"}
              </Button>
              {!online && (
                <DisabledHint>Requires an internet connection.</DisabledHint>
              )}
            </div>
          </form>

          {/* Clean Sign In / Sign Up Switch */}
          <div className="pt-3 border-t border-[var(--line)] text-left text-[13px] text-[var(--ink-muted)]">
            {isLogin ? (
              <>
                New to Rise OS?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("signup")}
                  disabled={submitting || succeeded}
                  className="pressable font-semibold text-[var(--ink)] hover:text-[var(--accent-text)] underline-offset-4 hover:underline cursor-pointer disabled:opacity-50"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  disabled={submitting || succeeded}
                  className="pressable font-semibold text-[var(--ink)] hover:text-[var(--accent-text)] underline-offset-4 hover:underline cursor-pointer disabled:opacity-50"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </section>

        {/* Subtle Legal Links */}
        <footer className="px-1 text-[11.5px] leading-relaxed text-[var(--ink-subtle)] text-left">
          By continuing, you agree to our{" "}
          <button
            type="button"
            onClick={() => setLegalSheet("terms")}
            className="underline underline-offset-2 hover:text-[var(--ink)] cursor-pointer whitespace-nowrap"
          >
            Terms of Service
          </button>{" "}
          and{" "}
          <span className="whitespace-nowrap">
            <button
              type="button"
              onClick={() => setLegalSheet("privacy")}
              className="underline underline-offset-2 hover:text-[var(--ink)] cursor-pointer"
            >
              Privacy Policy
            </button>
            .
          </span>
        </footer>
      </main>

      {/* Privacy Policy Sheet */}
      <ModalSheet
        open={legalSheet === "privacy"}
        onClose={() => setLegalSheet(null)}
        title="Privacy Policy"
      >
        <div className="space-y-3 text-[13px] text-[var(--ink-muted)] leading-relaxed">
          <p>
            Rise OS keeps your workspace private per account. Tasks, habits, goals, notes, study
            sessions, and quiz history are stored in your configured SQLite database and protected
            by session cookies and salted password hashing.
          </p>
          <p>
            MAX AI requests are sent through the backend using your server-side Gemini API key,
            which is never exposed to the browser or stored in client code.
          </p>
          <p>
            You can reset your progress or permanently delete your account and associated records
            at any time under Profile → Account &amp; Security.
          </p>
        </div>
      </ModalSheet>

      {/* Terms of Service Sheet */}
      <ModalSheet
        open={legalSheet === "terms"}
        onClose={() => setLegalSheet(null)}
        title="Terms of Service"
      >
        <div className="space-y-3 text-[13px] text-[var(--ink-muted)] leading-relaxed">
          <p>
            Rise OS is a personal productivity and study workspace. You are responsible for keeping
            your sign-in password secure and verifying any study notes or AI-generated suggestions
            before relying on them.
          </p>
          <p>
            You can update your password inside Profile → Account &amp; Security while signed in.
            Actions requested through MAX AI that create, modify, or delete records require your
            explicit confirmation before being saved.
          </p>
          <p>
            Please avoid uploading sensitive credentials or confidential third-party documents into
            notes or MAX AI prompts.
          </p>
        </div>
      </ModalSheet>
    </div>
  );
}
