import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../components/Button";
import { FormField } from "../components/FormField";
import { FocusFirstError } from "../components/surface/FocusFirstError";
import { ModalDialog } from "../components/surface/ModalDialog";
import { requestCloseActive } from "../components/surface/useSurface";
import { ApiError } from "../services/authApi";
import type { AdminUserSummary } from "../services/authApi";
import { getPracticeOwner, transferPracticeOwner } from "../services/accountsApi";
import type { PracticeOwner } from "../services/accountsApi";
import { listStaff } from "../services/configApi";
import type { StaffRecord } from "../services/configApi";
import { distinguishStaffNames } from "../services/staffNameLabels";

/** Stable codes from POST /api/practice-owner/transfer, in this dialog's words. */
const TRANSFER_ERRORS: Record<string, string> = {
  owner_changed: "The Practice Owner changed since this dialog was opened. It now shows the current owner; check it and confirm again.",
  reauthentication_failed: "The password or authenticator code is not correct.",
  mfa_required: "Enter the current code from your authenticator app.",
  account_locked: "Too many failed attempts. Your account is locked for now; try again later.",
  owner_must_be_administrator: "The new Practice Owner must be an active staff member whose login is an enabled Administrator.",
  transfer_same_owner: "This person is already the Practice Owner.",
  transfer_not_permitted: "Only the Deployment Administrator can transfer the Practice Owner designation.",
  no_active_owner: "There is no Practice Owner to transfer from.",
  validation_failed: "Give a reason of 10 to 500 characters.",
  confirmation_required: "Tick the confirmation to transfer.",
};

/**
 * ALV-N030-C01 (brief 18.5, 18.8): the Deployment Administrator's "Transfer Practice Owner" dialog. It shows the current owner and sends that designation's id
 * back as <c>expectedDesignationId</c> (R09-2), so a transfer confirmed against an owner who has since changed is refused (409 owner_changed) instead of moving
 * ownership again. Destinations: active staff members whose login is an enabled Administrator, the current owner excluded. A reason, the password (and the
 * authenticator code when MFA is on), and the confirmation are required. The server is the control for every rule.
 *
 * ALV-N027 S3-11 (A4 R03 F5 part 14, row 68; owner 2026-11-30): a real modal dialog (the shared ModalDialog). Anything entered makes Escape, Cancel and the
 * backdrop ask first, and Keep editing keeps EVERY value, the password and the code too (the form stays mounted; nothing is cleared and rebuilt). The
 * security rules are unchanged: a refused transfer clears the password and the code (the other values stay); owner_changed also clears the confirmation and
 * re-reads the current owner (a failed re-read is said inside, with Reload); Discard or success unmounts the dialog, so everything is gone. While the
 * transfer is sent the dialog cannot close and the button cannot be pressed again. The password and the code are never logged, stored or put in a URL.
 */
export function TransferPracticeOwnerDialog({ users, mfaEnabled, onDone, onCancel }: {
  users: AdminUserSummary[]; mfaEnabled: boolean; onDone: (newOwnerName: string) => void; onCancel: () => void;
}) {
  const [owner, setOwner] = useState<PracticeOwner | null | undefined>(undefined);
  const [staff, setStaff] = useState<StaffRecord[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [destination, setDestination] = useState("");
  const [reason, setReason] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [disableFormer, setDisableFormer] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ownerReloadFailed, setOwnerReloadFailed] = useState(false);
  const key = useRef(crypto.randomUUID());
  // owned here and handed straight to the surface: it is current at the very next key press (no effect, no parent update)
  const dirty = destination !== "" || reason !== "" || password !== "" || code !== "" || disableFormer || confirmed;

  async function loadOwner() {
    setOwnerReloadFailed(false);
    try {
      const r = await getPracticeOwner();
      setOwner(r.owner);
    } catch (reloadErr) {
      console.warn("Reloading the Practice Owner failed", reloadErr);
      setOwnerReloadFailed(true);
    }
  }

  useEffect(() => {
    let cancelled = false;
    Promise.all([getPracticeOwner(), listStaff(false)])
      .then(([o, s]) => { if (!cancelled) { setOwner(o.owner); setStaff(s); } })
      .catch((err) => { console.warn("Loading the owner or the staff list failed", err); if (!cancelled) setLoadError(true); });
    return () => { cancelled = true; };
  }, []);

  const candidates = useMemo(() => {
    if (!staff || !owner) return [];
    const adminAccounts = new Set(users.filter((u) => u.role === "Admin" && !u.isDisabled && u.accountKind !== "DeploymentAdministrator").map((u) => u.id));
    return staff.filter((s) => s.isActive && s.userAccountId && adminAccounts.has(s.userAccountId) && s.id !== owner.staffProfileId);
  }, [staff, owner, users]);
  // ALV-N035 (D-N35-2): two candidates with the same name get different labels; the value sent is always the staff id
  const labels = useMemo(() => distinguishStaffNames(candidates.map((c) => ({ id: c.id, displayName: c.displayName, jobTitle: c.jobTitle,
    username: users.find((u) => u.id === c.userAccountId)?.username }))), [candidates, users]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!owner) return;
    setError(null);
    if (reason.trim().length < 10 || reason.trim().length > 500) return setError(TRANSFER_ERRORS.validation_failed);
    if (password === "") return setError("Enter your password.");
    if (mfaEnabled && code.trim() === "") return setError(TRANSFER_ERRORS.mfa_required);
    setBusy(true);
    try {
      await transferPracticeOwner({
        expectedDesignationId: owner.designationId, newOwnerStaffProfileId: destination, reason: reason.trim(), confirm: confirmed,
        currentPassword: password, mfaCode: mfaEnabled ? code.trim() : null, disableFormerOwner: disableFormer,
      }, key.current);
      onDone(labels.get(destination) ?? "the new owner");
    } catch (err) {
      const codeName = err instanceof ApiError ? err.code : "";
      setError(TRANSFER_ERRORS[codeName] ?? "The transfer could not be completed. Nothing was changed. Please try again.");
      setPassword("");
      setCode("");
      if (codeName === "owner_changed") {
        key.current = crypto.randomUUID();   // a new intent: the next confirmation is a new request
        setConfirmed(false);
        await loadOwner();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalDialog open title="Transfer Practice Owner" dirty={dirty} busy={busy} onClose={onCancel}>
      <FocusFirstError>
      {loadError && <p role="alert">The current owner or the staff list could not be loaded. Close this and try again.</p>}
      {owner === null && <p>There is no Practice Owner to transfer from.</p>}
      {owner && (
        <form onSubmit={submit} noValidate aria-label="Transfer Practice Owner">
          <p>Current Practice Owner: <strong>{owner.displayName}</strong></p>
          {error && <div className="alv-login__banner alv-login__banner--danger" role="alert">{error}</div>}
          {ownerReloadFailed && (
            <div className="alv-login__banner alv-login__banner--danger" role="alert">
              The current Practice Owner could not be re-read. Reload it before you confirm again.{" "}
              <Button type="button" onClick={() => void loadOwner()} disabled={busy}>Reload the current owner</Button>
            </div>
          )}
          <div className="alv-form-field">
            <label className="alv-form-field__label" htmlFor="transfer-destination">New Practice Owner</label>
            <select id="transfer-destination" className="alv-form-field__input" value={destination} onChange={(e) => setDestination(e.target.value)} disabled={busy}>
              <option value="">Select…</option>
              {candidates.map((c) => <option key={c.id} value={c.id}>{labels.get(c.id) ?? c.displayName}</option>)}
            </select>
            <p className="alv-form-field__hint">Only active staff members whose login is an enabled Administrator can be the Practice Owner.</p>
          </div>
          <FormField label="Reason" name="reason" required value={reason} onChange={(e) => setReason(e.target.value)} disabled={busy}
            hint="Why the designation is moving. Do not include patient or personal details." />
          <div className="alv-form-field alv-form-field--checkbox">
            <label className="alv-form-field__label">
              <input type="checkbox" checked={disableFormer} onChange={(e) => setDisableFormer(e.target.checked)} disabled={busy} />{" "}
              Also disable the former owner's login
            </label>
          </div>
          <FormField label="Your password" name="currentPassword" type="password" autoComplete="current-password" required value={password}
            onChange={(e) => setPassword(e.target.value)} disabled={busy} />
          {mfaEnabled && (
            <FormField label="Authenticator code" name="mfaCode" autoComplete="one-time-code" required value={code}
              onChange={(e) => setCode(e.target.value)} disabled={busy} hint="The current code from your authenticator app. Recovery codes are not accepted here." />
          )}
          <div className="alv-form-field alv-form-field--checkbox">
            <label className="alv-form-field__label">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} disabled={busy} />{" "}
              I am transferring the Practice Owner designation to this person.
            </label>
          </div>
          <div className="alv-config-panel__form-actions">
            <Button type="submit" variant="primary" disabled={busy || destination === "" || !confirmed}>{busy ? "Transferring…" : "Transfer"}</Button>
            <Button type="button" onClick={() => requestCloseActive(onCancel)} disabled={busy}>Cancel</Button>
          </div>
        </form>
      )}
      {(loadError || owner === null) && <Button type="button" onClick={onCancel}>Close</Button>}
      </FocusFirstError>
    </ModalDialog>
  );
}
