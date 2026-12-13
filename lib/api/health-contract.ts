/**
 * CardioGuard Health dashboard data contract — PLACEHOLDER.
 *
 * The backend has no health-metrics endpoint yet. This shape mirrors what the Figma
 * dashboard (`540:3383`, US022) displays so the screen can be built against a mock.
 * Replace with the generated OpenAPI types (`types/README.md`) once the backend
 * publishes the real contract. All copy is formatted on the client from these raw values.
 */

/** Health-signal status — drives the status colour of a vital (never decoration). */
export type HealthStatus = "success" | "warning" | "danger";

export type RiskLevel = "low" | "lowModerate" | "moderate" | "high";

export type RiskFactorId =
  "hypertension" | "familyHistory" | "elevatedLdl" | "diabetes" | "smoking" | "inactivity";

export type HeartRateTrend = "steady" | "rising" | "falling";

export type TrendDirection = "down" | "up" | "steady";

/** One day of the blood-pressure trend. `null` = no reading that day (the chart leaves a gap). */
export interface BloodPressureDay {
  readonly date: string; // ISO date, e.g. "2026-12-01"
  readonly systolic: number | null;
  readonly diastolic: number | null;
}

export interface BloodPressureTrend {
  readonly days: readonly BloodPressureDay[];
  readonly direction: TrendDirection;
}

export interface HealthInsightSource {
  readonly index: number;
  readonly citation: string;
}

/** A blood-pressure reading the patient logs by hand ("Log a reading"). */
export interface NewBloodPressureReading {
  readonly systolic: number;
  readonly diastolic: number;
  /** When the reading was taken (ISO timestamp). */
  readonly takenAt: string;
  /**
   * The blood-pressure reminder this reading answers, when it was logged from Reminders.
   * Without it, the backend ticks off the next blood-pressure reminder still due today.
   */
  readonly reminderId?: string;
}

/** Why the patient corrects a reading (US023 reason chips). */
export type CorrectionReason = "wrongValue" | "remeasured" | "deviceError" | "other";

/**
 * A patient correction of an existing reading (US023). The backend owns the audit trail:
 * the original reading is never overwritten, only marked as corrected.
 */
export interface BloodPressureCorrection {
  readonly readingId: string;
  readonly reason: CorrectionReason;
  readonly systolic: number;
  readonly diastolic: number;
  /** Keep the original value visible in history with a correction marker. */
  readonly keepOriginalVisible: boolean;
}

export interface HealthDashboard {
  /** When the readings were last synced (ISO timestamp). */
  readonly syncedAt: string;

  /**
   * A recent unusual reading — very high or very low — or `null` when there is none. The
   * backend decides what counts as unusual. This is the only place a reading can be
   * corrected for now (US023).
   */
  readonly attention: {
    /** The reading's id, used to correct it (US023). */
    readonly readingId: string;
    /** Whether the reading is unusually high or unusually low. */
    readonly level: "high" | "low";
    readonly systolic: number;
    readonly diastolic: number;
    readonly takenAt: string;
  } | null;

  /** AI-generated insight with mandatory sources. Text arrives localised from the backend. */
  readonly insight: {
    readonly body: string;
    readonly sources: readonly HealthInsightSource[];
  } | null;

  readonly vitalsUpdatedAt: string;
  readonly vitals: {
    readonly bloodPressure: {
      readonly systolic: number;
      readonly diastolic: number;
      readonly status: HealthStatus;
      /** Systolic change vs last week (negative = lower). */
      readonly changeVsLastWeek: number;
    };
    readonly restingHeartRate: {
      readonly bpm: number;
      readonly status: HealthStatus;
      readonly trend: HeartRateTrend;
    };
    readonly ldl: {
      readonly mgDl: number;
      readonly status: HealthStatus;
      /** Change this month (negative = lower). */
      readonly changeThisMonth: number;
    };
    readonly steps: {
      readonly dailyAverage: number;
      readonly status: HealthStatus;
      readonly goalMetDays: number;
      readonly periodDays: number;
    };
  } | null;

  readonly bloodPressureTrend: {
    readonly targetSystolic: number;
    readonly last7Days: BloodPressureTrend;
    readonly last30Days: BloodPressureTrend;
  };

  readonly risk: {
    readonly level: RiskLevel;
    /** Position of the gauge needle, 0–100. */
    readonly score: number;
    readonly factors: readonly RiskFactorId[];
    readonly assessedAt: string;
  } | null;
}
