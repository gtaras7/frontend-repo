"use client";

import { Bell, Footprints, HeartPulse, type LucideIcon, Pill } from "lucide-react";
import { useFormatter } from "next-intl";

import type { ReminderKind } from "@/lib/api/reminders-contract";

/**
 * One icon per kind of reminder. Figma `717:4346` shows the pill on every row; the earlier
 * Reminders frames (`16:196`, `16:260`) used a heart for blood pressure and a bell for the
 * screen, which reads better — agreed with the team, pending design confirmation.
 */
export const REMINDER_ICONS: Record<ReminderKind, LucideIcon> = {
  medication: Pill,
  bloodPressure: HeartPulse,
  activity: Footprints,
  custom: Bell,
};

/** "21:00" — 24-hour clock in both locales, as in Figma. */
export function useClock() {
  const format = useFormatter();
  return (iso: string) =>
    format.dateTime(new Date(iso), { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}
