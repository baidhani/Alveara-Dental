import { ApiError, fetchCsrfToken } from "./authApi";
import type { StaffRecord } from "./configApi";

/**
 * ALV-N035 (brief section 6): the staff photo routes. Upload is multipart (file, rowVersion); remove sends the row version in the query. Every
 * write carries the CSRF token. The server re-encodes the image; refusals come back as photo_too_large, photo_type_not_allowed, photo_dimensions,
 * photo_unreadable or photo_file_required, and a stale row version as a 409 conflict. Nothing here retries: the person chooses to try again.
 */
async function send<T>(url: string, method: string, body?: BodyInit): Promise<T> {
  const csrf = await fetchCsrfToken();
  const res = await fetch(url, { method, credentials: "include", headers: { "X-CSRF-Token": csrf }, body });
  const text = await res.text();
  const parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  if (!res.ok) throw new ApiError(res.status, String(parsed.error ?? "unknown_error"), String(parsed.message ?? parsed.title ?? `Request failed with status ${res.status}.`), parsed);
  return parsed as T;
}

export const staffPhotoUrl = (id: string) => `/api/config/staff/${id}/photo`;

export function replaceStaffPhoto(id: string, file: File, rowVersion: string) {
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("rowVersion", rowVersion);
  return send<{ changed: boolean; view: StaffRecord }>(staffPhotoUrl(id), "PUT", form);
}

export const removeStaffPhoto = (id: string, rowVersion: string) =>
  send<StaffRecord>(`${staffPhotoUrl(id)}?rowVersion=${encodeURIComponent(rowVersion)}`, "DELETE");
