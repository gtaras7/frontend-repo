"use client";

import { Calendar } from "lucide-react";
import { useFormatter, useNow, useTranslations } from "next-intl";

import { Button, SectionHead } from "@/components/ui";
import { colors, px, radius, spacing, typography } from "@/design-tokens/tokens";
import type { Reminder } from "@/lib/api/reminders-contract";

import { REMINDER_ICONS, useClock } from "./reminder-display";
import { remindersClassNames, remindersStyles } from "./reminders-styles";

interface ScheduleListProps {
  reminders: readonly Reminder[];
  onComplete: (reminder: Reminder) => void;
  onUnsnooze: (reminder: Reminder) => void;
  upNextId: string | null;
  /** Id of the reminder whose action is saving, if any. */
  pendingId: string | null;
}

/** "Today's schedule" Section Head (`717:4385`) and the Schedule card (`717:4386`). */
export function ScheduleList({
  reminders,
  onComplete,
  onUnsnooze,
  upNextId,
  pendingId,
}: ScheduleListProps) {
  const t = useTranslations("reminders.schedule");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });

  return (
    <section aria-label={t("title")} style={styles.section}>
      <SectionHead
        icon={Calendar}
        title={t("title")}
        meta={format.dateTime(now, { weekday: "long", day: "numeric", month: "short" })}
      />
      <ul style={{ ...remindersStyles.card, ...styles.card }}>
        {reminders.map((reminder) => (
          <ScheduleRow
            key={reminder.id}
            reminder={reminder}
            onComplete={onComplete}
            onUnsnooze={upNextId === reminder.id ? undefined : onUnsnooze}
            pending={pendingId === reminder.id}
            disabled={pendingId !== null && pendingId !== reminder.id}
          />
        ))}
      </ul>
    </section>
  );
}

function ScheduleRow({
  reminder,
  onComplete,
  onUnsnooze,
  pending,
  disabled,
}: {
  reminder: Reminder;
  onComplete: (reminder: Reminder) => void;
  onUnsnooze: ((reminder: Reminder) => void) | undefined;
  pending: boolean;
  disabled: boolean;
}) {
  const t = useTranslations("reminders.schedule");
  const clock = useClock();
  const Icon = REMINDER_ICONS[reminder.kind];
  const done = reminder.doneAt !== null;

  const detail = reminder.reading !== null ? t("logged", reminder.reading) : reminder.detail;

  return (
    <li className={remindersClassNames.scheduleRow} style={styles.row}>
      <span style={{ ...styles.time, color: done ? colors.textTertiary : colors.textPrimary }}>
        {clock(reminder.dueAt)}
      </span>
      <span
        aria-hidden="true"
        style={{
          ...styles.dot,
          backgroundColor: done ? colors.status.success : colors.primary,
        }}
      />
      <span aria-hidden="true" style={styles.tile}>
        <Icon size={18} />
      </span>
      <div style={styles.info}>
        <p style={{ ...styles.title, color: done ? colors.textSecondary : colors.textPrimary }}>
          {reminder.title}
        </p>
        {detail !== null && <p style={styles.detail}>{detail}</p>}
      </div>

      {!done && reminder.snoozedFrom !== null && onUnsnooze !== undefined && (
        <button
          type="button"
          className={remindersClassNames.link}
          aria-label={t("unsnoozeLabel", { title: reminder.title })}
          disabled={pending || disabled}
          onClick={() => {
            onUnsnooze(reminder);
          }}
          style={styles.link}
        >
          {t("unsnooze")}
        </button>
      )}

      {reminder.doneAt !== null ? (
        <span style={styles.status}>
          {t(reminder.kind === "medication" ? "taken" : "done", {
            time: clock(reminder.doneAt),
          })}
        </span>
      ) : reminder.kind === "bloodPressure" ? (
        <button
          type="button"
          className={remindersClassNames.link}
          aria-haspopup="dialog"
          aria-label={t("logReadingLabel", { title: reminder.title })}
          disabled={disabled}
          onClick={() => {
            onComplete(reminder);
          }}
          style={styles.link}
        >
          {t("logReading")}
        </button>
      ) : (
        <Button
          size="sm"
          loading={pending}
          loadingLabel={t("saving")}
          disabled={disabled}
          aria-label={t("markDoneLabel", { title: reminder.title })}
          onClick={() => {
            onComplete(reminder);
          }}
          style={styles.action}
        >
          {t("markDone")}
        </Button>
      )}
    </li>
  );
}

const styles = {
  section: { display: "flex", flexDirection: "column", gap: px(spacing[5]) },
  // Schedule: py 6, px 22 (717:4386).
  card: { margin: 0, padding: `${px(spacing[1.5])} ${px(22)}`, listStyle: "none" },
  // ScheduleRow: gap 14, py 14, min height 62 (700:3410).
  row: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: px(14),
    rowGap: px(spacing[2]),
    minHeight: 62,
    padding: `${px(14)} 0`,
  },
  time: { flexShrink: 0, minWidth: 36, ...typography.textXs, fontVariantNumeric: "tabular-nums" },
  dot: { flexShrink: 0, width: 10, height: 10, borderRadius: radius.full },
  // IconTile md: 34px, grey-100, p 8, radius 8 — off-scale, as in Dialog (699:3333).
  tile: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    width: 34,
    height: 34,
    borderRadius: px(8),
    backgroundColor: colors.grey100,
    color: colors.iconDefault,
  },
  info: { display: "flex", flexDirection: "column", gap: 1, flex: "1 1 120px", minWidth: 0 },
  title: { margin: 0, ...typography.textSm },
  detail: { margin: 0, ...typography.textXs, color: colors.textTertiary },
  // The trailing status/action stays right-aligned, also when it wraps on narrow screens.
  status: {
    flexShrink: 0,
    marginLeft: "auto",
    ...typography.textXs,
    color: colors.status.success,
  },
  // Mark done: 100 wide (700:3433).
  action: { minWidth: 100, marginLeft: "auto" },
  // "Log reading" link state (700:3445): plain text, secondary.
  link: {
    flexShrink: 0,
    marginLeft: "auto",
    padding: `${px(spacing[1])} ${px(spacing[2])}`,
    border: "none",
    borderRadius: radius.sm,
    background: "none",
    cursor: "pointer",
    ...typography.textXs,
    color: colors.textSecondary,
  },
} satisfies Record<string, React.CSSProperties>;
