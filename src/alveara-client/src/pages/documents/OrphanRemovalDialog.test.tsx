import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { OrphanFile, OrphanRemovalResult, StorageSummary } from "../../services/documentsApi";
import { DocumentStoragePage } from "./DocumentStoragePage";

/**
 * ALV-N027 S3-11 (A4 R03 F5 part 15, row 79b; owner 2026-11-30): the removal of unreferenced files asks in the shared modal confirmation, which stays open
 * and busy while the removal runs (one request; Cancel, Escape and the backdrop off). A failed request is said once, inside, and can be retried. A completed
 * request closes it: the per-file wording is kept, said as a quiet status when every selected file is Removed or AlreadyGone and as an alert when any was
 * kept (StillReferenced, TooNew, Failed); the list is re-read; the selection keeps only selected files that are still listed; focus goes to the list heading.
 */
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const orphan = (id: string): OrphanFile => ({ blobId: id, sizeBytes: 4, lastWriteUtc: "2030-03-01T10:00:00Z" });
const summaryOf = (orphans: OrphanFile[]): StorageSummary => ({ documents: 1, ok: 1, missing: 0, corrupt: 0, neverChecked: 0, problems: [], orphans });

let orphans: OrphanFile[];
let removeAnswer: (ids: string[]) => Response | Promise<Response>;
let removeCalls: string[][];

function stub() {
  removeCalls = [];
  vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    if (u.includes("/api/auth/csrf-token")) return json({ token: "csrf" });
    if (u.endsWith("/api/document-storage") && (init?.method ?? "GET") === "GET") return json(summaryOf(orphans));
    if (u.endsWith("/orphans/remove")) { const ids = JSON.parse(String(init?.body)).blobIds as string[]; removeCalls.push(ids); return removeAnswer(ids); }
    return json({});
  }));
}
const answer = (outcomes: Record<string, string>): OrphanRemovalResult => ({
  results: Object.entries(outcomes).map(([blobId, outcome]) => ({ blobId, outcome: outcome as OrphanRemovalResult["results"][number]["outcome"] })),
  removed: Object.values(outcomes).filter((o) => o === "Removed").length,
});

async function open() {
  render(<MemoryRouter><DocumentStoragePage /></MemoryRouter>);
  await screen.findByRole("list", { name: "Stored files nothing points to" });
}
const list = () => screen.getByRole("list", { name: "Stored files nothing points to" });
const box = (id: string) => within(list()).getByRole("checkbox", { name: new RegExp(id) });
const confirm = () => screen.getByRole("alertdialog", { name: /^Remove \d+ stored files?\?$/ });
const heading = () => screen.getByRole("heading", { name: "Stored files nothing points to" });

describe("row 79b: removing unreferenced files", () => {
  it("is a modal confirmation; Cancel removes nothing, keeps the selection and returns focus to 'Remove selected files'", async () => {
    orphans = [orphan("b1"), orphan("b2")];
    stub();
    await open();
    await userEvent.click(box("b1"));
    await userEvent.click(screen.getByRole("button", { name: "Remove selected files" }));
    expect(confirm()).toHaveAttribute("aria-modal", "true");
    expect(within(confirm()).getByRole("button", { name: "Cancel" })).toHaveFocus();      // the safe default
    await userEvent.click(within(confirm()).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(removeCalls).toHaveLength(0);
    expect(box("b1")).toBeChecked();
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove selected files" })).toHaveFocus());
  });

  it("every selected file reconciled (Removed, AlreadyGone): a quiet status, the list re-read, the dialog closed and focus on the list heading", async () => {
    orphans = [orphan("b1"), orphan("b2"), orphan("b3")];
    stub();
    removeAnswer = () => { orphans = [orphan("b3")]; return json(answer({ b1: "Removed", b2: "AlreadyGone" })); };
    await open();
    await userEvent.click(box("b1"));
    await userEvent.click(box("b2"));
    await userEvent.click(screen.getByRole("button", { name: "Remove selected files" }));
    await userEvent.click(within(confirm()).getByRole("button", { name: "Remove 2 files" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(await screen.findByRole("status")).toHaveTextContent("Removed 1 file. 1 was already gone.");
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => expect(within(list()).queryByText("b1")).toBeNull());
    await waitFor(() => expect(heading()).toHaveFocus());
    expect(box("b3")).not.toBeChecked();
  });

  it("a partial outcome is an alert with the per-file wording, and the selection keeps only selected files still listed", async () => {
    orphans = [orphan("b1"), orphan("b2"), orphan("b3"), orphan("b4")];
    stub();
    removeAnswer = () => { orphans = [orphan("b2"), orphan("b3"), orphan("b4")]; return json(answer({ b1: "Removed", b2: "Failed", b3: "StillReferenced" })); };
    await open();
    for (const id of ["b1", "b2", "b3"]) await userEvent.click(box(id));
    await userEvent.click(screen.getByRole("button", { name: "Remove selected files" }));
    await userEvent.click(within(confirm()).getByRole("button", { name: "Remove 3 files" }));
    const result = await screen.findByRole("alert");
    expect(result).toHaveTextContent("Removed 1 file.");
    expect(result).toHaveTextContent("1 is now used by a document and was kept.");
    expect(result).toHaveTextContent("1 could not be removed and was kept.");
    await waitFor(() => expect(within(list()).queryByText("b1")).toBeNull());
    expect(box("b2")).toBeChecked();                                                     // still listed and selected
    expect(box("b3")).toBeChecked();
    expect(box("b4")).not.toBeChecked();                                                 // never selected
  });

  it("a failed request is said once inside the confirmation; a retry works and is the only other request", async () => {
    orphans = [orphan("b1")];
    stub();
    let attempt = 0;
    removeAnswer = () => {
      if (++attempt === 1) return json({ error: "save_failed", message: "The files could not be removed just now. Nothing was changed." }, 503);
      orphans = [];
      return json(answer({ b1: "Removed" }));
    };
    await open();
    await userEvent.click(box("b1"));
    await userEvent.click(screen.getByRole("button", { name: "Remove selected files" }));
    await userEvent.click(within(confirm()).getByRole("button", { name: "Remove 1 file" }));
    expect(await within(confirm()).findByRole("alert")).toHaveTextContent("The files could not be removed just now. Nothing was changed.");
    expect(screen.getAllByText("The files could not be removed just now. Nothing was changed.")).toHaveLength(1);
    await userEvent.click(within(confirm()).getByRole("button", { name: "Remove 1 file" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(await screen.findByText("No stored file is unreferenced")).toBeInTheDocument();
    expect(removeCalls).toEqual([["b1"], ["b1"]]);
  });

  it("busy: while the removal runs Escape does not close, Cancel is off and there is one request", async () => {
    orphans = [orphan("b1")];
    stub();
    let release: (r: Response) => void = () => {};
    removeAnswer = () => new Promise<Response>((resolve) => { release = resolve; });
    await open();
    await userEvent.click(box("b1"));
    await userEvent.click(screen.getByRole("button", { name: "Remove selected files" }));
    await userEvent.click(within(confirm()).getByRole("button", { name: "Remove 1 file" }));
    await waitFor(() => expect(within(confirm()).getByRole("button", { name: "Cancel" })).toBeDisabled());
    await userEvent.keyboard("{Escape}");
    expect(confirm()).toBeInTheDocument();
    await userEvent.click(within(confirm()).getByRole("button", { name: /Remove 1 file/ }));
    expect(removeCalls).toHaveLength(1);
    orphans = [];
    release(json(answer({ b1: "Removed" })));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });
});
