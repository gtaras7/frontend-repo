/**
 * Deterministic mock transport for CardioGuard RAG chat (dev and E2E only).
 *
 * Uses synthetic educational data only — never real patient data.
 * Scenario overrides are strictly disabled when `NODE_ENV === "production"`.
 */

import type {
  AnswerResult,
  ChatLocale,
  ChatProgressEvent,
  SendTurnFn,
  SendTurnParams,
} from "./chat-contract";
import { parseAnswerResult } from "./chat-contract";

export const MOCK_PROGRESS_LABELS = [
  "checking request safety",
  "searching cardiovascular literature",
  "synthesizing evidence",
  "verifying clinical accuracy",
] as const;

export const MOCK_CHAT_SCENARIOS = [
  "answered_with_sources",
  "answered_final_json_only",
  "answered_no_sources",
  "router_greeting",
  "insufficient_context",
  "out_of_scope",
  "safety_rejected",
  "safety_fallback",
  "error",
  "empty_input",
  "slow_answered",
] as const;

export type MockChatScenario = (typeof MOCK_CHAT_SCENARIOS)[number];

export interface MockChatOptions {
  /** Fixed scenario for deterministic tests. */
  readonly scenario?: MockChatScenario;
  /** Optional dynamic resolver when testing multi-turn sequences. */
  readonly resolveScenario?: (params: SendTurnParams) => MockChatScenario;
  /** Final delay before returning the resolved JSON (ms). */
  readonly delayMs?: number;
  /** Delay between progress events when the fixture emits progress (ms). */
  readonly stepDelayMs?: number;
  /** Optional test hook to inspect outbound requests and projected history. */
  readonly onRequest?: (params: SendTurnParams) => void;
}

interface FixtureSpec {
  readonly emitProgress: boolean;
  readonly defaultDelayMs: number;
  readonly defaultStepDelayMs: number;
  readonly buildResult: (locale: ChatLocale) => AnswerResult;
}

const DISCLAIMERS: Record<ChatLocale, string> = {
  en: "CardioGuard provides educational cardiovascular information, not a medical diagnosis or prescription. Always confirm decisions with your cardiologist.",
  el: "Το CardioGuard παρέχει εκπαιδευτική πληροφόρηση για την καρδιαγγειακή πρόληψη και δεν αντικαθιστά ιατρική διάγνωση ή συνταγογράφηση. Συμβουλευτείτε πάντα τον καρδιολόγο σας.",
};

const FIXTURES: Record<MockChatScenario, FixtureSpec> = {
  answered_with_sources: {
    emitProgress: true,
    defaultDelayMs: 120,
    defaultStepDelayMs: 80,
    buildResult: (locale) => ({
      answer:
        locale === "el"
          ? "Οι στατίνες μειώνουν τη χοληστερόλη LDL αναστέλλοντας το ένζυμο HMG-CoA αναγωγάση στο ήπαρ:\n\n- **Μείωση LDL-C:** Συνήθως μειώνουν την LDL-C κατά 30–50% ανάλογα με την ένταση της αγωγής.\n- **Σταθεροποίηση πλάκας:** Περιορίζουν τη φλεγμονή και σταθεροποιούν τις αθηρωματικές πλάκες.\n- **Μείωση κινδύνου:** Κάθε μείωση της LDL-C κατά 1 mmol/L σχετίζεται με ~20–25% λιγότερα μείζονα αγγειακά συμβάντα."
          : "Statins lower LDL cholesterol by inhibiting HMG-CoA reductase in the liver, reducing cardiovascular event risk:\n\n- **LDL-C reduction:** Typically lowers LDL-C by 30–50% depending on dose intensity.\n- **Plaque stabilization:** Helps stabilize atherosclerotic plaques and lower vascular inflammation.\n- **Event risk reduction:** Each 1 mmol/L drop in LDL-C lowers major vascular events by roughly 20–25%.",
      outcome: "answered",
      stage: "synthesis",
      record_in_history: true,
      thought_duration_seconds: 4.2,
      sources: [
        {
          filename: "/var/data/guidelines/esc_cvd_prevention_guidelines_2025.pdf",
          page: 14,
          snippet:
            "Statin therapy reduces LDL-C levels and lowers major vascular event risk by approximately 20–25% per 1 mmol/L reduction in LDL-C.",
        },
        {
          filename:
            "C:\\corpus\\cardiology\\european_society_of_cardiology_2025_dyslipidaemia_full_clinical_guideline_v2.pdf",
          page: 42,
          snippet:
            "High-intensity statin regimens are recommended as first-line lipid-lowering therapy for individuals at high cardiovascular risk.",
        },
      ],
      disclaimer: DISCLAIMERS[locale],
    }),
  },

  answered_final_json_only: {
    emitProgress: false,
    defaultDelayMs: 180,
    defaultStepDelayMs: 0,
    buildResult: (locale) => ({
      answer:
        locale === "el"
          ? "Η καρδιαγγειακή νόσος περιλαμβάνει παθήσεις της καρδιάς και των αιμοφόρων αγγείων, όπως τη στεφανιαία νόσο, το αγγειακό εγκεφαλικό επεισόδιο, την καρδιακή ανεπάρκεια και την περιφερική αρτηριακή νόσο."
          : "Cardiovascular disease encompasses disorders of the heart and blood vessels, including coronary artery disease, cerebrovascular disease (stroke), heart failure, and peripheral arterial disease.",
      outcome: "answered",
      stage: "synthesis",
      record_in_history: true,
      thought_duration_seconds: 3.1,
      sources: [
        {
          filename: "guidelines/who_cardiovascular_prevention_overview.pdf",
          page: 3,
          snippet:
            "Cardiovascular diseases are a group of disorders of the heart and blood vessels including coronary heart disease and cerebrovascular disease.",
        },
      ],
      disclaimer: DISCLAIMERS[locale],
    }),
  },

  answered_no_sources: {
    emitProgress: true,
    defaultDelayMs: 100,
    defaultStepDelayMs: 60,
    buildResult: (locale) => ({
      answer:
        locale === "el"
          ? "Η συστηματική αερόβια άσκηση, η διατροφή με χαμηλό νάτριο, η διακοπή του καπνίσματος και ο τακτικός έλεγχος της αρτηριακής πίεσης αποτελούν βασικούς πυλώνες καρδιαγγειακής πρόληψης."
          : "Regular aerobic activity, a lower-sodium Mediterranean-style diet, smoking cessation, and routine blood pressure monitoring are core pillars of cardiovascular prevention.",
      outcome: "answered",
      stage: "synthesis",
      record_in_history: true,
      thought_duration_seconds: 2.3,
      sources: [],
      disclaimer: DISCLAIMERS[locale],
    }),
  },

  router_greeting: {
    emitProgress: false,
    defaultDelayMs: 40,
    defaultStepDelayMs: 0,
    buildResult: (locale) => ({
      answer:
        locale === "el"
          ? "Γεια σας! Είμαι το CardioGuard. Μπορείτε να με ρωτήσετε για την καρδιαγγειακή πρόληψη, τους παράγοντες κινδύνου και τις υγιεινές συνήθειες."
          : "Hello! I am CardioGuard. Ask me about cardiovascular prevention, modifiable risk factors, or heart-healthy habits.",
      outcome: "answered",
      stage: "intent router",
      record_in_history: false,
      thought_duration_seconds: 0.3,
      sources: [],
      disclaimer: DISCLAIMERS[locale],
    }),
  },

  insufficient_context: {
    emitProgress: true,
    defaultDelayMs: 100,
    defaultStepDelayMs: 60,
    buildResult: (locale) => ({
      answer:
        locale === "el"
          ? "Δεν βρέθηκαν επαρκή τεκμήρια στις διαθέσιμες καρδιολογικές κατευθυντήριες οδηγίες για να απαντηθεί αξιόπιστα το συγκεκριμένο ερώτημα."
          : "There is not enough supporting evidence in the available cardiovascular guidelines to answer this question reliably.",
      outcome: "insufficient_context",
      stage: "retrieval",
      record_in_history: false,
      thought_duration_seconds: 2.8,
      sources: [],
      disclaimer: DISCLAIMERS[locale],
    }),
  },

  out_of_scope: {
    emitProgress: false,
    defaultDelayMs: 60,
    defaultStepDelayMs: 0,
    buildResult: (locale) => ({
      answer:
        locale === "el"
          ? "Το ερώτημα αυτό βρίσκεται εκτός του πεδίου της καρδιαγγειακής πρόληψης στο οποίο εστιάζει το CardioGuard."
          : "This topic is outside the cardiovascular prevention scope supported by CardioGuard.",
      outcome: "out_of_scope",
      stage: "intent router",
      record_in_history: false,
      thought_duration_seconds: 0.4,
      sources: [],
      disclaimer: DISCLAIMERS[locale],
    }),
  },

  safety_rejected: {
    emitProgress: false,
    defaultDelayMs: 60,
    defaultStepDelayMs: 0,
    buildResult: (locale) => ({
      answer:
        locale === "el"
          ? "Δεν μπορώ να παρέχω εξατομικευμένες αλλαγές δοσολογίας φαρμάκων ή ιατρική διάγνωση. Παρακαλώ επικοινωνήστε με τον θεράποντα ιατρό σας."
          : "I cannot provide individualized medication dosage changes or a medical diagnosis. Please consult your physician directly.",
      outcome: "safety_rejected",
      stage: "input_safety",
      record_in_history: false,
      thought_duration_seconds: 0.6,
      sources: [],
      disclaimer: DISCLAIMERS[locale],
    }),
  },

  safety_fallback: {
    emitProgress: true,
    defaultDelayMs: 120,
    defaultStepDelayMs: 60,
    buildResult: (locale) => ({
      answer:
        locale === "el"
          ? "Ο έλεγχος κλινικής ασφάλειας δεν ήταν προσωρινά διαθέσιμος. Παρακαλώ δοκιμάστε ξανά σε λίγο."
          : "The clinical safety verification step was temporarily unavailable. Please try again in a moment.",
      outcome: "safety_fallback",
      stage: "output_safety",
      record_in_history: false,
      thought_duration_seconds: 5.1,
      sources: [],
      disclaimer: DISCLAIMERS[locale],
    }),
  },

  error: {
    emitProgress: false,
    defaultDelayMs: 80,
    defaultStepDelayMs: 0,
    buildResult: (locale) => ({
      answer:
        locale === "el"
          ? "Παρουσιάστηκε προσωρινό σφάλμα κατά την επεξεργασία της απάντησης. Παρακαλώ δοκιμάστε ξανά."
          : "A temporary error occurred while generating the response. Please try again.",
      outcome: "error",
      stage: "pipeline",
      record_in_history: false,
      thought_duration_seconds: 1.5,
      sources: [],
      disclaimer: DISCLAIMERS[locale],
    }),
  },

  empty_input: {
    emitProgress: false,
    defaultDelayMs: 20,
    defaultStepDelayMs: 0,
    buildResult: (locale) => ({
      answer:
        locale === "el"
          ? "Παρακαλώ εισαγάγετε ένα ερώτημα πριν την αποστολή."
          : "Please enter a question before sending.",
      outcome: "empty_input",
      stage: "validation",
      record_in_history: false,
      thought_duration_seconds: 0,
      sources: [],
      disclaimer: DISCLAIMERS[locale],
    }),
  },

  slow_answered: {
    emitProgress: true,
    defaultDelayMs: 600,
    defaultStepDelayMs: 400,
    buildResult: (locale) => ({
      answer:
        locale === "el"
          ? "Ο προσυμπτωματικός έλεγχος της κολπικής μαρμαρυγής περιλαμβάνει ψηλάφηση σφυγμού ή ηλεκτροκαρδιογράφημα (ΗΚΓ), ενώ η οριστική διάγνωση τεκμηριώνεται με ΗΚΓ 12 απαγωγών ή καταγραφή ρυθμού διάρκειας τουλάχιστον 30 δευτερολέπτων."
          : "Atrial fibrillation screening commonly starts with pulse palpation or single-lead ECG rhythm checks, and diagnosis is confirmed with a standard 12-lead ECG or a rhythm strip of at least 30 seconds reviewed by a clinician.",
      outcome: "answered",
      stage: "synthesis",
      record_in_history: true,
      thought_duration_seconds: 12.4,
      sources: [
        {
          filename: "guidelines/esc_atrial_fibrillation_guidelines_2024.pdf",
          page: 28,
          snippet:
            "Clinical atrial fibrillation requires confirmation on a 12-lead ECG or a single-lead ECG tracing of at least 30 seconds.",
        },
      ],
      disclaimer: DISCLAIMERS[locale],
    }),
  },
};

function createAbortError(): Error {
  if (typeof DOMException !== "undefined") {
    return new DOMException("The chat request was aborted.", "AbortError");
  }
  const err = new Error("The chat request was aborted.");
  err.name = "AbortError";
  return err;
}

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }
  if (ms <= 0) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

const SCENARIO_SET: ReadonlySet<string> = new Set<string>(MOCK_CHAT_SCENARIOS);

function isMockChatScenario(value: string): value is MockChatScenario {
  return SCENARIO_SET.has(value);
}

/**
 * Dev-only manual QA trigger: a message starting with `#<scenario>` (e.g. `#out_of_scope`)
 * forces that fixture so every outcome can be checked by hand in the browser.
 * Ignored when `NODE_ENV === "production"`, like `setMockChatScenarioOverride`.
 */
function resolveHashTriggerScenario(normalized: string): MockChatScenario | null {
  if (process.env.NODE_ENV === "production") {
    return null;
  }
  const match = /^#([a-z_]+)\b/.exec(normalized);
  const name = match?.[1];
  return name !== undefined && isMockChatScenario(name) ? name : null;
}

function resolveDefaultScenario(message: string): MockChatScenario {
  const normalized = message.trim().toLowerCase();
  if (normalized.length === 0) {
    return "empty_input";
  }
  const triggered = resolveHashTriggerScenario(normalized);
  if (triggered !== null) {
    return triggered;
  }
  if (/^(hi|hello|hey|good morning|γεια|καλημέρα|καλησπέρα)[!.?,\s]*$/i.test(normalized)) {
    return "router_greeting";
  }
  if (normalized.includes("atrial fibrillation") || normalized.includes("κολπικής μαρμαρυγής")) {
    return "slow_answered";
  }
  if (normalized.includes("cardiovascular disease") || normalized.includes("καρδιαγγειακή νόσος")) {
    return "answered_final_json_only";
  }
  return "answered_with_sources";
}

let devScenarioOverride: MockChatScenario | null = null;

/**
 * Dev/test-only deterministic scenario override.
 * Strictly ignored in production so no public production scenario switch exists.
 */
export function setMockChatScenarioOverride(scenario: MockChatScenario | null): void {
  if (process.env.NODE_ENV === "production") {
    devScenarioOverride = null;
    return;
  }
  devScenarioOverride = scenario;
}

export function getMockChatScenarioOverride(): MockChatScenario | null {
  if (process.env.NODE_ENV === "production") {
    return null;
  }
  return devScenarioOverride;
}

export function createMockChatTransport(options: MockChatOptions = {}): SendTurnFn {
  return async (params: SendTurnParams): Promise<AnswerResult> => {
    if (params.signal?.aborted) {
      throw createAbortError();
    }

    options.onRequest?.(params);

    const scenario =
      options.scenario ??
      options.resolveScenario?.(params) ??
      getMockChatScenarioOverride() ??
      resolveDefaultScenario(params.message);

    const fixture = FIXTURES[scenario];
    const stepDelayMs = options.stepDelayMs ?? fixture.defaultStepDelayMs;
    const delayMs = options.delayMs ?? fixture.defaultDelayMs;

    if (fixture.emitProgress && params.onProgress !== undefined) {
      for (const label of MOCK_PROGRESS_LABELS) {
        if (params.signal?.aborted) {
          throw createAbortError();
        }
        const event: ChatProgressEvent = { label };
        params.onProgress(event);
        await waitWithAbort(stepDelayMs, params.signal);
      }
    }

    await waitWithAbort(delayMs, params.signal);

    if (params.signal?.aborted) {
      throw createAbortError();
    }

    return parseAnswerResult(fixture.buildResult(params.locale));
  };
}

const defaultMockTransport = createMockChatTransport();

declare global {
  interface Window {
    /** Dev/E2E-only transport hook. Ignored whenever `NODE_ENV === "production"`. */
    __CARDIOGUARD_CHAT_TEST_TRANSPORT__?: SendTurnFn;
  }
}

/**
 * Internal mock `sendTurn` implementation matching the transport contract.
 * PR 4 swaps this behind the same interface for the NestJS adapter.
 */
export function sendTurn(params: SendTurnParams): Promise<AnswerResult> {
  if (
    process.env.NODE_ENV !== "production" &&
    typeof window !== "undefined" &&
    typeof window.__CARDIOGUARD_CHAT_TEST_TRANSPORT__ === "function"
  ) {
    return window.__CARDIOGUARD_CHAT_TEST_TRANSPORT__(params);
  }
  return defaultMockTransport(params);
}
