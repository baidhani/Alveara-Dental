import { createContext, useContext } from "react";

/**
 * ALV-N027 S3-11 (Amendment A4 R03, F5, rows 104, 106; owner 2026-11-29): the safety-local routing of existing save messages while a reason dialog is open.
 * A dialog tells the safety panel it is open, so a failed save is said inside the dialog only (the form's own message) and the conflict banner with Reload is
 * drawn inside the same dialog, not also on the page. Everything else (ModalDialog, the discard step, FocusFirstError) is the shared surface code.
 *
 * Consolidation candidate: the same mechanism exists for the odontogram (pages/odontogram/odontogramDialog.ts). If a third area needs it, move it into
 * components/surface as one shared module.
 */
export interface SafetyDialog {
  opened: () => void;
  closed: () => void;
}

const noop: SafetyDialog = { opened: () => {}, closed: () => {} };

export const SafetyDialogContext = createContext<SafetyDialog>(noop);

export const useSafetyDialog = () => useContext(SafetyDialogContext);

/** After a successful save the row may move to another list (a resolved alert) and its button with it: then focus the section heading. */
export function focusHeadingIfLost(headingId: string): void {
  window.setTimeout(() => {
    const active = document.activeElement;
    if (!active || active === document.body || !active.isConnected) document.getElementById(headingId)?.focus();
  }, 0);
}
