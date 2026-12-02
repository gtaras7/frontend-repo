"use client";

import { useEffect, useRef, useState } from "react";

import {
  canRetryOutcome,
  resolveDisclaimer,
  validateComposerInput,
} from "../components/features/chat/turn-presentation";
import type { ChatLocale, SendTurnFn } from "../lib/api/chat-contract";
import { parseAnswerResult } from "../lib/api/chat-contract";
import { sendTurn } from "../lib/api/mock-chat";
import type { ChatTurn } from "../lib/chat/history";
import { createTransportErrorResult, selectHistory } from "../lib/chat/history";

export interface ChatTurnSnapshot {
  readonly turns: readonly ChatTurn[];
  readonly draft: string;
  readonly isPending: boolean;
  readonly validationError: boolean;
  readonly disclaimer: string;
}

export interface ChatTurnControllerOptions {
  readonly locale: ChatLocale;
  readonly defaultDisclaimer: string;
  readonly transport?: SendTurnFn;
  readonly onChange?: (snapshot: ChatTurnSnapshot) => void;
}

export interface ChatTurnController {
  getSnapshot: () => ChatTurnSnapshot;
  setDraft: (value: string) => void;
  markEmptySubmit: () => void;
  submit: (rawMessage?: string) => boolean;
  retry: (turnId: string) => boolean;
  stop: () => void;
  updateConfig: (config: { locale: ChatLocale; defaultDisclaimer: string }) => void;
  activate: () => void;
  dispose: () => void;
}

interface InFlightRequest {
  readonly requestId: number;
  readonly turnId: string;
  readonly controller: AbortController;
}

function isAbortError(error: unknown): boolean {
  if (error instanceof Error && error.name === "AbortError") {
    return true;
  }
  if (typeof DOMException !== "undefined" && error instanceof DOMException) {
    return error.name === "AbortError";
  }
  return false;
}

/**
 * Pure synchronous-lock chat turn controller.
 *
 * Guarantees:
 * - Synchronous lock rejects duplicate submissions (including Enter + click).
 * - Stop and unmount abort active requests and invalidate late results by request ID.
 * - Stopped turns stay visible in the transcript but out of outbound history.
 * - Network/timeout/contract failures map to retryable `error`, never clinical refusal.
 * - Explicit retry replaces the failed attempt in place without double-counting the
 *   user message or adding the failed attempt to outbound history.
 * - No automatic retries.
 */
export function createChatTurnController(options: ChatTurnControllerOptions): ChatTurnController {
  const transport = options.transport ?? sendTurn;

  let locale: ChatLocale = options.locale;
  let defaultDisclaimer: string = options.defaultDisclaimer;
  let backendDisclaimer: string | null = null;
  let turns: readonly ChatTurn[] = [];
  let draft = "";
  let validationError = false;
  let inFlight: InFlightRequest | null = null;
  let nextRequestId = 0;
  let nextTurnId = 0;
  let disposed = false;

  function buildSnapshot(): ChatTurnSnapshot {
    return {
      turns,
      draft,
      isPending: inFlight !== null,
      validationError,
      disclaimer: resolveDisclaimer(backendDisclaimer, defaultDisclaimer),
    };
  }

  let snapshot: ChatTurnSnapshot = buildSnapshot();

  function emit() {
    snapshot = buildSnapshot();
    if (!disposed) {
      options.onChange?.(snapshot);
    }
  }

  function updateTurn(turnId: string, updater: (turn: ChatTurn) => ChatTurn) {
    turns = turns.map((turn) => (turn.id === turnId ? updater(turn) : turn));
  }

  function startRequest(turnId: string, userMessage: string, historyTurns: readonly ChatTurn[]) {
    nextRequestId += 1;
    const requestId = nextRequestId;
    const controller = new AbortController();
    inFlight = { requestId, turnId, controller };

    const history = selectHistory(historyTurns);
    emit();

    void transport({
      message: userMessage,
      history,
      locale,
      signal: controller.signal,
      onProgress: (event) => {
        if (disposed || inFlight?.requestId !== requestId || controller.signal.aborted) {
          return;
        }
        updateTurn(turnId, (turn) => {
          const lastStep = turn.observedSteps[turn.observedSteps.length - 1];
          const observedSteps =
            lastStep === event.label ? turn.observedSteps : [...turn.observedSteps, event.label];
          return {
            ...turn,
            observedSteps,
            currentStepLabel: event.label,
          };
        });
        emit();
      },
    }).then(
      (rawResult) => {
        if (disposed || inFlight?.requestId !== requestId || controller.signal.aborted) {
          return;
        }

        let validatedResult;
        try {
          validatedResult = parseAnswerResult(rawResult);
        } catch {
          validatedResult = createTransportErrorResult(
            resolveDisclaimer(backendDisclaimer, defaultDisclaimer),
          );
        }

        if (validatedResult.disclaimer.trim().length > 0) {
          backendDisclaimer = validatedResult.disclaimer.trim();
        }

        inFlight = null;
        updateTurn(turnId, (turn) => ({
          ...turn,
          status: "completed",
          result: validatedResult,
          currentStepLabel: null,
        }));
        emit();
      },
      (error: unknown) => {
        if (disposed || inFlight?.requestId !== requestId) {
          return;
        }

        inFlight = null;
        if (controller.signal.aborted || isAbortError(error)) {
          updateTurn(turnId, (turn) => ({
            ...turn,
            status: "stopped",
            currentStepLabel: null,
          }));
          emit();
          return;
        }

        const fallbackResult = createTransportErrorResult(
          resolveDisclaimer(backendDisclaimer, defaultDisclaimer),
        );
        updateTurn(turnId, (turn) => ({
          ...turn,
          status: "completed",
          result: fallbackResult,
          currentStepLabel: null,
        }));
        emit();
      },
    );
  }

  function setDraft(value: string) {
    draft = value;
    if (validationError && value.trim().length > 0) {
      validationError = false;
    }
    emit();
  }

  function markEmptySubmit() {
    if (inFlight !== null) {
      return;
    }
    validationError = true;
    emit();
  }

  function submit(rawMessage?: string): boolean {
    const candidate = rawMessage ?? draft;
    const validation = validateComposerInput(candidate);
    if (!validation.valid) {
      validationError = true;
      emit();
      return false;
    }

    if (inFlight !== null || disposed) {
      return false;
    }

    validationError = false;
    draft = "";

    const priorTurns = turns;
    nextTurnId += 1;
    const turnId = `turn-${String(nextTurnId)}`;
    const pendingTurn: ChatTurn = {
      id: turnId,
      userMessage: validation.trimmed,
      status: "pending",
      observedSteps: [],
      currentStepLabel: null,
    };
    turns = [...turns, pendingTurn];

    startRequest(turnId, validation.trimmed, priorTurns);
    return true;
  }

  function retry(turnId: string): boolean {
    if (inFlight !== null || disposed) {
      return false;
    }

    const targetIndex = turns.findIndex((turn) => turn.id === turnId);
    if (targetIndex === -1) {
      return false;
    }

    const target = turns[targetIndex];
    if (
      target?.status !== "completed" ||
      target.result === undefined ||
      !canRetryOutcome(target.result.outcome)
    ) {
      return false;
    }

    // Outbound history excludes this failed attempt (and any later turns).
    const historyTurns = turns.slice(0, targetIndex);
    validationError = false;
    updateTurn(turnId, (turn) => ({
      id: turn.id,
      userMessage: turn.userMessage,
      status: "pending",
      observedSteps: [],
      currentStepLabel: null,
    }));

    startRequest(turnId, target.userMessage, historyTurns);
    return true;
  }

  function stop() {
    if (inFlight === null) {
      return;
    }
    const active = inFlight;
    // Clear lock BEFORE aborting so any synchronous listener or late resolution sees stale ID.
    inFlight = null;
    updateTurn(active.turnId, (turn) => ({
      ...turn,
      status: "stopped",
      currentStepLabel: null,
    }));
    active.controller.abort();
    emit();
  }

  function updateConfig(config: { locale: ChatLocale; defaultDisclaimer: string }) {
    const changed = locale !== config.locale || defaultDisclaimer !== config.defaultDisclaimer;
    locale = config.locale;
    defaultDisclaimer = config.defaultDisclaimer;
    if (changed) {
      emit();
    }
  }

  function activate() {
    disposed = false;
  }

  function dispose() {
    disposed = true;
    if (inFlight !== null) {
      const active = inFlight;
      inFlight = null;
      active.controller.abort();
    }
  }

  return {
    getSnapshot: () => snapshot,
    setDraft,
    markEmptySubmit,
    submit,
    retry,
    stop,
    updateConfig,
    activate,
    dispose,
  };
}

export interface UseChatTurnOptions {
  readonly locale: ChatLocale;
  readonly defaultDisclaimer: string;
  readonly transport?: SendTurnFn;
}

export function useChatTurn(options: UseChatTurnOptions) {
  const controllerRef = useRef<ChatTurnController | null>(null);
  const [snapshot, setSnapshot] = useState<ChatTurnSnapshot>(() => ({
    turns: [],
    draft: "",
    isPending: false,
    validationError: false,
    disclaimer: options.defaultDisclaimer,
  }));

  controllerRef.current ??= createChatTurnController({
    locale: options.locale,
    defaultDisclaimer: options.defaultDisclaimer,
    transport: options.transport,
    onChange: setSnapshot,
  });

  useEffect(() => {
    controllerRef.current?.updateConfig({
      locale: options.locale,
      defaultDisclaimer: options.defaultDisclaimer,
    });
  }, [options.locale, options.defaultDisclaimer]);

  useEffect(() => {
    controllerRef.current?.activate();
    return () => {
      controllerRef.current?.dispose();
    };
  }, []);

  const controller = controllerRef.current;

  return {
    ...snapshot,
    setDraft: controller.setDraft,
    markEmptySubmit: controller.markEmptySubmit,
    submit: controller.submit,
    retry: controller.retry,
    stop: controller.stop,
  };
}
