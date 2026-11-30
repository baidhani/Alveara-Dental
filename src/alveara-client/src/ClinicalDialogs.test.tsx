import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { FakeClinicalServer } from "./test/fakeClinicalServer";
import { json, makePatient } from "./test/fakePatientServer";

/**
 * ALV-N027 S3-11 (Amendment A4 R03, F5, rows 85a, 86, 89; owner rules 2026-11-29): the clinical record's and the encounter's dialogs - Reload reconciliation (kept,
 * gone, failed), message routing (once, inside, page quiet, no stale message in another dialog), dirty state with Keep editing, the one busy announcement and focus.
 */
const A = "aaaaaaaa-0000-0000-0000-000000000001";
let server: FakeClinicalServer;
const open = (path: string) => { window.history.pushState({}, "", path); return render(<App />); };
const card = (name: string) => screen.getByRole("region", { name: `Record: ${name}` });
const pageStatus = () => screen.getAllByRole("status").find((el) => el.className.includes("alv-clinical__status"))!;
const BANNER = "Someone else changed this while you were editing";

beforeEach(() => {
  server = new FakeClinicalServer();
  server.add(makePatient({ id: A, firstName: "Ann", lastName: "Lee" }));
  server.install();
});
afterEach(() => vi.unstubAllGlobals());

async function openRecord() {
  open(`/patients/${A}/clinical`);
  await screen.findByRole("heading", { name: "Clinical record" });
}

describe("clinical record dialogs (row 85a)", () => {
  async function staleStatus() {
    const item = server.record.addItem(A, { kind: "Allergy", name: "Penicillin" });
    const user = userEvent.setup();
    await openRecord();
    await user.click(within(card("Allergies")).getByRole("button", { name: "Change status of Penicillin" }));
    const dialog = within(screen.getByRole("dialog", { name: "Change status of Penicillin" }));
    await user.selectOptions(dialog.getByLabelText("Status of Penicillin"), "Resolved");
    await user.type(dialog.getByLabelText("Reason (optional)"), "Tolerated");
    item.v++;                                                                                   // someone else changed it meanwhile
    await user.click(dialog.getByRole("button", { name: "Save status" }));
    expect(await dialog.findByText("Not saved: someone else changed this record.")).toBeInTheDocument();
    expect(screen.getAllByText(BANNER)).toHaveLength(1);                                       // once, inside the dialog
    expect(dialog.getByText(BANNER)).toBeInTheDocument();
    expect(pageStatus()).not.toHaveTextContent("Not saved");                                    // the page stays quiet
    return { item, user, dialog };
  }

  it("Reload, still possible: the dialog stays with what was entered, the conflict clears, and the retry uses the refreshed version", async () => {
    const { item, user, dialog } = await staleStatus();
    await user.click(dialog.getByRole("button", { name: /Reload/ }));
    await waitFor(() => expect(screen.queryByText(BANNER)).not.toBeInTheDocument());
    expect(dialog.getByLabelText("Status of Penicillin")).toHaveValue("Resolved");
    expect(dialog.getByLabelText("Reason (optional)")).toHaveValue("Tolerated");
    await user.click(dialog.getByRole("button", { name: "Save status" }));
    expect(await screen.findByText("Penicillin is now resolved.")).toBeInTheDocument();
    expect(server.callsToClinical("POST", "/status").at(-1)!.body).toMatchObject({ status: "Resolved", rowVersion: `i${item.v - 1}` });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(within(card("Allergies")).getByRole("button", { name: "Change status of Penicillin" })).toHaveFocus();   // the opener is still there
  });

  it("Reload, no longer possible: someone removed it - the dialog closes, the record is current and the page says why", async () => {
    const { item, user, dialog } = await staleStatus();
    item.removed = true;
    await user.click(dialog.getByRole("button", { name: /Reload/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(within(card("Allergies")).queryByText("Penicillin")).not.toBeInTheDocument();
    expect(pageStatus()).toHaveTextContent("This can no longer be done: it was changed by someone else in the meantime. What is shown is the current record.");
  });

  it("Reload fails: the dialog stays with its values, says so inside and keeps Reload as the retry", async () => {
    const { user, dialog } = await staleStatus();
    server.failClinical(`GET /api/patients/${A}/clinical-record`, json(500, { error: "server_error", message: "boom" }));
    await user.click(dialog.getByRole("button", { name: /Reload/ }));
    expect(await dialog.findByText("Could not reload. Check your connection and try again.")).toBeInTheDocument();
    expect(dialog.getByLabelText("Status of Penicillin")).toHaveValue("Resolved");
    expect(dialog.getByText(BANNER)).toBeInTheDocument();
    expect(pageStatus()).not.toHaveTextContent("Could not reload");
    await user.click(dialog.getByRole("button", { name: /Reload/ }));
    await waitFor(() => expect(screen.queryByText("Could not reload. Check your connection and try again.")).not.toBeInTheDocument());
  });

  it("no stale message carries into another dialog, and the page shows the conflict again after the dialog closes", async () => {
    server.record.addItem(A, { kind: "Medication", name: "Lisinopril" });
    const { user } = await staleStatus();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getAllByText(BANNER)).toHaveLength(1);                                       // normal page routing resumes with the conflict
    await user.click(within(card("Medications")).getByRole("button", { name: "Change status of Lisinopril" }));
    const other = within(screen.getByRole("dialog", { name: "Change status of Lisinopril" }));
    expect(other.queryByText(BANNER)).not.toBeInTheDocument();                                  // the other dialog starts clean
    expect(other.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("dirty state: a changed status or a typed reason makes Escape ask, and Keep editing keeps it", async () => {
    server.record.addItem(A, { kind: "Allergy", name: "Latex" });
    const user = userEvent.setup();
    await openRecord();
    await user.click(within(card("Allergies")).getByRole("button", { name: "Change status of Latex" }));
    const status = within(screen.getByRole("dialog", { name: "Change status of Latex" }));
    await user.selectOptions(status.getByLabelText("Status of Latex"), "Resolved");
    await user.keyboard("{Escape}");
    await user.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(status.getByLabelText("Status of Latex")).toHaveValue("Resolved");
    await user.click(status.getByRole("button", { name: "Cancel" }));                           // Cancel asks too; discard to move on
    await user.click(screen.getByRole("button", { name: "Discard changes" }));

    await user.click(within(card("Allergies")).getByRole("button", { name: "Entered in error: Latex" }));
    const remove = within(screen.getByRole("dialog", { name: "Entered in error: Latex" }));
    await user.type(remove.getByLabelText("Why was it entered in error?"), "Wrong patient");
    await user.keyboard("{Escape}");
    await user.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(remove.getByLabelText("Why was it entered in error?")).toHaveValue("Wrong patient");
  });

  it("busy: Saving… once, inside the dialog (not on the page), no close and no second send; after a removal focus is on the record heading", async () => {
    server.record.addItem(A, { kind: "Allergy", name: "Latex" });
    const user = userEvent.setup();
    await openRecord();
    await user.click(within(card("Allergies")).getByRole("button", { name: "Entered in error: Latex" }));
    const dialog = within(screen.getByRole("dialog", { name: "Entered in error: Latex" }));
    await user.type(dialog.getByLabelText("Why was it entered in error?"), "Wrong patient");
    const release = server.hold("POST /api/clinical-record/items/");
    await user.click(dialog.getByRole("button", { name: "Remove as entered in error" }));
    expect(await dialog.findByText("Saving…")).toBeInTheDocument();
    expect(screen.getAllByText("Saving…")).toHaveLength(1);
    expect(dialog.getByRole("button", { name: "Remove as entered in error" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Entered in error: Latex" })).toBeInTheDocument();
    release();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("heading", { name: "Clinical record" })).toHaveFocus());
  });
});

describe("encounter dialogs (rows 86, 89)", () => {
  const reading = (id: string) => ({ id, measuredAtUtc: "2026-10-03T10:00:00Z", systolicMmHg: 120, diastolicMmHg: 80, pulseBpm: 70, respirationsPerMinute: null, temperatureC: null, oxygenSaturationPercent: null,
    weightKg: null, heightCm: null, note: null, createdAtUtc: "2026-10-03T10:00:00Z", recordedByName: "Dr. Okafor", isVoided: false, voidedAtUtc: null, voidedByName: null, voidReason: null, key: `k-${id}` });

  async function openWithReading() {
    const e = server.addEncounter(A);
    server.encounters.get(e.id)!.vitals.push(reading("v1"));
    const user = userEvent.setup();
    open(`/patients/${A}/clinical/${e.id}`);
    await screen.findByRole("heading", { name: /^Encounter on/ });
    await user.click(await screen.findByRole("button", { name: /^Void the reading measured/ }));
    const dialog = within(screen.getByRole("dialog", { name: /^Void the reading measured/ }));
    return { e, user, dialog };
  }

  it("vitals void: a typed reason makes Escape ask and Keep editing keeps it; a stale void keeps the conflict inside; Reload keeps the reason", async () => {
    const { e, user, dialog } = await openWithReading();
    await user.type(dialog.getByLabelText("Why is this reading being voided?"), "Wrong patient");
    await user.keyboard("{Escape}");
    await user.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(dialog.getByLabelText("Why is this reading being voided?")).toHaveValue("Wrong patient");
    server.touch(e.id);
    await user.click(dialog.getByRole("button", { name: "Void reading" }));
    expect(await dialog.findByText(BANNER)).toBeInTheDocument();
    expect(screen.getAllByText(BANNER)).toHaveLength(1);
    expect(pageStatus()).not.toHaveTextContent("Not saved");
    await user.click(dialog.getByRole("button", { name: /Reload/ }));
    await waitFor(() => expect(screen.queryByText(BANNER)).not.toBeInTheDocument());
    expect(dialog.getByLabelText("Why is this reading being voided?")).toHaveValue("Wrong patient");
    await user.click(dialog.getByRole("button", { name: "Void reading" }));
    expect(await screen.findByText("Voided", { selector: "span" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("heading", { name: "Vital signs" })).toHaveFocus());   // its Void button is gone
  });

  it("vitals void, no longer possible after Reload: someone voided it - the dialog closes and the page says why", async () => {
    const { e, user, dialog } = await openWithReading();
    await user.type(dialog.getByLabelText("Why is this reading being voided?"), "Wrong patient");
    server.touch(e.id);
    await user.click(dialog.getByRole("button", { name: "Void reading" }));
    await dialog.findByText(BANNER);
    Object.assign(server.encounters.get(e.id)!.vitals[0], { isVoided: true, voidedByName: "Hana Hygienist", voidReason: "Duplicate" });
    await user.click(dialog.getByRole("button", { name: /Reload/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(pageStatus()).toHaveTextContent("This can no longer be done: it was changed by someone else in the meantime.");
  });

  it("vitals void, Reload fails: the dialog stays with the reason and says so inside", async () => {
    const { e, user, dialog } = await openWithReading();
    await user.type(dialog.getByLabelText("Why is this reading being voided?"), "Wrong patient");
    server.touch(e.id);
    await user.click(dialog.getByRole("button", { name: "Void reading" }));
    await dialog.findByText(BANNER);
    server.failClinical(`GET /api/encounters/${e.id}`, json(500, { error: "server_error", message: "boom" }));
    await user.click(dialog.getByRole("button", { name: /Reload/ }));
    expect(await dialog.findByText("Could not reload. Check your connection and try again.")).toBeInTheDocument();
    expect(dialog.getByLabelText("Why is this reading being voided?")).toHaveValue("Wrong patient");
  });

  it("vitals void busy: Saving… once, inside; no close meanwhile", async () => {
    const { e, user, dialog } = await openWithReading();
    await user.type(dialog.getByLabelText("Why is this reading being voided?"), "Wrong patient");
    const release = server.hold(`POST /api/encounters/${e.id}/vitals/`);
    await user.click(dialog.getByRole("button", { name: "Void reading" }));
    expect(await dialog.findByText("Saving…")).toBeInTheDocument();
    expect(screen.getAllByText("Saving…")).toHaveLength(1);
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: /^Void the reading measured/ })).toBeInTheDocument();
    release();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("template: a chosen template makes Escape ask and Keep editing keeps it; Saving… once while it applies; then focus is on the Notes heading", async () => {
    server.record.addTemplate({ name: "SOAP note" });
    const e = server.addEncounter(A);
    const user = userEvent.setup();
    open(`/patients/${A}/clinical/${e.id}`);
    await screen.findByRole("heading", { name: /^Encounter on/ });
    await user.click(await screen.findByRole("button", { name: "Start from a template…" }));
    const dialog = within(screen.getByRole("dialog", { name: "Start from a template" }));
    await user.selectOptions(dialog.getByLabelText("Start from a template"), "SOAP note");
    await user.keyboard("{Escape}");
    await user.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect((dialog.getByLabelText("Start from a template") as HTMLSelectElement).selectedOptions[0].textContent).toBe("SOAP note");
    const release = server.hold(`POST /api/encounters/${e.id}/template`);
    await user.click(dialog.getByRole("button", { name: "Use template" }));
    expect(await dialog.findByText("Saving…")).toBeInTheDocument();
    expect(screen.getAllByText("Saving…")).toHaveLength(1);
    release();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("heading", { name: "Notes" })).toHaveFocus());
  });
});
