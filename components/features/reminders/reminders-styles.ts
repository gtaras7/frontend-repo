import { focusVisibleRule } from "@/components/ui/focus-visible";
import {
  colors,
  px,
  radius,
  shadowCss,
  shadows,
  spacing,
  typography,
} from "@/design-tokens/tokens";

/**
 * Shared layout for the Reminders screen, from Figma `717:4357` (US024 Body). Off-scale
 * values (28 / 36 / 22 / 14) are the literal Figma spacings, the same ones the Health
 * body uses (`540:3400`), and are cited where used.
 *
 * Responsive behaviour uses container queries on `.cg-reminders` (the screen's own width,
 * not the viewport). Properties that change per breakpoint live only in
 * `REMINDERS_LAYOUT_CSS`, never inline, because inline styles would override the queries.
 */
export const remindersClassNames = {
  root: "cg-reminders",
  body: "cg-reminders-body",
  cardRow: "cg-reminders-cards",
  scheduleRow: "cg-reminders-row",
  link: "cg-reminders-link",
} as const;

const CARDS_STACKED = 760; // Up next (≥ 400) + Today (≥ 320) + gap
const NARROW_GUTTER = 600;

export const REMINDERS_LAYOUT_CSS = `
.cg-reminders { container: cg-reminders / inline-size; }
/* Body: pt 24, px 28, pb 36 (717:4357). */
.cg-reminders-body { padding: ${px(spacing[6])} ${px(28)} ${px(36)}; }
/* Row: Up next 590 + Today 350 of 960 (717:4358). */
.cg-reminders-cards { grid-template-columns: minmax(0, 590fr) minmax(0, 350fr); }
.cg-reminders-row + .cg-reminders-row { border-top: 1px solid ${colors.borderSubtle}; }
${focusVisibleRule(".cg-reminders-link:focus-visible")}
@container cg-reminders (max-width: ${px(CARDS_STACKED)}) {
  .cg-reminders-cards { grid-template-columns: minmax(0, 1fr); }
}
@container cg-reminders (max-width: ${px(NARROW_GUTTER)}) {
  .cg-reminders-body { padding: ${px(spacing[4])} ${px(spacing[4])} ${px(spacing[6])}; }
}
`;

export const remindersStyles = {
  // Body: gap 20 (717:4357). Padding lives in REMINDERS_LAYOUT_CSS.
  body: { display: "flex", flexDirection: "column", gap: px(spacing[5]) },
  // Row: 20px gap (717:4358). Columns live in REMINDERS_LAYOUT_CSS.
  cardRow: { display: "grid", gap: px(spacing[5]), alignItems: "stretch" },
  // Cards: radius 14, subtle border, shadow sm (717:4359 / 717:4375 / 717:4386).
  card: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    overflow: "hidden",
    border: `1px solid ${colors.borderSubtle}`,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceCard,
    boxShadow: shadowCss(shadows.sm),
  },
  cardTitle: { margin: 0, ...typography.textMdSemibold, color: colors.textPrimary },
  muted: { margin: 0, ...typography.textXs, color: colors.textTertiary },
  errorStack: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: px(spacing[3]),
  },
  // Same placement as the Health toasts.
  toast: {
    position: "fixed",
    right: px(spacing[6]),
    bottom: px(spacing[6]),
    zIndex: 10,
    maxWidth: `calc(100vw - ${px(spacing[12])})`,
  },
} satisfies Record<string, React.CSSProperties>;
