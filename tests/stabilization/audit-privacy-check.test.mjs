// ALV-N028 A-H1 (owner decision 2026-12-15, W47): the prescription walkthrough's "never the contents" audit check reads only content fields, so a random id
// beginning with 500 passes, while a dose or medication stored in any content field still fails. Synthetic entries shaped like the W47 audit entry.
import { test } from "node:test";
import assert from "node:assert/strict";
import { auditContent, wholeNumber } from "../../src/alveara-client/e2e/support/auditPrivacy.mjs";

const CLINICAL = /Amoxicillin|Penicillin|Latex|food/;
const leaks = (entry) => CLINICAL.test(auditContent(entry)) || wholeNumber(500).test(auditContent(entry));
const entry = (over = {}) => ({
  id: "5004dc78-1f2e-4a3b-9c8d-7e6f5a4b3c2d", eventType: "PrescriptionRecorded", targetUserAccountId: "8fbe69cf-70d8-4719-a73b-ec73df0158e2",
  performedByUserAccountId: "25b76883-1f97-46dd-a7c0-d50012345678", details: "Prescription recorded.", timestampUtc: "2026-12-15T19:24:35.5001234Z",
  entityType: "Prescription", reason: null, correlationId: "500a1b2c-3d4e-4f5a-8b6c-7d8e9f0a1b2c", performedByName: "Dr. Test", targetName: null,
  historyEntryId: null, subjectName: null, formerOwnerName: null, newOwnerName: null, ...over,
});

test("A-H1 W47: identifiers and the timestamp that contain 500 are not read as a dose", () => {
  assert.equal(leaks(entry()), false);
  assert.match(JSON.stringify(entry()), /500/, "the old whole-entry check would have failed on this entry");
});

test("A-H1 W47: a dose stored as bare 500, as 500 mg or as 500mg in a content field fails", () => {
  for (const details of ["Dose 500", "500 mg three times daily", "dose=500mg", "500"]) assert.equal(leaks(entry({ details })), true, details);
  assert.equal(leaks(entry({ reason: "500" })), true);
  assert.equal(leaks(entry({ performedByName: "x 500 mg" })), true);
});

test("A-H1 W47: a medication, allergy or instruction value in any content field fails", () => {
  for (const [k, v] of [["details", "Amoxicillin"], ["reason", "Penicillin allergy"], ["subjectName", "Latex"], ["targetName", "with food"]]) assert.equal(leaks(entry({ [k]: v })), true, `${k}=${v}`);
});

test("A-H1 W47: fail closed - an id-named field whose value is not a GUID is still checked", () => {
  assert.equal(leaks(entry({ historyEntryId: "500 mg" })), true);
  assert.equal(leaks(entry({ id: "Amoxicillin" })), true);
});

test("A-H1 W47: other numbers containing 500 are not doses", () => {
  for (const details of ["Quantity 1500", "5000 units", "Refills 0; quantity 21"]) assert.equal(leaks(entry({ details })), false, details);
});

// U-134 (owner decision 2026-12-15): the PrescriptionIssued check (Amoxicillin, patient Ann, dose 250) reads the same content fields.
const ISSUE = /Amoxicillin|Ann/;
const issueLeaks = (e) => ISSUE.test(auditContent(e)) || wholeNumber(250).test(auditContent(e));
const issuedEntry = (over = {}) => entry({ id: "250e8a1c-4b3d-4f2a-9e1b-0c7d6a5f4e3b", eventType: "PrescriptionIssued", details: "Prescription issued.",
  correlationId: "2500c1d2-e3f4-4a5b-8c6d-7e8f9a0b1c2d", timestampUtc: "2026-12-15T19:25:00.2501234Z", ...over });

test("A-H1 U-134: an issue audit id beginning with 250 is not read as a dose", () => {
  assert.equal(issueLeaks(issuedEntry()), false);
  assert.match(JSON.stringify(issuedEntry()), /250/, "the old whole-record check would have failed on this entry");
});

test("A-H1 U-134: a leaked bare 250, a formatted dose, the medication or the patient in a content field fails", () => {
  for (const details of ["250", "Dose 250", "250 mg", "250mg twice daily"]) assert.equal(issueLeaks(issuedEntry({ details })), true, details);
  assert.equal(issueLeaks(issuedEntry({ subjectName: "Ann Walker" })), true);
  assert.equal(issueLeaks(issuedEntry({ reason: "Amoxicillin" })), true);
  assert.equal(issueLeaks(issuedEntry({ historyEntryId: "250 mg" })), true);
});
