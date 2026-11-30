import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { item, json, patient, plan, stubApi } from "../../test/treatmentPlanFixtures";
import { TreatmentPlansPanel } from "./TreatmentPlansPanel";

// ALV-N027 S3-11 (Amendment A4 R03, F5, rows 112, 114, 116; owner rules 2026-11-29): rename, the reference code and withdrawing a plan or a procedure are modal dialogs.

afterEach(() => { vi.unstubAllGlobals(); });

const open = async () => {
  render(<TreatmentPlansPanel patient={patient} canWrite />);
  await screen.findByRole("heading", { name: "Plans on record" });
};
const CONFLICT = () => json({ error: "concurrency_conflict", entityType: "TreatmentPlan", entityId: "pl1" }, 409);

describe("treatment plan dialogs", () => {
  it("rename: a conflict stays actionable inside the dialog (once, with Reload); Reload keeps the dialog and what was typed; the save then returns focus to Rename plan", async () => {
    const user = userEvent.setup();
    let stale = true;
    const api = stubApi({ respond: { "/rename": () => (stale ? CONFLICT() : json(plan({ title: "Gum care", rowVersion: "R3" }))) } });
    await open();
    await user.click(screen.getByRole("button", { name: "Rename plan" }));
    const dialog = within(screen.getByRole("dialog", { name: "Rename Gum health plan" }));
    expect(screen.getByRole("dialog", { name: "Rename Gum health plan" })).toHaveAttribute("aria-modal", "true");
    await user.clear(dialog.getByLabelText("New title"));
    await user.type(dialog.getByLabelText("New title"), "Gum care");
    await user.type(dialog.getByLabelText("Why is it being renamed?"), "Clearer for the patient");
    await user.click(dialog.getByRole("button", { name: "Save title" }));

    expect(await dialog.findByText("Not renamed: someone else changed this treatment plan. Reload and try again.")).toBeInTheDocument();
    expect(dialog.getByText("Someone else changed this while you were editing")).toBeInTheDocument();
    expect(screen.getAllByText("Someone else changed this while you were editing")).toHaveLength(1);       // no copy on the page
    expect(screen.getByRole("dialog", { name: "Rename Gum health plan" })).toContainElement(document.activeElement as HTMLElement);   // focus on the message, inside

    const reads = () => api.calls.filter((c) => c.method === "GET" && c.url.includes("/treatment-plans")).length;
    const before = reads();
    await user.click(dialog.getByRole("button", { name: /Reload/ }));
    await waitFor(() => expect(reads()).toBeGreaterThan(before));                                         // the plans were read again
    expect(screen.getByRole("dialog", { name: "Rename Gum health plan" })).toBeInTheDocument();        // Reload does not remount or close the dialog
    expect(dialog.getByLabelText("New title")).toHaveValue("Gum care");
    expect(dialog.getByLabelText("Why is it being renamed?")).toHaveValue("Clearer for the patient");
    expect(screen.queryByText("Someone else changed this while you were editing")).not.toBeInTheDocument();

    stale = false;
    await user.click(dialog.getByRole("button", { name: "Save title" }));
    expect(await screen.findByText("Treatment plan renamed.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Rename plan" })).toHaveFocus());       // the opener still exists
  });

  it("reference code: a missing code is refused inside the dialog; after the save the opener is gone and focus is on the plan heading", async () => {
    const user = userEvent.setup();
    const api = stubApi({ respond: { "/reference-code": () => { api.plans = [plan({ referenceCode: "PLAN-7" })]; return json(api.plans[0]); } } });
    await open();
    await user.click(screen.getByRole("button", { name: "Set reference code" }));
    const dialog = within(screen.getByRole("dialog", { name: "Set the reference code of Gum health plan" }));
    await user.click(dialog.getByRole("button", { name: "Set reference code" }));
    expect(dialog.getByRole("alert")).toHaveTextContent("Not saved: enter the reference code.");
    expect(dialog.getByRole("alert")).toHaveFocus();
    await user.type(dialog.getByLabelText("Reference code"), "PLAN-7");
    await user.click(dialog.getByRole("button", { name: "Set reference code" }));
    expect(await screen.findByText("Reference code set.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Set reference code" })).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("heading", { name: /^Gum health plan/ })).toHaveFocus());
  });

  it("plan withdrawal: shows Saving…, cannot be closed or sent twice meanwhile, keeps the reason; then focus is on the list heading", async () => {
    const user = userEvent.setup();
    let release: () => void = () => {};
    const api = stubApi({
      respond: {
        "/pl1/withdraw": () => new Promise<Response>((resolve) => { release = () => resolve(json(plan({ status: "Withdrawn", withdrawnReason: "Wrong patient" }))); }) as unknown as Response,
      },
    });
    await open();
    await user.click(screen.getByRole("button", { name: "Withdraw plan" }));
    const dialog = within(screen.getByRole("dialog", { name: "Withdraw Gum health plan" }));
    await user.type(dialog.getByLabelText("Why is this plan being withdrawn?"), "Wrong patient");
    await user.click(dialog.getByRole("button", { name: "Withdraw plan" }));
    expect(await dialog.findByText("Saving…")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Withdraw Gum health plan" })).toBeInTheDocument();       // closing is blocked while saving
    expect(dialog.getByRole("button", { name: "Withdraw plan" })).toBeDisabled();
    expect(dialog.getByLabelText("Why is this plan being withdrawn?")).toHaveValue("Wrong patient");
    expect(api.calls.filter((c) => c.method === "POST" && c.url.includes("/pl1/withdraw"))).toHaveLength(1);
    api.plans = [];
    release();
    expect(await screen.findByText("Treatment plan withdrawn.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("heading", { name: "Plans on record" })).toHaveFocus());
  });

  it("procedure withdrawal: a reason is asked for inside the dialog; a clean Cancel closes at once and gives focus back; after the save focus is on the plan heading", async () => {
    const user = userEvent.setup();
    const api = stubApi({ plans: [plan({ items: [item()] })], respond: { "/items/it1/withdraw": () => { api.plans = [plan({ items: [item({ isWithdrawn: true, withdrawnReason: "Not needed" })] })]; return json(api.plans[0]); } } });
    await open();
    await user.click(screen.getByRole("button", { name: "Withdraw PERIO-1" }));
    expect(screen.getByRole("dialog", { name: "Withdraw PERIO-1 from this plan" })).toHaveAttribute("aria-modal", "true");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));         // clean: closes at once
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Withdraw PERIO-1" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Withdraw PERIO-1" }));
    const dialog = within(screen.getByRole("dialog", { name: "Withdraw PERIO-1 from this plan" }));
    await user.click(dialog.getByRole("button", { name: "Withdraw procedure" }));
    expect(dialog.getByRole("alert")).toHaveTextContent("Say why.");
    expect(dialog.getByRole("alert")).toHaveFocus();
    await user.type(dialog.getByLabelText("Why is this procedure being withdrawn?"), "Not needed");
    await user.click(dialog.getByRole("button", { name: "Withdraw procedure" }));
    expect(await screen.findByText("PERIO-1 withdrawn from the plan.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("heading", { name: /^Gum health plan/ })).toHaveFocus());
  });
});
