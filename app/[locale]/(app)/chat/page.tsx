import { getTranslations } from "next-intl/server";

import { ChatPanel } from "@/components/features/chat/ChatPanel";
import { AppHeader } from "@/components/features/shell/AppHeader";

export default async function ChatPage() {
  const t = await getTranslations("shell.screens.chat");

  return (
    <>
      <AppHeader screen="chat" title={t("title")} subtitle={t("subtitle")} />
      <ChatPanel />
    </>
  );
}
