import { ApiError, fetchCsrfToken, request } from "./authApi";
import type { LoginDisplayMode } from "../pages/login/loginBackgrounds";

/** What the sign-in page shows (anonymous; identical for every visitor). */
export interface PublicLoginPresentation {
  background: { kind: "bundled"; key: string } | { kind: "added"; url: string };
  displayMode: LoginDisplayMode;
  footerNotice: string | null;
}

export const PUBLIC_PRESENTATION_TIMEOUT_MS = 10_000;
const ADDED_URL = /^\/api\/public\/login-background\/[0-9a-f]{64}\.(png|jpg)$/;
const MODES = ["Tile", "Stretch", "Fill"];

/**
 * ALV-N020-C01: reads the sign-in presentation without a session and without the app's 401 handling (this page has no session). Anything unexpected in
 * the answer (an unknown shape, a URL that is not our own image route) is treated as "no answer", so the caller keeps the bundled default.
 */
export async function getPublicLoginPresentation(signal?: AbortSignal): Promise<PublicLoginPresentation | null> {
  const res = await fetch("/api/public/login-presentation", { credentials: "same-origin", signal });
  if (!res.ok) return null;
  const body = (await res.json()) as Record<string, unknown>;
  const bg = body.background as Record<string, unknown> | undefined;
  const mode = typeof body.displayMode === "string" && MODES.includes(body.displayMode) ? (body.displayMode as LoginDisplayMode) : null;
  const notice = typeof body.footerNotice === "string" && body.footerNotice.trim().length > 0 ? body.footerNotice : null;
  if (!bg || !mode) return null;
  if (bg.kind === "bundled" && typeof bg.key === "string") return { background: { kind: "bundled", key: bg.key }, displayMode: mode, footerNotice: notice };
  if (bg.kind === "added" && typeof bg.url === "string" && ADDED_URL.test(bg.url)) return { background: { kind: "added", url: bg.url }, displayMode: mode, footerNotice: notice };
  return null;
}

export interface AddedBackground {
  id: string;
  displayName: string;
  width: number;
  height: number;
  suggestedDisplayMode: LoginDisplayMode;
  isActive: boolean;
  addedAtUtc: string;
  rowVersion: string;
}

/** ALV-N029: the scheduling choices (brief 3.8). */
export type ThemeMode = "Manual" | "Scheduled";
export type RotationPeriod = "Daily" | "Weekly";
export type RotationOrder = "Sequential" | "Random";
export const WEEK_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];

/** One entry of the ordered rotation list (a bundled key or an added image, with its display mode). */
export interface RotationEntry {
  kind: "Bundled" | "Added";
  bundledKey: string | null;
  addedImageId: string | null;
  displayMode: LoginDisplayMode;
}

/** A list entry as the server reads it now: `usable` is false when it cannot be shown (inactive or missing image, unknown key). */
export interface RotationEntryView extends RotationEntry {
  usable: boolean;
}

/** One row of the server-computed preview: from `from` (a practice date) the sign-in page shows this theme. */
export interface ThemePreviewPeriod {
  from: string;
  kind: "Bundled" | "Added";
  bundledKey: string | null;
  addedImageId: string | null;
  displayMode: LoginDisplayMode;
  isFixed: boolean;
  isFallback: boolean;
}

/** ALV-N029: the saved schedule, the practice's today, the date a scheduled new random order starts, and the preview. Never carries a seed. */
export interface ThemeScheduleView {
  mode: ThemeMode;
  period: RotationPeriod | null;
  order: RotationOrder | null;
  weekStartDay: WeekDay | null;
  startDate: string | null;
  today: string;
  rotation: RotationEntryView[];
  scheduledRandomOrderFrom: string | null;
  hasUnavailableEntry: boolean;
  preview: ThemePreviewPeriod[];
}

export interface AdminLoginPresentation {
  backgroundKind: "Bundled" | "Added";
  bundledKey: string | null;
  addedImageId: string | null;
  displayMode: LoginDisplayMode;
  footerNoticeText: string | null;
  showFooterNotice: boolean;
  deploymentDefaultNotice: string | null;
  bundled: { key: string; displayName: string; tileAllowed: boolean; suggestedDisplayMode: LoginDisplayMode }[];
  added: AddedBackground[];
  maxActiveAdded: number;
  rowVersion: string;
  /** ALV-N029; absent from a server that predates it (then the tab behaves as Manual). */
  schedule?: ThemeScheduleView;
}

export interface SaveLoginPresentation {
  backgroundKind: "Bundled" | "Added";
  bundledKey: string | null;
  addedImageId: string | null;
  displayMode: LoginDisplayMode;
  footerNoticeText: string | null;
  useDefaultNotice: boolean;
  showFooterNotice: boolean;
  rowVersion: string;
  /** ALV-N029: sent only when the schedule changed; omitted, the server keeps the stored schedule. */
  mode?: ThemeMode;
  period?: RotationPeriod | null;
  order?: RotationOrder | null;
  rotation?: RotationEntry[];
  weekStartDay?: WeekDay | null;
  startDate?: string | null;
  newRandomOrder?: boolean;
}

async function send<T>(url: string, method: string, body: BodyInit, json: boolean): Promise<T> {
  const csrf = await fetchCsrfToken();
  const res = await fetch(url, {
    method,
    credentials: "include",
    headers: { "X-CSRF-Token": csrf, ...(json ? { "Content-Type": "application/json" } : {}) },
    body,
  });
  const text = await res.text();
  const parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  if (!res.ok) throw new ApiError(res.status, String(parsed.error ?? "unknown_error"), String(parsed.message ?? parsed.title ?? `Request failed with status ${res.status}.`), parsed);
  return parsed as T;
}

export const getAdminLoginPresentation = () => request<AdminLoginPresentation>("/api/config/login-presentation");

export const saveLoginPresentation = (input: SaveLoginPresentation) =>
  send<AdminLoginPresentation>("/api/config/login-presentation", "PUT", JSON.stringify(input), true);

export function addLoginBackground(file: File, displayName: string, suggestedDisplayMode: LoginDisplayMode, publicAcknowledged: boolean) {
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("displayName", displayName);
  form.append("suggestedDisplayMode", suggestedDisplayMode);
  form.append("publicAcknowledged", publicAcknowledged ? "true" : "false");
  return send<AddedBackground>("/api/config/login-presentation/backgrounds", "POST", form, false);
}

export const setLoginBackgroundActive = (id: string, isActive: boolean, rowVersion: string) =>
  send<AddedBackground>(`/api/config/login-presentation/backgrounds/${id}/active`, "PUT", JSON.stringify({ isActive, rowVersion }), true);

export const adminBackgroundImageUrl = (id: string) => `/api/config/login-presentation/backgrounds/${id}/image`;

export const getPresentationAdministrator = (accountId: string) => request<{ granted: boolean }>(`/api/auth/${accountId}/presentation-administrator`);

export const setPresentationAdministrator = (accountId: string, granted: boolean) =>
  send<{ granted: boolean; changed: boolean }>(`/api/auth/${accountId}/presentation-administrator`, "PUT", JSON.stringify({ granted }), true);
