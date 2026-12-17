import { execFileSync, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { test, expect, request as playwrightRequest } from "./support/realBackendTest";
import type { Browser, Page } from "@playwright/test";
import { createAccount } from "./support/testAccounts";
import { sqlServer } from "./support/sqlServer";

// ALV-N029 (brief AC-9): scheduled sign-in theme rotation in a real browser against the real application (ChainHost under Test, on a fresh AlveraWalk_*
// database made by scripts/Invoke-RealBackendWalkthrough.ps1, with "now" injected at 2030-01-15T18:00:00Z: Tuesday 2030-01-15, noon in Chicago).
// Synthetic fixture accounts only. Four added backgrounds: "Walk fixed" (the fixed background) and "Walk A/B/C" (the rotation list).
//
// Date fixture (owner-approved route; the runner's chain host has no clock-advance route): "crossing N days" moves the rotation start date AND every stored
// random-order start date N days into the past, together, in the walkthrough's OWN database (E2E_DB_NAME). Every period boundary therefore moves exactly as if
// N days had passed; the seeds and the preceding-background records are untouched. The server's resolver, image route and preview then run unchanged.
// Restart: the runner restarts its host only on exit code 75, so the restart step starts a SECOND chain host process on 127.0.0.1:5073 against the same
// database and storage, with the same injected clock, and compares its answer; it is stopped afterwards.
// Image links are checked with a fresh HTTP request straight to the API (its own request context, no browser cache), never through the page.
//
// R1 Daily Random starting tomorrow: the fixed background shows.     R2 cross into the start date: a rotation theme shows; the fixed image's link still loads.
// R3 cross the next midnight: no repeat; the outgoing link loads.    R4 a newly started backend process shows the same theme.
// R5 Weekly Sequential: fixed until the start; cross two week starts. R6 inactivate a listed image: it drops out at once.
// R7 usable set held steady: three more boundaries, no consecutive repeat.
// R8 the unavailable entry is made available again, Random is saved; "Shuffle again" alone keeps the background until the next boundary, then the new order
//    applies and the outgoing background's link still loads.
// R9 the fixed background cannot be made unavailable (disabled in the UI, refused by the server).   R10 back to Manual: the fixed background shows.

test.describe.configure({ mode: "serial" });

const stamp = Date.now();
const PW = "Walkthrough-Theme-Pass-1!";
const API = "http://127.0.0.1:5072";
const SECOND_HOST = "http://127.0.0.1:5073";
const NAMES = ["Walk fixed", "Walk A", "Walk B", "Walk C"] as const;
type Name = (typeof NAMES)[number];
const url = {} as Record<Name, string>;
const ids = {} as Record<Name, string>;

let browserRef: Browser;
let admin: Page;

function out(): string {
  const dir = process.env.LOGIN_THEME_E2E_OUT ?? test.info().outputDir;
  mkdirSync(dir, { recursive: true });
  return dir;
}
const shot = (page: Page, name: string) => page.screenshot({ path: path.join(out(), name), fullPage: true });

function database(): string {
  const db = process.env.E2E_DB_NAME ?? "";
  expect(/^AlveraWalk_[A-Za-z0-9_]+$/.test(db), "E2E_DB_NAME is the walkthrough's own database").toBe(true);
  return db;
}

/** One SQL statement against this walkthrough's own database (never Dev-Data or AlveraDev); returns the trimmed output. */
function sql(statement: string): string {
  return execFileSync("sqlcmd", ["-S", sqlServer, "-d", database(), "-E", "-C", "-I", "-b", "-h", "-1", "-W", "-Q", `SET NOCOUNT ON; ${statement}`],
    { encoding: "utf8", stdio: "pipe", timeout: 30_000 }).trim();
}

/** The date fixture: N days pass. The rotation start date and every random-order start date move N days into the past, together, in ONE transaction. */
function daysPass(days: number) {
  sql(`SET XACT_ABORT ON; BEGIN TRANSACTION; UPDATE [LoginPresentationSettings] SET [RotationStartDate] = DATEADD(day, -${days}, [RotationStartDate]) WHERE [RotationStartDate] IS NOT NULL;`
    + ` UPDATE [LoginThemeRotationEpochs] SET [StartDate] = DATEADD(day, -${days}, [StartDate]); COMMIT TRANSACTION;`);
}

async function call(page: Page, method: string, target: string, body?: unknown) {
  const csrf = (await (await page.request.get("/api/auth/csrf-token")).json()).token as string;
  return page.request.fetch(target, { method, headers: { "X-CSRF-Token": csrf, "Content-Type": "application/json" }, data: body === undefined ? undefined : JSON.stringify(body) });
}

/** What the sign-in page is told to show, read from the given API with a fresh request context: a background name. */
async function shown(base = API): Promise<Name> {
  const ctx = await playwrightRequest.newContext({ baseURL: base });
  try {
    const res = await ctx.get("/api/public/login-presentation");
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { background: { kind: string; url?: string } };
    expect(body.background.kind, "every background in this walkthrough is an added image").toBe("added");
    const name = NAMES.find((n) => url[n] === body.background.url);
    expect(name, `known background for ${body.background.url}`).toBeTruthy();
    return name!;
  } finally { await ctx.dispose(); }
}

/** The image link's status from a fresh HTTP request straight to the API (no browser, no cache). */
async function link(name: Name, base = API): Promise<number> {
  const ctx = await playwrightRequest.newContext({ baseURL: base });
  try { return (await ctx.get(url[name], { headers: { "Cache-Control": "no-cache" } })).status(); } finally { await ctx.dispose(); }
}

interface AdminView { rowVersion: string; added: { id: string; rowVersion: string }[]; schedule: { today: string; preview: { addedImageId: string | null }[]; scheduledRandomOrderFrom: string | null } }
const adminView = async () => (await (await admin.request.get("/api/config/login-presentation")).json()) as AdminView;
const nameOf = (id: string | null) => NAMES.find((n) => ids[n] === id)!;

/** The sign-in page in a fresh, signed-out context shows the background the API names. */
async function signInPageShows(name: Name, screenshot: string) {
  const page = await (await browserRef.newContext()).newPage();
  await page.goto("/login");
  await expect(page.getByTestId("signin-backdrop")).toHaveAttribute("style", new RegExp(url[name].replace(/[.]/g, "\\.")));
  await shot(page, screenshot);
  await page.context().close();
}

async function openTab() {
  await admin.goto("/admin/configuration?tab=sign-in-screen");
  await expect(admin.getByRole("heading", { name: "Sign-in screen", level: 2 })).toBeVisible();
}

async function save() {
  await admin.getByRole("button", { name: "Save" }).click();
  await expect(admin.getByText("Sign-in screen saved.")).toBeVisible();
}

/** A solid-colour 640 x 400 PNG drawn by the browser's canvas (no image library needed), distinct per shade. */
async function png(shade: number): Promise<Buffer> {
  const b64 = await admin.evaluate((s) => {
    const c = document.createElement("canvas");
    c.width = 640; c.height = 400;
    const g = c.getContext("2d")!;
    g.fillStyle = `rgb(${s}, ${255 - s}, 90)`;
    g.fillRect(0, 0, 640, 400);
    return c.toDataURL("image/png").split(",")[1];
  }, shade);
  return Buffer.from(b64, "base64");
}

test.beforeAll(({ browser }) => { browserRef = browser; });
test.afterAll(async () => { await admin?.context().close(); });

test("R0 fixture: an administrator with the presentation permission adds four backgrounds", async ({ request }) => {
  expect(process.env.E2E_CLOCK_MODE, "the walkthrough needs the injected clock (-InjectedClockUtc 2030-01-15T18:00:00Z)").toBe("injected");
  const granter = { username: `theme-granter-${stamp}`, role: "Admin", withStaffProfile: true, password: PW };
  const presenter = { username: `theme-admin-${stamp}`, role: "Admin", withStaffProfile: true, password: PW };
  expect((await createAccount(request, granter)).status()).toBe(201);
  const created = await createAccount(request, presenter);
  expect(created.status()).toBe(201);
  const presenterId = ((await created.json()) as { id: string }).id;

  const g = await (await browserRef.newContext()).newPage();
  await g.goto("/login");
  await g.getByLabel("Username").fill(granter.username);
  await g.getByLabel("Password").fill(PW);
  await g.getByRole("button", { name: "Sign in" }).click();
  await expect(g.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  expect((await call(g, "PUT", `/api/auth/${presenterId}/presentation-administrator`, { granted: true })).status()).toBe(200);
  await g.context().close();

  admin = await (await browserRef.newContext()).newPage();
  await admin.goto("/login");
  await admin.getByLabel("Username").fill(presenter.username);
  await admin.getByLabel("Password").fill(PW);
  await admin.getByRole("button", { name: "Sign in" }).click();
  await expect(admin.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  for (const [i, name] of NAMES.entries()) {
    const csrf = (await (await admin.request.get("/api/auth/csrf-token")).json()).token as string;
    const res = await admin.request.post("/api/config/login-presentation/backgrounds", {
      headers: { "X-CSRF-Token": csrf },
      multipart: { file: { name: `walk-${i}.png`, mimeType: "image/png", buffer: await png(40 + i * 60) }, displayName: name, suggestedDisplayMode: "Fill", publicAcknowledged: "true" },
    });
    expect(res.status(), `add ${name}`).toBe(201);
    ids[name] = ((await res.json()) as { id: string }).id;
    const [sha, ext] = sql(`SELECT [Sha256] + '|' + [Extension] FROM [LoginBackgroundImages] WHERE [Id] = '${ids[name]}';`).split("|");
    url[name] = `/api/public/login-background/${sha}.${ext}`;
  }
  expect((await adminView()).schedule.today).toBe("2030-01-15");
});

test("R1 Daily Random starting tomorrow: the fixed background still shows", async () => {
  await openTab();
  await admin.getByRole("radio", { name: "Walk fixed", exact: true }).check();
  await admin.getByRole("radio", { name: /^Scheduled/ }).check();
  await admin.getByRole("radio", { name: /^Daily/ }).check();
  await admin.getByRole("radio", { name: /^Random/ }).check();
  for (const name of ["Walk A", "Walk B", "Walk C"]) {
    await admin.getByRole("combobox", { name: "Add a background" }).selectOption({ label: name });
    await admin.getByRole("button", { name: "Add to rotation" }).click();
  }
  await admin.getByLabel("Start date", { exact: true }).fill("2030-01-16");
  await save();
  await shot(admin, "R1-editor-daily-random.png");
  expect(await shown()).toBe("Walk fixed");
  await signInPageShows("Walk fixed", "R1-signin-fixed.png");
});

let day1: Name;
let day2: Name;

test("R2 cross into the start date: the rotation's first theme shows and the fixed background's link still loads", async () => {
  daysPass(1);
  day1 = await shown();
  expect(["Walk A", "Walk B", "Walk C"]).toContain(day1);
  expect(await link("Walk fixed"), "the outgoing fixed background is in its grace period").toBe(200);
  expect(await link(day1)).toBe(200);
  await signInPageShows(day1, "R2-signin-first-day.png");
});

test("R3 cross the next midnight: a different theme, and yesterday's link still loads", async () => {
  daysPass(1);
  day2 = await shown();
  expect(day2, "no consecutive repeat").not.toBe(day1);
  expect(await link(day1), "the outgoing background is in its grace period").toBe(200);
  expect(await link("Walk fixed"), "two periods later the fixed background is no longer served").toBe(404);
  await signInPageShows(day2, "R3-signin-second-day.png");
});

test("R4 a newly started backend process on the same database shows the same theme", async () => {
  const storage = process.env.E2E_STORAGE_ROOT ?? "";
  expect(storage).toMatch(/[\\/]Storage[\\/]walkthrough-AlveraWalk_/);
  const dll = path.resolve(process.cwd(), "..", "Alveara.Api.ChainHost", "bin", "Debug", "net10.0", "Alveara.Api.ChainHost.dll");
  const server = process.env.ALVERA_SQL_SERVER ?? ".\\SQLEXPRESS";
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.ASPNETCORE_URLS;                                                                              // as the runner does: the host listens on CHAIN_URL only
  const host = spawn("dotnet", [dll], {
    cwd: path.dirname(dll),
    stdio: "ignore",
    env: {
      ...env, ASPNETCORE_ENVIRONMENT: "Test", TestSupport__Enabled: "true", CHAIN_URL: SECOND_HOST, CHAIN_CLOCK_MODE: "injected", CHAIN_CLOCK_UTC: "2030-01-15T18:00:00Z",
      ConnectionStrings__Alveara: `Server=${server};Database=${database()};Trusted_Connection=True;TrustServerCertificate=True`,
      StorageRoot: storage, DataProtectionKeysPath: storage.replace(/([\\/])Storage([\\/])/, "$1Keys$2"), Backup__Root: storage.replace(/([\\/])Storage([\\/])/, "$1Backup$2"),
    },
  });
  try {
    let up = false;
    for (let i = 0; i < 40 && !up; i++) {
      expect(host.exitCode, "the second host is still running").toBeNull();
      try { up = (await fetch(`${SECOND_HOST}/api/setup/status`)).status > 0; } catch { await new Promise((r) => setTimeout(r, 1500)); }
    }
    expect(up, "the second host answered").toBe(true);
    expect(await shown(SECOND_HOST)).toBe(day2);
    expect(await link(day2, SECOND_HOST)).toBe(200);
  } finally {
    // stop the second host and wait until it has really exited, so no connection of it is left when the runner drops the database
    if (host.exitCode === null && host.signalCode === null) {
      const exited = new Promise<void>((resolve) => host.once("exit", () => resolve()));
      host.kill();
      await Promise.race([exited, new Promise((r) => setTimeout(r, 30_000))]);
    }
    expect(host.exitCode !== null || host.signalCode !== null, "the second host has exited").toBe(true);
  }
});

test("R5 Weekly Sequential: the fixed background until the start, then the list in order across two week starts", async () => {
  await openTab();
  await admin.getByRole("radio", { name: /^Weekly/ }).check();
  await admin.getByRole("radio", { name: /^Sequential/ }).check();
  await expect(admin.getByRole("combobox", { name: "Week starts on" })).toHaveValue("Monday");
  await admin.getByRole("combobox", { name: "Start date", exact: true }).selectOption("2030-01-21");
  await save();
  await shot(admin, "R5-editor-weekly-sequential.png");
  expect(await shown()).toBe("Walk fixed");
  daysPass(7);                                                                                             // the start date (Monday 2030-01-21) is today's week
  expect(await shown()).toBe("Walk A");
  daysPass(7);                                                                                             // the next week start
  expect(await shown()).toBe("Walk B");
  expect(await link("Walk A"), "last week's background is in its grace period").toBe(200);
  await signInPageShows("Walk B", "R5-signin-week-two.png");
});

const steady: Name[] = [];

test("R6 inactivating a listed image drops it out at once", async () => {
  await openTab();
  await admin.getByRole("button", { name: "Make Walk B unavailable" }).click();
  await expect(admin.getByText("Background made unavailable.")).toBeVisible();
  await expect(admin.getByText("(unavailable — skipped)")).toBeVisible();
  await shot(admin, "R6-editor-unavailable.png");
  const now = await shown();
  expect(now, "the unavailable image is never shown").not.toBe("Walk B");
  expect(await link("Walk B")).toBe(404);
  steady.push(now);
});

test("R7 with the usable set held steady, three more boundaries without a consecutive repeat", async () => {
  for (let i = 0; i < 3; i++) {
    daysPass(7);
    steady.push(await shown());
  }
  for (let i = 1; i < steady.length; i++) expect(steady[i], `boundary ${i}: ${steady.join(" -> ")}`).not.toBe(steady[i - 1]);
  expect(steady.every((n) => n === "Walk A" || n === "Walk C")).toBe(true);
});

test("R8 Random, then Shuffle again: the background stays until the next boundary, then the new order applies; the outgoing link still loads", async () => {
  await openTab();
  await admin.getByRole("list", { name: "Unavailable backgrounds" }).getByRole("listitem").filter({ hasText: "Walk B" }).getByRole("button", { name: "Make available" }).click();
  await expect(admin.getByText("Background made available.")).toBeVisible();
  await openTab();
  await expect(admin.getByText("(unavailable — skipped)")).toHaveCount(0);
  await admin.getByRole("radio", { name: /^Random/ }).check();
  await save();

  const before = await shown();
  await admin.getByRole("button", { name: "Shuffle again" }).click();
  await expect(admin.getByText(/If Shuffle again is the only change, the background shown now stays until then/)).toBeVisible();
  await save();
  await shot(admin, "R8-editor-shuffle-saved.png");
  expect(await shown(), "Shuffle again alone does not change today's background").toBe(before);
  const view = await adminView();
  expect(view.schedule.scheduledRandomOrderFrom, "the new order starts at the next week start").not.toBeNull();
  const next = nameOf(view.schedule.preview[1].addedImageId);

  daysPass(7);
  const after = await shown();
  expect(after, "the new order's first period, as the server's preview said").toBe(next);
  expect(after, "no consecutive repeat across the new order's start").not.toBe(before);
  expect(await link(before), "the outgoing background's link still loads").toBe(200);
  await signInPageShows(after, "R8-signin-new-order.png");
});

test("R9 the fixed background cannot be made unavailable", async () => {
  await openTab();
  await expect(admin.getByRole("button", { name: "Make Walk fixed unavailable" })).toBeDisabled();
  const fixed = (await adminView()).added.find((a) => a.id === ids["Walk fixed"])!;
  const res = await call(admin, "PUT", `/api/config/login-presentation/backgrounds/${ids["Walk fixed"]}/active`, { isActive: false, rowVersion: fixed.rowVersion });
  expect(res.status()).toBe(409);
  expect(((await res.json()) as { error: string }).error).toBe("background_in_use");
});

test("R10 back to Manual: the fixed background shows", async () => {
  await openTab();
  await admin.getByRole("radio", { name: /^Manual/ }).check();
  await save();
  await shot(admin, "R10-editor-manual.png");
  expect(await shown()).toBe("Walk fixed");
  expect(await link("Walk fixed")).toBe(200);
  await signInPageShows("Walk fixed", "R10-signin-manual.png");
});
