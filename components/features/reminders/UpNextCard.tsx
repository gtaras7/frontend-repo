"use client";

import { Bell, CheckCircle2 } from "lucide-react";
import { useFormatter, useNow, useTranslations } from "next-intl";

import { Badge, Button } from "@/components/ui";
import { colors, px, radius, spacing, typography } from "@/design-tokens/tokens";
import type { Reminder } from "@/lib/api/reminders-contract";

import { REMINDER_ICONS, useClock } from "./reminder-display";
import { remindersStyles } from "./reminders-styles";

interface UpNextCardProps {
  /** The next reminder still due today, or `null` when everything is done. */
  reminder: Reminder | null;
  onComplete: (reminder: Reminder) => void;
  onSnooze: (reminder: Reminder) => void;
  completing: boolean;
  snoozing: boolean;
}

/** Figma `Card/Up next` (`717:4359`): strip with the countdown, the reminder, its actions. */
export function UpNextCard({
  reminder,
  onComplete,
  onSnooze,
  completing,
  snoozing,
}: UpNextCardProps) {
  const t = useTranslations("reminders.upNext");
  const format = useFormatter();
  const clock = useClock();
  // Re-render every minute so "in 15 min" stays current.
  const now = useNow({ updateInterval: 60_000 });

  return (
    <section aria-labelledby="reminders-up-next" style={remindersStyles.card}>
      <div style={styles.strip}>
        <Bell size={16} aria-hidden="true" style={styles.stripIcon} />
        <h2 id="reminders-up-next" style={styles.stripLabel}>
          {t("label")}
        </h2>
        {reminder !== null && (
          <Badge tone="primary" style={styles.countdown}>
            {format.relativeTime(new Date(reminder.dueAt), now)}
          </Badge>
        )}
      </div>

      {reminder === null ? (
        <div style={styles.body}>
          <div style={styles.reminder}>
            <span aria-hidden="true" style={{ ...styles.tile, ...styles.tileDone }}>
              <CheckCircle2 size={24} />
            </span>
            <div style={styles.info}>
              <p style={styles.title}>{t("allDone.title")}</p>
              <p style={styles.detail}>{t("allDone.body")}</p>
            </div>
          </div>
        </div>
      ) : (
        <UpNextBody
          reminder={reminder}
          when={t("when", {
            time: clock(reminder.dueAt),
            detail: reminder.detail ?? "",
            hasDetail: reminder.detail === null ? "no" : "yes",
          })}
          onComplete={onComplete}
          onSnooze={onSnooze}
          completing={completing}
          snoozing={snoozing}
        />
      )}
    </section>
  );
}

function UpNextBody({
  reminder,
  when,
  onComplete,
  onSnooze,
  completing,
  snoozing,
}: Omit<UpNextCardProps, "reminder"> & { reminder: Reminder; when: string }) {
  const t = useTranslations("reminders.upNext");
  const clock = useClock();
  const Icon = REMINDER_ICONS[reminder.kind];
  const busy = completing || snoozing;
  const snoozed = reminder.snoozedFrom !== null;

  return (
    <div style={styles.body}>
      <div style={styles.reminder}>
        <span aria-hidden="true" style={styles.tile}>
          <Icon size={24} />
        </span>
        <div style={styles.info}>
          <p style={styles.title}>{reminder.title}</p>
          <p style={styles.detail}>{when}</p>
          {reminder.snoozedFrom !== null && (
            <p style={styles.snoozedFrom}>
              {t("snoozedFrom", { time: clock(reminder.snoozedFrom) })}
            </p>
          )}
        </div>
      </div>

      <div style={styles.actions}>
        <Button
          size="sm"
          loading={completing}
          loadingLabel={t("saving")}
          disabled={busy && !completing}
          aria-haspopup={reminder.kind === "bloodPressure" ? "dialog" : undefined}
          onClick={() => {
            onComplete(reminder);
          }}
          style={styles.primaryAction}
        >
          {reminder.kind === "bloodPressure"
            ? t("logReading")
            : reminder.kind === "medication"
              ? t("markTaken")
              : t("markDone")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          loading={snoozing}
          loadingLabel={snoozed ? t("unsnoozing") : t("snoozing")}
          disabled={busy && !snoozing}
          onClick={() => {
            onSnooze(reminder);
          }}
          style={styles.snooze}
        >
          {snoozed ? t("unsnooze") : t("snooze")}
        </Button>
      </div>
    </div>
  );
}

const styles = {
  // Strip: primary-light fill, py 14, px 22, gap 8, bottom border (717:4360).
  strip: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: px(spacing[2]),
    padding: `${px(14)} ${px(22)}`,
    backgroundColor: colors.primaryLight,
    borderBottom: `1px solid ${colors.borderSubtle}`,
  },
  stripIcon: { flexShrink: 0, color: colors.primary },
  stripLabel: {
    margin: 0,
    ...typography.captionXs,
    color: colors.primary,
    textTransform: "uppercase",
  },
  countdown: { fontWeight: typography.textSmSemibold.fontWeight },
  // Body: py 20, px 22, gap 18 (717:4365).
  body: {
    display: "flex",
    flexDirection: "column",
    gap: px(18),
    padding: `${px(spacing[5])} ${px(22)}`,
  },
  // Med: gap 14 (717:4366).
  reminder: { display: "flex", alignItems: "flex-start", gap: px(14) },
  // BigPill: primary fill, p 12, radius 10, white 24px icon (717:4367).
  tile: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    padding: px(spacing[3]),
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    color: colors.baseWhite,
  },
  tileDone: { backgroundColor: colors.status.successLight, color: colors.status.success },
  info: { display: "flex", flexDirection: "column", gap: 2, minWidth: 0 },
  title: {
    margin: 0,
    ...typography.textMdSemibold,
    fontWeight: typography.textXlBold.fontWeight,
    color: colors.textPrimary,
  },
  detail: { margin: 0, ...typography.textSm, color: colors.textSecondary },
  snoozedFrom: { margin: 0, ...typography.textXs, color: colors.textTertiary },
  // Buttons: gap 10; Mark taken 130 wide, Snooze 100 wide (717:4372).
  actions: { display: "flex", flexWrap: "wrap", gap: px(spacing[2.5]) },
  primaryAction: { minWidth: 130 },
  snooze: { minWidth: 100 },
} satisfies Record<string, React.CSSProperties>;
