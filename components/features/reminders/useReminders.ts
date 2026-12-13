"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";

import {
  completeReminder,
  createCustomReminder,
  loadRemindersToday,
  snoozeReminder,
  unsnoozeReminder,
} from "@/lib/api/reminders";
import type { NewCustomReminder, Reminder, ReminderCompletion } from "@/lib/api/reminders-contract";

export const remindersQueryKeys = {
  /** Every Reminders query (today in each locale) — invalidate after a write. */
  all: ["reminders"] as const,
  today: (locale: "en" | "el") => ["reminders", "today", locale] as const,
};

function useAppLocale(): "en" | "el" {
  return useLocale() === "el" ? "el" : "en";
}

export function useRemindersToday() {
  const locale = useAppLocale();
  return useQuery({
    queryKey: remindersQueryKeys.today(locale),
    queryFn: ({ signal }) => loadRemindersToday(locale, signal),
    retry: false,
    refetchOnWindowFocus: false,
  });
}

/** The first reminder still due today, or `null` when everything is done. */
export function nextDue(reminders: readonly Reminder[]): Reminder | null {
  return reminders.find((reminder) => reminder.doneAt === null) ?? null;
}

/** Refetches Reminders, e.g. after a reading logged from a reminder. */
export function useRefreshReminders() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: remindersQueryKeys.all });
}

export function useCompleteReminder() {
  const invalidate = useRefreshReminders();
  return useMutation({
    mutationFn: (completion: ReminderCompletion) => completeReminder(completion),
    onSuccess: invalidate,
  });
}

/** What a Snooze / Unsnooze press did: snoozed until `time`, or back to its original `time`. */
export interface SnoozeResult {
  snoozed: boolean;
  time: string;
}

/** "Snooze" on a reminder that is not snoozed, "Unsnooze" on one that is. */
export function useToggleSnooze() {
  const invalidate = useRefreshReminders();
  return useMutation({
    mutationFn: async (reminder: Reminder): Promise<SnoozeResult> => {
      if (reminder.snoozedFrom === null) {
        return { snoozed: true, time: await snoozeReminder(reminder) };
      }
      await unsnoozeReminder(reminder.id);
      return { snoozed: false, time: reminder.snoozedFrom };
    },
    onSuccess: invalidate,
  });
}

export function useCreateCustomReminder() {
  const invalidate = useRefreshReminders();
  return useMutation({
    mutationFn: (reminder: NewCustomReminder) => createCustomReminder(reminder),
    onSuccess: invalidate,
  });
}
