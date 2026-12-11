"use client";

import { useFormatter, useTranslations } from "next-intl";

import { Badge, ProgressRing } from "@/components/ui";
import { colors, px, spacing, typography } from "@/design-tokens/tokens";
import type { RemindersToday } from "@/lib/api/reminders-contract";

import { remindersStyles } from "./reminders-styles";

/** Figma `Card/Today` (`717:4375`): done / total, progress ring, on-time streak. */
export function TodayCard({ data }: { data: RemindersToday }) {
  const t = useTranslations("reminders.today");
  const format = useFormatter();

  const total = data.reminders.length;
  const done = data.reminders.filter((reminder) => reminder.doneAt !== null).length;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  const streak = data.streak;

  return (
    <section aria-labelledby="reminders-today" style={{ ...remindersStyles.card, ...styles.card }}>
      <div style={styles.head}>
        <h2 id="reminders-today" style={remindersStyles.cardTitle}>
          {t("title")}
        </h2>
        {streak !== null && <Badge tone="primary">{t("streak", { days: streak.days })}</Badge>}
      </div>

      <div style={styles.progress}>
        <div style={styles.counts}>
          <p style={styles.count}>{t("count", { done, total })}</p>
          <p style={remindersStyles.muted}>{t("of")}</p>
        </div>
        {/* ProgressRing: 76px instance (717:4379). */}
        <ProgressRing value={percent} label={t("ringLabel")} size={76} />
      </div>

      <p style={remindersStyles.muted}>
        {streak === null
          ? t("noStreak")
          : t("streakNote", {
              date: format.dateTime(new Date(streak.since), { day: "numeric", month: "short" }),
            })}
      </p>
    </section>
  );
}

const styles = {
  // Card/Today: py 20, px 22, gap 12 (717:4375).
  card: { gap: px(spacing[3]), padding: `${px(spacing[5])} ${px(22)}` },
  // Head: gap 10 (717:4376).
  head: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: px(spacing[2.5]) },
  // Prog: gap 16 (717:4379).
  progress: { display: "flex", alignItems: "center", gap: px(spacing[4]) },
  counts: { display: "flex", flexDirection: "column", gap: 2 },
  count: {
    margin: 0,
    ...typography.textLgSemibold,
    fontWeight: typography.textXlBold.fontWeight,
    color: colors.textPrimary,
  },
} satisfies Record<string, React.CSSProperties>;
