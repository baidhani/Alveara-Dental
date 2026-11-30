import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PolicyHealthPanel } from "./PolicyHealthPanel";
import { getPolicyHealth } from "../../services/permissionPolicyApi";
import type { InvalidRow, PolicyHealth } from "../../services/permissionPolicyApi";

/**
 * ALV-N027 S3-11 (A4 R03 F5 part 14, row 74; owner 2026-11-30): removing an invalid policy row in a modal dialog named "Remove the invalid row for {role} /
 * {permission} from {where}?" (a short ordinal only when two displayed rows would still read the same). A typed reason makes closing ask; a refusal is said
 * once, inside; row_changed / row_not_found offer Reload: kept / gone / failed; while it is sent the dialog cannot close; Cancel returns focus to the row's
 * Remove, a removal to the Policy health heading. The host below re-reads the health after a change, as PermissionMatrixPage does.
 */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const row = (id: string, extra: Partial<InvalidRow> = {}): InvalidRow =>
  ({ id, table: "Override", role: "Dentist", permission: "ManageUsers", targetRole: null, effect: "Grant", reason: "ProtectedPermissionOverride", rowVersion: `v-${id}`, ...extra });
const healthOf = (rows: InvalidRow[]): PolicyHealth => ({
  status: rows.length ? "RepairRequired" : "Healthy", version: 7, stale: false, invalidRowCount: rows.length, retiredRowCount: 0, overrideCount: 1,
  rolesNeedingRepair: rows.length ? ["Dentist"] : [], invalidRows: rows, retiredRows: [],
});

let rows: InvalidRow[];
let removeReply: ((id: string, body: { reason: string; rowVersion: string }) => Response | Promise<Response>) | null;
let healthReply: (() => Response) | null;
let removeCalls: { id: string; body: { reason: string; rowVersion: string } }[];
let messages: string[];

beforeEach(() => {
  rows = [row("r1")];
  removeReply = null;
  healthReply = null;
  removeCalls = [];
  messages = [];
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes("csrf-token")) return json({ token: "t" });
    if (u === "/api/permissions/health") return healthReply ? healthReply() : json(healthOf(rows));
    const m = /^\/api\/permissions\/invalid-rows\/([^/]+)\/remove$/.exec(u);
    if (m && init?.method === "POST") {
      const body = JSON.parse(String(init.body));
      removeCalls.push({ id: m[1], body });
      if (removeReply) return removeReply(m[1], body);
      rows = rows.filter((r) => r.id !== m[1]);
      return json({ id: m[1], policyVersion: 8 });
    }
    return json({ error: "unexpected" }, 500);
  }));
});
afterEach(() => vi.unstubAllGlobals());

function Host() {
  const [health, setHealth] = useState<PolicyHealth>(healthOf(rows));
  const changed = (text: string) => { messages.push(text); void getPolicyHealth().then(setHealth); };
  return <main><PolicyHealthPanel health={health} onRepaired={changed} onReloaded={changed} /></main>;
}

const dialog = () => screen.getByRole("dialog", { name: /^Remove the invalid row for/ });
const reason = () => within(dialog()).getByLabelText(/^Reason/);
async function openRemove(name = "Remove the invalid row for Dentist ManageUsers from Override") {
  render(<Host />);
  await userEvent.click(screen.getByRole("button", { name }));
}

describe("row 74: removing an invalid row in a dialog", () => {
  it("is a modal dialog named with role / permission and Where; repeated rows get a short ordinal, never an id", async () => {
    rows = [row("r1"), row("r2", { rowVersion: "v-r2" }), row("r3", { table: "Delegation" })];
    render(<Host />);
    expect(screen.getByRole("button", { name: "Remove the invalid row for Dentist ManageUsers from Override (1 of 2)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove the invalid row for Dentist ManageUsers from Delegation" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove the invalid row for Dentist ManageUsers from Override (2 of 2)" }));
    expect(dialog()).toHaveAttribute("aria-modal", "true");
    expect(dialog()).toHaveAccessibleName("Remove the invalid row for Dentist / ManageUsers from Override (2 of 2)?");
    expect(dialog().textContent).not.toMatch(/r2|v-r2/);
  });

  it("a typed reason makes Escape and Cancel ask; Keep editing keeps it; Discard sends nothing and focus is back on the row's Remove", async () => {
    await openRemove();
    await userEvent.type(reason(), "Corrupt row");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(reason()).toHaveValue("Corrupt row");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Cancel" }));
    await userEvent.click(await screen.findByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(removeCalls).toHaveLength(0);
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove the invalid row for Dentist ManageUsers from Override" })).toHaveFocus());
    await userEvent.click(screen.getByRole("button", { name: "Remove the invalid row for Dentist ManageUsers from Override" }));
    expect(reason()).toHaveValue("");                                                       // discarded means gone
  });

  it("a reason pasted and Escape pressed at once still asks", async () => {
    await openRemove();
    fireEvent.change(reason(), { target: { value: "Pasted reason" } });
    fireEvent.keyDown(dialog(), { key: "Escape" });
    expect(await screen.findByRole("button", { name: "Keep editing" })).toBeInTheDocument();
  });

  it("a refusal is said once, inside, and the reason stays (no Reload for a refusal that is not about the row's version)", async () => {
    removeReply = () => json({ error: "row_not_removable", message: "x" }, 409);
    await openRemove();
    await userEvent.type(reason(), "Corrupt row");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Remove the row" }));
    expect(await within(dialog()).findByRole("alert")).toHaveTextContent("Only an invalid row can be removed here.");
    expect(screen.getAllByText("Only an invalid row can be removed here.")).toHaveLength(1);
    expect(within(dialog()).queryByRole("button", { name: "Reload" })).toBeNull();
    expect(reason()).toHaveValue("Corrupt row");
  });

  it("row_changed, then Reload while the row is still invalid: the dialog stays with the reason and the retry sends the version just read", async () => {
    removeReply = (_id, body) => (body.rowVersion === "v-r1" ? json({ error: "row_changed", message: "x" }, 409) : json({ id: "r1", policyVersion: 8 }));
    await openRemove();
    await userEvent.type(reason(), "Corrupt row");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Remove the row" }));
    expect(await within(dialog()).findByText(/That row changed since you looked at it/)).toBeInTheDocument();
    rows = [row("r1", { rowVersion: "v-r1-new" })];
    await userEvent.click(within(dialog()).getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(within(dialog()).queryByRole("alert")).not.toBeInTheDocument());
    expect(reason()).toHaveValue("Corrupt row");
    removeReply = () => { rows = []; return json({ id: "r1", policyVersion: 8 }); };
    await userEvent.click(within(dialog()).getByRole("button", { name: "Remove the row" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(removeCalls.map((c) => c.body.rowVersion)).toEqual(["v-r1", "v-r1-new"]);
  });

  it("row_not_found, then Reload when the row is gone: the dialog closes, the panel is re-read and focus is on the Policy health heading", async () => {
    removeReply = () => json({ error: "row_not_found", message: "x" }, 404);
    await openRemove();
    await userEvent.type(reason(), "Corrupt row");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Remove the row" }));
    expect(await within(dialog()).findByText("That row is already gone.")).toBeInTheDocument();
    rows = [];
    await userEvent.click(within(dialog()).getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText(/policy is healthy/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("heading", { name: "Policy health" })).toHaveFocus());
    expect(messages).toEqual(["That row is no longer in the stored policy. The policy was re-read."]);
    expect(removeCalls).toHaveLength(1);
  });

  it("a Reload that fails is said inside; Reload again works and never re-sends the removal", async () => {
    removeReply = () => json({ error: "row_changed", message: "x" }, 409);
    await openRemove();
    await userEvent.type(reason(), "Corrupt row");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Remove the row" }));
    await within(dialog()).findByText(/That row changed/);
    healthReply = () => json({ error: "unavailable" }, 503);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await userEvent.click(within(dialog()).getByRole("button", { name: "Reload" }));
    expect(await within(dialog()).findByText("Could not reload the policy health. Check your connection and try again.")).toBeInTheDocument();
    healthReply = null;
    await userEvent.click(within(dialog()).getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(within(dialog()).queryByRole("alert")).not.toBeInTheDocument());
    expect(reason()).toHaveValue("Corrupt row");
    expect(removeCalls).toHaveLength(1);
    warn.mockRestore();
  });

  it("busy: while the removal is sent Escape does not close, Cancel is off and there is one call; then focus is on the Policy health heading", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    removeReply = async (id) => { await gate; rows = rows.filter((r) => r.id !== id); return json({ id, policyVersion: 8 }); };
    await openRemove();
    await userEvent.type(reason(), "Corrupt row");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Remove the row" }));
    await waitFor(() => expect(within(dialog()).getByRole("button", { name: "Removing…" })).toBeDisabled());
    expect(within(dialog()).getByRole("button", { name: "Cancel" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    expect(dialog()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Keep editing" })).toBeNull();
    release();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(removeCalls).toHaveLength(1);
    expect(messages).toEqual(["The invalid row was removed. The policy was re-read."]);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Policy health" })).toHaveFocus());
    expect(await screen.findByText(/policy is healthy/)).toBeInTheDocument();
  });
});
