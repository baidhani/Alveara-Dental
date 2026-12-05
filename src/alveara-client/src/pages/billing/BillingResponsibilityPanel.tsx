import { useId, useState } from "react";
import { SidePanel } from "../../components/surface/SidePanel";
import { requestCloseActive } from "../../components/surface/useSurface";
import { recordResponsibility } from "../../services/billingApi";
import type { Responsibility } from "../../services/billingApi";
import type { PatientDetail } from "../../services/patientsApi";
import { describeBillingFailure } from "./billingFailure";
import { formatDateOnly } from "../../components/dateOnly";
import { useDateFormat } from "../../time/dateFormat";

interface Props {
  patient: PatientDetail;
  responsibility: Responsibility;
  /** The account's version (a change of responsible party is a change to the account); null until the account exists. */
  accountVersion: string | null;
  canWrite: boolean;
  /** Whether anything has been billed yet. ALV-N024 (Q-5bf): no longer limits the form - responsibility can be recorded before the first charge (it is administrative set-up, not a billing event). */
  accountExists?: boolean;
  onChanged: (responsibility: Responsibility, text: string) => void;
  onConflict: () => void;
}

const SOURCE: Record<Responsibility["source"], string> = {
  Recorded: "recorded on this account",
  RegisteredGuarantor: "the guarantor registered for this patient, until billing records otherwise",
  Self: "the patient, because no guarantor is registered and none has been recorded",
};

/**
 * ALV-007-C01: who is financially responsible for this account, kept apart from the patient's identity. It follows the patient's registered guarantor until billing records someone, and recording a responsible
 * party never changes the registered guarantor (nor the reverse). People who may change it can record the patient themselves or the registered guarantor; every change stays in the history with who and why.
 */
export function BillingResponsibilityPanel({ patient, responsibility, accountVersion, canWrite, onChanged, onConflict }: Props) {
  useDateFormat();
  const [changing, setChanging] = useState(false);   // ALV-N027 S3-11 (A4 F2i, row 133): the form is in a side panel
  const [choice, setChoice] = useState(responsibility.responsiblePatientId);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const id = useId();
  const guarantor = patient.guarantor && patient.guarantor.isActive ? patient.guarantor : null;

  async function submit() {
    setBusy(true);
    setMessage(null);
    setFieldErrors({});
    try {
      const updated = await recordResponsibility(patient.id, accountVersion, choice, reason.trim() === "" ? null : reason.trim());
      setReason("");
      setChanging(false);
      onChanged(updated, updated.changed === false
        ? `Nothing changed: ${updated.responsibleName} is already responsible for this account, so nothing was recorded.`   // ALV-N024 (F-197)
        : `${updated.responsibleName} is recorded as responsible for this account.`);
    } catch (err) {
      const failure = describeBillingFailure(err);
      setMessage(failure.message.replace("Not recorded:", "Not changed:"));
      setFieldErrors(failure.fields);
      if (failure.conflict) onConflict();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby={`${id}-title`} className="alv-bill__responsibility">
      <h3 id={`${id}-title`} tabIndex={-1}>Who is responsible for this account</h3>
      <p>
        <strong>{responsibility.isSelf ? `${responsibility.responsibleName} (the patient)` : responsibility.responsibleName}</strong> - {SOURCE[responsibility.source]}
        {responsibility.effectiveFrom ? `, effective from ${formatDateOnly(responsibility.effectiveFrom)}` : ""}.
      </p>
      {responsibility.history.length > 0 && (
        <table className="alv-bill__table" aria-label="Who has been responsible">
          <thead><tr><th scope="col">#</th><th scope="col">Effective from (date)</th><th scope="col">Responsible</th><th scope="col">Why</th><th scope="col">Recorded by</th></tr></thead>
          <tbody>
            {responsibility.history.map((h) => (
              <tr key={h.sequence}><td>{h.sequence}</td><td>{formatDateOnly(h.effectiveFrom)}</td><td>{h.isSelf ? `${h.responsibleName} (the patient)` : h.responsibleName}</td><td>{h.reason ?? ""}</td><td>{h.setByName ?? "Unknown"}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {canWrite && <div className="alv-clinical__row-actions"><button type="button" className="btn btn-outline-primary" onClick={() => { setChoice(responsibility.responsiblePatientId); setReason(""); setMessage(null); setFieldErrors({}); setChanging(true); }}>Change responsibility</button></div>}
      <SidePanel open={canWrite && changing} title="Change responsibility" busy={busy} onClose={() => setChanging(false)} returnFocusTo={`${id}-title`}>
      {canWrite && changing && (
        <form className="alv-dx__form" aria-label="Record who is responsible" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          {message && <p className="alv-dx__message" role="alert">{message}</p>}
          <label htmlFor={`${id}-who`}>Responsible party
            <select id={`${id}-who`} value={choice} aria-invalid={fieldErrors.responsiblePatientId ? true : undefined} onChange={(e) => { setChoice(e.target.value); setFieldErrors({}); }}>
              <option value={patient.id}>The patient</option>
              {guarantor && <option value={guarantor.id}>{guarantor.displayName} (registered guarantor)</option>}
              {!responsibility.isSelf && responsibility.responsiblePatientId !== guarantor?.id && <option value={responsibility.responsiblePatientId}>{responsibility.responsibleName} (currently responsible)</option>}
            </select>
          </label>
          {fieldErrors.responsiblePatientId && <p className="alv-bill__error">{fieldErrors.responsiblePatientId}</p>}
          <label htmlFor={`${id}-why`}>Why (optional)
            <input id={`${id}-why`} type="text" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <div className="alv-clinical__row-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>Record responsibility</button>
            <button type="button" className="btn btn-outline-secondary" onClick={() => requestCloseActive(() => setChanging(false))}>Cancel</button>
          </div>
        </form>
      )}
      </SidePanel>
    </section>
  );
}
