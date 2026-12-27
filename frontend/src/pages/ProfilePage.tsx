import React, { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Bell,
  ChevronRight,
  Flame,
  Lock,
  LogOut,
  Palette,
  RotateCcw,
  ShieldCheck,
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
import { DisabledHint } from "@/components/ui/states";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { userInitials } from "@/lib/format";
import { useOnlineStatus } from "@/lib/pwa";
import { useTheme, type GlassMode, type ThemeMode } from "@/lib/theme";
import type { DashboardPayload, ProfilePayload } from "@/types/api";

export function ProfilePage() {
  const online = useOnlineStatus();
  const { user, targets, applyProfile, logout } = useAuth();
  const { theme, setTheme, setGlassMode } = useTheme();

  const [name, setName] = useState(user?.name || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [tz, setTz] = useState(user?.timezone || "Asia/Kolkata");
  const [dailyTasks, setDailyTasks] = useState(targets?.daily_tasks_target ?? 5);
  const [dailyHabits, setDailyHabits] = useState(targets?.daily_habits_target ?? 3);
  const [dailyStudy, setDailyStudy] = useState(targets?.daily_study_minutes ?? 120);
  const [dailyQuiz, setDailyQuiz] = useState(targets?.daily_quiz_questions ?? 10);
  const [themeVal, setThemeVal] = useState<ThemeMode>(theme);
  const [glassVal, setGlassVal] = useState<GlassMode>(targets?.glass_mode || "standard");
  const [remEnabled, setRemEnabled] = useState(targets?.reminders_enabled ?? true);
  const [browserNotif, setBrowserNotif] = useState(targets?.browser_notifications ?? false);

  const [notifPerm, setNotifPerm] = useState<string>(
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  // Settings screens (modal sheets)
  const [editOpen, setEditOpen] = useState(false);
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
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
      setThemeVal(theme);
      setGlassVal(targets.glass_mode);
      setRemEnabled(targets.reminders_enabled);
      setBrowserNotif(targets.browser_notifications);
    }
  }, [user, targets, theme]);

  const dashQ = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.get<DashboardPayload>("/api/dashboard"),
    enabled: Boolean(user),
    staleTime: 30_000,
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
      setSecurityOpen(false);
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

  const themeLabel = themeVal === "dark" ? "Dark" : themeVal === "system" ? "System" : "Light";

  const settingGroups = [
    {
      heading: "Account",
      rows: [
        { label: "Edit Profile", value: tz, icon: UserPen, onClick: () => setEditOpen(true) },
        { label: "Account & Security", value: "Manage", icon: ShieldCheck, onClick: () => setSecurityOpen(true) },
      ],
    },
    {
      heading: "Preferences",
      rows: [
        { label: "Daily Targets", value: `${dailyTasks}t • ${dailyStudy}m`, icon: Target, onClick: () => setTargetsOpen(true) },
        { label: "Appearance", value: themeLabel, icon: Palette, onClick: () => setAppearanceOpen(true) },
        { label: "Notifications", value: remEnabled ? "On" : "Off", icon: Bell, onClick: () => setNotifOpen(true) },
      ],
    },
  ];

  const initials = userInitials(user?.name, user?.email);

  return (
    <div className="space-y-4 max-w-[760px]">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 text-left">
          <h2 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.025em] leading-tight text-[var(--ink)] truncate">
            Profile
          </h2>
          <p className="text-[13px] font-medium text-[var(--ink-muted)]">Settings</p>
        </div>
        <div
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--warning-soft)] text-[var(--warning)] px-3.5 min-h-[38px] text-[14px] font-bold tabular-nums shrink-0"
          title="Current active streak"
        >
          <Flame className="h-[18px] w-[18px]" strokeWidth={2} />
          <span>{dashQ.data ? `${dashQ.data.current_streak}d` : dashQ.isLoading ? "…" : "—"}</span>
        </div>
      </div>

      {/* User Identity Card */}
      <div className="surface-card rounded-[20px] p-4 flex items-center gap-4 text-left">
        <div className="h-14 w-14 aspect-square rounded-2xl bg-[var(--accent)] text-white text-lg font-bold flex items-center justify-center shrink-0">
          {initials}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="text-[18px] font-semibold tracking-[-0.02em] leading-snug text-[var(--ink)] break-words">
            {user?.name}
          </h3>
          <p className="text-xs font-normal text-[var(--ink-muted)] break-all">{user?.email}</p>
          {user?.bio && <Badge tone="neutral">{user.bio}</Badge>}
        </div>
      </div>

      {/* Grouped Settings Sections */}
      {settingGroups.map((group) => (
        <div key={group.heading} className="space-y-2 text-left">
          <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[var(--ink-subtle)] px-1">
            {group.heading}
          </h3>
          <SurfaceCard className="p-0 overflow-hidden">
            <div className="divide-y divide-[var(--line)]">
              {group.rows.map(({ label, value, icon: Icon, onClick }) => (
                <button
                  key={label}
                  type="button"
                  onClick={onClick}
                  className="pressable w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--card-hover)] cursor-pointer"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="h-9 w-9 rounded-xl bg-[var(--card-inset)] border border-[var(--line)] text-[var(--ink-muted)] flex items-center justify-center shrink-0">
                      <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
                    </span>
                    <span className="text-[14px] font-medium text-[var(--ink)] truncate">{label}</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0 text-xs font-medium text-[var(--ink-subtle)] tabular-nums">
                    <span className="truncate max-w-[120px]">{value}</span>
                    <ChevronRight className="h-[18px] w-[18px]" strokeWidth={2} />
                  </span>
                </button>
              ))}
            </div>
          </SurfaceCard>
        </div>
      ))}

      {/* Session Group */}
      <div className="space-y-2 text-left">
        <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[var(--ink-subtle)] px-1">
          Session
        </h3>
        <button
          type="button"
          onClick={logout}
          className="pressable w-full min-h-[46px] rounded-[20px] bg-[var(--danger-soft)] border border-[var(--danger)]/20 text-[var(--danger)] text-sm font-medium flex items-center justify-center gap-2 hover:opacity-90 cursor-pointer"
        >
          <LogOut className="h-[18px] w-[18px]" strokeWidth={2} /> Sign Out
        </button>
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
          <div className="space-y-2">
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={saveProfile.isPending} onClick={() => setEditOpen(false)}>Cancel</Button>
              <Button loading={saveProfile.isPending} disabled={!online} onClick={() => saveProfile.mutate()}>
                {saveProfile.isPending ? "Saving…" : "Save Changes"}
              </Button>
            </div>
            {!online && <DisabledHint>Offline — reconnect to save changes.</DisabledHint>}
          </div>
        </div>
      </ModalSheet>

      {/* Custom Targets Sheet */}
      <ModalSheet open={targetsOpen} onClose={() => setTargetsOpen(false)} title="Daily Targets">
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
          <div className="space-y-2">
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={saveProfile.isPending} onClick={() => setTargetsOpen(false)}>Cancel</Button>
              <Button loading={saveProfile.isPending} disabled={!online} onClick={() => saveProfile.mutate()}>
                {saveProfile.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
            {!online && <DisabledHint>Offline — reconnect to save targets.</DisabledHint>}
          </div>
        </div>
      </ModalSheet>

      {/* Appearance Sheet */}
      <ModalSheet open={appearanceOpen} onClose={() => setAppearanceOpen(false)} title="Appearance">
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
              <option value="dark">Dark (Default)</option>
              <option value="light">Light</option>
              <option value="system">System</option>
            </Select>
          </Field>
          <Field label="Surface Blur">
            <Select
              value={glassVal}
              onChange={(e) => {
                const g = e.target.value as GlassMode;
                setGlassVal(g);
                setGlassMode(g);
              }}
            >
              <option value="standard">Standard</option>
              <option value="subtle">Subtle</option>
              <option value="reduced">Solid</option>
            </Select>
          </Field>
          <div className="space-y-2">
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={saveProfile.isPending} onClick={() => setAppearanceOpen(false)}>Cancel</Button>
              <Button loading={saveProfile.isPending} disabled={!online} onClick={() => saveProfile.mutate()}>
                {saveProfile.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
            {!online && <DisabledHint>Offline — theme applies locally; reconnect to sync.</DisabledHint>}
          </div>
        </div>
      </ModalSheet>

      {/* Notifications Sheet */}
      <ModalSheet open={notifOpen} onClose={() => setNotifOpen(false)} title="Notifications">
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="rounded-xl surface-inset p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-[var(--ink)]">Browser Alerts</div>
                <div className="text-xs font-normal text-[var(--ink-muted)] capitalize">{notifPerm}</div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={requestNotif}
                disabled={notifPerm !== "default"}
              >
                {notifPerm === "granted" ? "Allowed" : notifPerm === "denied" ? "Blocked" : "Allow"}
              </Button>
            </div>
            {notifPerm === "granted" && <DisabledHint>Alerts are already enabled on this device.</DisabledHint>}
            {notifPerm === "denied" && <DisabledHint>Unblock notifications in your browser settings.</DisabledHint>}
            {notifPerm === "unsupported" && <DisabledHint>Browser notifications are not supported here.</DisabledHint>}
          </div>
          <div className="space-y-2">
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={saveProfile.isPending} onClick={() => setNotifOpen(false)}>Cancel</Button>
              <Button loading={saveProfile.isPending} disabled={!online} onClick={() => saveProfile.mutate()}>
                {saveProfile.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
            {!online && <DisabledHint>Offline — reconnect to save preferences.</DisabledHint>}
          </div>
        </div>
      </ModalSheet>

      {/* Account & Security Sheet */}
      <ModalSheet
        open={securityOpen}
        onClose={() => setSecurityOpen(false)}
        title="Account & Security"
        subtitle="Password, reset, and deletion."
      >
        <div className="space-y-4">
          <div className="rounded-xl surface-inset divide-y divide-[var(--line)] overflow-hidden">
            <button
              type="button"
              onClick={() => setPwOpen(true)}
              className="pressable w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--card-hover)] cursor-pointer"
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="h-9 w-9 rounded-xl bg-[var(--card-solid)] border border-[var(--line)] text-[var(--ink-muted)] flex items-center justify-center shrink-0">
                  <Lock className="h-4 w-4" strokeWidth={2} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold text-[var(--ink)]">Change Password</span>
                  <span className="block text-xs font-normal text-[var(--ink-muted)]">Update sign-in password</span>
                </span>
              </span>
              <ChevronRight className="h-4 w-4 text-[var(--ink-subtle)] shrink-0" strokeWidth={2} />
            </button>

            <button
              type="button"
              onClick={() => setResetOpen(true)}
              className="pressable w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--card-hover)] cursor-pointer"
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="h-9 w-9 rounded-xl bg-[var(--card-solid)] border border-[var(--line)] text-[var(--warning)] flex items-center justify-center shrink-0">
                  <RotateCcw className="h-4 w-4" strokeWidth={2} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold text-[var(--ink)]">Reset Data</span>
                  <span className="block text-xs font-normal text-[var(--ink-muted)]">Clear progress or workspace</span>
                </span>
              </span>
              <ChevronRight className="h-4 w-4 text-[var(--ink-subtle)] shrink-0" strokeWidth={2} />
            </button>

            <button
              type="button"
              onClick={() => setDelOpen(true)}
              className="pressable w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--card-hover)] cursor-pointer"
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="h-9 w-9 rounded-xl bg-[var(--danger-soft)] text-[var(--danger)] flex items-center justify-center shrink-0">
                  <Trash2 className="h-4 w-4" strokeWidth={2} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold text-[var(--danger)]">Delete Account</span>
                  <span className="block text-xs font-normal text-[var(--ink-muted)]">Delete account and data</span>
                </span>
              </span>
              <ChevronRight className="h-4 w-4 text-[var(--ink-subtle)] shrink-0" strokeWidth={2} />
            </button>
          </div>

          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setSecurityOpen(false)}>Done</Button>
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
          <div className="space-y-2">
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" disabled={changePw.isPending} onClick={() => setPwOpen(false)}>Cancel</Button>
              <Button type="submit" loading={changePw.isPending} disabled={!online}>
                {changePw.isPending ? "Updating…" : "Update Password"}
              </Button>
            </div>
            {!online && <DisabledHint>Offline — reconnect to update your password.</DisabledHint>}
          </div>
        </form>
      </ModalSheet>

      {/* Reset Data Modal */}
      <ModalSheet
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset Personal Data"
        subtitle="This cannot be undone."
      >
        <div className="space-y-4">
          <Field label="Reset Scope">
            <Select
              value={resetScope}
              onChange={(e) => setResetScope(e.target.value as "progress_only" | "everything")}
            >
              <option value="progress_only">Progress only</option>
              <option value="everything">Everything (keeps login)</option>
            </Select>
          </Field>
          <Field label='Type "RESET" to confirm'>
            <Input value={resetText} onChange={(e) => setResetText(e.target.value)} placeholder="RESET" />
          </Field>
          <div className="space-y-2">
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={resetData.isPending} onClick={() => setResetOpen(false)}>Cancel</Button>
              <Button
                variant="danger"
                loading={resetData.isPending}
                onClick={() => resetData.mutate()}
                disabled={!online || resetText.trim().toUpperCase() !== "RESET"}
              >
                {resetData.isPending ? "Resetting…" : "Confirm Reset"}
              </Button>
            </div>
            {!online ? (
              <DisabledHint>Offline — reconnect to reset data.</DisabledHint>
            ) : resetText.trim().toUpperCase() !== "RESET" ? (
              <DisabledHint>Type RESET above to enable.</DisabledHint>
            ) : null}
          </div>
        </div>
      </ModalSheet>

      {/* Delete Account Modal */}
      <ModalSheet
        open={delOpen}
        onClose={() => setDelOpen(false)}
        title="Delete Account"
        subtitle="Deletes your account and data."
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
          <div className="space-y-2">
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" disabled={deleteAccount.isPending} onClick={() => setDelOpen(false)}>Cancel</Button>
              <Button
                type="submit"
                variant="danger"
                loading={deleteAccount.isPending}
                disabled={!online || !delPw}
              >
                {deleteAccount.isPending ? "Deleting…" : "Permanently Delete"}
              </Button>
            </div>
            {!online ? (
              <DisabledHint>Offline — reconnect to delete your account.</DisabledHint>
            ) : !delPw ? (
              <DisabledHint>Enter your password to enable deletion.</DisabledHint>
            ) : null}
          </div>
        </form>
      </ModalSheet>
    </div>
  );
}

