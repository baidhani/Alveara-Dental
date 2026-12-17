import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isDocumentLeaving, isList, LEAVE_GRACE_MS, useWidgetLoad } from "./useWidgetLoad";

// ALV-N028 preflight G5 (U-115): a request cancelled because the whole document is unloading is not a widget failure; a real failure still is.
describe("useWidgetLoad: cancellation by leaving the document vs a real failure (U-115)", () => {
  afterEach(() => { window.dispatchEvent(new Event("pageshow")); vi.restoreAllMocks(); });

  function pending() {
    let reject!: (e: unknown) => void;
    const promise = new Promise<unknown[]>((_, r) => { reject = r; });
    return { load: () => promise, reject };
  }

  it("a fetch rejected while the page is being unloaded reports nothing and does not show the failed state", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { load, reject } = pending();
    const { result } = renderHook(() => useWidgetLoad(load, isList));
    window.dispatchEvent(new Event("pagehide"));
    expect(isDocumentLeaving()).toBe(true);
    await act(async () => { reject(new TypeError("Failed to fetch")); await Promise.resolve(); });
    expect(warn).not.toHaveBeenCalled();
    expect(result.current.state.kind).toBe("loading");
  });

  it("the same network error with the page still open is a real failure: warned and shown as failed", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { load, reject } = pending();
    const { result } = renderHook(() => useWidgetLoad(load, isList));
    expect(isDocumentLeaving()).toBe(false);
    await act(async () => { reject(new TypeError("Failed to fetch")); await Promise.resolve(); });
    await waitFor(() => expect(result.current.state.kind).toBe("failed"));
    expect(warn).toHaveBeenCalledWith("A dashboard widget could not be loaded", "TypeError");
  });

  it("the same interrupted widget loads again when the page is restored from the back/forward cache (owner check of 6cd2b11)", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    let calls = 0;
    let rejectFirst!: (e: unknown) => void;
    const load = () => {
      calls += 1;
      return calls === 1 ? new Promise<unknown[]>((_, r) => { rejectFirst = r; }) : Promise.resolve(["row"]);
    };
    const { result } = renderHook(() => useWidgetLoad(load, isList));
    window.dispatchEvent(new Event("pagehide"));
    await act(async () => { rejectFirst(new TypeError("Failed to fetch")); await Promise.resolve(); });
    expect(result.current.state.kind).toBe("loading");                       // interrupted, nothing reported
    const restored = new Event("pageshow") as PageTransitionEvent;
    Object.defineProperty(restored, "persisted", { value: true });
    await act(async () => { window.dispatchEvent(restored); });
    await waitFor(() => expect(result.current.state).toEqual({ kind: "loaded", data: ["row"] }));   // the same hook instance, not a new mount
    expect(calls).toBe(2);
  });

  it("a restore does not reload a widget that was not interrupted", async () => {
    let calls = 0;
    const load = () => { calls += 1; return Promise.resolve(["row"]); };
    const { result } = renderHook(() => useWidgetLoad(load, isList));
    await waitFor(() => expect(result.current.state.kind).toBe("loaded"));
    window.dispatchEvent(new Event("pagehide"));
    const restored = new Event("pageshow") as PageTransitionEvent;
    Object.defineProperty(restored, "persisted", { value: true });
    await act(async () => { window.dispatchEvent(restored); });
    expect(calls).toBe(1);
  });

  it("a page restored from the back/forward cache reports real failures again", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    window.dispatchEvent(new Event("pagehide"));
    window.dispatchEvent(new Event("pageshow"));
    const { load, reject } = pending();
    const { result } = renderHook(() => useWidgetLoad(load, isList));
    await act(async () => { reject(new TypeError("Failed to fetch")); await Promise.resolve(); });
    await waitFor(() => expect(result.current.state.kind).toBe("failed"));
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

// ALV-N028 G10 (Firefox): the order there is beforeunload, the fetch rejection, then pagehide - the request fails before pagehide
describe("useWidgetLoad: a request failed after beforeunload but before pagehide (Firefox order)", () => {
  afterEach(() => { vi.useRealTimers(); window.dispatchEvent(new Event("pageshow")); vi.restoreAllMocks(); });

  function pending() {
    let reject!: (e: unknown) => void;
    const promise = new Promise<unknown[]>((_, r) => { reject = r; });
    return { load: () => promise, reject };
  }

  it("is held, and nothing is reported when the page then unloads", async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { load, reject } = pending();
    const { result } = renderHook(() => useWidgetLoad(load, isList));
    window.dispatchEvent(new Event("beforeunload"));
    await act(async () => { reject(new TypeError("NetworkError when attempting to fetch resource.")); await Promise.resolve(); });
    window.dispatchEvent(new Event("pagehide"));
    await act(async () => { vi.advanceTimersByTime(LEAVE_GRACE_MS + 10); });
    expect(warn).not.toHaveBeenCalled();
    expect(result.current.state.kind).toBe("loading");
  });

  it("is reported as a failure after the grace time when the page stayed (navigation cancelled, e.g. the unsaved-changes prompt)", async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { load, reject } = pending();
    const { result } = renderHook(() => useWidgetLoad(load, isList));
    window.dispatchEvent(new Event("beforeunload"));
    await act(async () => { reject(new TypeError("NetworkError when attempting to fetch resource.")); await Promise.resolve(); });
    expect(warn).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(LEAVE_GRACE_MS + 10); });
    expect(warn).toHaveBeenCalledWith("A dashboard widget could not be loaded", "TypeError");
    expect(result.current.state.kind).toBe("failed");
  });

  it("after a stay, a later failure is reported at once again", async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const first = pending();
    renderHook(() => useWidgetLoad(first.load, isList));
    window.dispatchEvent(new Event("beforeunload"));
    await act(async () => { first.reject(new TypeError("x")); await Promise.resolve(); });
    await act(async () => { vi.advanceTimersByTime(LEAVE_GRACE_MS + 10); });
    const second = pending();
    const { result } = renderHook(() => useWidgetLoad(second.load, isList));
    await act(async () => { second.reject(new TypeError("y")); await Promise.resolve(); });
    expect(result.current.state.kind).toBe("failed");
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("is loaded again when the page is restored from the back/forward cache, and the held report never fires", async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    let calls = 0;
    let rejectFirst!: (e: unknown) => void;
    const load = () => { calls += 1; return calls === 1 ? new Promise<unknown[]>((_, r) => { rejectFirst = r; }) : Promise.resolve(["row"]); };
    const { result } = renderHook(() => useWidgetLoad(load, isList));
    window.dispatchEvent(new Event("beforeunload"));
    await act(async () => { rejectFirst(new TypeError("x")); await Promise.resolve(); });
    window.dispatchEvent(new Event("pagehide"));
    const restored = new Event("pageshow") as PageTransitionEvent;
    Object.defineProperty(restored, "persisted", { value: true });
    await act(async () => { window.dispatchEvent(restored); await Promise.resolve(); });
    await act(async () => { vi.advanceTimersByTime(LEAVE_GRACE_MS + 10); });
    expect(result.current.state).toEqual({ kind: "loaded", data: ["row"] });
    expect(calls).toBe(2);
    expect(warn).not.toHaveBeenCalled();
  });
});

// ALV-N028 G10 (branded Edge): the page is cached with the request still pending - it neither answers nor fails
describe("useWidgetLoad: a request still pending when the page is cached (Edge)", () => {
  afterEach(() => { window.dispatchEvent(new Event("pageshow")); vi.restoreAllMocks(); });

  it("loads again on restore with one new request, and the old request's late answer is ignored", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    let calls = 0;
    let resolveFirst!: (v: unknown[]) => void;
    let firstSignal!: AbortSignal;
    const load = (signal: AbortSignal) => { calls += 1; if (calls === 1) { firstSignal = signal; return new Promise<unknown[]>((r) => { resolveFirst = r; }); } return Promise.resolve(["fresh"]); };
    const { result } = renderHook(() => useWidgetLoad(load, isList));
    window.dispatchEvent(new Event("pagehide"));                               // no rejection: the request is frozen with the page
    const restored = new Event("pageshow") as PageTransitionEvent;
    Object.defineProperty(restored, "persisted", { value: true });
    await act(async () => { window.dispatchEvent(restored); });
    await waitFor(() => expect(result.current.state).toEqual({ kind: "loaded", data: ["fresh"] }));
    expect(calls).toBe(2);
    expect(firstSignal.aborted).toBe(true);                                   // the old request is cancelled
    await act(async () => { resolveFirst(["stale"]); await Promise.resolve(); });
    expect(result.current.state).toEqual({ kind: "loaded", data: ["fresh"] });
    expect(warn).not.toHaveBeenCalled();
  });

  it("a widget that had already loaded is not reloaded by hiding and restoring the page", async () => {
    let calls = 0;
    const load = () => { calls += 1; return Promise.resolve(["row"]); };
    const { result } = renderHook(() => useWidgetLoad(load, isList));
    await waitFor(() => expect(result.current.state.kind).toBe("loaded"));
    window.dispatchEvent(new Event("pagehide"));
    const restored = new Event("pageshow") as PageTransitionEvent;
    Object.defineProperty(restored, "persisted", { value: true });
    await act(async () => { window.dispatchEvent(restored); });
    expect(calls).toBe(1);
  });
});


