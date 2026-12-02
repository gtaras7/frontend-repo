import { ChatBubble } from "@/components/ui/06-chat/ChatBubble";
import { ThoughtHeader } from "@/components/ui/06-chat/ThoughtHeader";
import { px, spacing } from "@/design-tokens/tokens";
import type { AnswerResult } from "@/lib/api/chat-contract";

import { MarkdownAnswer } from "./MarkdownAnswer";
import type { CalloutOutcome } from "./OutcomeCallout";
import { OutcomeCallout } from "./OutcomeCallout";
import { SourcesList } from "./SourcesList";
import {
  formatThoughtDuration,
  getOutcomePresentation,
  selectVisibleSources,
  shouldShowThoughtHeader,
} from "./turn-presentation";

/**
 * Figma `Assistant Turn Composition` (`843:406`).
 * Reuses `ChatBubble` (`211:755`) — no second bubble or duplicate row wrapper.
 * Composes optional `ThoughtHeader`, answer/outcome content, and optional `SourcesList`.
 * Legal disclaimer stays pinned in `ChatComposer`, never inside copied answer text.
 */
export interface AssistantTurnLabels {
  readonly formatThoughtDuration: (seconds: string) => string;
  readonly thoughtStepsHeading: string;
  readonly thoughtToggleLabel: string;
  readonly formatSourcesHeading: (count: number) => string;
  readonly formatSourcePage: (page: number) => string;
  readonly formatSourceToggleLabel: (filename: string) => string;
  readonly sourceSnippetLabel: string;
  readonly retryLabel: string;
  readonly outcomes: Record<
    "insufficient_context" | "out_of_scope" | "safety_rejected" | "system_warning",
    {
      readonly badge: string;
      readonly title: string;
      readonly fallbackBody: string;
    }
  >;
}

export interface AssistantTurnProps {
  result: AnswerResult;
  /** Observed public steps recorded during this turn only (never model reasoning). */
  observedSteps?: readonly string[];
  labels: AssistantTurnLabels;
  /** Invoked when user clicks Retry on a retryable outcome (`safety_fallback` / `error`). */
  onRetry?: () => void;
  retryDisabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

function isCalloutOutcome(outcome: AnswerResult["outcome"]): outcome is CalloutOutcome {
  return outcome !== "answered" && outcome !== "empty_input";
}

export function AssistantTurn({
  result,
  observedSteps = [],
  labels,
  onRetry,
  retryDisabled = false,
  className,
  style,
}: AssistantTurnProps) {
  const presentation = getOutcomePresentation(result.outcome);
  const showTiming = shouldShowThoughtHeader(result);
  const visibleSources = selectVisibleSources(result);

  if (presentation.kind === "inline_validation") {
    return null;
  }

  return (
    <div className={className} style={{ ...styles.root, ...style }}>
      {showTiming ? (
        <ThoughtHeader
          durationLabel={labels.formatThoughtDuration(
            formatThoughtDuration(result.thought_duration_seconds),
          )}
          steps={observedSteps}
          stepsHeading={labels.thoughtStepsHeading}
          toggleAriaLabel={labels.thoughtToggleLabel}
        />
      ) : null}

      {presentation.kind === "answer" ? (
        <ChatBubble sender="ai">
          <MarkdownAnswer content={result.answer} />
        </ChatBubble>
      ) : isCalloutOutcome(result.outcome) ? (
        <OutcomeCallout
          outcome={result.outcome}
          badgeLabel={labels.outcomes[presentation.variant].badge}
          title={labels.outcomes[presentation.variant].title}
          body={
            result.answer.trim().length > 0
              ? result.answer
              : labels.outcomes[presentation.variant].fallbackBody
          }
          retryLabel={presentation.canRetry ? labels.retryLabel : undefined}
          onRetry={presentation.canRetry ? onRetry : undefined}
          retryDisabled={retryDisabled}
        />
      ) : null}

      {visibleSources.length > 0 ? (
        <SourcesList
          sources={visibleSources}
          heading={labels.formatSourcesHeading(visibleSources.length)}
          formatPage={labels.formatSourcePage}
          formatToggleLabel={labels.formatSourceToggleLabel}
          snippetLabel={labels.sourceSnippetLabel}
        />
      ) : null}
    </div>
  );
}

const styles = {
  root: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: px(spacing[2.5]),
    width: "100%",
  },
} satisfies Record<string, React.CSSProperties>;
