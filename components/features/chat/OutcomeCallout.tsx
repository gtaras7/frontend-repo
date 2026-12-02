import { Info, Shield, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/01-actions/Button";
import type { CalloutTone } from "@/components/ui/03-feedback/Callout";
import { Callout } from "@/components/ui/03-feedback/Callout";
import { CHAT_BUBBLE_MAX_WIDTH } from "@/components/ui/06-chat/ChatBubble";
import { colors, px, spacing, typography } from "@/design-tokens/tokens";
import type { ChatOutcome } from "@/lib/api/chat-contract";

import { canRetryOutcome, getOutcomePresentation } from "./turn-presentation";

/**
 * Figma `Outcome Callout` (`843:400`) reusing `Callout` (`4:31`) and `Button` (`96:16`).
 * - `safety_fallback` and `error` share the retryable warning treatment while remaining
 *   distinct contract values.
 * - Retry appears ONLY on `safety_fallback` and `error`.
 * - `empty_input` is excluded by type; it belongs inline at the composer.
 */
export type CalloutOutcome = Exclude<ChatOutcome, "answered" | "empty_input">;

export interface OutcomeCalloutProps {
  outcome: CalloutOutcome;
  /** Non-color semantic label (e.g. "Insufficient evidence", "Out of scope"). i18n string. */
  badgeLabel: string;
  /** Localized notice heading. */
  title: string;
  /** Supporting message (backend response text or localized fallback). */
  body: string;
  /** Localized retry label. Rendered ONLY when `outcome` is retryable and `onRetry` is passed. */
  retryLabel?: string;
  onRetry?: () => void;
  retryDisabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

interface VariantVisual {
  readonly tone: CalloutTone;
  readonly icon: React.ReactNode;
  readonly badgeColor: string;
  readonly calloutStyle: React.CSSProperties;
}

const VARIANT_VISUALS: Record<
  "insufficient_context" | "out_of_scope" | "safety_rejected" | "system_warning",
  VariantVisual
> = {
  insufficient_context: {
    tone: "info",
    icon: <Info size={20} aria-hidden="true" style={{ color: colors.textSecondary }} />,
    badgeColor: colors.textSecondary,
    calloutStyle: {
      backgroundColor: colors.grey100,
      border: `1px solid ${colors.borderSubtle}`,
    },
  },
  out_of_scope: {
    tone: "warning",
    icon: <TriangleAlert size={20} aria-hidden="true" />,
    badgeColor: colors.primary,
    calloutStyle: {},
  },
  safety_rejected: {
    tone: "danger",
    icon: <Shield size={20} aria-hidden="true" />,
    badgeColor: colors.status.danger,
    calloutStyle: {
      border: `1px solid ${colors.status.danger}`,
    },
  },
  system_warning: {
    tone: "warning",
    icon: <TriangleAlert size={20} aria-hidden="true" />,
    badgeColor: colors.primary,
    calloutStyle: {
      border: `1px solid ${colors.status.warning}`,
    },
  },
};

export function OutcomeCallout({
  outcome,
  badgeLabel,
  title,
  body,
  retryLabel,
  onRetry,
  retryDisabled = false,
  className,
  style,
}: OutcomeCalloutProps) {
  const presentation = getOutcomePresentation(outcome);
  const variant = presentation.kind === "callout" ? presentation.variant : "system_warning";
  const visual = VARIANT_VISUALS[variant];
  const showRetry = canRetryOutcome(outcome) && onRetry !== undefined && retryLabel !== undefined;

  return (
    <div data-outcome={outcome} className={className} style={{ ...styles.wrapper, ...style }}>
      <Callout
        tone={visual.tone}
        icon={visual.icon}
        title={title}
        style={{ ...styles.callout, ...visual.calloutStyle }}
      >
        <span style={{ ...styles.badge, color: visual.badgeColor }}>{badgeLabel}</span>
        <span style={styles.body}>{body}</span>
        {showRetry ? (
          <span style={styles.actionRow}>
            <Button variant="outline" size="sm" disabled={retryDisabled} onClick={onRetry}>
              {retryLabel}
            </Button>
          </span>
        ) : null}
      </Callout>
    </div>
  );
}

const styles = {
  wrapper: {
    display: "flex",
    width: "100%",
    maxWidth: CHAT_BUBBLE_MAX_WIDTH,
  },
  callout: {
    width: "100%",
  },
  badge: {
    display: "block",
    textTransform: "uppercase",
    letterSpacing: "0.04em",
    marginBottom: px(spacing[1]),
    ...typography.captionXs,
  },
  body: {
    display: "block",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
  },
  actionRow: {
    display: "flex",
    marginTop: px(spacing[3]),
  },
} satisfies Record<string, React.CSSProperties>;
