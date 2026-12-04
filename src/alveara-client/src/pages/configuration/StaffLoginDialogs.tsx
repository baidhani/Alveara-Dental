import { useState } from "react";
import { Button } from "../../components/Button";
import { ConfirmDialog } from "../../components/surface/ConfirmDialog";
import { ModalDialog } from "../../components/surface/ModalDialog";
import { requestCloseActive } from "../../components/surface/useSurface";
import { useNotifications } from "../../components/Notification";
import { ApiError } from "../../services/authApi";
import { unlinkStaffAccount } from "../../services/configApi";
import type { StaffRecord } from "../../services/configApi";

/**
 * ALV-N020 (F-021): inactivating a staff profile that has a login also disables that login and ends its sessions, so the person is asked first, in the page
 * (not a browser dialog), with "Keep active" focused.
 */
export function ConfirmStaffInactivation({ row, loginLabel, onAnswer }: { row: StaffRecord; loginLabel: string; onAnswer: (ok: boolean) => void }) {
  // ALV-N027 S3-11 (Amendment A4 R03, F5, rows 49-50): the shared confirmation dialog (an alertdialog, "Keep active" focused first, Escape keeps active); same wording
  return (
    <ConfirmDialog title={`Deactivate ${row.displayName}?`}
      message={`Deactivating ${row.displayName} also disables their login (${loginLabel}) and signs them out everywhere. Reactivating the profile later does not enable the login again; only an administrator can, in Security Administration.`}
      cancelLabel="Keep active" confirmLabel="Deactivate and disable login" onAnswer={onAnswer} />
  );
}

/** ALV-N020 (F-021): an administrator removes the login link from an INACTIVE staff profile, with a reason that is kept with the record. */
export function UnlinkLoginAction({ row, onDone }: { row: StaffRecord; onDone: () => Promise<void> }) {
  const { notify } = useNotifications();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (row.isActive || !row.userAccountId) return null;

  async function submit() {
    if (reason.trim() === "") {
      setError("Say why the login is being unlinked. The reason is kept with the record.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await unlinkStaffAccount(row.id, reason.trim(), row.rowVersion);
      notify("success", `Unlinked the login from ${row.displayName}.`);
      setOpen(false);
      setReason("");
      await onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message || "The login could not be unlinked." : "The login could not be unlinked.");
    } finally {
      setBusy(false);
    }
  }

  const close = () => { setOpen(false); setReason(""); setError(null); };
  // ALV-N027 S3-11 (Amendment A4 R03, F5, row 50): the reason form (unchanged) opens in a modal dialog
  return (
    <>
    <Button onClick={() => { setError(null); setOpen(true); }} aria-label={`Unlink login from ${row.displayName}`}>Unlink login</Button>
    <ModalDialog open={open} title={`Unlink login from ${row.displayName}`} busy={busy} onClose={close}>
    {open && (
    <div role="group" aria-label={`Unlink login from ${row.displayName}`}>
      <label>
        Reason
        <textarea value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} disabled={busy} />
      </label>
      {error && <p role="alert">{error}</p>}
      <Button onClick={() => requestCloseActive(close)} disabled={busy}>Cancel</Button>
      <Button variant="primary" onClick={() => void submit()} disabled={busy}>Unlink</Button>
    </div>
    )}
    </ModalDialog>
    </>
  );
}
