"use client";

import { Check, ChevronDown, ChevronRight, Clock } from "lucide-react";
import { useId, useState } from "react";

import { focusVisibleRule } from "@/components/ui/focus-visible";
import { colors, px, radius, spacing, typography } from "@/design-tokens/tokens";

/**
 * Figma `ThoughtHeader` (`842:308`).
 * Completed timing header above non-router assistant answers.
 * Expanded detail lists observed public steps ONLY — never model reasoning.
 */
export interface ThoughtHeaderProps {
  /** Localized duration string, e.g. "Thought for 12.4s". */
  durationLabel: string;
  /** Observed public step labels only. Omit or pass empty array when none were observed. */
  steps?: readonly string[];
  /** Accessible name for the expanded observed-steps list. */
  stepsHeading?: string;
  /** Optional accessible label for the disclosure button. */
  toggleAriaLabel?: string;
  defaultExpanded?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

const THOUGHT_HEADER_CSS = focusVisibleRule(".cg-thought-toggle:focus-visible");

export function ThoughtHeader({
  durationLabel,
  steps = [],
  stepsHeading,
  toggleAriaLabel,
  defaultExpanded = false,
  className,
  style,
}: ThoughtHeaderProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const panelId = useId();
  const hasSteps = steps.length > 0;

  return (
    <>
      <style href="cardioguard-thought-header" precedence="components">
        {THOUGHT_HEADER_CSS}
      </style>
      <div className={className} style={{ ...styles.root, ...style }}>
        {hasSteps ? (
          <button
            type="button"
            className="cg-thought-toggle"
            aria-expanded={expanded}
            aria-controls={panelId}
            aria-label={toggleAriaLabel ? `${durationLabel} — ${toggleAriaLabel}` : undefined}
            onClick={() => {
              setExpanded((prev) => !prev);
            }}
            style={styles.trigger}
          >
            <Clock size={14} aria-hidden="true" style={styles.icon} />
            <span>{durationLabel}</span>
            {expanded ? (
              <ChevronDown size={14} aria-hidden="true" style={styles.chevron} />
            ) : (
              <ChevronRight size={14} aria-hidden="true" style={styles.chevron} />
            )}
          </button>
        ) : (
          <div style={styles.staticRow}>
            <Clock size={14} aria-hidden="true" style={styles.icon} />
            <span>{durationLabel}</span>
          </div>
        )}

        {hasSteps && expanded ? (
          <ul id={panelId} aria-label={stepsHeading} style={styles.panel}>
            {steps.map((step, index) => (
              <li key={`${String(index)}-${step}`} style={styles.stepRow}>
                <Check size={13} aria-hidden="true" style={styles.stepCheck} />
                <span>{step}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </>
  );
}

const styles = {
  root: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: px(spacing[2]),
    maxWidth: "100%",
  },
  trigger: {
    display: "inline-flex",
    alignItems: "center",
    gap: px(spacing[1.5]),
    padding: `${px(spacing[1])} ${px(spacing[2])} ${px(spacing[1])} ${px(spacing[1])}`,
    border: "0",
    borderRadius: radius.sm,
    backgroundColor: "transparent",
    color: colors.textSecondary,
    cursor: "pointer",
    ...typography.textSmMedium,
  },
  staticRow: {
    display: "inline-flex",
    alignItems: "center",
    gap: px(spacing[1.5]),
    padding: `${px(spacing[1])} ${px(spacing[1])}`,
    color: colors.textSecondary,
    ...typography.textSmMedium,
  },
  icon: {
    color: colors.textSecondary,
    flexShrink: 0,
  },
  chevron: {
    color: colors.textTertiary,
    flexShrink: 0,
  },
  panel: {
    margin: 0,
    listStyle: "none",
    display: "flex",
    flexDirection: "column",
    gap: px(spacing[1.5]),
    padding: `${px(spacing[2.5])} ${px(14)}`,
    borderRadius: radius.md,
    backgroundColor: colors.surfacePage,
    border: `1px solid ${colors.borderSubtle}`,
    minWidth: 240,
    maxWidth: "100%",
  },
  stepRow: {
    display: "flex",
    alignItems: "center",
    gap: px(spacing[2]),
    color: colors.textSecondary,
    ...typography.textXs,
  },
  stepCheck: {
    color: colors.status.success,
    flexShrink: 0,
  },
} satisfies Record<string, React.CSSProperties>;
