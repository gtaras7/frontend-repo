"use client";

import { useFormatter, useTranslations } from "next-intl";

import { Badge, type BadgeTone, Button, RiskFactorTag, RiskGauge } from "@/components/ui";
import { colors, px, spacing, typography } from "@/design-tokens/tokens";
import type { HealthDashboard, RiskLevel } from "@/lib/api/health-contract";

import { healthStyles } from "./health-styles";

/** Risk level → health-signal tone (status colours are for health signals only). */
const LEVEL_TONE: Record<RiskLevel, BadgeTone> = {
  low: "success",
  lowModerate: "warning",
  moderate: "warning",
  high: "danger",
};

export function RiskCard({
  risk,
  onRecalculate,
  recalculating,
}: {
  risk: NonNullable<HealthDashboard["risk"]> | null;
  onRecalculate: () => void;
  recalculating: boolean;
}) {
  const t = useTranslations("health.risk");
  const format = useFormatter();

  return (
    <section aria-labelledby="health-risk-title" style={{ ...healthStyles.card, ...styles.card }}>
      <div style={styles.head}>
        <h2 id="health-risk-title" style={{ ...healthStyles.cardTitle, ...styles.title }}>
          {t("title")}
        </h2>
        {risk !== null && (
          <Badge tone={LEVEL_TONE[risk.level]} style={styles.levelBadge}>
            {t(`level.${risk.level}`)}
          </Badge>
        )}
      </div>

      {risk === null ? (
        <p style={styles.description}>{t("unavailable")}</p>
      ) : (
        <>
          <p style={styles.description}>{t("description")}</p>

          <h3 style={styles.factorsLabel}>{t("factorsLabel")}</h3>
          {risk.factors.length > 0 ? (
            <ul style={styles.tags}>
              {risk.factors.map((factor) => (
                <li key={factor} style={styles.tagItem}>
                  <RiskFactorTag>{t(`factors.${factor}`)}</RiskFactorTag>
                </li>
              ))}
            </ul>
          ) : (
            <p style={healthStyles.muted}>{t("noFactors")}</p>
          )}

          <div style={styles.foot}>
            <p style={{ ...healthStyles.muted, ...styles.footDate }}>
              {t("lastAssessed", {
                date: format.dateTime(new Date(risk.assessedAt), {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                }),
              })}
            </p>
            <Button
              variant="secondary"
              size="sm"
              loading={recalculating}
              loadingLabel={t("recalculate")}
              onClick={onRecalculate}
            >
              {t("recalculate")}
            </Button>
          </div>

          <RiskGauge
            caption={t("gaugeLabel")}
            value={risk.score}
            labels={[t("gaugeLabels.low"), t("gaugeLabels.moderate"), t("gaugeLabels.high")]}
            style={styles.gauge}
          />
        </>
      )}
    </section>
  );
}

const styles = {
  // Card/Risk: 12px gap (540:3430).
  card: { gap: px(spacing[3]) },
  // Title + level pill on one row (540:3431); the pill drops below the title when it
  // does not fit.
  head: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "flex-start",
    columnGap: px(spacing[2.5]),
    rowGap: px(spacing[2]),
  },
  title: { whiteSpace: "nowrap" },
  // Figma stretches the level pill across the header row (540:3433); sized to its text
  // instead, per UX review.
  levelBadge: { flex: "0 0 auto" },
  description: { margin: 0, ...typography.textSm, color: colors.textSecondary },
  factorsLabel: {
    margin: 0,
    ...typography.captionXs,
    textTransform: "uppercase",
    letterSpacing: "0.06em",
    color: colors.textTertiary,
  },
  // Tags wrap with a 7px column gap (540:3436). Figma has no row gap; 8px added so
  // wrapped rows do not touch.
  tags: {
    display: "flex",
    flexWrap: "wrap",
    columnGap: px(7),
    rowGap: px(spacing[2]),
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  tagItem: { display: "flex" },
  // "Last assessed" and Recalculate share a row (540:3446); the button moves below the
  // date when both do not fit.
  foot: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: px(spacing[3]),
    rowGap: px(spacing[2]),
  },
  footDate: { flex: "1 1 160px" },
  // RiskGauge spans the card width, keeping its own 20px inset (540:3450).
  gauge: { width: "100%" },
} satisfies Record<string, React.CSSProperties>;
