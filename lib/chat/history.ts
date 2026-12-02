/**
 * In-memory session turn model and outbound history projection for CardioGuard RAG chat.
 *
 * Turns live strictly in session memory — never persisted to localStorage,
 * sessionStorage, analytics, or console logs.
 */

import type { AnswerResult, ChatHistoryPair } from "../api/chat-contract";

export type ChatTurnStatus = "pending" | "completed" | "stopped";

export interface ChatTurn {
  readonly id: string;
  readonly userMessage: string;
  readonly status: ChatTurnStatus;
  readonly result?: AnswerResult;
  readonly observedSteps: readonly string[];
  readonly currentStepLabel: string | null;
}

/**
 * Single source of truth for outbound conversation history.
 *
 * Projects ONLY completed turns whose `record_in_history === true`.
 * Stopped turns, pending turns, refusals, greetings, and errors stay visible
 * in the transcript (never filter the visible transcript by this flag) while
 * remaining excluded from outbound history.
 */
export function selectHistory(turns: readonly ChatTurn[]): readonly ChatHistoryPair[] {
  const pairs: ChatHistoryPair[] = [];
  for (const turn of turns) {
    if (turn.status === "completed" && turn.result?.record_in_history) {
      pairs.push({
        user: turn.userMessage,
        assistant: turn.result.answer,
      });
    }
  }
  return pairs;
}

/**
 * Maps network failures, timeouts, or malformed transport responses to the
 * retryable `error` treatment — never to a clinical refusal (`safety_rejected`).
 */
export function createTransportErrorResult(disclaimer: string): AnswerResult {
  return {
    answer: "",
    outcome: "error",
    stage: "transport",
    record_in_history: false,
    thought_duration_seconds: 0,
    sources: [],
    disclaimer,
  };
}
