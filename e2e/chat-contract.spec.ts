import { expect, test } from "@playwright/test";

import { CHAT_OUTCOMES, ChatContractError, parseAnswerResult } from "../lib/api/chat-contract";
import {
  createMockChatTransport,
  MOCK_CHAT_SCENARIOS,
  MOCK_PROGRESS_LABELS,
  sendTurn,
  setMockChatScenarioOverride,
} from "../lib/api/mock-chat";

test.describe("chat contract validation (parseAnswerResult)", () => {
  const validPayload = {
    answer: "Statins reduce LDL-C and lower major cardiovascular event risk.",
    outcome: "answered",
    stage: "synthesis",
    record_in_history: true,
    thought_duration_seconds: 4.2,
    sources: [
      {
        filename: "guidelines/esc_cvd_prevention_2025.pdf",
        page: 14,
        snippet: "Statin therapy reduces LDL-C levels across prevention cohorts.",
      },
    ],
    disclaimer: "Educational information only. Always consult your cardiologist.",
  };

  test("accepts a valid payload and preserves raw backend field names", () => {
    const parsed = parseAnswerResult(validPayload);

    expect(parsed).toEqual(validPayload);
  });

  test("accepts every defined outcome and keeps stage open to new values", () => {
    for (const outcome of CHAT_OUTCOMES) {
      const parsed = parseAnswerResult({
        ...validPayload,
        outcome,
        stage: "future_custom_stage_v2",
      });
      expect(parsed.outcome).toBe(outcome);
      expect(parsed.stage).toBe("future_custom_stage_v2");
    }
  });

  test("rejects unknown outcomes before rendering as medical answers", () => {
    expect(() =>
      parseAnswerResult({
        ...validPayload,
        outcome: "hallucinated_outcome",
      }),
    ).toThrow(ChatContractError);
  });

  test("rejects non-object payloads, missing fields, and malformed sources", () => {
    expect(() => parseAnswerResult(null)).toThrow(ChatContractError);
    expect(() => parseAnswerResult("plain string")).toThrow(ChatContractError);
    expect(() => parseAnswerResult([])).toThrow(ChatContractError);

    expect(() =>
      parseAnswerResult({
        ...validPayload,
        record_in_history: "yes",
      }),
    ).toThrow(ChatContractError);

    expect(() =>
      parseAnswerResult({
        ...validPayload,
        thought_duration_seconds: Number.NaN,
      }),
    ).toThrow(ChatContractError);

    expect(() =>
      parseAnswerResult({
        ...validPayload,
        thought_duration_seconds: -1,
      }),
    ).toThrow(ChatContractError);

    expect(() =>
      parseAnswerResult({
        ...validPayload,
        sources: [{ filename: "a.pdf", page: "14", snippet: "text" }],
      }),
    ).toThrow(ChatContractError);

    expect(() =>
      parseAnswerResult({
        ...validPayload,
        sources: [{ filename: "a.pdf", page: 1.5, snippet: "text" }],
      }),
    ).toThrow(ChatContractError);

    expect(() =>
      parseAnswerResult({
        ...validPayload,
        sources: [{ filename: "a.pdf", page: -1, snippet: "text" }],
      }),
    ).toThrow(ChatContractError);

    expect(() =>
      parseAnswerResult({
        ...validPayload,
        disclaimer: 123,
      }),
    ).toThrow(ChatContractError);
  });
});

test.describe("deterministic mock chat transport", () => {
  test.afterEach(() => {
    setMockChatScenarioOverride(null);
  });

  test("covers every contract outcome with valid synthetic payloads in EN and EL", async () => {
    const outcomesCovered = new Set<string>();

    for (const scenario of MOCK_CHAT_SCENARIOS) {
      const transport = createMockChatTransport({
        scenario,
        delayMs: 0,
        stepDelayMs: 0,
      });

      for (const locale of ["en", "el"] as const) {
        const result = await transport({
          message: "Synthetic cardiovascular prevention question",
          history: [],
          locale,
        });

        expect(() => parseAnswerResult(result)).not.toThrow();
        expect(result.disclaimer.trim().length).toBeGreaterThan(0);
        outcomesCovered.add(result.outcome);
      }
    }

    for (const outcome of CHAT_OUTCOMES) {
      expect(outcomesCovered.has(outcome)).toBe(true);
    }
  });

  test("covers answered with no sources and fast intent-router greeting", async () => {
    const noSourcesTransport = createMockChatTransport({
      scenario: "answered_no_sources",
      delayMs: 0,
      stepDelayMs: 0,
    });
    const noSources = await noSourcesTransport({
      message: "Give me a general heart-healthy overview",
      history: [],
      locale: "en",
    });
    expect(noSources.outcome).toBe("answered");
    expect(noSources.stage).not.toBe("intent router");
    expect(noSources.sources).toEqual([]);
    expect(noSources.record_in_history).toBe(true);

    const greetingTransport = createMockChatTransport({
      scenario: "router_greeting",
      delayMs: 0,
      stepDelayMs: 0,
    });
    const progressEvents: string[] = [];
    const greeting = await greetingTransport({
      message: "Hello!",
      history: [],
      locale: "en",
      onProgress: (ev) => {
        progressEvents.push(ev.label);
      },
    });
    expect(greeting.outcome).toBe("answered");
    expect(greeting.stage).toBe("intent router");
    expect(greeting.thought_duration_seconds).toBeLessThan(1.0);
    expect(greeting.sources).toEqual([]);
    expect(greeting.record_in_history).toBe(false);
    expect(progressEvents).toEqual([]);
  });

  test("progress-enabled fixture emits the four approved public stage labels", async () => {
    const transport = createMockChatTransport({
      scenario: "answered_with_sources",
      delayMs: 0,
      stepDelayMs: 0,
    });
    const labels: string[] = [];

    const result = await transport({
      message: "How do statins help reduce cardiovascular risk?",
      history: [{ user: "Previous question", assistant: "Previous answer" }],
      locale: "en",
      onProgress: (ev) => {
        labels.push(ev.label);
      },
    });

    expect(result.outcome).toBe("answered");
    expect(result.sources.length).toBeGreaterThan(0);
    expect(labels).toEqual([...MOCK_PROGRESS_LABELS]);
  });

  test("final-JSON-only fixture emits no invented progress stages", async () => {
    const transport = createMockChatTransport({
      scenario: "answered_final_json_only",
      delayMs: 5,
      stepDelayMs: 5,
    });
    const labels: string[] = [];

    const result = await transport({
      message: "What is cardiovascular disease and what conditions does it include?",
      history: [],
      locale: "en",
      onProgress: (ev) => {
        labels.push(ev.label);
      },
    });

    expect(result.outcome).toBe("answered");
    expect(result.sources.length).toBeGreaterThan(0);
    expect(labels).toEqual([]);
  });

  test("supports slow responses and aborts cleanly before resolution", async () => {
    const slowTransport = createMockChatTransport({
      scenario: "slow_answered",
      delayMs: 20,
      stepDelayMs: 10,
    });

    const resolved = await slowTransport({
      message: "How is atrial fibrillation screened and diagnosed?",
      history: [],
      locale: "en",
    });
    expect(resolved.outcome).toBe("answered");
    expect(resolved.thought_duration_seconds).toBeGreaterThanOrEqual(10);

    // Abort mid-flight
    const abortingTransport = createMockChatTransport({
      scenario: "slow_answered",
      delayMs: 500,
      stepDelayMs: 100,
    });
    const controller = new AbortController();
    const emittedAfterAbort: string[] = [];
    let aborted = false;

    const promise = abortingTransport({
      message: "How is atrial fibrillation screened and diagnosed?",
      history: [],
      locale: "en",
      signal: controller.signal,
      onProgress: (ev) => {
        if (aborted) emittedAfterAbort.push(ev.label);
      },
    });

    setTimeout(() => {
      aborted = true;
      controller.abort();
    }, 30);

    await expect(promise).rejects.toMatchObject({ name: "AbortError" });
    expect(emittedAfterAbort).toEqual([]);

    // Pre-aborted signal rejects immediately without progress events
    const preAborted = new AbortController();
    preAborted.abort();
    const preEvents: string[] = [];
    await expect(
      abortingTransport({
        message: "Anything",
        history: [],
        locale: "en",
        signal: preAborted.signal,
        onProgress: (ev) => {
          preEvents.push(ev.label);
        },
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(preEvents).toEqual([]);
  });

  test("default sendTurn accepts user/assistant history pairs and deterministic test override", async () => {
    setMockChatScenarioOverride("safety_fallback");

    const result = await sendTurn({
      message: "What are common modifiable risk factors for heart disease?",
      history: [{ user: "Hi", assistant: "Hello" }],
      locale: "en",
    });

    expect(result.outcome).toBe("safety_fallback");
    expect(result.record_in_history).toBe(false);
  });

  test("ignores scenario overrides when NODE_ENV is production", async () => {
    const originalEnv = process.env.NODE_ENV;
    try {
      Object.assign(process.env, { NODE_ENV: "production" });
      setMockChatScenarioOverride("error");

      const result = await sendTurn({
        message: "How do statins help reduce cardiovascular risk?",
        history: [],
        locale: "en",
      });

      expect(result.outcome).toBe("answered");
    } finally {
      Object.assign(process.env, { NODE_ENV: originalEnv });
    }
  });
});
