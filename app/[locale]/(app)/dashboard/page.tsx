import { getTranslations } from "next-intl/server";

import { HealthDashboard } from "@/components/features/health/HealthDashboard";
import { HealthQueryProvider } from "@/components/features/health/HealthQueryProvider";
import { HealthSyncedSubtitle } from "@/components/features/health/HealthSyncedSubtitle";
import { LogReadingButton } from "@/components/features/health/LogReadingButton";
import { AppHeader } from "@/components/features/shell/AppHeader";

export default async function DashboardPage() {
  const t = await getTranslations("shell.screens.health");

  return (
    <HealthQueryProvider>
      <AppHeader
        screen="health"
        title={t("title")}
        subtitle={<HealthSyncedSubtitle />}
        action={<LogReadingButton />}
      />
      <HealthDashboard />
    </HealthQueryProvider>
  );
}
