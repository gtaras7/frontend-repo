"use client";

import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button, Callout, Dialog, TextInput } from "@/components/ui";
import { colors, px, spacing, typography } from "@/design-tokens/tokens";
import type { NewCustomReminder } from "@/lib/api/reminders-contract";

import { useCreateCustomReminder } from "./useReminders";

/** Longest reminder text the dialog accepts. */
export const CUSTOM_REMINDER_MAX_LENGTH = 80;

type TitleError = "titleRequired" | "titleTooLong";
type WhenError = "whenRequired" | "whenPast";

/** `YYYY-MM-DDTHH:mm` in local time — the value format of `<input type="datetime-local">`. */
function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function validate(
  title: string,
  when: string,
  now: number,
):
  | { ok: true; reminder: NewCustomReminder }
  | { ok: false; errors: { title?: TitleError; when?: WhenError } } {
  const errors: { title?: TitleError; when?: WhenError } = {};
  const trimmed = title.trim();
  if (trimmed === "") errors.title = "titleRequired";
  else if (trimmed.length > CUSTOM_REMINDER_MAX_LENGTH) errors.title = "titleTooLong";

  // `datetime-local` values without a zone are parsed as local time.
  const dueAt = when === "" ? Number.NaN : new Date(when).getTime();
  if (Number.isNaN(dueAt)) errors.when = "whenRequired";
  else if (dueAt <= now) errors.when = "whenPast";

  if (errors.title !== undefined || errors.when !== undefined) return { ok: false, errors };
  return { ok: true, reminder: { title: trimmed, dueAt: new Date(dueAt).toISOString() } };
}

interface CustomReminderDialogProps {
  onClose: () => void;
  onCreated: (reminder: NewCustomReminder) => void;
}

/**
 * US024 "Custom reminder" (Figma `717:4394`): a one-off reminder that fires once, then
 * clears. "When?" is a native date-and-time field instead of Figma's free-text box, so the
 * value is always a real time. Icon: bell instead of Figma's pill (agreed, pending design).
 */
export function CustomReminderDialog({ onClose, onCreated }: CustomReminderDialogProps) {
  const t = useTranslations("reminders.custom");
  const mutation = useCreateCustomReminder();
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [errors, setErrors] = useState<{ title?: TitleError; when?: WhenError }>({});
  // Earliest selectable time, fixed when the dialog opens.
  const [min] = useState(() => toLocalInputValue(new Date()));

  return (
    <Dialog open onClose={onClose} title={t("title")} description={t("description")} icon={Bell}>
      <form
        noValidate
        style={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          const result = validate(title, when, Date.now());
          if (!result.ok) {
            setErrors(result.errors);
            return;
          }
          setErrors({});
          mutation.mutate(result.reminder, {
            onSuccess: () => {
              onCreated(result.reminder);
            },
          });
        }}
      >
        <TextInput
          label={t("what.label")}
          helperText={t("what.helper")}
          errorText={
            errors.title === undefined
              ? undefined
              : t(`errors.${errors.title}`, { max: CUSTOM_REMINDER_MAX_LENGTH })
          }
          placeholder={t("what.placeholder")}
          autoComplete="off"
          maxLength={CUSTOM_REMINDER_MAX_LENGTH}
          required
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
        />
        <TextInput
          type="datetime-local"
          label={t("when.label")}
          helperText={t("when.helper")}
          errorText={errors.when === undefined ? undefined : t(`errors.${errors.when}`)}
          min={min}
          required
          value={when}
          onChange={(event) => {
            setWhen(event.target.value);
          }}
        />

        <p style={styles.note}>{t("note")}</p>

        {mutation.isError && (
          <div aria-live="polite">
            <Callout tone="danger" title={t("saveError.title")}>
              {t("saveError.body")}
            </Callout>
          </div>
        )}

        <div style={styles.actions}>
          <Button variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" loading={mutation.isPending} loadingLabel={t("creating")}>
            {t("create")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

const styles = {
  // Dialog content: gap 14 (717:4394).
  form: { display: "flex", flexDirection: "column", gap: px(14) },
  note: { margin: 0, ...typography.textXs, color: colors.textTertiary },
  // Actions: right-aligned, 10px gap, 6px top padding (717:4403).
  actions: {
    display: "flex",
    justifyContent: "flex-end",
    gap: px(spacing[2.5]),
    paddingTop: px(spacing[1.5]),
  },
} satisfies Record<string, React.CSSProperties>;
