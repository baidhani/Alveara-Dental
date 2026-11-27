import { ApiError, reportUnauthorized } from "./authApi";
import { checkAvailability, contentUrl } from "./documentsApi";

/**
 * ALV-N027 (U-023, BR-2): the ONE client path for opening or downloading an imported document's file. It handles the actual content response, so a file lost
 * after the availability check (or any other refusal) is reported in the app and never reaches the browser as a raw JSON page.
 *  1. Open: a blank tab is opened synchronously in the click (so the browser allows it) before anything is awaited.
 *  2. The availability check runs (it detects a damaged file without logging an open), then the content is fetched with the session cookie.
 *  3. A successful response becomes a short-lived object URL that is loaded into that tab, or saved under the server's file name.
 *  4. Any refusal closes the tab and rejects with an ApiError whose code the screen turns into a message (see documentProblemMessage).
 *  5. The body of a refusal, a storage path or an exception text is never shown: only the approved messages below.
 * Only PDF, PNG and JPEG are ever shown in a tab (the server serves nothing else inline); any other type is saved instead.
 * The server's JSON refusal stays as it is for API callers.
 * Failure modes handled: refusal with a JSON body, refusal without one, 401 (signs the shell out), network failure. No retry: the user clicks again.
 */
const INLINE_MIME = new Set(["application/pdf", "image/png", "image/jpeg"]);
const OBJECT_URL_LIFETIME_MS = 60_000;

export async function openDocument(documentId: string, fileName: string): Promise<void> {
  const tab = window.open("", "_blank");
  if (tab) tab.opener = null;
  try {
    const { blob, name } = await fetchContent(documentId, false, fileName);
    if (!INLINE_MIME.has(blob.type)) { tab?.close(); save(blob, name); return; }
    const url = URL.createObjectURL(blob);
    if (tab) tab.location.href = url; else window.location.assign(url);
    window.setTimeout(() => URL.revokeObjectURL(url), OBJECT_URL_LIFETIME_MS);
  } catch (err) {
    tab?.close();
    throw err;
  }
}

export async function downloadDocument(documentId: string, fileName: string): Promise<void> {
  const { blob, name } = await fetchContent(documentId, true, fileName);
  save(blob, name);
}

/** The in-app message for a failed open or download. Only approved texts; the server's own message is used for other coded refusals, which are written for users. */
export function documentProblemMessage(title: string, err: unknown, action: "opened" | "downloaded"): string {
  const code = err instanceof ApiError ? err.code : null;
  const verb = action === "opened" ? "opened" : "downloaded";
  if (code === "file_missing") return `${title} cannot be ${verb}: its file is missing from storage. The record is intact. Ask the practice administrator to check document storage.`;
  if (code === "file_corrupt") return `${title} cannot be ${verb}: its file is damaged. The record is intact. Ask the practice administrator to check document storage.`;
  if (err instanceof ApiError && err.status > 0 && err.code !== "unknown_error") return err.message;
  if (err instanceof ApiError && err.status > 0) return `${title} could not be ${verb}. Try again; if it keeps failing, ask the practice administrator to check document storage.`;
  return `Could not reach the server, so the document was not ${verb}. Check your connection and try again.`;
}

async function fetchContent(documentId: string, download: boolean, fallbackName: string): Promise<{ blob: Blob; name: string }> {
  await checkAvailability(documentId);
  let res: Response;
  try {
    res = await fetch(contentUrl(documentId, download), { credentials: "include" });
  } catch {
    throw new ApiError(0, "network", "Could not reach the server.");
  }
  if (!res.ok) {
    if (res.status === 401) reportUnauthorized();
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const code = typeof body.error === "string" ? body.error : "unknown_error";
    const message = typeof body.message === "string" ? body.message : "";
    throw new ApiError(res.status, code, message, body);
  }
  return { blob: await res.blob(), name: fileNameFrom(res.headers.get("Content-Disposition")) ?? fallbackName };
}

/** The file name from `Content-Disposition` (`filename*=UTF-8''...` first, then `filename=`); null when absent or unreadable. */
export function fileNameFrom(header: string | null): string | null {
  if (!header) return null;
  const star = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(header);
  if (star) {
    try {
      return decodeURIComponent(star[1].trim());
    } catch (err) {
      if (!(err instanceof URIError)) throw err;
      return plainFileName(header);   // malformed percent-encoding: use the plain name instead
    }
  }
  return plainFileName(header);
}

function plainFileName(header: string): string | null {
  const plain = /filename\s*=\s*"?([^";]+)"?/.exec(header);
  return plain ? plain[1].trim() : null;
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), OBJECT_URL_LIFETIME_MS);
}
