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
    const timer = setTimeout(() => controller.abort(), WIDGET_TIMEOUT_MS);
    setState({ kind: "loading" });
    load(controller.signal)
      .then((data) => {
        if (!isValid(data)) throw new WidgetContractViolation();
        if (live) setState({ kind: "loaded", data });
      })
      .catch((err: unknown) => {
        if (!live) return; // the page was left: nothing to report
        console.warn("A dashboard widget could not be loaded", err instanceof Error ? err.name : "unknown");
        setState({ kind: "failed" });
      })
      .finally(() => clearTimeout(timer));
    return () => { live = false; clearTimeout(timer); controller.abort(); };
  }, [load, attempt]); // eslint-disable-line react-hooks/exhaustive-deps -- isValid is a module-level shape check

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, retry };
}
