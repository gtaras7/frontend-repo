/**
 * Deterministic mock for the Reminders screen (dev and E2E only).
 *
 * Synthetic data only — never real patient data. The schedule mirrors the Figma Reminders
 * screen (`717:4346`, US024): six care-plan reminders today, the first four already done.
 * Times are pinned to today's date so the screen always looks current.
 *
 * Blood-pressure reminders are not ticked off here: they follow the readings in the Health
 * mock (`mockLoggedReadings`), the single record both screens share — log a reading on the
 * Health dashboard or from a reminder and both screens update. A reading logged from a
 * reminder carries its `reminderId`; any other reading ticks off the next blood-pressure
 * reminder still due today (mock rule — the backend owns the real one).
 *
 * Completions, snoozes and custom reminders live in module memory for this tab only — a
 * reload clears them, so every E2E test starts from the same data.
 *
 * Dev/E2E scenario switch: set sessionStorage `cardioguard.mock.remindersScenario` to
 * `empty`, `error`, `slow` or `saveError`. Ignored when `NODE_ENV === "production"`.
 */

import { MOCK_TODAY_READING, mockLoggedReadings } from "@/lib/api/mock-health";
import type {
  NewCustomReminder,
  Reminder,
  ReminderCompletion,
  ReminderKind,
  RemindersToday,
} from "@/lib/api/reminders-contract";

/** `saveError` loads the screen normally but makes every action fail. */
export const REMINDERS_MOCK_SCENARIOS = ["default", "empty", "error", "slow", "saveError"] as const;
export type RemindersMockScenario = (typeof REMINDERS_MOCK_SCENARIOS)[number];

export const REMINDERS_MOCK_SCENARIO_KEY = "cardioguard.mock.remindersScenario";

/** How long "Snooze" pushes a reminder back. */
export const SNOOZE_MINUTES = 10;

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const STREAK_DAYS = 12;

export class RemindersMockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RemindersMockError";
  }
}

type Text = Readonly<Record<"en" | "el", string>>;

interface SeedReminder {
  id: string;
  kind: ReminderKind;
  title: Text;
  detail: Text;
  /** Due time today, [hours, minutes]. */
  due: readonly [number, number];
  /** Seeded as done at this time today, or still due. */
  done: readonly [number, number] | null;
  reading: { systolic: number; diastolic: number } | null;
}

/** Today's care-plan reminders (Figma `717:4386`). */
const SEED: readonly SeedReminder[] = [
  {
    id: "med-ramipril-am",
    kind: "medication",
    title: { en: "Ramipril 5 mg", el: "Ραμιπρίλη 5 mg" },
    detail: { en: "Morning dose", el: "Πρωινή δόση" },
    due: [8, 0],
    done: [8, 2],
    reading: null,
  },
  {
    id: "med-aspirin-am",
    kind: "medication",
    title: { en: "Aspirin 100 mg", el: "Ασπιρίνη 100 mg" },
    detail: { en: "Morning dose", el: "Πρωινή δόση" },
    due: [8, 0],
    done: [8, 2],
    reading: null,
  },
  {
    id: "bp-morning",
    kind: "bloodPressure",
    title: { en: "Morning blood pressure", el: "Πρωινή αρτηριακή πίεση" },
    detail: { en: "Take a seated reading", el: "Μετρήστε καθιστοί" },
    due: [8, 30],
    done: [8, 34],
    reading: MOCK_TODAY_READING,
  },
  {
    id: "activity-walk",
    kind: "activity",
    title: { en: "Afternoon walk · 30 min", el: "Απογευματινός περίπατος · 30 λεπτά" },
    detail: { en: "2,900 steps · done", el: "2.900 βήματα · ολοκληρώθηκε" },
    due: [13, 15],
    done: [13, 48],
    reading: null,
  },
  {
    id: "med-atorvastatin-pm",
    kind: "medication",
    title: { en: "Atorvastatin 20 mg", el: "Ατορβαστατίνη 20 mg" },
    detail: { en: "Evening dose", el: "Βραδινή δόση" },
    due: [21, 0],
    done: null,
    reading: null,
  },
  {
    id: "bp-evening",
    kind: "bloodPressure",
    title: { en: "Evening blood pressure", el: "Βραδινή αρτηριακή πίεση" },
    detail: { en: "Take a seated reading", el: "Μετρήστε καθιστοί" },
    due: [21, 30],
    done: null,
    reading: null,
  },
];

/** Done times of reminders completed with Mark taken / Mark done. */
const completions = new Map<string, string>();
const snoozedUntil = new Map<string, string>();
const customReminders: Reminder[] = [];

function todayAt(now: number, [hours, minutes]: readonly [number, number]): string {
  const date = new Date(now);
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

function isSameLocalDay(iso: string, now: number): boolean {
  return new Date(iso).toDateString() === new Date(now).toDateString();
}

function seededReminder(seed: SeedReminder, locale: "en" | "el", now: number): Reminder {
  return {
    id: seed.id,
    kind: seed.kind,
    title: seed.title[locale],
    detail: seed.detail[locale],
    dueAt: todayAt(now, seed.due),
    snoozedFrom: null,
    doneAt: seed.done === null ? null : todayAt(now, seed.done),
    reading: seed.reading,
  };
}

/** Applies this tab's completions and snoozes on top of a reminder. */
function withLocalChanges(reminder: Reminder): Reminder {
  const snoozed = snoozedUntil.get(reminder.id);
  return {
    ...reminder,
    dueAt: snoozed ?? reminder.dueAt,
    snoozedFrom: snoozed === undefined ? null : reminder.dueAt,
    doneAt: completions.get(reminder.id) ?? reminder.doneAt,
  };
}

/**
 * Ticks off blood-pressure reminders from today's logged readings, in the order they were
 * logged: the reminder a reading names, else the earliest one still due. `reminders` must
 * be sorted by due time.
 */
function withLoggedReadings(reminders: Reminder[], now: number): Reminder[] {
  const result = [...reminders];
  for (const reading of mockLoggedReadings()) {
    if (!isSameLocalDay(reading.takenAt, now)) continue;
    const index = result.findIndex(
      (reminder) =>
        reminder.kind === "bloodPressure" &&
        reminder.doneAt === null &&
        (reading.reminderId === undefined || reminder.id === reading.reminderId),
    );
    const target = result[index];
    if (target === undefined) continue;
    result[index] = {
      ...target,
      doneAt: reading.takenAt,
      snoozedFrom: null,
      reading: { systolic: reading.systolic, diastolic: reading.diastolic },
    };
  }
  return result;
}

export function buildMockRemindersToday(
  scenario: RemindersMockScenario,
  locale: "en" | "el",
  now: number = Date.now(),
): RemindersToday {
  if (scenario === "empty") return { reminders: [], streak: null };

  const reminders = withLoggedReadings(
    [
      ...SEED.map((seed) => seededReminder(seed, locale, now)),
      ...customReminders.filter((reminder) => isSameLocalDay(reminder.dueAt, now)),
    ]
      .map(withLocalChanges)
      .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt)),
    now,
  );

  return {
    reminders,
    streak: {
      days: STREAK_DAYS,
      since: new Date(now - STREAK_DAYS * DAY_MS).toISOString().slice(0, 10),
    },
  };
}

// ---------------------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------------------

function readScenario(): RemindersMockScenario {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined") {
    return "default";
  }
  try {
    const value = window.sessionStorage.getItem(REMINDERS_MOCK_SCENARIO_KEY);
    return REMINDERS_MOCK_SCENARIOS.find((s) => s === value) ?? "default";
  } catch {
    return "default";
  }
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

async function beforeWrite(action: string, signal?: AbortSignal): Promise<void> {
  const scenario = readScenario();
  await wait(scenario === "slow" ? 3000 : 500, signal);
  if (scenario === "saveError") {
    throw new RemindersMockError(`Mock: forced ${action} failure`);
  }
}

export async function loadMockRemindersToday(
  locale: "en" | "el",
  signal?: AbortSignal,
): Promise<RemindersToday> {
  const scenario = readScenario();
  await wait(scenario === "slow" ? 3000 : 400, signal);
  if (scenario === "error") {
    throw new RemindersMockError("Mock: forced reminders failure");
  }
  return buildMockRemindersToday(scenario, locale, Date.now());
}

export async function completeMockReminder(
  completion: ReminderCompletion,
  signal?: AbortSignal,
): Promise<void> {
  await beforeWrite("complete", signal);
  completions.set(completion.reminderId, new Date().toISOString());
}

/** Pushes a reminder back `SNOOZE_MINUTES` from its due time, or from now if it is overdue. */
export async function snoozeMockReminder(
  reminder: Reminder,
  signal?: AbortSignal,
): Promise<string> {
  await beforeWrite("snooze", signal);
  const from = Math.max(Date.parse(reminder.dueAt), Date.now());
  const until = new Date(from + SNOOZE_MINUTES * MINUTE_MS).toISOString();
  snoozedUntil.set(reminder.id, until);
  return until;
}

/** Cancels a snooze: the reminder goes back to its original due time. */
export async function unsnoozeMockReminder(
  reminderId: string,
  signal?: AbortSignal,
): Promise<void> {
  await beforeWrite("unsnooze", signal);
  snoozedUntil.delete(reminderId);
}

export async function createMockCustomReminder(
  reminder: NewCustomReminder,
  signal?: AbortSignal,
): Promise<void> {
  await beforeWrite("create", signal);
  customReminders.push({
    id: `custom-${String(customReminders.length + 1)}`,
    kind: "custom",
    title: reminder.title,
    detail: null,
    dueAt: reminder.dueAt,
    snoozedFrom: null,
    doneAt: null,
    reading: null,
  });
}
