import React, { useState } from "react";
import { Navigate } from "react-router-dom";
import { Lock, ShieldCheck, Smartphone, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { RiseBrandLockup } from "@/components/ui/BrandArt";
import { Button, Field, Input, SegmentedTabs } from "@/components/ui/primitives";
import { DisabledHint, InlineError, SuccessNotice } from "@/components/ui/states";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useOnlineStatus } from "@/lib/pwa";

export function AuthPage() {
  const { user, login, register } = useAuth();
  const online = useOnlineStatus();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [succeeded, setSucceeded] = useState(false);
  const [error, setError] = useState("");

  if (user) return <Navigate to="/" replace />;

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
      setError(mode === "signup" ? "Password must be at least 8 characters." : "Please enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(email.trim(), password);
        setSucceeded(true);
        toast.success("Welcome back to Rise OS.");
      } else {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
        await register(name.trim(), email.trim(), password, tz);
        setSucceeded(true);
        toast.success("Account created! Welcome to Rise OS.");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Authentication failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center p-4 sm:p-6 pt-safe pb-safe px-safe">
      <div className="w-full max-w-md space-y-5">
        <div className="flex justify-start px-1">
          <RiseBrandLockup size="lg" />
        </div>

        {!online && (
          <InlineError
            offline
            message="You're offline. Reconnect to sign in or create an account."
          />
        )}

        <div className="surface-card rounded-[20px] p-5 space-y-5">
          <SegmentedTabs
            value={mode}
            onChange={(m) => {
              setMode(m);
              setError("");
            }}
            items={[
              { value: "login", label: "Sign In" },
              { value: "signup", label: "Sign Up" },
            ]}
            className="grid grid-cols-2 w-full"
          />

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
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
              hint={mode === "signup" ? "Min 8 characters." : undefined}
            >
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "signup" ? "Create password" : "Enter password"}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                disabled={submitting || succeeded}
                required
              />
            </Field>

            {error && (
              <InlineError
                message={error}
                onDismiss={() => setError("")}
              />
            )}

            {succeeded && (
              <SuccessNotice message="Signed in — opening Rise OS…" />
            )}

            <div className="space-y-1.5">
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
                  ? mode === "login"
                    ? "Signing in…"
                    : "Creating…"
                  : mode === "login"
                  ? "Sign In"
                  : "Sign Up"}
              </Button>
              {!online && (
                <DisabledHint>Requires an internet connection.</DisabledHint>
              )}
            </div>
          </form>

          <div className="pt-3 border-t border-[var(--line)] grid grid-cols-3 gap-2 text-left">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--ink-muted)]">
              <ShieldCheck className="h-4 w-4 text-[var(--ink-muted)] shrink-0" strokeWidth={2} />
              <span>Private</span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--ink-muted)]">
              <Smartphone className="h-4 w-4 text-[var(--ink-muted)] shrink-0" strokeWidth={2} />
              <span>Installable</span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--ink-muted)]">
              <Sparkles className="h-4 w-4 text-[var(--ink-muted)] shrink-0" strokeWidth={2} />
              <span>SSC CGL</span>
            </div>
          </div>
        </div>

        <p className="text-left text-[11.5px] text-[var(--ink-subtle)] flex items-center gap-1.5 px-1">
          <Lock className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
          <span>Protected session cookie.</span>
        </p>
      </div>
    </div>
  );
}
