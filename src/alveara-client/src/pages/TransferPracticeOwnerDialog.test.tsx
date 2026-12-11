import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AdminUsersPage } from "./AdminUsersPage";
import { AuthProvider } from "../contexts/AuthContext";
import { NotificationProvider } from "../components/Notification";
import { signedInSession } from "../test/signedInSession";

/**
 * ALV-N027 S3-11 (A4 R03 F5 part 14, row 68; owner 2026-11-30): Transfer Practice Owner as a real modal dialog. Anything entered makes Escape and Cancel ask;
 * Keep editing keeps EVERY value, the password and the code too; Discard or success clears everything. The security rules are unchanged: a refused transfer
 * clears the password and the code and keeps the rest; owner_changed also clears the confirmation and re-reads the owner (a failed re-read is said inside,
 * with Reload). While it is sent the dialog cannot close and there is one call. The password and the code never reach a log. After a transfer focus is on
 * the Transfer Practice Owner button once the list has reloaded.
 */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
afterEach(() => vi.unstubAllGlobals());

const PASSWORD = "Deploy-Secret-Password-1";
const CODE = "654321";
const OWNER = { staffProfileId: "s-owner", displayName: "Dr Maya Owner", designatedAtUtc: "2026-11-25T00:00:00Z", method: "InitialByDeploymentAdministrator", designationId: "d-1" };
const user = (id: string, username: string, staff: string | null, extra: Record<string, unknown> = {}) => ({
  id, username, role: "Admin", isDisabled: false, mfaEnabled: false, sessionTimeoutMinutes: 30, createdAtUtc: "2026-11-25T00:00:00Z",
  linkedStaffDisplayName: staff, linkedStaffIsActive: staff ? true : null, accountKind: "Staff", ...extra,
});
const USERS = [
  user("u-deploy", "deploy", null, { accountKind: "DeploymentAdministrator", mfaEnabled: true }),
  user("u-owner", "mowner", "Dr Maya Owner"),
  user("u-next", "nadmin", "Dr Next Admin"),
];
const STAFF = [
  { id: "s-owner", displayName: "Dr Maya Owner", jobTitle: null, userAccountId: "u-owner", isActive: true, rowVersion: "AA==" },
  { id: "s-next", displayName: "Dr Next Admin", jobTitle: null, userAccountId: "u-next", isActive: true, rowVersion: "AA==" },
];

type Handler = (url: string, init?: RequestInit) => Response | undefined | Promise<Response | undefined>;
function renderPage(extra?: Handler) {
  const transfers: RequestInit[] = [];
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async (input: RequestInfo, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/api/auth/csrf-token")) return json({ token: "csrf" });
    if (url.includes("/api/auth/permissions"))
      return json(signedInSession({ username: "deploy", role: "Admin", accountKind: "DeploymentAdministrator", permissions: ["ManageUsers", "ManageRoles", "ManageAccountStatus"] }));
    if (url.includes("/api/practice-owner/transfer")) transfers.push(init ?? {});
    const hit = await extra?.(url, init);
    if (hit) return hit;
    if (url.endsWith("/api/practice-owner")) return json({ owner: OWNER });
    if (url.includes("/api/auth/users")) return json(USERS);
    if (url.includes("/api/config/staff")) return json(STAFF);
    return json([]);
  }));
  render(<AuthProvider><NotificationProvider><MemoryRouter><AdminUsersPage /></MemoryRouter></NotificationProvider></AuthProvider>);
  return transfers;
}

const dialog = () => screen.getByRole("dialog", { name: "Transfer Practice Owner" });
const field = (label: RegExp | string) => within(dialog()).getByLabelText(label) as HTMLInputElement;
async function openAndFill(confirm = true) {
  await userEvent.click(await screen.findByRole("button", { name: "Transfer Practice Owner" }));
  await within(dialog()).findByText("Dr Maya Owner");
  await userEvent.selectOptions(field("New Practice Owner"), "s-next");
  await userEvent.type(field(/^Reason/), "The owner sold the practice.");
  await userEvent.type(field(/^Your password/), PASSWORD);
  await userEvent.type(field(/^Authenticator code/), CODE);
  if (confirm) await userEvent.click(field(/I am transferring the Practice Owner designation/));
}

describe("row 68: Transfer Practice Owner as a modal dialog", () => {
  it("is modal; Escape asks; Keep editing keeps every value, the password and the code too", async () => {
    const transfers = renderPage();
    await openAndFill();
    expect(dialog()).toHaveAttribute("aria-modal", "true");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(field("New Practice Owner").value).toBe("s-next");
    expect(field(/^Reason/)).toHaveValue("The owner sold the practice.");
    expect(field(/^Your password/)).toHaveValue(PASSWORD);
    expect(field(/^Authenticator code/)).toHaveValue(CODE);
    expect(field(/I am transferring the Practice Owner designation/)).toBeChecked();
    expect(transfers).toHaveLength(0);
  });

  it("Cancel asks; Discard clears everything, sends nothing and focus returns to the opener", async () => {
    const transfers = renderPage();
    await openAndFill();
    await userEvent.click(within(dialog()).getByRole("button", { name: "Cancel" }));
    await userEvent.click(await screen.findByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: "Transfer Practice Owner" })).toHaveFocus());
    expect(transfers).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "Transfer Practice Owner" }));
    await within(dialog()).findByText("Dr Maya Owner");
    expect(field(/^Reason/)).toHaveValue("");
    expect(field(/^Your password/)).toHaveValue("");
    expect(field(/^Authenticator code/)).toHaveValue("");
  });

  it("a password pasted and Escape pressed at once still asks", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Transfer Practice Owner" }));
    await within(dialog()).findByText("Dr Maya Owner");
    fireEvent.change(field(/^Your password/), { target: { value: PASSWORD } });
    fireEvent.keyDown(dialog(), { key: "Escape" });
    expect(await screen.findByRole("button", { name: "Keep editing" })).toBeInTheDocument();
  });

  it("a refused transfer is said once, inside; the password and the code are cleared, everything else stays; no secret reaches a log", async () => {
    const logged: unknown[] = [];
    const spies = (["log", "warn", "error", "info", "debug"] as const).map((k) => vi.spyOn(console, k).mockImplementation((...args: unknown[]) => { logged.push(args); }));
    renderPage((url) => (url.includes("/api/practice-owner/transfer") ? json({ error: "reauthentication_failed", message: "x" }, 400) : undefined));
    await openAndFill();
    await userEvent.click(within(dialog()).getByRole("button", { name: "Transfer" }));
    expect(await within(dialog()).findByRole("alert")).toHaveTextContent("The password or authenticator code is not correct.");
    expect(screen.getAllByText("The password or authenticator code is not correct.")).toHaveLength(1);
    expect(field(/^Your password/)).toHaveValue("");
    expect(field(/^Authenticator code/)).toHaveValue("");
    expect(field("New Practice Owner").value).toBe("s-next");
    expect(field(/^Reason/)).toHaveValue("The owner sold the practice.");
    expect(field(/I am transferring the Practice Owner designation/)).toBeChecked();
    const text = JSON.stringify(logged, (_k, v) => (v instanceof Error ? `${v.name}: ${v.message}` : v));
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain(CODE);
    expect(window.location.href).not.toContain(PASSWORD);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(PASSWORD);
    spies.forEach((s) => s.mockRestore());
  });

  it("owner_changed clears the confirmation and the secrets and re-reads the owner; a failed re-read is said inside, with Reload", async () => {
    let failOwnerRead = false;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    renderPage((url) => {
      if (url.includes("/api/practice-owner/transfer")) { failOwnerRead = true; return json({ error: "owner_changed", message: "changed" }, 409); }
      if (url.endsWith("/api/practice-owner") && failOwnerRead) return json({ error: "unavailable" }, 503);
      return undefined;
    });
    await openAndFill();
    await userEvent.click(within(dialog()).getByRole("button", { name: "Transfer" }));
    expect(await within(dialog()).findByText(/The Practice Owner changed since this dialog was opened/)).toBeInTheDocument();
    expect(field(/I am transferring the Practice Owner designation/)).not.toBeChecked();
    expect(field(/^Your password/)).toHaveValue("");
    expect(field(/^Authenticator code/)).toHaveValue("");
    expect(field(/^Reason/)).toHaveValue("The owner sold the practice.");
    expect(await within(dialog()).findByText(/The current Practice Owner could not be re-read/)).toBeInTheDocument();
    failOwnerRead = false;
    await userEvent.click(within(dialog()).getByRole("button", { name: "Reload the current owner" }));
    await waitFor(() => expect(within(dialog()).queryByText(/could not be re-read/)).not.toBeInTheDocument());
    warn.mockRestore();
  });

  it("busy: while the transfer is sent Escape does not close, Cancel is off, one call; afterwards focus is on the opener", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const transfers = renderPage(async (url) => {
      if (!url.includes("/api/practice-owner/transfer")) return undefined;
      await gate;
      return json({ designationId: "d-2", staffProfileId: "s-next", designatedAtUtc: "x", formerOwnerDisabled: false, replayed: false });
    });
    await openAndFill();
    await userEvent.click(within(dialog()).getByRole("button", { name: "Transfer" }));
    await waitFor(() => expect(within(dialog()).getByRole("button", { name: "Transferring…" })).toBeDisabled());
    expect(within(dialog()).getByRole("button", { name: "Cancel" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    expect(dialog()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Keep editing" })).toBeNull();
    release();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("Dr Next Admin is now the Practice Owner.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Transfer Practice Owner" })).toHaveFocus());
    expect(transfers).toHaveLength(1);
  });
});

describe("ALV-N035 R02 (review R01 item 2, AC-4): two candidates with the same name", () => {
  it("the second same-name candidate has its own label, and choosing it submits its staff id", async () => {
    const users = [...USERS, user("u-pat1", "pat.one", "Dr Pat Same"), user("u-pat2", "pat.two", "Dr Pat Same")];
    const staff = [...STAFF,
      { id: "s-pat1", displayName: "Dr Pat Same", jobTitle: "Dentist", userAccountId: "u-pat1", isActive: true, rowVersion: "AA==" },
      { id: "s-pat2", displayName: "Dr Pat Same", jobTitle: "Dentist", userAccountId: "u-pat2", isActive: true, rowVersion: "AA==" }];
    const transfers = renderPage((url) => {
      if (url.includes("/api/practice-owner/transfer"))
        return json({ designationId: "d-2", staffProfileId: "s-pat2", designatedAtUtc: "x", formerOwnerDisabled: false, replayed: false });
      if (url.includes("/api/auth/users")) return json(users);
      if (url.includes("/api/config/staff")) return json(staff);
      return undefined;
    });
    await userEvent.click(await screen.findByRole("button", { name: "Transfer Practice Owner" }));
    await within(dialog()).findByText("Dr Maya Owner");
    const options = within(field("New Practice Owner")).getAllByRole("option").map((o) => o.textContent);
    expect(options).toContain("Dr Pat Same (Dentist, pat.one)");
    expect(options).toContain("Dr Pat Same (Dentist, pat.two)");
    await userEvent.selectOptions(field("New Practice Owner"), within(field("New Practice Owner")).getByRole("option", { name: "Dr Pat Same (Dentist, pat.two)" }));
    expect(field("New Practice Owner").value).toBe("s-pat2");
    await userEvent.type(field(/^Reason/), "The owner sold the practice.");
    await userEvent.type(field(/^Your password/), PASSWORD);
    await userEvent.type(field(/^Authenticator code/), CODE);
    await userEvent.click(field(/I am transferring the Practice Owner designation/));
    await userEvent.click(within(dialog()).getByRole("button", { name: "Transfer" }));
    await waitFor(() => expect(transfers).toHaveLength(1));
    const body = JSON.parse(String(transfers[0].body));
    expect(body.newOwnerStaffProfileId).toBe("s-pat2");
    expect(await screen.findByText("Dr Pat Same (Dentist, pat.two) is now the Practice Owner.")).toBeInTheDocument();
  });
});
