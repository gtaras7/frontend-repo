import { expect, test } from "@playwright/test";

import { parseSafeMarkdown, sanitizeMarkdownHref } from "../components/features/chat/safe-markdown";
import {
  canRetryOutcome,
  formatThoughtDuration,
  getOutcomePresentation,
  resolveDisclaimer,
  selectVisibleSources,
  shouldShowThoughtHeader,
  stripSourceBasename,
  validateComposerInput,
} from "../components/features/chat/turn-presentation";
import elMessages from "../i18n/el.json";
import enMessages from "../i18n/en.json";
import type { AnswerResult, ChatOutcome } from "../lib/api/chat-contract";
import { CHAT_OUTCOMES } from "../lib/api/chat-contract";

function makeResult(overrides: Partial<AnswerResult> = {}): AnswerResult {
  return {
    answer: "Statins reduce LDL-C and lower major cardiovascular event risk.",
    outcome: "answered",
    stage: "synthesis",
    record_in_history: true,
    thought_duration_seconds: 4.2,
    sources: [
      {
        filename: "/var/data/guidelines/esc_cvd_prevention_2025.pdf",
        page: 14,
        snippet: "Statin therapy reduces LDL-C levels across prevention cohorts.",
      },
    ],
    disclaimer: "Educational information only. Always consult your cardiologist.",
    ...overrides,
  };
}

function collectLeafKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  const keys: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      keys.push(...collectLeafKeys(value as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

test.describe("thought timing presentation rules", () => {
  test("hides timing at 0.9s and shows it at 1.0s on a non-router turn", () => {
    expect(shouldShowThoughtHeader({ stage: "synthesis", thought_duration_seconds: 0.9 })).toBe(
      false,
    );
    expect(shouldShowThoughtHeader({ stage: "synthesis", thought_duration_seconds: 1.0 })).toBe(
      true,
    );
    expect(formatThoughtDuration(1.0)).toBe("1.0");
  });

  test("formats 12.4s to one decimal place on a non-router turn", () => {
    expect(shouldShowThoughtHeader({ stage: "synthesis", thought_duration_seconds: 12.4 })).toBe(
      true,
    );
    expect(formatThoughtDuration(12.4)).toBe("12.4");
    expect(formatThoughtDuration(12.44)).toBe("12.4");
  });

  test("hides timing on intent router turns even at 12.4s", () => {
    expect(
      shouldShowThoughtHeader({ stage: "intent router", thought_duration_seconds: 12.4 }),
    ).toBe(false);
    expect(
      shouldShowThoughtHeader({ stage: "Intent Router", thought_duration_seconds: 12.4 }),
    ).toBe(false);
  });
});

test.describe("sources gating and basename stripping", () => {
  test("strips both forward-slash and backslash path prefixes", () => {
    expect(stripSourceBasename("/var/data/guidelines/esc_2025.pdf")).toBe("esc_2025.pdf");
    expect(stripSourceBasename("C:\\corpus\\cardiology\\aha_primary_2025.pdf")).toBe(
      "aha_primary_2025.pdf",
    );
    expect(
      stripSourceBasename(
        "nested/path\\european_society_of_cardiology_2025_long_guideline_name.pdf",
      ),
    ).toBe("european_society_of_cardiology_2025_long_guideline_name.pdf");
    expect(stripSourceBasename("plain_filename.pdf")).toBe("plain_filename.pdf");
  });

  test("returns empty list when sources are empty", () => {
    expect(selectVisibleSources(makeResult({ sources: [] }))).toEqual([]);
  });

  test("hides citations even when a malformed refusal or router fixture supplies them", () => {
    const rogueSources = [{ filename: "/tmp/should_never_render.pdf", page: 2, snippet: "Hidden" }];

    const nonAnswerOutcomes: readonly ChatOutcome[] = [
      "insufficient_context",
      "out_of_scope",
      "safety_rejected",
      "safety_fallback",
      "error",
      "empty_input",
    ];

    for (const outcome of nonAnswerOutcomes) {
      expect(selectVisibleSources(makeResult({ outcome, sources: rogueSources }))).toEqual([]);
    }

    expect(
      selectVisibleSources(
        makeResult({ outcome: "answered", stage: "intent router", sources: rogueSources }),
      ),
    ).toEqual([]);
  });

  test("exposes normalized basename sources for answered non-router turns", () => {
    const visible = selectVisibleSources(makeResult());
    expect(visible).toEqual([
      {
        basename: "esc_cvd_prevention_2025.pdf",
        page: 14,
        snippet: "Statin therapy reduces LDL-C levels across prevention cohorts.",
      },
    ]);
  });
});

test.describe("outcome presentation and retry rules", () => {
  test("maps all seven contract outcomes and restricts retry to safety_fallback and error", () => {
    const expected: Record<ChatOutcome, { kind: string; variant?: string; canRetry: boolean }> = {
      answered: { kind: "answer", canRetry: false },
      insufficient_context: {
        kind: "callout",
        variant: "insufficient_context",
        canRetry: false,
      },
      out_of_scope: { kind: "callout", variant: "out_of_scope", canRetry: false },
      safety_rejected: { kind: "callout", variant: "safety_rejected", canRetry: false },
      safety_fallback: { kind: "callout", variant: "system_warning", canRetry: true },
      error: { kind: "callout", variant: "system_warning", canRetry: true },
      empty_input: { kind: "inline_validation", canRetry: false },
    };

    for (const outcome of CHAT_OUTCOMES) {
      const presentation = getOutcomePresentation(outcome);
      expect(presentation).toEqual(expected[outcome]);
      expect(canRetryOutcome(outcome)).toBe(expected[outcome].canRetry);
    }
  });
});

test.describe("composer validation and disclaimer persistence", () => {
  test("rejects blank or whitespace-only input for inline correction", () => {
    expect(validateComposerInput("")).toEqual({ valid: false });
    expect(validateComposerInput("   \t\n  ")).toEqual({ valid: false });
    expect(validateComposerInput("  How do statins work?  ")).toEqual({
      valid: true,
      trimmed: "How do statins work?",
    });
  });

  test("retains default disclaimer before first turn and on empty error disclaimer", () => {
    const fallback = "Default localized clinical disclaimer.";
    expect(resolveDisclaimer(undefined, fallback)).toBe(fallback);
    expect(resolveDisclaimer(null, fallback)).toBe(fallback);
    expect(resolveDisclaimer("   ", fallback)).toBe(fallback);
    expect(resolveDisclaimer("Backend supplied disclaimer.", fallback)).toBe(
      "Backend supplied disclaimer.",
    );
  });
});

test.describe("safe markdown parser", () => {
  test("disables raw HTML by preserving tags as literal text tokens", () => {
    const blocks = parseSafeMarkdown(
      '<script>alert(1)</script> and <img src="x" onerror="alert(2)">',
    );
    expect(blocks).toEqual([
      {
        type: "paragraph",
        inlines: [
          {
            type: "text",
            text: '<script>alert(1)</script> and <img src="x" onerror="alert(2)">',
          },
        ],
      },
    ]);
  });

  test("allows only http/https link protocols and degrades unsafe protocols to plain text", () => {
    expect(sanitizeMarkdownHref("https://www.escardio.org/Guidelines")).toBe(
      "https://www.escardio.org/Guidelines",
    );
    expect(sanitizeMarkdownHref("http://example.org/info")).toBe("http://example.org/info");
    expect(sanitizeMarkdownHref("javascript:alert(1)")).toBeNull();
    expect(sanitizeMarkdownHref("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeMarkdownHref("file:///etc/passwd")).toBeNull();
    expect(sanitizeMarkdownHref("/local/path/doc.pdf")).toBeNull();

    const blocks = parseSafeMarkdown(
      "Read [ESC](https://www.escardio.org) and [bad](javascript:alert(1)).",
    );
    expect(blocks).toEqual([
      {
        type: "paragraph",
        inlines: [
          { type: "text", text: "Read " },
          { type: "link", label: "ESC", href: "https://www.escardio.org" },
          { type: "text", text: " and bad." },
        ],
      },
    ]);
  });

  test("parses headings, bullet lists, numbered lists, bold, italic, and inline code", () => {
    const md = [
      "### Key points",
      "",
      "- **LDL reduction:** Lowers LDL-C by *30–50%*.",
      "- Monitor `ALT` when indicated.",
      "",
      "1. Discuss targets with your cardiologist.",
    ].join("\n");

    const blocks = parseSafeMarkdown(md);
    expect(blocks).toHaveLength(3);
    expect(blocks[0]).toEqual({
      type: "heading",
      level: 3,
      inlines: [{ type: "text", text: "Key points" }],
    });
    expect(blocks[1]?.type).toBe("unordered-list");
    expect(blocks[2]?.type).toBe("ordered-list");
  });
});

test.describe("bilingual chat i18n keys", () => {
  test("en.json and el.json share identical chat key paths and exact English starters", () => {
    const enChat = (enMessages as Record<string, unknown>).chat as
      Record<string, unknown> | undefined;
    const elChat = (elMessages as Record<string, unknown>).chat as
      Record<string, unknown> | undefined;

    expect(enChat).toBeDefined();
    expect(elChat).toBeDefined();

    const enKeys = collectLeafKeys(enChat ?? {});
    const elKeys = collectLeafKeys(elChat ?? {});
    expect(enKeys.length).toBeGreaterThan(0);
    expect(elKeys).toEqual(enKeys);

    const starters = (enChat?.emptyState as { prompts?: Record<string, string> } | undefined)
      ?.prompts;
    expect(Object.values(starters ?? {})).toEqual([
      "What is cardiovascular disease and what conditions does it include?",
      "How do statins help reduce cardiovascular risk?",
      "What are common modifiable risk factors for heart disease?",
      "How is atrial fibrillation screened and diagnosed?",
    ]);
  });
});
