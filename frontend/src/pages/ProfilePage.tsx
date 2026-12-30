import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import {
  ArrowLeft,
  BarChart3,
  Bell,
  BookOpen,
  CalendarCheck2,
  Camera,
  Check,
  ChevronRight,
  Globe,
  HelpCircle,
  Home,
  Info,
  Lock,
  LogOut,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCog,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { AvatarEditorModal, UserAvatar } from "@/components/profile/AvatarEditorModal";
import { RiseLogoMark } from "@/components/ui/BrandArt";
import { TextDecode } from "@/components/ui/motion";
import {
  Button,
  Field,
  Input,
  ModalSheet,
  Select,
} from "@/components/ui/primitives";
import { DisabledHint } from "@/components/ui/states";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { isNativeAndroid, requestNativeNotificationPermission } from "@/lib/native";
import { useOnlineStatus } from "@/lib/pwa";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { ProfilePayload } from "@/types/api";

const APP_VERSION = "1.0.0";

const FEATURE_GUIDE = [
  {
    icon: Home,
    title: "Home",
    description:
      "Your daily command center with a live greeting, date, productivity score gauge, active streak, quick actions, and a snapshot of today's progress.",
    howTo:
      "Open Home each morning to review your score and streak. Use the quick actions to add a task, habit, or study note in one tap.",
  },
  {
    icon: CalendarCheck2,
    title: "Routines",
    description:
      "Organize daily tasks, habits with streak tracking, short- and long-term goals, and your calendar schedule.",
    howTo:
      "Switch tabs to manage Tasks, Habits, Goals, and Calendar. Tap any task or habit to complete it and watch your streaks and daily score update automatically.",
  },
  {
    icon: BookOpen,
    title: "Learn",
    description:
      "Full study workspace with subjects and topics, study notes, daily quizzes, the SSC CGL Tier-I mock test (100 questions, 60 min, +2/−0.5), separated Starter GK and Current Affairs, spaced revision, and a study timer.",
    howTo:
      "Pick a subject to track topic progress or write notes. Start a Daily Quiz or Tier-I Mock Test for timed scoring, run the Study Timer to log focus hours, and revisit due topics in Revision.",
  },
  {
    icon: Sparkles,
    title: "Smart Quizzes & Notes",
    description:
      "Background Gemini-powered learning built into Learn and Progress. Generates fresh daily quizzes tailored to your subjects, structured study notes with revision bullets, and data-backed progress analysis.",
    howTo:
      "Open Learn → Practice for your daily smart quiz and preferences, Learn → Notes to create structured Smart Notes, and Progress to view strengths, weak areas, and actionable improvements.",
  },
  {
    icon: BarChart3,
    title: "Progress",
    description:
      "Daily, weekly, and monthly analytics including task completion stats, habit consistency, goal rates, Daily Study Hours (last 10 days), subject-wise performance, and actionable insights.",
    howTo:
      "Use the period selector to compare trends over time. Check subject accuracy and Daily Study Hours to spot strong areas and topics that need extra revision.",
  },
  {
    icon: UserRound,
    title: "Profile & Settings",
    description:
      "Manage your photo, personal details, daily targets, Light/Dark theme, notification alerts, language preference, password, data reset, and account security.",
    howTo:
      "Tap your photo or Edit to upload, capture, crop, or remove your profile picture. Toggle Dark Mode anytime under Preferences — it applies instantly and saves to your account.",
  },
];

function SettingRow({
  icon: Icon,
  label,
  value,
  onClick,
  trailing,
}: {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  label: string;
  value?: string;
  onClick?: () => void;
  trailing?: React.ReactNode;
}) {
  const inner = (
    <>
      <span className="flex items-center gap-3 min-w-0">
        <span className="h-9 w-9 rounded-[12px] bg-[var(--secondary-container)]/70 border border-[var(--card-border)] text-[var(--on-secondary-container)] flex items-center justify-center shrink-0">
          <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
        </span>
        <span className="text-[14.5px] font-medium text-[var(--ink)] truncate">
          {label}
        </span>
      </span>
      <span className="flex items-center gap-1.5 shrink-0">
        {value && (
          <span className="text-[12.5px] font-medium text-[var(--ink-subtle)] truncate max-w-[110px]">
            {value}
          </span>
        )}
        {trailing ?? (
          <ChevronRight
            className="h-[18px] w-[18px] text-[var(--ink-subtle)]"
            strokeWidth={2}
          />
        )}
      </span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="pressable w-full min-h-[54px] px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--card-hover)] transition-colors cursor-pointer"
      >
        {inner}
      </button>
    );
  }

  return (
    <div className="w-full min-h-[54px] px-4 py-2.5 flex items-center justify-between gap-3 text-left">
      {inner}
    </div>
  );
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-muted)] px-1">
      {children}
    </h2>
  );
}

export function ProfilePage() {
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const { user, targets, applyProfile, logout, updateSessionToken } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();

  const [name, setName] = useState(user?.name || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [tz, setTz] = useState(user?.timezone || "Asia/Kolkata");
  const [dailyTasks, setDailyTasks] = useState(targets?.daily_tasks_target ?? 5);
  const [dailyHabits, setDailyHabits] = useState(targets?.daily_habits_target ?? 3);
  const [dailyStudy, setDailyStudy] = useState(targets?.daily_study_minutes ?? 120);
  const [dailyQuiz, setDailyQuiz] = useState(targets?.daily_quiz_questions ?? 10);
  const [remEnabled, setRemEnabled] = useState(targets?.reminders_enabled ?? true);
  const [browserNotif, setBrowserNotif] = useState(targets?.browser_notifications ?? false);
  const [language, setLanguage] = useState(targets?.language || "en");

  const [notifPerm, setNotifPerm] = useState<string>(
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  // Modal sheets
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  const [resetScope, setResetScope] = useState<"progress_only" | "everything">("progress_only");
  const [resetText, setResetText] = useState("");
  const [delOpen, setDelOpen] = useState(false);
  const [delPw, setDelPw] = useState("");
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [themeSaving, setThemeSaving] = useState(false);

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
      setRemEnabled(targets.reminders_enabled);
      setBrowserNotif(targets.browser_notifications);
      setLanguage(targets.language || "en");
    }
  }, [user, targets]);

  const saveAccount = useMutation({
    mutationFn: () =>
      api.put<ProfilePayload>("/api/profile", {
        name: name.trim(),
        bio: bio.trim(),
        timezone: tz,
        daily_tasks_target: dailyTasks,
        daily_habits_target: dailyHabits,
        daily_study_minutes: dailyStudy,
        daily_quiz_questions: dailyQuiz,
      }),
    onSuccess: (p) => {
      applyProfile(p);
      setAccountOpen(false);
      toast.success("Account settings saved.");
    },
    onError: (e: Error) =>
      toast.error(e instanceof ApiError ? e.detail : "Could not save account settings."),
  });

  const saveNotifications = useMutation({
    mutationFn: () =>
      api.put<ProfilePayload>("/api/profile", {
        reminders_enabled: remEnabled,
        browser_notifications: browserNotif,
      }),
    onSuccess: (p) => {
      applyProfile(p);
      setNotifOpen(false);
      toast.success("Notification preferences saved.");
    },
    onError: (e: Error) =>
      toast.error(e instanceof ApiError ? e.detail : "Could not save preferences."),
  });

  const saveLanguage = useMutation({
    mutationFn: (lang: string) =>
      api.put<ProfilePayload>("/api/profile", { language: lang }),
    onSuccess: (p) => {
      applyProfile(p);
      setLangOpen(false);
      toast.success("Language saved.");
    },
    onError: (e: Error) =>
      toast.error(e instanceof ApiError ? e.detail : "Could not save language."),
  });

  const handleSaveAvatar = async (avatarData: string | null) => {
    setAvatarSaving(true);
    try {
      const updated = await api.put<ProfilePayload>("/api/profile", {
        avatar_data: avatarData,
      });
      applyProfile(updated);
      toast.success(avatarData ? "Profile photo updated." : "Profile photo removed.");
    } catch (e) {
      const msg = e instanceof ApiError ? e.detail : "Could not update profile photo.";
      toast.error(msg);
      throw new Error(msg);
    } finally {
      setAvatarSaving(false);
    }
  };

  const isDark = resolvedTheme === "dark";

  const handleToggleDarkMode = async (e?: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e?.currentTarget.getBoundingClientRect();
    const origin = rect
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : undefined;
    const next = isDark ? "light" : "dark";
    setTheme(next, origin);
    if (!online) {
      toast.warning("Theme applied locally. Reconnect to sync across devices.");
      return;
    }
    setThemeSaving(true);
    try {
      const updated = await api.put<ProfilePayload>("/api/profile", { theme: next });
      applyProfile(updated);
    } catch {
      toast.warning("Theme applied locally, but could not sync to your account.");
    } finally {
      setThemeSaving(false);
    }
  };

  const changePw = useMutation({
    mutationFn: () =>
      api.post<{ ok: boolean; message: string; access_token?: string }>(
        "/api/auth/change-password",
        {
          current_password: curPw,
          new_password: newPw,
        }
      ),
    onSuccess: async (res) => {
      if (res?.access_token) {
        await updateSessionToken(res.access_token);
      }
      toast.success("Password updated.");
      setPwOpen(false);
      setCurPw("");
      setNewPw("");
    },
    onError: (e: Error) =>
      toast.error(e instanceof ApiError ? e.detail : "Failed to update password."),
  });

  const resetData = useMutation({
    mutationFn: () =>
      api.post("/api/profile/reset", { scope: resetScope, confirm_text: resetText }),
    onSuccess: () => {
      toast.success("Data reset completed.");
      setResetOpen(false);
      setSecurityOpen(false);
      setResetText("");
      window.location.reload();
    },
    onError: (e: Error) =>
      toast.error(e instanceof ApiError ? e.detail : "Reset failed."),
  });

  const deleteAccount = useMutation({
    mutationFn: () => api.delete("/api/auth/account", { password: delPw }),
    onSuccess: async () => {
      toast.success("Account deleted.");
      await logout();
    },
    onError: (e: Error) =>
      toast.error(e instanceof ApiError ? e.detail : "Account deletion failed."),
  });

  const requestNotif = async () => {
    if (isNativeAndroid()) {
      const granted = await requestNativeNotificationPermission();
      setNotifPerm(granted ? "granted" : "denied");
      setBrowserNotif(granted);
      if (granted) {
        toast.success("Android notifications enabled.");
      } else {
        toast.error("Notification permission denied. You can enable it in Android Settings.");
      }
      return;
    }
    if (typeof Notification === "undefined") {
      toast.error("Browser notifications are not supported on this device.");
      return;
    }
    const res = await Notification.requestPermission();
    setNotifPerm(res);
    setBrowserNotif(res === "granted");
    if (res === "granted") toast.success("Browser notifications enabled.");
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/");
    }
  };

  return (
    <div className="space-y-5 max-w-[680px]">
      {/* Top Bar: Back Arrow + Settings Title */}
      <header className="flex items-center gap-3 min-h-[44px]">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Go back"
          className="pressable h-10 w-10 rounded-full glass-pill text-[var(--ink)] flex items-center justify-center hover:bg-[var(--card-hover)] cursor-pointer shrink-0"
        >
          <ArrowLeft className="h-[19px] w-[19px]" strokeWidth={2} />
        </button>
        <h1 className="font-display text-[26px] sm:text-[28px] font-bold tracking-[-0.025em] leading-tight text-[var(--ink)] truncate">
          <TextDecode text="Settings" durationMs={360} />
        </h1>
      </header>

      {/* Profile Identity Card (frosted glass) */}
      <section className="rise-enter rise-enter-1 surface-card rounded-[24px] p-4 flex items-center gap-3.5 text-left">
        <button
          type="button"
          onClick={() => setAvatarOpen(true)}
          aria-label="Change profile photo"
          className="pressable relative shrink-0 rounded-full cursor-pointer group"
        >
          <UserAvatar
            name={user?.name}
            email={user?.email}
            avatarInitials={user?.avatar_initials}
            avatarData={user?.avatar_data}
            size="lg"
          />
          <span className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-full bg-[var(--primary)] text-[var(--on-primary)] border border-[var(--card-border)] flex items-center justify-center shadow-sm">
            <Camera className="h-3.5 w-3.5" strokeWidth={2} />
          </span>
        </button>

        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="font-display text-[18px] font-bold tracking-[-0.02em] leading-snug text-[var(--ink)] break-words">
            {user?.name || "Account"}
          </div>
          <div className="text-[13px] font-normal text-[var(--ink-muted)] break-all">
            {user?.email}
          </div>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => setAccountOpen(true)}
          className="shrink-0"
        >
          Edit
        </Button>
      </section>

      {/* Account */}
      <section className="rise-enter rise-enter-2 space-y-2 text-left">
        <SectionHeading>Account</SectionHeading>
        <div className="surface-card rounded-[20px] overflow-hidden divide-y divide-[var(--line)]">
          <SettingRow
            icon={UserCog}
            label="Account Settings"
            onClick={() => setAccountOpen(true)}
          />
          <SettingRow
            icon={ShieldCheck}
            label="Privacy & Security"
            onClick={() => setSecurityOpen(true)}
          />
        </div>
      </section>

      {/* Preferences */}
      <section className="rise-enter rise-enter-3 space-y-2 text-left">
        <SectionHeading>Preferences</SectionHeading>
        <div className="surface-card rounded-[20px] overflow-hidden divide-y divide-[var(--line)]">
          <SettingRow
            icon={Bell}
            label="Notifications"
            onClick={() => setNotifOpen(true)}
          />
          <SettingRow
            icon={Moon}
            label="Dark Mode"
            trailing={
              <button
                type="button"
                role="switch"
                aria-checked={isDark}
                aria-label="Toggle Dark Mode"
                disabled={themeSaving}
                onClick={(e) => handleToggleDarkMode(e)}
                className={cn(
                  "pressable relative inline-flex h-[28px] w-[48px] items-center rounded-full border transition-colors duration-200 cursor-pointer disabled:opacity-70 shrink-0",
                  isDark
                    ? "bg-[var(--primary)] border-[var(--primary)]"
                    : "bg-[var(--surface-highest)] border-[var(--line-strong)]"
                )}
              >
                <span
                  className={cn(
                    "inline-block h-[22px] w-[22px] rounded-full shadow-sm transition-transform duration-200",
                    isDark
                      ? "translate-x-[22px] bg-[#1a1712]"
                      : "translate-x-[2px] bg-[#fffdf8]"
                  )}
                />
              </button>
            }
          />
          <SettingRow
            icon={Globe}
            label="Language"
            value={language === "en" ? "English" : language}
            onClick={() => setLangOpen(true)}
          />
        </div>
      </section>

      {/* Support */}
      <section className="space-y-2 text-left">
        <SectionHeading>Support</SectionHeading>
        <div className="surface-card rounded-[20px] overflow-hidden divide-y divide-[var(--line)]">
          <SettingRow
            icon={HelpCircle}
            label="Help & Support"
            onClick={() => setHelpOpen(true)}
          />
          <SettingRow
            icon={Info}
            label="About"
            value={`v${APP_VERSION}`}
            onClick={() => setAboutOpen(true)}
          />
        </div>
      </section>

      {/* Logout */}
      <section className="pt-1">
        <div className="surface-card rounded-[20px] overflow-hidden">
          <button
            type="button"
            onClick={logout}
            className="pressable w-full min-h-[54px] px-4 py-2.5 flex items-center justify-center gap-2.5 text-center hover:bg-[var(--danger-soft)] transition-colors cursor-pointer"
          >
            <span className="h-8 w-8 rounded-[10px] bg-[var(--danger-soft)] text-[var(--danger)] flex items-center justify-center shrink-0">
              <LogOut className="h-[17px] w-[17px]" strokeWidth={2.1} />
            </span>
            <span className="text-[14.5px] font-semibold text-[var(--danger)]">
              Logout
            </span>
          </button>
        </div>
      </section>

      {/* Avatar Editor Modal */}
      <AvatarEditorModal
        open={avatarOpen}
        onClose={() => setAvatarOpen(false)}
        name={user?.name}
        email={user?.email}
        avatarInitials={user?.avatar_initials}
        currentAvatar={user?.avatar_data}
        saving={avatarSaving}
        onSave={handleSaveAvatar}
      />

      {/* Account Settings Sheet (Profile + Photo + Daily Targets) */}
      <ModalSheet
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        title="Account Settings"
      >
        <div className="space-y-5">
          <div className="flex items-center gap-3.5 rounded-2xl border border-[var(--line)] bg-[var(--card-inset)] p-3.5">
            <UserAvatar
              name={name || user?.name}
              email={user?.email}
              avatarInitials={user?.avatar_initials}
              avatarData={user?.avatar_data}
              size="lg"
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="text-[13.5px] font-semibold text-[var(--ink)]">
                Profile Photo
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setAvatarOpen(true)}
              >
                <Camera className="h-3.5 w-3.5" strokeWidth={2} />
                {user?.avatar_data ? "Change or remove" : "Add photo"}
              </Button>
            </div>
          </div>

          <div className="space-y-3">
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
          </div>

          <div className="space-y-2.5 pt-1 border-t border-[var(--line)]">
            <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-subtle)] pt-1">
              Daily Targets
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tasks / day">
                <Input
                  type="number"
                  min={1}
                  max={50}
                  value={dailyTasks}
                  onChange={(e) => setDailyTasks(Number(e.target.value))}
                />
              </Field>
              <Field label="Habits / day">
                <Input
                  type="number"
                  min={1}
                  max={30}
                  value={dailyHabits}
                  onChange={(e) => setDailyHabits(Number(e.target.value))}
                />
              </Field>
              <Field label="Study min / day">
                <Input
                  type="number"
                  min={15}
                  max={960}
                  value={dailyStudy}
                  onChange={(e) => setDailyStudy(Number(e.target.value))}
                />
              </Field>
              <Field label="Quiz Qs / day">
                <Input
                  type="number"
                  min={1}
                  max={200}
                  value={dailyQuiz}
                  onChange={(e) => setDailyQuiz(Number(e.target.value))}
                />
              </Field>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                disabled={saveAccount.isPending}
                onClick={() => setAccountOpen(false)}
              >
                Cancel
              </Button>
              <Button
                loading={saveAccount.isPending}
                disabled={!online || !name.trim()}
                onClick={() => saveAccount.mutate()}
              >
                {saveAccount.isPending ? "Saving…" : "Save Changes"}
              </Button>
            </div>
            {!online && (
              <DisabledHint>Offline — reconnect to save changes.</DisabledHint>
            )}
          </div>
        </div>
      </ModalSheet>

      {/* Privacy & Security Sheet */}
      <ModalSheet
        open={securityOpen}
        onClose={() => setSecurityOpen(false)}
        title="Privacy & Security"
        subtitle="Password, reset, and account deletion."
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--card-inset)] divide-y divide-[var(--line)] overflow-hidden">
            <button
              type="button"
              onClick={() => setPwOpen(true)}
              className="pressable w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--card-hover)] cursor-pointer"
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="h-9 w-9 rounded-lg bg-[var(--card-solid)] border border-[var(--line)] text-[var(--ink-muted)] flex items-center justify-center shrink-0">
                  <Lock className="h-4 w-4" strokeWidth={2} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold text-[var(--ink)]">
                    Change Password
                  </span>
                  <span className="block text-xs font-normal text-[var(--ink-muted)]">
                    Update sign-in password
                  </span>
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
                <span className="h-9 w-9 rounded-lg bg-[var(--card-solid)] border border-[var(--line)] text-[var(--warning)] flex items-center justify-center shrink-0">
                  <RotateCcw className="h-4 w-4" strokeWidth={2} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold text-[var(--ink)]">
                    Reset Data
                  </span>
                  <span className="block text-xs font-normal text-[var(--ink-muted)]">
                    Clear progress or workspace
                  </span>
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
                <span className="h-9 w-9 rounded-lg bg-[var(--danger-soft)] text-[var(--danger)] flex items-center justify-center shrink-0">
                  <Trash2 className="h-4 w-4" strokeWidth={2} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold text-[var(--danger)]">
                    Delete Account
                  </span>
                  <span className="block text-xs font-normal text-[var(--ink-muted)]">
                    Delete account and data
                  </span>
                </span>
              </span>
              <ChevronRight className="h-4 w-4 text-[var(--ink-subtle)] shrink-0" strokeWidth={2} />
            </button>
          </div>

          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setSecurityOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* Notifications Sheet */}
      <ModalSheet
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Notifications"
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--card-inset)] divide-y divide-[var(--line)] overflow-hidden">
            <div className="p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-[var(--ink)]">
                  In-App Alerts
                </div>
                <div className="text-xs font-normal text-[var(--ink-muted)]">
                  {remEnabled ? "Enabled" : "Paused"}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={remEnabled}
                aria-label="Toggle in-app alerts"
                onClick={() => setRemEnabled((prev) => !prev)}
                className={cn(
                  "pressable relative inline-flex h-[28px] w-[48px] items-center rounded-full border transition-colors duration-200 cursor-pointer shrink-0",
                  remEnabled
                    ? "bg-[var(--accent)] border-[var(--accent)]"
                    : "bg-[var(--card-solid)] border-[var(--line-strong)]"
                )}
              >
                <span
                  className={cn(
                    "inline-block h-[22px] w-[22px] rounded-full bg-white shadow-sm transition-transform duration-200",
                    remEnabled ? "translate-x-[22px]" : "translate-x-[2px]"
                  )}
                />
              </button>
            </div>

            <div className="p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-[var(--ink)]">
                  Browser Alerts
                </div>
                <div className="text-xs font-normal text-[var(--ink-muted)] capitalize">
                  {notifPerm}
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={requestNotif}
                disabled={notifPerm !== "default"}
              >
                {notifPerm === "granted"
                  ? "Allowed"
                  : notifPerm === "denied"
                  ? "Blocked"
                  : "Allow"}
              </Button>
            </div>
          </div>

          {notifPerm === "denied" && (
            <DisabledHint>
              Unblock notifications in your browser settings.
            </DisabledHint>
          )}
          {notifPerm === "unsupported" && (
            <DisabledHint>
              Browser notifications are not supported here.
            </DisabledHint>
          )}

          <div className="space-y-2">
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                disabled={saveNotifications.isPending}
                onClick={() => setNotifOpen(false)}
              >
                Cancel
              </Button>
              <Button
                loading={saveNotifications.isPending}
                disabled={!online}
                onClick={() => saveNotifications.mutate()}
              >
                {saveNotifications.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
            {!online && (
              <DisabledHint>
                Offline — reconnect to save preferences.
              </DisabledHint>
            )}
          </div>
        </div>
      </ModalSheet>

      {/* Language Sheet */}
      <ModalSheet
        open={langOpen}
        onClose={() => setLangOpen(false)}
        title="Language"
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--card-inset)] overflow-hidden">
            <button
              type="button"
              disabled={saveLanguage.isPending || !online}
              onClick={() => saveLanguage.mutate("en")}
              className="pressable w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer disabled:opacity-70"
            >
              <div>
                <div className="text-[14.5px] font-medium text-[var(--ink)]">
                  English
                </div>
                <div className="text-xs font-normal text-[var(--ink-muted)]">
                  Default interface language
                </div>
              </div>
              <Check className="h-[18px] w-[18px] text-[var(--accent-text)]" strokeWidth={2.5} />
            </button>
          </div>
          <p className="text-xs text-[var(--ink-muted)] leading-relaxed px-0.5">
            Rise OS currently supports English across all screens, study materials, and SSC CGL mock tests.
          </p>
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setLangOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* Help & Support Sheet */}
      <ModalSheet
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Help & Support"
      >
        <div className="space-y-3 text-[13.5px] leading-relaxed text-[var(--ink-muted)]">
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--card-inset)] p-3.5 space-y-1">
            <div className="font-semibold text-[var(--ink)]">Offline & Sync</div>
            <p>
              Previously loaded screens remain readable when offline. Reconnect to save new tasks, quiz attempts, or profile changes.
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--card-inset)] p-3.5 space-y-1">
            <div className="font-semibold text-[var(--ink)]">Smart Learning Setup</div>
            <p>
              Daily quizzes, Smart Notes, and Progress Analysis connect securely to Google Gemini on the backend using your server environment key. If unavailable, check your backend configuration.
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--card-inset)] p-3.5 space-y-1">
            <div className="font-semibold text-[var(--ink)]">Quiz & Mock Scoring</div>
            <p>
              SSC CGL Tier-I mock tests use 100 questions, a 60-minute timer, +2 marks for correct answers, and −0.5 marks for wrong answers.
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--card-inset)] p-3.5 space-y-1">
            <div className="font-semibold text-[var(--ink)]">Account & Data</div>
            <p>
              Use Privacy & Security to change your password, reset progress, or permanently delete your account and stored data.
            </p>
          </div>
          <div className="flex justify-end pt-1">
            <Button variant="secondary" onClick={() => setHelpOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      </ModalSheet>

      {/* About Sheet (Version, Builder & Complete Feature Guide) */}
      <ModalSheet
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        title="About Rise OS"
      >
        <div className="space-y-5">
          {/* Brand & Builder Summary */}
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--card-inset)] p-4 flex items-center gap-3.5">
            <RiseLogoMark size={52} />
            <div className="min-w-0 space-y-0.5">
              <div className="text-[18px] font-bold tracking-[-0.025em] text-[var(--ink)]">
                Rise OS
              </div>
              <div className="text-[12px] font-medium text-[var(--ink-muted)]">
                Become better, every day.
              </div>
              <div className="text-[12px] font-normal text-[var(--ink-subtle)] tabular-nums">
                Version {APP_VERSION}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--line)] bg-[var(--card-inset)] px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-[13px] font-medium text-[var(--ink-muted)]">
              Built by
            </span>
            <span className="text-[13.5px] font-semibold text-[var(--ink)]">
              @Siva Rama Krishna Reddy
            </span>
          </div>

          {/* Complete App & Feature Guide */}
          <div className="space-y-2.5">
            <div className="text-[13px] font-medium text-[var(--ink-muted)] px-0.5">
              How to use Rise OS
            </div>
            <p className="text-[13px] text-[var(--ink-muted)] leading-relaxed px-0.5 max-w-[64ch]">
              Rise OS brings your daily planning, routines, habits, goals, SSC CGL study workspace, analytics, and AI assistant into one focused system.
            </p>
            <div className="space-y-2.5">
              {FEATURE_GUIDE.map(({ icon: Icon, title, description, howTo }) => (
                <div
                  key={title}
                  className="rounded-2xl border border-[var(--line)] bg-[var(--card-inset)] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="h-8 w-8 rounded-lg bg-[var(--card-solid)] border border-[var(--line)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
                      <Icon className="h-[16px] w-[16px]" strokeWidth={2} />
                    </span>
                    <div className="text-[14px] font-semibold text-[var(--ink)]">
                      {title}
                    </div>
                  </div>
                  <p className="text-[12.5px] text-[var(--ink-muted)] leading-relaxed">
                    {description}
                  </p>
                  <p className="text-[12px] text-[var(--ink)] leading-relaxed pt-0.5">
                    <span className="font-semibold">How to use: </span>
                    {howTo}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <Button variant="secondary" onClick={() => setAboutOpen(false)}>
              Close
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
            <Input
              type="password"
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              required
            />
          </Field>
          <Field label="New Password (min 8 chars)">
            <Input
              type="password"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              minLength={8}
              required
            />
          </Field>
          <div className="space-y-2">
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={changePw.isPending}
                onClick={() => setPwOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={changePw.isPending} disabled={!online}>
                {changePw.isPending ? "Updating…" : "Update Password"}
              </Button>
            </div>
            {!online && (
              <DisabledHint>
                Offline — reconnect to update your password.
              </DisabledHint>
            )}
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
              onChange={(e) =>
                setResetScope(e.target.value as "progress_only" | "everything")
              }
            >
              <option value="progress_only">Progress only</option>
              <option value="everything">Everything (keeps login)</option>
            </Select>
          </Field>
          <Field label='Type "RESET" to confirm'>
            <Input
              value={resetText}
              onChange={(e) => setResetText(e.target.value)}
              placeholder="RESET"
            />
          </Field>
          <div className="space-y-2">
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                disabled={resetData.isPending}
                onClick={() => setResetOpen(false)}
              >
                Cancel
              </Button>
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
            <Input
              type="password"
              value={delPw}
              onChange={(e) => setDelPw(e.target.value)}
              required
            />
          </Field>
          <div className="space-y-2">
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={deleteAccount.isPending}
                onClick={() => setDelOpen(false)}
              >
                Cancel
              </Button>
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
              <DisabledHint>
                Offline — reconnect to delete your account.
              </DisabledHint>
            ) : !delPw ? (
              <DisabledHint>
                Enter your password to enable deletion.
              </DisabledHint>
            ) : null}
          </div>
        </form>
      </ModalSheet>
    </div>
  );
}
