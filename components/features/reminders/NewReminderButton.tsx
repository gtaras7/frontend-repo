"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { HeaderActionButton, Toast } from "@/components/ui";
import type { NewCustomReminder } from "@/lib/api/reminders-contract";

import { CustomReminderDialog } from "./CustomReminderDialog";
import { remindersStyles } from "./reminders-styles";

const TOAST_MS = 5000;

/** Reminders header "New reminder" (App Header instance, `717:4346`) and the US024 dialog. */
export function NewReminderButton() {
  const t = useTranslations("reminders");
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<NewCustomReminder | null>(null);

  useEffect(() => {
    if (created === null) return;
    const timer = setTimeout(() => {
      setCreated(null);
    }, TOAST_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [created]);

  return (
    <>
      <HeaderActionButton
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t("newReminder")}
      </HeaderActionButton>

      {open && (
        <CustomReminderDialog
          onClose={() => {
            setOpen(false);
          }}
          onCreated={(reminder) => {
            setOpen(false);
            setCreated(reminder);
          }}
        />
      )}

      {created !== null && (
        <Toast
          title={t("toast.created.title")}
          message={t("toast.created.message", {
            title: created.title,
            when: format.dateTime(new Date(created.dueAt), {
              weekday: "short",
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
              hourCycle: "h23",
            }),
          })}
          dismissLabel={t("toast.dismiss")}
          onDismiss={() => {
            setCreated(null);
          }}
          style={remindersStyles.toast}
        />
      )}
    </>
  );
}
