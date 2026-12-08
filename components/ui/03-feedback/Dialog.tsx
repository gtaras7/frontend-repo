"use client";

import type { LucideIcon } from "lucide-react";
import { useEffect, useId, useRef } from "react";

import { colors, px, spacing, typography } from "@/design-tokens/tokens";

/**
 * Figma `Correction Modal/Dialog` (`539:3017`, US023) — the modal shell shared by the
 * Health dialogs. Built on the native `<dialog>` + `showModal()`, so the browser provides
 * the focus trap, Esc to close and an inert page behind it. Focus returns to the element
 * that opened the dialog when it unmounts.
 *
 * Off-scale values from Figma: 420px width, 16px radius (`539:3017`), the 8px icon-tile
 * radius (`700:3671`) and the rgba(26, 26, 31, 0.5) overlay (`539:3016`).
 */
export interface DialogProps {
  /** Whether the dialog is shown. Render it conditionally or toggle this. */
  open: boolean;
  /** Called on Esc, backdrop click, or when a child action asks to close. */
  onClose: () => void;
  /** i18n string. Heading of the dialog and its accessible name. */
  title: string;
  /** i18n string shown under the title; also the dialog's accessible description. */
  description?: string;
  /** Lucide icon shown in the tile beside the title (decorative). */
  icon?: LucideIcon;
  children: React.ReactNode;
}

const DIALOG_CSS = `.cg-dialog::backdrop { background: rgba(26, 26, 31, 0.5); }`;

export function Dialog({ open, onClose, title, description, icon: Icon, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (open && !dialog.open) {
      const opener = document.activeElement;
      dialog.showModal();
      return () => {
        if (dialog.open) dialog.close();
        if (opener instanceof HTMLElement) opener.focus();
      };
    }
    if (!open && dialog.open) dialog.close();
    return undefined;
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="cg-dialog"
      aria-labelledby={titleId}
      aria-describedby={description !== undefined ? descriptionId : undefined}
      onCancel={(event) => {
        // Esc: keep React state the source of truth instead of letting the browser close it.
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // A click on the <dialog> element itself (not its content) is a backdrop click.
        if (event.target === event.currentTarget) onClose();
      }}
      style={styles.dialog}
    >
      <style href="cardioguard-dialog" precedence="components">
        {DIALOG_CSS}
      </style>
      <div style={styles.panel}>
        <div style={styles.head}>
          <div style={styles.headText}>
            <h2 id={titleId} style={styles.title}>
              {title}
            </h2>
            {description !== undefined && (
              <p id={descriptionId} style={styles.description}>
                {description}
              </p>
            )}
          </div>
          {Icon !== undefined && (
            <span aria-hidden="true" style={styles.iconTile}>
              <Icon size={14} />
            </span>
          )}
        </div>
        {children}
      </div>
    </dialog>
  );
}

const styles = {
  dialog: {
    width: `min(${px(420)}, calc(100vw - ${px(spacing[8])}))`,
    maxHeight: `calc(100dvh - ${px(spacing[8])})`,
    padding: 0,
    border: 0,
    borderRadius: px(16),
    backgroundColor: colors.surfaceCard,
    color: colors.textPrimary,
    overflow: "auto",
  },
  // Dialog: pt 24, px 24, pb 20, gap 16 (539:3017).
  panel: {
    display: "flex",
    flexDirection: "column",
    gap: px(spacing[4]),
    padding: `${px(spacing[6])} ${px(spacing[6])} ${px(spacing[5])}`,
  },
  head: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: px(spacing[3]),
  },
  headText: { display: "flex", flexDirection: "column", gap: px(spacing[1]), minWidth: 0 },
  title: { margin: 0, ...typography.textXlBold, color: colors.textPrimary },
  description: { margin: 0, ...typography.textXs, color: colors.textTertiary },
  iconTile: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 20,
    height: 20,
    flexShrink: 0,
    borderRadius: px(8),
    backgroundColor: colors.grey100,
    color: colors.textSecondary,
  },
} satisfies Record<string, React.CSSProperties>;
