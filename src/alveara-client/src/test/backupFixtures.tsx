import { vi } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { BackupRecoveryPage } from "../pages/BackupRecoveryPage";
import { RestoreWizardPage } from "../pages/backup/RestoreWizardPage";
import { RequirePermission } from "../app/RouteGuards";
import { AuthProvider } from "../contexts/AuthContext";
import { NotificationProvider } from "../components/Notification";
import type { ArchiveInfo, BackupRecord, BackupSettings, BackupStatus, RestoreDrill } from "../services/backupApi";
import { signedInSession } from "./signedInSession";

// The Backup & recovery page's test fixtures and in-memory API, shared by its test files (moved unchanged from BackupRecoveryPage.test.tsx, ALV-N027 F5 part 15).

export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

export const settings = (over: Partial<BackupSettings> = {}): BackupSettings => ({
  scheduleEnabled: true, scheduleIntervalHours: 24, retentionCount: 7, destinationDirectory: "D:\\Backups", destinationIsDefault: false,
  recoveryKeyConfigured: true, recoveryKeyFingerprint: "abcdef0123456789abcdef", recoveryKeyConfiguredAtUtc: "2026-09-01T10:00:00Z",
  requiredSuccessfulVerifications: 2, verificationCadenceDays: 30, rowVersion: "AAAA", ...over,
});

/** ALV-N027 F6 (row 82): the one backup the restore tests use - its history row, its opener, the restore address and the source read all carry this id. */
export const BACKUP_ID = "0b0b0b0b-0000-4000-8000-0000000000b1";

export const record = (over: Partial<BackupRecord> = {}): BackupRecord => ({
  id: BACKUP_ID, kind: "Manual", status: "Succeeded", startedAtUtc: "2026-09-30T08:00:00Z", completedAtUtc: "2026-09-30T08:01:00Z", fileName: "dentalkeep-backup-1.abk",
  sizeBytes: 5_242_880, sha256: "ff", includedAssetClasses: ["database", "documents", "dataProtectionKeys"], schemaMigration: "2026", appVersion: "1",
  failureCode: null, failureMessage: null, verificationStatus: "HashVerified", verifiedAtUtc: "2026-09-30T08:01:00Z", verificationFailureCode: null, restoreProven: false, archiveDefectCode: null, ...over,
});

export const status = (over: Partial<BackupStatus> = {}): BackupStatus => ({
  settings: settings(), lastSuccess: record(), lastFailure: null, latestAttemptFailed: false, successfulVerificationCount: 2, trusted: true,
  lastFullVerificationAtUtc: "2026-09-29T08:00:00Z", verificationOverdue: false, requiredAssetClasses: ["database", "documents", "dataProtectionKeys"],
  lastSuccessCoversAllAssetClasses: true, missingAssetClasses: [], ...over,
});

export interface Api {
  status: BackupStatus;
  history: BackupRecord[];
  drills: RestoreDrill[];
  archives: ArchiveInfo[];
  notifications: unknown[];
  permissions: string[];
  handlers: Record<string, (init?: RequestInit) => Response | Promise<Response>>;
  calls: { url: string; method: string; body: Record<string, unknown> | null }[];
}

export function stubApi(over: Partial<Api> = {}): Api {
  const api: Api = { status: status(), history: [record()], drills: [], archives: [], notifications: [], permissions: ["ViewBackupStatus", "ManageBackups"], handlers: {}, calls: [], ...over };
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation((url: RequestInfo | URL, init?: RequestInit) => {
      const u = String(url);
      const method = init?.method ?? "GET";
      api.calls.push({ url: u, method, body: init?.body ? JSON.parse(init.body as string) : null });
      for (const [fragment, handler] of Object.entries(api.handlers)) if (u.includes(fragment)) return Promise.resolve(handler(init));
      if (u.includes("/api/auth/permissions"))
        return Promise.resolve(jsonResponse(signedInSession({ username: "admin", role: "Admin", permissions: api.permissions, sessionExpiresAtUtc: new Date(Date.now() + 1800000).toISOString() })));
      if (u.includes("/api/auth/csrf-token")) return Promise.resolve(jsonResponse({ token: "csrf" }));
      if (u.includes("/api/backup/status")) return Promise.resolve(jsonResponse(api.status));
      if (u.includes("/api/backup/history")) return Promise.resolve(jsonResponse(api.history));
      if (u.includes("/api/backup/restore-drills")) return Promise.resolve(jsonResponse(api.drills));
      if (u.includes("/api/backup/archives") && method === "GET") return Promise.resolve(jsonResponse(api.archives));
      // ALV-N027 F6 Addendum 01: one backup as a restore source (GET /api/backup/backups/{id}), from the same history the page lists
      const source = /\/api\/backup\/backups\/([^/?]+)$/.exec(u);
      if (source && method === "GET") {
        const found = api.history.find((r) => r.id === decodeURIComponent(source[1]));
        return Promise.resolve(found
          ? jsonResponse({ id: found.id, kind: found.kind, status: found.status, startedAtUtc: found.startedAtUtc, completedAtUtc: found.completedAtUtc, verificationStatus: found.verificationStatus, restoreProven: found.restoreProven })
          : jsonResponse({ error: "backup_not_found", message: "That backup record does not exist." }, 404));
      }
      if (u.includes("/api/backup/notifications")) return Promise.resolve(jsonResponse(api.notifications));
      return Promise.resolve(jsonResponse({}));
    })
  );
  return api;
}

/** The Backup & recovery page and (ALV-N027 F6, row 82) the restore page, with the application's own routes and permission guards. */
export function renderPage(path = "/admin/backup") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <NotificationProvider>
        <AuthProvider>
          <Routes>
            <Route path="/admin/backup" element={<BackupRecoveryPage />} />   {/* unguarded, as before: these tests prove the page's own permission handling */}
            <Route path="/admin/backup/restore" element={
              <RequirePermission permission="ViewBackupStatus"><RequirePermission permission="ManageBackups"><RestoreWizardPage /></RequirePermission></RequirePermission>
            } />
          </Routes>
        </AuthProvider>
      </NotificationProvider>
    </MemoryRouter>
  );
}

export const drill = (over: Partial<RestoreDrill> = {}): RestoreDrill => ({
  id: "d1", backupRecordId: "b1", sourceKind: "History", archiveFileName: null, archiveSha256: null, startedAtUtc: "2026-09-30T09:00:00Z", completedAtUtc: "2026-09-30T09:02:00Z", outcome: "Succeeded", failureCode: null, failureMessage: null,
  targetDatabase: "AlveraRestore_abc", targetDirectory: "C:\\restore\\abc", targetRemoved: false,
  checks: [{ name: "documents_complete", passed: true, detail: "Every document/blob listed in the manifest is present.", blocking: true }], ...over,
});
