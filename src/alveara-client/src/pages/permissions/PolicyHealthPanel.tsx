import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../components/Button";
import { FocusFirstError } from "../../components/surface/FocusFirstError";
import { ModalDialog } from "../../components/surface/ModalDialog";
import { requestCloseActive } from "../../components/surface/useSurface";
import { ApiError } from "../../services/authApi";
import { getPolicyHealth, policyErrorMessage, removeInvalidRow } from "../../services/permissionPolicyApi";
import type { InvalidRow, PolicyHealth } from "../../services/permissionPolicyApi";
import "./permissions.css";

const HEADING_ID = "alv-policy-health-title";
const RELOAD_FAILED = "Could not reload the policy health. Check your connection and try again.";
const GONE = "That row is no longer in the stored policy. The policy was re-read.";

/** Codes after which the row on screen is out of date, so the dialog offers Reload (PermissionsController: row_changed 409, row_not_found 404). */
const isStaleRow = (err: unknown) => err instanceof ApiError && (err.code === "row_changed" || err.code === "row_not_found");

/** How one displayed row is named: the dialog title (owner 2026-11-30: "{role} / {permission} from {where}") and the row's Remove button. */
export interface InvalidRowLabel { title: string; button: string }

/**
 * The words that tell one displayed row from another: role, permission and the displayed Where value. Only when two displayed rows would still read the
 * same is a short ordinal added ("2 of 2"); no raw database id is ever shown (owner 2026-11-30). The Remove button keeps its earlier wording
 * ("Remove the invalid row for {role} {permission}") and adds "from {where}", so every repeated Remove has its own name.
 */
export function invalidRowLabels(rows: InvalidRow[]): Map<string, InvalidRowLabel> {
  const key = (r: InvalidRow) => `${r.role}\u0000${r.permission}\u0000${r.table}`;
  const totals = new Map<string, number>();
  rows.forEach((r) => totals.set(key(r), (totals.get(key(r)) ?? 0) + 1));
  const seen = new Map<string, number>();
  return new Map(rows.map((r) => {
    const n = (seen.get(key(r)) ?? 0) + 1;
    seen.set(key(r), n);
    const total = totals.get(key(r)) ?? 1;
    const ordinal = total > 1 ? ` (${n} of ${total})` : "";
    const role = r.role || "(blank)";
    const permission = r.permission || "(blank)";
    return [r.id, { title: `Remove the invalid row for ${role} / ${permission} from ${r.table}${ordinal}?`, button: `Remove the invalid row for ${role} ${permission} from ${r.table}${ordinal}` }];
  }));
}

/**
 * ALV-N018: the administrator's policy health and repair panel. A healthy policy says so. Each stored row the engine refused (invalid persisted data, which never restores access) is listed with its raw values and
 * why, and can be removed with a written reason; the role it names stays denied until then. Nothing here edits a valid row.
 *
 * ALV-N027 S3-11 (A4 R03 F5 part 14, row 74; owner 2026-11-30): the removal asks in a modal dialog named "Remove the invalid row for {role} / {permission} from
 * {where}?". A typed reason makes closing ask first; while it is sent the dialog cannot close; a refusal is said once, inside. When the row changed or is gone,
 * Reload re-reads the health: kept (the row is still invalid: the dialog stays with the reason and the version just read), gone (the dialog closes and the
 * panel shows the policy as it is), failed (said inside, Reload again). Cancel returns focus to the row's Remove; after a removal the row is gone, so focus
 * goes to the Policy health heading (applied after the render that closes the dialog).
 */
export function PolicyHealthPanel({ health, onRepaired, onReloaded }: { health: PolicyHealth; onRepaired: (message: string) => void; onReloaded?: (message: string) => void }) {
  const [repairing, setRepairing] = useState<InvalidRow | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [focusHeading, setFocusHeading] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const labels = invalidRowLabels(health.invalidRows);
  const dialogTitle = repairing ? (labels.get(repairing.id) ?? invalidRowLabels([repairing]).get(repairing.id))?.title ?? "Remove the invalid row?" : "Remove the invalid row?";

  useEffect(() => {
    if (!focusHeading || repairing) return;
    setFocusHeading(false);
    headingRef.current?.focus();
  }, [focusHeading, repairing]);

  const close = () => { setRepairing(null); setReason(""); setError(null); setStale(false); };

  async function remove(e: FormEvent) {
    e.preventDefault();
    if (!repairing || busy || reason.trim().length === 0) return;
    setBusy(true); setError(null); setStale(false);
    try {
      await removeInvalidRow(repairing.id, reason.trim(), repairing.rowVersion);
      close();
      setFocusHeading(true);
      onRepaired("The invalid row was removed. The policy was re-read.");
    } catch (err) {
      setError(policyErrorMessage(err));
      setStale(isStaleRow(err));
    } finally { setBusy(false); }
  }

  async function reload() {
    if (!repairing || busy) return;
    setBusy(true);
    try {
      const now = await getPolicyHealth();
      const row = now.invalidRows.find((r) => r.id === repairing.id);
      if (row) { setRepairing(row); setError(null); setStale(false); }   // kept: the reason stays, the next try uses this version
      else { close(); setFocusHeading(true); onReloaded?.(GONE); }       // gone
    } catch (err) {
      console.warn("Reloading the policy health failed", err);
      setError(RELOAD_FAILED); setStale(true);                           // failed: said inside, Reload again
    } finally { setBusy(false); }
  }

  return (
    <section aria-labelledby={HEADING_ID} className="alv-policy-panel">
      <h2 id={HEADING_ID} ref={headingRef} tabIndex={-1}>Policy health</h2>
      {health.status === "Healthy" ? (
        <p role="status">The stored permission policy is healthy: {health.overrideCount} change{health.overrideCount === 1 ? "" : "s"} from the defaults, no invalid rows.</p>
      ) : (
        <p role="alert" className="alv-policy-error">
          Permission policy needs repair: {health.invalidRowCount} invalid row{health.invalidRowCount === 1 ? "" : "s"}.
          {health.status === "Degraded" ? " A row could not be attributed to any role, so every role except Administrator is denied." : health.rolesNeedingRepair.length > 0 ? ` Denied until repaired: ${health.rolesNeedingRepair.join(", ")}.` : ""}
        </p>
      )}
      {health.stale && <p role="status">The policy store could not be read just now; this is the last verified copy.</p>}
      {health.invalidRows.length > 0 && (
        <div className="alv-table-scroll" role="region" aria-label="Invalid policy rows (table)" tabIndex={0}>{/* ALV-N027: scrolls inside, never the page */}
          <table className="alv-permission-matrix">
            <caption>Invalid stored rows</caption>
            <thead><tr><th scope="col">Where</th><th scope="col">Role</th><th scope="col">Permission</th><th scope="col">Effect</th><th scope="col">Why it is invalid</th><th scope="col">Action</th></tr></thead>
            <tbody>
              {health.invalidRows.map((r) => (
                <tr key={r.id}>
                  <td>{r.table}</td><td>{r.role || "(blank)"}</td><td>{r.permission || "(blank)"}</td><td>{r.effect ?? r.targetRole ?? ""}</td><td>{r.reason}</td>
                  <td><Button type="button" onClick={() => { setRepairing(r); setReason(""); setError(null); setStale(false); }} aria-label={labels.get(r.id)?.button}>Remove</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ModalDialog open={repairing !== null} title={dialogTitle} dirty={reason !== ""} busy={busy} onClose={close} returnFocusTo={HEADING_ID}>
        <FocusFirstError>
          <form onSubmit={remove} className="alv-policy-editor" aria-label="Remove the invalid row" noValidate>
            {error && (
              <p role="alert" className="alv-policy-error">
                {error}{" "}
                {stale && <Button type="button" onClick={() => void reload()} disabled={busy}>Reload</Button>}
              </p>
            )}
            <div className="alv-form-field">
              <label htmlFor="alv-policy-remove-reason" className="alv-form-field__label">Reason (required, up to 500 characters)</label>
              <textarea id="alv-policy-remove-reason" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} disabled={busy} />
            </div>
            <div className="alv-policy-actions">
              <Button type="submit" variant="danger" disabled={busy || reason.trim().length === 0}>{busy ? "Removing…" : "Remove the row"}</Button>
              <Button type="button" onClick={() => requestCloseActive(close)} disabled={busy}>Cancel</Button>
            </div>
          </form>
        </FocusFirstError>
      </ModalDialog>
    </section>
  );
}
