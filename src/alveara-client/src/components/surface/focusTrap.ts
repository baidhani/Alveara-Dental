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
  if (opener && opener !== document.body && opener.isConnected && typeof opener.focus === "function") {
    if (!isDisabled(opener)) { opener.focus(); return; }
    focusWhenEnabled(opener, fallbackId);
    return;
  }
  if (fallbackId) document.getElementById(fallbackId)?.focus();
}

const ENABLE_WAIT_MS = 3000;

function isDisabled(el: HTMLElement): boolean {
  return (el as HTMLButtonElement).disabled === true || el.getAttribute("aria-disabled") === "true";
}

/**
 * ALV-N027 S3-11 (found in A4 F2c): screens that disable every action while a save is pending close the surface before the opener is enabled again, and a disabled
 * button cannot take focus. Focus goes to the fallback (or stays put) at once, so it is never lost; when the opener is enabled again within ENABLE_WAIT_MS and the
 * user has not moved focus elsewhere meanwhile, focus moves to the opener. The watch always ends (enabled, removed, or the time is up).
 */
function focusWhenEnabled(opener: HTMLElement, fallbackId?: string): void {
  const fallback = fallbackId ? document.getElementById(fallbackId) : null;
  fallback?.focus();
  const parked = document.activeElement;
  if (typeof MutationObserver === "undefined") return;
  const observer = new MutationObserver(() => {
    if (!opener.isConnected) { stop(); return; }
    if (isDisabled(opener)) return;
    stop();
    if (document.activeElement === parked || document.activeElement === document.body) opener.focus();
  });
  const timer = setTimeout(() => stop(), ENABLE_WAIT_MS);
  function stop() { observer.disconnect(); clearTimeout(timer); }
  observer.observe(opener, { attributes: true, attributeFilter: ["disabled", "aria-disabled"] });
}

/**
 * ALV-N027 S3-11 (A4 F5): after a successful save the row may move to another list (a resolved alert) or lose the button that opened the dialog; once the update
 * has rendered, if focus is nowhere (the body, or a node that left the page) it goes to the given heading.
 */
export function focusHeadingIfLost(headingId: string): void {
  window.setTimeout(() => {
    const active = document.activeElement;
    if (!active || active === document.body || !active.isConnected) document.getElementById(headingId)?.focus();
  }, 0);
}
