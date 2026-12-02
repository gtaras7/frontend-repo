import { Fragment } from "react";

import { focusVisibleRule } from "@/components/ui/focus-visible";
import { colors, px, radius, spacing, typography } from "@/design-tokens/tokens";

import type { MarkdownBlock, MarkdownInline } from "./safe-markdown";
import { parseSafeMarkdown } from "./safe-markdown";

/**
 * Renders assistant answer markdown safely:
 * - Raw HTML is disabled (plain React text children only, never `dangerouslySetInnerHTML`).
 * - Links are restricted to validated `http:` / `https:` URLs by `parseSafeMarkdown`.
 */
export interface MarkdownAnswerProps {
  content: string;
  className?: string;
  style?: React.CSSProperties;
}

const MARKDOWN_LINK_CSS = focusVisibleRule(".cg-md-link:focus-visible");

function renderInlines(inlines: readonly MarkdownInline[], keyPrefix: string) {
  return inlines.map((token, idx) => {
    const key = `${keyPrefix}-${String(idx)}`;
    switch (token.type) {
      case "text":
        return <Fragment key={key}>{token.text}</Fragment>;
      case "strong":
        return (
          <strong key={key} style={styles.strong}>
            {token.text}
          </strong>
        );
      case "em":
        return <em key={key}>{token.text}</em>;
      case "code":
        return (
          <code key={key} style={styles.code}>
            {token.text}
          </code>
        );
      case "link":
        return (
          <a
            key={key}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
            className="cg-md-link"
            style={styles.link}
          >
            {token.label}
          </a>
        );
    }
  });
}

function renderBlock(block: MarkdownBlock, index: number) {
  const key = `block-${String(index)}`;
  switch (block.type) {
    case "heading": {
      const headingStyle =
        block.level === 1 ? styles.h1 : block.level === 2 ? styles.h2 : styles.h3;
      return (
        <p key={key} role="heading" aria-level={block.level + 2} style={headingStyle}>
          {renderInlines(block.inlines, key)}
        </p>
      );
    }
    case "paragraph":
      return (
        <p key={key} style={styles.paragraph}>
          {renderInlines(block.inlines, key)}
        </p>
      );
    case "unordered-list":
      return (
        <ul key={key} style={styles.list}>
          {block.items.map((item, itemIdx) => (
            <li key={`${key}-li-${String(itemIdx)}`} style={styles.listItem}>
              {renderInlines(item, `${key}-li-${String(itemIdx)}`)}
            </li>
          ))}
        </ul>
      );
    case "ordered-list":
      return (
        <ol key={key} style={styles.list}>
          {block.items.map((item, itemIdx) => (
            <li key={`${key}-li-${String(itemIdx)}`} style={styles.listItem}>
              {renderInlines(item, `${key}-li-${String(itemIdx)}`)}
            </li>
          ))}
        </ol>
      );
  }
}

export function MarkdownAnswer({ content, className, style }: MarkdownAnswerProps) {
  const blocks = parseSafeMarkdown(content);

  return (
    <>
      <style href="cardioguard-markdown-answer" precedence="components">
        {MARKDOWN_LINK_CSS}
      </style>
      <div className={className} style={{ ...styles.root, ...style }}>
        {blocks.map((block, index) => renderBlock(block, index))}
      </div>
    </>
  );
}

const styles = {
  root: {
    display: "flex",
    flexDirection: "column",
    gap: px(spacing[2.5]),
    color: colors.textPrimary,
    ...typography.text14,
  },
  h1: {
    margin: 0,
    color: colors.textPrimary,
    ...typography.text16Semibold,
  },
  h2: {
    margin: 0,
    color: colors.textPrimary,
    ...typography.textMdSemibold,
  },
  h3: {
    margin: 0,
    color: colors.textPrimary,
    ...typography.text14Semibold,
  },
  paragraph: {
    margin: 0,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
  },
  list: {
    margin: 0,
    paddingLeft: px(spacing[5]),
    display: "flex",
    flexDirection: "column",
    gap: px(spacing[1.5]),
  },
  listItem: {
    overflowWrap: "anywhere",
  },
  strong: {
    fontWeight: 600,
    color: colors.textPrimary,
  },
  code: {
    padding: `${px(1)} ${px(spacing[1])}`,
    borderRadius: radius.xs,
    backgroundColor: colors.grey100,
    color: colors.textPrimary,
    ...typography.textXs,
  },
  link: {
    color: colors.primary,
    textDecoration: "underline",
    textUnderlineOffset: px(2),
    borderRadius: radius.xs,
  },
} satisfies Record<string, React.CSSProperties>;
