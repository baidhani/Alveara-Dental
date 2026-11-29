import { Surface } from "./Surface";
import type { SurfaceProps } from "./Surface";

export interface SidePanelProps extends SurfaceProps {
  /** Normal about 28rem, wide about 44rem; full width below a 40rem viewport (D-11). */
  width?: "normal" | "wide";
  /** Default true. False ONLY for the Calendar and Visit Board context panels (Amendment A4 R03 §2.2, OQ-1). */
  modal?: boolean;
}

/**
 * ALV-N027 S3-11 (Amendment A4 R03 §2.2): the right-hand side panel for ordinary create and edit forms. Modal by default (backdrop, aria-modal,
 * background inert, focus contained). Escape, Cancel, the dirty discard step and the pending-save block apply in both modes.
 */
export function SidePanel({ modal = true, width = "normal", ...rest }: SidePanelProps) {
  return <Surface {...rest} kind="panel" modal={modal} role="dialog" width={width} />;
}
