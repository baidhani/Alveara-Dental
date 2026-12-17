import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// ALV-N028 G5 (U-002): the clinical save line is sticky everywhere (ALV-005-C01) except on the odontogram, where it sat over the teeth once the page was scrolled
describe("the odontogram save line", () => {
  const odontogram = readFileSync(`${process.cwd()}/src/pages/odontogram/Odontogram.css`, "utf-8");
  const clinical = readFileSync(`${process.cwd()}/src/pages/clinical/Clinical.css`, "utf-8");

  it("is in the page flow on the odontogram", () => {
    expect(odontogram).toMatch(/\.alv-odonto > \.alv-clinical__status \{[^}]*position: static;/);
  });

  it("stays sticky on the other clinical screens", () => {
    expect(clinical).toMatch(/\.alv-clinical__status \{[^}]*position: sticky;/);
  });
});
