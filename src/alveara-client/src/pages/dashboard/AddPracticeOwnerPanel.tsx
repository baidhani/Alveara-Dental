import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/Button";
import { ApiError } from "../../services/authApi";
import { addStaffMember } from "../../services/accountsApi";
import { ADD_STAFF_ERRORS } from "../configuration/PeopleTabs";
import { TemporaryPasswordPanel } from "../configuration/StaffMemberDialogs";
import type { IssuedLogin } from "../configuration/StaffMemberDialogs";
import "../calendar/Calendar.css";

/** The panel's own wording where the Staff tab's mentions its checkbox (there is none here). */
const PANEL_ERRORS: Record<string, string> = {
  ...ADD_STAFF_ERRORS,
  owner_already_designated: "A Practice Owner has already been designated. Nobody was added.",
};

export const OWNER_ROLE_HINT =
  "The Practice Owner signs in with the Administrator role so they can configure and run the practice. Their job title and provider profile still describe their clinical work.";

/**
 * ALV-N027 S3-02 (U-046): the dashboard's "Add Practice Owner" slide-in panel (the calendar drawer pattern: a dialog, focus moved in, Escape or Cancel closes).
 * It is NOT a second ownership mechanism: it posts to the existing ALV-N030-C01 endpoint through the existing `addStaffMember(..., practiceOwner = true)`, which creates the
 * staff member, their login and the designation in one transaction or nothing. The role is fixed to Administrator (U-049; the server refuses any other). Errors show here
 * and keep the input; on success the existing one-time temporary-password panel is shown, and closing it calls `onDone` (the session refresh hides the notice).
 */
export function AddPracticeOwnerPanel({ onClose, onDone }: { onClose: () => void; onDone: () => Promise<void> }) {
  const [displayName, setDisplayName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<IssuedLogin | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => titleRef.current?.focus(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy && !issued) onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, issued, onClose]);

  async function save() {
    if (!displayName.trim() || !username.trim()) return setError("Enter the display name and the username.");
    setBusy(true);
    setError(null);
    try {
      const created = await addStaffMember(displayName.trim(), jobTitle.trim(), username.trim(), "Admin", true);
      if (!created.temporaryPassword) {
        setError("This person was already added. If the temporary password was lost, reissue it in Security Administration.");
        return;
      }
      setIssued({ displayName: displayName.trim(), username: created.username, temporaryPassword: created.temporaryPassword, expiresAtUtc: created.temporaryPasswordExpiresAtUtc });
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "";
      setError(PANEL_ERRORS[code] ?? "The Practice Owner could not be added. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cal-drawer" role="dialog" aria-modal="false" aria-labelledby="add-owner-title">
      <h2 id="add-owner-title" ref={titleRef} tabIndex={-1} className="alv-workspace__section-title">Add Practice Owner</h2>
      {issued ? (
        <TemporaryPasswordPanel issued={issued} onDismiss={() => void onDone()} />
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="alv-config-panel__form">
          <label className="alv-form-field">Display name
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={120} required disabled={busy} />
          </label>
          <label className="alv-form-field">Job title
            <input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} maxLength={80} disabled={busy} />
          </label>
          <label className="alv-form-field">Username
            <input value={username} onChange={(e) => setUsername(e.target.value)} maxLength={256} required disabled={busy} autoComplete="off" />
            <span className="alv-form-field__hint">The name this person signs in with.</span>
          </label>
          <div className="alv-form-field">
            <span>Role</span>
            <strong>Administrator</strong>
            <span className="alv-form-field__hint">{OWNER_ROLE_HINT}</span>
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="alv-config-panel__actions">
            <Button type="button" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" variant="primary" busy={busy} disabled={busy}>Add Practice Owner</Button>
          </div>
        </form>
      )}
    </div>
  );
}
