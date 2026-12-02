import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { ApiError } from "../../services/authApi";
import type { MessageView, RecipientChoice } from "../../services/notificationsApi";

/**
 * ALV-N027 slice 5 Part A (F-140, Addendum 02, review R01 and the owner's Part A clarifications): Reply is addressed to the sender of the message replied to;
 * the pre-fill belongs to the current reply target only; it never overwrites a selection the person has made; removing it really removes the sender from the
 * request; no id is ever shown as text; a refusal of a recipient is shown beside To.
 */
const SENDER = "5e0d0000-1111-4111-8111-000000000001";
const OTHER_SENDER = "5e0d0000-2222-4222-8222-000000000002";
const COLLEAGUE = "c011ea9e-3333-4333-8333-000000000003";
const GUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

const people: RecipientChoice[] = [{ userId: COLLEAGUE, name: "Cora Colleague", role: "Dentist" }];
const sendMessage = vi.fn();
vi.mock("../../services/notificationsApi", async (original) => ({
  ...(await original<typeof import("../../services/notificationsApi")>()),
  findRecipients: vi.fn(() => Promise.resolve(people)),
  sendMessage: (...args: unknown[]) => sendMessage(...args),
}));
const { ComposeMessage } = await import("./ComposeMessage");

const message = (over: Partial<MessageView> = {}): MessageView => ({
  id: "m-1", threadId: "t-1", inReplyToMessageId: null, senderName: "Dana Dentist", isFromMe: false, subject: "Room 2", body: "Please check.", priority: "Normal",
  sentAtUtc: "2030-01-01T10:00:00Z", hasPatientLink: false, recipients: [], myReadAtUtc: null, senderUserId: SENDER, ...over,
});
const sentOk = () => sendMessage.mockResolvedValue({ message: message({ id: "m-new", isFromMe: true }), replayed: false });
const selected = () => screen.queryByRole("list", { name: "Selected" });
const recipientsSent = () => (sendMessage.mock.calls.at(-1)![0] as { recipientUserIds: string[] }).recipientUserIds;

async function writeAndSend(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/Message \(plain text/), "Done.");
  await user.click(screen.getByRole("button", { name: "Send" }));
}

beforeEach(() => { sendMessage.mockReset(); });

describe("Reply is addressed to the sender", () => {
  it("pre-fills the original sender, by name only, and sends to them", async () => {
    sentOk();
    const user = userEvent.setup();
    render(<ComposeMessage reply={{ message: message() }} onSent={() => undefined} />);
    expect(within(selected()!).getByText(/Dana Dentist/)).toBeInTheDocument();
    expect(GUID.test(screen.getByRole("form", { name: "Reply" }).textContent ?? "")).toBe(false);          // no id as text
    await writeAndSend(user);
    expect(recipientsSent()).toEqual([SENDER]);
  });

  it("pre-fills nobody for a reply to one's own message", () => {
    render(<ComposeMessage reply={{ message: message({ isFromMe: true }) }} onSent={() => undefined} />);
    expect(selected()).toBeNull();
  });

  it("removing the pre-filled sender really removes them: a send to another person carries only that person", async () => {
    sentOk();
    const user = userEvent.setup();
    render(<ComposeMessage reply={{ message: message() }} onSent={() => undefined} />);
    await user.click(screen.getByRole("button", { name: "Remove Dana Dentist" }));
    expect(selected()).toBeNull();
    await user.click(await screen.findByRole("checkbox", { name: /Cora Colleague/ }));                   // a valid send needs someone
    await writeAndSend(user);
    expect(recipientsSent()).toEqual([COLLEAGUE]);
    expect(recipientsSent()).not.toContain(SENDER);
  });

  it("follows the current reply target: a new target replaces the previous pre-filled sender", () => {
    const view = render(<ComposeMessage reply={{ message: message() }} onSent={() => undefined} />);
    view.rerender(<ComposeMessage reply={{ message: message({ id: "m-2", senderName: "Otto Other", senderUserId: OTHER_SENDER }) }} onSent={() => undefined} />);
    expect(within(selected()!).getByText(/Otto Other/)).toBeInTheDocument();
    expect(within(selected()!).queryByText(/Dana Dentist/)).toBeNull();                                  // the previous target's sender is gone
  });

  it("never overwrites the person's own selection with a pre-fill that comes later, and drops the previous target's pre-fill", async () => {
    const user = userEvent.setup();
    const view = render(<ComposeMessage reply={{ message: message() }} onSent={() => undefined} />);
    await user.click(await screen.findByRole("checkbox", { name: /Cora Colleague/ }));                   // the person chooses someone themselves
    view.rerender(<ComposeMessage reply={{ message: message({ id: "m-2", senderName: "Otto Other", senderUserId: OTHER_SENDER }) }} onSent={() => undefined} />);
    const list = selected()!;
    expect(within(list).getByText(/Cora Colleague/)).toBeInTheDocument();                                 // kept
    expect(within(list).queryByText(/Otto Other/)).toBeNull();                                            // the later pre-fill does not overwrite it
    expect(within(list).queryByText(/Dana Dentist/)).toBeNull();                                          // the earlier pre-fill went with its target
  });

  it("a reply opened again starts from its own target only", () => {
    const first = render(<ComposeMessage reply={{ message: message() }} onSent={() => undefined} />);
    first.unmount();                                                                                      // the reply closed
    render(<ComposeMessage reply={{ message: message({ id: "m-2", senderName: "Otto Other", senderUserId: OTHER_SENDER }) }} onSent={() => undefined} />);
    expect(within(selected()!).getByText(/Otto Other/)).toBeInTheDocument();
    expect(within(selected()!).queryByText(/Dana Dentist/)).toBeNull();
  });

  it("shows the server's refusal of a recipient beside To and keeps what was typed", async () => {
    sendMessage.mockRejectedValue(new ApiError(400, "message_invalid", "The message cannot be sent as written.",
      { problems: [{ field: "recipientUserIds", code: "recipient_unavailable", message: "One or more people cannot receive messages." }] }));
    const user = userEvent.setup();
    render(<ComposeMessage reply={{ message: message() }} onSent={() => undefined} />);
    await writeAndSend(user);
    const to = screen.getByRole("group", { name: "To" });
    expect(await within(to).findByText("One or more people cannot receive messages.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Message \(plain text/)).toHaveValue("Done.");
  });

  it("has no accessibility violations with a pre-filled reply", async () => {
    const { container } = render(<ComposeMessage reply={{ message: message() }} onSent={() => undefined} />);
    await act(async () => { await Promise.resolve(); });
    expect(await axe(container)).toHaveNoViolations();
  });
});
