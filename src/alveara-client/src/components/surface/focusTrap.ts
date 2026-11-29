/**
 * ALV-N027 S3-11 (Amendment A4 R03, D-4): focus entry, containment and restoration for the shared surfaces (side panel, dialog).
 * Plain DOM helpers; no dependency.
 */

const FOCUSABLE = [
  "a[href]", "button:not([disabled])", "input:not([disabled]):not([type=hidden])", "select:not([disabled])", "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

const FIELD = "input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled])";

function visible(el: HTMLElement): boolean {
  return !el.closest("[hidden]");
}

/** The elements Tab can reach inside `root`, in document order. */
export function focusableIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(visible);
}

/** D-4: the first invalid field, else the first field, else the fallback (normally the surface title). */
export function initialFocusTarget(root: HTMLElement, fallback: HTMLElement | null): HTMLElement | null {
  const invalid = root.querySelector<HTMLElement>("[aria-invalid='true']");
  if (invalid && visible(invalid)) return invalid;
  const field = Array.from(root.querySelectorAll<HTMLElement>(FIELD)).find(visible);
  return field ?? fallback;
}

/** Keeps Tab and Shift+Tab inside `root`. Call from the surface's keydown handler; returns true when it moved focus. */
export function containTab(event: KeyboardEvent | React.KeyboardEvent, root: HTMLElement): boolean {
  if (event.key !== "Tab") return false;
  const items = focusableIn(root);
  if (items.length === 0) { event.preventDefault(); return true; }
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;
  if (event.shiftKey && (active === first || !root.contains(active))) { event.preventDefault(); last.focus(); return true; }
  if (!event.shiftKey && (active === last || !root.contains(active))) { event.preventDefault(); first.focus(); return true; }
  return false;
}

/** D-4: return focus to the opener if it is still on the page, else to the fallback element id (for example the list heading). */
export function restoreFocus(opener: HTMLElement | null, fallbackId?: string): void {
  // The body is not an opener: it is what the browser reports when the opener vanished as the surface opened.
  if (opener && opener !== document.body && opener.isConnected && typeof opener.focus === "function") { opener.focus(); return; }
  if (fallbackId) document.getElementById(fallbackId)?.focus();
}
