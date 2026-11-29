import { Surface } from "./Surface";
import type { SurfaceProps } from "./Surface";

export interface ModalDialogProps extends SurfaceProps {
  /** alertdialog for destructive or irreversible questions. */
  role?: "dialog" | "alertdialog";
}

/** ALV-N027 S3-11 (Amendment A4 R03 §2.3): the centred modal dialog for confirmations, required reasons and one-value decisions. Always modal. */
export function ModalDialog({ role = "dialog", ...rest }: ModalDialogProps) {
  return <Surface {...rest} kind="dialog" modal role={role} />;
}
