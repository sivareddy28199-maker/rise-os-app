import React, { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Bell,
  Download,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Field,
  Input,
  ModalSheet,
  Select,
  SurfaceCard,
} from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { usePWAInstall } from "@/lib/pwa";
import { useTheme, type GlassMode, type ThemeMode } from "@/lib/theme";
import type { AIStatus, ProfilePayload } from "@/types/api";

export function ProfilePage() {
  const { user, targets, applyProfile, logout } = useAuth();
  const { setTheme, setGlassMode } = useTheme();
  const { canInstall, isInstalled, promptInstall } = usePWAInstall();

  const [name, setName] = useState(user?.name || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [tz, setTz] = useState(user?.timezone || "Asia/Kolkata");
  const [dailyTasks, setDailyTasks] = useState(targets?.daily_tasks_target ?? 5);
  const [dailyHabits, setDailyHabits] = useState(targets?.daily_habits_target ?? 3);
  const [dailyStudy, setDailyStudy] = useState(targets?.daily_study_minutes ?? 120);
  const [dailyQuiz, setDailyQuiz] = useState(targets?.daily_quiz_questions ?? 10);
  const [themeVal, setThemeVal] = useState<ThemeMode>(targets?.theme || "light");
  const [glassVal, setGlassVal] = useState<GlassMode>(targets?.glass_mode || "standard");
  const [remEnabled, setRemEnabled] = useState(targets?.reminders_enabled ?? true);
  const [browserNotif, setBrowserNotif] = useState(targets?.browser_notifications ?? false);

  const [notifPerm, setNotifPerm] = useState<string>(
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  // Security modals
  const [pwOpen, setPwOpen] = useState(false);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");

  const [resetOpen, setResetOpen] = useState(false);
  const [resetScope, setResetScope] = useState<"progress_only" | "everything">("progress_only");
  const [resetText, setResetText] = useState("");

  const [delOpen, setDelOpen] = useState(false);
  const [delPw, setDelPw] = useState("");

  useEffect(() => {
    if (user) { setName(user.name); setBio(user.bio); setTz(user.timezone); }
    if (targets) {
      setDailyTasks(targets.daily_tasks_target);
      setDailyHabits(targets.daily_habits_target);
      setDailyStudy(targets.daily_study_minutes);
      setDailyQuiz(targets.daily_quiz_questions);
      setThemeVal(targets.theme);
      setGlassVal(targets.glass_mode);
      setRemEnabled(targets.reminders_enabled);
      setBrowserNotif(targets.browser_notifications);
    }
  }, [user, targets]);

  const aiQ = useQuery({
    queryKey: ["ai-status"],
    queryFn: () => api.get<AIStatus>("/api/ai/status"),
  });

  const saveProfile = useMutation({
    mutationFn: () =>
      api.put<ProfilePayload>("/api/profile", {
        name: name.trim(),
        bio: bio.trim(),
        timezone: tz,
        daily_tasks_target: dailyTasks,
        daily_habits_target: dailyHabits,
        daily_study_minutes: dailyStudy,
        daily_quiz_questions: dailyQuiz,
        theme: themeVal,
        glass_mode: glassVal,
        reminders_enabled: remEnabled,
        browser_notifications: browserNotif,
      }),
    onSuccess: (p) => {
      applyProfile(p);
      setTheme(p.targets.theme);
      setGlassMode(p.targets.glass_mode);
      toast.success("Profile & preferences saved.");
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not save profile."),
  });

  const changePw = useMutation({
    mutationFn: () => api.post("/api/auth/change-password", { current_password: curPw, new_password: newPw }),
    onSuccess: () => { toast.success("Password updated."); setPwOpen(false); setCurPw(""); setNewPw(""); },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Failed to update password."),
  });

  const resetData = useMutation({
    mutationFn: () => api.post("/api/profile/reset", { scope: resetScope, confirm_text: resetText }),
    onSuccess: () => { toast.success("Data reset completed."); setResetOpen(false); setResetText(""); window.location.reload(); },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Reset failed."),
  });

  const deleteAccount = useMutation({
    mutationFn: () => api.delete("/api/auth/account", { password: delPw }),
    onSuccess: async () => { toast.success("Account deleted."); await logout(); },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Account deletion failed."),
  });

  const handleExport = async () => {
    try {
      const data = await api.get<Record<string, unknown>>("/api/profile/export");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `rise-os-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Personal data exported safely (no password hash included).");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.detail : "Export failed.");
    }
  };

  const requestNotif = async () => {
    if (typeof Notification === "undefined") {
      toast.error("Browser notifications are not supported on this device.");
      return;
    }
    const res = await Notification.requestPermission();
    setNotifPerm(res);
    setBrowserNotif(res === "granted");
    if (res === "granted") toast.success("Browser notifications enabled.");
  };

  return (
    <div className="space-y-4 max-w-3xl">
      {/* Header Card */}
      <SurfaceCard className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="h-14 w-14 rounded-2xl bg-[var(--accent)] text-white text-lg font-extrabold flex items-center justify-center shrink-0">
            {user?.avatar_initials || "RO"}
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-[var(--ink)] truncate">{user?.name}</h2>
            <p className="text-xs text-[var(--ink-muted)] truncate">{user?.email}</p>
          </div>
        </div>
        <Button variant="secondary" onClick={logout}>
          <LogOut className="h-4 w-4" /> Sign Out
        </Button>
      </SurfaceCard>

      {/* Personal Info, Targets & Appearance */}
      <SurfaceCard className="space-y-4">
        <h3 className="text-sm font-bold">Profile, Daily Targets & Appearance</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Timezone">
            <Select value={tz} onChange={(e) => setTz(e.target.value)}>
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="UTC">UTC</option>
              <option value="Asia/Dubai">Asia/Dubai</option>
              <option value="Europe/London">Europe/London</option>
              <option value="America/New_York">America/New_York</option>
              <option value="America/Los_Angeles">America/Los_Angeles</option>
            </Select>
          </Field>
        </div>
        <Field label="Bio / Exam Goal"><Input value={bio} onChange={(e) => setBio(e.target.value)} placeholder="e.g., SSC CGL 2026 Tier-I aspirant" /></Field>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Field label="Tasks / day"><Input type="number" min={1} max={50} value={dailyTasks} onChange={(e) => setDailyTasks(Number(e.target.value))} /></Field>
          <Field label="Habits / day"><Input type="number" min={1} max={30} value={dailyHabits} onChange={(e) => setDailyHabits(Number(e.target.value))} /></Field>
          <Field label="Study min / day"><Input type="number" min={15} max={960} value={dailyStudy} onChange={(e) => setDailyStudy(Number(e.target.value))} /></Field>
          <Field label="Quiz Qs / day"><Input type="number" min={1} max={200} value={dailyQuiz} onChange={(e) => setDailyQuiz(Number(e.target.value))} /></Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Theme">
            <Select
              value={themeVal}
              onChange={(e) => {
                const t = e.target.value as ThemeMode;
                setThemeVal(t);
                setTheme(t);
              }}
            >
              <option value="light">Light (Default)</option>
              <option value="dark">Dark</option>
              <option value="system">System</option>
            </Select>
          </Field>
          <Field label="Liquid Glass Depth">
            <Select
              value={glassVal}
              onChange={(e) => {
                const g = e.target.value as GlassMode;
                setGlassVal(g);
                setGlassMode(g);
              }}
            >
              <option value="standard">Standard Blur</option>
              <option value="subtle">Subtle Blur</option>
              <option value="reduced">Reduced (Solid)</option>
            </Select>
          </Field>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--line)]">
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input type="checkbox" checked={remEnabled} onChange={(e) => setRemEnabled(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
            Enable in-app reminders
          </label>
          <Button onClick={() => saveProfile.mutate()} disabled={saveProfile.isPending}>
            {saveProfile.isPending ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </SurfaceCard>

      {/* Android PWA Install & Notifications */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <SurfaceCard className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Smartphone className="h-4 w-4 text-[var(--accent)]" /> Install on Android (PWA)
          </div>
          {isInstalled ? (
            <Badge tone="success">Installed as App</Badge>
          ) : canInstall ? (
            <Button onClick={promptInstall} className="w-full">
              Install RISE OS
            </Button>
          ) : (
            <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
              Open RISE OS over HTTPS in Chrome on Android, tap the menu (⋮), and select <strong>Add to Home screen / Install app</strong>.
            </p>
          )}
        </SurfaceCard>

        <SurfaceCard className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Bell className="h-4 w-4 text-[var(--warning)]" /> Notifications
          </div>
          <p className="text-xs text-[var(--ink-muted)]">Permission status: <strong>{notifPerm}</strong></p>
          <Button variant="secondary" size="sm" onClick={requestNotif}>
            Request Browser Permission
          </Button>
        </SurfaceCard>
      </div>

      {/* MAX AI Integration Status */}
      <SurfaceCard className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-[var(--accent)]" /> MAX AI Provider Status
          </h3>
          <Button size="sm" variant="ghost" onClick={() => aiQ.refetch()}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={aiQ.data?.configured ? "success" : "warning"}>
            {aiQ.data?.configured ? "FreeLLMAPI Connected" : "Unconfigured"}
          </Badge>
          {aiQ.data?.model && <span className="text-xs text-[var(--ink-muted)]">{aiQ.data.model}</span>}
        </div>
        <p className="text-xs text-[var(--ink-muted)]">{aiQ.data?.message}</p>
      </SurfaceCard>

      {/* Data Protection, Export, Security */}
      <SurfaceCard className="space-y-3">
        <h3 className="text-sm font-bold flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-[var(--success)]" /> Data Protection & Security
        </h3>
        <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
          Your data is stored privately inside the standalone SQLite database (WAL mode), strictly isolated by account.
          Server admins can schedule online compressed backups using <code className="px-1 rounded bg-[var(--bg-canvas)]">backend/scripts/backup.py</code>.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={handleExport}>
            <Download className="h-3.5 w-3.5" /> Export My Data (JSON)
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setPwOpen(true)}>
            <Lock className="h-3.5 w-3.5" /> Change Password
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setResetOpen(true)}>
            Reset Data
          </Button>
          <Button variant="danger" size="sm" onClick={() => setDelOpen(true)}>
            <Trash2 className="h-3.5 w-3.5" /> Delete Account
          </Button>
        </div>
      </SurfaceCard>

      {/* Modals */}
      <ModalSheet open={pwOpen} onClose={() => setPwOpen(false)} title="Change Password">
        <form onSubmit={(e) => { e.preventDefault(); changePw.mutate(); }} className="space-y-4">
          <Field label="Current Password"><Input type="password" value={curPw} onChange={(e) => setCurPw(e.target.value)} required /></Field>
          <Field label="New Password (min 8 chars)"><Input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} minLength={8} required /></Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPwOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={changePw.isPending}>Update Password</Button>
          </div>
        </form>
      </ModalSheet>

      <ModalSheet open={resetOpen} onClose={() => setResetOpen(false)} title="Reset Personal Data" subtitle="This action cannot be undone. Export your JSON backup first.">
        <div className="space-y-4">
          <Field label="Reset Scope">
            <Select value={resetScope} onChange={(e) => setResetScope(e.target.value as "progress_only" | "everything")}>
              <option value="progress_only">Reset Progress Only (keeps notes & custom study content)</option>
              <option value="everything">Reset Everything (wipes notes & custom content too; keeps login)</option>
            </Select>
          </Field>
          <Field label='Type "RESET" to confirm'>
            <Input value={resetText} onChange={(e) => setResetText(e.target.value)} placeholder="RESET" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setResetOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => resetData.mutate()} disabled={resetText.trim().toUpperCase() !== "RESET" || resetData.isPending}>
              Confirm Reset
            </Button>
          </div>
        </div>
      </ModalSheet>

      <ModalSheet open={delOpen} onClose={() => setDelOpen(false)} title="Delete Account Permanently" subtitle="Deletes your account and all associated data from SQLite.">
        <form onSubmit={(e) => { e.preventDefault(); deleteAccount.mutate(); }} className="space-y-4">
          <Field label="Confirm Password"><Input type="password" value={delPw} onChange={(e) => setDelPw(e.target.value)} required /></Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDelOpen(false)}>Cancel</Button>
            <Button type="submit" variant="danger" disabled={deleteAccount.isPending}>Permanently Delete</Button>
          </div>
        </form>
      </ModalSheet>
    </div>
  );
}
