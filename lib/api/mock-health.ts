/**
 * Deterministic mock for the Health dashboard (dev and E2E only).
 *
 * Synthetic data only — never real patient data. Values mirror the Figma dashboard
 * (`540:3383`, US022). Dates are generated relative to "now" so relative times and
 * weekday labels always look current.
 *
 * Dev/E2E scenario switch: set sessionStorage `cardioguard.mock.healthScenario` to
 * `empty`, `error` or `slow`. Ignored when `NODE_ENV === "production"`.
 */

import type {
  BloodPressureDay,
  BloodPressureTrend,
  HealthDashboard,
  HealthStatus,
  NewBloodPressureReading,
} from "@/lib/api/health-contract";

/** `saveError` loads the dashboard normally but makes "Log a reading" fail. */
export const HEALTH_MOCK_SCENARIOS = ["default", "empty", "error", "slow", "saveError"] as const;
export type HealthMockScenario = (typeof HEALTH_MOCK_SCENARIOS)[number];

export const HEALTH_MOCK_SCENARIO_KEY = "cardioguard.mock.healthScenario";

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

/** Systolic/diastolic for the last 7 days, oldest first (shape from the Figma chart). */
const WEEK_SYSTOLIC = [128, 131, 126, 132, 147, 129, 128] as const;
const WEEK_DIASTOLIC = [82, 84, 80, 85, 93, 83, 82] as const;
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
 * E2E test starting from the same data.
 */
const loggedReadings: NewBloodPressureReading[] = [];

/** Every reading logged in this tab, oldest first (read by the Reminders mock). */
export function mockLoggedReadings(): readonly NewBloodPressureReading[] {
  return loggedReadings;
}

/** Mock-only colouring for a logged reading. Real thresholds come from the backend. */
function mockBloodPressureStatus(systolic: number, diastolic: number): HealthStatus {
  if (systolic >= 140 || diastolic >= 90) return "danger";
  if (systolic >= 130 || diastolic >= 80) return "warning";
  return "success";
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

export class HealthMockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HealthMockError";
  }
}

function isoDate(daysAgo: number, now: number): string {
  return new Date(now - daysAgo * DAY_MS).toISOString().slice(0, 10);
}

function buildWeek(now: number): BloodPressureTrend {
  const days: BloodPressureDay[] = WEEK_SYSTOLIC.map((systolic, i) => ({
    date: isoDate(WEEK_SYSTOLIC.length - 1 - i, now),
    systolic,
    diastolic: WEEK_DIASTOLIC[i] ?? null,
  }));
  return { days, direction: "down" };
}

function buildMonth(now: number): BloodPressureTrend {
  const days: BloodPressureDay[] = Array.from({ length: 30 }, (_, i) => {
    const daysAgo = 29 - i;
    // Gentle downward drift with a deterministic wobble; one missed day (index 12).
    const systolic = Math.round(136 - i * 0.3 + Math.sin(i * 1.7) * 4);
    const diastolic = Math.round(87 - i * 0.15 + Math.sin(i * 1.3) * 2.5);
    return {
      date: isoDate(daysAgo, now),
      systolic: i === 12 ? null : systolic,
      diastolic: i === 12 ? null : diastolic,
    };
  });
  return { days, direction: "down" };
}

function lastThursdayEvening(now: number): string {
  const date = new Date(now);
  const daysSinceThursday = (date.getDay() + 7 - 4) % 7 || 7;
  date.setDate(date.getDate() - daysSinceThursday);
  date.setHours(21, 42, 0, 0);
  return date.toISOString();
}

export function buildMockHealthDashboard(
  scenario: HealthMockScenario,
  locale: "en" | "el",
  now: number = Date.now(),
  latest: NewBloodPressureReading | null = null,
): HealthDashboard {
  const week = buildWeek(now);
  const month = buildMonth(now);
  const trend = {
    targetSystolic: 130,
    last7Days: latest === null ? week : withLatestReading(week, latest),
    last30Days: latest === null ? month : withLatestReading(month, latest),
  };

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

  const bloodPressure =
    latest === null
      ? { ...MOCK_TODAY_READING, status: "warning" as const, changeVsLastWeek: -5 }
      : {
          systolic: latest.systolic,
          diastolic: latest.diastolic,
          status: mockBloodPressureStatus(latest.systolic, latest.diastolic),
          changeVsLastWeek: latest.systolic - LAST_WEEK_SYSTOLIC,
        };

  return {
    syncedAt: latest?.takenAt ?? new Date(now - 9 * MINUTE_MS).toISOString(),
    attention: { systolic: 148, diastolic: 94, takenAt: lastThursdayEvening(now) },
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
    vitalsUpdatedAt: latest?.takenAt ?? new Date(now - 3 * 60 * MINUTE_MS).toISOString(),
    vitals: {
      bloodPressure,
      restingHeartRate: { bpm: 64, status: "success", trend: "steady" },
      ldl: { mgDl: 131, status: "warning", changeThisMonth: -0.2 },
      steps: { dailyAverage: 8240, status: "success", goalMetDays: 5, periodDays: 7 },
    },
    bloodPressureTrend: trend,
    risk: {
      level: "lowModerate",
      score: 39,
      factors: ["hypertension", "familyHistory", "elevatedLdl"],
      assessedAt: new Date(now - 30 * DAY_MS).toISOString(),
    },
  };
}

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
  return buildMockHealthDashboard(scenario, locale, Date.now(), loggedReadings.at(-1) ?? null);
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
