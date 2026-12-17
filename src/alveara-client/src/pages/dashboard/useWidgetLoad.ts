import { useCallback, useEffect, useState } from "react";

/** ALV-N027 Amendment A3 R02 section 3.6: every widget request is bounded by this timeout. */
export const WIDGET_TIMEOUT_MS = 10_000;

/** A response whose shape is not the declared contract (an older or misbehaving server). The widget shows its failed state; the rest of the page is unaffected. */
export class WidgetContractViolation extends Error {
  constructor() { super("The response did not have the expected shape."); this.name = "ContractViolation"; }
}

/** Shape checks for the dashboard's three responses (contract enforcement at the boundary: never render a body the code cannot read). */
export const isList = (data: unknown): boolean => Array.isArray(data);
export const isPage = (data: unknown): boolean => typeof data === "object" && data !== null && Array.isArray((data as { items?: unknown }).items);
export const isCountedPage = (data: unknown): boolean => isPage(data) && typeof (data as { total?: unknown }).total === "number";

/**
 * ALV-N028 preflight G5 (U-115): a full-page navigation (a link outside the app, a reload, a test's page.goto) unloads the document while widget requests are in flight;
 * the browser cancels them and fetch rejects with a TypeError before React unmounts anything. That is the page being left, not a widget failure. The flag is set on
 * `pagehide` and cleared on `pageshow` (a page restored from the back/forward cache loads again normally).
 */
let documentLeaving = false;
/**
 * ALV-N028 G10 (Firefox): Firefox cancels the requests BEFORE `pagehide` - the order is beforeunload, the fetch rejection, then pagehide - so by the time the
 * request fails the flag above is not set yet. `beforeunload` therefore marks the page as possibly leaving. It is only a hint: a navigation can still be cancelled
 * (the unsaved-changes prompt, useUnsavedChangesWarning, lets the person stay), so a request that fails under the hint is held for LEAVE_GRACE_MS and reported
 * as a failure after all if the page did not unload by then. A page that did unload never runs that timer; one restored from the back/forward cache clears the hint.
 */
let leavingHint = false;
export const LEAVE_GRACE_MS = 2_000;
if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", () => { leavingHint = true; });
  window.addEventListener("pagehide", () => { documentLeaving = true; });
  window.addEventListener("pageshow", () => { documentLeaving = false; leavingHint = false; });
}
/** Whether the document is being unloaded (test hook and the hook's own check). */
export const isDocumentLeaving = () => documentLeaving;

export type WidgetLoad<T> = { kind: "loading" } | { kind: "loaded"; data: T } | { kind: "failed" };

/**
 * Loads one widget's data on its own: an explicit timeout through an AbortController, an abort when the page is left (a late response is ignored), no automatic retry and no
 * polling. `retry` sends exactly one new request. A failure is reported as "failed", never as empty data. `load` must be stable (wrap it in useCallback).
 */
export function useWidgetLoad<T>(load: (signal: AbortSignal) => Promise<T>, isValid: (data: unknown) => boolean): { state: WidgetLoad<T>; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<WidgetLoad<T>>({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    // Owner check of 6cd2b11: a request cut off by the document unloading leaves the widget "loading"; if the browser restores this same page from the
    // back/forward cache, that widget sends exactly one new request (a widget that was not interrupted is left alone).
    let interrupted = false;
    const onRestore = () => { if (interrupted && live) { interrupted = false; setAttempt((n) => n + 1); } };
    // ALV-N028 G10 (branded Edge): Edge can put the page in the back/forward cache with the request still pending - it neither answers nor fails, so the catch
    // below never marks it interrupted and the widget would stay "Loading…" until its timeout. A request still unsettled when the page is hidden counts as
    // interrupted too; the restore then sends one new request and the effect's cleanup cancels the old one (its late answer is ignored).
    let settled = false;
    const onHide = () => { if (!settled) interrupted = true; };
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onRestore);
    const timer = setTimeout(() => controller.abort(), WIDGET_TIMEOUT_MS);
    let held: ReturnType<typeof setTimeout> | undefined;
    const report = (err: unknown) => {
      console.warn("A dashboard widget could not be loaded", err instanceof Error ? err.name : "unknown");
      setState({ kind: "failed" });
    };
    setState({ kind: "loading" });
    load(controller.signal)
      .then((data) => {
        if (!isValid(data)) throw new WidgetContractViolation();
        if (live) setState({ kind: "loaded", data });
      })
      .catch((err: unknown) => {
        if (!live) return; // the widget was unmounted: nothing to report
        if (documentLeaving) { interrupted = true; return; } // the whole document is unloading (U-115): a cancellation, reloaded if the page is restored
        if (leavingHint) {                                   // G10: Firefox fails the request before pagehide; hold it, and report it if the page stayed
          interrupted = true;
          held = setTimeout(() => {
            if (!live || !interrupted || documentLeaving) return;   // unmounted, already reloaded on restore, or the page did leave
            interrupted = false;
            leavingHint = false;
            report(err);
          }, LEAVE_GRACE_MS);
          return;
        }
        report(err);
      })
      .finally(() => { settled = true; clearTimeout(timer); });
    return () => { live = false; clearTimeout(timer); clearTimeout(held); controller.abort(); window.removeEventListener("pageshow", onRestore); window.removeEventListener("pagehide", onHide); };
  }, [load, attempt]); // eslint-disable-line react-hooks/exhaustive-deps -- isValid is a module-level shape check

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, retry };
}
