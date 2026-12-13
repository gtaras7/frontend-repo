"use client";

import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { LogReadingDialog } from "@/components/features/health/LogReadingDialog";
import { Button, Callout, EmptyState, Skeleton, Toast } from "@/components/ui";
import type { Reminder, RemindersToday } from "@/lib/api/reminders-contract";

import { useClock } from "./reminder-display";
import { REMINDERS_LAYOUT_CSS, remindersClassNames, remindersStyles } from "./reminders-styles";
import { ScheduleList } from "./ScheduleList";
import { TodayCard } from "./TodayCard";
import { UpNextCard } from "./UpNextCard";
import {
  nextDue,
  useCompleteReminder,
  useRefreshReminders,
  useRemindersToday,
  useToggleSnooze,
} from "./useReminders";

const TOAST_MS = 5000;

/**
 * Reminders body — Figma `717:4346` (US024).
 * Mounted in `app/[locale]/(app)/reminders/page.tsx` under `RemindersQueryProvider`.
 */
export function RemindersScreen() {
  const t = useTranslations("reminders");
  const query = useRemindersToday();

  if (query.isPending) {
    return (
      <RemindersBody>
        <Skeleton label={t("loading")} />
      </RemindersBody>
    );
  }

  if (query.isError) {
    return (
      <RemindersBody>
        <div aria-live="polite" style={remindersStyles.errorStack}>
          <Callout tone="danger" title={t("error.title")}>
            {t("error.body")}
          </Callout>
          <Button
            variant="secondary"
            size="sm"
            loading={query.isFetching}
            loadingLabel={t("error.retry")}
            onClick={() => {
              void query.refetch();
            }}
          >
            {t("error.retry")}
          </Button>
        </div>
      </RemindersBody>
    );
  }

  if (query.data.reminders.length === 0) {
    return (
      <RemindersBody>
        <EmptyState icon={Bell} title={t("empty.title")}>
          {t("empty.body")}
        </EmptyState>
      </RemindersBody>
    );
  }

  return <RemindersContent data={query.data} />;
}

type Notice =
  | { kind: "done"; title: string; at: string }
  | { kind: "snoozed" | "unsnoozed"; title: string; time: string }
  | { kind: "error" };

function RemindersContent({ data }: { data: RemindersToday }) {
  const t = useTranslations("reminders");
  const clock = useClock();
  const complete = useCompleteReminder();
  const snooze = useToggleSnooze();
  const refreshReminders = useRefreshReminders();

  // A blood-pressure reminder is completed by logging the reading.
  const [logging, setLogging] = useState<Reminder | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    if (notice === null) return;
    const timer = setTimeout(() => {
      setNotice(null);
    }, TOAST_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [notice]);

  function markDone(reminder: Reminder) {
    complete.mutate(
      { reminderId: reminder.id },
      {
        onSuccess: () => {
          setNotice({ kind: "done", title: reminder.title, at: new Date().toISOString() });
        },
        onError: () => {
          setNotice({ kind: "error" });
        },
      },
    );
  }

  function onComplete(reminder: Reminder) {
    if (reminder.kind === "bloodPressure") setLogging(reminder);
    else markDone(reminder);
  }

  function onSnooze(reminder: Reminder) {
    snooze.mutate(reminder, {
      onSuccess: ({ snoozed, time }) => {
        setNotice({ kind: snoozed ? "snoozed" : "unsnoozed", title: reminder.title, time });
      },
      onError: () => {
        setNotice({ kind: "error" });
      },
    });
  }

  const upNext = nextDue(data.reminders);
  const completingId = complete.isPending ? complete.variables.reminderId : null;
  const snoozingId = snooze.isPending ? snooze.variables.id : null;

  return (
    <RemindersBody>
      <div className={remindersClassNames.cardRow} style={remindersStyles.cardRow}>
        <UpNextCard
          reminder={upNext}
          onComplete={onComplete}
          onSnooze={onSnooze}
          completing={upNext !== null && completingId === upNext.id}
          snoozing={upNext !== null && snoozingId === upNext.id}
        />
        <TodayCard data={data} />
      </div>

      <ScheduleList
        reminders={data.reminders}
        onComplete={onComplete}
        onUnsnooze={onSnooze}
        upNextId={upNext?.id ?? null}
        pendingId={completingId ?? snoozingId}
      />

      {logging !== null && (
        // The reading is saved once, in the shared Health record, with this reminder's id —
        // that is what ticks the reminder off, so the dashboard and Reminders always agree.
        <LogReadingDialog
          reminderId={logging.id}
          onClose={() => {
            setLogging(null);
          }}
          onSaved={(reading) => {
            setLogging(null);
            void refreshReminders();
            setNotice({ kind: "done", title: logging.title, at: reading.takenAt });
          }}
        />
      )}

      {notice !== null && (
        <Toast
          title={notice.kind === "error" ? t("toast.error.title") : t(`toast.${notice.kind}.title`)}
          message={
            notice.kind === "error"
              ? t("toast.error.message")
              : notice.kind === "done"
                ? t("toast.done.message", { title: notice.title, time: clock(notice.at) })
                : t(`toast.${notice.kind}.message`, {
                    title: notice.title,
                    time: clock(notice.time),
                  })
          }
          dismissLabel={t("toast.dismiss")}
          onDismiss={() => {
            setNotice(null);
          }}
          style={remindersStyles.toast}
        />
      )}
    </RemindersBody>
  );
}

/** Container-query root + padded body (Figma `717:4357`); see `REMINDERS_LAYOUT_CSS`. */
function RemindersBody({ children }: { children: React.ReactNode }) {
  return (
    <div className={remindersClassNames.root}>
      <style href="cardioguard-reminders-layout" precedence="components">
        {REMINDERS_LAYOUT_CSS}
      </style>
      <div className={remindersClassNames.body} style={remindersStyles.body}>
        {children}
      </div>
    </div>
  );
}
