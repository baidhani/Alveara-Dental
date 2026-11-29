import { useState } from "react";
import { ConfirmInline } from "../components/ConfirmInline";
import { Button } from "../components/Button";
import { ConcurrencyConflictBanner } from "../components/ConcurrencyConflictBanner";
import { PatientPicker } from "../components/PatientPicker";
import { SafeLink } from "../components/SafeLink";
import { SidePanel } from "../components/surface/SidePanel";
import { SurfaceFooter } from "../components/surface/SurfaceFooter";
import { JustSavedLabel } from "../components/surface/JustSavedLabel";
import { justSavedRowId, useJustSaved } from "../components/surface/useJustSaved";
import { requestCloseActive } from "../components/surface/useSurface";
import { useAuth } from "../contexts/AuthContext";
import { ApiError, isConcurrencyConflict } from "../services/authApi";
import type { ConcurrencyConflictProblem } from "../services/authApi";
import { HOUSEHOLD_RELATIONSHIPS, displayName, getPatient, setGuarantor, setHousehold } from "../services/patientsApi";
import type { PatientDetail, PatientSummary } from "../services/patientsApi";
import "./PatientWorkspace.css";

/**
 * ALV-003-C01: the household and guarantor editor. The two are INDEPENDENT on purpose: a household is the people who belong
 * together; the guarantor is who is financially responsible. A guarantor need not live in the household, and household
 * members may have different guarantors. The server enforces the rules (guarantor must be an active, self-responsible
 * patient; one household per patient) and its message is shown next to the control that caused it.
 *
 * ALV-N027 S3-11 (Amendment A4 R03, F2b, rows 14 and 15): choosing a guarantor and adding a household member open side panels; the pickers,
 * the checks, the calls, the row versions and the messages are unchanged. "Make self-responsible", the own-relationship select and
 * "Remove ... from household" stay on the page (immediate actions on what is shown; the removal keeps its confirmation).
 */
export function HouseholdGuarantorPanel({ patient, onChanged }: { patient: PatientDetail; onChanged: () => void }) {
  const { hasPermission } = useAuth();
  const canEdit = hasPermission("EditPatients");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [conflict, setConflict] = useState<ConcurrencyConflictProblem | null>(null);
  const [guarantorError, setGuarantorError] = useState<string | null>(null);
  const [householdError, setHouseholdError] = useState<string | null>(null);

  const [newGuarantor, setNewGuarantor] = useState<PatientSummary | null>(null);
  const [newMember, setNewMember] = useState<PatientSummary | null>(null);
  const [memberRelationship, setMemberRelationship] = useState("");
  const [ownRelationship, setOwnRelationship] = useState(patient.household?.relationship ?? "");
  const [editor, setEditor] = useState<"guarantor" | "member" | null>(null);
  const saved = useJustSaved();
  const closeEditor = () => { setEditor(null); setNewGuarantor(null); setNewMember(null); setMemberRelationship(""); setGuarantorError(null); setHouseholdError(null); };
  const openEditor = (which: "guarantor" | "member") => { setNotice(null); setConflict(null); setGuarantorError(null); setHouseholdError(null); setEditor(which); };

  const household = patient.household;
  const otherMembers = household?.members.filter((m) => m.id !== patient.id) ?? [];

  async function run(action: () => Promise<unknown>, onError: (m: string) => void, success: string, after?: () => void) {
    if (busy) return;
    setBusy(true);
    onError("");
    setNotice(null);
    setConflict(null);
    try {
      await action();
      setNotice(success);
      after?.();
      onChanged();
    } catch (err) {
      if (isConcurrencyConflict(err)) setConflict(err.body);
      else onError(err instanceof ApiError ? err.message : "Could not save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const saveGuarantor = (id: string | null) =>
    run(() => setGuarantor(patient.id, id, patient.rowVersion), setGuarantorError,
      // ALV-N024 (F-204): the message names the people
      id ? `${newGuarantor ? displayName(newGuarantor) : "The chosen patient"} is now the guarantor for ${displayName(patient)}.` : `${displayName(patient)} is now responsible for themselves.`,
      () => { setNewGuarantor(null); if (id) { setEditor(null); saved.mark("guarantor"); } });

  // Adding a member changes THAT patient's row, so we read their current version first.
  const addMember = () =>
    run(
      async () => {
        const member = await getPatient(newMember!.id);
        await setHousehold(member.id, patient.id, memberRelationship, member.rowVersion);
      },
      setHouseholdError, "Added to the household.", () => { const added = newMember!.id; setNewMember(null); setMemberRelationship(""); setEditor(null); saved.mark(added); }
    );

  // ALV-N025 (F-042): asked in the page, not by the browser; (F-202) a household left with one member is dissolved, and the question says so
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const leaveHousehold = () => setConfirmingLeave(true);
  const answerLeave = (ok: boolean) => {
    setConfirmingLeave(false);
    if (ok) void run(() => setHousehold(patient.id, null, null, patient.rowVersion), setHouseholdError, "Removed from the household.");
  };

  const saveOwnRelationship = () =>
    run(() => setHousehold(patient.id, otherMembers[0].id, ownRelationship, patient.rowVersion), setHouseholdError, "Relationship saved.");

  return (
    <div className="alv-workspace__panel">
      {conflict && editor === null && <ConcurrencyConflictBanner problem={conflict} onReload={onChanged} />}
      <p className={notice ? "alv-workspace__saved" : "alv-workspace__saved-slot"} role="status">{notice}</p>
      {!canEdit && <p className="alv-workspace__note">You can view this patient's household and guarantor but not change them.</p>}

      <section aria-labelledby="alv-guarantor-title" className="alv-workspace__block">
        <h2 id="alv-guarantor-title" tabIndex={-1} className="alv-workspace__section-title">Guarantor (responsible party)</h2>
        <p data-testid="current-guarantor" id={justSavedRowId("guarantor")}>
          {patient.guarantor ? (
            <>
              <SafeLink to={`/patients/${patient.guarantor.id}`} className="alv-workspace__link">{patient.guarantor.displayName}</SafeLink>
              {!patient.guarantor.isActive && " (inactive)"} is responsible for this patient.
            </>
          ) : (
            "This patient is responsible for themselves."
          )}
          {saved.is("guarantor") && <> <JustSavedLabel /></>}
        </p>
        {patient.guaranteeFor.length > 0 && (
          <div>
            <p className="alv-workspace__note">This patient is the guarantor for:</p>
            <ul className="alv-workspace__list">
              {patient.guaranteeFor.map((p) => (
                <li key={p.id}>
                  <SafeLink to={`/patients/${p.id}`} className="alv-workspace__link">{p.displayName}</SafeLink>
                  {!p.isActive && " (inactive)"}
                </li>
              ))}
            </ul>
          </div>
        )}
        {canEdit && patient.guaranteeFor.length > 0 && !patient.guarantor && (
          // ALV-N024 (F-203): said before any click - the server refuses a guarantor for a patient who is a guarantor for others
          <p className="alv-workspace__note" data-testid="guarantor-not-possible">{displayName(patient)} is the guarantor for the patients listed above, so they cannot be given a guarantor of their own. A guarantor must be responsible for themselves.</p>
        )}
        {canEdit && (patient.guaranteeFor.length === 0 || patient.guarantor) && (
          <div className="alv-workspace__controls">
            <div className="alv-workspace__actions">
              <Button type="button" variant="primary" disabled={busy} onClick={() => openEditor("guarantor")}>
                {patient.guarantor ? "Change guarantor" : "Add a guarantor"}
              </Button>
              {patient.guarantor && (
                <Button type="button" disabled={busy} onClick={() => saveGuarantor(null)}>
                  Make self-responsible
                </Button>
              )}
            </div>
            {guarantorError && editor !== "guarantor" && <p className="alv-form-field__error" role="alert">{guarantorError}</p>}
          </div>
        )}
        <SidePanel open={editor === "guarantor"} title="Set guarantor" dirty={newGuarantor !== null} busy={busy} onClose={closeEditor} returnFocusTo="alv-guarantor-title"
          footer={<SurfaceFooter primaryLabel="Set guarantor" primaryType="button" onPrimary={() => saveGuarantor(newGuarantor!.id)} onCancel={() => requestCloseActive(closeEditor)} busy={busy} disabled={!newGuarantor} />}>
          {conflict && <ConcurrencyConflictBanner problem={conflict} onReload={() => { closeEditor(); onChanged(); }} />}
          <PatientPicker key={`guarantor-${patient.rowVersion}`} label="Choose a guarantor" selected={newGuarantor} onSelect={setNewGuarantor} excludeIds={[patient.id]} disabled={busy} />
          {guarantorError && <p className="alv-form-field__error" role="alert">{guarantorError}</p>}
        </SidePanel>
      </section>

      <section aria-labelledby="alv-household-title" className="alv-workspace__block">
        <h2 id="alv-household-title" tabIndex={-1} className="alv-workspace__section-title">Household</h2>
        {household ? (
          <>
            <table className="alv-workspace__table">
              <caption className="alv-workspace__caption">Household members</caption>
              <thead>
                <tr>
                  <th scope="col">Patient</th>
                  <th scope="col">Relationship</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {household.members.map((m) => (
                  <tr key={m.id} id={justSavedRowId(m.id)}>
                    <td>
                      {m.id === patient.id ? <strong>{m.displayName} (this patient)</strong> : <SafeLink to={`/patients/${m.id}`} className="alv-workspace__link">{m.displayName}</SafeLink>}
                      {saved.is(m.id) && <> <JustSavedLabel /></>}
                    </td>
                    <td>{m.relationship ?? "—"}</td>
                    <td>{m.isActive ? "Active" : "Inactive"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {canEdit && otherMembers.length > 0 && (
              <div className="alv-workspace__controls">
                <label className="alv-workspace__label" htmlFor="own-relationship">Relationship of {displayName(patient)} to the household</label>
                <div className="alv-workspace__actions">
                  <select id="own-relationship" className="alv-form-field__input alv-workspace__select" value={ownRelationship} onChange={(e) => setOwnRelationship(e.target.value)} disabled={busy}>
                    <option value="">Choose…</option>
                    {HOUSEHOLD_RELATIONSHIPS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <Button type="button" disabled={busy || !ownRelationship || ownRelationship === household.relationship} onClick={saveOwnRelationship}>
                    Save relationship
                  </Button>
                </div>
              </div>
            )}
          </>
        ) : (
          <p>This patient is not in a household.</p>
        )}

        {canEdit && (
          <div className="alv-workspace__controls">
            <div className="alv-workspace__actions">
              <Button type="button" variant="primary" disabled={busy} onClick={() => openEditor("member")}>
                {household ? "Add household member" : "Start a household"}
              </Button>
              {household && !confirmingLeave && (
                <Button type="button" variant="danger" disabled={busy} onClick={leaveHousehold}>
                  Remove {patient.firstName} from household
                </Button>
              )}
            </div>
            {confirmingLeave && (
              <ConfirmInline
                title={`Remove ${displayName(patient)} from this household?`}
                message={otherMembers.length === 1
                  ? "Their record is not changed otherwise. The household would then have one member, so it is dissolved and that member is no longer in a household."
                  : "Their record is not changed otherwise."}
                confirmLabel="Remove from household"
                cancelLabel="Keep in household"
                busy={busy}
                onAnswer={answerLeave}
              />
            )}
            {householdError && editor !== "member" && <p className="alv-form-field__error" role="alert">{householdError}</p>}
          </div>
        )}
        <SidePanel open={editor === "member"} title={household ? "Add household member" : "Start a household"} dirty={newMember !== null || memberRelationship !== ""} busy={busy} onClose={closeEditor} returnFocusTo="alv-household-title"
          footer={<SurfaceFooter primaryLabel="Add to household" primaryType="button" onPrimary={addMember} onCancel={() => requestCloseActive(closeEditor)} busy={busy} disabled={!newMember || !memberRelationship} />}>
          {conflict && <ConcurrencyConflictBanner problem={conflict} onReload={() => { closeEditor(); onChanged(); }} />}
          <PatientPicker key={`member-${patient.rowVersion}`} label="Choose a patient to add" selected={newMember} onSelect={setNewMember} excludeIds={[patient.id, ...(household?.members.map((m) => m.id) ?? [])]} disabled={busy} />
          <div className="alv-workspace__field">
            <label className="alv-workspace__label" htmlFor="member-relationship">Their relationship to this household</label>
            <select id="member-relationship" className="alv-form-field__input alv-workspace__select" value={memberRelationship} onChange={(e) => setMemberRelationship(e.target.value)} disabled={busy}>
              <option value="">Choose…</option>
              {HOUSEHOLD_RELATIONSHIPS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          {householdError && <p className="alv-form-field__error" role="alert">{householdError}</p>}
        </SidePanel>
      </section>
    </div>
  );
}
