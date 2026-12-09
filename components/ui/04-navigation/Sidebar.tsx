"use client";

import { type LucideIcon, Menu, Pencil } from "lucide-react";
import { useEffect, useId, useRef } from "react";

import { Button } from "@/components/ui/01-actions/Button";
import { Avatar } from "@/components/ui/04-navigation/Avatar";
import { SidebarNavItem } from "@/components/ui/04-navigation/SidebarNavItem";
import { focusVisibleRule } from "@/components/ui/focus-visible";
import { colors, px, radius, spacing, typography } from "@/design-tokens/tokens";
import type { Link } from "@/i18n/navigation";

export interface SidebarNavEntry {
  id: string;
  label: React.ReactNode;
  icon: LucideIcon;
  /** Destination for link semantics. Preferred over onClick. */
  href?: React.ComponentProps<typeof Link>["href"];
}

export interface SidebarRecent {
  id: string;
  label: React.ReactNode;
}

export interface SidebarUser {
  name: React.ReactNode;
  /** e.g. "Agios Loukas · patient". i18n string. */
  meta: React.ReactNode;
  initials: string;
}

export interface SidebarProps {
  logo: React.ReactNode;
  /** Primary CTA label, e.g. "New conversation". i18n string. */
  ctaLabel: string;
  onCtaClick?: () => void;
  nav: readonly SidebarNavEntry[];
  activeNavId?: string;
  onNavClick?: (id: string) => void;
  /** Section label above the recents, e.g. "RECENT". i18n string. */
  recentsLabel: string;
  recents?: readonly SidebarRecent[];
  onRecentClick?: (id: string) => void;
  user?: SidebarUser;
  /** Optional action at the right of the user footer, e.g. a settings link. */
  footerAction?: React.ReactNode;
  /**
   * `expanded` (264px, default) or `collapsed` (72px icon rail) at every width.
   * `auto` follows the viewport: expanded on desktop, rail below 768px. On narrow screens
   * `expanded` opens as an overlay drawer above the page instead of pushing it.
   */
  state?: SidebarState;
  /** Shows the open/close button at the top of the sidebar when provided. */
  onToggle?: () => void;
  /** Accessible name of the toggle, e.g. "Close sidebar". i18n string. */
  toggleLabel?: string;
  /** Whether the full sidebar is currently shown — drives `aria-expanded` on the toggle. */
  toggleExpanded?: boolean;
  /** Called on Esc, backdrop click or link click while the narrow-screen drawer is open. */
  onDismiss?: () => void;
  /**
   * True while the narrow-screen drawer is open over the page: everything beside the
   * sidebar becomes `inert`, so Tab and screen readers stay inside the drawer.
   */
  modal?: boolean;
  /** Icon for the CTA in the collapsed rail. Defaults to Pencil (Figma `589:121`). */
  ctaIcon?: LucideIcon;
  className?: string;
  style?: React.CSSProperties;
}

export type SidebarState = "auto" | "expanded" | "collapsed";

/** Viewport width below which `auto` becomes the rail and `expanded` becomes a drawer. */
export const SIDEBAR_NARROW_QUERY = "(max-width: 767px)";

const EXPANDED_WIDTH = 264;
const RAIL_WIDTH = 72;

const VISUALLY_HIDDEN =
  "position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap;";

/** Rail styling, scoped under `root` so it applies for `collapsed` and narrow `auto`. */
function railRules(root: string) {
  return `
${root}, ${root} > .cg-sidebar { width: ${px(RAIL_WIDTH)}; }
${root} .cg-sb-full { display: none !important; } /* beats inline display */
${root} .cg-sb-rail-row { display: flex; }
${root} .cg-sb-top { justify-content: center; }
${root} .cg-sb-nav-item { justify-content: center; }
${root} .cg-sb-nav-item > span:last-child { ${VISUALLY_HIDDEN} }
${root} .cg-sb-recents > * { display: none; }
${root} .cg-sb-footer { flex-direction: column; }`;
}

const SIDEBAR_CSS = `
.cg-sidebar-slot { display: flex; flex-shrink: 0; width: ${px(EXPANDED_WIDTH)}; }
.cg-sidebar { width: ${px(EXPANDED_WIDTH)}; }
.cg-sb-top { justify-content: space-between; }
.cg-sb-rail-row { display: none; }
.cg-sidebar-backdrop { display: none; }
${railRules('.cg-sidebar-slot[data-state="collapsed"]')}
@media ${SIDEBAR_NARROW_QUERY} {
  .cg-sidebar-slot { width: ${px(RAIL_WIDTH)}; }
  ${railRules('.cg-sidebar-slot[data-state="auto"]')}
  .cg-sidebar-slot[data-state="expanded"] > .cg-sidebar {
    position: fixed; top: 0; bottom: 0; left: 0; z-index: 30; overflow-y: auto;
  }
  /* Same overlay as the modal (Figma 539:3016). */
  .cg-sidebar-slot[data-state="expanded"] > .cg-sidebar-backdrop {
    display: block; position: fixed; inset: 0; z-index: 29; background: rgba(26, 26, 31, 0.5);
  }
}
${focusVisibleRule(".cg-sb-toggle:focus-visible, .cg-sb-rail:focus-visible, .cg-sb-nav-item:focus-visible")}
`;

const RECENT_GLYPH: React.CSSProperties = {
  width: 15,
  height: 15,
  flexShrink: 0,
  borderRadius: 3,
  backgroundColor: "transparent",
  border: `1.5px solid ${colors.grey400}`,
};

export function Sidebar({
  logo,
  ctaLabel,
  onCtaClick,
  nav,
  activeNavId,
  onNavClick,
  recentsLabel,
  recents = [],
  onRecentClick,
  user,
  footerAction,
  state = "expanded",
  onToggle,
  toggleLabel,
  toggleExpanded,
  onDismiss,
  modal = false,
  ctaIcon: CtaIcon = Pencil,
  className,
  style,
}: SidebarProps) {
  const asideId = useId();
  const slotRef = useRef<HTMLDivElement>(null);
  // Icon-only rail: give sighted mouse users a native tooltip.
  const railTitle = (label: React.ReactNode) =>
    toggleExpanded === false && typeof label === "string" ? label : undefined;

  useEffect(() => {
    const slot = slotRef.current;
    if (!modal || slot?.parentElement == null) return;
    const siblings = [...slot.parentElement.children].filter(
      (el): el is HTMLElement => el !== slot && el instanceof HTMLElement && !el.inert,
    );
    for (const el of siblings) el.inert = true;
    return () => {
      for (const el of siblings) el.inert = false;
    };
  }, [modal]);

  return (
    <div ref={slotRef} className="cg-sidebar-slot" data-state={state}>
      <style href="cardioguard-sidebar" precedence="components">
        {SIDEBAR_CSS}
      </style>
      <aside
        id={asideId}
        className={["cg-sidebar", className].filter(Boolean).join(" ")}
        style={{ ...styles.aside, ...style }}
        onKeyDown={(event) => {
          if (event.key === "Escape") onDismiss?.();
        }}
        onClick={(event) => {
          // Following a link closes the narrow-screen drawer.
          if (event.target instanceof Element && event.target.closest("a") !== null) {
            onDismiss?.();
          }
        }}
      >
        <div className="cg-sb-top" style={styles.top}>
          <div className="cg-sb-full" style={styles.logo}>
            {logo}
          </div>
          {onToggle !== undefined && (
            <button
              type="button"
              className="cg-sb-toggle"
              aria-label={toggleLabel}
              aria-expanded={toggleExpanded}
              aria-controls={asideId}
              title={toggleLabel}
              onClick={onToggle}
              style={styles.iconButton}
            >
              <Menu size={20} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* CTA — 40px primary pill (decision #36), full width via `size="md-compact"`. */}
        <div className="cg-sb-full" style={styles.cta}>
          <Button variant="primary" size="md-compact" fullWidth onClick={onCtaClick}>
            {ctaLabel}
          </Button>
        </div>
        <div className="cg-sb-rail-row" style={styles.railCtaRow}>
          <button
            type="button"
            className="cg-sb-rail"
            aria-label={ctaLabel}
            title={railTitle(ctaLabel)}
            onClick={onCtaClick}
            style={styles.railCta}
          >
            <CtaIcon size={18} aria-hidden="true" />
          </button>
        </div>

        <nav style={styles.nav}>
          {nav.map((entry) => {
            const Icon = entry.icon;
            return (
              <SidebarNavItem
                key={entry.id}
                className="cg-sb-nav-item"
                title={railTitle(entry.label)}
                icon={<Icon size={20} />}
                label={entry.label}
                active={entry.id === activeNavId}
                href={entry.href}
                onClick={
                  onNavClick === undefined
                    ? undefined
                    : () => {
                        onNavClick(entry.id);
                      }
                }
              />
            );
          })}
        </nav>

        {recents.length > 0 && (
          <div className="cg-sb-full" style={styles.recentsHeading}>
            <span style={styles.recentsLabel}>{recentsLabel}</span>
          </div>
        )}
        <div className="cg-sb-recents" style={styles.recents}>
          {recents.map((recent) => (
            <button
              key={recent.id}
              type="button"
              onClick={
                onRecentClick === undefined
                  ? undefined
                  : () => {
                      onRecentClick(recent.id);
                    }
              }
              style={styles.recentButton}
            >
              <span aria-hidden="true" style={RECENT_GLYPH} />
              {/* Figma authored #B8B8B9; grey/400 follows drift #34. */}
              <span style={styles.recentLabel}>{recent.label}</span>
            </button>
          ))}
        </div>

        {user !== undefined && (
          <div className="cg-sb-footer" style={styles.footer}>
            <Avatar initials={user.initials} tone="primary" size="md" style={styles.avatar} />
            <div className="cg-sb-full" style={styles.userDetails}>
              <span style={styles.userName}>{user.name}</span>
              <span style={styles.userMeta}>{user.meta}</span>
            </div>
            {footerAction !== undefined && <div style={styles.footerAction}>{footerAction}</div>}
          </div>
        )}
      </aside>
      {onDismiss !== undefined && (
        <div aria-hidden="true" className="cg-sidebar-backdrop" onClick={onDismiss} />
      )}
    </div>
  );
}

const styles = {
  aside: {
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    flexShrink: 0,
    overflow: "hidden",
    backgroundColor: colors.neutralDark,
  },
  // Logo row, padding 18/18/14 (Figma). The toggle sits at its right; alone in the rail.
  top: {
    display: "flex",
    alignItems: "center",
    gap: px(spacing[2]),
    padding: `${px(18)} ${px(18)} ${px(14)}`,
  },
  logo: { display: "flex", minWidth: 0 },
  iconButton: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 36,
    height: 36,
    flexShrink: 0,
    padding: 0,
    border: "0",
    borderRadius: radius.sm,
    backgroundColor: "transparent",
    color: colors.grey400,
    cursor: "pointer",
  },
  railCtaRow: { justifyContent: "center", paddingBottom: px(14) },
  // Rail CTA: 40px primary circle, the collapsed form of the 40px pill.
  railCta: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 40,
    height: 40,
    padding: 0,
    border: "0",
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    color: colors.baseWhite,
    cursor: "pointer",
  },
  cta: { padding: `${px(spacing[1])} ${px(14)} ${px(14)}` },
  nav: {
    display: "flex",
    flexDirection: "column",
    gap: 2,
    padding: `0 ${px(spacing[2.5])}`,
  },
  recentsHeading: { display: "flex", padding: `${px(spacing[5])} ${px(51)} ${px(spacing[2])}` },
  recentsLabel: {
    ...typography.captionXs,
    letterSpacing: "0.8px",
    color: colors.textTertiary,
  },
  recents: {
    display: "flex",
    flexDirection: "column",
    gap: 1,
    flex: "1 0 0",
    minHeight: 0,
    padding: `0 ${px(spacing[2.5])}`,
  },
  recentButton: {
    display: "flex",
    alignItems: "flex-start",
    gap: px(9),
    width: "100%",
    padding: `${px(spacing[2])} ${px(spacing[3])}`,
    border: "0",
    borderRadius: radius.sm,
    backgroundColor: "transparent",
    color: "inherit",
    cursor: "pointer",
    textAlign: "left",
    font: "inherit",
  },
  recentLabel: { ...typography.textSm, color: colors.grey400 },
  footer: {
    display: "flex",
    alignItems: "center",
    gap: px(spacing[2.5]),
    padding: `${px(spacing[3])} ${px(14)}`,
    backgroundColor: colors.textPrimary,
    borderTop: "1px solid rgba(255, 255, 255, 0.08)",
  },
  avatar: { width: 34, height: 34, borderRadius: 17 },
  userDetails: { display: "flex", flexDirection: "column", gap: 1, minWidth: 0, flex: "1 0 0" },
  userName: { ...typography.textSmMedium, color: colors.baseWhite },
  userMeta: { ...typography.captionXs, color: colors.textTertiary },
  footerAction: { display: "flex", flexShrink: 0, alignItems: "center" },
} satisfies Record<string, React.CSSProperties>;
