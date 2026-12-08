import { colors, px, spacing, typography } from "@/design-tokens/tokens";

/**
 * Figma `Chart Legend Item` (set `724:4793`): Series 1 / Series 2 / Target.
 * Keep the legend truthful — each item must match how its line is drawn in `LineChart`
 * (`primary` → Series 1, `comparison` → Series 2, `target` → Target).
 */
export type ChartLegendKind = "series1" | "series2" | "target";

export interface ChartLegendItemProps {
  kind: ChartLegendKind;
  /** i18n string, e.g. "Systolic". */
  label: string;
  className?: string;
  style?: React.CSSProperties;
}

const DOT_COLORS: Record<Exclude<ChartLegendKind, "target">, string> = {
  series1: colors.chart.series1,
  series2: colors.grey500,
};

export function ChartLegendItem({ kind, label, className, style }: ChartLegendItemProps) {
  return (
    <span className={className} style={{ ...styles.root, ...style }}>
      {kind === "target" ? (
        <span aria-hidden="true" style={styles.dash} />
      ) : (
        <span aria-hidden="true" style={{ ...styles.dot, backgroundColor: DOT_COLORS[kind] }} />
      )}
      <span>{label}</span>
    </span>
  );
}

const styles = {
  root: {
    display: "inline-flex",
    alignItems: "center",
    gap: px(spacing[1.5]),
    ...typography.textXs,
    color: colors.textSecondary,
    whiteSpace: "nowrap",
  },
  // 9×9 dot and 16×2 dash are the Figma legend glyph sizes (724:4794, 724:4802).
  dot: { width: 9, height: 9, borderRadius: "50%", flexShrink: 0 },
  dash: { width: 16, height: 2, backgroundColor: colors.chart.series2, flexShrink: 0 },
} satisfies Record<string, React.CSSProperties>;
