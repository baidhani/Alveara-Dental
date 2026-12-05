import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/Button";
import { SidePanel } from "../../components/surface/SidePanel";
import { requestCloseActive } from "../../components/surface/useSurface";
import { ApiError } from "../../services/authApi";
import { createLegacyLogin, WORKING_ROLES } from "../../services/accountsApi";
import type { StaffRecord } from "../../services/configApi";
import { showInstant } from "../../time/practiceTime";
import { useDateFormat } from "../../time/dateFormat";

/** What the temporary-password panel shows: who it is for, and the password itself (held only in this page's memory). */
export interface IssuedLogin {
  displayName: string;
  username: string;
  temporaryPassword: string;
  /** ALV-N027 (U-047): when it stops signing in, from the server; shown in the practice time zone. */
  expiresAtUtc?: string;
}

/**
 * ALV-N030 (brief section 9): the temporary password is shown ONCE, in the page, never stored in the browser. "Copy" puts it on the clipboard;
 * "Done" hides it for good. The server never shows it again (a repeated request answers "already created" without it); a lost password is
 * replaced from Security Administration (Reissue temporary password, ALV-N027 Amendment A2).
 */
export function TemporaryPasswordPanel({ issued, onDismiss }: { issued: IssuedLogin; onDismiss: () => void }) {
  useDateFormat();
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(issued.temporaryPassword);
      setCopied("yes");
    } catch (err) {
      console.warn("Copying the temporary password failed", err);   // the password stays on screen to be read out instead
      setCopied("failed");
    }
  }

  return (
    <section className="alv-config-panel__form alv-temp-password" role="region" aria-label="Temporary password">
      <h2 ref={headingRef} tabIndex={-1} className="alv-config-panel__form-title">
        Temporary password for {issued.displayName} ({issued.username})
      </h2>
      <p>
        <code className="alv-temp-password__value" data-testid="temporary-password">{issued.temporaryPassword}</code>
      </p>
      <p>Give this password to the person; they must change it when they first sign in.</p>
      {issued.expiresAtUtc && <p data-testid="temporary-password-expiry">It stops working on {showInstant(issued.expiresAtUtc)}.</p>}
      <p className="alv-form-field__hint">It is shown only now and cannot be viewed again. If it is lost or stops working, reissue it in Security Administration.</p>
      {copied === "yes" && <p role="status">Copied.</p>}
      {copied === "failed" && <p role="alert">It could not be copied here. Read it out or write it down instead.</p>}
      <div className="alv-config-panel__actions">
        <Button onClick={() => void copy()}>Copy password</Button>
        <Button variant="primary" onClick={onDismiss}>Done, hide the password</Button>
      </div>
    </section>
  );
}

const LEGACY_ERRORS: Record<string, string> = {
  username_taken: "That username is already in use.",
  username_required: "Enter a username.",
  role_invalid: "Choose a role.",
  staff_has_login: "This staff record already has a login.",
  staff_inactive: "Reactivate this staff record before creating a login.",
  target_is_admin: "Only an administrator can create an administrator login.",
  target_exceeds_actor: "You can only create a login whose permissions you hold yourself.",
};

/**
 * ALV-N030 (R01 CR-1): legacy remediation only. A staff record created before logins were required (active, no login) can be given a NEW login here,
 * with a temporary password, under the same rules as "Add staff member". It never links an existing account.
 */
export function LegacyLoginAction({ row, onDone }: { row: StaffRecord; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  // ALV-N027 S3-11 (A4 D-5, row 52; owner 2026-11-29): after the login is created this same panel turns into the one-time temporary-password step; the staff
  // list is refreshed only when it is closed (a refresh would remove this row's action, and the panel with it, while the password is still on screen)
  const [issued, setIssued] = useState<IssuedLogin | null>(null);
  const [username, setUsername] = useState("");
  const [role, setRole] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if ((!row.isActive || row.userAccountId) && !issued) return null;
  const close = () => { const done = issued !== null; setOpen(false); setIssued(null); setUsername(""); setRole(""); setError(null); if (done) onDone(); };

  async function submit() {
    if (username.trim() === "" || role === "") {
      setError("Enter a username and choose a role.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await createLegacyLogin(row.id, username.trim(), role);
      setUsername("");
      setRole("");
      if (created.temporaryPassword) setIssued({ displayName: row.displayName, username: created.username, temporaryPassword: created.temporaryPassword, expiresAtUtc: created.temporaryPasswordExpiresAtUtc });
      else setError("This login was already created. If its temporary password was lost, reissue it in Security Administration.");
    } catch (err) {
      setError(err instanceof ApiError ? LEGACY_ERRORS[err.code] ?? (err.message || "The login could not be created.") : "The login could not be created.");
    } finally {
      setBusy(false);
    }
  }

  // ALV-N027 S3-11 (Amendment A4 R03, F3c, row 51): the form opens in a side panel; after the create the same panel shows the temporary password (row 52)
  return (
    <>
    <Button onClick={() => { setError(null); setOpen(true); }} aria-label={`Create a login for this legacy staff record: ${row.displayName}`}>
      Create a login for this legacy staff record
    </Button>
    <SidePanel open={open} title={issued ? "Temporary password" : `Create a login for ${row.displayName}`} busy={busy} dirty={issued ? false : undefined} onClose={close}>
    {open && issued && <TemporaryPasswordPanel issued={issued} onDismiss={close} />}
    {open && !issued && (
    <div role="group" aria-label={`Create a login for ${row.displayName}`} className="alv-legacy-login">
      <label>
        Username
        <input value={username} onChange={(e) => setUsername(e.target.value)} disabled={busy} autoComplete="off" maxLength={256} />
      </label>
      <label>
        Role
        <select value={role} onChange={(e) => setRole(e.target.value)} disabled={busy}>
          <option value="">Select…</option>
          {WORKING_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      <Button onClick={() => requestCloseActive(close)} disabled={busy}>Cancel</Button>
      <Button variant="primary" onClick={() => void submit()} disabled={busy}>Create login</Button>
    </div>
    )}
    </SidePanel>
    </>
  );
}
