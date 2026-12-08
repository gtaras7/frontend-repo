import type { LucideIcon } from "lucide-react";

import { colors, px, spacing, typography } from "@/design-tokens/tokens";

/**
 * Figma `Section Head` (instance `700:3474` on the Health dashboard): icon + section title
 * + optional muted meta line, e.g. "Today's vitals · Updated this morning".
 */
export interface SectionHeadProps {
  /** Lucide icon shown before the title (18px, decorative). */
  icon?: LucideIcon;
  /** i18n string. Rendered as a heading at `level`. */
  title: string;
  /** i18n string shown after the title in tertiary text. */
  meta?: string;
  /** Heading level for the title. Defaults to 2. */
  level?: 2 | 3;
  className?: string;
  style?: React.CSSProperties;
}

export function SectionHead({
  icon: Icon,
  title,
  meta,
  level = 2,
  className,
  style,
}: SectionHeadProps) {
  const Heading = level === 3 ? "h3" : "h2";
  return (
    <div className={className} style={{ ...styles.root, ...style }}>
      {Icon !== undefined && <Icon size={18} aria-hidden="true" style={styles.icon} />}
      <Heading style={styles.title}>{title}</Heading>
      {meta !== undefined && <p style={styles.meta}>{meta}</p>}
    </div>
  );
}

const styles = {
  // 9px gap is the Figma Section Head spacing (700:3474) — off the spacing scale.
  // The meta line drops below the title when both do not fit.
  root: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: px(9),
    rowGap: px(spacing[1]),
    width: "100%",
  },
  icon: { flexShrink: 0, color: colors.textPrimary },
  title: {
    margin: 0,
    whiteSpace: "nowrap",
    ...typography.textLgSemibold,
    color: colors.textPrimary,
  },
  meta: {
    margin: 0,
    flex: "1 1 160px",
    minWidth: 0,
    ...typography.textXs,
    color: colors.textTertiary,
  },
} satisfies Record<string, React.CSSProperties>;
