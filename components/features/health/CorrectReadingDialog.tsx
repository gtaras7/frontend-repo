"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pill } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import { Button, Callout, Checkbox, Chip, Dialog, TextInput } from "@/components/ui";
import { colors, px, radius, spacing, typography } from "@/design-tokens/tokens";
import { correctBloodPressureReading } from "@/lib/api/health";
import type {
  BloodPressureCorrection,
  CorrectionReason,
  HealthDashboard,
} from "@/lib/api/health-contract";

import {
  bpErrorMessage,
  type BpErrors,
  type BpField,
  validateBloodPressure,
} from "./bp-validation";
import { healthQueryKeys } from "./useHealthDashboard";

const REASONS: readonly CorrectionReason[] = ["wrongValue", "remeasured", "deviceError", "other"];

export type CorrectableReading = NonNullable<HealthDashboard["attention"]>;

interface CorrectReadingDialogProps {
  reading: CorrectableReading;
  onClose: () => void;
  onSaved: (correction: BloodPressureCorrection) => void;
}

/**
 * US023 "Correct a reading" — Figma `Correction Modal/Dialog` (`539:3017`).
 *
 * Deviations from the frame, for UX review:
 * - Figma shows one "Corrected systolic" field; a blood-pressure reading has two values,
 *   so both are editable, prefilled with the recorded values.
 * - Figma pre-selects "Wrong value"; no reason is pre-selected here, so the patient
 *   chooses one deliberately (required).
 */
export function CorrectReadingDialog({ reading, onClose, onSaved }: CorrectReadingDialogProps) {
  const t = useTranslations("health.correction");
  const tForm = useTranslations("health.logReading");
  const format = useFormatter();
  const queryClient = useQueryClient();

  const [reason, setReason] = useState<CorrectionReason | null>(null);
  const [systolic, setSystolic] = useState(String(reading.systolic));
  const [diastolic, setDiastolic] = useState(String(reading.diastolic));
  const [keepOriginalVisible, setKeepOriginalVisible] = useState(true);
  const [errors, setErrors] = useState<BpErrors>({});
  const [reasonMissing, setReasonMissing] = useState(false);
  const [unchanged, setUnchanged] = useState(false);

  const mutation = useMutation({
    mutationFn: (correction: BloodPressureCorrection) => correctBloodPressureReading(correction),
    onSuccess: async (_, correction) => {
      await queryClient.invalidateQueries({ queryKey: healthQueryKeys.all });
      onSaved(correction);
    },
  });

  function errorText(field: BpField): string | undefined {
    const error = errors[field];
    if (error !== undefined) {
      const message = bpErrorMessage(field, error);
      return tForm(message.key, message.values);
    }
    if (unchanged && field === "systolic") return t("errors.unchanged");
    return undefined;
  }

  const takenAt = new Date(reading.takenAt);
  const original = tForm("value", { systolic: reading.systolic, diastolic: reading.diastolic });

  return (
    <Dialog
      open
      onClose={onClose}
      title={t("title")}
      description={t("description", {
        date: format.dateTime(takenAt, { weekday: "long", day: "numeric", month: "short" }),
        time: format.dateTime(takenAt, { hour: "2-digit", minute: "2-digit" }),
      })}
      icon={Pill}
    >
      <form
        noValidate
        style={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          const result = validateBloodPressure(systolic, diastolic);
          const isUnchanged =
            result.ok &&
            result.systolic === reading.systolic &&
            result.diastolic === reading.diastolic;
          setErrors(result.ok ? {} : result.errors);
          setReasonMissing(reason === null);
          setUnchanged(isUnchanged);
          if (!result.ok || reason === null || isUnchanged) return;
          mutation.mutate({
            readingId: reading.readingId,
            reason,
            systolic: result.systolic,
            diastolic: result.diastolic,
            keepOriginalVisible,
          });
        }}
      >
        <div style={styles.current}>
          <p style={styles.currentLabel}>{t("currentlyRecorded")}</p>
          <p style={styles.currentValue}>{original}</p>
        </div>

        <fieldset
          style={styles.reasonSet}
          aria-describedby={reasonMissing ? "correction-reason-error" : undefined}
        >
          <legend style={styles.legend}>{t("reasonLabel")}</legend>
          <div style={styles.chips}>
            {REASONS.map((id) => (
              <Chip
                key={id}
                selected={reason === id}
                onClick={() => {
                  setReason(id);
                  setReasonMissing(false);
                }}
              >
                {t(`reasons.${id}`)}
              </Chip>
            ))}
          </div>
          {reasonMissing && (
            <p id="correction-reason-error" role="alert" style={styles.fieldError}>
              {t("errors.reason")}
            </p>
          )}
        </fieldset>

        <div style={styles.fields}>
          <TextInput
            label={t("systolic")}
            helperText={t("originalValue", { value: reading.systolic })}
            errorText={errorText("systolic")}
            inputMode="numeric"
            autoComplete="off"
            required
            value={systolic}
            onChange={(event) => {
              setSystolic(event.target.value);
              setUnchanged(false);
            }}
          />
          <TextInput
            label={t("diastolic")}
            helperText={t("originalValue", { value: reading.diastolic })}
            errorText={errorText("diastolic")}
            inputMode="numeric"
            autoComplete="off"
            required
            value={diastolic}
            onChange={(event) => {
              setDiastolic(event.target.value);
              setUnchanged(false);
            }}
          />
        </div>

        <Checkbox
          checked={keepOriginalVisible}
          onCheckedChange={setKeepOriginalVisible}
          label={<span style={styles.checkboxLabel}>{t("keepOriginal")}</span>}
          style={styles.checkbox}
        />

        <p style={styles.note}>{t("auditNote")}</p>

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
  // Dialog body: 16px gap (539:3017).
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
  // The question and chips are 16px apart in Figma like every other dialog row (539:3028).
  reasonSet: {
    display: "flex",
    flexDirection: "column",
    gap: px(spacing[4]),
    margin: 0,
    padding: 0,
    border: "none",
    minWidth: 0,
  },
  legend: {
    padding: 0,
    marginBottom: px(spacing[4]),
    ...typography.textSmSemibold,
    color: colors.textPrimary,
  },
  // Reason Chips: 8px column gap (539:3029). Figma has no row gap; 8px added so the
  // wrapped "Other" row does not touch the first row.
  chips: { display: "flex", flexWrap: "wrap", gap: px(spacing[2]) },
  fieldError: { margin: 0, ...typography.textXs, color: colors.status.danger },
  fields: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: px(spacing[3]),
    alignItems: "start",
  },
  // Keep Original Row: 10px gap, centred (539:3043).
  checkbox: { alignItems: "center", gap: px(spacing[2.5]) },
  checkboxLabel: { ...typography.textXs, color: colors.textSecondary },
  note: { margin: 0, ...typography.textXs, color: colors.textTertiary },
  // Actions: right-aligned, 10px gap (539:3048).
  actions: { display: "flex", justifyContent: "flex-end", gap: px(spacing[2.5]) },
} satisfies Record<string, React.CSSProperties>;
