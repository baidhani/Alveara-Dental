import fs from "node:fs";
import path from "node:path";
import { test, expect } from "./harness";   // G9 R01: every step runs under the 14.e / 14.f checks
import type { Browser, Page } from "@playwright/test";
import { ADMIN, ADMIN_PASSWORD, call, clockNow, csrf, signIn } from "./stage3-support";
import { R05_PASSWORD } from "./r05Accounts";
import { allStorageFiles, chainControl, insideRun, practiceRecords, readEvidence, runOwned, sql, storageFiles, writeEvidence } from "./checkpointSupport";
import type { PracticeRecords } from "./checkpointSupport";

// ALV-N028 G9: stage 14 - backup and restore (R05 13.03, 13.04, 13.06, Step 161, raw-log L999, L1008, L1333; manifest S14.0010 to S14.0040). The last stage.
// 13.03 and 13.04 use the PRODUCT: the Backup & recovery screen, the recovery key, a manual backup, and a backup failure reaching every administrator (PD-25: the in-app inbox and the
// persistent administrator banner, F-152). 13.06 and Step 161 use the HARNESS restore the owner approved on 2026-12-13 (Option A): the chain runner restores the COPY_ONLY checkpoint it
// took at S09.0180 over this run's own database, once, because this step asks for it, while the API is stopped; it never restores to recover from a failure. That is not the product's
// restore: the product has no in-place restore, and its restore drill (/api/backup/backups/{id}/restore-drill) restores into a separate target and leaves the live data alone.
// Production restore stays in ALV-N013's scope. The restore is the last change this stage makes: S14.0030 and S14.0040 only sign in and read after it.
// The orphan-file report (Q-5cw, Q-5cx) lists a stored file only when it is older than an hour by the PRACTICE clock. The chain's clock is injected (January 2026) while the files carry the
// machine's real write time, so before the restore this stage sets the write time of the files stages 10 and 11 stored to two hours before the injected time (recorded, originals kept in the
// evidence), and leaves one file as it was: that one is newer than the practice clock and must not be listed.

test.describe.configure({ mode: "serial" });

type Settings = { scheduleEnabled: boolean; scheduleIntervalHours: number; retentionCount: number; destinationDirectory: string; destinationIsDefault: boolean;
  recoveryKeyConfigured: boolean; recoveryKeyFingerprint: string | null; requiredSuccessfulVerifications: number; verificationCadenceDays: number; rowVersion: string };
type Rec = { id: string; status: string; failureCode: string | null; completedAtUtc: string | null; sizeBytes: number | null };
type Status = { settings: Settings; lastSuccess: Rec | null; lastFailure: Rec | null; latestAttemptFailed: boolean };
type Alert = { id: string; kind: string; createdAtUtc: string; delivery: string };
type Checkpoint = PracticeRecords & { patientKeys: Record<string, string>; checkpoint: { name: string; database: string; backupSetGuid: string; sha256: string; clockUtc: string } };

const pages: Record<string, Page> = {};
const evidence: Record<string, unknown> = {};
const get = async <T>(page: Page, url: string) => (await (await page.request.get(url)).json()) as T;
const status = (page = pages.admin) => get<Status>(page, "/api/backup/status");
const ADMIN_ROLE_ACCOUNTS = "SELECT COUNT(*) FROM UserAccounts WHERE IsDisabled = 0 AND Role = (SELECT Role FROM UserAccounts WHERE Username = N'stage0-admin')";

async function gotoBackup(page: Page) {
  await page.goto("/admin/backup");
  await expect(page.getByRole("heading", { name: "Backup & recovery" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Backup status" })).toBeVisible();
}

async function newSession(browser: Browser, username: string, password: string) {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, username, password);
  return page;
}

/**
 * The recovery key is set up with a request the test trace never records: the answer carries the private key and its passphrase ONCE, and a failure trace keeps every
 * response the browser context saw. Sent straight to this run's API (loopback) with the signed-in administrator's cookies and anti-forgery token; only facts about the
 * answer leave this function, never the key or the passphrase.
 */
async function setUpRecoveryKey(page: Page) {
  const token = await csrf(page);
  const cookie = (await page.context().cookies(new URL(page.url()).origin)).map((c) => `${c.name}=${c.value}`).join("; ");
  const r = await fetch("http://127.0.0.1:5072/api/backup/recovery-key", {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": token, Cookie: cookie },
    body: JSON.stringify({ currentPassword: ADMIN_PASSWORD, replaceExisting: false }), signal: AbortSignal.timeout(60_000),
  });
  const body = (await r.json().catch(() => ({}))) as { recoveryKey?: unknown; passphrase?: unknown; fingerprint?: unknown; error?: unknown };
  return { status: r.status, error: body.error ?? null, keyGiven: typeof body.recoveryKey === "string" && body.recoveryKey.length > 100,
    passphraseGiven: typeof body.passphrase === "string" && body.passphrase.length >= 16, fingerprint: typeof body.fingerprint === "string" ? body.fingerprint : null,
    noStore: r.headers.get("cache-control") === "no-store" };
}

async function saveSettings(destinationDirectory: string | null) {
  const s = (await status()).settings;
  return call(pages.admin, "put", "/api/backup/settings", { scheduleEnabled: false, scheduleIntervalHours: s.scheduleIntervalHours, retentionCount: s.retentionCount,
    destinationDirectory, requiredSuccessfulVerifications: s.requiredSuccessfulVerifications, verificationCadenceDays: s.verificationCadenceDays, rowVersion: s.rowVersion });
}

/** Clicks "Run backup now" and returns the API's answer to that click. */
async function backupFromScreen(page: Page) {
  const answer = page.waitForResponse((r) => r.url().endsWith("/api/backup/backups") && r.request().method() === "POST", { timeout: 180_000 });
  await page.getByRole("button", { name: "Run backup now" }).click();
  const r = await answer;
  return { status: r.status(), body: (await r.json().catch(() => ({}))) as Record<string, unknown> };
}

test.beforeAll(async ({ browser }) => {
  pages.admin = await newSession(browser, ADMIN, ADMIN_PASSWORD);
  pages.billing1 = await newSession(browser, "billing1", R05_PASSWORD);
});

test.afterAll(() => {
  if (Object.keys(evidence).length > 0) writeEvidence("stage-14-evidence.json", evidence);
});

test("[S14.0010] 13.03 Backup & Recovery shows the last backup or a plain statement that none exists", async () => {
  const s = await status();
  evidence.initialStatus = { lastSuccess: s.lastSuccess?.id ?? null, recoveryKeyConfigured: s.settings.recoveryKeyConfigured, destinationIsDefault: s.settings.destinationIsDefault };
  const page = pages.admin;
  await gotoBackup(page);
  const panel = page.getByRole("region", { name: "Backup status" });
  if (s.lastSuccess === null) {
    await expect(panel, "no backup yet is said plainly").toContainText("Last successful backup");
    await expect(panel).toContainText("none yet");
    await expect(page.getByText("No backups yet"), "the history says there is none").toBeVisible();
  } else {
    await expect(panel).not.toContainText("none yet");
  }
  if (!s.settings.recoveryKeyConfigured) {
    await expect(panel.getByText("No recovery key is set up"), "the missing key is explained").toBeVisible();
    await expect(page.getByRole("button", { name: "Run backup now" }), "no backup can be started without a key").toBeDisabled();
  }
  if (!s.settings.recoveryKeyConfigured) {
    const refused = await call(page, "post", "/api/backup/backups", {});
    expect([refused.status, refused.body.error], "the API refuses a backup without a key, before any attempt").toEqual([409, "recovery_key_required"]);
    expect((await status()).lastFailure?.id ?? null, "the refusal recorded no failed attempt").toBe(s.lastFailure?.id ?? null);
  }
});

test("[S14.0020] 13.04 taking a backup completes and appears in the status; failures reach the operator-visible channel (PD-25)", async () => {
  test.setTimeout(600_000);
  const page = pages.admin;
  const { backup } = runOwned();
  if (!(await status()).settings.recoveryKeyConfigured) {
    const key = await setUpRecoveryKey(page);
    expect([key.status, key.error], "the recovery key is set up after the password step-up").toEqual([200, null]);
    expect([key.keyGiven, key.passphraseGiven, key.noStore], "the key file and its passphrase are given once, not cacheable").toEqual([true, true, true]);
    expect((await status()).settings.recoveryKeyFingerprint, "the status shows the key's fingerprint").toBe(key.fingerprint);
    evidence.recoveryKey = { status: key.status, fingerprintShown: key.fingerprint !== null };       // never the key or the passphrase
  }
  const test1 = await call(page, "post", "/api/backup/notifications/test", {});
  expect([test1.status, test1.body.kind, test1.body.delivery], "the test notification is delivered").toEqual([200, "TestNotification", "Delivered"]);

  // A manual backup from the screen completes and is the status's last success.
  await gotoBackup(page);
  const made = await backupFromScreen(page);
  expect(made.status, JSON.stringify(made.body)).toBe(201);
  expect(made.body.status).toBe("Succeeded");
  const after = await status();
  expect(after.lastSuccess?.id, "the status names the backup just taken").toBe(made.body.id);
  expect(after.latestAttemptFailed).toBe(false);
  await expect(page.getByRole("region", { name: "Backup status" })).not.toContainText("none yet");
  expect((await get<Rec[]>(page, "/api/backup/history")).find((r) => r.id === made.body.id)?.status, "the history lists the backup as succeeded").toBe("Succeeded");
  evidence.backup = { id: made.body.id, sizeBytes: made.body.sizeBytes, includedAssetClasses: made.body.includedAssetClasses };

  // A failure: the destination is a folder of this run that is then replaced by a file, so the next backup cannot write there.
  const destination = insideRun(path.join(backup, "s14-unavailable"));
  const saved = await saveSettings(destination);
  expect(saved.status, JSON.stringify(saved.body)).toBe(200);
  fs.rmSync(destination, { recursive: true, force: true });
  fs.writeFileSync(destination, "chain stage 14: a file where the backup folder should be");
  const unreadBefore = (await get<{ items: { kind: string }[] } | { kind: string }[]>(page, "/api/notifications?status=unread"));
  const backupNoticesBefore = (Array.isArray(unreadBefore) ? unreadBefore : unreadBefore.items).filter((n) => n.kind === "backup.alert").length;
  await gotoBackup(page);
  const failed = await backupFromScreen(page);
  expect([failed.status, failed.body.error], "the backup fails with a safe code").toEqual([500, "destination_unavailable"]);
  await expect(page.getByRole("alert").filter({ hasText: "The most recent backup FAILED" }), "the screen says the latest backup failed").toBeVisible();
  const failure = await status();
  expect([failure.latestAttemptFailed, failure.lastFailure?.failureCode]).toEqual([true, "destination_unavailable"]);
  expect(failure.lastSuccess?.id, "the earlier success is still the last success").toBe(made.body.id);

  // PD-25: the failure reaches every administrator's inbox, as an urgent backup alert, and the persistent administrator banner.
  const alerts = await get<Alert[]>(page, "/api/backup/alerts/unacknowledged");
  const alert = alerts.filter((a) => a.kind === "BackupFailed").at(-1);
  expect(alert, "an unacknowledged BackupFailed alert exists").toBeTruthy();
  expect(alert!.delivery, "both channels delivered").toBe("Delivered");
  const sourceKey = `BackupAlert:${alert!.id.replace(/-/g, "").toLowerCase()}`;
  const recipients = Number(sql(`SELECT COUNT(DISTINCT RecipientUserId) FROM Notifications WHERE SourceKey = N'${sourceKey}' AND Priority = N'Urgent'`)[0]);
  const admins = Number(sql(ADMIN_ROLE_ACCOUNTS)[0]);
  expect(admins).toBeGreaterThan(0);
  expect(recipients, "every enabled administrator got the alert in the inbox, urgent").toBe(admins);
  const unreadAfter = (await get<{ items: { kind: string }[] } | { kind: string }[]>(page, "/api/notifications?status=unread"));
  expect((Array.isArray(unreadAfter) ? unreadAfter : unreadAfter.items).filter((n) => n.kind === "backup.alert").length, "the administrator's own inbox holds it").toBe(backupNoticesBefore + 1);
  await page.goto("/");
  const banner = page.getByRole("alert", { name: "Backup alerts" });
  await expect(banner, "the administrator banner shows the failure").toContainText("A backup failed");
  await expect(banner).toContainText("System Status keeps warning until a later backup or restore check succeeds");
  const desk = await (await page.context().browser()!.newContext()).newPage();
  await signIn(desk, "frontdesk1", R05_PASSWORD);
  await expect(desk.getByRole("alert", { name: "Backup alerts" }), "only administrators see the banner").toHaveCount(0);
  await desk.context().close();
  const delivered = await get<{ kind: string; delivery: string }[]>(page, "/api/backup/notifications?take=20");
  expect(delivered.find((n) => n.kind === "BackupFailed")?.delivery, "the durable record says it was delivered").toBe("Delivered");
  evidence.failure = { code: failure.lastFailure?.failureCode, alert: alert!.id, inboxRecipients: recipients, administrators: admins };

  // The destination is put back (the default folder) and a later backup succeeds again.
  fs.rmSync(destination, { force: true });
  const reset = await saveSettings(null);
  expect(reset.status, JSON.stringify(reset.body)).toBe(200);
  const again = await call(page, "post", "/api/backup/backups", {});
  expect(again.status, JSON.stringify(again.body)).toBe(201);
  expect((await status()).latestAttemptFailed, "a later success clears the latest-failed state").toBe(false);
});

test("[S14.0030] 13.06 restoring the checkpoint returns the data as at the checkpoint, snapshot options stay on, and the orphan-file report lists the files nothing points to", async ({ browser }) => {
  test.setTimeout(600_000);
  const cp = readEvidence<Checkpoint>("checkpoint-stage9-records.json");
  const { db, storage } = runOwned();
  expect(cp.checkpoint.database, "the checkpoint is of this run's database").toBe(db);

  // Before: what the restore will undo, kept as evidence.
  const pre = await practiceRecords(pages.admin, pages.billing1, cp.patientKeys);
  expect(pre.documents.alice.length, "stage 10 imported documents after the checkpoint").toBeGreaterThan(0);
  expect(pre.database.documents).toBeGreaterThan(cp.database.documents);
  const added = pre.storage.filter((f) => f.isBlob && !cp.storage.some((c) => c.name === f.name));
  expect(added.length, "stages 10 and 11 stored files after the checkpoint").toBeGreaterThan(1);
  const clock = (await clockNow(pages.admin)).utcNow;
  const aligned = new Date(Date.parse(clock) - 2 * 3_600_000);
  const [control, ...toAlign] = added;
  const alignment = toAlign.map((f) => ({ name: f.name, realWriteUtc: f.lastWriteUtc, setTo: aligned.toISOString() }));
  for (const f of toAlign) { const p = insideRun(path.join(storage, f.name)); fs.utimesSync(p, aligned, aligned); }
  writeEvidence("s14-pre-restore-records.json", { ...pre, clockUtc: clock, alignment, control: { name: control.name, realWriteUtc: control.lastWriteUtc } });
  evidence.preRestore = { documents: pre.database.documents, aliceDocuments: pre.documents.alice.length, addedFiles: added.length, aligned: alignment.length, control: control.name };

  // The one requested restore: API stopped, checkpoint restored by the runner, API started at the preserved injected time.
  const stopped = await chainControl("stop");
  expect(stopped.ok, stopped.detail).toBe(true);
  let restore!: Awaited<ReturnType<typeof chainControl>>;
  try {
    restore = await chainControl("restore", { checkpoint: cp.checkpoint.name, backupSetGuid: cp.checkpoint.backupSetGuid }, 600_000);
  } finally {
    const started = await chainControl("start", { clockUtc: clock });
    expect(started.ok, started.detail).toBe(true);
    expect(Date.parse(String(started.clockUtc)), "the runner started the host at the preserved instant").toBe(Date.parse(clock));
  }
  evidence.restore = restore;
  expect(restore.ok, restore.detail).toBe(true);
  expect(restore.problems, "the runner found the restored content equal to the checkpoint, table by table").toEqual([]);
  expect(restore.options).toEqual({ readCommittedSnapshot: true, snapshotIsolation: true });
  expect(restore.restoreCount, "exactly one restore is recorded for this run's database").toBe(1);

  // After: sign in again (sessions after the checkpoint are gone with it) and read the same records.
  const admin = await newSession(browser, ADMIN, ADMIN_PASSWORD);
  const billing = await newSession(browser, "billing1", R05_PASSWORD);
  const now = await clockNow(admin);
  expect([now.mode, Date.parse(now.utcNow)], "the injected clock did not move backwards").toEqual(["injected", Date.parse(clock)]);
  const post = await practiceRecords(admin, billing, cp.patientKeys);
  expect(post.patients, "the patients are as at the checkpoint").toEqual(cp.patients);
  expect(post.ledgers, "the ledgers are as at the checkpoint").toEqual(cp.ledgers);
  expect(post.documents, "the documents are as at the checkpoint (none for Alice)").toEqual(cp.documents);
  expect(post.database.documents).toBe(cp.database.documents);
  expect(post.database.referencedBlobs, "the stored files the database points to are those of the checkpoint").toEqual(cp.database.referencedBlobs);
  expect(post.database.accounts, "the accounts are those of the checkpoint").toEqual(cp.database.accounts);
  expect(sql(`SELECT CAST(is_read_committed_snapshot_on AS varchar(1)) + '|' + CAST(snapshot_isolation_state AS varchar(1)) FROM sys.databases WHERE name = N'${db}'`, "master"),
    "READ_COMMITTED_SNAPSHOT and ALLOW_SNAPSHOT_ISOLATION are on").toEqual(["1|1"]);
  expect(post.storage.map((f) => f.name), "the restore left every stored file on disk").toEqual(pre.storage.map((f) => f.name));
  pages.admin = admin; pages.billing1 = billing;
  evidence.postRestore = { patients: post.patients.length, documents: post.database.documents, clock: now.utcNow };
});

test("[S14.0040] Step 161 / 13.06 restored data equals the checkpoint; snapshot options on; orphan report lists unreferenced files (Q-5cw, Q-5cx)", async () => {
  const cp = readEvidence<Checkpoint>("checkpoint-stage9-records.json");
  const pre = readEvidence<{ alignment: { name: string }[]; control: { name: string } }>("s14-pre-restore-records.json");
  const page = pages.admin;
  const clock = Date.parse((await clockNow(page)).utcNow);
  const referenced = new Set(sql("SELECT LOWER(REPLACE(CONVERT(varchar(36), BlobId), '-', '')) FROM Documents UNION SELECT LOWER(REPLACE(CONVERT(varchar(36), PhotoBlobId), '-', '')) FROM StaffProfiles WHERE PhotoBlobId IS NOT NULL"));
  const files = storageFiles();
  const expected = files.filter((f) => f.isBlob && !referenced.has(f.name.toLowerCase()) && Date.parse(f.lastWriteUtc) < clock - 3_600_000).map((f) => f.name.toLowerCase()).sort();
  type Summary = { documents: number; ok: number; missing: number; corrupt: number; neverChecked: number; orphans: { blobId: string; sizeBytes: number; lastWriteUtc: string }[] };
  const summary = await get<Summary>(page, "/api/document-storage");
  const listed = summary.orphans.map((o) => o.blobId.replace(/-/g, "").toLowerCase()).sort();
  expect(summary.documents, "Document storage counts the documents of the checkpoint").toBe(cp.database.documents);
  expect(listed, "the report lists exactly the stored files nothing points to and older than an hour").toEqual(expected);
  for (const f of pre.alignment) expect(listed, `${f.name}, stored after the checkpoint, is listed`).toContain(f.name.toLowerCase());
  expect(listed, "the file newer than the practice clock is not listed (the one-hour rule)").not.toContain(pre.control.name.toLowerCase());
  expect(referenced.has(pre.control.name.toLowerCase()), "the control file is unreferenced too").toBe(false);

  await page.goto("/admin/document-storage");
  await expect(page.getByRole("heading", { name: "Document storage" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Storage status" }).getByRole("row", { name: /^Documents/ })).toContainText(String(cp.database.documents));
  const list = page.getByRole("list", { name: "Stored files nothing points to" });
  await expect(list.getByRole("listitem")).toHaveCount(listed.length);
  for (const o of summary.orphans) await expect(list.getByText(o.blobId)).toBeVisible();
  await expect(page.getByText("Only stored document files are counted: files directly in the documents folder named like a stored file."), "the screen explains what is counted (Q-5cx)").toBeVisible();

  // Q-5cx: why a count of the files on disk is larger than the list. Every file is put in exactly one group.
  const onDisk = allStorageFiles();
  const groups = { listed: [] as string[], referenced: [] as string[], newerThanAnHour: [] as string[], notAStoredFileName: [] as string[], inASubfolder: [] as string[] };
  for (const rel of onDisk) {
    const name = path.basename(rel).toLowerCase();
    if (rel.includes(path.sep)) groups.inASubfolder.push(rel);
    else if (!/^[0-9a-f]{32}$/.test(name)) groups.notAStoredFileName.push(rel);
    else if (referenced.has(name)) groups.referenced.push(rel);
    else if (listed.includes(name)) groups.listed.push(rel);
    else groups.newerThanAnHour.push(rel);
  }
  expect(groups.listed.length, "every listed file is on disk").toBe(listed.length);
  expect(groups.newerThanAnHour, "the only unlisted unreferenced file is the control").toEqual([pre.control.name]);
  expect(Object.values(groups).reduce((n, g) => n + g.length, 0)).toBe(onDisk.length);
  evidence.orphanReport = { onDisk: onDisk.length, documents: summary.documents, listed: listed.length, groups: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length])),
    subfolders: [...new Set(groups.inASubfolder.map((r) => r.split(path.sep)[0]))] };
});
