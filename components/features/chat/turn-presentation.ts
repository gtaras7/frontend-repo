/**
 * Pure presentation rules for CardioGuard RAG chat turns.
 *
 * Isolates timing thresholds, citation visibility, filename normalization,
 * retry gating, blank input validation, and disclaimer persistence so both
 * components and Playwright tests share one source of truth.
 */

import type { AnswerResult, ChatOutcome } from "../../../lib/api/chat-contract";

export const INTENT_ROUTER_STAGE = "intent router";
export const MIN_THOUGHT_DURATION_SECONDS = 1.0;

export interface NormalizedChatSource {
  readonly basename: string;
  readonly page: number;
  readonly snippet: string;
}

export type OutcomeCalloutVariant =
  "insufficient_context" | "out_of_scope" | "safety_rejected" | "system_warning";

export type OutcomePresentation =
  | { readonly kind: "answer"; readonly canRetry: false }
  | {
      readonly kind: "callout";
      readonly variant: OutcomeCalloutVariant;
      readonly canRetry: boolean;
    }
  | { readonly kind: "inline_validation"; readonly canRetry: false };

export type ComposerValidationResult =
  { readonly valid: true; readonly trimmed: string } | { readonly valid: false };

export function isIntentRouterStage(stage: string): boolean {
  return stage.trim().toLowerCase() === INTENT_ROUTER_STAGE;
}

/**
 * Show completed timing only on non-router turns whose duration is at least 1.0s.
 */
export function shouldShowThoughtHeader(
  result: Pick<AnswerResult, "stage" | "thought_duration_seconds">,
): boolean {
  if (isIntentRouterStage(result.stage)) {
    return false;
  }
  const seconds = result.thought_duration_seconds;
  return Number.isFinite(seconds) && seconds >= MIN_THOUGHT_DURATION_SECONDS;
}

/**
 * Format server duration to one decimal place (e.g. `12.4`).
 */
export function formatThoughtDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return "0.0";
  }
  return seconds.toFixed(1);
}

/**
 * Strip both Unix `/` and Windows `\` path prefixes, returning basename only.
 * Never returns a URL or filesystem link.
 */
export function stripSourceBasename(filename: string): string {
  const trimmed = filename.trim().replace(/[/\\]+$/, "");
  if (trimmed.length === 0) {
    return "";
  }
  const segments = trimmed.split(/[/\\]/);
  return segments[segments.length - 1] ?? trimmed;
}

/**
 * Sources are visible ONLY for answered, non-router turns with nonempty sources.
 * Even if a malformed refusal or router payload carries citations, they are hidden.
 */
export function selectVisibleSources(
  result: Pick<AnswerResult, "outcome" | "stage" | "sources">,
): readonly NormalizedChatSource[] {
  if (result.outcome !== "answered" || isIntentRouterStage(result.stage)) {
    return [];
  }
  if (result.sources.length === 0) {
    return [];
  }
  return result.sources.map((source) => ({
    basename: stripSourceBasename(source.filename),
    page: source.page,
    snippet: source.snippet,
  }));
}

/**
 * Map every contract outcome to its approved UI surface.
 * `safety_fallback` and `error` share the retryable warning treatment while
 * remaining distinct contract values. `empty_input` stays inline at the composer.
 */
export function getOutcomePresentation(outcome: ChatOutcome): OutcomePresentation {
  switch (outcome) {
    case "answered":
      return { kind: "answer", canRetry: false };
    case "insufficient_context":
      return { kind: "callout", variant: "insufficient_context", canRetry: false };
    case "out_of_scope":
      return { kind: "callout", variant: "out_of_scope", canRetry: false };
    case "safety_rejected":
      return { kind: "callout", variant: "safety_rejected", canRetry: false };
    case "safety_fallback":
    case "error":
      return { kind: "callout", variant: "system_warning", canRetry: true };
    case "empty_input":
      return { kind: "inline_validation", canRetry: false };
  }
}

export function canRetryOutcome(outcome: ChatOutcome): boolean {
  return outcome === "safety_fallback" || outcome === "error";
}

/**
 * Blank or whitespace-only input is corrected inline with no API call.
 */
export function validateComposerInput(raw: string): ComposerValidationResult {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { valid: false };
  }
  return { valid: true, trimmed };
}

/**
 * Keep the approved localized disclaimer before the first turn, prefer the
 * backend disclaimer once supplied, and never silently drop it on error.
 */
export function resolveDisclaimer(
  backendDisclaimer: string | null | undefined,
  defaultDisclaimer: string,
): string {
  if (typeof backendDisclaimer === "string" && backendDisclaimer.trim().length > 0) {
    return backendDisclaimer.trim();
  }
  return defaultDisclaimer;
}
