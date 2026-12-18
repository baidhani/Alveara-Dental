import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { App } from "./App";
import { FakePatientServer, json, makePatient } from "./test/fakePatientServer";

/**
 * ALV-N042: the prescriptions URLs through the real <App /> (router, shell, auth, workspace): one Prescriptions tab; the composer URLs mount the composer only for people holding ManagePrescriptions (effective
 * permission - the fake session's role is "FrontDesk", so nothing keys on a role name); a reader on a composer URL is sent to the list (replace) before any draft is asked for; no ViewPrescriptions keeps the
 * existing denial; and the retired "Write a prescription" URL replaces itself with the list.
 */
const A = "aaaaaaaa-0000-0000-0000-000000000001";
const READ = ["ViewPatientRecords", "ViewPrescriptions"];
const WRITE = [...READ, "ManagePrescriptions"];

const options = {
  doseUnits: ["mg"], doseTypingCeilings: { mg: 5000 }, frequencies: ["Once daily"], quantityUnits: ["tablet"], quantityTypingCeiling: 1000, refillsMax: 12, instructionsMax: 500, medicationMax: 200, reasonMax: 500,
  decisionSupportConfigured: false, decisionSupportMessage: "Drug interaction checking and clinical dose-appropriateness checking are not configured in this application.",
  doseLimitation: "The dose is checked for its form only.", quantityLimitation: "The quantity is checked for its form only.", allergyLimitation: "This check compares names only.",
};
const summary = { patientId: A, asOfUtc: "2030-01-01T10:00:00Z", activeAlertCount: 0, activeAllergyCount: 0, currentMedicationCount: 0, highestSeverity: null, openClearanceCount: 0, unacknowledgedAlertCount: 0, needsAttentionCount: 0, gaps: [] };
const draft = { id: "d1", patientId: A, medication: "Amoxicillin", doseValue: 500, doseUnit: "mg", frequency: "Once daily", instructions: null, quantityValue: null, quantityUnit: null, refills: null, reviewNote: null,
  status: "Draft", supersedesPrescriptionId: null, finalizedPrescriptionId: null, discardedReason: null, safetyFingerprint: "fp1", createdByName: "Dr. Okafor", createdAtUtc: "2030-02-01T10:00:00Z",
  updatedByName: "Dr. Okafor", updatedAtUtc: "2030-02-01T10:00:00Z", rowVersion: "rv1" };
const safetyCheck = { fingerprint: "fp1", changedSinceAcknowledged: false, added: [], removed: [], assessment: null, reviewRequired: false, reviewProblem: null };

class PrescribingServer extends FakePatientServer {
  rxCalls: string[] = [];
  protected async handleExtra(path: string, method: string): Promise<Response | null> {
    if (!/prescri|\/safety/.test(path)) return null;
    this.rxCalls.push(`${method} ${path}`);
    if (path === "/api/prescription-workflow/options") return json(200, options);
    if (path.endsWith("/safety/summary")) return json(200, summary);
    if (path.endsWith("/safety")) return json(200, { patientId: A, asOfUtc: summary.asOfUtc, entries: [], resolved: [], clearances: [], gaps: [], summary });
    if (path.endsWith("/prescription-drafts")) return json(200, { patientId: A, drafts: [draft] });
    if (path.endsWith("/prescription-records")) return json(200, { patientId: A, prescriptions: [] });
    if (path === "/api/prescription-drafts/d1") return json(200, { draft, safety: safetyCheck });
    return json(200, {});
  }
}

let server: PrescribingServer;
beforeEach(() => {
  server = new PrescribingServer();
  server.add(makePatient({ id: A, firstName: "Ann", lastName: "Lee" }));
  server.install();
});
afterEach(() => vi.unstubAllGlobals());

function open(path: string, permissions: string[]) {
  server.permissions = permissions;
  window.history.pushState({}, "", path);
  return render(<App />);
}
const draftRequests = () => server.rxCalls.filter((c) => c.includes("/api/prescription-drafts") || c.endsWith("/prescription-drafts"));

describe("the Prescriptions tab", () => {
  it("is one tab - no 'Write a prescription' - and draws no sub-tab row for its group", async () => {
    open(`/patients/${A}/prescriptions`, WRITE);
    await screen.findByRole("heading", { name: "Prescriptions", level: 2 });
    expect(screen.getByRole("tab", { name: "Prescriptions" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Write a prescription" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tablist", { name: "Prescriptions sections" })).not.toBeInTheDocument();
  });
});

describe("the composer URLs", () => {
  it("open the composer for anyone holding ManagePrescriptions, whatever the role is called", async () => {
    open(`/patients/${A}/prescriptions/drafts/d1`, WRITE);
    expect(await screen.findByRole("form", { name: "Prescription composer" })).toBeInTheDocument();
    expect(screen.getByLabelText("Medication")).toHaveValue("Amoxicillin");
  });

  for (const sub of ["new", "drafts/d1"]) {
    it(`send a reader from prescriptions/${sub} to the list (replace) without asking for any draft`, async () => {
      const before = window.history.length;
      open(`/patients/${A}/prescriptions/${sub}`, READ);
      await screen.findByText("You can read and print these but your role cannot prescribe.");
      expect(window.location.pathname).toBe(`/patients/${A}/prescriptions`);
      expect(window.history.length).toBe(before + 1);                                                    // only the test's own push: the redirect replaced it
      expect(draftRequests()).toEqual([]);
      expect(screen.queryByRole("form", { name: "Prescription composer" })).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Medication")).not.toBeInTheDocument();
    });

    it(`keep the existing denial at prescriptions/${sub} for someone without ViewPrescriptions`, async () => {
      open(`/patients/${A}/prescriptions/${sub}`, ["ViewPatientRecords", "ManagePrescriptions"]);
      await waitFor(() => expect(screen.getByText(/don't have permission/i)).toBeInTheDocument());
      expect(draftRequests()).toEqual([]);
      expect(screen.queryByRole("form", { name: "Prescription composer" })).not.toBeInTheDocument();
    });
  }
});

describe("the retired composer URL", () => {
  for (const [who, permissions] of [["a writer", WRITE], ["a reader", READ]] as const) {
    it(`replaces itself with the list for ${who}`, async () => {
      const before = window.history.length;
      open(`/patients/${A}/prescription-composer`, [...permissions]);
      await screen.findByRole("heading", { name: "Prescriptions", level: 2 });
      expect(window.location.pathname).toBe(`/patients/${A}/prescriptions`);
      expect(window.history.length).toBe(before + 1);
    });
  }

  it("keeps the existing denial for someone without ViewPrescriptions", async () => {
    open(`/patients/${A}/prescription-composer`, ["ViewPatientRecords"]);
    await waitFor(() => expect(screen.getByText(/don't have permission/i)).toBeInTheDocument());
  });
});
