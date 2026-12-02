"use client";

import { focusVisibleRule } from "@/components/ui/focus-visible";
import { colors, opacity, px, radius, spacing, typography } from "@/design-tokens/tokens";

/**
 * Figma `Chat Empty State` (`843:353`) adapting `Chat Empty State Invite` (`671:3334`).
 * Renders a single prompt region with all four localized starter prompts and clean
 * Greek/English wrapping. Selecting a prompt fills the draft and focuses input; Send
 * remains explicit.
 */
export interface ChatStarterPrompt {
  readonly id: string;
  readonly text: string;
}

export interface ChatEmptyStateProps {
  /** Localized invite title. */
  title: string;
  /** Localized invite subtitle. */
  subtitle: string;
  /** Accessible group label for the starter prompts list. */
  promptsLabel: string;
  /** The four localized starter prompts. */
  prompts: readonly ChatStarterPrompt[];
  onSelectPrompt: (promptText: string) => void;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

const EMPTY_STATE_CSS = focusVisibleRule(".cg-starter-prompt:focus-visible");

export function ChatEmptyState({
  title,
  subtitle,
  promptsLabel,
  prompts,
  onSelectPrompt,
  disabled = false,
  className,
  style,
}: ChatEmptyStateProps) {
  return (
    <>
      <style href="cardioguard-chat-empty-state" precedence="components">
        {EMPTY_STATE_CSS}
      </style>
      <section className={className} style={{ ...styles.root, ...style }}>
        <div style={styles.invite}>
          <h2 style={styles.title}>{title}</h2>
          <p style={styles.subtitle}>{subtitle}</p>
        </div>

        <div role="group" aria-label={promptsLabel} style={styles.grid}>
          {prompts.map((prompt) => (
            <button
              key={prompt.id}
              type="button"
              className="cg-starter-prompt"
              disabled={disabled}
              onClick={() => {
                onSelectPrompt(prompt.text);
              }}
              style={{
                ...styles.promptButton,
                cursor: disabled ? "not-allowed" : "pointer",
                opacity: disabled ? opacity.disabled : 1,
              }}
            >
              {prompt.text}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

const styles = {
  root: {
    display: "flex",
    flexDirection: "column",
    gap: px(spacing[4]),
    width: "100%",
    maxWidth: 740,
  },
  invite: {
    display: "flex",
    flexDirection: "column",
    gap: px(spacing[1.5]),
  },
  title: {
    margin: 0,
    color: colors.textPrimary,
    ...typography.text16Semibold,
  },
  subtitle: {
    margin: 0,
    color: colors.textSecondary,
    ...typography.textXs,
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
    gap: px(spacing[2.5]),
    width: "100%",
  },
  promptButton: {
    display: "flex",
    alignItems: "center",
    textAlign: "left",
    padding: `${px(spacing[3])} ${px(spacing[4])}`,
    borderRadius: radius.lg,
    border: `1px solid ${colors.borderDefault}`,
    backgroundColor: colors.surfaceCard,
    color: colors.textPrimary,
    overflowWrap: "anywhere",
    ...typography.textSmMedium,
  },
} satisfies Record<string, React.CSSProperties>;
