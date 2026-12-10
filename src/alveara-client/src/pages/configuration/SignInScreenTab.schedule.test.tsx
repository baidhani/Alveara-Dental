import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SignInScreenTab } from "./SignInScreenTab";

// ALV-N029 (brief 3.10): the schedule editor in the Sign-in screen tab, against mocked API responses with the server's shapes. Dates print in the practice
// format (MDY by default). "Today" is Wednesday 2030-01-16; 2030-01-21 is a Monday.
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
afterEach(() => vi.unstubAllGlobals());

const bundled = (key: string, displayMode = "Fill") => ({ kind: "Bundled", bundledKey: key, addedImageId: null, displayMode });
const preview = (from: string, key: string, over: Record<string, unknown> = {}) => ({ from, ...bundled(key), isFixed: false, isFallback: false, ...over });

const schedule = (over: Record<string, unknown> = {}) => ({
  mode: "Manual", period: null, order: null, weekStartDay: null, startDate: null, today: "2030-01-16", rotation: [], scheduledRandomOrderFrom: null,
  hasUnavailableEntry: false, preview: [preview("2030-01-16", "neon-doodle", { isFixed: true })], ...over,
});

const admin = (scheduleOver: Record<string, unknown> = {}) => ({
  backgroundKind: "Bundled", bundledKey: "neon-doodle", addedImageId: null, displayMode: "Fill", footerNoticeText: null, showFooterNotice: true,
  deploymentDefaultNotice: "Authorized users only.",
  bundled: ["teal-doodle", "blue-doodle", "neon-doodle"].map((key) => ({ key, displayName: key.replace("-", " ").replace(/^./, (c) => c.toUpperCase()), tileAllowed: true, suggestedDisplayMode: "Tile" })),
  added: [
    { id: "img-1", displayName: "Waiting room", width: 800, height: 600, suggestedDisplayMode: "Fill", isActive: true, addedAtUtc: "2026-11-12T00:00:00Z", rowVersion: "v1" },
    { id: "img-2", displayName: "Old lobby", width: 800, height: 600, suggestedDisplayMode: "Fill", isActive: false, addedAtUtc: "2026-11-11T00:00:00Z", rowVersion: "v2" },
  ],
  maxActiveAdded: 30, rowVersion: "s1", schedule: schedule(scheduleOver),
});

const scheduledRandom = {
  mode: "Scheduled", period: "Daily", order: "Random", startDate: "2030-01-10",
  rotation: [{ ...bundled("teal-doodle", "Tile"), usable: true }, { ...bundled("blue-doodle"), usable: true }, { kind: "Added", bundledKey: null, addedImageId: "img-2", displayMode: "Fill", usable: false }],
  hasUnavailableEntry: true, scheduledRandomOrderFrom: "2030-01-17",
  preview: [preview("2030-01-16", "teal-doodle"), preview("2030-01-17", "blue-doodle"), preview("2030-01-18", "teal-doodle"), preview("2030-01-19", "blue-doodle")],
};

function api(first: ReturnType<typeof admin>, put?: (body: Record<string, unknown>) => Response) {
  const puts: Record<string, unknown>[] = [];
  vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    if (String(url).includes("csrf")) return Promise.resolve(json({ token: "t" }));
    if (init?.method === "PUT") { const body = JSON.parse(String(init.body)); puts.push(body); return Promise.resolve(put ? put(body) : json(first)); }
    return Promise.resolve(json(first));
  }));
  return puts;
}

describe("SignInScreenTab schedule (ALV-N029)", () => {
  it("in Manual shows the choice, the fixed-background picker labelled for Manual and the start, and the preview of the fixed background", async () => {
    api(admin());
    render(<SignInScreenTab />);
    expect((await screen.findByRole("radio", { name: /^Manual/ }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole("radiogroup", { name: "Fixed background" })).toBeTruthy();
    expect(screen.getByText("Shown in Manual mode and until the rotation starts.")).toBeTruthy();
    expect(screen.queryByRole("radio", { name: /^Daily/ })).toBeNull();
    const preview = screen.getByRole("region", { name: "What the sign-in page shows" });
    expect(preview.textContent).toMatch(/From 01\/16\/2030:.*Neon doodle \(Fill\) — the fixed background/);
  });

  it("builds a daily rotation from the keyboard and saves the schedule with the version it read", async () => {
    const puts = api(admin());
    const user = userEvent.setup();
    render(<SignInScreenTab />);
    await user.click(await screen.findByRole("radio", { name: /^Scheduled/ }));
    for (const name of ["Teal doodle", "Waiting room"]) {
      await user.selectOptions(screen.getByRole("combobox", { name: "Add a background" }), screen.getByRole("option", { name }));
      await user.click(screen.getByRole("button", { name: "Add to rotation" }));
    }
    expect(within(screen.getByRole("combobox", { name: "Add a background" })).queryByRole("option", { name: "Old lobby" })).toBeNull();   // unavailable images are not offered

    screen.getByRole("button", { name: "Move Waiting room up" }).focus();
    await user.keyboard("{Enter}");
    const names = Array.from(screen.getByRole("list", { name: "Backgrounds in the rotation" }).querySelectorAll(".alv-signin-config__rotation-name")).map((n) => n.textContent);
    expect(names).toEqual(["Waiting room", "Teal doodle"]);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Move Waiting room down" }));   // focus follows the moved entry

    await user.type(screen.getByLabelText("Start date"), "2030-01-20");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toMatchObject({
      backgroundKind: "Bundled", bundledKey: "neon-doodle", rowVersion: "s1", mode: "Scheduled", period: "Daily", order: "Sequential", weekStartDay: null, startDate: "2030-01-20",
      rotation: [{ kind: "Added", addedImageId: "img-1", displayMode: "Fill" }, { kind: "Bundled", bundledKey: "teal-doodle", displayMode: "Tile" }],
    });
    expect(puts[0]).not.toHaveProperty("newRandomOrder");
  });

  it("weekly: the start date offers only week-start days within a year, and a non-matching saved date must be replaced", async () => {
    const puts = api(admin({ ...scheduledRandom, hasUnavailableEntry: false, rotation: scheduledRandom.rotation.slice(0, 2), startDate: "2030-01-20" }));
    const user = userEvent.setup();
    render(<SignInScreenTab />);
    await user.click(await screen.findByRole("radio", { name: /^Weekly/ }));
    const start = screen.getByRole("combobox", { name: "Start date" });
    const dates = within(start).getAllByRole("option").map((o) => o.textContent);
    expect(dates[0]).toBe("Choose a Monday");
    expect(dates[1]).toBe("01/20/2030 (saved)");                                                     // the saved Sunday stays visible, never rounded
    expect(dates[2]).toBe("01/21/2030");
    expect(dates.slice(2).every((d) => /^\d\d\/\d\d\/\d{4}$/.test(d ?? ""))).toBe(true);
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toBe("A weekly rotation must start on a Monday.");
    expect(puts).toHaveLength(0);

    await user.selectOptions(screen.getByRole("combobox", { name: "Week starts on" }), "Sunday");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toMatchObject({ period: "Weekly", weekStartDay: "Sunday", startDate: null });     // unchanged date: kept by the server
  });

  it("flags unavailable entries, shows the scheduled new random order, and Shuffle again says when it takes effect", async () => {
    const puts = api(admin(scheduledRandom));
    const user = userEvent.setup();
    render(<SignInScreenTab />);
    const list = await screen.findByRole("list", { name: "Backgrounds in the rotation" });
    expect(within(list).getAllByRole("listitem")[2].textContent).toMatch(/Old lobby \(unavailable — skipped\)/);
    expect(screen.getAllByRole("note").some((n) => /unavailable background is skipped/i.test(n.textContent ?? ""))).toBe(true);
    const preview = screen.getByRole("region", { name: "What the sign-in page shows" });
    expect(preview.textContent).toMatch(/Now \(since 01\/16\/2030\): Teal doodle/);
    expect(preview.textContent).toMatch(/A new random order starts on 01\/17\/2030\./);
    expect(preview.textContent).toMatch(/is unavailable and is skipped/);

    const shuffle = screen.getByRole("button", { name: "Shuffle again" });
    expect(shuffle.getAttribute("aria-pressed")).toBe("false");
    shuffle.focus();
    await user.keyboard(" ");
    expect(screen.getByRole("button", { name: "Cancel Shuffle again" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/After you save, a new random order starts on 01\/17\/2030\. If Shuffle again is the only change, the background shown now stays until then; other schedule changes saved with it can take effect at once\./)).toBeTruthy();
    expect(screen.getByText("This preview shows the saved settings. Save to see your changes here.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toMatchObject({ mode: "Scheduled", order: "Random", newRandomOrder: true, startDate: null });
  });

  it("before the start date the preview says until when the fixed background shows", async () => {
    api(admin({ ...scheduledRandom, startDate: "2030-01-20", hasUnavailableEntry: false, scheduledRandomOrderFrom: null,
      preview: [preview("2030-01-16", "neon-doodle", { isFixed: true }), preview("2030-01-20", "teal-doodle"), preview("2030-01-21", "blue-doodle"), preview("2030-01-22", "teal-doodle")] }));
    render(<SignInScreenTab />);
    const preview2 = await screen.findByRole("region", { name: "What the sign-in page shows" });
    const rows = within(preview2).getAllByRole("listitem").map((r) => r.textContent);
    expect(rows[0]).toBe("Until 01/20/2030: Neon doodle (Fill) — the fixed background");
    expect(rows[1]).toBe("From 01/20/2030: Teal doodle (Fill)");
  });

  it("refuses a one-entry rotation before sending, and a save that changes only the notice sends no schedule fields", async () => {
    const puts = api(admin());
    const user = userEvent.setup();
    render(<SignInScreenTab />);
    await user.click(await screen.findByRole("radio", { name: /^Scheduled/ }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Add a background" }), screen.getByRole("option", { name: "Teal doodle" }));
    await user.click(screen.getByRole("button", { name: "Add to rotation" }));
    await user.type(screen.getByLabelText("Start date"), "2030-01-20");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Choose 2 to 12 backgrounds for the rotation.");
    expect(puts).toHaveLength(0);

    await user.click(screen.getByRole("radio", { name: /^Manual/ }));
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    await user.click(screen.getByRole("checkbox", { name: "Show footer notice on login screen" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(Object.keys(puts[0]).sort()).toEqual(["addedImageId", "backgroundKind", "bundledKey", "displayMode", "footerNoticeText", "rowVersion", "showFooterNotice", "useDefaultNotice"]);
  });

  it("shows the server's refusal code message when a save is refused", async () => {
    api(admin(), () => json({ error: "start_date_not_week_start", message: "A weekly rotation must start on a Monday. Choose a Monday as the start date." }, 400));
    const user = userEvent.setup();
    render(<SignInScreenTab />);
    await user.click(await screen.findByRole("radio", { name: /^Scheduled/ }));
    for (const name of ["Teal doodle", "Blue doodle"]) {
      await user.selectOptions(screen.getByRole("combobox", { name: "Add a background" }), screen.getByRole("option", { name }));
      await user.click(screen.getByRole("button", { name: "Add to rotation" }));
    }
    await user.type(screen.getByLabelText("Start date"), "2030-01-20");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toBe("A weekly rotation must start on a Monday. Choose a Monday as the start date.");
  });
});
