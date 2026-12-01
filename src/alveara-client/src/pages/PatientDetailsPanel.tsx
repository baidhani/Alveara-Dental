import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../components/Button";
import { ConcurrencyConflictBanner } from "../components/ConcurrencyConflictBanner";
import { PatientFieldsForm } from "../components/PatientFieldsForm";
import { missingRequiredFields } from "../components/patientFields";
import type { PatientValues } from "../components/patientFields";
import { SafeLink } from "../components/SafeLink";
import { useAuth } from "../contexts/AuthContext";
import { usePatientRequirements } from "../contexts/patientRequirementsStore";
import { useUnsavedChangesWarning } from "../hooks/useUnsavedChangesWarning";
import { ApiError, isConcurrencyConflict } from "../services/authApi";
import type { ConcurrencyConflictProblem } from "../services/authApi";
import { existingPatientIdOf, fieldErrorsOf, updatePatient } from "../services/patientsApi";
import type { PatientDetail } from "../services/patientsApi";
import "./PatientWorkspace.css";

import { patientValuesOf as toValues } from "./patientDetailsValues";

/**
 * ALV-003-C01: safely edit one patient's demographics and contact details. Every save carries the version the form was loaded from: if someone else
 * changed the patient meanwhile the save is refused and the user is told (never silently overwritten); "Reload" re-reads the current record.
 * ALV-N027 S3-11 (A4 R03 F6, row 12): this form is now the edit page (/patients/{id}/details/edit); the read-only view and Patient status are
 * PatientDetailsView. Validation, the save call, the version, the conflict handling and the error mapping are unchanged. Save success and Cancel are
 * handed to the page (onSaved, onCancel); Discard changes is replaced by Cancel.
 */
export function PatientDetailsPanel({ patient, onChanged, onSaved, onCancel }: { patient: PatientDetail; onChanged: () => void; onSaved: (notice: string) => void; onCancel: () => void }) {
  const { hasPermission } = useAuth();
  const merged = !!patient.mergedAtUtc;                                // a record merged into another cannot be changed or reactivated (the database refuses it); the banner above says where it went
  const canEdit = hasPermission("EditPatients") && !merged;
  const requirements = usePatientRequirements();
  const [values, setValues] = useState<PatientValues>(() => toValues(patient));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<{ message: string; existingId: string | null } | null>(null);
  const [conflict, setConflict] = useState<ConcurrencyConflictProblem | null>(null);
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // The form always starts from, and returns to, the server's current version of THIS patient.
  const version = patient.rowVersion;
  useEffect(() => {
    setValues(toValues(patient));
    setErrors({});
    setFormError(null);
    setConflict(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset exactly when the server's version of the record changes
  }, [patient.id, version]);

  const dirty = JSON.stringify(values) !== JSON.stringify(toValues(patient));
  useUnsavedChangesWarning(dirty);

  const onChange = (name: keyof PatientValues) => (e: { target: { value: string } }) => {
    setValues((v) => ({ ...v, [name]: e.target.value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  function focusFirstInvalid() {
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving || !canEdit) return;
    setFormError(null);
    const found = missingRequiredFields(values, requirements);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      focusFirstInvalid();
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await updatePatient(patient.id, values, version);
      onSaved("Patient details saved.");
    } catch (err) {
      const fields = fieldErrorsOf(err);
      if (isConcurrencyConflict(err)) setConflict(err.body);
      else if (Object.keys(fields).length > 0) {
        setErrors(fields);
        setFormError({ message: "Some fields need attention before the changes can be saved.", existingId: null });
        focusFirstInvalid();
      } else setFormError({ message: err instanceof ApiError ? err.message : "Could not save. Check your connection and try again.", existingId: existingPatientIdOf(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="alv-details-edit-title">
      <h2 id="alv-details-edit-title" className="alv-workspace__section-title" tabIndex={-1}>Edit details</h2>
      <p className="alv-workspace__note" data-testid="patient-mrn">Patient number (MRN): {patient.mrn}</p>
      <form ref={formRef} className="alv-workspace__form" onSubmit={save} noValidate aria-label="Patient details">
        {conflict && <ConcurrencyConflictBanner problem={conflict} onReload={onChanged} />}
        {formError && (
          <div className="alv-workspace__banner" role="alert">
            <p>{formError.message}</p>
            {formError.existingId && (
              <p>
                <SafeLink to={`/patients/${formError.existingId}`} className="alv-workspace__link">Open the existing patient</SafeLink>
              </p>
            )}
          </div>
        )}
        <PatientFieldsForm values={values} errors={errors} disabled={saving || !canEdit} onChange={onChange} requirements={requirements} />
        {canEdit && (
          <div className="alv-workspace__actions">
            <Button type="submit" variant="primary" disabled={!dirty || saving}>
              {saving ? "Saving…" : "Save changes"}
            </Button>
            <Button type="button" onClick={onCancel} disabled={saving}>Cancel</Button>
            {dirty && <span className="alv-workspace__dirty">Unsaved changes</span>}
          </div>
        )}
      </form>

    </section>
  );
}
