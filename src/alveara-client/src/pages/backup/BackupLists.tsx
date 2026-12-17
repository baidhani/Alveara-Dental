import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { EmptyState } from "../../components/StatePatterns";
import { useNotifications } from "../../components/Notification";
import { ModalDialog } from "../../components/surface/ModalDialog";
import { requestCloseActive } from "../../components/surface/useSurface";
import { ApiError } from "../../services/authApi";
import { removeRestoreTarget, verifyBackupHash } from "../../services/backupApi";
import type { BackupNotification, BackupRecord, RestoreDrill, VerificationStatus } from "../../services/backupApi";
import { assetLabel, backupAlertInWords, describeBackupCode, describeBackupError, formatBytes } from "./backupMessages";
import { showInstant } from "../../time/practiceTime";
import { RESTORE_OPENER_ATTR, openerKey } from "./restoreLinks";
import { drillStartLabels, drillStartText } from "./drillLabels";
import { useDateFormat } from "../../time/dateFormat";

const when = (iso: string | null) => (iso ? showInstant(iso) : "-");

const VERIFICATION_LABEL: Record<VerificationStatus, string> = {
  NotVerified: "Not verified",
  HashVerified: "File hash verified only",
  FullyVerified: "Contents verified - restore drill still needed",
  VerificationFailed: "Verification FAILED",
};

/** Backup history: success, failure and verification are three separate columns of truth. */
export function BackupHistory({ records, canManage, onChanged, onRestore }: { records: BackupRecord[]; canManage: boolean; onChanged: () => void; onRestore: (r: BackupRecord) => void }) {
  useDateFormat();
  const { notify } = useNotifications();
  const [busyId, setBusyId] = useState<string | null>(null);
  const busy = useRef<string | null>(null);

  async function hashCheck(record: BackupRecord) {
    if (busy.current) return;
    busy.current = record.id;
    setBusyId(record.id);
    try {
      const result = await verifyBackupHash(record.id);
      notify(result.verificationStatus === "VerificationFailed" ? "danger" : "success", result.verificationStatus === "VerificationFailed" ? describeBackupCode(result.verificationFailureCode) : "The backup file hash matches.");
    } catch (err) {
      notify("danger", describeBackupError(err));
    } finally {
      busy.current = null;
      setBusyId(null);
      onChanged();
    }
  }

  if (records.length === 0) return <EmptyState title="No backups yet" description="Create the recovery key, then run the first backup." />;

  return (
    <section className="alv-config-panel" aria-label="Backup history">
      <h2 className="alv-config-panel__form-title">Backup history</h2>
      <div className="alv-table-scroll" role="region" aria-label="Backups (table)" tabIndex={0}>{/* ALV-N028 G8 (U-103): scrolls inside at a phone width, never the page */}
        <table className="alv-config-panel__table">
          <thead>
            <tr>
              <th>Started</th>
              <th>Type</th>
              <th>Result</th>
              <th>Size</th>
              <th>Contains</th>
              <th>Verification</th>
              {canManage && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.id}>
                <td>{when(r.startedAtUtc)}</td>
                <td>{r.kind}</td>
                <td>
                  <span className={`alv-status-badge alv-status-badge--${r.status === "Succeeded" ? "enabled" : r.status === "Failed" ? "disabled" : "neutral"}`}>{r.status}</span>
                  {r.status === "Failed" && <div>{describeBackupCode(r.failureCode, r.failureMessage ?? undefined)}</div>}
                </td>
                <td>{formatBytes(r.sizeBytes)}</td>
                <td>{r.includedAssetClasses.length === 0 ? "-" : r.includedAssetClasses.map(assetLabel).join(", ")}</td>
                <td>
                  <span className={`alv-status-badge alv-status-badge--${r.verificationStatus === "FullyVerified" ? "enabled" : r.verificationStatus === "VerificationFailed" ? "disabled" : "neutral"}`}>
                    {r.status === "Succeeded" ? r.verificationStatus === "FullyVerified" && r.restoreProven ? "Fully verified (restorable)" : VERIFICATION_LABEL[r.verificationStatus] : "-"}
                  </span>
                  {r.verificationStatus === "VerificationFailed" && <div>{describeBackupCode(r.verificationFailureCode)}</div>}
                </td>
                {canManage && (
                  <td className="alv-config-panel__actions-cell">
                    <div className="alv-config-panel__actions">
                    {r.status === "Succeeded" && (
                      <>
                        <Button disabled={busyId !== null} onClick={() => hashCheck(r)} aria-label={`Check file hash for backup of ${when(r.startedAtUtc)}`}>
                          Check file hash
                        </Button>
                        <Button onClick={() => onRestore(r)} aria-label={`Verify or restore backup of ${when(r.startedAtUtc)}`} {...{ [RESTORE_OPENER_ATTR]: openerKey({ kind: "backup", id: r.id }) }}>
                          Verify / restore…
                        </Button>
                      </>
                    )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const DRILLS_HEADING = "alv-restore-drills-title";
const DRILL_PASSWORD = "alv-restore-target-password";

/**
 * Restore drills and their isolated targets. Removing a target needs the current password (it drops a database).
 *
 * ALV-N027 S3-11 (A4 R03 F5 part 15, row 83; owner 2026-11-30): each row's action is named by the drill's start time ("Remove restored copy from drill
 * started 30 Nov 2026 at 2:03 PM"), and it asks in a modal dialog whose description names the exact database it drops. A typed password makes closing ask
 * first; while it is sent the dialog cannot close. The server has no version for a drill and treats an already-dropped database as done, so there is no
 * Reload: success (also when the database was already gone) closes and re-reads; a drill that no longer exists (404) closes, re-reads and says so; any
 * other refusal or failure is said once, inside, the password is cleared and focus returns to it. Cancel returns focus to the row's action (or the
 * heading); after a removal focus goes to the Restore drills heading.
 */
export function RestoreDrillList({ drills, onChanged }: { drills: RestoreDrill[]; onChanged: () => void }) {
  useDateFormat();
  const { notify } = useNotifications();
  const [removing, setRemoving] = useState<RestoreDrill | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  // ALV-N026 (F-154): one removal at a time, a busy state, and a result that stays until the next action
  const [busy, setBusy] = useState(false);
  const [lastResult, setLastResult] = useState<string | null>(null);
  const [pendingFocus, setPendingFocus] = useState<"password" | "heading" | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const labels = drillStartLabels(drills);
  const removingLabel = removing ? labels.get(removing.id) ?? drillStartText(removing.startedAtUtc) : "";

  useEffect(() => {
    if (pendingFocus === null) return;
    if (pendingFocus === "heading" && removing) return;   // after the render that closed the dialog
    if (pendingFocus === "password") document.getElementById(DRILL_PASSWORD)?.focus();
    else headingRef.current?.focus();
    setPendingFocus(null);
  }, [pendingFocus, removing]);

  const close = () => { setRemoving(null); setPassword(""); setError(null); };

  async function remove(drill: RestoreDrill) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setLastResult(null);
    try {
      await removeRestoreTarget(drill.id, password);
      notify("success", "The isolated restore target was removed.");
      setLastResult("The restored copy was removed.");
      close();
      setPendingFocus("heading");
      onChanged();
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {          // the drill is gone: not something to retry
        setLastResult("That restore drill is no longer available. The list was re-read.");
        close();
        setPendingFocus("heading");
        onChanged();
      } else {
        setError(describeBackupError(err));
        setPassword("");                                             // any unsuccessful request: the password is typed again
        setPendingFocus("password");
      }
    } finally {
      setBusy(false);
    }
  }

  if (drills.length === 0) return null;
  return (
    <section className="alv-config-panel" aria-label="Restore drills">
      <h2 id={DRILLS_HEADING} ref={headingRef} tabIndex={-1} className="alv-config-panel__form-title">Restore drills</h2>
      {lastResult && <p className="alv-config-panel__result" role="status">{lastResult}</p>}
      <div className="alv-table-scroll" role="region" aria-label="Drills (table)" tabIndex={0}>{/* ALV-N028 G8 (U-103): scrolls inside at a phone width, never the page */}
        <table className="alv-config-panel__table">
          <thead>
            <tr>
              <th>Started</th>
              <th>Outcome</th>
              <th>Isolated target</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {drills.map((d) => (
              <tr key={d.id}>
                <td>{when(d.startedAtUtc)}</td>
                <td>
                  <span className={`alv-status-badge alv-status-badge--${d.outcome === "Succeeded" ? "enabled" : "disabled"}`}>{d.outcome}</span>
                  {d.outcome === "Failed" && <div>{describeBackupCode(d.failureCode, d.failureMessage ?? undefined)}</div>}
                </td>
                <td>{d.targetRemoved ? "removed" : d.outcome === "Succeeded" ? d.targetDatabase : "-"}</td>
                <td>
                  {d.outcome === "Succeeded" && !d.targetRemoved && (
                    <Button type="button" onClick={() => { setRemoving(d); setPassword(""); setError(null); }} aria-label={`Remove restored copy from drill started ${labels.get(d.id)}`}>
                      Remove restored copy
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ModalDialog open={removing !== null} role="alertdialog" title={`Remove the restored copy from the drill started ${removingLabel}?`}
        description={removing ? `This permanently drops database ${removing.targetDatabase}.` : undefined}
        dirty={password !== ""} busy={busy} onClose={close} returnFocusTo={DRILLS_HEADING}>
        {removing && (
          <form className="alv-config-panel__form" aria-label="Confirm removal" noValidate onSubmit={(e) => { e.preventDefault(); void remove(removing); }}>
            {error && (
              <p className="alv-form-field__error" role="alert">
                {error}
              </p>
            )}
            <FormField id={DRILL_PASSWORD} label="Your current password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} />
            <div className="alv-config-panel__form-actions">
              <Button type="submit" variant="danger" disabled={busy}>
                {busy ? "Removing…" : "Remove the restored copy"}
              </Button>
              <Button type="button" onClick={() => requestCloseActive(close)} disabled={busy}>Cancel</Button>
            </div>
          </form>
        )}
      </ModalDialog>
    </section>
  );
}

export function NotificationList({ notifications }: { notifications: BackupNotification[] }) {
  useDateFormat();
  if (notifications.length === 0) return null;
  return (
    <section className="alv-config-panel" aria-label="Notifications">
      <h2 className="alv-config-panel__form-title">Recent notifications</h2>
      <ul>
        {notifications.map((n) => (
          <li key={n.id}>
            {when(n.createdAtUtc)} - {n.kind}: {backupAlertInWords(n.message)}{" "}
            <span className={`alv-status-badge alv-status-badge--${n.delivery === "Delivered" ? "enabled" : n.delivery === "Failed" ? "disabled" : "neutral"}`}>
              {n.delivery === "Failed" ? "Delivery failed" : n.delivery}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
