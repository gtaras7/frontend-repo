"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { ChatBubble } from "@/components/ui/06-chat/ChatBubble";
import { ChatComposer } from "@/components/ui/06-chat/ChatComposer";
import { ThinkingPill } from "@/components/ui/06-chat/ThinkingPill";
import { colors, px, radius, spacing, typography } from "@/design-tokens/tokens";
import { useChatTurn } from "@/hooks/useChatTurn";
import type { ChatLocale } from "@/lib/api/chat-contract";
import { MOCK_PROGRESS_LABELS } from "@/lib/api/mock-chat";

import type { AssistantTurnLabels } from "./AssistantTurn";
import { AssistantTurn } from "./AssistantTurn";
import type { ChatStarterPrompt } from "./ChatEmptyState";
import { ChatEmptyState } from "./ChatEmptyState";

type KnownProgressStep = (typeof MOCK_PROGRESS_LABELS)[number];

const KNOWN_STEPS: ReadonlySet<string> = new Set<string>(MOCK_PROGRESS_LABELS);

function isKnownProgressStep(step: string): step is KnownProgressStep {
  return KNOWN_STEPS.has(step);
}

/**
 * Interactive RAG chat surface mounted inside `app/[locale]/(app)/chat/page.tsx`.
 * Preserves the app shell and header; owns composer focus, scrolling, and presentation
 * while delegating turn orchestration and in-memory session state to `useChatTurn`.
 */
export function ChatPanel() {
  const rawLocale = useLocale();
  const locale: ChatLocale = rawLocale === "el" ? "el" : "en";
  const t = useTranslations("chat");

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);

  const {
    turns,
    draft,
    isPending,
    validationError,
    disclaimer,
    setDraft,
    markEmptySubmit,
    submit,
    retry,
    stop,
  } = useChatTurn({
    locale,
    defaultDisclaimer: t("composer.defaultDisclaimer"),
  });

  useEffect(() => {
    if (turns.length > 0) {
      transcriptEndRef.current?.scrollIntoView({ block: "end" });
    }
  }, [turns.length, isPending]);

  const starterPrompts: readonly ChatStarterPrompt[] = [
    { id: "cvd", text: t("emptyState.prompts.cvd") },
    { id: "statins", text: t("emptyState.prompts.statins") },
    { id: "riskFactors", text: t("emptyState.prompts.riskFactors") },
    { id: "afib", text: t("emptyState.prompts.afib") },
  ];

  function translateStep(label: string): string {
    if (isKnownProgressStep(label)) {
      return t(`thinking.steps.${label}`);
    }
    return label;
  }

  const turnLabels: AssistantTurnLabels = {
    formatThoughtDuration: (seconds) => t("thought.duration", { seconds }),
    thoughtStepsHeading: t("thought.stepsHeading"),
    thoughtToggleLabel: t("thought.toggleLabel"),
    formatSourcesHeading: (count) => t("sources.heading", { count }),
    formatSourcePage: (page) => t("sources.page", { page }),
    formatSourceToggleLabel: (filename) => t("sources.toggleSnippet", { filename }),
    sourceSnippetLabel: t("sources.snippetLabel"),
    retryLabel: t("outcomes.retry"),
    outcomes: {
      insufficient_context: {
        badge: t("outcomes.insufficient_context.badge"),
        title: t("outcomes.insufficient_context.title"),
        fallbackBody: t("outcomes.insufficient_context.fallbackBody"),
      },
      out_of_scope: {
        badge: t("outcomes.out_of_scope.badge"),
        title: t("outcomes.out_of_scope.title"),
        fallbackBody: t("outcomes.out_of_scope.fallbackBody"),
      },
      safety_rejected: {
        badge: t("outcomes.safety_rejected.badge"),
        title: t("outcomes.safety_rejected.title"),
        fallbackBody: t("outcomes.safety_rejected.fallbackBody"),
      },
      system_warning: {
        badge: t("outcomes.system_warning.badge"),
        title: t("outcomes.system_warning.title"),
        fallbackBody: t("outcomes.system_warning.fallbackBody"),
      },
    },
  };

  function handleSelectPrompt(promptText: string) {
    setDraft(promptText);
    textareaRef.current?.focus();
  }

  function handleStop() {
    stop();
    queueMicrotask(() => {
      textareaRef.current?.focus();
    });
  }

  return (
    <div style={styles.root}>
      <section aria-label={t("transcript.label")} style={styles.scrollArea}>
        <div style={styles.column}>
          {turns.length === 0 ? (
            <div style={styles.emptyWrap}>
              <ChatEmptyState
                title={t("emptyState.title")}
                subtitle={t("emptyState.subtitle")}
                promptsLabel={t("emptyState.promptsLabel")}
                prompts={starterPrompts}
                onSelectPrompt={handleSelectPrompt}
                disabled={isPending}
              />
            </div>
          ) : (
            <div style={styles.transcript}>
              {turns.map((turn) => (
                <div key={turn.id} data-turn-id={turn.id} style={styles.turnGroup}>
                  <ChatBubble sender="user">{turn.userMessage}</ChatBubble>

                  {turn.status === "pending" ? (
                    <ThinkingPill
                      label={
                        turn.currentStepLabel !== null
                          ? translateStep(turn.currentStepLabel)
                          : t("thinking.generic")
                      }
                      typingAriaLabel={t("thinking.typingAriaLabel")}
                    />
                  ) : null}

                  {turn.status === "stopped" ? (
                    <p role="status" style={styles.stoppedNotice}>
                      {t("stopped.label")}
                    </p>
                  ) : null}

                  {turn.status === "completed" && turn.result !== undefined ? (
                    <AssistantTurn
                      result={turn.result}
                      observedSteps={turn.observedSteps.map(translateStep)}
                      labels={turnLabels}
                      onRetry={() => {
                        retry(turn.id);
                      }}
                      retryDisabled={isPending}
                    />
                  ) : null}
                </div>
              ))}
              <div ref={transcriptEndRef} />
            </div>
          )}
        </div>
      </section>

      <div style={styles.composerBar}>
        <div style={styles.column}>
          <ChatComposer
            value={draft}
            onValueChange={setDraft}
            onSubmit={(value) => {
              submit(value);
            }}
            onEmptySubmit={markEmptySubmit}
            placeholder={t("composer.placeholder")}
            disclaimer={disclaimer}
            sendLabel={t("composer.send")}
            isPending={isPending}
            onStop={handleStop}
            stopLabel={t("composer.stop")}
            stopAriaLabel={t("composer.stopAriaLabel")}
            errorMessage={validationError ? t("composer.emptyError") : null}
            textareaRef={textareaRef}
          />
        </div>
      </div>
    </div>
  );
}

const styles = {
  root: {
    display: "flex",
    flexDirection: "column",
    flex: "1 1 0",
    minHeight: 0,
    maxHeight: "calc(100dvh - 72px)",
    overflow: "hidden",
    backgroundColor: colors.surfacePage,
  },
  scrollArea: {
    flex: "1 1 0",
    minHeight: 0,
    overflowY: "auto",
    padding: `${px(spacing[6])} ${px(spacing[8])}`,
  },
  column: {
    width: "100%",
    maxWidth: 820,
    margin: "0 auto",
    display: "flex",
    flexDirection: "column",
  },
  emptyWrap: {
    paddingTop: px(spacing[8]),
  },
  transcript: {
    display: "flex",
    flexDirection: "column",
    gap: px(spacing[5]),
  },
  turnGroup: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: px(spacing[3]),
    width: "100%",
  },
  stoppedNotice: {
    margin: 0,
    padding: `${px(spacing[2])} ${px(spacing[3])}`,
    borderRadius: radius.md,
    backgroundColor: colors.grey100,
    color: colors.textSecondary,
    ...typography.textXs,
  },
  composerBar: {
    flexShrink: 0,
    borderTop: `1px solid ${colors.borderSubtle}`,
    backgroundColor: colors.surfacePage,
    padding: `${px(spacing[3])} ${px(spacing[8])} ${px(spacing[4])}`,
  },
} satisfies Record<string, React.CSSProperties>;
