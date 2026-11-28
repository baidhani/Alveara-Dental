import { describe, it, expect } from "vitest";
import { MONEY_FORMAT_MESSAGE, parseMoney } from "./moneyInput";
import { invalidAllocationBoxes } from "./billingLedgerView";

describe("parseMoney (ALV-N027, U-014: refuse on save)", () => {
  it.each([["25", 25], ["25.5", 25.5], ["25.00", 25], [" $1200.75 ", 1200.75], ["0", 0], ["0.01", 0.01]])("accepts %s", (text, value) => {
    expect(parseMoney(text)).toBe(value);
  });
  it("treats an empty box as empty, not invalid", () => {
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("   ")).toBeNull();
  });
  it.each(["abc", "12a", "1,200.00", "1.234", "1.", ".5", "--5", "$", "5$", "1e3", "Infinity", "-5"])("refuses %s", (text) => {
    expect(parseMoney(text)).toBe("invalid");
  });
  it("accepts a negative amount only where it is allowed (adjustments)", () => {
    expect(parseMoney("-12.50", { allowNegative: true })).toBe(-12.5);
    expect(parseMoney("-$3", { allowNegative: true })).toBe(-3);
    expect(parseMoney("-12.50")).toBe("invalid");
  });
  it("says what to type", () => {
    expect(MONEY_FORMAT_MESSAGE).toBe("Enter an amount in dollars and cents, like 25.00");
  });
});

describe("invalidAllocationBoxes", () => {
  const charges = [{ entryNumber: 1, label: "A", open: 10 }, { entryNumber: 2, label: "B", open: 20 }, { entryNumber: 3, label: "C", open: 5 }] as never;
  it("names only the per-charge boxes that hold something other than dollars and cents", () => {
    expect(invalidAllocationBoxes(charges, { 1: "abc", 2: "12.50", 3: "" })).toEqual({ 1: MONEY_FORMAT_MESSAGE });
  });
});
