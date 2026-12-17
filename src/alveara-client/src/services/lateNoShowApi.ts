/**
 * ALV-N032 (OD-35; brief rev2 section 2): typed client for the late and no-show settings (Controllers/LateNoShowSettingsController).
 * Reading and saving need ManagePracticeConfiguration; a save echoes the row version it read (a stale one is the shared 409 conflict). The server validates and
 * answers `late_no_show_invalid` with field errors keyed lateMinutes, noShowMinutes, feeAmount. Automatic no-show and the fee are off until an administrator turns them on.
 */
import { request, requestWithCsrf } from "./authApi";

export interface LateNoShowSettings {
  configured: boolean;
  lateMinutes: number;
  noShowMinutes: number;
  autoNoShowEnabled: boolean;
  /** When automatic no-show was last turned on: appointments that started before it are left to staff. */
  autoNoShowEnabledAtUtc: string | null;
  feeEnabled: boolean;
  feeAmount: number | null;
  rowVersion: string | null;
}

export interface SaveLateNoShow {
  lateMinutes: number;
  noShowMinutes: number;
  autoNoShowEnabled: boolean;
  feeEnabled: boolean;
  feeAmount: number | null;
  rowVersion: string | null;
}

const PATH = "/api/config/practice/late-and-no-show";
export const LATE_MINUTES_MAX = 120;
export const NO_SHOW_MINUTES_MAX = 240;

export const getLateNoShowSettings = () => request<LateNoShowSettings>(PATH);
export const saveLateNoShowSettings = (body: SaveLateNoShow) => requestWithCsrf<LateNoShowSettings>(PATH, "PUT", body);

/** What the settings do, one sentence per part, so the effect of the switches is stated before saving. */
export function lateNoShowWords(s: Pick<SaveLateNoShow, "lateMinutes" | "noShowMinutes" | "autoNoShowEnabled" | "feeEnabled" | "feeAmount">): string[] {
  const words = [`An appointment shows as Late, and the front desk and its provider are notified, ${s.lateMinutes} minutes after the start if the patient has not arrived.`];
  if (!s.autoNoShowEnabled) {
    words.push("Automatic no-show is off: staff mark no-shows themselves, and no fee is charged.");
    return words;
  }
  words.push(`Automatic no-show is on: ${s.noShowMinutes} minutes after the start, an appointment whose patient never checked in is marked a no-show by the system. Appointments that had already started when it was turned on are left to staff.`);
  words.push(s.feeEnabled && s.feeAmount !== null
    ? `A no-show fee of $${s.feeAmount.toFixed(2)} is added to the patient's account with each automatic no-show. It can be reversed from the account.`
    : "No fee is charged.");
  return words;
}
