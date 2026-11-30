import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BreakGlassPanel } from "./BreakGlassPanel";

/**
 * ALV-N027 S3-11 (A4 R03 F5 part 14, row 76; owner 2026-11-30): the break-glass authorization asks in a modal dialog opened by "Open a message for review…".
 * Nothing is checked only here (the server checks the reason and the confirmation, so every attempt is audited); a refusal is said once, inside, and shows
 * nothing private; only after the server authorizes does the dialog close, clear its id, reason and confirmation, and the content show on the page under
 * "Opened for review: message …" (focused); a second review replaces the first; while the request runs the dialog cannot close or send again.
 */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const message = (id: string, body: string) => ({ id, senderName: "Dr Rivera", subject: `Subject ${id}`, body, priority: "Urgent", sentAtUtc: "2030-01-14T09:00:00Z", recipientNames: ["Sam Desk"] });

let posts: { messageId?: string; threadId?: string; reason: string; confirmed: boolean }[];
let reply: (body: { messageId?: string; threadId?: string; reason: string; confirmed: boolean }) => Response | Promise<Response>;

beforeEach(() => {
  posts = [];
  reply = (b) => {
    if (!b.reason) return json({ error: "reason_required", message: "Give a reason for opening private messages." }, 400);
    if (!b.confirmed) return json({ error: "confirmation_required", message: "Confirm that you are opening private messages." }, 400);
    return json({ messageId: b.messageId ?? null, threadId: b.threadId ?? null, messages: [message(b.messageId ?? "t-1", `Private body of ${b.messageId ?? b.threadId}`)] });
  };
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes("csrf-token")) return json({ token: "t" });
    if (u === "/api/admin/messages/break-glass" && init?.method === "POST") { const b = JSON.parse(String(init.body)); posts.push(b); return reply(b); }
    return json({ error: "unexpected" }, 500);
  }));
});
afterEach(() => vi.unstubAllGlobals());

const dialog = () => screen.getByRole("dialog", { name: "Open a message for review" });
const opener = () => screen.getByRole("button", { name: "Open a message for review…" });
async function fill(id: string, reason: string, confirm: boolean) {
  await userEvent.type(within(dialog()).getByLabelText("Message id"), id);
  if (reason) await userEvent.type(within(dialog()).getByLabelText("Reason (required)"), reason);
  if (confirm) await userEvent.click(within(dialog()).getByLabelText(/I confirm I am opening private messages/));
}

describe("row 76: opening a message for review in a dialog", () => {
  it("the panel offers only the opener; the form is in a modal dialog", async () => {
    render(<BreakGlassPanel />);
    expect(screen.queryByLabelText("Message id")).toBeNull();
    await userEvent.click(opener());
    expect(dialog()).toHaveAttribute("aria-modal", "true");
    expect(within(dialog()).getByLabelText("Message id")).toBeInTheDocument();
  });

  it("a refusal is said once inside, shows nothing private, and the values stay; every attempt reaches the server", async () => {
    render(<BreakGlassPanel />);
    await userEvent.click(opener());
    await fill("m-1", "Complaint review 42", false);
    await userEvent.click(within(dialog()).getByRole("button", { name: "Open" }));
    expect(await within(dialog()).findByRole("alert")).toHaveTextContent("Confirm that you are opening private messages.");
    expect(screen.getAllByText("Confirm that you are opening private messages.")).toHaveLength(1);
    expect(screen.queryByText(/Private body/)).toBeNull();
    expect(within(dialog()).getByLabelText("Reason (required)")).toHaveValue("Complaint review 42");
    await userEvent.clear(within(dialog()).getByLabelText("Reason (required)"));
    await userEvent.click(within(dialog()).getByRole("button", { name: "Open" }));
    expect(await within(dialog()).findByText("Give a reason for opening private messages.")).toBeInTheDocument();
    expect(posts).toHaveLength(2);                                                        // nothing is checked only on screen: both attempts are audited
  });

  it("on success the dialog closes and is cleared; the content shows on the page under its heading, which has focus", async () => {
    render(<BreakGlassPanel />);
    await userEvent.click(opener());
    await fill("m-1", "Complaint review 42", true);
    await userEvent.click(within(dialog()).getByRole("button", { name: "Open" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const heading = screen.getByRole("heading", { name: "Opened for review: message m-1" });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByRole("article", { name: "Message from Dr Rivera" })).toHaveTextContent("Private body of m-1");
    expect(posts).toEqual([{ messageId: "m-1", reason: "Complaint review 42", confirmed: true }]);
    await userEvent.click(opener());
    expect(within(dialog()).getByLabelText("Message id")).toHaveValue("");
    expect(within(dialog()).getByLabelText("Reason (required)")).toHaveValue("");
    expect(within(dialog()).getByLabelText(/I confirm I am opening private messages/)).not.toBeChecked();
  });

  it("a second review replaces the first, and the first is gone while the second is asked for", async () => {
    render(<BreakGlassPanel />);
    await userEvent.click(opener());
    await fill("m-1", "Complaint review 42", true);
    await userEvent.click(within(dialog()).getByRole("button", { name: "Open" }));
    await screen.findByText("Private body of m-1");
    await userEvent.click(opener());
    await fill("m-2", "Complaint review 43", false);
    await userEvent.click(within(dialog()).getByRole("button", { name: "Open" }));
    await within(dialog()).findByRole("alert");
    expect(screen.queryByText("Private body of m-1")).toBeNull();                         // not kept on the page while a new review is asked for
    await userEvent.click(within(dialog()).getByLabelText(/I confirm I am opening private messages/));
    await userEvent.click(within(dialog()).getByRole("button", { name: "Open" }));
    await screen.findByText("Private body of m-2");
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Opened for review: message m-2" })).toBeInTheDocument();
  });

  it("entered values make Escape and Cancel ask; Keep editing keeps them; Discard sends nothing and focus returns to the opener", async () => {
    render(<BreakGlassPanel />);
    await userEvent.click(opener());
    await fill("m-1", "Complaint review 42", true);
    await userEvent.keyboard("{Escape}");
    await userEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(within(dialog()).getByLabelText("Message id")).toHaveValue("m-1");
    expect(within(dialog()).getByLabelText("Reason (required)")).toHaveValue("Complaint review 42");
    expect(within(dialog()).getByLabelText(/I confirm I am opening private messages/)).toBeChecked();
    await userEvent.click(within(dialog()).getByRole("button", { name: "Cancel" }));
    await userEvent.click(await screen.findByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(posts).toHaveLength(0);
    await waitFor(() => expect(opener()).toHaveFocus());
  });

  it("an id pasted and Escape pressed at once still asks", async () => {
    render(<BreakGlassPanel />);
    await userEvent.click(opener());
    fireEvent.change(within(dialog()).getByLabelText("Message id"), { target: { value: "m-9" } });
    fireEvent.keyDown(dialog(), { key: "Escape" });
    expect(await screen.findByRole("button", { name: "Keep editing" })).toBeInTheDocument();
  });

  it("busy: while the request runs Escape does not close, Cancel is off, Open cannot be pressed again; one request", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const inner = reply;
    reply = async (b) => { await gate; return inner(b); };
    render(<BreakGlassPanel />);
    await userEvent.click(opener());
    await fill("m-1", "Complaint review 42", true);
    await userEvent.click(within(dialog()).getByRole("button", { name: "Open" }));
    await waitFor(() => expect(within(dialog()).getByRole("button", { name: "Opening…" })).toBeDisabled());
    expect(within(dialog()).getByRole("button", { name: "Cancel" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    expect(dialog()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Keep editing" })).toBeNull();
    fireEvent.submit(within(dialog()).getByRole("form"));
    release();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(posts).toHaveLength(1);
  });
});
