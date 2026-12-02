/**
 * CardioGuard RAG chat turn contract.
 *
 * Preserves the exact raw field names from the backend turn response contract.
 * Every unknown response MUST pass through `parseAnswerResult` before rendering
 * as medical content.
 */

export const CHAT_OUTCOMES = [
  "answered",
  "insufficient_context",
  "out_of_scope",
  "safety_rejected",
  "safety_fallback",
  "error",
  "empty_input",
] as const;

export type ChatOutcome = (typeof CHAT_OUTCOMES)[number];

export type ChatLocale = "en" | "el";

export interface ChatSource {
  readonly filename: string;
  readonly page: number;
  readonly snippet: string;
}

export interface AnswerResult {
  readonly answer: string;
  readonly outcome: ChatOutcome;
  /** Open string — backend may evolve stage names without breaking the client. */
  readonly stage: string;
  readonly record_in_history: boolean;
  readonly thought_duration_seconds: number;
  readonly sources: readonly ChatSource[];
  readonly disclaimer: string;
}

/**
 * Internal history representation: ordered completed user/assistant pairs.
 * Wire serialization belongs strictly to the concrete transport adapter.
 */
export interface ChatHistoryPair {
  readonly user: string;
  readonly assistant: string;
}

export interface ChatProgressEvent {
  readonly label: string;
  readonly stage?: string;
}

export interface SendTurnParams {
  readonly message: string;
  readonly history: readonly ChatHistoryPair[];
  readonly locale: ChatLocale;
  readonly signal?: AbortSignal;
  readonly onProgress?: (event: ChatProgressEvent) => void;
}

export type SendTurnFn = (params: SendTurnParams) => Promise<AnswerResult>;

export class ChatContractError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ChatContractError";
  }
}

const VALID_OUTCOMES: ReadonlySet<string> = new Set<string>(CHAT_OUTCOMES);

export function isChatOutcome(value: unknown): value is ChatOutcome {
  return typeof value === "string" && VALID_OUTCOMES.has(value);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSource(raw: unknown, index: number): ChatSource {
  if (!isPlainRecord(raw)) {
    throw new ChatContractError(`Invalid source at index ${String(index)}: expected object.`);
  }

  const { filename, page, snippet } = raw;

  if (typeof filename !== "string") {
    throw new ChatContractError(
      `Invalid source at index ${String(index)}: "filename" must be a string.`,
    );
  }
  if (typeof page !== "number" || !Number.isInteger(page) || page < 0) {
    throw new ChatContractError(
      `Invalid source at index ${String(index)}: "page" must be a non-negative integer.`,
    );
  }
  if (typeof snippet !== "string") {
    throw new ChatContractError(
      `Invalid source at index ${String(index)}: "snippet" must be a string.`,
    );
  }

  return { filename, page, snippet };
}

/**
 * Runtime guard for backend (or mock) chat responses.
 * Rejects unknown outcomes, malformed fields, and invalid citation entries so
 * unvalidated payloads are never rendered as medical advice.
 */
export function parseAnswerResult(raw: unknown): AnswerResult {
  if (!isPlainRecord(raw)) {
    throw new ChatContractError("Invalid chat response: expected a JSON object.");
  }

  const {
    answer,
    outcome,
    stage,
    record_in_history,
    thought_duration_seconds,
    sources,
    disclaimer,
  } = raw;

  if (typeof answer !== "string") {
    throw new ChatContractError('Invalid chat response: "answer" must be a string.');
  }
  if (!isChatOutcome(outcome)) {
    throw new ChatContractError(
      `Invalid chat response: unsupported "outcome" value "${String(outcome)}".`,
    );
  }
  if (typeof stage !== "string") {
    throw new ChatContractError('Invalid chat response: "stage" must be a string.');
  }
  if (typeof record_in_history !== "boolean") {
    throw new ChatContractError('Invalid chat response: "record_in_history" must be a boolean.');
  }
  if (
    typeof thought_duration_seconds !== "number" ||
    !Number.isFinite(thought_duration_seconds) ||
    thought_duration_seconds < 0
  ) {
    throw new ChatContractError(
      'Invalid chat response: "thought_duration_seconds" must be a finite non-negative number.',
    );
  }
  if (!Array.isArray(sources)) {
    throw new ChatContractError('Invalid chat response: "sources" must be an array.');
  }
  if (typeof disclaimer !== "string") {
    throw new ChatContractError('Invalid chat response: "disclaimer" must be a string.');
  }

  const parsedSources = sources.map((entry, idx) => parseSource(entry, idx));

  return {
    answer,
    outcome,
    stage,
    record_in_history,
    thought_duration_seconds,
    sources: parsedSources,
    disclaimer,
  };
}
