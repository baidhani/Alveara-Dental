import { describe, expect, it } from "vitest";
import {
  oneYearAfter, periodStart, scheduleDraftOf, scheduleFields, scheduleProblems, shuffleEffectiveDate, weekDayOf, weekStartDates,
} from "./themeScheduleDraft";
import type { ScheduleDraft } from "./themeScheduleDraft";

// ALV-N029: the editor's date rules and save body. 2030-01-14 is a Monday; "today" is Wednesday 2030-01-16.
const TODAY = "2030-01-16";
const two = [
  { kind: "Bundled" as const, bundledKey: "teal-doodle", addedImageId: null, displayMode: "Tile" as const },
  { kind: "Bundled" as const, bundledKey: "blue-doodle", addedImageId: null, displayMode: "Fill" as const },
];
const draft = (over: Partial<ScheduleDraft> = {}): ScheduleDraft => ({ ...scheduleDraftOf(undefined), mode: "Scheduled", rotation: two, startDate: "2030-01-17", ...over });

describe("themeScheduleDraft (ALV-N029)", () => {
  it("defaults to Manual when the server sends no schedule", () => {
    expect(scheduleDraftOf(undefined)).toEqual({ mode: "Manual", period: "Daily", order: "Sequential", weekStartDay: "Monday", startDate: null, rotation: [], newRandomOrder: false });
  });

  it("names weekdays, the date one year ahead (29 Feb -> 28 Feb) and only week-start days within a year", () => {
    expect([weekDayOf("2030-01-14"), weekDayOf("2030-01-20"), weekDayOf("2031-01-01")]).toEqual(["Monday", "Sunday", "Wednesday"]);
    expect([oneYearAfter("2030-01-16"), oneYearAfter("2028-02-29")]).toEqual(["2031-01-16", "2029-02-28"]);
    const mondays = weekStartDates(TODAY, "Monday");
    expect(mondays[0]).toBe("2030-01-21");
    expect(mondays.every((d) => weekDayOf(d) === "Monday")).toBe(true);
    expect(mondays[mondays.length - 1] <= "2031-01-16").toBe(true);
    expect(mondays).toHaveLength(52);
    expect(weekStartDates(TODAY, "Wednesday")[0]).toBe(TODAY);                                  // today itself when it is the week-start day
  });

  it("says when Shuffle again takes effect: the next day, the next week-start day, or the start date before the rotation starts", () => {
    expect(shuffleEffectiveDate(draft({ startDate: "2030-01-10" }), TODAY)).toBe("2030-01-17");
    expect(shuffleEffectiveDate(draft({ period: "Weekly", weekStartDay: "Monday", startDate: "2030-01-07" }), TODAY)).toBe("2030-01-21");
    expect(shuffleEffectiveDate(draft({ startDate: "2030-02-01" }), TODAY)).toBe("2030-02-01");
    expect(periodStart("2030-01-20", "Weekly", "Monday")).toBe("2030-01-14");
    expect(shuffleEffectiveDate(draft({ startDate: null }), TODAY)).toBeNull();
  });

  it("refuses what the server would refuse: list size, missing, past, far or non-week-start dates; an unchanged passed date is kept", () => {
    const saved = draft();
    expect(scheduleProblems(draft(), saved, TODAY)).toEqual([]);
    expect(scheduleProblems(draft({ rotation: [two[0]] }), saved, TODAY)).toEqual(["Choose 2 to 12 backgrounds for the rotation."]);
    expect(scheduleProblems(draft({ startDate: null }), saved, TODAY)).toEqual(["Choose the date the rotation starts."]);
    expect(scheduleProblems(draft({ startDate: "2030-01-15" }), saved, TODAY)).toEqual(["The start date cannot be before today."]);
    expect(scheduleProblems(draft({ startDate: "2031-01-17" }), saved, TODAY)).toEqual(["The start date can be at most one year ahead."]);
    expect(scheduleProblems(draft({ period: "Weekly", startDate: "2030-01-22" }), saved, TODAY)).toEqual(["A weekly rotation must start on a Monday."]);
    const passed = draft({ startDate: "2030-01-02" });
    expect(scheduleProblems(passed, passed, TODAY)).toEqual([]);                                  // unchanged: kept even though it has passed
    expect(scheduleProblems(draft({ mode: "Manual", rotation: [] }), saved, TODAY)).toEqual([]);
  });

  it("sends nothing for an unchanged schedule, only the mode for Manual, and the full schedule otherwise (unchanged start date as null)", () => {
    const saved = draft();
    expect(scheduleFields(saved, saved)).toEqual({});
    expect(scheduleFields({ ...saved, mode: "Manual" }, saved)).toEqual({ mode: "Manual" });
    expect(scheduleFields({ ...saved, order: "Random", newRandomOrder: true }, saved)).toEqual({
      mode: "Scheduled", period: "Daily", order: "Random", rotation: two, weekStartDay: null, startDate: null, newRandomOrder: true,
    });
    expect(scheduleFields({ ...saved, period: "Weekly", startDate: "2030-01-21" }, saved)).toMatchObject({ weekStartDay: "Monday", startDate: "2030-01-21" });
    expect(scheduleFields({ ...saved, newRandomOrder: true }, saved)).not.toHaveProperty("newRandomOrder");   // only with Random
  });
});
