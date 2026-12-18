import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { App } from "./App";
import { patientWorkspaceTabs } from "./app/patientWorkspaceTabs";
import { moduleRegistry } from "./app/moduleRegistry";
import { signedInSession } from "./test/signedInSession";

const jsonResponse = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

function signInAs(role: string, permissions: string[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation((url: string) =>
      Promise.resolve(
        String(url).includes("/api/auth/permissions")
          ? jsonResponse(signedInSession({ username: "user-1", role, permissions, sessionExpiresAtUtc: new Date(Date.now() + 1800000).toISOString() }))
          : String(url).startsWith("/api/patients") ? jsonResponse([]) : jsonResponse({ status: "ok" })
      )
    )
  );
}

afterEach(() => vi.unstubAllGlobals());

/**
 * ALV-003-C01: the patient pages and their nav links follow the permissions (the server re-checks them on every call).
 * STORY-003's own route tests stay in App.patientRoute.test.tsx, unchanged.
 */
describe("Patients routes", () => {
  it("a clinical user can open Patients (search) but not Register Patient", async () => {
    signInAs("Dentist", ["ViewPatientRecords"]);
    window.history.pushState({}, "", "/patients");

    render(<App />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Patients" })).toBeInTheDocument());
    expect(screen.getByRole("link", { name: "Patients" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Register patient" })).not.toBeInTheDocument();
  });

  it("a user without ViewPatientRecords gets neither the Patients link nor the page nor a patient workspace URL", async () => {
    signInAs("Unassigned", []);
    window.history.pushState({}, "", "/patients");

    render(<App />);

    await waitFor(() => expect(screen.getByText(/don't have permission/i)).toBeInTheDocument());
    expect(screen.queryByRole("link", { name: "Patients" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Patient context" })).not.toHaveTextContent("Find a patient");
  });

  it("a patient workspace URL is denied without ViewPatientRecords", async () => {
    signInAs("Unassigned", []);
    window.history.pushState({}, "", "/patients/aaaaaaaa-0000-0000-0000-000000000001/household");

    render(<App />);

    await waitFor(() => expect(screen.getByText(/don't have permission/i)).toBeInTheDocument());
    expect(screen.queryByRole("navigation", { name: "Patient workspace sections" })).not.toBeInTheDocument();
  });

  it("only one of Patients / Register Patient is highlighted at a time", async () => {
    signInAs("FrontDesk", ["RegisterPatients", "ViewPatientRecords"]);
    window.history.pushState({}, "", "/patients/register");

    render(<App />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Register patient" })).toBeInTheDocument());
    expect(screen.getByRole("link", { name: "Register patient" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Patients" })).not.toHaveAttribute("aria-current");
  });
});

describe("module registries", () => {
  it("the patient workspace lists only tabs that exist (no placeholders for later modules)", () => {
    // ALV-N010 added the Forms tab and STORY-005 the Clinical tab through this extension point; each is permission-gated and nothing else was added.
    expect(patientWorkspaceTabs.map((t) => t.id)).toEqual(["details", "household", "history", "forms", "documents", "clinical", "safety", "odontogram", "perio", "diagnoses", "treatment-plan", "prescriptions", "appointments", "follow-ups", "external-cases", "billing"]);   // ALV-N027 (F-083): Appointments
    expect(patientWorkspaceTabs.find((t) => t.id === "appointments")?.requiredPermission).toBe("ViewSchedule");
    expect(patientWorkspaceTabs.find((t) => t.id === "forms")?.requiredPermission).toBe("ViewSignedForms");
    expect(patientWorkspaceTabs.find((t) => t.id === "documents")?.requiredPermission).toBe("ViewDocuments"); // STORY-010
    expect(patientWorkspaceTabs.find((t) => t.id === "clinical")?.requiredPermission).toBe("ViewClinicalDocumentation");
    expect(patientWorkspaceTabs.find((t) => t.id === "safety")?.requiredPermission).toBe("ViewClinicalDocumentation"); // ALV-N011
    expect(patientWorkspaceTabs.find((t) => t.id === "prescriptions")?.requiredPermission).toBe("ViewPrescriptions"); // STORY-016
    expect(patientWorkspaceTabs.find((t) => t.id === "prescription-composer")).toBeUndefined(); // ALV-N042: the "Write a prescription" tab is retired (one Prescriptions page)
    expect(patientWorkspaceTabs.find((t) => t.id === "follow-ups")?.requiredPermission).toBe("ViewFollowUps"); // STORY-009
    expect(patientWorkspaceTabs.find((t) => t.id === "odontogram")?.requiredPermission).toBe("ViewClinicalDocumentation"); // STORY-006
    expect(patientWorkspaceTabs.find((t) => t.id === "perio")?.requiredPermission).toBe("ViewClinicalDocumentation"); // STORY-012
    expect(patientWorkspaceTabs.find((t) => t.id === "diagnoses")?.requiredPermission).toBe("ViewClinicalDocumentation"); // STORY-013
    expect(patientWorkspaceTabs.find((t) => t.id === "billing")?.requiredPermission).toBe("ViewBilling"); // STORY-007
    expect(new Set(patientWorkspaceTabs.map((t) => t.path)).size).toBe(patientWorkspaceTabs.length);
  });

  it("the Patients and Register Patient nav entries are gated by the right permissions", () => {
    expect(moduleRegistry.find((m) => m.id === "patients")?.requiredPermission).toBe("ViewPatientRecords");
    expect(moduleRegistry.find((m) => m.id === "register-patient")?.requiredPermission).toBe("RegisterPatients");
    expect(moduleRegistry.find((m) => m.id === "document-settings")?.requiredPermission).toBe("ManageDocumentSettings"); // STORY-010
    expect(moduleRegistry.find((m) => m.id === "document-storage")?.requiredPermission).toBe("ManageDocumentStorage"); // ALV-010-C01
  });
});
