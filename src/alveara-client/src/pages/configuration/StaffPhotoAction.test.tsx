import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotificationProvider } from "../../components/Notification";
import { StaffPhotoAction } from "./StaffPhotoAction";
import type { StaffRecord } from "../../services/configApi";

/** ALV-N035 (brief section 6.1): upload, replace and remove; a refused file shows why and the current photo stays shown. */
afterEach(() => vi.unstubAllGlobals());
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const row = (over: Partial<StaffRecord> = {}): StaffRecord =>
  ({ id: "s1", displayName: "Pat Lee", jobTitle: "Hygienist", userAccountId: null, isActive: true, rowVersion: "v1", hasPhoto: true, photoSha256: "aa", ...over }) as StaffRecord;
const png = () => new File([new Uint8Array([137, 80, 78, 71])], "pat.png", { type: "image/png" });

function stub(write: (url: string, init: RequestInit) => Response) {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:current", revokeObjectURL: () => undefined }));
  vi.stubGlobal("fetch", vi.fn().mockImplementation((u: string, init?: RequestInit) => {
    const url = String(u);
    calls.push({ url, init });
    if (url.includes("csrf")) return Promise.resolve(json({ token: "t" }));
    if (!init?.method || init.method === "GET") return Promise.resolve(new Response(new Blob(["img"]), { status: 200 }));
    return Promise.resolve(write(url, init));
  }));
  return calls;
}

async function open(r = row()) {
  const onDone = vi.fn().mockResolvedValue(undefined);
  render(<NotificationProvider><StaffPhotoAction row={r} onDone={onDone} /></NotificationProvider>);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Change photo of Pat Lee" }));
  return { user, onDone };
}

describe("StaffPhotoAction", () => {
  it("uploads a photo as multipart with the row version, then reloads", async () => {
    const calls = stub(() => json({ changed: true, view: row() }));
    const { user, onDone } = await open();
    await user.upload(screen.getByLabelText(/New photo/), png());
    await user.click(screen.getByRole("button", { name: "Upload photo" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const put = calls.find((c) => c.init?.method === "PUT")!;
    expect(put.url).toBe("/api/config/staff/s1/photo");
    const body = put.init!.body as FormData;
    expect(body.get("rowVersion")).toBe("v1");
    expect((body.get("file") as File).name).toBe("pat.png");
  });

  it("a refused file shows why, keeps the current photo shown and does not reload", async () => {
    stub(() => json({ error: "photo_dimensions", message: "x" }, 400));
    const { user, onDone } = await open();
    expect(await screen.findByRole("img", { name: "Photo of Pat Lee" })).toHaveAttribute("src", "blob:current");
    await user.upload(screen.getByLabelText(/New photo/), png());
    await user.click(screen.getByRole("button", { name: "Upload photo" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("between 64 and 4,096 pixels. The current photo was kept.");
    expect(screen.getByRole("img", { name: "Photo of Pat Lee" })).toHaveAttribute("src", "blob:current");
    expect(onDone).not.toHaveBeenCalled();
  });

  it("a stale row version is shown as a conflict", async () => {
    stub(() => json({ error: "concurrency_conflict", message: "x" }, 409));
    const { user } = await open();
    await user.upload(screen.getByLabelText(/New photo/), png());
    await user.click(screen.getByRole("button", { name: "Upload photo" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Someone else changed this profile.*current photo was kept/);
  });

  it("removes the photo with the row version", async () => {
    const calls = stub(() => json(row({ hasPhoto: false })));
    const { user, onDone } = await open();
    await user.click(screen.getByRole("button", { name: "Remove photo" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(calls.find((c) => c.init?.method === "DELETE")!.url).toBe("/api/config/staff/s1/photo?rowVersion=v1");
  });

  it("without a photo: no Remove, and Upload waits for a file", async () => {
    stub(() => json({}));
    await open(row({ hasPhoto: false }));
    expect(screen.getByText("No photo.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove photo" })).toBeNull();
    expect(screen.getByRole("button", { name: "Upload photo" })).toBeDisabled();
  });
});
