import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import type { MessageListItem, MessageView, Paged } from "../../services/notificationsApi";

/**
 * ALV-N027 slice 5 Part A (Addendum 02, review R01): the Sent row names recipients and readers (first three, then +k; never an id); an Inbox row names the
 * sender only; the thread reads as a conversation; and an answer for a message opened earlier can never replace the current one - so a reply can never be
 * pre-filled with the wrong sender.
 */
const GUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const ID = (n: number) => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, "0")}`;
const listMessages = vi.fn();
const getMessage = vi.fn();
const getThread = vi.fn();
vi.mock("../../services/notificationsApi", async (original) => ({
  ...(await original<typeof import("../../services/notificationsApi")>()),
  listMessages: (...a: unknown[]) => listMessages(...a),
  getMessage: (...a: unknown[]) => getMessage(...a),
  getThread: (...a: unknown[]) => getThread(...a),
  findRecipients: () => Promise.resolve([]),
}));
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ hasPermission: () => true }) }));
const { MessagesPage, MessageDetailPage } = await import("./MessagesPage");

const item = (over: Partial<MessageListItem>): MessageListItem => ({
  id: ID(1), threadId: ID(1), senderName: "Dana Dentist", isFromMe: true, subject: "Room 2", priority: "Normal", sentAtUtc: "2030-01-01T10:00:00Z",
  recipientCount: 0, readCount: 0, isUnread: false, recipients: [], ...over,
});
const page = (items: MessageListItem[]): Paged<MessageListItem> => ({ items, total: items.length, page: 1, pageSize: 25 });
const view = (over: Partial<MessageView>): MessageView => ({
  id: ID(1), threadId: ID(1), inReplyToMessageId: null, senderName: "Dana Dentist", isFromMe: false, subject: "Room 2", body: "Please check <b>room</b> 2.", priority: "Normal",
  sentAtUtc: "2030-01-01T10:00:00Z", hasPatientLink: false, recipients: [], myReadAtUtc: null, senderUserId: ID(90), ...over,
});

beforeEach(() => { listMessages.mockReset(); getMessage.mockReset(); getThread.mockReset(); });

describe("the message lists", () => {
  it("a Sent row names the first three recipients then +k and the readers likewise, and shows no id", async () => {
    const recipients = ["Ana", "Ben", "Cy", "Di", "Ed"].map((name, i) => ({ userId: ID(10 + i), name, readAtUtc: i < 4 ? "2030-01-01T11:00:00Z" : null }));
    listMessages.mockImplementation((box: string) => Promise.resolve(page(box === "sent" ? [item({ recipients, recipientCount: 5, readCount: 4 })] : [])));
    const user = userEvent.setup();
    render(<MemoryRouter><MessagesPage /></MemoryRouter>);
    await user.click(await screen.findByRole("tab", { name: "Sent" }));
    const row = (await screen.findByRole("link", { name: "Room 2" })).closest("li")!;
    expect(row).toHaveTextContent("to Ana, Ben, Cy +2 · read by Ana, Ben, Cy +1");
    expect(GUID.test(row.textContent ?? "")).toBe(false);
  });

  it("a Sent row with no readers says so", async () => {
    listMessages.mockImplementation((box: string) => Promise.resolve(page(box === "sent" ? [item({ recipients: [{ userId: ID(10), name: "Ana", readAtUtc: null }], recipientCount: 1 })] : [])));
    const user = userEvent.setup();
    render(<MemoryRouter><MessagesPage /></MemoryRouter>);
    await user.click(await screen.findByRole("tab", { name: "Sent" }));
    expect((await screen.findByRole("link", { name: "Room 2" })).closest("li")).toHaveTextContent("to Ana · read by nobody yet");
  });

  it("an Inbox row names the sender only", async () => {
    listMessages.mockResolvedValue(page([item({ isFromMe: false, recipientCount: 3, readCount: 2, recipients: [] })]));
    render(<MemoryRouter><MessagesPage /></MemoryRouter>);
    const row = (await screen.findByRole("link", { name: "Room 2" })).closest("li")!;
    expect(row).toHaveTextContent("from Dana Dentist");
    expect(row).not.toHaveTextContent(/read by|to \d/);
  });

  it("a list that cannot be loaded says so and offers Retry", async () => {
    listMessages.mockRejectedValue(new Error("network"));
    render(<MemoryRouter><MessagesPage /></MemoryRouter>);
    expect(await screen.findByText("Could not load messages")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});

/** Opens /messages/:id and offers a button that moves to another message, as following a link in the thread would. */
function Detail({ to }: { to: string }) {
  const navigate = useNavigate();
  return <><button type="button" onClick={() => navigate(to)}>go</button><MessageDetailPage /></>;
}
const renderDetail = (from: string, to: string) =>
  render(<MemoryRouter initialEntries={[`/messages/${from}`]}><Routes><Route path="/messages/:id" element={<Detail to={`/messages/${to}`} />} /></Routes></MemoryRouter>);

describe("the thread", () => {
  it("reads as a conversation: one's own messages marked and named You, others by sender, each with its time, as plain text", async () => {
    const theirs = view({});
    const mine = view({ id: ID(2), isFromMe: true, senderName: "Fran Front", body: "Done.", recipients: [{ userId: ID(90), name: "Dana Dentist", readAtUtc: null }] });
    getMessage.mockResolvedValue(theirs);
    getThread.mockResolvedValue([theirs, mine]);
    const { container } = renderDetail(ID(1), ID(2));
    const articles = await screen.findAllByRole("article");
    expect(articles.map((a) => a.getAttribute("data-mine"))).toEqual(["false", "true"]);
    expect(articles[0]).toHaveTextContent("Dana Dentist");
    expect(articles[1]).toHaveTextContent("You");
    expect(articles.every((a) => /2030|\d{1,2}:\d{2}/.test(a.textContent ?? ""))).toBe(true);
    expect(within(articles[0]).getByText(/Please check <b>room<\/b> 2\./)).toBeInTheDocument();     // markup stays text
    expect(articles[1]).toHaveTextContent("Dana Dentist: not read yet");                               // the sender's own read line, unchanged
    expect(await axe(container)).toHaveNoViolations();
  });

  it("an answer for the message opened earlier never replaces the current one, so Reply cannot be addressed to the wrong sender", async () => {
    let releaseFirst: (v: MessageView) => void = () => undefined;
    const first = view({ id: ID(1), threadId: ID(1), senderName: "Old Sender", senderUserId: ID(91), subject: "First" });
    const second = view({ id: ID(2), threadId: ID(2), senderName: "New Sender", senderUserId: ID(92), subject: "Second" });
    getMessage.mockImplementation((id: string) => (id === ID(1) ? new Promise<MessageView>((resolve) => { releaseFirst = resolve; }) : Promise.resolve(second)));
    getThread.mockImplementation((threadId: string) => Promise.resolve(threadId === ID(1) ? [first] : [second]));
    const user = userEvent.setup();
    renderDetail(ID(1), ID(2));
    await user.click(screen.getByRole("button", { name: "go" }));                                     // move on before the first answer
    expect(await screen.findByRole("heading", { name: "Second" })).toBeInTheDocument();
    await act(async () => { releaseFirst(first); });                                                    // the first answer arrives late
    expect(screen.getByRole("heading", { name: "Second" })).toBeInTheDocument();
    expect(screen.queryByText("Old Sender")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Reply" }));
    const to = within(screen.getByRole("list", { name: "Selected" }));
    expect(to.getByText(/New Sender/)).toBeInTheDocument();
    expect(to.queryByText(/Old Sender/)).toBeNull();
  });
});
