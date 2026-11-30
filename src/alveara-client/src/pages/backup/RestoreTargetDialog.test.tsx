import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { drill, jsonResponse, renderPage, stubApi } from "../../test/backupFixtures";
import { drillStartLabels, drillStartText } from "./drillLabels";

/**
 * ALV-N027 S3-11 (A4 R03 F5 part 15, row 83; owner 2026-11-30): removing a restore drill's isolated target. Each row's action is named by the drill's start
 * time in the practice zone (month as a word; a short ordinal only for drills in the same minute; never the internal id). The modal dialog names the drill
 * for people and the exact database it drops. A typed password makes closing ask; busy blocks closing; a wrong password (or any other failure) is said once
 * inside, the password is cleared and focused; a drill that is gone (404) closes, re-reads and says so; success (also when the database was already gone)
 * closes and focuses the Restore drills heading; Cancel returns to the row's action.
 */
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const ZONE = "America/New_York";
const dialog = () => screen.getByRole("alertdialog", { name: /^Remove the restored copy from the drill started / });
const password = () => within(dialog()).getByLabelText("Your current password");
const removeButton = async () => screen.findByRole("button", { name: /^Remove restored copy from drill started / });
const removeCalls = (api: { calls: { url: string; method: string }[] }) => api.calls.filter((c) => c.url.includes("/remove-target"));

describe("row 83: drill names", () => {
  it("names a drill by its practice-local start time with the month as a word", () => {
    expect(drillStartText("2026-11-30T19:03:00Z", ZONE)).toBe("30 Nov 2026 at 2:03 PM");
  });

  it("adds a short ordinal only for drills that started in the same minute, never an id", () => {
    const labels = drillStartLabels([
      drill({ id: "d1", startedAtUtc: "2026-11-30T19:03:10Z" }), drill({ id: "d2", startedAtUtc: "2026-11-30T19:03:40Z" }), drill({ id: "d3", startedAtUtc: "2026-11-30T20:00:00Z" }),
    ], ZONE);
    expect([...labels.values()]).toEqual(["30 Nov 2026 at 2:03 PM (1 of 2)", "30 Nov 2026 at 2:03 PM (2 of 2)", "30 Nov 2026 at 3:00 PM"]);
  });
});

describe("row 83: removing a restored copy in a dialog", () => {
  it("is a modal dialog naming the drill and the exact database it drops; the button shows its words in its name", async () => {
    stubApi({ drills: [drill()] });
    renderPage();
    const button = await removeButton();
    expect(button).toHaveTextContent("Remove restored copy");
    await userEvent.click(button);
    expect(dialog()).toHaveAttribute("aria-modal", "true");
    expect(dialog()).toHaveAccessibleDescription("This permanently drops database AlveraRestore_abc.");
    expect(dialog()).not.toHaveAccessibleName(/d1/);
  });

  it("a typed password makes Escape and Cancel ask; Keep editing keeps it; Discard sends nothing and focus is back on the row's action", async () => {
    const api = stubApi({ drills: [drill()] });
    renderPage();
    await userEvent.click(await removeButton());
    await userEvent.type(password(), "right");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(password()).toHaveValue("right");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Cancel" }));
    await userEvent.click(await screen.findByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(removeCalls(api)).toHaveLength(0);
    await waitFor(async () => expect(await removeButton()).toHaveFocus());
  });

  it("a password pasted and Escape pressed at once still asks", async () => {
    stubApi({ drills: [drill()] });
    renderPage();
    await userEvent.click(await removeButton());
    fireEvent.change(password(), { target: { value: "pasted" } });
    fireEvent.keyDown(dialog(), { key: "Escape" });
    expect(await screen.findByRole("button", { name: "Keep editing" })).toBeInTheDocument();
  });

  it("a wrong password is said once inside; the password is cleared and focused; the retry works and focus goes to the heading", async () => {
    let attempts = 0;
    const api = stubApi({
      drills: [drill()],
      handlers: { "/remove-target": () => (++attempts === 1 ? jsonResponse({ error: "step_up_failed", message: "x" }, 403) : jsonResponse(drill({ targetRemoved: true }))) },
    });
    renderPage();
    await userEvent.click(await removeButton());
    await userEvent.type(password(), "wrong");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Remove the restored copy" }));
    expect(await within(dialog()).findByRole("alert")).toHaveTextContent("Your current password was not accepted.");
    expect(screen.getAllByText("Your current password was not accepted.")).toHaveLength(1);
    expect(password()).toHaveValue("");
    await waitFor(() => expect(password()).toHaveFocus());
    await userEvent.type(password(), "right");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Remove the restored copy" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByText("The restored copy was removed.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("heading", { name: "Restore drills" })).toHaveFocus());
    expect(removeCalls(api)).toHaveLength(2);
  });

  it("a drill that is gone (404) is not retried: the dialog closes, the list is re-read, the page says so and focus is on the heading", async () => {
    const api = stubApi({ drills: [drill()], handlers: { "/remove-target": () => jsonResponse({ error: "not_found", message: "Restore drill not found." }, 404) } });
    renderPage();
    await userEvent.click(await removeButton());
    await userEvent.type(password(), "right");
    const drillReads = api.calls.filter((c) => c.url.includes("/api/backup/restore-drills") && c.method === "GET").length;
    await userEvent.click(within(dialog()).getByRole("button", { name: "Remove the restored copy" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByText("That restore drill is no longer available. The list was re-read.")).toBeInTheDocument();
    await waitFor(() => expect(api.calls.filter((c) => c.url.includes("/api/backup/restore-drills") && c.method === "GET").length).toBeGreaterThan(drillReads));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Restore drills" })).toHaveFocus());
    expect(removeCalls(api)).toHaveLength(1);
  });

  it("a transport failure is said once inside and the password is cleared; nothing secret is logged", async () => {
    const logged: unknown[] = [];
    (["log", "warn", "error", "info", "debug"] as const).forEach((k) => vi.spyOn(console, k).mockImplementation((...args: unknown[]) => { logged.push(args); }));
    stubApi({ drills: [drill()], handlers: { "/remove-target": () => Promise.reject(new TypeError("Failed to fetch")) } });
    renderPage();
    await userEvent.click(await removeButton());
    await userEvent.type(password(), "Secret-Pass-77");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Remove the restored copy" }));
    expect(await within(dialog()).findByRole("alert")).toBeInTheDocument();
    expect(password()).toHaveValue("");
    expect(JSON.stringify(logged, (_k, v) => (v instanceof Error ? v.message : v))).not.toContain("Secret-Pass-77");
    expect(window.location.href).not.toContain("Secret-Pass-77");
  });

  it("busy: while it is sent Escape does not close, Cancel is off and there is one call", async () => {
    let release: (r: Response) => void = () => {};
    const api = stubApi({ drills: [drill()], handlers: { "/remove-target": () => new Promise<Response>((resolve) => { release = resolve; }) } });
    renderPage();
    await userEvent.click(await removeButton());
    await userEvent.type(password(), "right");
    await userEvent.click(within(dialog()).getByRole("button", { name: "Remove the restored copy" }));
    await waitFor(() => expect(within(dialog()).getByRole("button", { name: "Removing…" })).toBeDisabled());
    expect(within(dialog()).getByRole("button", { name: "Cancel" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    expect(dialog()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Keep editing" })).toBeNull();
    release(jsonResponse(drill({ targetRemoved: true })));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(removeCalls(api)).toHaveLength(1);
  });
});
