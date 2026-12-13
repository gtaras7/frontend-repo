"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Activity } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { Button, Callout, Dialog, TextInput } from "@/components/ui";
import { colors, px, radius, spacing, typography } from "@/design-tokens/tokens";
import { logBloodPressureReading } from "@/lib/api/health";
import type { HealthDashboard, NewBloodPressureReading } from "@/lib/api/health-contract";

import {
  bpErrorMessage,
  type BpErrors,
  type BpField,
  validateBloodPressure,
} from "./bp-validation";
import { healthQueryKeys } from "./useHealthDashboard";

interface LogReadingDialogProps {
  onClose: () => void;
  onSaved: (reading: NewBloodPressureReading) => void;
  /** Set when logging from a blood-pressure reminder, so the reading ticks that one off. */
  reminderId?: string;
}

/**
 * "Log a reading" dialog. No dedicated Figma frame exists yet: it reuses the US023
 * correction dialog (`539:3017`) layout — head, current-value box, fields, note, actions.
 * Used by the Health header and by blood-pressure reminders: both save the same reading.
 */
export function LogReadingDialog({ onClose, onSaved, reminderId }: LogReadingDialogProps) {
  const t = useTranslations("health.logReading");
  const queryClient = useQueryClient();
  const locale = useLocale() === "el" ? "el" : "en";
  // Read the cached dashboard once; subscribing with useQuery would refetch it on open.
  const [lastBp] = useState(
    () =>
      queryClient.getQueryData<HealthDashboard>(healthQueryKeys.dashboard(locale))?.vitals
        ?.bloodPressure ?? null,
  );

  const [systolic, setSystolic] = useState("");
  const [diastolic, setDiastolic] = useState("");
  const [errors, setErrors] = useState<BpErrors>({});

  const mutation = useMutation({
    mutationFn: (reading: NewBloodPressureReading) => logBloodPressureReading(reading),
    onSuccess: async (_, reading) => {
      await queryClient.invalidateQueries({ queryKey: healthQueryKeys.all });
      onSaved(reading);
    },
  });

  function errorText(field: BpField): string | undefined {
    const error = errors[field];
    if (error === undefined) return undefined;
    const message = bpErrorMessage(field, error);
    return t(message.key, message.values);
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={t("title")}
      description={t("description")}
      icon={Activity}
    >
      <form
        noValidate
        style={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          const result = validateBloodPressure(systolic, diastolic);
          if (!result.ok) {
            setErrors(result.errors);
            return;
          }
          setErrors({});
          mutation.mutate({
            systolic: result.systolic,
            diastolic: result.diastolic,
            takenAt: new Date().toISOString(),
            ...(reminderId === undefined ? {} : { reminderId }),
          });
        }}
      >
        {lastBp !== null && (
          <div style={styles.current}>
            <p style={styles.currentLabel}>{t("lastRecorded")}</p>
            <p style={styles.currentValue}>
              {t("value", { systolic: lastBp.systolic, diastolic: lastBp.diastolic })}
            </p>
          </div>
        )}

        <div style={styles.fields}>
          <TextInput
            label={t("systolic.label")}
            helperText={t("systolic.helper")}
            errorText={errorText("systolic")}
            inputMode="numeric"
            autoComplete="off"
            required
            value={systolic}
            onChange={(event) => {
              setSystolic(event.target.value);
            }}
          />
          <TextInput
            label={t("diastolic.label")}
            helperText={t("diastolic.helper")}
            errorText={errorText("diastolic")}
            inputMode="numeric"
            autoComplete="off"
            required
            value={diastolic}
            onChange={(event) => {
              setDiastolic(event.target.value);
            }}
          />
        </div>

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
          <Button type="submit" loading={mutation.isPending} loadingLabel={t("saving")}>
            {t("save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

const styles = {
  form: { display: "flex", flexDirection: "column", gap: px(spacing[4]) },
  // Current Value: grey-100 box, py 10, px 12, radius 10, gap 4 (539:3024).
  current: {
    display: "flex",
    flexDirection: "column",
    gap: px(spacing[1]),
    padding: `${px(spacing[2.5])} ${px(spacing[3])}`,
    borderRadius: radius.md,
    backgroundColor: colors.grey100,
  },
  currentLabel: { margin: 0, ...typography.textXs, color: colors.textTertiary },
  currentValue: { margin: 0, ...typography.textLgSemibold, color: colors.textPrimary },
  fields: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: px(spacing[3]),
    alignItems: "start",
  },
  note: { margin: 0, ...typography.textXs, color: colors.textTertiary },
  // Actions: right-aligned, 10px gap (539:3048).
  actions: {
    display: "flex",
    justifyContent: "flex-end",
    gap: px(spacing[2.5]),
  },
} satisfies Record<string, React.CSSProperties>;
