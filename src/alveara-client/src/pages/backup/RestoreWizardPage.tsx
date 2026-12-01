import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "../../components/Button";
import { PageHeader } from "../../components/PageHeader";
import { ErrorState, LoadingState } from "../../components/StatePatterns";
import { useUnsavedChangesRegistry } from "../../contexts/unsavedChangesStore";
import { ApiError } from "../../services/authApi";
import { getArchives, getBackupSource } from "../../services/backupApi";
import type { ArchiveInfo, BackupSource } from "../../services/backupApi";
import { RestoreWizard } from "./RestoreWizard";
import { BACKUP_PATH, parseRestoreSource } from "./restoreLinks";
import type { BackupPageReturn, RestoreOpenState } from "./restoreLinks";
import "../BackupRecoveryPage.css";

type Load =
  | { kind: "invalid" }
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "failed" }
  | { kind: "backup"; backup: BackupSource }
  | { kind: "archive"; archive: ArchiveInfo };

/**
 * ALV-N027 S3-11 (A4 R03 F6, row 82; Addendum 01 approved 2026-11-30): the restore wizard on its own page, /admin/backup/restore?backupId={id} or
 * ?archiveRef={ref}, under ViewBackupStatus and ManageBackups (App.tsx). Exactly one parameter: both, neither, duplicates or a malformed id show the
 * invalid-source page and make no source-read and no restore-action request. A backup id is read with GET /api/backup/backups/{id} (404: unavailable);
 * an archive ref must be exactly one ref of GET /api/backup/archives (otherwise unavailable). The server's ManageBackups stays authoritative.
 * Done or Cancel return to /admin/backup, which focuses the originating action after render, or its heading after a direct deep link.
 */
export function RestoreWizardPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const unsaved = useUnsavedChangesRegistry();
  const source = useMemo(() => parseRestoreSource(location.search), [location.search]);
  const fromBackupPage = (location.state as RestoreOpenState | null)?.fromBackupPage === true;
  const [load, setLoad] = useState<Load>(source.kind === "invalid" ? { kind: "invalid" } : { kind: "loading" });
  // leaving: the wizard is removed first (it holds the recovery material); the backup page is opened only once nothing is left unsaved
  const [leaving, setLeaving] = useState<BackupPageReturn | null>(null);

  const read = useCallback(async (signal?: AbortSignal) => {
    if (source.kind === "invalid") { setLoad({ kind: "invalid" }); return; }
    setLoad({ kind: "loading" });
    try {
      if (source.kind === "backup") {
        setLoad({ kind: "backup", backup: await getBackupSource(source.id, signal) });
      } else {
        const found = (await getArchives()).find((a) => a.ref === source.ref);
        if (signal?.aborted) return;
        setLoad(found ? { kind: "archive", archive: found } : { kind: "unavailable" });
      }
    } catch (err) {
      if (signal?.aborted) return;
      setLoad(err instanceof ApiError && err.status === 404 ? { kind: "unavailable" } : { kind: "failed" });
    }
  }, [source]);

  useEffect(() => {
    const controller = new AbortController();
    void read(controller.signal);
    return () => controller.abort();
  }, [read]);

  useEffect(() => {
    if (leaving && !(unsaved?.anyDirty ?? false)) navigate(BACKUP_PATH, { state: leaving });
  }, [leaving, unsaved?.anyDirty, navigate]);

  const back = () => setLeaving({ focus: fromBackupPage && source.kind !== "invalid" ? source : { kind: "heading" } });

  return (
    <>
      <PageHeader title="Restore wizard" description="Restoring always goes to a new, isolated copy first. Your live data is never overwritten." />
      {!leaving && load.kind === "loading" && <LoadingState label="Loading the backup to restore…" />}
      {!leaving && load.kind === "invalid" && (
        <ErrorState title="This is not a valid restore source" description="Open the restore wizard from a backup or a retained backup file on the Backup & recovery page."
          action={<Button onClick={back}>Back to Backup &amp; recovery</Button>} />
      )}
      {!leaving && load.kind === "unavailable" && (
        <ErrorState title="This backup is not available" description="It may have been removed, or the address does not name a backup or a retained backup file."
          action={<Button onClick={back}>Back to Backup &amp; recovery</Button>} />
      )}
      {!leaving && load.kind === "failed" && <ErrorState title="Could not load the backup to restore" action={<Button onClick={() => void read()}>Retry</Button>} />}
      {!leaving && load.kind === "backup" && <RestoreWizard record={load.backup} onClose={back} onChanged={() => {}} />}
      {!leaving && load.kind === "archive" && <RestoreWizard archive={load.archive} onClose={back} onChanged={() => {}} />}
    </>
  );
}
