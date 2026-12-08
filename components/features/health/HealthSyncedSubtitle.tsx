"use client";

import { useFormatter, useNow, useTranslations } from "next-intl";

import { useHealthDashboard } from "./useHealthDashboard";

/** Header subtitle: "Synced 9 min ago · Your cardiovascular snapshot" once data has loaded. */
export function HealthSyncedSubtitle() {
  const t = useTranslations("health.header");
  const format = useFormatter();
  // Re-render every minute so "9 min ago" stays current.
  const now = useNow({ updateInterval: 60_000 });
  const { data } = useHealthDashboard();

  if (data === undefined) return t("snapshot");
  return t("synced", { when: format.relativeTime(new Date(data.syncedAt), now) });
}
