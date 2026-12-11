import {
  completeMockReminder,
  createMockCustomReminder,
  loadMockRemindersToday,
  snoozeMockReminder,
  unsnoozeMockReminder,
} from "@/lib/api/mock-reminders";
import type {
  NewCustomReminder,
  Reminder,
  ReminderCompletion,
  RemindersToday,
} from "@/lib/api/reminders-contract";

export class RemindersUnavailableError extends Error {
  constructor() {
    super("The reminders endpoint is not available yet.");
    this.name = "RemindersUnavailableError";
  }
}

/*
 * Swap points for the Reminders screen (US024).
 *
 * Today: the synthetic mock in development and E2E. Production builds never serve mock
 * reminders — they fail with `RemindersUnavailableError` so the screen shows its error
 * state. When the backend publishes the endpoints, replace each production branch with an
 * `apiFetch` call (validated against the generated OpenAPI types). No endpoint is guessed.
 */

export function loadRemindersToday(
  locale: "en" | "el",
  signal?: AbortSignal,
): Promise<RemindersToday> {
  if (process.env.NODE_ENV === "production") {
    return Promise.reject(new RemindersUnavailableError());
  }
  return loadMockRemindersToday(locale, signal);
}

/** "Mark taken" / "Mark done". Blood-pressure reminders are completed by logging a reading. */
export function completeReminder(
  completion: ReminderCompletion,
  signal?: AbortSignal,
): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    return Promise.reject(new RemindersUnavailableError());
  }
  return completeMockReminder(completion, signal);
}

/** "Snooze". Resolves with the new due time (ISO timestamp). */
export function snoozeReminder(reminder: Reminder, signal?: AbortSignal): Promise<string> {
  if (process.env.NODE_ENV === "production") {
    return Promise.reject(new RemindersUnavailableError());
  }
  return snoozeMockReminder(reminder, signal);
}

/** "Unsnooze": cancels a snooze, so the reminder is due at its original time again. */
export function unsnoozeReminder(reminderId: string, signal?: AbortSignal): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    return Promise.reject(new RemindersUnavailableError());
  }
  return unsnoozeMockReminder(reminderId, signal);
}

/** US024 "Create reminder": a one-off reminder that fires once, then clears. */
export function createCustomReminder(
  reminder: NewCustomReminder,
  signal?: AbortSignal,
): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    return Promise.reject(new RemindersUnavailableError());
  }
  return createMockCustomReminder(reminder, signal);
}
