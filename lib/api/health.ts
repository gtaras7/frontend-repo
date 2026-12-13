import type {
  BloodPressureCorrection,
  HealthDashboard,
  NewBloodPressureReading,
} from "@/lib/api/health-contract";
import {
  loadMockHealthDashboard,
  saveMockBloodPressureCorrection,
  saveMockBloodPressureReading,
} from "@/lib/api/mock-health";

export class HealthUnavailableError extends Error {
  constructor() {
    super("The health dashboard endpoint is not available yet.");
    this.name = "HealthUnavailableError";
  }
}

/**
 * Swap point for the Health dashboard data.
 *
 * Today: the synthetic mock in development and E2E. Production builds never serve mock
 * vitals — they fail with `HealthUnavailableError` so the screen shows its error state.
 * When the backend publishes the endpoint, replace the production branch with an
 * `apiFetch` call (validated against the generated OpenAPI types). No endpoint is guessed.
 */
export function loadHealthDashboard(
  locale: "en" | "el",
  signal?: AbortSignal,
): Promise<HealthDashboard> {
  if (process.env.NODE_ENV === "production") {
    return Promise.reject(new HealthUnavailableError());
  }
  return loadMockHealthDashboard(locale, signal);
}

/**
 * Swap point for "Log a reading". Same rule as `loadHealthDashboard`: the mock in
 * development and E2E, and a clear failure in production until the backend endpoint exists.
 */
export function logBloodPressureReading(
  reading: NewBloodPressureReading,
  signal?: AbortSignal,
): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    return Promise.reject(new HealthUnavailableError());
  }
  return saveMockBloodPressureReading(reading, signal);
}

/**
 * Swap point for US023 "Correct a reading". Same rule as `loadHealthDashboard`. The real
 * endpoint must keep the original reading in the audit trail (backend + GDPR sign-off).
 */
export function correctBloodPressureReading(
  correction: BloodPressureCorrection,
  signal?: AbortSignal,
): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    return Promise.reject(new HealthUnavailableError());
  }
  return saveMockBloodPressureCorrection(correction, signal);
}
