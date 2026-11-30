import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { FakeFlowServer } from "./test/fakeFlowServer";
import { json } from "./test/fakePatientServer";
import type { PatientFlowState } from "./services/schedulingApi";

/**
 * ALV-N027 S3-11 (Amendment A4 R03 F5 part 13, row 28; owner 2026-11-30): undo check-in and keep despite blocked time from a Visit board card ask in a modal
 * dialog named with the patient AND the appointment's time, so two visits of one patient are told apart. Through the real <App /> against the visit fake: a
 * typed reason makes closing ask; a refusal and a conflict are said once, inside; Reload is kept / gone / failed; while it saves the dialog cannot close; on
 * success the card moves and focus follows it to its heading (after the dialog has closed, never onto a card being removed); Cancel returns to the button.
 */
const DAY = "2030-01-14";
const ALL = ["ViewPatientRecords", "ViewSchedule", "ViewSignedForms", "UpdateVisitFlow", "UpdateChairsideFlow", "ReassignAppointmentProvider"];
const CONFLICT = "Someone else changed this while you were editing";

let server: FakeFlowServer;

beforeEach(() => {
  server = new FakeFlowServer();
  server.serverNow = "2030-01-14T14:59:30.000Z";
  server.permissions = ALL;
  server.install();
});
afterEach(() => vi.unstubAllGlobals());

function visit(start: string, flow: PatientFlowState, name = "Ann Lee") {
  const a = server.seed({ start, patientName: name, flowState: flow });
  a.patientId = "pat-ann";
  return a;
}
async function openBoard() {
  window.history.pushState({}, "", "/flow");
  render(<App />);
  fireEvent.change(await screen.findByLabelText("Date"), { target: { value: DAY } });
  await waitFor(() => expect(screen.getByRole("region", { name: /^Scheduled \(/ })).toBeInTheDocument());
}
const card = (id: string) => document.querySelector(`[data-visit="${id}"]`) as HTMLElement;
const column = (name: RegExp) => screen.getByRole("region", { name });
const undoPosts = (id: string) => server.callsToSchedule("POST", "/api/visits").filter((c) => c.url === `/api/visits/${id}/undo-check-in`);
const dialog = () => screen.getByRole("dialog", { name: /^Undo check-in for Ann Lee, 09:30/ });

async function openUndo(flow: PatientFlowState = "CheckedIn") {
  const a = visit(`${DAY}T09:30`, flow);
  await openBoard();
  await userEvent.click(within(card(a.id)).getByRole("button", { name: "Undo check-in Ann Lee" }));
  return a;
}

describe("row 28: the reason dialog", () => {
  it("is a modal dialog named with the patient and the time; two visits of one patient get different names", async () => {
    const later = visit(`${DAY}T14:00`, "CheckedIn");
    const a = await openUndo();
    expect(dialog()).toHaveAttribute("aria-modal", "true");
    expect(dialog()).toHaveAccessibleName(/^Undo check-in for Ann Lee, 09:30–10:30\?$/);
    await userEvent.click(within(dialog()).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(within(card(a.id)).getByRole("button", { name: "Undo check-in Ann Lee" })).toHaveFocus());   // back on the card's button
    await userEvent.click(within(card(later.id)).getByRole("button", { name: "Undo check-in Ann Lee" }));
    expect(screen.getByRole("dialog")).toHaveAccessibleName(/^Undo check-in for Ann Lee, 14:00–15:00\?$/);
  });

  it("a typed reason makes Escape and Cancel ask; Keep editing keeps it; Discard sends nothing; an empty reason is said inside", async () => {
    const a = await openUndo();
    await userEvent.click(within(dialog()).getByRole("button", { name: "Undo check-in" }));
    expect(within(dialog()).getByRole("alert")).toHaveTextContent("Give a reason.");
    await userEvent.type(within(dialog()).getByLabelText("Reason (required)"), "Wrong patient");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(within(dialog()).getByLabelText("Reason (required)")).toHaveValue("Wrong patient");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Cancel" }));
    await userEvent.click(await screen.findByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(undoPosts(a.id)).toHaveLength(0);
  });

  it("a refusal is said once inside and the reason stays; the retry succeeds, the dialog closes, the card moves and focus is on its heading", async () => {
    const a = await openUndo();
    server.failSchedule(`POST /api/visits/${a.id}/undo-check-in`, json(409, { error: "undo_check_in_too_late", message: "A check-in can be undone only before the patient is seated." }));
    await userEvent.type(within(dialog()).getByLabelText("Reason (required)"), "Wrong patient");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Undo check-in" }));
    expect(await within(dialog()).findByRole("alert")).toHaveTextContent(/undone only before the patient is seated/);
    expect(screen.getAllByText(/undone only before the patient is seated/)).toHaveLength(1);       // the card and the page stay quiet
    expect(within(dialog()).getByLabelText("Reason (required)")).toHaveValue("Wrong patient");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Undo check-in" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(within(column(/^Confirmed \(1\)$/)).getByRole("heading", { name: "Ann Lee" })).toHaveFocus());
    expect(screen.getByText(/^Ann Lee is no longer checked in\./)).toBeInTheDocument();
    expect(undoPosts(a.id)).toHaveLength(1);   // the fake answers an injected refusal before it records the call
  });

  it("a conflict, then Reload while undo is still offered: the dialog stays with the reason although the card moved column, and the retry uses the new version", async () => {
    const a = await openUndo();
    await userEvent.type(within(dialog()).getByLabelText("Reason (required)"), "Wrong patient");
    server.moveBehindTheScenes(a.id, "Ready");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Undo check-in" }));
    expect(await within(dialog()).findByText(CONFLICT)).toBeInTheDocument();
    expect(screen.getAllByText(CONFLICT)).toHaveLength(1);
    await userEvent.click(within(dialog()).getByRole("button", { name: /Reload/ }));
    await waitFor(() => expect(within(column(/^Ready \(1\)$/)).getByRole("heading", { name: "Ann Lee" })).toBeInTheDocument());
    await waitFor(() => expect(screen.queryByText(CONFLICT)).not.toBeInTheDocument());
    expect(within(dialog()).getByLabelText("Reason (required)")).toHaveValue("Wrong patient");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Undo check-in" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(undoPosts(a.id).map((c) => c.body?.rowVersion)).toEqual(["a1", "a2"]);
  });

  it("a conflict, then Reload when undo is no longer offered: the dialog closes and the board shows the visit as it is", async () => {
    const a = await openUndo();
    await userEvent.type(within(dialog()).getByLabelText("Reason (required)"), "Wrong patient");
    server.moveBehindTheScenes(a.id, "Seated");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Undo check-in" }));
    await within(dialog()).findByText(CONFLICT);
    await userEvent.click(within(dialog()).getByRole("button", { name: /Reload/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(within(column(/^Seated \(1\)$/)).getByRole("heading", { name: "Ann Lee" })).toBeInTheDocument());
    expect(undoPosts(a.id)).toHaveLength(1);
  });

  it("a conflict, then a Reload that fails: said inside, Reload again works and never re-sends the undo", async () => {
    const a = await openUndo();
    await userEvent.type(within(dialog()).getByLabelText("Reason (required)"), "Wrong patient");
    server.moveBehindTheScenes(a.id, "Ready");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Undo check-in" }));
    await within(dialog()).findByText(CONFLICT);
    server.failSchedule(`GET /api/appointments/${a.id}`, json(503, { error: "unavailable" }));
    await userEvent.click(within(dialog()).getByRole("button", { name: /Reload/ }));
    expect(await within(dialog()).findByText("Could not reload the visit. Check your connection and try again.")).toBeInTheDocument();
    await userEvent.click(within(dialog()).getByRole("button", { name: "Reload current version" }));
    await waitFor(() => expect(within(dialog()).queryByRole("alert")).not.toBeInTheDocument());
    expect(within(dialog()).getByLabelText("Reason (required)")).toHaveValue("Wrong patient");
    expect(undoPosts(a.id)).toHaveLength(1);
  });

  it("busy: while the undo saves, Escape does not close and Cancel is off; one call", async () => {
    const a = await openUndo();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const inner = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if ((init?.method ?? "GET") === "POST" && String(url).endsWith(`/api/visits/${a.id}/undo-check-in`)) await gate;
      return inner(url, init);
    }));
    await userEvent.type(within(dialog()).getByLabelText("Reason (required)"), "Wrong patient");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Undo check-in" }));
    await waitFor(() => expect(within(dialog()).getByRole("button", { name: "Saving…" })).toBeDisabled());
    expect(within(dialog()).getByRole("button", { name: "Cancel" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    expect(dialog()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Keep editing" })).not.toBeInTheDocument();
    release();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(undoPosts(a.id)).toHaveLength(1);
  });

  it("keep despite blocked time asks in the same kind of dialog; after it, check-in is offered and focus is on the card", async () => {
    const a = visit(`${DAY}T09:30`, "Confirmed");
    a.blockFlagged = true;
    await openBoard();
    await userEvent.click(within(card(a.id)).getByRole("button", { name: "Keep despite blocked time Ann Lee" }));
    const keep = screen.getByRole("dialog", { name: /^Keep the appointment for Ann Lee, 09:30–10:30\?$/ });
    await userEvent.type(within(keep).getByLabelText("Reason (required)"), "Dr. Rivera will see her first");
    await userEvent.click(within(keep).getByRole("button", { name: "Keep appointment" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(within(card(a.id)).getByRole("button", { name: "Check in Ann Lee" })).toBeEnabled());
    await waitFor(() => expect(within(card(a.id)).getByRole("heading", { name: "Ann Lee" })).toHaveFocus());
  });
});
