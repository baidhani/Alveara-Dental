import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BACKUP_ID, renderPage, stubApi } from "../../test/backupFixtures";
import type { Api } from "../../test/backupFixtures";
import type { ArchiveInfo } from "../../services/backupApi";
import { restoreUrl } from "./restoreLinks";

/**
 * ALV-N027 S3-11 (A4 R03 F6, row 82; Addendum 01 Revision 3 §5.2): the restore wizard's own page. A source-read request is GET /api/backup/backups/{id}
 * or GET /api/backup/archives; a restore-action request is any preflight, verify or restore-drill call.
 */
afterEach(() => vi.unstubAllGlobals());

const ARCHIVE_REF = "destination:alveara-backup-1.abk";
const archive = (over: Partial<ArchiveInfo> = {}): ArchiveInfo =>
  ({ ref: ARCHIVE_REF, location: "destination", fileName: "alveara-backup-1.abk", sizeBytes: 1024, modifiedUtc: "2026-09-30T08:01:00Z", readable: true, inHistory: true, ...over } as ArchiveInfo);

const sourceReads = (api: Api) => api.calls.filter((c) => c.method === "GET" && (/\/api\/backup\/backups\/[^/]+$/.test(c.url) || c.url.endsWith("/api/backup/archives")));
const restoreActions = (api: Api) => api.calls.filter((c) => /\/(preflight|verify|restore-drill)$/.test(c.url));
const wizard = () => screen.queryByRole("region", { name: "Restore wizard" });

describe("the restore page (ALV-N027 F6, row 82)", () => {
  it("a deep link with backupId reads the source once through GET /api/backup/backups/{id} and shows the wizard for it", async () => {
    const api = stubApi();
    renderPage(restoreUrl({ kind: "backup", id: BACKUP_ID }));
    expect(await screen.findByRole("region", { name: "Restore wizard" })).toHaveTextContent(/backup of /);
    expect(sourceReads(api).map((c) => c.url)).toEqual([`/api/backup/backups/${BACKUP_ID}`]);
    expect(restoreActions(api)).toHaveLength(0);
  });

  it("a deep link with an encoded archiveRef reads the archive list once and shows the wizard for that file", async () => {
    const api = stubApi({ archives: [archive()] });
    renderPage(restoreUrl({ kind: "archive", ref: ARCHIVE_REF }));
    expect(await screen.findByRole("region", { name: "Restore wizard" })).toHaveTextContent("retained backup file alveara-backup-1.abk");
    expect(sourceReads(api).filter((c) => c.url.endsWith("/api/backup/archives"))).toHaveLength(1);
    expect(api.calls.some((c) => c.url.includes("/api/backup/backups/"))).toBe(false);
  });

  for (const [name, permissions] of [["ViewBackupStatus without ManageBackups", ["ViewBackupStatus"]], ["ManageBackups without ViewBackupStatus", ["ManageBackups"]]] as const) {
    it(`${name}: no source-read or restore-action request, nothing of the source shown`, async () => {
      const api = stubApi({ permissions: [...permissions] });
      renderPage(restoreUrl({ kind: "backup", id: BACKUP_ID }));
      await waitFor(() => expect(api.calls.some((c) => c.url.includes("/api/auth/permissions"))).toBe(true));   // the guards decide on the loaded permissions
      await waitFor(() => expect(screen.getByText(/don't have permission/i)).toBeInTheDocument());
      expect(wizard()).not.toBeInTheDocument();
      expect(sourceReads(api)).toHaveLength(0);
      expect(restoreActions(api)).toHaveLength(0);
    });
  }

  for (const [name, query] of [
    ["duplicate backupId", `?backupId=${BACKUP_ID}&backupId=${BACKUP_ID}`],
    ["duplicate archiveRef", `?archiveRef=${encodeURIComponent(ARCHIVE_REF)}&archiveRef=${encodeURIComponent(ARCHIVE_REF)}`],
    ["both parameter types", `?backupId=${BACKUP_ID}&archiveRef=${encodeURIComponent(ARCHIVE_REF)}`],
    ["neither", ""],
    ["malformed GUID", "?backupId=not-a-guid"],
  ] as const) {
    it(`${name}: the invalid-source page, no source-read and no restore-action request`, async () => {
      const api = stubApi({ archives: [archive()] });
      renderPage(`/admin/backup/restore${query}`);
      expect(await screen.findByText("This is not a valid restore source")).toBeInTheDocument();
      expect(wizard()).not.toBeInTheDocument();
      expect(sourceReads(api)).toHaveLength(0);
      expect(restoreActions(api)).toHaveLength(0);
    });
  }

  it("unknown valid GUID: exactly one source read (404 backup_not_found), the unavailable page, no restore action", async () => {
    const unknown = "11111111-2222-4333-8444-555555555555";
    const api = stubApi();
    renderPage(restoreUrl({ kind: "backup", id: unknown }));
    expect(await screen.findByText("This backup is not available")).toBeInTheDocument();
    expect(sourceReads(api).map((c) => c.url)).toEqual([`/api/backup/backups/${unknown}`]);
    expect(restoreActions(api)).toHaveLength(0);
  });

  it("an encoded archive reference not in the authorized list: exactly one archive-list read, the unavailable page, no restore action", async () => {
    const api = stubApi({ archives: [archive()] });
    renderPage(restoreUrl({ kind: "archive", ref: "import:../../elsewhere/other.abk" }));
    expect(await screen.findByText("This backup is not available")).toBeInTheDocument();
    expect(sourceReads(api).map((c) => c.url)).toEqual(["/api/backup/archives"]);
    expect(restoreActions(api)).toHaveLength(0);
  });

  it("opened from the backup page: Cancel returns there and focuses the action that opened it", async () => {
    stubApi();
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: /Verify or restore/ }));
    expect(await screen.findByRole("region", { name: "Restore wizard" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Verify or restore/ })).toHaveFocus());
  });

  it("opened by a direct deep link: Cancel returns to the backup page and focuses its heading", async () => {
    stubApi();
    renderPage(restoreUrl({ kind: "backup", id: BACKUP_ID }));
    await screen.findByRole("region", { name: "Restore wizard" });
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: "Backup & recovery" })).toHaveFocus());
  });

  it("the restore address carries only the source: no password, key or passphrase", () => {
    expect(restoreUrl({ kind: "backup", id: BACKUP_ID })).toBe(`/admin/backup/restore?backupId=${BACKUP_ID}`);
    expect(restoreUrl({ kind: "archive", ref: ARCHIVE_REF })).toBe(`/admin/backup/restore?archiveRef=${encodeURIComponent(ARCHIVE_REF)}`);
  });
});
