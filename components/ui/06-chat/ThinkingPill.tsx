import { Clock } from "lucide-react";

import { colors, px, radius, spacing, typography } from "@/design-tokens/tokens";

import { TypingIndicator } from "./TypingIndicator";

/**
 * Figma `ThinkingPill` (`842:274`).
 * Composes `TypingIndicator` (`77:320`) with a polite status label and a
 * `prefers-reduced-motion` static icon fallback. Never introduces a second spinner.
 */
export interface ThinkingPillProps {
  /** Visible generic ("Thinking…") or server-reported public step label. i18n string. */
  label: string;
  /** Accessible label passed to `TypingIndicator`. i18n string. */
  typingAriaLabel: string;
  className?: string;
  style?: React.CSSProperties;
}

const THINKING_MOTION_CSS = `
.cg-thinking-reduced { display: none; }
@media (prefers-reduced-motion: reduce) {
  .cg-thinking-dots { display: none !important; }
  .cg-thinking-reduced { display: inline-flex !important; }
}
`;

export function ThinkingPill({ label, typingAriaLabel, className, style }: ThinkingPillProps) {
  return (
    <>
      <style href="cardioguard-thinking-pill" precedence="components">
        {THINKING_MOTION_CSS}
      </style>
      <div
        role="status"
        aria-live="polite"
        className={className}
        style={{ ...styles.root, ...style }}
      >
        <span className="cg-thinking-dots" style={styles.dotsWrap}>
          <TypingIndicator label={typingAriaLabel} style={styles.typingOverride} />
        </span>
        <span className="cg-thinking-reduced" aria-hidden="true" style={styles.reducedIcon}>
          <Clock size={16} />
        </span>
        <span style={styles.label}>{label}</span>
      </div>
    </>
  );
}

const styles = {
  root: {
    display: "inline-flex",
    alignItems: "center",
    gap: px(spacing[2.5]),
    padding: `${px(spacing[2.5])} ${px(spacing[4])} ${px(spacing[2.5])} ${px(14)}`,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceCard,
    border: `1px solid ${colors.borderSubtle}`,
    maxWidth: "100%",
  },
  dotsWrap: {
    display: "inline-flex",
    alignItems: "center",
    flexShrink: 0,
  },
  typingOverride: {
    padding: `${px(spacing[1])} ${px(2)}`,
    backgroundColor: "transparent",
    borderRadius: 0,
  },
  reducedIcon: {
    alignItems: "center",
    justifyContent: "center",
    color: colors.textSecondary,
    flexShrink: 0,
  },
  label: {
    color: colors.textSecondary,
    ...typography.textSmMedium,
  },
} satisfies Record<string, React.CSSProperties>;
