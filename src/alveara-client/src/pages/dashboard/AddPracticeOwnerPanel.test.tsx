import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../../contexts/AuthContext";
import { signedInSession } from "../../test/signedInSession";
import { DEPLOYMENT_ADMINISTRATOR_NOTICE, PracticeOwnerNotice } from "./PracticeOwnerNotice";

/**
 * ALV-N027 S3-02 (U-046): the Deployment Administrator's "Add Practice Owner" button and slide-in panel. It uses the EXISTING owner-creation call (one POST to
 * /api/config/staff-members with role Admin and practiceOwner true, the ALV-N030-C01 endpoint) and no other owner call; it shows only with both permissions; an error keeps
 * the input; success shows the one-time temporary password, and closing it refreshes the session so the notice is gone.
 */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
afterEach(() => vi.unstubAllGlobals());

type Call = { url: string; init?: RequestInit };
function stubFetch(handler: (url: string, init?: RequestInit) => Response | undefined) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", vi.fn().mockImplementation((input: RequestInfo, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.includes("/api/auth/csrf-token")) return Promise.resolve(json({ token: "csrf" }));
    return Promise.resolve(handler(url, init) ?? json([]));
  }));
  return calls;
}

const BOTH = ["ManageUsers", "ManagePracticeConfiguration"];
const session = (fields: Record<string, unknown> = {}, permissions = BOTH) =>
  json(signedInSession({ username: "deploy", role: "Admin", permissions, accountKind: "DeploymentAdministrator", practiceOwnerExists: false, ...fields }));

const renderNotice = () => render(<AuthProvider><MemoryRouter><PracticeOwnerNotice /></MemoryRouter></AuthProvider>);

async function openAndFill() {
  fireEvent.click(await screen.findByRole("button", { name: "Add Practice Owner" }));
  const dialog = await screen.findByRole("dialog", { name: "Add Practice Owner" });
  fireEvent.change(within(dialog).getByLabelText(/^First name/), { target: { value: "Maya" } });   // ALV-N035: separate names; the display name is derived
  fireEvent.change(within(dialog).getByLabelText(/^Last name/), { target: { value: "Owner" } });
  fireEvent.change(within(dialog).getByLabelText(/^Phone/), { target: { value: "555-010-2000" } });
  fireEvent.change(within(dialog).getByLabelText("Job title"), { target: { value: "Dentist" } });
  fireEvent.change(within(dialog).getByLabelText(/Username/), { target: { value: "mowner" } });
  return dialog;
}

describe("the Add Practice Owner button", () => {
  it("replaces the old link; the approved notice paragraph is unchanged", async () => {
    stubFetch((url) => (url.includes("/api/auth/permissions") ? session() : undefined));
    renderNotice();
    expect(await screen.findByText(DEPLOYMENT_ADMINISTRATOR_NOTICE)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Practice Owner" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Open Practice Configuration/ })).toBeNull();
  });

  it.each([[["ManageUsers"]], [["ManagePracticeConfiguration"]]])("is not shown without both permissions (%j)", async (permissions) => {
    stubFetch((url) => (url.includes("/api/auth/permissions") ? session({}, permissions) : undefined));
    renderNotice();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Add Practice Owner" })).toBeNull());
    if (permissions.includes("ManageUsers")) expect(await screen.findByText(DEPLOYMENT_ADMINISTRATOR_NOTICE)).toBeInTheDocument();
  });
});

describe("the Add Practice Owner panel", () => {
  it("posts once to the existing endpoint with role Admin and practiceOwner true, shows the password once, and the notice is gone after Done", async () => {
    let ownerExists = false;
    const calls = stubFetch((url) => {
      if (url.includes("/api/auth/permissions")) return session({ practiceOwnerExists: ownerExists });
      if (url.includes("/api/config/staff-members")) {
        ownerExists = true;
        return json({ staffProfileId: "s1", userAccountId: "u1", username: "mowner", role: "Admin", practiceOwner: true, temporaryPassword: "Silver-Harbor-427", temporaryPasswordExpiresAtUtc: "2026-12-08T12:00:00Z" }, 201);
      }
    });
    renderNotice();
    const dialog = await openAndFill();
    expect(within(dialog).getByText("Administrator")).toBeInTheDocument();
    expect(within(dialog).queryByRole("checkbox")).toBeNull();
    expect(within(dialog).queryByRole("combobox")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Add Practice Owner" }));

    expect(await screen.findByTestId("temporary-password")).toHaveTextContent("Silver-Harbor-427");
    const posts = calls.filter((c) => c.init?.method === "POST" && !c.url.includes("csrf"));
    expect(posts.map((c) => c.url)).toEqual(["/api/config/staff-members"]);
    expect(JSON.parse(String(posts[0].init!.body))).toEqual({ firstName: "Maya", middleInitial: null, lastName: "Owner", jobTitle: "Dentist", username: "mowner", role: "Admin", phone: "555-010-2000", email: null, dateOfBirth: null, emergencyContact: null, practiceOwner: true });
    expect((posts[0].init!.headers as Record<string, string>)["Idempotency-Key"]).toBe("staff-member:mowner");
    expect(calls.some((c) => c.url.includes("/api/practice-owner"))).toBe(false); // no second ownership call

    fireEvent.click(screen.getByRole("button", { name: "Done, hide the password" }));
    await waitFor(() => expect(screen.queryByText(DEPLOYMENT_ADMINISTRATOR_NOTICE)).toBeNull());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each([
    ["username_taken", "That username is already in use."],
    ["owner_already_designated", "A Practice Owner has already been designated. Nobody was added."],
  ])("shows %s in the panel and keeps the input", async (code, text) => {
    stubFetch((url) => {
      if (url.includes("/api/auth/permissions")) return session();
      if (url.includes("/api/config/staff-members")) return json({ error: code, message: "server text" }, 409);
    });
    renderNotice();
    const dialog = await openAndFill();
    fireEvent.click(within(dialog).getByRole("button", { name: "Add Practice Owner" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(text);
    expect(within(dialog).getByLabelText(/^First name/)).toHaveValue("Maya");
    expect(within(dialog).getByLabelText(/Username/)).toHaveValue("mowner");
    expect(screen.queryByTestId("temporary-password")).toBeNull();
  });

  it("refuses to send without the required names, phone and username, and Escape or Cancel closes it", async () => {
    const calls = stubFetch((url) => (url.includes("/api/auth/permissions") ? session() : undefined));
    renderNotice();
    fireEvent.click(await screen.findByRole("button", { name: "Add Practice Owner" }));
    const dialog = await screen.findByRole("dialog", { name: "Add Practice Owner" });
    fireEvent.submit(dialog.querySelector("form")!);   // A4 F1: the submit button sits in the panel footer (form attribute), outside the <form>
    expect(await within(dialog).findByText("Some fields need attention. Enter the username too.")).toBeInTheDocument();   // ALV-N035: per-field errors plus one summary
    expect(within(dialog).getAllByRole("alert").length).toBeGreaterThan(1);   // the first name, last name and phone errors are shown too
    expect(calls.some((c) => c.url.includes("/api/config/staff-members"))).toBe(false);

    fireEvent.keyDown(dialog, { key: "Escape" });   // A4 F1: focus is always inside the modal panel, which handles Escape
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Add Practice Owner" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Add Practice Owner" })).toHaveFocus();
  });
});
