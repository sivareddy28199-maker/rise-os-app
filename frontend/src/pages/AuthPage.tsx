import React, { useState } from "react";
import { Navigate } from "react-router-dom";
import { Lock, ShieldCheck, Smartphone, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input, SegmentedTabs } from "@/components/ui/primitives";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export function AuthPage() {
  const { user, login, register } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (user) return <Navigate to="/" replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (mode === "signup" && name.trim().length < 1) {
      setError("Please enter your name.");
      return;
    }
    if (!email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < (mode === "signup" ? 8 : 1)) {
      setError(mode === "signup" ? "Password must be at least 8 characters." : "Please enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(email.trim(), password);
        toast.success("Welcome back to RISE OS.");
      } else {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
        await register(name.trim(), email.trim(), password, tz);
        toast.success("Account created! Welcome to RISE OS.");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Authentication failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center p-4 sm:p-6 pt-safe pb-safe">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-2.5">
          <div className="mx-auto h-14 w-14 rounded-3xl bg-[var(--accent)] text-white flex items-center justify-center shadow-lg">
            <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
              <path
                d="M6.5 22.5 L16 7.5 L25.5 22.5"
                fill="none"
                stroke="white"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="16" cy="19.5" r="2.2" fill="white" />
            </svg>
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ink)]">RISE OS</h1>
            <p className="text-sm text-[var(--ink-muted)] mt-1">
              One app. One system. Complete control over personal growth.
            </p>
          </div>
        </div>

        <div className="glass-strong rounded-3xl p-5 sm:p-6 space-y-5">
          <SegmentedTabs
            value={mode}
            onChange={(m) => {
              setMode(m);
              setError("");
            }}
            items={[
              { value: "login", label: "Sign In" },
              { value: "signup", label: "Create Account" },
            ]}
            className="grid grid-cols-2 w-full"
          />

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <Field label="Full Name">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                  autoComplete="name"
                  required
                />
              </Field>
            )}

            <Field label="Email Address">
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </Field>

            <Field
              label="Password"
              hint={mode === "signup" ? "Minimum 8 characters. Stored securely with salted scrypt." : undefined}
            >
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "signup" ? "Create a strong password" : "Enter your password"}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                required
              />
            </Field>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs font-semibold text-[var(--danger)]"
              >
                {error}
              </div>
            )}

            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting
                ? mode === "login"
                  ? "Signing in..."
                  : "Creating account..."
                : mode === "login"
                ? "Sign In"
                : "Create Account"}
            </Button>
          </form>

          <div className="pt-2 border-t border-[var(--line)] grid grid-cols-3 gap-2 text-center">
            <div className="flex flex-col items-center gap-1 text-[10px] font-medium text-[var(--ink-muted)]">
              <ShieldCheck className="h-4 w-4 text-[var(--success)]" />
              <span>Private SQLite</span>
            </div>
            <div className="flex flex-col items-center gap-1 text-[10px] font-medium text-[var(--ink-muted)]">
              <Smartphone className="h-4 w-4 text-[var(--accent)]" />
              <span>Android PWA</span>
            </div>
            <div className="flex flex-col items-center gap-1 text-[10px] font-medium text-[var(--ink-muted)]">
              <Sparkles className="h-4 w-4 text-[var(--warning)]" />
              <span>SSC CGL Ready</span>
            </div>
          </div>
        </div>

        <p className="text-center text-[11px] text-[var(--ink-subtle)] flex items-center justify-center gap-1">
          <Lock className="h-3 w-3" />
          <span>Each account is strictly isolated with HttpOnly cookie sessions.</span>
        </p>
      </div>
    </div>
  );
}
