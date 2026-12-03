import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { createChatTurnController } from "../hooks/useChatTurn";
import type { AnswerResult, ChatProgressEvent, SendTurnParams } from "../lib/api/chat-contract";
import type { ChatTurn } from "../lib/chat/history";
import { selectHistory } from "../lib/chat/history";

function makeAnswer(overrides: Partial<AnswerResult> = {}): AnswerResult {
  return {
    answer: "Statins lower LDL-C and reduce cardiovascular event risk.",
    outcome: "answered",
    stage: "synthesis",
    record_in_history: true,
    thought_duration_seconds: 4.2,
    sources: [
      {
        filename: "/var/data/guidelines/esc_cvd_prevention_2025.pdf",
        page: 14,
        snippet: "Statin therapy lowers LDL-C across prevention cohorts.",
      },
    ],
    disclaimer: "Backend synthetic disclaimer.",
    ...overrides,
  };
}

test.describe("selectHistory projection", () => {
  test("projects only completed turns with record_in_history === true while leaving transcript untouched", () => {
    const turns: readonly ChatTurn[] = [
      {
        id: "t1",
        userMessage: "How do statins help reduce cardiovascular risk?",
        status: "completed",
        result: makeAnswer({ record_in_history: true }),
        observedSteps: [],
        currentStepLabel: null,
      },
      {
        id: "t2",
        userMessage: "Can you change my prescription dose?",
        status: "completed",
        result: makeAnswer({
          outcome: "safety_rejected",
          stage: "input_safety",
          answer: "I cannot adjust doses.",
          record_in_history: false,
          sources: [],
        }),
        observedSteps: [],
        currentStepLabel: null,
      },
      {
        id: "t3",
        userMessage: "Hello!",
        status: "completed",
        result: makeAnswer({
          outcome: "answered",
          stage: "intent router",
          answer: "Hello! How can I help?",
          record_in_history: false,
          thought_duration_seconds: 0.3,
          sources: [],
        }),
        observedSteps: [],
        currentStepLabel: null,
      },
      {
        id: "t4",
        userMessage: "Stopped question",
        status: "stopped",
        observedSteps: [],
        currentStepLabel: null,
      },
      {
        id: "t5",
        userMessage: "Pending question",
        status: "pending",
        observedSteps: [],
        currentStepLabel: null,
      },
    ];

    expect(selectHistory(turns)).toEqual([
      {
        user: "How do statins help reduce cardiovascular risk?",
        assistant: "Statins lower LDL-C and reduce cardiovascular event risk.",
      },
    ]);
    // Transcript itself is never filtered
    expect(turns).toHaveLength(5);
  });
});

test.describe("chat turn controller invariants", () => {
  test("rejects blank input inline without calling transport", () => {
    const calls: SendTurnParams[] = [];
    const ctrl = createChatTurnController({
      locale: "en",
      defaultDisclaimer: "Default disclaimer.",
      transport: (params) => {
        calls.push(params);
        return Promise.resolve(makeAnswer());
      },
    });

    const accepted = ctrl.submit("   \n\t ");
    expect(accepted).toBe(false);
    expect(calls).toHaveLength(0);
    expect(ctrl.getSnapshot().validationError).toBe(true);
    expect(ctrl.getSnapshot().turns).toHaveLength(0);
    expect(ctrl.getSnapshot().disclaimer).toBe("Default disclaimer.");
  });

  test("locks synchronously and rejects rapid double-submit", async () => {
    const calls: SendTurnParams[] = [];
    let resolvePending!: (result: AnswerResult) => void;

    const ctrl = createChatTurnController({
      locale: "en",
      defaultDisclaimer: "Default disclaimer.",
      transport: (params) => {
        calls.push(params);
        return new Promise<AnswerResult>((resolve) => {
          resolvePending = resolve;
        });
      },
    });

    expect(ctrl.submit("First question")).toBe(true);
    // Synchronous second submit in same tick (e.g. Enter + click)
    expect(ctrl.submit("Duplicate question")).toBe(false);
    expect(calls).toHaveLength(1);
    expect(ctrl.getSnapshot().isPending).toBe(true);
    expect(ctrl.getSnapshot().turns).toHaveLength(1);

    resolvePending(makeAnswer());
    await Promise.resolve();
    await Promise.resolve();

    expect(ctrl.getSnapshot().isPending).toBe(false);
    expect(ctrl.getSnapshot().turns[0]?.status).toBe("completed");
  });

  test("aborts on stop, keeps stopped turn visible but out of history, and ignores late results", async () => {
    const calls: SendTurnParams[] = [];
    let resolveLate!: (result: AnswerResult) => void;
    let emitLateProgress!: (ev: ChatProgressEvent) => void;
    let firstAborted = false;

    const ctrl = createChatTurnController({
      locale: "en",
      defaultDisclaimer: "Default disclaimer.",
      transport: (params) => {
        calls.push(params);
        if (calls.length === 1) {
          params.signal?.addEventListener("abort", () => {
            firstAborted = true;
          });
          emitLateProgress = params.onProgress ?? (() => undefined);
          return new Promise<AnswerResult>((resolve) => {
            resolveLate = resolve;
          });
        }
        return Promise.resolve(makeAnswer({ answer: "Second answer" }));
      },
    });

    ctrl.submit("First slow question");
    ctrl.stop();

    expect(firstAborted).toBe(true);
    expect(ctrl.getSnapshot().isPending).toBe(false);
    expect(ctrl.getSnapshot().turns[0]?.status).toBe("stopped");

    // Simulate a buggy transport that still emits progress and resolves late after abort
    emitLateProgress({ label: "synthesizing evidence" });
    resolveLate(makeAnswer({ answer: "Late stale answer" }));
    await Promise.resolve();
    await Promise.resolve();

    // Stopped turn MUST stay stopped and NEVER overwrite with late answer
    expect(ctrl.getSnapshot().turns[0]?.status).toBe("stopped");
    expect(ctrl.getSnapshot().turns[0]?.result).toBeUndefined();

    // Next turn's outbound history must NOT include the stopped turn
    ctrl.submit("Second question");
    await Promise.resolve();
    await Promise.resolve();
    expect(calls[1]?.history).toEqual([]);
    expect(ctrl.getSnapshot().turns).toHaveLength(2);
  });

  test("maps network timeout/failure to retryable error (never refusal) and retries in place without double-counting", async () => {
    const calls: SendTurnParams[] = [];

    const ctrl = createChatTurnController({
      locale: "en",
      defaultDisclaimer: "Default disclaimer.",
      transport: (params) => {
        calls.push(params);
        if (calls.length === 1) {
          return Promise.reject(new Error("Network timeout"));
        }
        return Promise.resolve(makeAnswer({ answer: "Recovered answer" }));
      },
    });

    ctrl.submit("How do statins help reduce cardiovascular risk?");
    await Promise.resolve();
    await Promise.resolve();

    const afterFail = ctrl.getSnapshot();
    expect(afterFail.isPending).toBe(false);
    expect(afterFail.turns).toHaveLength(1);
    expect(afterFail.turns[0]?.result?.outcome).toBe("error");
    expect(afterFail.turns[0]?.result?.record_in_history).toBe(false);
    expect(afterFail.disclaimer).toBe("Default disclaimer.");
    // No automatic retry occurred
    expect(calls).toHaveLength(1);

    // Explicit retry click
    const turnId = afterFail.turns[0]?.id ?? "";
    expect(ctrl.retry(turnId)).toBe(true);
    // Double-click retry rejected while in flight
    expect(ctrl.retry(turnId)).toBe(false);

    await Promise.resolve();
    await Promise.resolve();

    const afterRetry = ctrl.getSnapshot();
    expect(calls).toHaveLength(2);
    // Original user question is NOT duplicated
    expect(afterRetry.turns).toHaveLength(1);
    expect(afterRetry.turns[0]?.userMessage).toBe(
      "How do statins help reduce cardiovascular risk?",
    );
    expect(afterRetry.turns[0]?.result?.outcome).toBe("answered");
    expect(afterRetry.turns[0]?.result?.answer).toBe("Recovered answer");
    // Failed attempt was NOT included in retry's outbound history
    expect(calls[1]?.history).toEqual([]);
  });

  test("outbound history carries only accepted pair after accepted answer + refusal + greeting", async () => {
    const calls: SendTurnParams[] = [];
    const queue: AnswerResult[] = [
      makeAnswer({
        answer: "Accepted answer 1",
        outcome: "answered",
        stage: "synthesis",
        record_in_history: true,
      }),
      makeAnswer({
        answer: "Refusal message",
        outcome: "safety_rejected",
        stage: "input_safety",
        record_in_history: false,
        sources: [],
      }),
      makeAnswer({
        answer: "Hello greeting",
        outcome: "answered",
        stage: "intent router",
        record_in_history: false,
        thought_duration_seconds: 0.2,
        sources: [],
      }),
      makeAnswer({
        answer: "Follow-up answer",
        outcome: "answered",
        stage: "synthesis",
        record_in_history: true,
      }),
    ];

    const ctrl = createChatTurnController({
      locale: "en",
      defaultDisclaimer: "Default disclaimer.",
      transport: (params) => {
        calls.push(params);
        const next = queue[calls.length - 1] ?? makeAnswer();
        return Promise.resolve(next);
      },
    });

    for (const msg of ["Question 1", "Unsafe request", "Hi", "Follow-up"]) {
      ctrl.submit(msg);
      await Promise.resolve();
      await Promise.resolve();
    }

    expect(ctrl.getSnapshot().turns).toHaveLength(4);
    expect(calls[3]?.history).toEqual([{ user: "Question 1", assistant: "Accepted answer 1" }]);
  });

  test("aborts in-flight request on dispose (unmount)", () => {
    let aborted = false;
    const ctrl = createChatTurnController({
      locale: "en",
      defaultDisclaimer: "Default disclaimer.",
      transport: (params) => {
        params.signal?.addEventListener("abort", () => {
          aborted = true;
        });
        return new Promise<AnswerResult>(() => undefined);
      },
    });

    ctrl.submit("Will unmount");
    ctrl.dispose();
    expect(aborted).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Full browser E2E suite on /en/chat and /el/chat at 1280x800 desktop viewport
// ---------------------------------------------------------------------------

interface RecordedChatRequest {
  message: string;
  history: { user: string; assistant: string }[];
  locale: string;
}

interface QueuedMockStep {
  mode: "resolve" | "reject" | "deferred";
  result?: AnswerResult;
  errorMessage?: string;
  progressLabels?: string[];
}

interface BrowserChatHarness {
  requests: RecordedChatRequest[];
  queue: QueuedMockStep[];
  pendingResolvers: {
    resolve: (result: AnswerResult) => void;
    reject: (err: Error) => void;
    emitProgress: (label: string) => void;
  }[];
  enqueue: (step: QueuedMockStep) => void;
}

declare global {
  interface Window {
    __CHAT_E2E__?: BrowserChatHarness;
  }
}

const LOCALE_COPY = {
  en: {
    starterStatins: "How do statins help reduce cardiovascular risk?",
    placeholder: "Message CardioGuard…",
    sendLabel: "Send message",
    stopLabel: "Stop",
    retryLabel: "Try again",
    emptyError: "Please enter a question before sending.",
    stoppedLabel: "Response stopped",
    defaultDisclaimer:
      "CardioGuard provides educational information, not medical advice. Always consult your cardiologist.",
    thought124: "Thought for 12.4s",
    thought10: "Thought for 1.0s",
    thought09: "Thought for 0.9s",
    sourcesHeading: "Sources (1)",
  },
  el: {
    starterStatins: "Πώς βοηθούν οι στατίνες στη μείωση του καρδιαγγειακού κινδύνου;",
    placeholder: "Μήνυμα προς το CardioGuard…",
    sendLabel: "Αποστολή μηνύματος",
    stopLabel: "Διακοπή",
    retryLabel: "Δοκιμάστε ξανά",
    emptyError: "Παρακαλώ εισαγάγετε ένα ερώτημα πριν την αποστολή.",
    stoppedLabel: "Η απάντηση διακόπηκε",
    defaultDisclaimer:
      "Το CardioGuard παρέχει εκπαιδευτική πληροφόρηση, όχι ιατρική συμβουλή. Συμβουλευτείτε πάντα τον καρδιολόγο σας.",
    thought124: "Σκέφτηκε για 12.4δ",
    thought10: "Σκέφτηκε για 1.0δ",
    thought09: "Σκέφτηκε για 0.9δ",
    sourcesHeading: "Πηγές (1)",
  },
} as const;

async function installControllableChatTransport(page: Page) {
  await page.addInitScript(() => {
    const harness: BrowserChatHarness = {
      requests: [],
      queue: [],
      pendingResolvers: [],
      enqueue(step) {
        harness.queue.push(step);
      },
    };
    window.__CHAT_E2E__ = harness;
    window.__CARDIOGUARD_CHAT_TEST_TRANSPORT__ = (params) => {
      harness.requests.push({
        message: params.message,
        history: params.history.map((pair) => ({
          user: pair.user,
          assistant: pair.assistant,
        })),
        locale: params.locale,
      });

      const step = harness.queue.shift();
      if (!step) {
        return Promise.reject(new Error("Unexpected request: E2E queue empty"));
      }

      if (step.progressLabels) {
        for (const label of step.progressLabels) {
          params.onProgress?.({ label });
        }
      }

      if (step.mode === "reject") {
        return Promise.reject(new Error(step.errorMessage ?? "Network timeout"));
      }

      if (step.mode === "deferred") {
        return new Promise<AnswerResult>((resolve, reject) => {
          harness.pendingResolvers.push({
            resolve,
            reject,
            emitProgress: (label: string) => {
              params.onProgress?.({ label });
            },
          });
        });
      }

      if (!step.result) {
        return Promise.reject(new Error("Missing mock result in E2E queue"));
      }
      return Promise.resolve(step.result);
    };
  });
}

for (const locale of ["en", "el"] as const) {
  const copy = LOCALE_COPY[locale];

  test.describe(`RAG chat desktop E2E (${locale})`, () => {
    test.use({ viewport: { width: 1280, height: 800 } });

    test("Path 1: starter prompt fills draft, focuses input, sends, shows pending then cited answer", async ({
      page,
    }) => {
      await installControllableChatTransport(page);
      await page.goto(`/${locale}/chat`);

      // Nonempty localized disclaimer visible before first turn
      await expect(page.getByText(copy.defaultDisclaimer)).toBeVisible();

      // Blank input triggers inline correction with no API request
      const textarea = page.getByRole("textbox", { name: copy.placeholder });
      await textarea.focus();
      await textarea.press("Enter");
      await expect(page.getByRole("main").getByRole("alert")).toContainText(copy.emptyError);
      const reqsAfterBlank = await page.evaluate(() => window.__CHAT_E2E__?.requests.length ?? 0);
      expect(reqsAfterBlank).toBe(0);

      // Enqueue controllable deferred response
      await page.evaluate(() => {
        window.__CHAT_E2E__?.enqueue({ mode: "deferred" });
      });

      // Selecting starter prompt fills draft and focuses textarea; Send stays explicit
      await page.getByRole("button", { name: copy.starterStatins }).click();
      await expect(textarea).toHaveValue(copy.starterStatins);
      await expect(textarea).toBeFocused();

      // Explicit Send
      await page.getByRole("button", { name: copy.sendLabel }).click();

      // Pending state locks textarea while Stop stays keyboard reachable
      await expect(textarea).toBeDisabled();
      const stopBtn = page.getByRole("button", { name: copy.stopLabel });
      await expect(stopBtn).toBeEnabled();

      // Emit progress & resolve cited answer
      await page.evaluate((loc) => {
        const resolver = window.__CHAT_E2E__?.pendingResolvers.shift();
        resolver?.emitProgress("searching cardiovascular literature");
        resolver?.resolve({
          answer:
            loc === "el"
              ? "Οι στατίνες μειώνουν την LDL-C και τον καρδιαγγειακό κίνδυνο."
              : "Statins lower LDL-C and reduce cardiovascular event risk.",
          outcome: "answered",
          stage: "synthesis",
          record_in_history: true,
          thought_duration_seconds: 12.4,
          sources: [
            {
              filename: "C:\\guidelines\\esc_cvd_prevention_2025.pdf",
              page: 14,
              snippet: "Statin therapy lowers major vascular events by ~20-25%.",
            },
          ],
          disclaimer: "Verified backend disclaimer line.",
        });
      }, locale);

      // Cited answer, thought timing, basename-only source, keyboard snippet disclosure, backend disclaimer
      await expect(page.getByText(copy.thought124)).toBeVisible();
      await expect(page.getByText(copy.sourcesHeading)).toBeVisible();
      await expect(page.getByText("esc_cvd_prevention_2025.pdf")).toBeVisible();
      await expect(page.getByText("Verified backend disclaimer line.")).toBeVisible();

      // Expand snippet via keyboard
      const sourceBtn = page.getByRole("button", {
        name: /esc_cvd_prevention_2025\.pdf/,
      });
      await sourceBtn.focus();
      await sourceBtn.press("Enter");
      await expect(
        page.getByText("Statin therapy lowers major vascular events by ~20-25%."),
      ).toBeVisible();
    });

    test("Path 2: timeout/warning maps to retryable notice and retries without double-counting", async ({
      page,
    }) => {
      await installControllableChatTransport(page);
      await page.goto(`/${locale}/chat`);

      await page.evaluate(() => {
        window.__CHAT_E2E__?.enqueue({ mode: "reject", errorMessage: "Request timeout" });
        window.__CHAT_E2E__?.enqueue({
          mode: "resolve",
          result: {
            answer: "Recovered evidence-based answer.",
            outcome: "answered",
            stage: "synthesis",
            record_in_history: true,
            thought_duration_seconds: 1.0,
            sources: [],
            disclaimer: "Recovered backend disclaimer.",
          },
        });
      });

      const textarea = page.getByRole("textbox", { name: copy.placeholder });
      await textarea.fill("Modifiable risk factors?");
      await page.getByRole("button", { name: copy.sendLabel }).click();

      // Retryable error notice shown; disclaimer NOT dropped on error
      const retryBtn = page.getByRole("button", { name: copy.retryLabel });
      await expect(retryBtn).toBeVisible();
      await expect(page.getByText(copy.defaultDisclaimer)).toBeVisible();

      // Retry once explicitly
      await retryBtn.click();
      await expect(page.getByText("Recovered evidence-based answer.")).toBeVisible();
      await expect(page.getByText(copy.thought10)).toBeVisible();

      // Original user message is NOT double-counted and failed turn is NOT in history
      await expect(page.getByText("Modifiable risk factors?")).toHaveCount(1);
      const requests = await page.evaluate(() => window.__CHAT_E2E__?.requests ?? []);
      expect(requests).toHaveLength(2);
      expect(requests[1]?.history).toEqual([]);
    });

    test("Path 3: stop clears busy state, ignores late result, excludes stopped turn from next history", async ({
      page,
    }) => {
      await installControllableChatTransport(page);
      await page.goto(`/${locale}/chat`);

      await page.evaluate(() => {
        window.__CHAT_E2E__?.enqueue({ mode: "deferred" });
        window.__CHAT_E2E__?.enqueue({
          mode: "resolve",
          result: {
            answer: "Fresh post-stop answer.",
            outcome: "answered",
            stage: "synthesis",
            record_in_history: true,
            thought_duration_seconds: 0.9,
            sources: [],
            disclaimer: "Post-stop disclaimer.",
          },
        });
      });

      const textarea = page.getByRole("textbox", { name: copy.placeholder });
      await textarea.fill("Slow stopped question");
      await page.getByRole("button", { name: copy.sendLabel }).click();

      // Stop while pending
      await page.getByRole("button", { name: copy.stopLabel }).click();
      await expect(page.getByText(copy.stoppedLabel)).toBeVisible();
      await expect(textarea).toBeEnabled();
      // Stop must not submit the (now empty) form and raise the empty-input error
      await expect(page.getByText(copy.emptyError)).toHaveCount(0);

      // Late resolution arrives after Stop — MUST be ignored
      await page.evaluate(() => {
        const resolver = window.__CHAT_E2E__?.pendingResolvers.shift();
        resolver?.resolve({
          answer: "STALE LATE RESPONSE MUST NOT RENDER",
          outcome: "answered",
          stage: "synthesis",
          record_in_history: true,
          thought_duration_seconds: 8.5,
          sources: [],
          disclaimer: "Stale disclaimer",
        });
      });

      await expect(page.getByText("STALE LATE RESPONSE MUST NOT RENDER")).toHaveCount(0);

      // Compose again; 0.9s hides timing header; outbound history excludes stopped turn
      await textarea.fill("Follow-up after stop");
      await page.getByRole("button", { name: copy.sendLabel }).click();
      await expect(page.getByText("Fresh post-stop answer.")).toBeVisible();
      await expect(page.getByText(copy.thought09)).toHaveCount(0);

      const requests = await page.evaluate(() => window.__CHAT_E2E__?.requests ?? []);
      expect(requests).toHaveLength(2);
      expect(requests[1]?.history).toEqual([]);
    });

    test("history projection: only accepted answer travels after accepted + refusal + greeting", async ({
      page,
    }) => {
      await installControllableChatTransport(page);
      await page.goto(`/${locale}/chat`);

      await page.evaluate(() => {
        window.__CHAT_E2E__?.enqueue({
          mode: "resolve",
          result: {
            answer: "Accepted answer body.",
            outcome: "answered",
            stage: "synthesis",
            record_in_history: true,
            thought_duration_seconds: 2.0,
            sources: [],
            disclaimer: "Disclaimer.",
          },
        });
        window.__CHAT_E2E__?.enqueue({
          mode: "resolve",
          result: {
            answer: "Safety refusal body.",
            outcome: "safety_rejected",
            stage: "input_safety",
            record_in_history: false,
            thought_duration_seconds: 0.5,
            sources: [{ filename: "/rogue/refusal_source.pdf", page: 1, snippet: "Hidden" }],
            disclaimer: "Disclaimer.",
          },
        });
        window.__CHAT_E2E__?.enqueue({
          mode: "resolve",
          result: {
            answer: "Greeting reply.",
            outcome: "answered",
            stage: "intent router",
            record_in_history: false,
            thought_duration_seconds: 12.4,
            sources: [{ filename: "/rogue/greeting_source.pdf", page: 1, snippet: "Hidden" }],
            disclaimer: "Disclaimer.",
          },
        });
        window.__CHAT_E2E__?.enqueue({
          mode: "resolve",
          result: {
            answer: "Final turn answer.",
            outcome: "answered",
            stage: "synthesis",
            record_in_history: true,
            thought_duration_seconds: 1.5,
            sources: [],
            disclaimer: "Disclaimer.",
          },
        });
      });

      const textarea = page.getByRole("textbox", { name: copy.placeholder });
      const sendBtn = page.getByRole("button", { name: copy.sendLabel });

      await textarea.fill("Accepted question");
      await sendBtn.click();
      await expect(page.getByText("Accepted answer body.")).toBeVisible();

      await textarea.fill("Refused question");
      await sendBtn.click();
      await expect(page.getByText("Safety refusal body.")).toBeVisible();
      await expect(page.getByText("refusal_source.pdf")).toHaveCount(0);

      await textarea.fill("Hello");
      await sendBtn.click();
      await expect(page.getByText("Greeting reply.")).toBeVisible();
      await expect(page.getByText("greeting_source.pdf")).toHaveCount(0);
      await expect(page.getByText(copy.thought124)).toHaveCount(0);

      await textarea.fill("Next question inspecting history");
      await sendBtn.click();
      await expect(page.getByText("Final turn answer.")).toBeVisible();

      const requests = await page.evaluate(() => window.__CHAT_E2E__?.requests ?? []);
      expect(requests).toHaveLength(4);
      expect(requests[3]?.history).toEqual([
        { user: "Accepted question", assistant: "Accepted answer body." },
      ]);
    });
  });
}
