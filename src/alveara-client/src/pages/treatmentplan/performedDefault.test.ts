import { describe, expect, it } from "vitest";
import type { CompletionReadiness, ItemReadiness } from "../../services/completionApi";
import { localInputValue } from "./completionReviewRules";
import { setRenderZone } from "../../time/practiceTime";
import { DST_TIME, ENTER_TIME, ceilSecond, instantsForLocal, performedConflict, proposePerformed } from "./performedDefault";

// ALV-N028 U-135 (owner Option A, 2026-12-15): the performed-time default and its conflict explanation, with synthetic times (America/Chicago, UTC-6 in December).
const ZONE = "America/Chicago";
const item = (itemId: string, itemNumber: number, acceptedAtUtc: string | null): ItemReadiness => ({
  itemId, itemNumber, procedureCode: `P-${itemNumber}`, procedureDescription: "x", toothKey: null, surface: null, ready: true, notReadyReason: null, chartEffect: "NotApplicable",
  chartMatches: 0, billable: false, fee: 0, chargeExists: false, legacyCompleted: false, acceptedAtUtc,
});
const readiness = (serverTimeUtc: string | null, items: ItemReadiness[]): CompletionReadiness => ({ planId: "p", rowVersion: "R", items, providers: [], encounters: [], serverTimeUtc });
const all = (r: CompletionReadiness) => new Set(r.items.map((i) => i.itemId));

describe("the reproduced fractional-second boundary", () => {
  // acceptance recorded at 20:08:21.400Z; the server answers the readiness at 20:08:21.250Z (its clock is earlier than the acceptance only by the
  // request's own time, which is the W23 shape) and the form would have opened at 20:08:21.900Z on a workstation in step with the server
  const r = readiness("2026-12-15T20:08:21.250Z", [item("a", 1, "2026-12-15T20:08:21.400Z")]);

  it("the old default (the workstation moment cut to the second) is earlier than the acceptance", () => {
    setRenderZone(ZONE);
    try {
      const old = localInputValue(new Date("2026-12-15T20:08:21.900Z"));
      expect(old).toBe("2026-12-15T14:08:21");
      expect(performedConflict(old, r, all(r), ZONE)).toMatch(/^Procedure 1 was recorded as accepted after the time entered.*2026-12-15 14:08:22 or later/);
    } finally { setRenderZone(null); }
  });

  it("the corrected default is the acceptance rounded up to the next whole second, and it is not in conflict", () => {
    const p = proposePerformed(r, all(r), ZONE);
    expect(p).toEqual({ value: "2026-12-15T14:08:22", problem: null });
    expect(performedConflict(p.value, r, all(r), ZONE)).toBeNull();
  });

  it("a whole-second acceptance is not moved", () => {
    expect(ceilSecond(Date.parse("2026-12-15T20:08:22.000Z"))).toBe(Date.parse("2026-12-15T20:08:22.000Z"));
    expect(proposePerformed(readiness("2026-12-15T20:08:20.000Z", [item("a", 1, "2026-12-15T20:08:22.000Z")]), new Set(["a"]), ZONE).value).toBe("2026-12-15T14:08:22");
  });
});

describe("the workstation clock does not matter", () => {
  // the proposal takes no workstation time at all: whatever the browser clock says, the same readiness gives the same default
  const r = readiness("2026-12-15T20:10:05.700Z", [item("a", 1, "2026-12-15T20:08:21.400Z")]);
  it("uses the server time (rounded up) when it is later than every acceptance", () => {
    expect(proposePerformed(r, all(r), ZONE).value).toBe("2026-12-15T14:10:06");
  });
});

describe("several selected procedures", () => {
  const r = readiness("2026-12-15T20:08:20.000Z", [item("a", 1, "2026-12-15T20:08:21.400Z"), item("b", 2, "2026-12-15T20:08:24.010Z"), item("c", 3, null)]);
  it("the latest acceptance among the SELECTED procedures decides", () => {
    expect(proposePerformed(r, new Set(["a", "b", "c"]), ZONE).value).toBe("2026-12-15T14:08:25");
    expect(proposePerformed(r, new Set(["a", "c"]), ZONE).value).toBe("2026-12-15T14:08:22");
    expect(proposePerformed(r, new Set(["c"]), ZONE).value).toBe("2026-12-15T14:08:20");
  });
  it("a conflict names the procedure whose acceptance is latest", () => {
    expect(performedConflict("2026-12-15T14:08:23", r, new Set(["a", "b"]), ZONE)).toMatch(/^Procedure 2 .*2026-12-15 14:08:25 or later/);
    expect(performedConflict("2026-12-15T14:08:23", r, new Set(["a"]), ZONE)).toBeNull();
  });
});

describe("round trip through the practice-local form", () => {
  it("a local time maps back to one instant, none in a spring-forward gap, two in a fall-back overlap", () => {
    expect(instantsForLocal("2026-12-15T14:08:22", ZONE)).toEqual([Date.parse("2026-12-15T20:08:22Z")]);
    expect(instantsForLocal("2026-03-08T02:30:00", ZONE)).toEqual([]);
    expect(instantsForLocal("2026-11-01T01:30:00", ZONE)).toEqual([Date.parse("2026-11-01T06:30:00Z"), Date.parse("2026-11-01T07:30:00Z")]);
    expect(instantsForLocal("not a time", ZONE)).toEqual([]);
  });
  it("a default that falls in an overlap is not offered: the person is asked to enter the time", () => {
    const r = readiness("2026-11-01T06:30:00.300Z", [item("a", 1, null)]);
    expect(proposePerformed(r, all(r), ZONE)).toEqual({ value: "", problem: DST_TIME });
  });
  it("without the server time or a practice zone there is no default", () => {
    expect(proposePerformed(readiness(null, [item("a", 1, null)]), new Set(["a"]), ZONE)).toEqual({ value: "", problem: ENTER_TIME });
    expect(proposePerformed(readiness("2026-12-15T20:08:20Z", [item("a", 1, null)]), new Set(["a"]), null)).toEqual({ value: "", problem: ENTER_TIME });
  });
  it("an entered time in a gap or overlap, or incomplete, is left to the server to explain", () => {
    const r = readiness("2026-11-01T06:00:00Z", [item("a", 1, "2026-11-01T08:00:00Z")]);
    expect(performedConflict("2026-11-01T01:30:00", r, all(r), ZONE)).toBeNull();
    expect(performedConflict("", r, all(r), ZONE)).toBeNull();
  });
});
