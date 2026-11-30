import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { jsonResponse, renderPage, settings, status, stubApi } from "../../test/backupFixtures";

/**
 * ALV-N027 S3-11 (A4 R03 F5 part 15, row 81; owner 2026-11-30): the recovery key in one modal dialog with two steps. Authorization: a typed password makes
 * closing ask and Keep editing keeps it; busy blocks closing; any unsuccessful request clears the password, focuses it and is said once inside. One-time
 * display: the "Your recovery key" heading has focus; Escape, the backdrop and any close do nothing; the key stays selectable; the download is optional;
 * the only exit is the acknowledged Done, which clears the secret and, after the settings reload, puts focus back on the opener. Nothing secret reaches a
 * log, storage or the URL.
 */
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const KEY = "-----BEGIN PGP PRIVATE KEY BLOCK-----\nSECRETSECRETSECRET\n-----END PGP PRIVATE KEY BLOCK-----";
const PASSPHRASE = "GENERATED-PASSPHRASE-1234";
const noKey = () => status({ settings: settings({ recoveryKeyConfigured: false, scheduleEnabled: false }), lastSuccess: null });
const setupDialog = () => screen.getByRole("dialog", { name: "Set up recovery key" });
const password = () => within(setupDialog()).getByLabelText("Your current password");
const keyCalls = (api: { calls: { url: string }[] }) => api.calls.filter((c) => c.url.includes("/api/backup/recovery-key"));

function stubWithKey(answer?: () => Response | Promise<Response>) {
  const api = stubApi({ status: noKey(), history: [], handlers: { "/api/backup/recovery-key": () => {
    if (answer) return answer();
    api.status = status({ settings: settings({ recoveryKeyConfigured: true, scheduleEnabled: false }), lastSuccess: null });   // the key now exists
    return jsonResponse({ recoveryKey: KEY, passphrase: PASSPHRASE, fingerprint: "abcdef0123456789", warning: "store offline" });
  } } });
  return api;
}

describe("row 81: authorization step", () => {
  it("is a modal dialog; a typed password makes Escape ask; Keep editing keeps it; Discard sends nothing and focus is back on the opener", async () => {
    const api = stubWithKey();
    renderPage();
    const opener = await screen.findByRole("button", { name: "Set up recovery key" });
    await userEvent.click(opener);
    expect(setupDialog()).toHaveAttribute("aria-modal", "true");
    await userEvent.type(password(), "my-password");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
    expect(password()).toHaveValue("my-password");
    await userEvent.click(within(setupDialog()).getByRole("button", { name: "Cancel" }));
    await userEvent.click(await screen.findByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: "Set up recovery key" })).toHaveFocus());
    expect(keyCalls(api)).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "Set up recovery key" }));
    expect(password()).toHaveValue("");                                                         // discarded means gone
  });

  it("a password pasted and Escape pressed at once still asks", async () => {
    stubWithKey();
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Set up recovery key" }));
    fireEvent.change(password(), { target: { value: "pasted" } });
    fireEvent.keyDown(setupDialog(), { key: "Escape" });
    expect(await screen.findByRole("button", { name: "Keep editing" })).toBeInTheDocument();
  });

  it("a wrong password is said once inside; the password is cleared and focused; no key is shown; nothing is logged or stored", async () => {
    const logged: unknown[] = [];
    (["log", "warn", "error", "info", "debug"] as const).forEach((k) => vi.spyOn(console, k).mockImplementation((...args: unknown[]) => { logged.push(args); }));
    stubWithKey(() => jsonResponse({ error: "step_up_failed", message: "x" }, 403));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Set up recovery key" }));
    await userEvent.type(password(), "Wrong-Secret-9");
    await userEvent.click(within(setupDialog()).getByRole("button", { name: "Create recovery key" }));
    expect(await within(setupDialog()).findByRole("alert")).toHaveTextContent("Your current password was not accepted.");
    expect(screen.getAllByText("Your current password was not accepted.")).toHaveLength(1);
    expect(password()).toHaveValue("");
    await waitFor(() => expect(password()).toHaveFocus());
    expect(screen.queryByLabelText("Recovery key file contents")).toBeNull();
    expect(JSON.stringify(logged, (_k, v) => (v instanceof Error ? v.message : v))).not.toContain("Wrong-Secret-9");
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain("Wrong-Secret-9");
  });

  it("busy: while the key is created Escape does not close, Cancel is off and there is one call", async () => {
    let release: (r: Response) => void = () => {};
    const api = stubWithKey(() => new Promise<Response>((resolve) => { release = resolve; }));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Set up recovery key" }));
    await userEvent.type(password(), "my-password");
    await userEvent.click(within(setupDialog()).getByRole("button", { name: "Create recovery key" }));
    await waitFor(() => expect(within(setupDialog()).getByRole("button", { name: "Creating…" })).toBeDisabled());
    expect(within(setupDialog()).getByRole("button", { name: "Cancel" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    expect(setupDialog()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Keep editing" })).toBeNull();
    release(jsonResponse({ recoveryKey: KEY, passphrase: PASSPHRASE, fingerprint: "abcdef0123456789", warning: "store offline" }));
    expect(await screen.findByLabelText("Recovery key file contents")).toBeInTheDocument();
    expect(keyCalls(api)).toHaveLength(1);
  });
});

describe("row 81: the one-time display", () => {
  async function showKey() {
    const api = stubWithKey();
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Set up recovery key" }));
    await userEvent.type(password(), "my-password");
    await userEvent.click(within(setupDialog()).getByRole("button", { name: "Create recovery key" }));
    await screen.findByLabelText("Recovery key file contents");
    return api;
  }
  const shown = () => screen.getByRole("dialog", { name: "Your recovery key" });

  it("the same modal dialog becomes 'Your recovery key', its heading has focus, and the key and passphrase are readable and selectable", async () => {
    await showKey();
    expect(shown()).toHaveAttribute("aria-modal", "true");
    await waitFor(() => expect(within(shown()).getByRole("heading", { name: "Your recovery key" })).toHaveFocus());
    expect(within(shown()).getByLabelText("Recovery key file contents")).toHaveValue(KEY);
    expect(within(shown()).getByLabelText("Recovery key file contents")).not.toBeDisabled();
    expect(within(shown()).getByLabelText("Recovery passphrase (generated)")).toHaveValue(PASSPHRASE);
    expect(within(shown()).queryByRole("button", { name: /close|cancel/i })).toBeNull();
  });

  it("Escape and the backdrop do nothing; Done is the only way out, only after the acknowledgement, without needing the download", async () => {
    await showKey();
    await userEvent.keyboard("{Escape}");
    fireEvent.keyDown(shown(), { key: "Escape" });
    const backdrop = document.querySelector(".alv-surface__backdrop");
    if (backdrop) fireEvent.click(backdrop);
    expect(shown()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Keep editing" })).toBeNull();
    const done = within(shown()).getByRole("button", { name: /Done - clear the key/ });
    expect(done).toBeDisabled();
    await userEvent.click(within(shown()).getByLabelText(/I have stored the recovery key file/));
    expect(done).toBeEnabled();                                                                  // the download was never used
  });

  it("Done clears the key from the page and storage, and after the settings reload focus is on the opener", async () => {
    const api = await showKey();
    const statusReads = () => api.calls.filter((c) => c.url.includes("/api/backup/status")).length;
    const before = statusReads();
    await userEvent.click(within(shown()).getByLabelText(/I have stored the recovery key file/));
    await userEvent.click(within(shown()).getByRole("button", { name: /Done - clear the key/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(document.body.textContent).not.toContain("SECRETSECRETSECRET");
    expect(document.body.innerHTML).not.toContain(PASSPHRASE);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain("SECRETSECRET");
    expect(window.location.href).not.toContain(PASSPHRASE);
    await waitFor(() => expect(statusReads()).toBeGreaterThan(before));
    await waitFor(() => expect(screen.getByRole("button", { name: "Replace recovery key" })).toHaveFocus());
  });
});
