import {
  colors,
  px,
  radius,
  shadowCss,
  shadows,
  spacing,
  typography,
} from "@/design-tokens/tokens";

/**
 * Shared layout for the Health dashboard, from Figma `540:3400` (US022 Body).
 * Off-scale values (28 / 36 / 22 / 14 / 7 / 3) are the literal Figma spacings and are
 * cited where used.
 *
 * Responsive behaviour uses container queries on `.cg-health` (the dashboard's own
 * width, not the viewport), so it adapts the same way beside a wide or narrow sidebar.
 * Properties that change per breakpoint live only in `HEALTH_LAYOUT_CSS`, never inline,
 * because inline styles would override the queries.
 */
export const healthClassNames = {
  root: "cg-health",
  body: "cg-health-body",
  metricRow: "cg-health-metrics",
  cardRow: "cg-health-cards",
} as const;

/** Container widths where the layout reflows. */
const METRICS_TWO_COLUMNS = 860; // below this, 4 vitals no longer fit at ~200px each
const METRICS_ONE_COLUMN = 440;
const CARDS_STACKED = 880; // BP trend (≥ 480) + Risk (≥ 360) + gap
const NARROW_GUTTER = 600;

export const HEALTH_LAYOUT_CSS = `
.cg-health { container: cg-health / inline-size; }
/* Body: pt 24, px 28, pb 36 (540:3400). */
.cg-health-body { padding: ${px(spacing[6])} ${px(28)} ${px(36)}; }
/* MetricRow: 4 equal cards (540:3407). */
.cg-health-metrics { grid-template-columns: repeat(4, minmax(0, 1fr)); }
/* Row: BP trend 560 + Risk 380 of 960 (540:3412). */
.cg-health-cards { grid-template-columns: minmax(0, 560fr) minmax(0, 380fr); }
@container cg-health (max-width: ${px(METRICS_TWO_COLUMNS)}) {
  .cg-health-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container cg-health (max-width: ${px(CARDS_STACKED)}) {
  .cg-health-cards { grid-template-columns: minmax(0, 1fr); }
}
@container cg-health (max-width: ${px(METRICS_ONE_COLUMN)}) {
  .cg-health-metrics { grid-template-columns: minmax(0, 1fr); }
}
@container cg-health (max-width: ${px(NARROW_GUTTER)}) {
  .cg-health-body { padding: ${px(spacing[4])} ${px(spacing[4])} ${px(spacing[6])}; }
}
`;

export const healthStyles = {
  // Body: gap 20 (540:3400). Padding lives in HEALTH_LAYOUT_CSS.
  body: {
    display: "flex",
    flexDirection: "column",
    gap: px(spacing[5]),
  },
  // MetricRow: 14px gap (540:3407). Columns live in HEALTH_LAYOUT_CSS.
  metricRow: {
    display: "grid",
    gap: px(14),
  },
  // Row: 20px gap (540:3412). Columns live in HEALTH_LAYOUT_CSS.
  cardRow: {
    display: "grid",
    gap: px(spacing[5]),
    alignItems: "stretch",
  },
  // Card/BP trend + Card/Risk: py 20, px 22, radius 14, subtle border, shadow sm (540:3413).
  card: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    padding: `${px(spacing[5])} ${px(22)}`,
    border: `1px solid ${colors.borderSubtle}`,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceCard,
    boxShadow: shadowCss(shadows.sm),
  },
  cardTitle: { margin: 0, ...typography.textMdSemibold, color: colors.textPrimary },
  muted: { margin: 0, ...typography.textXs, color: colors.textTertiary },
} satisfies Record<string, React.CSSProperties>;
