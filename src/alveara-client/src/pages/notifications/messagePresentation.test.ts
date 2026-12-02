import { describe, it, expect } from "vitest";
import { namesWithMore, sentRowText } from "./messagePresentation";

/** ALV-N027 slice 5 (Addendum 02 §4): the first three names in the server's order, then "+k"; readers likewise; ids never used as text. */
const r = (name: string, read = false) => ({ userId: `id-${name}`, name, readAtUtc: read ? "2030-01-01T10:00:00Z" : null });

describe("namesWithMore", () => {
  it("shows up to three names, then +k, in the order given", () => {
    expect(namesWithMore([])).toBe("");
    expect(namesWithMore(["Ana"])).toBe("Ana");
    expect(namesWithMore(["Ana", "Ben", "Cy"])).toBe("Ana, Ben, Cy");
    expect(namesWithMore(["Ana", "Ben", "Cy", "Di", "Ed"])).toBe("Ana, Ben, Cy +2");
  });
});

describe("sentRowText", () => {
  it("names recipients and readers, first three then +k", () => {
    expect(sentRowText({ recipients: [r("Ana")], recipientCount: 1, readCount: 0 })).toBe("to Ana · read by nobody yet");
    expect(sentRowText({ recipients: [r("Ana", true), r("Ben"), r("Cy")], recipientCount: 3, readCount: 1 })).toBe("to Ana, Ben, Cy · read by Ana");
    expect(sentRowText({ recipients: ["Ana", "Ben", "Cy", "Di", "Ed"].map((n) => r(n, n !== "Ed")), recipientCount: 5, readCount: 4 })).toBe("to Ana, Ben, Cy +2 · read by Ana, Ben, Cy +1");
  });
  it("never shows an id", () => {
    expect(sentRowText({ recipients: [r("Ana", true)], recipientCount: 1, readCount: 1 })).not.toContain("id-");
  });
  it("falls back to the counts when the server sent no recipients", () => {
    expect(sentRowText({ recipients: [], recipientCount: 2, readCount: 1 })).toBe("to 2, read by 1");
  });
});
