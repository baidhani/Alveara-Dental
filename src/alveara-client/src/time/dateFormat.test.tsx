import { describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { formatYmd, getRenderDateFormat, isDateFormat, printDate, setRenderDateFormat, subscribeDateFormat, useDateFormat, ymdOf } from "./dateFormat";

// ALV-N027 slice 8 step 2 (Amendment 01 A2, A5): the screen date format store and the one place that writes a date's day, month and year.

describe("formatYmd", () => {
  it("writes each format zero-padded, Latin digits", () => {
    const d = { year: 1985, month: 3, day: 14 };
    expect([formatYmd(d, "MDY"), formatYmd(d, "YMD"), formatYmd(d, "DMY")]).toEqual(["03/14/1985", "1985-03-14", "14/03/1985"]);
    const one = { year: 2030, month: 1, day: 4 };                                                  // one-digit day and month
    expect([formatYmd(one, "MDY"), formatYmd(one, "YMD"), formatYmd(one, "DMY")]).toEqual(["01/04/2030", "2030-01-04", "04/01/2030"]);
    expect(formatYmd({ year: 2024, month: 2, day: 29 }, "DMY")).toBe("29/02/2024");               // a leap day
  });

  it("uses the current format when none is given (MDY by default)", () => {
    expect(getRenderDateFormat()).toBe("MDY");
    expect(formatYmd({ year: 1985, month: 3, day: 14 })).toBe("03/14/1985");
    setRenderDateFormat("DMY");
    expect(formatYmd({ year: 1985, month: 3, day: 14 })).toBe("14/03/1985");
  });
});

describe("printDate (print and the named drill-label exception)", () => {
  it("is '4 Mar 1985' whatever the screen format", () => {
    for (const f of ["MDY", "YMD", "DMY"]) {
      setRenderDateFormat(f);
      expect([printDate({ year: 1985, month: 3, day: 4 }), printDate({ year: 2026, month: 11, day: 30 })]).toEqual(["4 Mar 1985", "30 Nov 2026"]);
    }
  });
});

describe("ymdOf and isDateFormat", () => {
  it("reads a real calendar day and refuses anything else", () => {
    expect(ymdOf("1985-03-14")).toEqual({ year: 1985, month: 3, day: 14 });
    expect(ymdOf("2030-01-14T09:00")).toEqual({ year: 2030, month: 1, day: 14 });                 // a practice-local date-time: its day
    expect([ymdOf("2023-02-29"), ymdOf("not a date"), ymdOf("")]).toEqual([null, null, null]);
  });

  it("accepts exactly the three codes", () => {
    expect(["MDY", "YMD", "DMY"].map(isDateFormat)).toEqual([true, true, true]);
    expect(["mdy", "MDY ", "", "ISO", null, undefined, 3].map(isDateFormat)).toEqual([false, false, false, false, false, false, false]);
  });
});

describe("the store", () => {
  it("turns anything but the three codes into MDY", () => {
    setRenderDateFormat("YMD");
    setRenderDateFormat("dmy");
    expect(getRenderDateFormat()).toBe("MDY");
    setRenderDateFormat("DMY");
    setRenderDateFormat(undefined);
    expect(getRenderDateFormat()).toBe("MDY");
  });

  it("notifies subscribers only when the value really changes", () => {
    const listener = vi.fn();
    const stop = subscribeDateFormat(listener);
    setRenderDateFormat("MDY");                                                                    // already MDY
    expect(listener).not.toHaveBeenCalled();
    setRenderDateFormat("DMY");
    setRenderDateFormat("DMY");
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    setRenderDateFormat("YMD");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("re-renders a component that uses useDateFormat(), and only on a change", () => {
    let renders = 0;
    function Shown() { renders++; useDateFormat(); return <p data-testid="d">{formatYmd({ year: 1985, month: 3, day: 14 })}</p>; }
    render(<Shown />);
    expect(screen.getByTestId("d")).toHaveTextContent("03/14/1985");
    const before = renders;
    act(() => setRenderDateFormat("MDY"));                                                         // no change: no re-render
    expect(renders).toBe(before);
    act(() => setRenderDateFormat("DMY"));
    expect(screen.getByTestId("d")).toHaveTextContent("14/03/1985");
  });
});
