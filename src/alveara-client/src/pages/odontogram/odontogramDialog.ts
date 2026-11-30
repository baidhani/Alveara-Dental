import { createContext, useContext } from "react";

/**
 * ALV-N027 S3-11 (Amendment A4 R03, F5, rows 97, 99; owner rule 2026-11-29): a reason dialog tells the odontogram it is open, so a failed save is said inside
 * the dialog only (not also on the page) and a conflict's page banner (with Reload) waits until the dialog has closed.
 */
export interface OdontogramDialog {
  opened: () => void;
  closed: () => void;
}

const noop: OdontogramDialog = { opened: () => {}, closed: () => {} };

export const OdontogramDialogContext = createContext<OdontogramDialog>(noop);

export const useOdontogramDialog = () => useContext(OdontogramDialogContext);
