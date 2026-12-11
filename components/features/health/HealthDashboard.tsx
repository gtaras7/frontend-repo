"use client";

import { HeartPulse } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import {
  AiInsightPanel,
  Button,
  Callout,
  EmptyState,
  MetricCard,
  SectionHead,
  Skeleton,
  Toast,
} from "@/components/ui";
import { px, spacing } from "@/design-tokens/tokens";
import type {
  BloodPressureCorrection,
  HealthDashboard as HealthDashboardData,
} from "@/lib/api/health-contract";

import { BloodPressureTrendCard } from "./BloodPressureTrendCard";
import { type CorrectableReading, CorrectReadingDialog } from "./CorrectReadingDialog";
import { HEALTH_LAYOUT_CSS, healthClassNames, healthStyles } from "./health-styles";
import { RiskCard } from "./RiskCard";
import { useHealthDashboard } from "./useHealthDashboard";

/**
 * Health dashboard body — Figma `540:3383` (US022 AI Insights).
 * Mounted in `app/[locale]/(app)/dashboard/page.tsx` under `HealthQueryProvider`.
 */
export function HealthDashboard() {
  const t = useTranslations("health");
  const query = useHealthDashboard();

  if (query.isPending) {
    return (
      <HealthBody>
        <Skeleton label={t("loading")} />
      </HealthBody>
    );
  }

  if (query.isError) {
    return (
      <HealthBody>
        <div aria-live="polite" style={styles.errorStack}>
          <Callout tone="danger" title={t("error.title")}>
            {t("error.body")}
          </Callout>
          <Button
            variant="secondary"
            size="sm"
            loading={query.isFetching}
            loadingLabel={t("error.retry")}
            onClick={() => {
              void query.refetch();
            }}
            style={styles.retry}
          >
            {t("error.retry")}
          </Button>
        </div>
      </HealthBody>
    );
  }

  const data = query.data;
  if (data.vitals === null) {
    return (
      <HealthBody>
        <EmptyState icon={HeartPulse} title={t("empty.title")}>
          {t("empty.body")}
        </EmptyState>
      </HealthBody>
    );
  }

  return (
    <DashboardContent
      data={data}
      vitals={data.vitals}
      recalculating={query.isRefetching}
      onRecalculate={() => {
        void query.refetch();
      }}
    />
  );
}

function dayPeriod(iso: string): "morning" | "afternoon" | "evening" | "other" {
  const date = new Date(iso);
  if (date.toDateString() !== new Date().toDateString()) return "other";
  const hour = date.getHours();
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

function DashboardContent({
  data,
  vitals,
  recalculating,
  onRecalculate,
}: {
  data: HealthDashboardData;
  vitals: NonNullable<HealthDashboardData["vitals"]>;
  recalculating: boolean;
  onRecalculate: () => void;
}) {
  const t = useTranslations("health");
  const format = useFormatter();
  const { bloodPressure, restingHeartRate, ldl, steps } = vitals;

  const bpChange = bloodPressure.changeVsLastWeek;
  const ldlChange = ldl.changeThisMonth;

  // Dialog + toast live here, not in the callout: a correction can remove the callout.
  const [correcting, setCorrecting] = useState<CorrectableReading | null>(null);
  const [corrected, setCorrected] = useState<BloodPressureCorrection | null>(null);

  useEffect(() => {
    if (corrected === null) return;
    const timer = setTimeout(() => {
      setCorrected(null);
    }, TOAST_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [corrected]);

  const attention = data.attention;

  return (
    <HealthBody>
      {attention !== null && (
        <Callout
          tone="warning"
          title={t("attention.title")}
          action={
            <Button
              variant="outline"
              size="sm"
              aria-haspopup="dialog"
              onClick={() => {
                setCorrecting(attention);
              }}
            >
              {t("correction.trigger")}
            </Button>
          }
        >
          {t("attention.body", {
            weekday: format.dateTime(new Date(attention.takenAt), { weekday: "long" }),
            systolic: attention.systolic,
            diastolic: attention.diastolic,
            level: attention.level,
          })}
        </Callout>
      )}

      {correcting !== null && (
        <CorrectReadingDialog
          reading={correcting}
          onClose={() => {
            setCorrecting(null);
          }}
          onSaved={(correction) => {
            setCorrecting(null);
            setCorrected(correction);
          }}
        />
      )}

      {corrected !== null && (
        <Toast
          title={t("correction.toast.title")}
          message={t("correction.toast.message", {
            systolic: corrected.systolic,
            diastolic: corrected.diastolic,
            kept: corrected.keepOriginalVisible ? "yes" : "no",
          })}
          dismissLabel={t("correction.toast.dismiss")}
          onDismiss={() => {
            setCorrected(null);
          }}
          style={styles.toast}
        />
      )}

      {data.insight !== null && (
        <AiInsightPanel
          title={t("insight.title")}
          badge={t("insight.badge")}
          sources={data.insight.sources}
          sourcesLabel={t("insight.sourcesLabel")}
          disclaimer={t("insight.disclaimer")}
        >
          {data.insight.body}
        </AiInsightPanel>
      )}

      <section style={styles.vitals}>
        <SectionHead
          icon={HeartPulse}
          title={t("vitals.title")}
          meta={t("vitals.updated", { period: dayPeriod(data.vitalsUpdatedAt) })}
        />
        <div className={healthClassNames.metricRow} style={healthStyles.metricRow}>
          <MetricCard
            label={t("vitals.bloodPressure.label")}
            value={`${String(bloodPressure.systolic)}/${String(bloodPressure.diastolic)}`}
            unit={t("vitals.bloodPressure.unit")}
            trend={t("vitals.bloodPressure.trend", {
              direction: bpChange < 0 ? "lower" : bpChange > 0 ? "higher" : "same",
              amount: format.number(Math.abs(bpChange)),
            })}
            status={bloodPressure.status}
          />
          <MetricCard
            label={t("vitals.heartRate.label")}
            value={format.number(restingHeartRate.bpm)}
            unit={t("vitals.heartRate.unit")}
            trend={t(`vitals.heartRate.trend.${restingHeartRate.trend}`)}
            status={restingHeartRate.status}
          />
          <MetricCard
            label={t("vitals.ldl.label")}
            value={format.number(ldl.mgDl)}
            unit={t("vitals.ldl.unit")}
            trend={t("vitals.ldl.trend", {
              direction: ldlChange < 0 ? "down" : ldlChange > 0 ? "up" : "same",
              amount: format.number(Math.abs(ldlChange)),
            })}
            status={ldl.status}
          />
          <MetricCard
            label={t("vitals.steps.label")}
            value={format.number(steps.dailyAverage)}
            unit={t("vitals.steps.unit")}
            trend={t("vitals.steps.trend", { met: steps.goalMetDays, total: steps.periodDays })}
            status={steps.status}
          />
        </div>
      </section>

      <div className={healthClassNames.cardRow} style={healthStyles.cardRow}>
        <BloodPressureTrendCard trend={data.bloodPressureTrend} />
        <RiskCard risk={data.risk} recalculating={recalculating} onRecalculate={onRecalculate} />
      </div>
    </HealthBody>
  );
}

/** Container-query root + padded body (Figma `540:3400`); see `HEALTH_LAYOUT_CSS`. */
function HealthBody({ children }: { children: React.ReactNode }) {
  return (
    <div className={healthClassNames.root}>
      <style href="cardioguard-health-layout" precedence="components">
        {HEALTH_LAYOUT_CSS}
      </style>
      <div className={healthClassNames.body} style={healthStyles.body}>
        {children}
      </div>
    </div>
  );
}

const TOAST_MS = 5000;

const styles = {
  // Section Head → MetricRow gap is the Body's 20px (540:3400).
  vitals: { display: "flex", flexDirection: "column", gap: px(spacing[5]) },
  errorStack: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: px(spacing[3]),
  },
  retry: { padding: `0 ${px(spacing[4])}` },
  // Same placement as the "Log a reading" toast.
  toast: {
    position: "fixed",
    right: px(spacing[6]),
    bottom: px(spacing[6]),
    zIndex: 10,
    maxWidth: `calc(100vw - ${px(spacing[12])})`,
  },
} satisfies Record<string, React.CSSProperties>;
