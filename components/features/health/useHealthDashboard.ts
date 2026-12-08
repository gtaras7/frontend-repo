"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";

import { loadHealthDashboard } from "@/lib/api/health";

export const healthQueryKeys = {
  /** Every locale's dashboard — invalidate this after a write. */
  all: ["health", "dashboard"] as const,
  dashboard: (locale: "en" | "el") => ["health", "dashboard", locale] as const,
};

export function useHealthDashboard() {
  const rawLocale = useLocale();
  const locale = rawLocale === "el" ? "el" : "en";
  return useQuery({
    queryKey: healthQueryKeys.dashboard(locale),
    queryFn: ({ signal }) => loadHealthDashboard(locale, signal),
    retry: false,
    refetchOnWindowFocus: false,
  });
}
