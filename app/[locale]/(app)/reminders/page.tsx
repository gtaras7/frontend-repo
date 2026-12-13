import { getTranslations } from "next-intl/server";

import { NewReminderButton } from "@/components/features/reminders/NewReminderButton";
import { RemindersQueryProvider } from "@/components/features/reminders/RemindersQueryProvider";
import { RemindersScreen } from "@/components/features/reminders/RemindersScreen";
import { RemindersSubtitle } from "@/components/features/reminders/RemindersSubtitle";
import { AppHeader } from "@/components/features/shell/AppHeader";

export default async function RemindersPage() {
  const t = await getTranslations("shell.screens.reminders");

  return (
    <RemindersQueryProvider>
      <AppHeader
        screen="reminders"
        title={t("title")}
        subtitle={<RemindersSubtitle />}
        action={<NewReminderButton />}
      />
      <RemindersScreen />
    </RemindersQueryProvider>
  );
}
