"use client";

import { useTranslations } from "next-intl";

import { useClock } from "./reminder-display";
import { nextDue, useRemindersToday } from "./useReminders";

/** Header subtitle: "6 reminders today · next at 21:00" once data has loaded (`717:4346`). */
export function RemindersSubtitle() {
  const t = useTranslations("reminders.header");
  const clock = useClock();
  const { data } = useRemindersToday();

  if (data === undefined) return t("loading");
  const count = data.reminders.length;
  if (count === 0) return t("none");
  const next = nextDue(data.reminders);
  if (next === null) return t("allDone", { count });
  return t("next", { count, time: clock(next.dueAt) });
}
