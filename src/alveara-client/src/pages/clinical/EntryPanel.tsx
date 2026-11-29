import type { ReactNode } from "react";
import { SidePanel } from "../../components/surface/SidePanel";
import { requestCloseActive } from "../../components/surface/useSurface";
import type { EntryInput } from "../../services/clinicalApi";
import { EntryForm } from "./EntryForm";

interface Props {
  /** The entry being added or changed; null keeps the panel closed. */
  open: boolean;
  /** The panel's accessible title, for example "Add allergy" or "Change Penicillin". */
  title: string;
  kind: string;
  initial?: EntryInput;
  submitLabel: string;
  busy: boolean;
  onSubmit: (input: EntryInput) => Promise<Record<string, string> | null>;
  onClose: () => void;
  /** The id of an element to take focus when the opener is gone (D-4). */
  returnFocusTo?: string;
  /** Shown above the form, inside the panel: a notice about the last attempt that the user must be able to act on (the page behind is inert). */
  notice?: ReactNode;
}

/**
 * ALV-N027 S3-11 (Amendment A4 R03, F2c, row 84): an allergy, medication or history entry in a side panel. The form inside is EntryForm unchanged (fields, checks,
 * the per-field refusals, the typed values kept on a failure); the caller's submit handler is unchanged and closes the panel on success. The form's own Cancel asks
 * the discard question like Escape. The unsaved-input question counts any edit (the form keeps its own dirty state for the navigation guard).
 */
export function EntryPanel({ open, title, kind, initial, submitLabel, busy, onSubmit, onClose, returnFocusTo, notice }: Props) {
  return (
    <SidePanel open={open} title={title} busy={busy} onClose={onClose} returnFocusTo={returnFocusTo}>
      {open && notice}
      {open && <EntryForm kind={kind} initial={initial} submitLabel={submitLabel} busy={busy} onSubmit={onSubmit} onCancel={() => requestCloseActive(onClose)} />}
    </SidePanel>
  );
}
