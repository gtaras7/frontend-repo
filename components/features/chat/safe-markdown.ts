/**
 * Zero-dependency safe Markdown parser for assistant answers.
 *
 * Security invariants:
 * - Raw HTML is strictly disabled (rendered as literal escaped React text).
 * - Links are restricted to `http:` and `https:` URLs only; unsafe schemes
 *   (`javascript:`, `data:`, `vbscript:`, `file:`, relative paths) degrade to
 *   plain text.
 */

export type MarkdownInline =
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "strong"; readonly text: string }
  | { readonly type: "em"; readonly text: string }
  | { readonly type: "code"; readonly text: string }
  | { readonly type: "link"; readonly label: string; readonly href: string };

export type MarkdownBlock =
  | {
      readonly type: "heading";
      readonly level: 1 | 2 | 3;
      readonly inlines: readonly MarkdownInline[];
    }
  | { readonly type: "paragraph"; readonly inlines: readonly MarkdownInline[] }
  | {
      readonly type: "unordered-list";
      readonly items: readonly (readonly MarkdownInline[])[];
    }
  | {
      readonly type: "ordered-list";
      readonly items: readonly (readonly MarkdownInline[])[];
    };

const SAFE_PROTOCOLS = new Set(["http:", "https:"]);

export function sanitizeMarkdownHref(rawHref: string): string | null {
  const trimmed = rawHref.trim();
  if (trimmed.length === 0) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (!SAFE_PROTOCOLS.has(parsed.protocol)) {
      return null;
    }
    return parsed.href.replace(/\/$/, "") === trimmed ? trimmed : parsed.href;
  } catch {
    return null;
  }
}

function pushText(tokens: MarkdownInline[], text: string) {
  if (text.length === 0) {
    return;
  }
  const previous = tokens[tokens.length - 1];
  if (previous?.type === "text") {
    tokens[tokens.length - 1] = { type: "text", text: previous.text + text };
    return;
  }
  tokens.push({ type: "text", text });
}

const INLINE_PATTERN =
  /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\((?:\([^()\s\n]*\)|[^()\s\n])+\))/g;

export function parseInlineMarkdown(line: string): readonly MarkdownInline[] {
  const tokens: MarkdownInline[] = [];
  let cursor = 0;

  for (const match of line.matchAll(INLINE_PATTERN)) {
    const index = match.index;
    const raw = match[0];

    if (index > cursor) {
      pushText(tokens, line.slice(cursor, index));
    }

    if (raw.startsWith("`") && raw.endsWith("`")) {
      tokens.push({ type: "code", text: raw.slice(1, -1) });
    } else if (raw.startsWith("**") && raw.endsWith("**")) {
      tokens.push({ type: "strong", text: raw.slice(2, -2) });
    } else if (raw.startsWith("*") && raw.endsWith("*")) {
      tokens.push({ type: "em", text: raw.slice(1, -1) });
    } else if (raw.startsWith("[")) {
      const divider = raw.indexOf("](");
      const label = raw.slice(1, divider);
      const rawHref = raw.slice(divider + 2, -1);
      const safeHref = sanitizeMarkdownHref(rawHref);
      if (safeHref !== null) {
        tokens.push({ type: "link", label, href: safeHref });
      } else {
        pushText(tokens, label);
      }
    } else {
      pushText(tokens, raw);
    }

    cursor = index + raw.length;
  }

  if (cursor < line.length) {
    pushText(tokens, line.slice(cursor));
  }

  return tokens;
}

const HEADING_RE = /^(#{1,3})\s+(.+)$/;
const UL_RE = /^[-*•]\s+(.+)$/;
const OL_RE = /^\d+\.\s+(.+)$/;

export function parseSafeMarkdown(input: string): readonly MarkdownBlock[] {
  const normalized = input.replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  const blocks: MarkdownBlock[] = [];

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i] ?? "";
    const trimmed = rawLine.trim();

    if (trimmed.length === 0) {
      i += 1;
      continue;
    }

    const headingMatch = HEADING_RE.exec(trimmed);
    if (headingMatch) {
      const hashes = headingMatch[1] ?? "#";
      const content = headingMatch[2] ?? "";
      const level: 1 | 2 | 3 = hashes.length === 1 ? 1 : hashes.length === 2 ? 2 : 3;
      blocks.push({ type: "heading", level, inlines: parseInlineMarkdown(content) });
      i += 1;
      continue;
    }

    if (UL_RE.test(trimmed)) {
      const items: (readonly MarkdownInline[])[] = [];
      while (i < lines.length) {
        const current = (lines[i] ?? "").trim();
        const match = UL_RE.exec(current);
        if (!match) break;
        items.push(parseInlineMarkdown(match[1] ?? ""));
        i += 1;
      }
      blocks.push({ type: "unordered-list", items });
      continue;
    }

    if (OL_RE.test(trimmed)) {
      const items: (readonly MarkdownInline[])[] = [];
      while (i < lines.length) {
        const current = (lines[i] ?? "").trim();
        const match = OL_RE.exec(current);
        if (!match) break;
        items.push(parseInlineMarkdown(match[1] ?? ""));
        i += 1;
      }
      blocks.push({ type: "ordered-list", items });
      continue;
    }

    const paragraphLines: string[] = [];
    while (i < lines.length) {
      const current = (lines[i] ?? "").trim();
      if (
        current.length === 0 ||
        HEADING_RE.test(current) ||
        UL_RE.test(current) ||
        OL_RE.test(current)
      ) {
        break;
      }
      paragraphLines.push(current);
      i += 1;
    }
    blocks.push({
      type: "paragraph",
      inlines: parseInlineMarkdown(paragraphLines.join("\n")),
    });
  }

  return blocks;
}
