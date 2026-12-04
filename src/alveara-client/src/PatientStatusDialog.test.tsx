import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { FakePatientServer, json, makePatient } from "./test/fakePatientServer";

/**
 * ALV-N027 S3-11 (Amendment A4 R03, F5 part 12, row 13): inactivating a patient in the shared confirmation, through the real <App /> against the fake patient
 * server. The dialog stays open while the call runs; a refusal is said once inside and can be retried; a conflict offers Reload inside (kept: the dialog stays
 * and confirms against the re-read version; gone: it closes and the page shows the patient inactive; failed: said inside, Reload again); after success focus
 * reaches the Reactivate patient button. Reactivation stays immediate.
 */
const A = "aaaaaaaa-0000-0000-0000-000000000001";
let server: FakePatientServer;
const header = () => screen.getByRole("region", { name: "Patient context" });
const ask = () => screen.getByRole("alertdialog", { name: "Deactivate Ann Lee?" });
const puts = () => server.callsTo("PUT", `/api/patients/${A}/active`);
const GUARANTOR = "This patient is the guarantor for 1 active patient. Give them another guarantor before deactivating.";

beforeEach(() => {
  server = new FakePatientServer();
  server.add(makePatient({ id: A, firstName: "Ann", lastName: "Lee" }));
  server.install();
});
afterEach(() => vi.unstubAllGlobals());

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  window.history.pushState({}, "", `/patients/${A}`);
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "Deactivate patient" }));
  return ask();
}

describe("row 13: inactivating a patient", () => {
  it("a refusal is said once inside the open dialog; Inactivate can be pressed again, and after success focus reaches Reactivate patient", async () => {
    server.fail(`PUT /api/patients/${A}/active`, json(409, { error: "guarantor_in_use", message: GUARANTOR }));
    const user = userEvent.setup();
    await openDialog(user);
    await user.click(within(ask()).getByRole("button", { name: "Deactivate patient" }));
    expect(await within(ask()).findByRole("alert")).toHaveTextContent("guarantor for 1 active patient");
    expect(screen.getAllByText(/guarantor for 1 active patient/)).toHaveLength(1);              // once, the page stays quiet
    expect(within(header()).queryByText("Inactive")).not.toBeInTheDocument();
    await user.click(within(ask()).getByRole("button", { name: "Deactivate patient" }));          // retry, now accepted
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() => expect(within(header()).getByText("Inactive")).toBeInTheDocument());
    expect(screen.getByText("Patient deactivated.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Reactivate patient" })).toHaveFocus());
    expect(puts()).toHaveLength(2);
  });

  it("a conflict offers Reload inside; when the patient is still active the dialog stays and confirms against the re-read version", async () => {
    const user = userEvent.setup();
    await openDialog(user);
    server.patients.get(A)!.version++;                                                            // someone else saved meanwhile
    await user.click(within(ask()).getByRole("button", { name: "Deactivate patient" }));
    expect(await within(ask()).findByText("Someone else changed this while you were editing")).toBeInTheDocument();
    expect(screen.getAllByText("Someone else changed this while you were editing")).toHaveLength(1);
    await user.click(within(ask()).getByRole("button", { name: "Reload current version" }));
    await waitFor(() => expect(within(ask()).queryByText("Someone else changed this while you were editing")).not.toBeInTheDocument());
    await user.click(within(ask()).getByRole("button", { name: "Deactivate patient" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(puts().map((c) => c.body?.rowVersion)).toEqual(["v1", "v2"]);
    await waitFor(() => expect(within(header()).getByText("Inactive")).toBeInTheDocument());
  });

  it("a conflict, then Reload finds the patient already inactive: the dialog closes and the page shows the current state", async () => {
    const user = userEvent.setup();
    await openDialog(user);
    const stored = server.patients.get(A)!;
    stored.version++;
    stored.isActive = false;                                                                       // someone else inactivated them
    await user.click(within(ask()).getByRole("button", { name: "Deactivate patient" }));
    await within(ask()).findByText("Someone else changed this while you were editing");
    await user.click(within(ask()).getByRole("button", { name: "Reload current version" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() => expect(within(header()).getByText("Inactive")).toBeInTheDocument());
    expect(await screen.findByRole("button", { name: "Reactivate patient" })).toBeInTheDocument();
    expect(puts()).toHaveLength(1);
  });

  it("a conflict, then a Reload that fails: said inside, and Reload can be pressed again", async () => {
    const user = userEvent.setup();
    await openDialog(user);
    server.patients.get(A)!.version++;
    await user.click(within(ask()).getByRole("button", { name: "Deactivate patient" }));
    await within(ask()).findByText("Someone else changed this while you were editing");
    server.fail(`GET /api/patients/${A}`, json(503, { error: "unavailable", message: "Unavailable." }));
    await user.click(within(ask()).getByRole("button", { name: "Reload current version" }));
    expect(await within(ask()).findByText("Could not reload. Check your connection and try again.")).toBeInTheDocument();
    expect(screen.getAllByText("Could not reload. Check your connection and try again.")).toHaveLength(1);
    await user.click(within(ask()).getByRole("button", { name: "Reload current version" }));
    await waitFor(() => expect(within(ask()).queryByRole("alert")).not.toBeInTheDocument());
    expect(ask()).toBeInTheDocument();
  });

  it("busy: while the call runs the dialog cannot be closed and Inactivate cannot be pressed again; one call", async () => {
    const user = userEvent.setup();
    await openDialog(user);
    expect(within(ask()).getByRole("button", { name: "Keep active" })).toHaveFocus();
    const release = server.hold(`PUT /api/patients/${A}/active`);
    await user.click(within(ask()).getByRole("button", { name: "Deactivate patient" }));
    await waitFor(() => expect(within(ask()).getByRole("button", { name: "Deactivate patient" })).toHaveAttribute("aria-busy", "true"));
    expect(within(ask()).getByRole("button", { name: "Keep active" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(ask()).toBeInTheDocument();
    release();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(puts()).toHaveLength(1);
  });

  it("Escape and Keep active close without a call", async () => {
    const user = userEvent.setup();
    await openDialog(user);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Deactivate patient" }));
    await user.click(within(ask()).getByRole("button", { name: "Keep active" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(puts()).toHaveLength(0);
  });

  it("reactivating stays immediate, with no confirmation", async () => {
    server.patients.get(A)!.isActive = false;
    const user = userEvent.setup();
    window.history.pushState({}, "", `/patients/${A}`);
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Reactivate patient" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0].body).toMatchObject({ isActive: true });
  });
});
