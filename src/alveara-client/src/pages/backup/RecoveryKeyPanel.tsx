import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { useNotifications } from "../../components/Notification";
import { ModalDialog } from "../../components/surface/ModalDialog";
import { requestCloseActive } from "../../components/surface/useSurface";
import { useUnsavedChangesWarning } from "../../hooks/useUnsavedChangesWarning";
import { configureRecoveryKey } from "../../services/backupApi";
import type { BackupSettings } from "../../services/backupApi";
import { describeBackupError } from "./backupMessages";
import { showInstant } from "../../time/practiceTime";
import { useDateFormat } from "../../time/dateFormat";

type Step =
  | { kind: "idle" }
  | { kind: "form"; replace: boolean }
  | { kind: "show"; recoveryKey: string; passphrase: string; fingerprint: string };

const PASSWORD_ID = "recovery-key-current-password";
const HEADING_ID = "recovery-key-panel-title";

/**
 * Recovery key setup. The server keeps only the PUBLIC half; the encrypted private key is returned
 * once and lives here only until the administrator confirms they stored it offline - it is held in
 * component state alone (never storage, never a URL, never logged), is cleared the moment it is
 * acknowledged, and while it is on screen the page warns that leaving would lose it forever.
 *
 * ALV-N027 S3-11 (A4 R03 F5 part 15, row 81; owner 2026-11-30): one modal dialog with two steps. 1. Authorization: a typed password makes Escape, Cancel and
 * the backdrop ask first, and Keep editing keeps it; while the key is created the dialog cannot close; after any unsuccessful request the password is
 * cleared and focus returns to it, and the refusal is said once, inside. 2. The one-time display, "Your recovery key": its heading takes focus after render;
 * Escape and the backdrop do nothing and there is no close button; the key and the passphrase stay selectable; the download is offered but not required;
 * the only way out is the acknowledged "Done - clear the key from this screen", which clears the secret, closes the dialog and, after the settings
 * reload, puts focus back on the opener. The leave-the-page warning stays on while the key is shown.
 */
export function RecoveryKeyPanel({ settings, onChanged }: { settings: BackupSettings; onChanged: () => void }) {
  useDateFormat();
  const { notify } = useNotifications();
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [currentPassword, setCurrentPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [pendingFocus, setPendingFocus] = useState<"password" | "shown" | "opener" | null>(null);
  const session = useRef(0);
  const openerRef = useRef<HTMLButtonElement>(null);
  const shownRef = useRef<HTMLDivElement>(null);
  const settingsAtDone = useRef<BackupSettings | null>(null);

  // Leaving while the key is on screen would lose it forever: arm the browser's leave prompt and the in-app guard.
  useUnsavedChangesWarning(step.kind === "show");

  // Focus is applied once, after the render that shows its target (no timers).
  useEffect(() => {
    if (pendingFocus === null) return;
    if (pendingFocus === "opener" && settings === settingsAtDone.current) return;   // wait for the reloaded settings
    if (pendingFocus === "password") document.getElementById(PASSWORD_ID)?.focus();
    else if (pendingFocus === "shown") shownRef.current?.closest('[role="dialog"]')?.querySelector<HTMLElement>("h2")?.focus();
    else if (openerRef.current) openerRef.current.focus();
    else document.getElementById(HEADING_ID)?.focus();
    setPendingFocus(null);
  }, [pendingFocus, step, settings]);

  function reset() {
    session.current += 1;
    setStep({ kind: "idle" });
    setCurrentPassword("");
    setError(null);
    setAcknowledged(false);
    setBusy(false);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (step.kind !== "form" || busy) return;
    setError(null);
    if (!currentPassword) { setPendingFocus("password"); return setError("Enter your current password to confirm this action."); }

    const mySession = ++session.current;
    setBusy(true);
    try {
      const result = await configureRecoveryKey(currentPassword, step.replace);
      if (mySession !== session.current) return; // the panel was reset meanwhile
      setCurrentPassword("");
      setStep({ kind: "show", recoveryKey: result.recoveryKey, passphrase: result.passphrase, fingerprint: result.fingerprint });
      setPendingFocus("shown");
      onChanged();
    } catch (err) {
      if (mySession !== session.current) return;
      setError(describeBackupError(err));
      setCurrentPassword("");                       // any unsuccessful request: the password is cleared and typed again
      setPendingFocus("password");
    } finally {
      if (mySession === session.current) setBusy(false);
    }
  }

  function download(recoveryKey: string, fingerprint: string) {
    try {
      const url = URL.createObjectURL(new Blob([recoveryKey], { type: "application/pgp-keys" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `dentalkeep-recovery-key-${fingerprint.slice(0, 8)}.asc`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      notify("warning", "Your browser could not start the download. Copy the key text below instead.");
    }
  }

  function done() {
    reset();                                        // the secret leaves state first ...
    settingsAtDone.current = settings;
    setPendingFocus("opener");                      // ... then, after the settings reload, focus goes back to the opener
    notify("success", "Recovery key saved. It has been cleared from this screen.");
    onChanged();
  }

  const title = step.kind === "show" ? "Your recovery key" : step.kind === "form" && step.replace ? "Replace recovery key" : "Set up recovery key";

  return (
    <section className="alv-config-panel" aria-label="Recovery key">
      <h2 id={HEADING_ID} tabIndex={-1} className="alv-config-panel__form-title">Recovery key</h2>

      {settings.recoveryKeyConfigured ? (
        <p>
          A recovery key is set up (fingerprint <code>{settings.recoveryKeyFingerprint?.slice(0, 16)}</code>
          {settings.recoveryKeyConfiguredAtUtc ? `, ${showInstant(settings.recoveryKeyConfiguredAtUtc, "date")}` : ""}). The server holds only its public half, so it can create
          backups but can never read them back - restoring needs the key file and passphrase you stored offline.
        </p>
      ) : (
        <p>Create a recovery key before the first backup. You will be shown it once; store it and its passphrase OFFLINE, away from this server.</p>
      )}
      <div className="alv-config-panel__form-actions">
        <Button ref={openerRef} variant={settings.recoveryKeyConfigured ? "secondary" : "primary"} onClick={() => setStep({ kind: "form", replace: settings.recoveryKeyConfigured })}>
          {settings.recoveryKeyConfigured ? "Replace recovery key" : "Set up recovery key"}
        </Button>
      </div>

      <ModalDialog open={step.kind !== "idle"} title={title} dirty={step.kind === "form" && currentPassword !== ""} busy={busy}
        dismissible={step.kind !== "show"} onClose={reset} returnFocusTo={HEADING_ID}>
        {step.kind === "form" && (
          <form className="alv-config-panel__form" onSubmit={submit} noValidate aria-label={title}>
            {step.replace && (
              <p className="alv-backup-alert alv-backup-alert--warning">
                Replacing the key only affects FUTURE backups. Backups made with the old key can still only be restored with the OLD key and passphrase - keep them.
              </p>
            )}
            {error && (
              <p className="alv-form-field__error" role="alert">
                {error}
              </p>
            )}
            <fieldset className="alv-config-panel__fields" disabled={busy}>
              <p>The system generates a long random passphrase for the key (a person-chosen one would be the weakest link) and shows both once.</p>
              <FormField id={PASSWORD_ID} label="Your current password" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </fieldset>
            <div className="alv-config-panel__form-actions">
              <Button type="submit" variant="primary" disabled={busy}>
                {busy ? "Creating…" : "Create recovery key"}
              </Button>
              <Button type="button" onClick={() => requestCloseActive(reset)} disabled={busy}>
                Cancel
              </Button>
            </div>
          </form>
        )}

        {step.kind === "show" && (
          <div ref={shownRef} className="alv-config-panel__form" aria-describedby="recovery-key-warning">
            <p id="recovery-key-warning" className="alv-backup-alert alv-backup-alert--danger" role="alert">
              This is the only time the recovery key is shown. Without this file AND its passphrase, backups can never be restored - not even by us. Store both OFFLINE (for example, a safe).
            </p>
            <textarea readOnly aria-label="Recovery key file contents" className="alv-backup-key" rows={8} value={step.recoveryKey} />
            <div className="alv-form-field">
              <label className="alv-form-field__label" htmlFor="recovery-passphrase-shown">
                Recovery passphrase (generated)
              </label>
              <input id="recovery-passphrase-shown" className="alv-form-field__input alv-backup-key" readOnly value={step.passphrase} onFocus={(e) => e.currentTarget.select()} />
            </div>
            <div className="alv-config-panel__form-actions">
              <Button type="button" onClick={() => download(step.recoveryKey, step.fingerprint)}>Download recovery key file</Button>
            </div>
            <label className="alv-config-panel__toggle">
              <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />I have stored the recovery key file and its passphrase offline
            </label>
            <div className="alv-config-panel__form-actions">
              <Button type="button" variant="primary" disabled={!acknowledged} onClick={done}>
                Done - clear the key from this screen
              </Button>
            </div>
          </div>
        )}
      </ModalDialog>
    </section>
  );
}
