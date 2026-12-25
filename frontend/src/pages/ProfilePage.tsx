import React, { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  Lock,
  LogOut,
  Palette,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  Trash2,
  UserPen,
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

  // Settings modal sheets
  const [editOpen, setEditOpen] = useState(false);
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  const [resetScope, setResetScope] = useState<"progress_only" | "everything">("progress_only");
  const [resetText, setResetText] = useState("");
  const [delOpen, setDelOpen] = useState(false);
  const [delPw, setDelPw] = useState("");

  useEffect(() => {
    if (user) {
      setName(user.name);
      setBio(user.bio);
      setTz(user.timezone);
    }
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
      setEditOpen(false);
      setTargetsOpen(false);
      setAppearanceOpen(false);
      setNotifOpen(false);
      toast.success("Profile & preferences saved.");
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not save profile."),
  });

  const changePw = useMutation({
    mutationFn: () => api.post("/api/auth/change-password", { current_password: curPw, new_password: newPw }),
    onSuccess: () => {
      toast.success("Password updated.");
      setPwOpen(false);
      setCurPw("");
      setNewPw("");
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Failed to update password."),
  });

  const resetData = useMutation({
    mutationFn: () => api.post("/api/profile/reset", { scope: resetScope, confirm_text: resetText }),
    onSuccess: () => {
      toast.success("Data reset completed.");
      setResetOpen(false);
      setResetText("");
      window.location.reload();
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Reset failed."),
  });

  const deleteAccount = useMutation({
    mutationFn: () => api.delete("/api/auth/account", { password: delPw }),
    onSuccess: async () => {
      toast.success("Account deleted.");
      await logout();
    },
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

  const recommendedModels = aiQ.data?.recommended_models?.length
    ? aiQ.data.recommended_models
    : ["gemini-4-hydrogen", "gemini-3.5-flash-lite"];

  const themeLabel = themeVal === "dark" ? "Dark" : themeVal === "system" ? "System" : "Light";

  const settingRows = [
    {
      label: "Edit Profile",
      value: tz,
      icon: UserPen,
      bg: "bg-[#e8f1ff] dark:bg-[#2575fc]/20",
      color: "text-[#2575fc]",
      onClick: () => setEditOpen(true),
    },
    {
      label: "Custom Targets",
      value: `${dailyTasks}t • ${dailyStudy}m`,
      icon: Target,
      bg: "bg-[#f0ecff] dark:bg-[#7c5dfa]/20",
      color: "text-[#7c5dfa]",
      onClick: () => setTargetsOpen(true),
    },
    {
      label: "Appearance & Theme",
      value: themeLabel,
      icon: Palette,
      bg: "bg-[#e8f1ff] dark:bg-[#2575fc]/20",
      color: "text-[#2575fc]",
      onClick: () => setAppearanceOpen(true),
    },
    {
      label: "Notifications",
      value: remEnabled ? "On" : "Off",
      icon: Bell,
      bg: "bg-[#fff4e5] dark:bg-[#e08209]/20",
      color: "text-[#e08209]",
      onClick: () => setNotifOpen(true),
    },
    {
      label: "Data & Backup",
      value: "JSON Export",
      icon: Database,
      bg: "bg-[#e6f7f1] dark:bg-[#0ea371]/20",
      color: "text-[#0ea371]",
      onClick: handleExport,
    },
    {
      label: "Privacy & Security",
      value: "Password",
      icon: ShieldCheck,
      bg: "bg-[#e8f1ff] dark:bg-[#2575fc]/20",
      color: "text-[#2575fc]",
      onClick: () => setPwOpen(true),
    },
  ];

  return (
    <div className="space-y-4 max-w-[1040px]">
      {/* Reference Header */}
      <div className="flex items-center justify-between gap-3 px-0.5">
        <div>
          <h2 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.025em] leading-tight text-[var(--ink)]">
            Profile
          </h2>
          <p className="text-[13px] font-medium text-[var(--ink-muted)]">Your Account &amp; Settings</p>
        </div>
        <button
          type="button"
          onClick={() => setAppearanceOpen(true)}
          aria-label="Open appearance settings"
          className="h-10 w-10 rounded-full surface-card flex items-center justify-center text-[var(--ink)] hover:scale-105 transition cursor-pointer shrink-0"
        >
          <Settings className="h-[18px] w-[18px]" />
        </button>
      </div>

      {/* Balanced 2-Column Desktop Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: User Identity Banner + Personal Settings Grouped List + Sign Out */}
        <div className="lg:col-span-7 space-y-4">
          <div className="hero-glass-blue rounded-[26px] p-4 sm:p-5 flex items-center gap-4">
            <div className="h-16 w-16 rounded-2xl btn-rise-gradient text-white text-xl font-bold flex items-center justify-center shrink-0">
              {user?.avatar_initials || "RO"}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="text-[18px] sm:text-[20px] font-semibold tracking-[-0.02em] text-[var(--ink)] truncate">
                {user?.name}
              </h3>
              <p className="text-xs font-medium text-[var(--ink-muted)] truncate">{user?.email}</p>
              <Badge tone="purple">{user?.bio || "Personal Workspace"}</Badge>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-[14px] font-semibold text-[var(--ink)] px-1">Personal Settings</h3>
            <SurfaceCard className="p-0 overflow-hidden">
              <div className="divide-y divide-[var(--line)]">
                {settingRows.map(({ label, value, icon: Icon, bg, color, onClick }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={onClick}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--card-hover)]/70 transition cursor-pointer"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${bg}`}>
                        <Icon className={`h-4 w-4 ${color}`} />
                      </span>
                      <span className="text-[14px] font-semibold text-[var(--ink)] truncate">{label}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0 text-xs font-medium text-[var(--ink-subtle)]">
                      <span>{value}</span>
                      <ChevronRight className="h-4 w-4" />
                    </span>
                  </button>
                ))}
              </div>
            </SurfaceCard>
          </div>

          {/* Soft Blush Sign Out Pill Button (Reference Style) */}
          <button
            type="button"
            onClick={logout}
            className="w-full min-h-[46px] rounded-full bg-[var(--danger-soft)] border border-[var(--danger)]/20 text-[var(--danger)] text-sm font-bold flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.99] transition cursor-pointer"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>

        {/* Right: MAX AI Status, Install PWA, Data Protection & Danger Zone */}
        <div className="lg:col-span-5 space-y-4">
          <SurfaceCard className="space-y-2.5 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-semibold flex items-center gap-1.5 text-[var(--ink)]">
                <Sparkles className="h-4 w-4 text-[var(--accent-purple)]" /> MAX AI Provider
              </h3>
              <Button size="sm" variant="ghost" onClick={() => aiQ.refetch()} className="h-8 px-2.5">
                <RefreshCw className={aiQ.isFetching ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} /> Refresh
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={aiQ.data?.configured ? "success" : "warning"}>
                {aiQ.data?.configured ? "Google Gemini Connected" : "Not Configured"}
              </Badge>
              {aiQ.data?.model && (
                <span className="text-[11px] font-medium text-[var(--ink-muted)]">{aiQ.data.model}</span>
              )}
            </div>
            <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{aiQ.data?.message}</p>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--ink-subtle)] pt-1.5 border-t border-[var(--line)]">
              <span>Recommended free-tier models:</span>
              {recommendedModels.map((m) => (
                <code
                  key={m}
                  className="inline-block whitespace-nowrap px-1.5 py-0.5 rounded bg-[var(--card-inset)] text-[var(--ink)]"
                >
                  {m}
                </code>
              ))}
            </div>
          </SurfaceCard>

          <SurfaceCard className="space-y-2.5 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[14px] font-bold text-[var(--ink)]">
                <Smartphone className="h-4 w-4 text-[var(--accent)]" /> Install on Android
              </div>
              {isInstalled && <Badge tone="success">Installed</Badge>}
            </div>
            {isInstalled ? (
              <p className="text-xs text-[var(--ink-muted)]">RISE OS is installed as an app on this device.</p>
            ) : canInstall ? (
              <Button onClick={promptInstall} size="sm" className="w-full">
                Install RISE OS
              </Button>
            ) : (
              <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                Open RISE OS over HTTPS in Chrome on Android, tap the menu (⋮), and choose{" "}
                <strong>Install app</strong>.
              </p>
            )}
          </SurfaceCard>

          <SurfaceCard className="space-y-3 p-4 sm:p-5">
            <h3 className="text-[14px] font-semibold flex items-center gap-1.5 text-[var(--ink)]">
              <ShieldCheck className="h-4 w-4 text-[#0ea371]" /> Data Protection &amp; Account
            </h3>
            <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
              Your workspace is strictly isolated per account with password hashing and session-protected APIs.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" size="sm" onClick={handleExport}>
                <Download className="h-3.5 w-3.5" /> Export JSON
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setPwOpen(true)}>
                <Lock className="h-3.5 w-3.5" /> Password
              </Button>
              <Button variant="warning" size="sm" onClick={() => setResetOpen(true)}>
                <RotateCcw className="h-3.5 w-3.5" /> Reset Data
              </Button>
              <Button variant="danger" size="sm" onClick={() => setDelOpen(true)}>
                <Trash2 className="h-3.5 w-3.5" /> Delete Account
              </Button>
            </div>
            <details className="group border-t border-[var(--line)] pt-2.5">
              <summary className="flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--ink-muted)] cursor-pointer list-none select-none">
                <span>Server Admin &amp; Backup Details</span>
                <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180 shrink-0" />
              </summary>
              <p className="mt-2 text-[11px] text-[var(--ink-muted)] leading-relaxed">
                Stored in standalone SQLite (WAL mode). Server admins can create online compressed backups with{" "}
                <code className="px-1 py-0.5 rounded bg-[var(--card-inset)] text-[var(--ink)]">
                  backend/scripts/backup.py
                </code>
                .
              </p>
            </details>
          </SurfaceCard>
        </div>
      </div>

      {/* Edit Profile Sheet */}
      <ModalSheet open={editOpen} onClose={() => setEditOpen(false)} title="Edit Profile">
        <div className="space-y-4">
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Bio / Exam Goal">
            <Input
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="e.g., SSC CGL 2026 Tier-I aspirant"
            />
          </Field>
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
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button onClick={() => saveProfile.mutate()} disabled={saveProfile.isPending}>
              {saveProfile.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* Custom Targets Sheet */}
      <ModalSheet open={targetsOpen} onClose={() => setTargetsOpen(false)} title="Custom Daily Targets">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tasks / day">
              <Input type="number" min={1} max={50} value={dailyTasks} onChange={(e) => setDailyTasks(Number(e.target.value))} />
            </Field>
            <Field label="Habits / day">
              <Input type="number" min={1} max={30} value={dailyHabits} onChange={(e) => setDailyHabits(Number(e.target.value))} />
            </Field>
            <Field label="Study min / day">
              <Input type="number" min={15} max={960} value={dailyStudy} onChange={(e) => setDailyStudy(Number(e.target.value))} />
            </Field>
            <Field label="Quiz Qs / day">
              <Input type="number" min={1} max={200} value={dailyQuiz} onChange={(e) => setDailyQuiz(Number(e.target.value))} />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setTargetsOpen(false)}>Cancel</Button>
            <Button onClick={() => saveProfile.mutate()} disabled={saveProfile.isPending}>
              {saveProfile.isPending ? "Saving..." : "Save Targets"}
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* Appearance & Theme Sheet */}
      <ModalSheet open={appearanceOpen} onClose={() => setAppearanceOpen(false)} title="Appearance & Theme">
        <div className="space-y-4">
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
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAppearanceOpen(false)}>Cancel</Button>
            <Button onClick={() => saveProfile.mutate()} disabled={saveProfile.isPending}>
              {saveProfile.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* Notifications Sheet */}
      <ModalSheet open={notifOpen} onClose={() => setNotifOpen(false)} title="Notifications">
        <div className="space-y-4">
          <label className="flex items-center justify-between gap-3 rounded-2xl surface-inset p-3.5 cursor-pointer">
            <span className="text-sm font-semibold text-[var(--ink)]">Enable in-app reminders</span>
            <input
              type="checkbox"
              checked={remEnabled}
              onChange={(e) => setRemEnabled(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
          </label>
          <div className="rounded-2xl surface-inset p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-[var(--ink)]">Browser Alerts</div>
              <div className="text-xs text-[var(--ink-muted)]">Status: {notifPerm}</div>
            </div>
            <Button variant="secondary" size="sm" onClick={requestNotif}>
              Request
            </Button>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setNotifOpen(false)}>Cancel</Button>
            <Button onClick={() => saveProfile.mutate()} disabled={saveProfile.isPending}>
              {saveProfile.isPending ? "Saving..." : "Save Preferences"}
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* Change Password Modal */}
      <ModalSheet open={pwOpen} onClose={() => setPwOpen(false)} title="Change Password">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            changePw.mutate();
          }}
          className="space-y-4"
        >
          <Field label="Current Password">
            <Input type="password" value={curPw} onChange={(e) => setCurPw(e.target.value)} required />
          </Field>
          <Field label="New Password (min 8 chars)">
            <Input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} minLength={8} required />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPwOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={changePw.isPending}>Update Password</Button>
          </div>
        </form>
      </ModalSheet>

      {/* Reset Data Modal */}
      <ModalSheet
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset Personal Data"
        subtitle="This action cannot be undone. Export your JSON backup first."
      >
        <div className="space-y-4">
          <Field label="Reset Scope">
            <Select
              value={resetScope}
              onChange={(e) => setResetScope(e.target.value as "progress_only" | "everything")}
            >
              <option value="progress_only">Reset Progress Only (keeps notes & custom study content)</option>
              <option value="everything">Reset Everything (wipes notes & custom content too; keeps login)</option>
            </Select>
          </Field>
          <Field label='Type "RESET" to confirm'>
            <Input value={resetText} onChange={(e) => setResetText(e.target.value)} placeholder="RESET" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setResetOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={() => resetData.mutate()}
              disabled={resetText.trim().toUpperCase() !== "RESET" || resetData.isPending}
            >
              Confirm Reset
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* Delete Account Modal */}
      <ModalSheet
        open={delOpen}
        onClose={() => setDelOpen(false)}
        title="Delete Account Permanently"
        subtitle="Deletes your account and all associated data from SQLite."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            deleteAccount.mutate();
          }}
          className="space-y-4"
        >
          <Field label="Confirm Password">
            <Input type="password" value={delPw} onChange={(e) => setDelPw(e.target.value)} required />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDelOpen(false)}>Cancel</Button>
            <Button type="submit" variant="danger" disabled={deleteAccount.isPending}>
              Permanently Delete
            </Button>
          </div>
        </form>
      </ModalSheet>
    </div>
  );
}
