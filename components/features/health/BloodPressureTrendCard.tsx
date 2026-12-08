"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import {
  ChartLegendItem,
  LineChart,
  type LineChartSeries,
  SegmentedControl,
} from "@/components/ui";
import { px, spacing } from "@/design-tokens/tokens";
import type { BloodPressureTrend, HealthDashboard } from "@/lib/api/health-contract";

import { healthStyles } from "./health-styles";

type TrendRange = "days7" | "days30";

/** Y-axis ticks from the Figma chart (199:41–47). */
const BP_TICKS = [60, 90, 120, 150] as const;

/** 30-day view labels every 7th day so the axis stays readable. */
const MONTH_LABEL_EVERY = 7;

function firstAndLast(values: readonly (number | null)[]) {
  const finite = values.filter((v): v is number => v !== null);
  return { first: finite[0], last: finite[finite.length - 1] };
}

export function BloodPressureTrendCard({
  trend,
}: {
  trend: HealthDashboard["bloodPressureTrend"];
}) {
  const t = useTranslations("health.bpTrend");
  const format = useFormatter();
  const [range, setRange] = useState<TrendRange>("days7");

  const active: BloodPressureTrend = range === "days7" ? trend.last7Days : trend.last30Days;
  const labelFor = (date: string, i: number) => {
    const day = new Date(`${date}T12:00:00`);
    if (range === "days7") return format.dateTime(day, { weekday: "short" });
    return i % MONTH_LABEL_EVERY === 0
      ? format.dateTime(day, { day: "numeric", month: "short" })
      : "";
  };

  const series: LineChartSeries[] = [
    {
      name: t("legend.systolic"),
      kind: "primary",
      points: active.days.map((d, i) => ({
        label: labelFor(d.date, i),
        value: d.systolic ?? Number.NaN,
      })),
    },
    {
      name: t("legend.diastolic"),
      kind: "comparison",
      points: active.days.map((d, i) => ({
        label: labelFor(d.date, i),
        value: d.diastolic ?? Number.NaN,
      })),
    },
  ];

  const systolic = firstAndLast(active.days.map((d) => d.systolic));
  const diastolic = firstAndLast(active.days.map((d) => d.diastolic));
  const summary =
    systolic.first !== undefined &&
    systolic.last !== undefined &&
    diastolic.first !== undefined &&
    diastolic.last !== undefined
      ? t("summary", {
          range: t(`range.${range}`),
          firstSystolic: systolic.first,
          lastSystolic: systolic.last,
          firstDiastolic: diastolic.first,
          lastDiastolic: diastolic.last,
          target: trend.targetSystolic,
        })
      : null;
  const hasReadings = summary !== null;

  return (
    <section
      aria-labelledby="health-bp-trend-title"
      style={{ ...healthStyles.card, ...styles.card }}
    >
      <div style={styles.head}>
        <div style={styles.titleCol}>
          <h2 id="health-bp-trend-title" style={healthStyles.cardTitle}>
            {t("title")}
          </h2>
          <p style={healthStyles.muted}>
            {t(`subtitle.${range}`)} {hasReadings ? t(`direction.${active.direction}`) : null}
          </p>
        </div>
        <SegmentedControl<TrendRange>
          label={t("rangeLabel")}
          value={range}
          onValueChange={setRange}
          options={[
            { value: "days7", label: t("range.days7") },
            { value: "days30", label: t("range.days30") },
          ]}
          style={styles.toggle}
        />
      </div>

      {summary !== null ? (
        <>
          <div style={styles.legend}>
            <ChartLegendItem kind="series1" label={t("legend.systolic")} />
            <ChartLegendItem kind="series2" label={t("legend.diastolic")} />
            <ChartLegendItem
              kind="target"
              label={t("legend.target", { target: trend.targetSystolic })}
            />
          </div>
          <LineChart
            series={series}
            ticks={BP_TICKS}
            target={trend.targetSystolic}
            height={177}
            accessibleSummary={summary}
          />
        </>
      ) : (
        <p style={healthStyles.muted}>{t("empty")}</p>
      )}
    </section>
  );
}

const styles = {
  // Card/BP trend: 10px gap (540:3413); chart height 177 (540:3429).
  card: { gap: px(spacing[2.5]) },
  // Title column and toggle sit side by side (540:3414) and wrap onto their own rows,
  // toggle full width, when the card is too narrow for both.
  head: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "flex-start",
    columnGap: px(spacing[3]),
    rowGap: px(spacing[3]),
  },
  // TitleCol: 3px gap between title and subtitle (540:3415). 208 of 516 in Figma.
  titleCol: {
    display: "flex",
    flexDirection: "column",
    gap: px(3),
    flex: "1 1 200px",
    minWidth: 0,
  },
  // SegmentedControl: 296 of 516 in Figma (540:3418).
  toggle: { flex: "1 1 280px", minWidth: 0 },
  // Legend: 18px between items (540:3419).
  legend: { display: "flex", flexWrap: "wrap", gap: px(18) },
} satisfies Record<string, React.CSSProperties>;
