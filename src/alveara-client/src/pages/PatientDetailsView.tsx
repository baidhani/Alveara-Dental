import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "../components/Button";
import { PatientFieldsView } from "../components/PatientFieldsView";
import { useAuth } from "../contexts/AuthContext";
import type { PatientDetail } from "../services/patientsApi";
import { PatientStatusSection } from "./PatientStatusSection";
import { patientValuesOf } from "./patientDetailsValues";
import "./PatientWorkspace.css";

/** ALV-N027 F6 (row 12): what the edit page hands back to Details (navigation state): what to say and where focus goes. */
export interface DetailsReturn {
  notice?: string;
  focus: "heading" | "edit";
}

export const DETAILS_TITLE_ID = "alv-details-title";
export const EDIT_DETAILS_ID = "alv-edit-details";

/**
 * ALV-N027 S3-11 (A4 R03 F6, row 12; owner 2026-11-30): the patient's Details, read-only, under ViewPatientRecords. "Edit details" opens
 * /patients/{id}/details/edit and is shown only with EditPatients and a record that is not merged (the existing editability rule). Patient status
 * (owner Q1 (a)) stays here with its own permission check. Household & guarantor stay in their own tab (owner Q2 (a)). Coming back from the edit page,
 * the saved status is said and focus goes, once the view has rendered, to the Details heading (after Save, a direct deep link, or no opener) or to
 * Edit details (after Cancel).
 */
export function PatientDetailsView({ patient, onChanged }: { patient: PatientDetail; onChanged: () => void }) {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const back = (location.state ?? null) as DetailsReturn | null;
  const merged = !!patient.mergedAtUtc;
  const canEdit = hasPermission("EditPatients") && !merged;
  const [notice, setNotice] = useState<string | null>(back?.notice ?? null);
  const [pendingFocus, setPendingFocus] = useState<DetailsReturn["focus"] | null>(back?.focus ?? null);

  useEffect(() => {
    if (!pendingFocus) return;
    const target = (pendingFocus === "edit" ? document.getElementById(EDIT_DETAILS_ID) : null) ?? document.getElementById(DETAILS_TITLE_ID);
    target?.focus();
    setPendingFocus(null);
    // a refresh does not repeat the notice or the focus. The current path and query are named explicitly: "." on this index route would add "?index".
    navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null });
  }, [pendingFocus, navigate, location.pathname, location.search]);

  return (
    <section aria-labelledby={DETAILS_TITLE_ID}>
      <h2 id={DETAILS_TITLE_ID} className="alv-workspace__section-title" tabIndex={-1}>Details</h2>
      <p className="alv-workspace__note" data-testid="patient-mrn">Patient number (MRN): {patient.mrn}</p>
      {merged && <p className="alv-workspace__note">This record was merged into another and can no longer be changed. Open the record it was merged into to make changes.</p>}
      {!canEdit && !merged && <p className="alv-workspace__note">You can view this patient but not change them.</p>}
      <p className={notice ? "alv-workspace__saved" : "alv-workspace__saved-slot"} role="status">{notice}</p>
      {canEdit && (
        <div className="alv-workspace__actions">
          <Button id={EDIT_DETAILS_ID} variant="primary" onClick={() => navigate("details/edit")}>Edit details</Button>
        </div>
      )}
      <PatientFieldsView values={patientValuesOf(patient)} />
      {canEdit && <PatientStatusSection patient={patient} onChanged={onChanged} onNotice={setNotice} />}
    </section>
  );
}
