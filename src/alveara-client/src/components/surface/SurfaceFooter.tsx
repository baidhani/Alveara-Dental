import { Button } from "../Button";

export interface SurfaceFooterProps {
  /** Names the action ("Withdraw diagnosis"), never "OK". */
  primaryLabel: string;
  onCancel: () => void;
  cancelLabel?: string;
  primaryVariant?: "primary" | "danger";
  /** submit when the body is a <form>; then pass `form` with that form's id. */
  primaryType?: "submit" | "button";
  form?: string;
  onPrimary?: () => void;
  /** A save is pending: both buttons are disabled and the primary shows the busy state (D-12). */
  busy?: boolean;
  disabled?: boolean;
}

/** ALV-N027 S3-11 (Amendment A4 R03 §2.3): the common action row of a side panel or dialog: Cancel, then the named primary action. */
export function SurfaceFooter({ primaryLabel, onCancel, cancelLabel = "Cancel", primaryVariant = "primary", primaryType = "submit", form, onPrimary, busy = false, disabled = false }: SurfaceFooterProps) {
  return (
    <>
      <Button type="button" onClick={onCancel} disabled={busy}>{cancelLabel}</Button>
      <Button type={primaryType} form={form} variant={primaryVariant} onClick={onPrimary} busy={busy} disabled={disabled || busy}>{primaryLabel}</Button>
    </>
  );
}
