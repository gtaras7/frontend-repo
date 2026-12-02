"use client";

import { ChevronDown, ChevronRight, FileText } from "lucide-react";
import { useId, useState } from "react";

import { Badge } from "@/components/ui/03-feedback/Badge";
import { CHAT_BUBBLE_MAX_WIDTH } from "@/components/ui/06-chat/ChatBubble";
import { focusVisibleRule } from "@/components/ui/focus-visible";
import { colors, px, radius, spacing, typography } from "@/design-tokens/tokens";

import type { NormalizedChatSource } from "./turn-presentation";

/**
 * Figma `Source Row` (`842:362`) and `Sources List` (`842:429`).
 * - Shows basename only (caller passes normalized sources from `selectVisibleSources`).
 * - Never renders a filesystem path as a link.
 * - Renders nothing (no empty heading) when `sources` is empty.
 * - Snippet disclosure is keyboard-usable, never hover-only.
 */
export interface SourcesListProps {
  sources: readonly NormalizedChatSource[];
  /** Localized heading, e.g. "Sources (3)". */
  heading: string;
  /** Localized page badge formatter, e.g. `(page) => "p. " + page`. */
  formatPage: (page: number) => string;
  /** Localized accessible label for snippet toggle button. */
  formatToggleLabel: (filename: string) => string;
  /** Localized accessible label for expanded snippet excerpt. */
  snippetLabel: string;
  className?: string;
  style?: React.CSSProperties;
}

const SOURCES_FOCUS_CSS = focusVisibleRule(".cg-source-toggle:focus-visible");

export function SourcesList({
  sources,
  heading,
  formatPage,
  formatToggleLabel,
  snippetLabel,
  className,
  style,
}: SourcesListProps) {
  const [openIndices, setOpenIndices] = useState<Readonly<Record<number, boolean>>>({});
  const baseId = useId();

  if (sources.length === 0) {
    return null;
  }

  function toggleRow(index: number) {
    setOpenIndices((prev) => ({ ...prev, [index]: prev[index] !== true }));
  }

  return (
    <>
      <style href="cardioguard-sources-list" precedence="components">
        {SOURCES_FOCUS_CSS}
      </style>
      <section aria-label={heading} className={className} style={{ ...styles.root, ...style }}>
        <p style={styles.heading}>{heading}</p>
        <ol style={styles.list}>
          {sources.map((source, index) => {
            const isOpen = openIndices[index] === true;
            const hasSnippet = source.snippet.trim().length > 0;
            const excerptId = `${baseId}-excerpt-${String(index)}`;
            const indexLabel = `[${String(index + 1)}]`;

            const rowHeaderContent = (
              <>
                <Badge tone="neutral" style={styles.indexBadge}>
                  {indexLabel}
                </Badge>
                <FileText size={15} aria-hidden="true" style={styles.docIcon} />
                <span title={source.basename} style={styles.basename}>
                  {source.basename}
                </span>
                <span style={styles.pagePill}>{formatPage(source.page)}</span>
                {hasSnippet ? (
                  isOpen ? (
                    <ChevronDown size={15} aria-hidden="true" style={styles.chevron} />
                  ) : (
                    <ChevronRight size={15} aria-hidden="true" style={styles.chevron} />
                  )
                ) : null}
              </>
            );

            return (
              <li
                key={`${source.basename}-${String(source.page)}-${String(index)}`}
                style={styles.row}
              >
                {hasSnippet ? (
                  <button
                    type="button"
                    className="cg-source-toggle"
                    aria-expanded={isOpen}
                    aria-controls={excerptId}
                    aria-label={formatToggleLabel(source.basename)}
                    onClick={() => {
                      toggleRow(index);
                    }}
                    style={styles.headerButton}
                  >
                    {rowHeaderContent}
                  </button>
                ) : (
                  <div style={styles.headerStatic}>{rowHeaderContent}</div>
                )}

                {hasSnippet && isOpen ? (
                  <blockquote id={excerptId} aria-label={snippetLabel} style={styles.excerpt}>
                    {source.snippet}
                  </blockquote>
                ) : null}
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}

const styles = {
  root: {
    display: "flex",
    flexDirection: "column",
    gap: px(spacing[2]),
    width: "100%",
    maxWidth: CHAT_BUBBLE_MAX_WIDTH,
  },
  heading: {
    margin: 0,
    color: colors.textTertiary,
    textTransform: "uppercase",
    letterSpacing: "0.04em",
    ...typography.captionXs,
  },
  list: {
    margin: 0,
    padding: 0,
    listStyle: "none",
    display: "flex",
    flexDirection: "column",
    gap: px(spacing[2]),
  },
  row: {
    display: "flex",
    flexDirection: "column",
    gap: px(spacing[2]),
    padding: `${px(spacing[2])} ${px(spacing[3])} ${px(spacing[2])} ${px(spacing[2.5])}`,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceCard,
    border: `1px solid ${colors.borderSubtle}`,
    minWidth: 0,
  },
  headerButton: {
    display: "flex",
    alignItems: "center",
    gap: px(spacing[2]),
    width: "100%",
    minWidth: 0,
    padding: 0,
    border: "0",
    borderRadius: radius.sm,
    backgroundColor: "transparent",
    textAlign: "left",
    cursor: "pointer",
  },
  headerStatic: {
    display: "flex",
    alignItems: "center",
    gap: px(spacing[2]),
    width: "100%",
    minWidth: 0,
  },
  indexBadge: {
    flexShrink: 0,
  },
  docIcon: {
    color: colors.textSecondary,
    flexShrink: 0,
  },
  basename: {
    flex: "1 1 0",
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    color: colors.textPrimary,
    ...typography.textSmMedium,
  },
  pagePill: {
    display: "inline-flex",
    alignItems: "center",
    flexShrink: 0,
    padding: `${px(2)} ${px(spacing[2])}`,
    borderRadius: radius.full,
    backgroundColor: colors.grey100,
    color: colors.textSecondary,
    whiteSpace: "nowrap",
    ...typography.textXs,
  },
  chevron: {
    color: colors.textTertiary,
    flexShrink: 0,
  },
  excerpt: {
    margin: 0,
    padding: `${px(spacing[2])} ${px(spacing[3])}`,
    borderRadius: radius.sm,
    backgroundColor: colors.surfacePage,
    border: `1px solid ${colors.borderSubtle}`,
    color: colors.textSecondary,
    overflowWrap: "anywhere",
    ...typography.textXs,
  },
} satisfies Record<string, React.CSSProperties>;
