"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { HeaderActionButton, Toast } from "@/components/ui";
import { px, spacing } from "@/design-tokens/tokens";
import type { NewBloodPressureReading } from "@/lib/api/health-contract";

import { LogReadingDialog } from "./LogReadingDialog";

const TOAST_MS = 5000;

/** Health header "+ Log a reading" (App Header instance `724:5158`) and its dialog. */
export function LogReadingButton() {
  const t = useTranslations("health.logReading");
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<NewBloodPressureReading | null>(null);

  useEffect(() => {
    if (saved === null) return;
    const timer = setTimeout(() => {
      setSaved(null);
    }, TOAST_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [saved]);

  return (
    <>
      <HeaderActionButton
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t("button")}
      </HeaderActionButton>

      {open && (
        <LogReadingDialog
          onClose={() => {
            setOpen(false);
          }}
          onSaved={(reading) => {
            setOpen(false);
            setSaved(reading);
          }}
        />
      )}

      {saved !== null && (
        <Toast
          title={t("toast.title")}
          message={t("toast.message", { systolic: saved.systolic, diastolic: saved.diastolic })}
          dismissLabel={t("toast.dismiss")}
          onDismiss={() => {
            setSaved(null);
          }}
          style={styles.toast}
        />
      )}
    </>
  );
}

const styles = {
  toast: {
    position: "fixed",
    right: px(spacing[6]),
    bottom: px(spacing[6]),
    zIndex: 10,
    maxWidth: `calc(100vw - ${px(spacing[12])})`,
  },
} satisfies Record<string, React.CSSProperties>;
