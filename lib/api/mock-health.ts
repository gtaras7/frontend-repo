/**
 * Deterministic mock for the Health dashboard (dev and E2E only).
 *
 * Synthetic data only — never real patient data. Values mirror the Figma dashboard
 * (`540:3383`, US022). Dates are generated relative to "now" so relative times and
 * weekday labels always look current.
 *
 * Everything is derived from one internal list of readings (`buildHistory`), standing in
 * for the history the backend stores: a morning and an evening reading per day for
 * `HISTORY_DAYS` days, plus readings logged in this tab, with corrections applied (US023).
 * The app does not list that history yet; it feeds the chart, the vitals and the alert.
 *
 * Dev/E2E scenario switch: set sessionStorage `cardioguard.mock.healthScenario` to
 * `empty`, `error`, `slow` or `saveError`. Ignored when `NODE_ENV === "production"`.
 */

import type {
  BloodPressureCorrection,
  BloodPressureDay,
  BloodPressureTrend,
  CorrectionReason,
  HealthDashboard,
  HealthStatus,
  NewBloodPressureReading,
} from "@/lib/api/health-contract";

/** `saveError` loads the dashboard normally but makes "Log a reading" and corrections fail. */
export const HEALTH_MOCK_SCENARIOS = ["default", "empty", "error", "slow", "saveError"] as const;
export type HealthMockScenario = (typeof HEALTH_MOCK_SCENARIOS)[number];

export const HEALTH_MOCK_SCENARIO_KEY = "cardioguard.mock.healthScenario";

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

/** How far back the mock history goes. */
const HISTORY_DAYS = 90;

/** Morning systolic/diastolic for the last 7 days, oldest first (Figma chart shape). */
const WEEK_SYSTOLIC = [128, 131, 126, 132, 147, 129, 128] as const;
const WEEK_DIASTOLIC = [82, 84, 80, 85, 93, 83, 82] as const;
/** A day with no readings, so the chart shows a gap (30-day view). */
const MISSED_DAY = 17;
/** Mock "last week" systolic average, so the default 128 reads "5 lower than last week". */
const LAST_WEEK_SYSTOLIC = 133;

/**
 * Today's morning reading before anything is logged (the last day of the week above).
 * The Reminders mock shows it on the "Morning blood pressure" reminder, so both screens
 * agree.
 */
export const MOCK_TODAY_READING = {
  systolic: WEEK_SYSTOLIC[WEEK_SYSTOLIC.length - 1] ?? 128,
  diastolic: WEEK_DIASTOLIC[WEEK_DIASTOLIC.length - 1] ?? 82,
} as const;

/**
 * Readings logged in this tab — from the Health "Log a reading" button or from a
 * blood-pressure reminder. The single record of readings for both mocks, the way the
 * backend will hold one record. Module memory only — a reload clears it, which keeps every
 * E2E test starting from the same data. Corrections are kept separately in the same tab.
 */
const loggedReadings: NewBloodPressureReading[] = [];
const corrections = new Map<string, BloodPressureCorrection>();

/** Every reading logged in this tab, oldest first (read by the Reminders mock). */
export function mockLoggedReadings(): readonly NewBloodPressureReading[] {
  return loggedReadings;
}

/** Mock-only colouring and alert bands. Real thresholds come from the backend. */
function mockBloodPressureStatus(systolic: number, diastolic: number): HealthStatus {
  if (systolic >= 140 || diastolic >= 90) return "danger";
  if (systolic >= 130 || diastolic >= 80) return "warning";
  return "success";
}

/** Mock-only "unusual reading" bands for the alert: very high or very low. */
function mockUnusualLevel(systolic: number, diastolic: number): "high" | "low" | null {
  if (systolic >= 140 || diastolic >= 90) return "high";
  if (systolic < 90 || diastolic < 60) return "low";
  return null;
}

export class HealthMockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HealthMockError";
  }
}

// ---------------------------------------------------------------------------------------
// Reading history
// ---------------------------------------------------------------------------------------

interface Values {
  systolic: number;
  diastolic: number;
}

/** One stored reading with any correction applied — what the backend history would hold. */
interface StoredReading extends Values {
  id: string;
  takenAt: string;
  correction: {
    reason: CorrectionReason;
    /** The values before the correction, or `null` when the patient chose to hide them. */
    original: Values | null;
  } | null;
}

/** Morning values `daysAgo` days back, or `null` on the missed day. */
function morningValues(daysAgo: number): Values | null {
  if (daysAgo === MISSED_DAY) return null;
  const weekIndex = WEEK_SYSTOLIC.length - 1 - daysAgo;
  const weekSystolic = WEEK_SYSTOLIC[weekIndex];
  const weekDiastolic = WEEK_DIASTOLIC[weekIndex];
  if (weekSystolic !== undefined && weekDiastolic !== undefined) {
    return { systolic: weekSystolic, diastolic: weekDiastolic };
  }
  // Gentle downward drift towards today with a deterministic wobble.
  return {
    systolic: Math.round(128 + daysAgo * 0.12 + Math.sin(daysAgo * 1.7) * 4),
    diastolic: Math.round(82 + daysAgo * 0.06 + Math.sin(daysAgo * 1.3) * 2.5),
  };
}

/** Days since the most recent Thursday before today (1–7). */
function daysSinceThursday(now: number): number {
  return (new Date(now).getDay() + 7 - 4) % 7 || 7;
}

function localTime(now: number, daysAgo: number, hours: number, minutes: number): string {
  const date = new Date(now);
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

/** Id of the reading taken `daysAgo` days back in the given slot. Stable for a given day. */
function generatedId(now: number, daysAgo: number, slot: "am" | "pm"): string {
  return `bp-${localTime(now, daysAgo, 12, 0).slice(0, 10)}-${slot}`;
}

interface GeneratedReading {
  id: string;
  daysAgo: number;
  slot: "am" | "pm";
  values: Values;
  takenAt: string;
}

/** The synthetic readings, newest first. Readings later today than `now` are left out. */
function generatedReadings(now: number): GeneratedReading[] {
  const attentionDay = daysSinceThursday(now);
  const readings: GeneratedReading[] = [];
  for (let daysAgo = 0; daysAgo < HISTORY_DAYS; daysAgo++) {
    const morning = morningValues(daysAgo);
    if (morning === null) continue;
    // The "needs attention" reading: last Thursday evening, 148/94 at 21:42.
    const evening: Values =
      daysAgo === attentionDay
        ? { systolic: 148, diastolic: 94 }
        : { systolic: morning.systolic + 2 + (daysAgo % 3), diastolic: morning.diastolic + 1 };
    readings.push(
      {
        id: generatedId(now, daysAgo, "pm"),
        daysAgo,
        slot: "pm",
        values: evening,
        takenAt: localTime(now, daysAgo, 21, daysAgo === attentionDay ? 42 : 5 + (daysAgo % 20)),
      },
      {
        id: generatedId(now, daysAgo, "am"),
        daysAgo,
        slot: "am",
        values: morning,
        takenAt: localTime(now, daysAgo, 8, daysAgo % 15),
      },
    );
  }
  return readings.filter((reading) => Date.parse(reading.takenAt) <= now);
}

function applyCorrection(id: string, values: Values, takenAt: string): StoredReading {
  const correction = corrections.get(id);
  if (correction === undefined) return { id, ...values, takenAt, correction: null };
  return {
    id,
    systolic: correction.systolic,
    diastolic: correction.diastolic,
    takenAt,
    correction: {
      reason: correction.reason,
      original: correction.keepOriginalVisible ? values : null,
    },
  };
}

function loggedId(index: number): string {
  return `bp-logged-${String(index + 1)}`;
}

/** The whole history, newest first, with corrections applied. */
function buildHistory(now: number): StoredReading[] {
  const logged = loggedReadings
    .map((reading, i) =>
      applyCorrection(
        loggedId(i),
        { systolic: reading.systolic, diastolic: reading.diastolic },
        reading.takenAt,
      ),
    )
    .reverse();
  const generated = generatedReadings(now).map((reading) =>
    applyCorrection(reading.id, reading.values, reading.takenAt),
  );
  return [...logged, ...generated];
}

// ---------------------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------------------

function isoDate(daysAgo: number, now: number): string {
  return new Date(now - daysAgo * DAY_MS).toISOString().slice(0, 10);
}

/** Morning readings for the last `length` days, oldest first, with corrections applied. */
function buildTrend(now: number, length: number): BloodPressureTrend {
  const byId = new Map(buildHistory(now).map((reading) => [reading.id, reading]));
  const days: BloodPressureDay[] = Array.from({ length }, (_, i) => {
    const daysAgo = length - 1 - i;
    const reading = byId.get(generatedId(now, daysAgo, "am"));
    return {
      date: isoDate(daysAgo, now),
      systolic: reading?.systolic ?? null,
      diastolic: reading?.diastolic ?? null,
    };
  });
  return { days, direction: "down" };
}

function withLatestReading(
  trend: BloodPressureTrend,
  reading: NewBloodPressureReading,
): BloodPressureTrend {
  const days = trend.days.map((day, i) =>
    i === trend.days.length - 1
      ? { ...day, systolic: reading.systolic, diastolic: reading.diastolic }
      : day,
  );
  return { ...trend, days };
}

/**
 * The unusual reading (last Thursday evening, 148/94). Once corrected, it shows the
 * corrected values, or disappears when they are no longer very high or very low.
 */
function buildAttention(now: number): HealthDashboard["attention"] {
  const id = generatedId(now, daysSinceThursday(now), "pm");
  const reading = buildHistory(now).find((r) => r.id === id);
  if (reading === undefined) return null;
  const level = mockUnusualLevel(reading.systolic, reading.diastolic);
  if (level === null) return null;
  return {
    readingId: reading.id,
    level,
    systolic: reading.systolic,
    diastolic: reading.diastolic,
    takenAt: reading.takenAt,
  };
}

/** The latest logged reading (with any correction), else today's morning reading. */
function latestReading(now: number): StoredReading | null {
  const history = buildHistory(now);
  if (loggedReadings.length > 0) return history[0] ?? null;
  return history.find((r) => r.id === generatedId(now, 0, "am")) ?? null;
}

export function buildMockHealthDashboard(
  scenario: HealthMockScenario,
  locale: "en" | "el",
  now: number = Date.now(),
): HealthDashboard {
  if (scenario === "empty") {
    return {
      syncedAt: new Date(now - 9 * MINUTE_MS).toISOString(),
      attention: null,
      insight: null,
      vitalsUpdatedAt: new Date(now).toISOString(),
      vitals: null,
      bloodPressureTrend: {
        targetSystolic: 130,
        last7Days: { days: [], direction: "steady" },
        last30Days: { days: [], direction: "steady" },
      },
      risk: null,
    };
  }

  const lastLogged = loggedReadings.at(-1) ?? null;
  const week = buildTrend(now, 7);
  const month = buildTrend(now, 30);
  const latest = latestReading(now);

  const bloodPressure =
    latest === null
      ? { ...MOCK_TODAY_READING, status: "warning" as const, changeVsLastWeek: -5 }
      : {
          systolic: latest.systolic,
          diastolic: latest.diastolic,
          // Keep the Figma "watch" state for the untouched default reading.
          status:
            lastLogged === null && latest.correction === null
              ? ("warning" as const)
              : mockBloodPressureStatus(latest.systolic, latest.diastolic),
          changeVsLastWeek: latest.systolic - LAST_WEEK_SYSTOLIC,
        };

  return {
    syncedAt: lastLogged?.takenAt ?? new Date(now - 9 * MINUTE_MS).toISOString(),
    attention: buildAttention(now),
    insight: {
      body:
        locale === "el"
          ? "Η μέση βραδινή σας αρτηριακή πίεση αυξάνεται 6 ημέρες στη σειρά, κυρίως μετά τις 9 μ.μ. Ένα τέτοιο σταθερό βραδινό μοτίβο αξίζει να το συζητήσετε με τον γιατρό σας."
          : "Your average evening blood pressure has risen for 6 days in a row, mostly after 9 pm. A consistent evening pattern like this is worth reviewing with your clinician.",
      sources: [
        { index: 1, citation: "ESC Prevention Guidelines 2025, §6.3" },
        {
          index: 2,
          citation:
            locale === "el" ? "Ανασκόπηση αυτομέτρησης ΑΠ, 2024" : "Self-measured BP review, 2024",
        },
      ],
    },
    vitalsUpdatedAt: lastLogged?.takenAt ?? new Date(now - 3 * 60 * MINUTE_MS).toISOString(),
    vitals: {
      bloodPressure,
      restingHeartRate: { bpm: 64, status: "success", trend: "steady" },
      ldl: { mgDl: 131, status: "warning", changeThisMonth: -0.2 },
      steps: { dailyAverage: 8240, status: "success", goalMetDays: 5, periodDays: 7 },
    },
    bloodPressureTrend: {
      targetSystolic: 130,
      last7Days: lastLogged === null ? week : withLatestReading(week, lastLogged),
      last30Days: lastLogged === null ? month : withLatestReading(month, lastLogged),
    },
    risk: {
      level: "lowModerate",
      score: 39,
      factors: ["hypertension", "familyHistory", "elevatedLdl"],
      assessedAt: new Date(now - 30 * DAY_MS).toISOString(),
    },
  };
}

// ---------------------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------------------

function readScenario(): HealthMockScenario {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined") {
    return "default";
  }
  try {
    const value = window.sessionStorage.getItem(HEALTH_MOCK_SCENARIO_KEY);
    return HEALTH_MOCK_SCENARIOS.find((s) => s === value) ?? "default";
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

export async function loadMockHealthDashboard(
  locale: "en" | "el",
  signal?: AbortSignal,
): Promise<HealthDashboard> {
  const scenario = readScenario();
  await wait(scenario === "slow" ? 3000 : 400, signal);
  if (scenario === "error") {
    throw new HealthMockError("Mock: forced health dashboard failure");
  }
  return buildMockHealthDashboard(scenario, locale, Date.now());
}

export async function saveMockBloodPressureReading(
  reading: NewBloodPressureReading,
  signal?: AbortSignal,
): Promise<void> {
  const scenario = readScenario();
  await wait(scenario === "slow" ? 3000 : 600, signal);
  if (scenario === "saveError") {
    throw new HealthMockError("Mock: forced reading save failure");
  }
  loggedReadings.push(reading);
}

export async function saveMockBloodPressureCorrection(
  correction: BloodPressureCorrection,
  signal?: AbortSignal,
): Promise<void> {
  const scenario = readScenario();
  await wait(scenario === "slow" ? 3000 : 600, signal);
  if (scenario === "saveError") {
    throw new HealthMockError("Mock: forced correction save failure");
  }
  corrections.set(correction.readingId, correction);
}
