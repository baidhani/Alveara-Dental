import { useRef } from "react";
import { Button } from "../Button";
import { ModalDialog } from "./ModalDialog";

export interface ConfirmDialogProps {
  /** The question, also the dialog's accessible name. */
  title: string;
  /** What will happen, in one or two plain sentences (the dialog's description). */
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onAnswer: (confirmed: boolean) => void;
  busy?: boolean;
  /** Default true: the confirm button uses the danger style and the dialog is an alertdialog. */
  destructive?: boolean;
}

/**
 * ALV-N027 S3-11 (Amendment A4 R03 §2.3): the shared confirmation. It keeps ConfirmInline's props and its safe default (ALV-N025 F-042): the Cancel
 * button has the first focus, so Enter or a stray click never confirms by accident; Escape cancels. It is open while it is rendered, as ConfirmInline was.
 */
export function ConfirmDialog({ title, message, confirmLabel, cancelLabel, onAnswer, busy, destructive = true }: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <ModalDialog open title={title} description={message} role={destructive ? "alertdialog" : "dialog"} busy={busy} onClose={() => onAnswer(false)}
      initialFocus={cancelRef}
      footer={<>
        <Button ref={cancelRef} type="button" onClick={() => onAnswer(false)} disabled={busy}>{cancelLabel}</Button>
        <Button type="button" variant={destructive ? "danger" : "primary"} onClick={() => onAnswer(true)} busy={busy}>{confirmLabel}</Button>
      </>} />
  );
}
