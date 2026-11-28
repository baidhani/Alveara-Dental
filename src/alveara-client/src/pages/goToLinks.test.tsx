import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

// ALV-N027 (F-200): every message that sends the user to another tab carries a "Go to ..." link to that tab's own address.
const cases: [string, RegExp][] = [
  ["src/pages/diagnosis/DiagnosesPanel.tsx", /SafeLink to=\{`\/patients\/\$\{patient\.id\}\/clinical`\}>Go to Clinical notes</],
  ["src/pages/odontogram/OdontogramPanel.tsx", /SafeLink to=\{`\/patients\/\$\{patient\.id\}\/treatment-plan`\}>Go to Treatment plan</],
  ["src/pages/safety/DocumentPicker.tsx", /SafeLink to=\{`\/patients\/\$\{patientId\}\/documents`\}>Go to Documents</],
  ["src/pages/treatmentplan/TreatmentPlanForm.tsx", /SafeLink to=\{`\/patients\/\$\{patientId\}\/diagnoses`\}>Go to Diagnoses</],
  ["src/pages/configuration/AvailabilityTab.tsx", /SafeLink to="\/admin\/configuration\?tab=providers">Go to Providers</],
];

describe("Go to links (F-200)", () => {
  it.each(cases)("%s links to the tab it names", (file, link) => {
    expect(readFileSync(`${process.cwd()}/${file}`, "utf-8")).toMatch(link);
  });
});
