"use client";

import { CircleAlert, Plus, Send } from "lucide-react";
import { useCallback, useId, useLayoutEffect, useRef } from "react";

import { focusVisibleRule } from "@/components/ui/focus-visible";
import {
  colors,
  opacity,
  px,
  radius,
  shadowCss,
  shadows,
  spacing,
  typography,
} from "@/design-tokens/tokens";

/**
 * Figma `RAG Chat Composer` (`842:250`) extending `Chat Composer` (`243:35`).
 * The disclaimer is a safety boundary and must render whenever the composer renders.
 * Stop remains keyboard-reachable while the input is locked during a pending turn.
 */
export interface ComposerSuggestion {
  id: string;
  label: React.ReactNode;
}

export interface ChatComposerProps {
  value: string;
  onValueChange: (value: string) => void;
  onSubmit: (value: string) => void;
  /** Placeholder, e.g. "Message CardioGuard…". i18n string. */
  placeholder: string;
  /** Mandatory safety line pinned below the input. i18n or backend string. */
  disclaimer: React.ReactNode;
  suggestions?: readonly ComposerSuggestion[];
  onSuggestionClick?: (id: string) => void;
  /**
   * When set with `attachLabel`, shows the attachment (plus) button.
   * Omit both until attach is wired at the call site.
   */
  onAttach?: () => void;
  /** Accessible name for the attachment (plus) button. i18n string. Required with `onAttach`. */
  attachLabel?: string;
  /** Accessible name for the send button. i18n string. */
  sendLabel: string;
  /** Locks input while a turn is in flight and exposes the separate Stop button. */
  isPending?: boolean;
  /** Handler invoked when the user activates Stop during a pending turn. */
  onStop?: () => void;
  /** Visible label for the Stop button. i18n string. */
  stopLabel?: string;
  /** Accessible name for the Stop button. Falls back to `stopLabel`. */
  stopAriaLabel?: string;
  /** Inline validation message shown below the input bar (`role="alert"`). */
  errorMessage?: string | null;
  /** Optional hook when submission is attempted with blank/whitespace-only input. */
  onEmptySubmit?: () => void;
  /** Ref forwarded to the textarea (e.g. to focus after selecting a starter prompt). */
  textareaRef?: React.Ref<HTMLTextAreaElement>;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * The textarea grows with its content up to this many lines, then scrolls inside itself.
 * Not specified in Figma `243:35` (single-line state only) — pending design confirmation.
 */
const MAX_VISIBLE_LINES = 6;
const TEXTAREA_LINE_HEIGHT = typography.textMd.fontSize * typography.textMd.lineHeight;
const TEXTAREA_MAX_HEIGHT = TEXTAREA_LINE_HEIGHT * MAX_VISIBLE_LINES;

const COMPOSER_FOCUS_CSS = [
  focusVisibleRule(".cg-composer-btn:focus-visible"),
  focusVisibleRule(".cg-composer-textarea:focus-visible"),
].join("\n");

export function ChatComposer({
  value,
  onValueChange,
  onSubmit,
  placeholder,
  disclaimer,
  suggestions = [],
  onSuggestionClick,
  onAttach,
  attachLabel,
  sendLabel,
  isPending = false,
  onStop,
  stopLabel,
  stopAriaLabel,
  errorMessage,
  onEmptySubmit,
  textareaRef,
  disabled = false,
  className,
  style,
}: ChatComposerProps) {
  const errorId = useId();
  const isLocked = disabled || isPending;
  const hasContent = value.trim().length > 0;
  const canSend = !isLocked && hasContent;
  const hasError = typeof errorMessage === "string" && errorMessage.trim().length > 0;
  const showAttach = onAttach !== undefined && attachLabel !== undefined;
  const showSuggestions = onSuggestionClick !== undefined && suggestions.length > 0;
  const showStop = isPending && onStop !== undefined && stopLabel !== undefined;

  const innerTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const setTextareaRef = useCallback(
    (node: HTMLTextAreaElement | null) => {
      innerTextareaRef.current = node;
      if (typeof textareaRef === "function") {
        textareaRef(node);
      } else if (textareaRef) {
        textareaRef.current = node;
      }
    },
    [textareaRef],
  );

  // Auto-grow: re-measure on every value change, including programmatic ones
  // (starter prompt fill, clear after send), and cap at TEXTAREA_MAX_HEIGHT.
  useLayoutEffect(() => {
    const textarea = innerTextareaRef.current;
    if (textarea === null) return;
    textarea.style.height = "auto";
    const contentHeight = textarea.scrollHeight;
    textarea.style.height = px(Math.min(contentHeight, TEXTAREA_MAX_HEIGHT));
    textarea.style.overflowY = contentHeight > TEXTAREA_MAX_HEIGHT ? "auto" : "hidden";
  }, [value]);

  function handleFormSubmit() {
    if (isLocked) return;
    if (!hasContent) {
      onEmptySubmit?.();
      return;
    }
    onSubmit(value);
  }

  return (
    <>
      <style href="cardioguard-chat-composer" precedence="components">
        {COMPOSER_FOCUS_CSS}
      </style>
      <form
        className={className}
        style={{ ...styles.root, ...style }}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          handleFormSubmit();
        }}
      >
        {showSuggestions && (
          <div style={styles.suggestions}>
            {suggestions.map((s) => (
              <button
                key={s.id}
                type="button"
                className="cg-composer-btn"
                onClick={() => {
                  onSuggestionClick(s.id);
                }}
                disabled={isLocked}
                style={{
                  ...styles.suggestion,
                  cursor: isLocked ? "not-allowed" : "pointer",
                  opacity: isLocked ? opacity.disabled : 1,
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}

        <div
          style={{
            ...styles.inputBar,
            backgroundColor: isPending ? colors.surfacePage : colors.surfaceCard,
            border: hasError
              ? `1.5px solid ${colors.status.danger}`
              : `1px solid ${colors.borderDefault}`,
          }}
        >
          {showAttach ? (
            <button
              type="button"
              className="cg-composer-btn"
              aria-label={attachLabel}
              disabled={isLocked}
              onClick={onAttach}
              style={{
                ...styles.attach,
                cursor: isLocked ? "not-allowed" : "pointer",
                opacity: isLocked ? opacity.disabled : 1,
              }}
            >
              <Plus size={20} aria-hidden="true" />
            </button>
          ) : null}

          <textarea
            ref={setTextareaRef}
            className="cg-composer-textarea"
            aria-label={placeholder}
            aria-invalid={hasError ? true : undefined}
            aria-describedby={hasError ? errorId : undefined}
            value={value}
            disabled={isLocked}
            rows={1}
            onChange={(event) => {
              onValueChange(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                handleFormSubmit();
              }
            }}
            placeholder={placeholder}
            style={{
              ...styles.textarea,
              color: isPending ? colors.textTertiary : colors.textPrimary,
              opacity: isPending ? 0.7 : 1,
            }}
          />

          {/* Distinct keys: React must replace the Stop node, not mutate it into the submit
              button mid-click — otherwise the browser submits the (empty) form on Stop. */}
          {showStop ? (
            <button
              key="stop"
              type="button"
              className="cg-composer-btn"
              aria-label={stopAriaLabel ?? stopLabel}
              onClick={onStop}
              style={styles.stop}
            >
              <span aria-hidden="true" style={styles.stopSquare} />
              <span>{stopLabel}</span>
            </button>
          ) : (
            <button
              key="send"
              type="submit"
              className="cg-composer-btn"
              aria-label={sendLabel}
              disabled={isLocked || (!hasContent && onEmptySubmit === undefined)}
              style={{
                ...styles.send,
                backgroundColor: canSend ? colors.primary : colors.grey200,
                color: canSend ? colors.baseWhite : colors.grey400,
                cursor:
                  canSend || (!isLocked && onEmptySubmit !== undefined) ? "pointer" : "not-allowed",
              }}
            >
              <Send size={18} aria-hidden="true" />
            </button>
          )}
        </div>

        {hasError ? (
          <p id={errorId} role="alert" aria-live="polite" style={styles.errorRow}>
            <CircleAlert size={14} aria-hidden="true" style={styles.errorIcon} />
            <span>{errorMessage}</span>
          </p>
        ) : null}

        <p style={styles.disclaimer}>{disclaimer}</p>
      </form>
    </>
  );
}

const styles = {
  root: {
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    justifyContent: "flex-end",
    gap: px(spacing[2]),
    width: "100%",
  },
  suggestions: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "flex-start",
    gap: px(spacing[2]),
    width: "100%",
  },
  suggestion: {
    display: "inline-flex",
    alignItems: "flex-start",
    padding: `${px(spacing[1.5])} ${px(13)}`,
    border: `1px solid ${colors.primary}`,
    borderRadius: radius.full,
    backgroundColor: colors.primaryLight,
    color: colors.primary,
    ...typography.textSmMedium,
  },
  attach: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: px(spacing[2.5]),
    flexShrink: 0,
    border: "0",
    borderRadius: radius.md,
    backgroundColor: colors.grey100,
    color: colors.textSecondary,
  },
  send: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: px(spacing[2.5]),
    flexShrink: 0,
    border: "0",
    borderRadius: radius.md,
  },
  stop: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: px(spacing[1.5]),
    padding: `${px(spacing[2])} ${px(14)} ${px(spacing[2])} ${px(spacing[3])}`,
    flexShrink: 0,
    border: "0",
    borderRadius: radius.md,
    backgroundColor: colors.neutralDark,
    color: colors.baseWhite,
    cursor: "pointer",
    ...typography.textSmSemibold,
  },
  stopSquare: {
    display: "inline-block",
    width: 10,
    height: 10,
    borderRadius: 2,
    backgroundColor: colors.baseWhite,
  },
  inputBar: {
    display: "flex",
    alignItems: "center",
    gap: px(spacing[2.5]),
    width: "100%",
    padding: `${px(spacing[2])} ${px(spacing[2])} ${px(spacing[2])} ${px(14)}`,
    borderRadius: radius.lg,
    boxShadow: shadowCss(shadows.sm),
  },
  textarea: {
    flex: "1 0 0",
    minWidth: 0,
    resize: "none",
    border: "0",
    backgroundColor: "transparent",
    padding: 0,
    maxHeight: px(TEXTAREA_MAX_HEIGHT),
    ...typography.textMd,
  },
  errorRow: {
    margin: 0,
    paddingLeft: px(spacing[1]),
    display: "flex",
    alignItems: "center",
    gap: px(spacing[1.5]),
    color: colors.status.danger,
    ...typography.textXs,
  },
  errorIcon: {
    flexShrink: 0,
  },
  disclaimer: {
    margin: 0,
    alignSelf: "flex-start",
    ...typography.textXs,
    color: colors.textTertiary,
  },
} satisfies Record<string, React.CSSProperties>;
