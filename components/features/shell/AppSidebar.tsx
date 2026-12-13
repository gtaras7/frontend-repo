"use client";

import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";

import {
  Sidebar,
  SIDEBAR_NARROW_QUERY,
  type SidebarNavEntry,
  type SidebarState,
} from "@/components/ui/04-navigation/Sidebar";
import { AssetIcon } from "@/components/ui/AssetIcon";
import { colors, radius } from "@/design-tokens/tokens";
import { Link, usePathname, useRouter } from "@/i18n/navigation";

import { type ShellScreen, shellScreens } from "./shell-screens";
import { demoShellUser } from "./shell-user";

const sidebarScreens = ["chat", "health", "reminders"] as const satisfies readonly ShellScreen[];
const SettingsIcon = shellScreens.settings.icon;

function subscribeNarrow(onChange: () => void) {
  const query = window.matchMedia(SIDEBAR_NARROW_QUERY);
  query.addEventListener("change", onChange);
  return () => {
    query.removeEventListener("change", onChange);
  };
}

/** True below 768px. The server assumes desktop; CSS keeps the first paint right on phones. */
function useIsNarrow() {
  return useSyncExternalStore(
    subscribeNarrow,
    () => window.matchMedia(SIDEBAR_NARROW_QUERY).matches,
    () => false,
  );
}

export function AppSidebar() {
  const t = useTranslations("shell");
  const pathname = usePathname();
  const router = useRouter();
  const isNarrow = useIsNarrow();
  // `auto` = open on desktop, icon rail on phones, until the user toggles it.
  const [state, setState] = useState<SidebarState>("auto");
  const expanded = state === "auto" ? !isNarrow : state === "expanded";

  const nav = sidebarScreens.map((id) => ({
    ...shellScreens[id],
    id,
    label: t(`nav.${id}`),
  })) satisfies SidebarNavEntry[];

  const activeNavId = nav.find(
    (entry) => pathname === entry.href || pathname.startsWith(`${entry.href}/`),
  )?.id;

  // Conversation history arrives with the chat slice.
  return (
    <Sidebar
      logo={<AssetIcon name="partner-logo-white" width={148} height={51} />}
      ctaLabel={t("cta")}
      onCtaClick={() => {
        router.push(shellScreens.chat.href);
      }}
      nav={nav}
      activeNavId={activeNavId}
      recentsLabel={t("recents")}
      user={{ ...demoShellUser, meta: t("userMeta") }}
      state={state}
      toggleExpanded={expanded}
      toggleLabel={expanded ? t("sidebar.close") : t("sidebar.open")}
      onToggle={() => {
        setState(expanded ? "collapsed" : "expanded");
      }}
      modal={isNarrow && expanded}
      onDismiss={() => {
        // Only the phone drawer closes itself; on desktop the open sidebar stays put.
        if (isNarrow && expanded) setState("auto");
      }}
      footerAction={
        <Link
          href={shellScreens.settings.href}
          aria-label={t("settings")}
          style={styles.settingsLink}
        >
          <SettingsIcon size={18} aria-hidden="true" />
        </Link>
      }
    />
  );
}

const styles = {
  settingsLink: {
    display: "inline-flex",
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    color: colors.textTertiary,
    textDecoration: "none",
  },
} satisfies Record<string, React.CSSProperties>;
