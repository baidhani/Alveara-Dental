import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// ALV-N027 slice 6 Part F (PD-34; owner 2026-12-03): the interface copy changed in Part F says "Deactivate"/"Deactivated", never "Inactivate". The guard is scoped to those files and to copy only:
// a standalone word with a space beside it (a sentence, a label, a title). Identifiers stay allowed: API paths ("/api/.../inactivate"), the stored value "Inactivated", a mode name such as
// "inactivate", import paths and component names. The Audit Log and stored records are not scanned (their raw values are unchanged by design).
const CHANGED_COPY = [
  "components/ConfigEntityPanel.tsx", "pages/configuration/PeopleTabs.tsx", "pages/configuration/StaffLoginDialogs.tsx", "pages/ConfigurationHubPage.tsx",
  "pages/documents/DocumentEntries.tsx", "pages/documents/DocumentInactivateForm.tsx", "pages/forms/TemplateEditor.tsx", "pages/notifications/NotificationsPage.tsx",
  "pages/PatientInactivateDialog.tsx", "pages/PatientStatusSection.tsx", "pages/procedures/ProcedureRow.tsx",
];
const SRC = path.resolve(__dirname, "..");

function copyWithOldWord(file: string): string[] {
  const text = readFileSync(path.join(SRC, file), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")          // block and JSX comments
    .replace(/(^|\s)\/\/.*$/gm, "$1")           // line and end-of-line comments
    .replace(/^.*console\.(warn|error|log|info)\(.*$/gm, "");   // developer log lines are not interface copy
  // A standalone word (not part of a camel-case identifier) with a space on either side is copy; a quoted single value, a path or an identifier is not.
  const found: string[] = [];
  for (const m of text.matchAll(/(?<![A-Za-z_./])([Ii]nactivat(?:e|ed|ing|ion))(?![A-Za-z_])/g)) {
    const before = text[m.index - 1] ?? "", after = text[m.index + m[0].length] ?? "";
    if (/function\s$/.test(text.slice(Math.max(0, m.index - 9), m.index))) continue;   // a function name
    if (after === "(") continue;                                                         // a call
    if (before === " " || after === " ") found.push(text.slice(Math.max(0, m.index - 30), m.index + m[0].length + 30).replace(/\s+/g, " "));
  }
  return found;
}

describe("Part F wording guard (changed interface copy only)", () => {
  it.each(CHANGED_COPY)("%s has no Inactivate wording in its copy", (file) => {
    expect(copyWithOldWord(file)).toEqual([]);
  });
});
