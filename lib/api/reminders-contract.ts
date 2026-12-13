/**
 * CardioGuard Reminders data contract — PLACEHOLDER.
 *
 * The backend has no reminders endpoint yet. This shape mirrors what the Figma Reminders
 * screen (`717:4346`, US024) displays so the screen can be built against a mock. Replace
 * with the generated OpenAPI types (`types/README.md`) once the backend publishes the real
 * contract. Times are ISO timestamps; the client formats them.
 */

/** What a reminder is for. Drives its icon and its action (Mark done vs Log reading). */
export type ReminderKind = "medication" | "bloodPressure" | "activity" | "custom";

export interface Reminder {
  readonly id: string;
  readonly kind: ReminderKind;
  /** e.g. "Atorvastatin 20 mg". Localised by the backend; custom reminders keep the patient's text. */
  readonly title: string;
  /** e.g. "Evening dose". Localised by the backend; `null` when there is nothing to add. */
  readonly detail: string | null;
  /** When the reminder is due (ISO timestamp). Moves later when snoozed. */
  readonly dueAt: string;
  /** The original due time while the reminder is snoozed, or `null` when it is not snoozed. */
  readonly snoozedFrom: string | null;
  /** When the patient completed it (ISO timestamp), or `null` while it is still due. */
  readonly doneAt: string | null;
  /**
   * The reading that completed a blood-pressure reminder — the same reading the Health
   * dashboard shows (one shared record), or `null`.
   */
  readonly reading: { readonly systolic: number; readonly diastolic: number } | null;
}

export interface RemindersToday {
  /** Today's reminders, earliest first. */
  readonly reminders: readonly Reminder[];
  /** Current run of days with every dose logged on time, or `null` when there is none. */
  readonly streak: {
    readonly days: number;
    /** First day of the run (ISO date, e.g. "2026-11-29"). */
    readonly since: string;
  } | null;
}

/**
 * "Mark taken" / "Mark done". Not used for blood-pressure reminders: those are completed by
 * logging a reading (`logBloodPressureReading` with `reminderId`), so the reading lives in
 * one place and the Health dashboard and Reminders always agree.
 */
export interface ReminderCompletion {
  readonly reminderId: string;
}

/** A one-off reminder the patient creates (US024): fires once, then clears. */
export interface NewCustomReminder {
  readonly title: string;
  /** When it should fire (ISO timestamp, in the future). */
  readonly dueAt: string;
}
