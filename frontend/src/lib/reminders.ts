import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Reminder } from "@/types/api";

export function useReminderPoller() {
  const { user, targets } = useAuth();
  const notifiedIds = useRef<Set<string>>(new Set());

  const { data } = useQuery({
    queryKey: ["reminders", "active"],
    queryFn: () => api.get<{ reminders: Reminder[] }>("/api/reminders?include_dismissed=false"),
    enabled: Boolean(user && targets?.reminders_enabled),
    refetchInterval: 60_000,
  });

  useEffect(() => {
    if (!targets?.reminders_enabled || !data?.reminders?.length) return;
    const now = Date.now();
    for (const r of data.reminders) {
      if (r.dismissed || notifiedIds.current.has(r.id)) continue;
      const due = new Date(r.remind_at).getTime();
      // Fire reminders due within the last 10 minutes or now
      if (!Number.isNaN(due) && due <= now && now - due < 10 * 60_000) {
        notifiedIds.current.add(r.id);
        toast(r.title, { description: r.message || "Scheduled RISE OS reminder" });
        if (
          targets.browser_notifications &&
          typeof Notification !== "undefined" &&
          Notification.permission === "granted"
        ) {
          try {
            new Notification(r.title, { body: r.message || "Scheduled RISE OS reminder" });
          } catch {
            // Browser rejected notification creation
          }
        }
      }
    }
  }, [data, targets]);
}
