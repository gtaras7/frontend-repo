/**
 * Validation shared by the Health reading dialogs ("Log a reading" and US023
 * "Correct a reading").
 *
 * The limits only catch typos; they are not clinical thresholds. Pending sign-off from
 * the clinical team.
 */
export const SYSTOLIC = { min: 70, max: 250 } as const;
export const DIASTOLIC = { min: 40, max: 150 } as const;

export type BpField = "systolic" | "diastolic";
export type BpFieldError = "required" | "range" | "order";
export type BpErrors = Partial<Record<BpField, BpFieldError>>;

export type BpValidation =
  { ok: true; systolic: number; diastolic: number } | { ok: false; errors: BpErrors };

function parseWhole(value: string): number | null {
  const trimmed = value.trim();
  return /^\d{1,3}$/.test(trimmed) ? Number(trimmed) : null;
}

export function validateBloodPressure(systolicRaw: string, diastolicRaw: string): BpValidation {
  const systolic = parseWhole(systolicRaw);
  const diastolic = parseWhole(diastolicRaw);
  const errors: BpErrors = {};

  if (systolic === null) errors.systolic = "required";
  else if (systolic < SYSTOLIC.min || systolic > SYSTOLIC.max) errors.systolic = "range";

  if (diastolic === null) errors.diastolic = "required";
  else if (diastolic < DIASTOLIC.min || diastolic > DIASTOLIC.max) errors.diastolic = "range";

  if (systolic === null || diastolic === null || Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  if (systolic <= diastolic) return { ok: false, errors: { diastolic: "order" } };
  return { ok: true, systolic, diastolic };
}

/**
 * The message for a field error, as a key under `health.logReading` (which owns the shared
 * error copy) plus its values. Callers translate it: `t(message.key, message.values)`.
 */
export function bpErrorMessage(
  field: BpField,
  error: BpFieldError,
): { key: `errors.${BpFieldError}`; values?: { min: number; max: number } } {
  if (error === "range") {
    return { key: "errors.range", values: field === "systolic" ? SYSTOLIC : DIASTOLIC };
  }
  return { key: `errors.${error}` };
}
