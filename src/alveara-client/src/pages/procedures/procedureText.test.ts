import { describe, expect, it } from "vitest";
import { parseFee } from "./procedureText";

// ALV-N027 slice 6 Part E (O-E8c; section 9 Amendment 01, owner 2026-12-03): a numeric negative amount gets its own message; every other invalid text keeps its existing message.
const NEGATIVE = "The fee cannot be negative. Enter 0 for no charge.";
const FORMAT = "Enter an amount in dollars with at most two decimals, such as 95 or 95.50.";

describe("parseFee", () => {
  it.each(["-5", "-0.50", "$-5", " -1,000 "])("refuses the numeric negative amount %j with the negative-fee message", (text) => {
    expect(parseFee(text)).toEqual({ error: NEGATIVE });
  });
  it.each(["-abc", "-", "-5.123", "abc", "5.123", "--5"])("keeps the format message for %j", (text) => {
    expect(parseFee(text)).toEqual({ error: FORMAT });
  });
  it("boundary: zero is no charge, and the empty and too-large messages are unchanged", () => {
    expect(parseFee("0")).toEqual({ fee: 0 });
    expect(parseFee("$95.50")).toEqual({ fee: 95.5 });
    expect(parseFee("")).toEqual({ error: "A fee is required (enter 0 for no charge)." });
    expect(parseFee("1000000.01")).toEqual({ error: "A fee cannot be more than $1,000,000.00." });
  });
});
