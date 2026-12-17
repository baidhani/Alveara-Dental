import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { FakeClinicalServer } from "./test/fakeClinicalServer";
import { json, makePatient } from "./test/fakePatientServer";
import type { PerioReading } from "./services/perioApi";

/**
 * ALV-N027 S3-11 (Amendment A4 R03, F5 part 11), through the real <App /> against the in-memory fake of the API:
 * - row 101: linking a saved chart happens in a modal dialog opened by that chart's own "Link…" button, whose name tells it apart from every other chart's (when,
 *   by whom, which of how many; never a raw id). Dirty state for the type, the diagnosis and the reference; a failure said once, inside and focused; one busy
 *   state with no close and no second send; after success the dialog closes, "Linked." shows beside the chart and focus returns to that chart's button.
 * - row 102: the discard step is the shared confirmation ("Keep charting" first, Escape keeps charting). Discard makes the one existing call; a failure is said
 *   inside and can be retried; a conflict offers Reload inside (kept, gone, failed); while it runs nothing closes; after success focus is on the session heading.
 */
const A = "aaaaaaaa-0000-0000-0000-000000000001";
let server: FakeClinicalServer;
const r = (toothKey: string, site: string, pd: number): PerioReading => ({ toothKey, site, probingDepthMm: pd, recessionMm: 0, attachmentLossMm: pd, bleeding: false });
const history = () => screen.getByRole("region", { name: "Charts on record" });
const charts = () => within(history()).getAllByRole("group");
const linkDialog = () => screen.getByRole("dialog", { name: /^Link the chart of / });

beforeEach(() => {
  server = new FakeClinicalServer();
  server.add(makePatient({ id: A, firstName: "Ann", lastName: "Lee" }));
  server.install();
});
afterEach(() => vi.unstubAllGlobals());

async function openPerio() {
  window.history.pushState({}, "", `/patients/${A}/periodontal`);
  render(<App />);
  await screen.findByRole("heading", { name: "Periodontal chart" });
}

describe("row 101: linking a saved chart in its own dialog", () => {
  async function openLink(user: ReturnType<typeof userEvent.setup>, chart = 0) {
    await openPerio();
    await within(history()).findAllByRole("group");
    await user.click(within(charts()[chart]).getByRole("button", { name: /^Link the chart of / }));
    return within(linkDialog());
  }

  it("two charts recorded at the same time by the same person still have Link buttons with different names, and no raw id in them", async () => {
    server.perio.addChart(A, { id: "pe-aaa", recordedAtUtc: "2026-09-01T10:00:00Z", readings: [r("16", "B", 3)] });
    server.perio.addChart(A, { id: "pe-bbb", recordedAtUtc: "2026-09-01T10:00:00Z", readings: [r("16", "B", 4)] });
    await openPerio();
    await within(history()).findAllByRole("group");
    const names = screen.getAllByRole("button", { name: /^Link the chart of / }).map((b) => b.getAttribute("aria-label") ?? "");
    expect(names).toHaveLength(2);
    expect(new Set(names).size).toBe(2);
    expect(names.join(" ")).not.toMatch(/pe-aaa|pe-bbb/);
    expect(names.every((n) => /, chart [12] of 2$/.test(n))).toBe(true);
  });

  it("opens as a modal dialog named after the chart; a changed type, a typed reference or a chosen diagnosis makes closing ask, and Keep editing keeps it", async () => {
    const enc = server.addEncounter(A);
    server.diagnoses.add(A, enc.id, { label: "Generalized periodontitis" });
    server.perio.addChart(A, { readings: [r("16", "B", 3)] });
    const user = userEvent.setup();
    const dialog = await openLink(user);
    expect(linkDialog()).toHaveAttribute("aria-modal", "true");

    await user.selectOptions(await dialog.findByRole("combobox", { name: "Diagnosis" }), await dialog.findByRole("option", { name: "Generalized periodontitis" }));
    await user.keyboard("{Escape}");
    await user.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect((dialog.getByRole("combobox", { name: "Diagnosis" }) as HTMLSelectElement).selectedOptions[0].textContent).toBe("Generalized periodontitis");

    await user.selectOptions(dialog.getByLabelText("Link this chart to"), "Encounter");
    await user.click(dialog.getByRole("button", { name: "Cancel" }));
    await user.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(dialog.getByLabelText("Link this chart to")).toHaveValue("Encounter");

    await user.type(dialog.getByLabelText("Reference"), "enc-9");
    await user.keyboard("{Escape}");
    await user.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(dialog.getByLabelText("Reference")).toHaveValue("enc-9");
    expect(server.callsToClinical("POST", "/links")).toHaveLength(0);
  });

  it("an untouched dialog closes at once, and only the type change makes it ask", async () => {
    server.perio.addChart(A, { readings: [r("16", "B", 3)] });
    const user = userEvent.setup();
    const dialog = await openLink(user);
    await user.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Keep editing" })).not.toBeInTheDocument();
  });

  it("a failed link is said once, inside the dialog, and focused; the page stays quiet and what was typed stays", async () => {
    server.perio.addChart(A, { readings: [r("16", "B", 3)] });
    server.failClinical("POST /api/periodontal/charts", json(503, { error: "save_failed", message: "The change could not be saved, so nothing was recorded." }));
    const user = userEvent.setup();
    const dialog = await openLink(user);
    await user.selectOptions(dialog.getByLabelText("Link this chart to"), "Encounter");
    await user.type(dialog.getByLabelText("Reference"), "enc-9");
    await user.click(dialog.getByRole("button", { name: "Add link" }));
    const alert = await dialog.findByRole("alert");
    expect(alert).toHaveTextContent("Not linked: The change could not be saved, so nothing was recorded.");
    await waitFor(() => expect(alert).toHaveFocus());
    expect(screen.getAllByText(/^Not linked:/)).toHaveLength(1);
    expect(dialog.getByLabelText("Reference")).toHaveValue("enc-9");
    await user.click(dialog.getByRole("button", { name: "Add link" }));                         // retry works
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("busy: Saving… once, inside; no close and no second send; after success the dialog closes, Linked. shows beside the chart and focus returns to its Link button", async () => {
    server.perio.addChart(A, { readings: [r("16", "B", 3)] });
    const user = userEvent.setup();
    const dialog = await openLink(user);
    await user.selectOptions(dialog.getByLabelText("Link this chart to"), "TreatmentPlan");
    await user.type(dialog.getByLabelText("Reference"), "plan-7");
    const release = server.hold("POST /api/periodontal/charts");
    await user.click(dialog.getByRole("button", { name: "Add link" }));
    expect(await dialog.findByText("Saving…")).toBeInTheDocument();
    expect(screen.getAllByText("Saving…")).toHaveLength(1);
    expect(dialog.getByRole("button", { name: "Add link" })).toBeDisabled();
    expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(linkDialog()).toBeInTheDocument();
    release();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(server.callsToClinical("POST", "/links")).toHaveLength(1);
    const chart = charts()[0];
    expect(within(chart).getByRole("status")).toHaveTextContent("Linked.");
    expect(within(chart).getByRole("list", { name: "Linked records" })).toHaveTextContent("Treatment plan: plan-7");
    await waitFor(() => expect(within(chart).getByRole("button", { name: /^Link the chart of / })).toHaveFocus());
  });

  it("each opening starts clean: no message from an earlier failed attempt", async () => {
    server.perio.addChart(A, { readings: [r("16", "B", 3)] });
    server.failClinical("POST /api/periodontal/charts", json(503, { error: "save_failed", message: "The change could not be saved, so nothing was recorded." }));
    const user = userEvent.setup();
    const dialog = await openLink(user);
    await user.selectOptions(dialog.getByLabelText("Link this chart to"), "Encounter");
    await user.type(dialog.getByLabelText("Reference"), "enc-9");
    await user.click(dialog.getByRole("button", { name: "Add link" }));
    await dialog.findByRole("alert");
    await user.click(dialog.getByRole("button", { name: "Cancel" }));
    await user.click(await screen.findByRole("button", { name: "Discard changes" }));
    await user.click(within(charts()[0]).getByRole("button", { name: /^Link the chart of / }));
    expect(within(linkDialog()).queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText(/^Not linked:/)).not.toBeInTheDocument();
  });
});

describe("row 102: discarding a chart in progress", () => {
  const status = () => screen.getAllByRole("status").find((el) => el.className.includes("alv-perio__sessionstatus"))!;
  const ask = () => screen.getByRole("alertdialog", { name: "Discard this chart?" });
  async function startWithOneSite(user: ReturnType<typeof userEvent.setup>) {
    await openPerio();
    await user.click(screen.getByRole("button", { name: "Step by step (keyboard)" }));
    await user.click(await screen.findByRole("button", { name: "Start a step-by-step chart" }));
    await screen.findByLabelText("Probing depth (mm)");
    await user.keyboard("3{Enter}1{Enter}");
    await user.click(screen.getByRole("button", { name: "Save what I have entered" }));
    await waitFor(() => expect(status()).toHaveTextContent("1 of 192 sites entered; all saved."));
  }
  const abandons = () => server.callsToClinical("POST", "/abandon");

  it("Keep charting has the first focus; Escape and Keep charting both keep the chart in progress and its reading", async () => {
    const user = userEvent.setup({ delay: null });
    await startWithOneSite(user);
    await user.click(screen.getByRole("button", { name: "Discard this chart" }));
    expect(ask()).toHaveAttribute("aria-modal", "true");
    expect(within(ask()).getByRole("button", { name: "Keep charting" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Discard this chart" }));
    await user.click(within(ask()).getByRole("button", { name: "Keep charting" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(status()).toHaveTextContent("1 of 192 sites entered; all saved.");
    expect(server.perio.sessions[0].status).toBe("Draft");
    expect(server.perio.sessions[0].readings.size).toBe(1);
    expect(abandons()).toHaveLength(0);
  });

  it("a failed discard is said once inside; the chart stays in progress and Discard can be pressed again; after success focus is on the session heading", async () => {
    const user = userEvent.setup({ delay: null });
    await startWithOneSite(user);
    server.failClinical("POST /api/periodontal/sessions", json(503, { error: "save_failed", message: "The change could not be saved, so nothing was recorded." }));
    await user.click(screen.getByRole("button", { name: "Discard this chart" }));
    await user.click(within(ask()).getByRole("button", { name: "Discard" }));
    expect(await within(ask()).findByRole("alert")).toHaveTextContent("Not discarded: The change could not be saved, so nothing was recorded. The chart is still in progress.");
    expect(screen.getAllByText(/^Not discarded:/)).toHaveLength(1);
    expect(status()).toHaveTextContent("1 of 192 sites entered; all saved.");                   // the page stays quiet
    expect(server.perio.sessions[0].status).toBe("Draft");
    await user.click(within(ask()).getByRole("button", { name: "Discard" }));                   // retry
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(status()).toHaveTextContent("The chart in progress was discarded.");
    expect(server.perio.sessions[0].status).toBe("Abandoned");
    await waitFor(() => expect(screen.getByRole("heading", { level: 3, name: "Step-by-step chart" })).toHaveFocus());
  });

  it("busy: while the discard runs the step cannot be closed or pressed again; one call", async () => {
    const user = userEvent.setup({ delay: null });
    await startWithOneSite(user);
    await user.click(screen.getByRole("button", { name: "Discard this chart" }));
    const release = server.hold("POST /api/periodontal/sessions");
    await user.click(within(ask()).getByRole("button", { name: "Discard" }));
    await waitFor(() => expect(within(ask()).getByRole("button", { name: "Discard" })).toHaveAttribute("aria-busy", "true"));
    expect(within(ask()).getByRole("button", { name: "Discard" })).toBeDisabled();
    expect(within(ask()).getByRole("button", { name: "Keep charting" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(ask()).toBeInTheDocument();
    release();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(abandons()).toHaveLength(1);
  });

  it("a conflict offers Reload inside: kept - the step stays with the fresh draft and Discard then goes through", async () => {
    const user = userEvent.setup({ delay: null });
    await startWithOneSite(user);
    server.perio.touchSession(server.perio.sessions[0].id);                                       // someone else saves behind the screen
    await user.click(screen.getByRole("button", { name: "Discard this chart" }));
    await user.click(within(ask()).getByRole("button", { name: "Discard" }));
    expect(await within(ask()).findByRole("alert")).toHaveTextContent("Not discarded: someone else changed this chart. Reload to see it, then decide again.");
    expect(screen.queryByText("Someone else changed this while you were editing")).not.toBeInTheDocument();   // no page banner
    await user.click(within(ask()).getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(within(ask()).queryByRole("alert")).not.toBeInTheDocument());
    await user.click(within(ask()).getByRole("button", { name: "Discard" }));
    await waitFor(() => expect(server.perio.sessions[0].status).toBe("Abandoned"));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("a conflict, then Reload finds the chart gone: the step closes and the page says why", async () => {
    const user = userEvent.setup({ delay: null });
    await startWithOneSite(user);
    server.perio.touchSession(server.perio.sessions[0].id);
    await user.click(screen.getByRole("button", { name: "Discard this chart" }));
    await user.click(within(ask()).getByRole("button", { name: "Discard" }));
    await within(ask()).findByRole("alert");
    server.perio.sessions[0].status = "Finalized";
    await user.click(within(ask()).getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(status()).toHaveTextContent("This chart was finalized by someone else.");
    await waitFor(() => expect(screen.getByRole("heading", { level: 3, name: "Step-by-step chart" })).toHaveFocus());
  });

  it("a conflict, then a Reload that fails: said inside (the page stays quiet) and Reload can be pressed again", async () => {
    const user = userEvent.setup({ delay: null });
    await startWithOneSite(user);
    server.perio.touchSession(server.perio.sessions[0].id);
    await user.click(screen.getByRole("button", { name: "Discard this chart" }));
    await user.click(within(ask()).getByRole("button", { name: "Discard" }));
    await within(ask()).findByRole("alert");
    server.failClinical("GET /api/periodontal/sessions", json(503, { error: "unavailable", message: "Unavailable." }));
    await user.click(within(ask()).getByRole("button", { name: "Reload" }));
    expect(await within(ask()).findByText("Could not reload. Check your connection and try again.")).toBeInTheDocument();
    expect(screen.getAllByText("Could not reload. Check your connection and try again.")).toHaveLength(1);
    await user.click(within(ask()).getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(within(ask()).queryByRole("alert")).not.toBeInTheDocument());
    expect(server.perio.sessions[0].status).toBe("Draft");
  });
});
