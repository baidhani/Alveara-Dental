import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { sqlServer } from "../e2e/support/sqlServer";

// ALV-N028 G9 stage 14 (owner decision 2026-12-13, Option A): what S09.0180 and stage 14 share for the harness checkpoint and its one requested restore.
// The runner (scripts/Invoke-AccumulatedChain.ps1 + scripts/chain/ChainCheckpoint.ps1) answers the control requests; this file only asks, reads and records.
// Every path and database here is checked to be this run's own before it is used: AlveraChain_<run id> and <data root>\Test-Data\Chain\<run id>.

type Ack = { ok: boolean; detail: string; [key: string]: unknown };
const ACK = { stop: "stopped.ack", start: "started.ack", checkpoint: "checkpoint.ack", restore: "restore.ack" } as const;

/** One request to the chain runner's control channel and its acknowledgement. Written whole, then renamed, so the runner never reads a partial request. */
export async function chainControl(action: keyof typeof ACK, body?: Record<string, string>, timeout = 300_000): Promise<Ack> {
  const dir = process.env.CHAIN_API_CONTROL;
  expect(dir, "CHAIN_API_CONTROL is set by the chain runner").toBeTruthy();
  const ack = path.join(dir!, ACK[action]);
  if (fs.existsSync(ack)) fs.rmSync(ack);
  const request = path.join(dir!, `${action}.request`);
  fs.writeFileSync(`${request}.tmp`, body ? JSON.stringify(body) : new Date().toISOString());
  fs.renameSync(`${request}.tmp`, request);
  await expect.poll(() => fs.existsSync(ack), { timeout, intervals: [250] }).toBe(true);
  return JSON.parse(fs.readFileSync(ack, "utf8").replace(/^\uFEFF/, "")) as Ack;
}

/** This run's id, database and folder, each proven to belong together before anything is read or changed. */
export function runOwned() {
  const runId = path.basename(process.env.CHAIN_OUT ?? "");
  expect(runId, "CHAIN_OUT ends with this run's id").toMatch(/^[0-9a-f]{32}$/);
  const db = process.env.E2E_DB_NAME ?? "";
  expect(db, "E2E_DB_NAME is this run's chain database").toBe(`AlveraChain_${runId}`);
  const runRoot = path.join(process.env.ALVERA_DATA_ROOT ?? "C:\\.alvera-data", "Test-Data", "Chain", runId);
  return { runId, db, runRoot, storage: path.join(runRoot, "Storage"), backup: path.join(runRoot, "Backup") };
}

/** A path strictly inside this run's folder (refuses anything else). */
export function insideRun(p: string): string {
  const { runRoot } = runOwned();
  const full = path.resolve(p);
  expect(full.toLowerCase().startsWith(path.resolve(runRoot).toLowerCase() + path.sep), `${full} is inside this run's folder`).toBe(true);
  return full;
}

/** A read-only query against this run's database; one value per line. The statement text is fixed by the caller, never user input. */
export function sql(query: string, database = runOwned().db): string[] {
  return execFileSync("sqlcmd", ["-S", sqlServer, "-d", database, "-E", "-b", "-h", "-1", "-W", "-Q", `SET NOCOUNT ON; ${query}`], { encoding: "utf8" })
    .split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
}

export type StoredFile = { name: string; isBlob: boolean; lastWriteUtc: string; bytes: number };
/** The files directly in this run's documents folder, as the product's orphan rule sees them: a stored file is named like a GUID without hyphens (IBlobStorage.ListAsync). */
export function storageFiles(): StoredFile[] {
  const { storage } = runOwned();
  if (!fs.existsSync(storage)) return [];
  return fs.readdirSync(storage, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => {
    const s = fs.statSync(path.join(storage, e.name));
    return { name: e.name, isBlob: /^[0-9a-f]{32}$/i.test(e.name), lastWriteUtc: s.mtime.toISOString(), bytes: s.size };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

/** Every file anywhere under the documents folder (subfolders too): what a person counting files on disk sees (Q-5cx). */
export function allStorageFiles(): string[] {
  const { storage } = runOwned();
  const found: string[] = [];
  const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else found.push(path.relative(storage, p)); } };
  if (fs.existsSync(storage)) walk(storage);
  return found.sort();
}

export type Ledger = { entryNumber: number; kind: string; amount: number; balanceAfter: number }[];
export type PracticeRecords = {
  patients: { id: string; name: string; active: boolean | null }[];
  ledgers: Record<string, Ledger>;
  documents: Record<string, string[]>;
  database: { documents: number; referencedBlobs: string[]; accounts: string[] };
  storage: StoredFile[];
};

const get = async <T>(page: Page, url: string) => {
  const r = await page.request.get(url);
  expect(r.status(), `${url}: ${r.status()}`).toBe(200);
  return (await r.json()) as T;
};
const itemsOf = <T>(body: unknown) => (Array.isArray(body) ? body : (body as { items: T[] }).items) as T[];

/**
 * The records the restore is judged by, read through the product (patients, ledgers, documents) and the database (document rows, the stored files they point to,
 * the accounts). admin reads patients and documents; billing reads ledgers. The same reader before the checkpoint, before the restore and after it.
 */
export async function practiceRecords(admin: Page, billing: Page, patients: Record<string, string>): Promise<PracticeRecords> {
  type P = { id: string; firstName: string; lastName: string; isActive?: boolean };
  const list = itemsOf<P>(await get<unknown>(admin, "/api/patients?includeInactive=true&take=50"));
  const ledgers: Record<string, Ledger> = {}, documents: Record<string, string[]> = {};
  for (const [key, id] of Object.entries(patients)) {
    const account = await get<{ entries: { entryNumber: number; kind: string; amount: number; balanceAfter: number }[] }>(billing, `/api/patients/${id}/billing`);
    ledgers[key] = account.entries.map(({ entryNumber, kind, amount, balanceAfter }) => ({ entryNumber, kind, amount, balanceAfter }));
    const docs = await get<{ entries: { kind: string; title: string }[] }>(admin, `/api/patients/${id}/documents`);
    documents[key] = docs.entries.filter((e) => e.kind === "Document").map((e) => e.title).sort();
  }
  return {
    patients: list.map((p) => ({ id: p.id, name: `${p.firstName} ${p.lastName}`, active: p.isActive ?? null })).sort((a, b) => a.id.localeCompare(b.id)),
    ledgers, documents,
    database: {
      documents: Number(sql("SELECT COUNT(*) FROM Documents")[0]),
      referencedBlobs: sql("SELECT LOWER(REPLACE(CONVERT(varchar(36), BlobId), '-', '')) FROM Documents UNION SELECT LOWER(REPLACE(CONVERT(varchar(36), PhotoBlobId), '-', '')) FROM StaffProfiles WHERE PhotoBlobId IS NOT NULL").sort(),
      accounts: sql("SELECT Username FROM UserAccounts").sort(),
    },
    storage: storageFiles(),
  };
}

/** Evidence written into this run's evidence folder (CHAIN_OUT); kept after the run. Never holds a credential, a token or key material. */
export function writeEvidence(name: string, value: unknown): string {
  expect(name).toMatch(/^[a-z0-9-]+\.json$/);
  const file = path.join(process.env.CHAIN_OUT!, name);
  fs.writeFileSync(file, JSON.stringify(value, null, 1));
  return file;
}
export function readEvidence<T>(name: string): T {
  const file = path.join(process.env.CHAIN_OUT ?? "", name);
  expect(fs.existsSync(file), `${name} was written earlier in this run (S09.0180)`).toBe(true);
  return JSON.parse(fs.readFileSync(file, "utf8")) as T;
}
