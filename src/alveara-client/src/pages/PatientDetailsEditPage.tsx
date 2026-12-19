import { useEffect, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { Button } from "../components/Button";
import { ErrorState } from "../components/StatePatterns";
import { useUnsavedChangesRegistry } from "../contexts/unsavedChangesStore";
import type { PatientDetail } from "../services/patientsApi";
import { PatientDetailsPanel } from "./PatientDetailsPanel";
import type { DetailsReturn } from "./PatientDetailsView";

interface Outlet { patient: PatientDetail; reload: () => void }

/**
 * ALV-N027 S3-11 (A4 R03 F6, row 12; owner 2026-11-30): /patients/{id}/details/edit, a child of the patient workspace (its header and the patient in
 * context stay), wrapped in RequirePermission("EditPatients") inside the workspace's ViewPatientRecords guard (App.tsx). A merged record never shows the
 * form: it says so and offers the way back. Save success and Cancel return to Details (the existing router guard asks before Cancel discards typing):
 * after Save the view says "Patient details saved." and, like after Cancel, focuses Edit details (ALV-N039 addendum R02; the Details tab if it is gone). After a save the form is removed first
 * and Details is opened only once nothing is left unsaved, so the leave question never asks about what was just saved.
 */
export function PatientDetailsEditPage() {
  const { patient, reload } = useOutletContext<Outlet>();
  const navigate = useNavigate();
  const unsaved = useUnsavedChangesRegistry();
  const [leaving, setLeaving] = useState<DetailsReturn | null>(null);
  const details = `/patients/${encodeURIComponent(patient.id)}`;

  useEffect(() => {
    if (leaving && !(unsaved?.anyDirty ?? false)) navigate(details, { state: leaving });
  }, [leaving, unsaved?.anyDirty, navigate, details]);

  if (patient.mergedAtUtc) {
    return (
      <ErrorState title="These details can no longer be changed" description="This record was merged into another. Open the record it was merged into to make changes."
        action={<Button onClick={() => navigate(details, { state: { focus: "heading" } satisfies DetailsReturn })}>Back to details</Button>} />
    );
  }
  if (leaving) return null;
  return (
    <PatientDetailsPanel patient={patient} onChanged={reload}
      onSaved={(notice) => { reload(); setLeaving({ notice, focus: "edit" }); }}
      onCancel={() => navigate(details, { state: { focus: "edit" } satisfies DetailsReturn })} />
  );
}
