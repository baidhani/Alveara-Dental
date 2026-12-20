import { useEffect, useId, useLayoutEffect, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useOutletContext, useParams } from "react-router-dom";
import { WORKSPACE_TAB_LAYOUTS, arrangeWorkspace, firstOrRememberedPath, groupOfPath, layoutOrDefault, rememberSubTab, visibleWorkspaceTabs } from "../app/workspaceLayouts";
import type { WorkspaceTabLayout } from "../app/workspaceLayouts";
import { WorkspaceCountRefreshContext, countDescription, countKindOfTab, countPillText, useWorkspaceCounts } from "../app/workspaceCounts";
import type { WorkspaceCount, WorkspaceCountKind } from "../app/workspaceCounts";
import { saveWorkspaceTabLayout } from "../services/authApi";
import { Button } from "../components/Button";
import { PageHeader } from "../components/PageHeader";
import { ErrorState, LoadingState } from "../components/StatePatterns";
import { SafeLink } from "../components/SafeLink";
import { useAuth } from "../contexts/AuthContext";
import { usePatientContext } from "../contexts/patientContextStore";
import type { PatientDetail } from "../services/patientsApi";
import { HouseholdGuarantorPanel } from "./HouseholdGuarantorPanel";
import { PatientDetailsView } from "./PatientDetailsView";
export { PatientDetailsEditPage as PatientDetailsEditTab } from "./PatientDetailsEditPage";
import { EncounterView } from "./clinical/EncounterView";
import { SafetyPanel } from "./safety/SafetyPanel";
import { OdontogramPanel } from "./odontogram/OdontogramPanel";
import { PerioPanel } from "./perio/PerioPanel";
import { DiagnosesPanel } from "./diagnosis/DiagnosesPanel";
import { PrescriptionsListPage } from "./prescription/workflow/PrescriptionsListPage";
import { FollowUpsPanel } from "./followups/FollowUpsPanel";
import { PatientExternalCasesPanel } from "./externalcases/PatientExternalCasesPanel";
import { PrescriptionComposerPage } from "./prescription/workflow/PrescriptionComposerPage";
import { TreatmentPlansPanel } from "./treatmentplan/TreatmentPlansPanel";
import { BillingPanel } from "./billing/BillingPanel";
import { PatientClinicalPanel } from "./clinical/PatientClinicalPanel";
import { DocumentsPanel } from "./documents/DocumentsPanel";
import { PatientFormView } from "./forms/PatientFormView";
import { PatientFormsPanel } from "./forms/PatientFormsPanel";
import { PatientHistoryPanel } from "./PatientHistoryPanel";
import { MergeHistoryBanner } from "./patientmerge/MergeHistoryBanner";
import { ExportPatientButton } from "./portability/ExportPatientButton";
import { DownloadReadableRecordButton } from "./exports/DownloadReadableRecordButton";
import { ClinicalRecordCopyButton } from "./exports/ClinicalRecordCopyButton";
import "./PatientWorkspace.css";

interface WorkspaceOutlet {
  patient: PatientDetail;
  reload: () => void;
}

/** The workspace's patient and reload, for a tab rendered inside it. */
export const usePatientWorkspace = () => useOutletContext<WorkspaceOutlet>();

/**
 * ALV-003-C01: the persistent patient workspace (/patients/:patientId/...). It makes the URL's patient THE patient in context
 * (the shared header in the shell shows the same one) and renders the workspace tabs from `patientWorkspaceTabs` - the extension
 * point later stories add their tabs to.
 *
 * Patient switching is the safety-critical part:
 * - the context is selected in a layout effect, before the browser paints, so the previous patient's header never shows under the new URL;
 * - nothing from the context is rendered unless it is for THIS URL's patient (`state.patientId === patientId`), so there is no frame
 *   where patient B's URL shows patient A's data;
 * - the tab content is keyed by patient id, so every panel's own state (form values, pickers, history) is discarded on a switch.
 */
export function PatientWorkspacePage() {
  const { patientId = "" } = useParams();
  const { state, selectPatient, reload } = usePatientContext();
  const { hasPermission } = useAuth();
  // ALV-N027 (brief 5.4): the account's layout (server-held); "Grouped" when unknown. Changing it saves to the server; a failed save says so and keeps the old one.
  const { state: auth } = useAuth();
  const [layout, setLayout] = useState<WorkspaceTabLayout>(layoutOrDefault(auth.kind === "signed-in" ? auth.workspaceTabLayout : undefined));
  const [savingLayout, setSavingLayout] = useState(false);
  const [layoutError, setLayoutError] = useState<string | null>(null);
  async function changeLayout(next: WorkspaceTabLayout) {
    const previous = layout;
    setLayout(next);
    setSavingLayout(true);
    setLayoutError(null);
    try {
      await saveWorkspaceTabLayout(next);
    } catch (err) {
      console.warn("Saving the workspace tab layout failed", err);
      setLayout(previous);
      setLayoutError("The tab layout could not be saved. Try again.");
    } finally {
      setSavingLayout(false);
    }
  }
  const groups = arrangeWorkspace(layout, visibleWorkspaceTabs(hasPermission));
  const { pathname } = useLocation();
  const firstSegment = pathname.replace(new RegExp(`^/patients/${patientId}/?`), "").split("/")[0] ?? "";
  const subPath = firstSegment === "details" ? "" : firstSegment;   // ALV-N027 F6 (row 12): the edit page belongs to the Details tab
  useEffect(() => {
    const g = groupOfPath(groups, subPath);
    if (g) rememberSubTab(patientId, g.id, subPath);                                                  // 5.3: the last sub-tab used in each group, per patient
  }, [groups, patientId, subPath]);

  useLayoutEffect(() => {
    if (patientId) selectPatient(patientId);
  }, [patientId, selectPatient]);
  // ALV-N039 Phase B: counts on destination tabs (Follow-ups, Prescriptions), keyed by this URL's patient
  const { counts, refresh: refreshCount } = useWorkspaceCounts(patientId, hasPermission);
  const countIdBase = useId();
  /** The count for a destination tab, if it has one to show (current, permitted, above zero). */
  const countFor = (tabId: string): { kind: WorkspaceCountKind; count: WorkspaceCount } | undefined => {
    const kind = countKindOfTab(tabId);
    const count = kind ? counts[kind] : undefined;
    return kind && count ? { kind, count } : undefined;
  };

  if (state.kind === "none" || state.patientId !== patientId || state.kind === "loading") {
    return <LoadingState label="Loading patient…" />;
  }
  if (state.kind === "not-found") {
    return (
      <ErrorState
        title="That patient was not found"
        description="The link may be wrong. Search for the patient instead."
        action={<SafeLink to="/patients" className="alv-button alv-button--primary">Find a patient</SafeLink>}
      />
    );
  }
  if (state.kind === "denied") {
    return <ErrorState title="You don't have permission to view this" description="Your role does not hold the permission to view patient records." />;
  }
  if (state.kind === "error") {
    return <ErrorState title="Could not load the patient" action={<Button onClick={reload}>Retry</Button>} />;
  }

  const patient = state.patient;
  const base = `/patients/${patient.id}`;
  const linkTo = (path: string) => (path ? `${base}/${path}` : base);
  const current = groupOfPath(groups, subPath);

  return (
    <div key={patient.id} className="alv-workspace-page">
      {/* ALV-N039 (U-100): the Tab layout selector shares the heading's row (right-aligned; on its own row, left-aligned, when space is tight), above the
          tabs in both layouts, so switching layouts never moves it. A failed save says so right under it. */}
      <PageHeader
        title="Patient workspace"
        actions={
          <label className="alv-workspace__layout">
            Tab layout{" "}
            <select value={layout} onChange={(e) => void changeLayout(layoutOrDefault(e.target.value))} disabled={savingLayout}>
              {WORKSPACE_TAB_LAYOUTS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </label>
        }
      />
      {layoutError && <p className="alv-fu-error" role="alert">{layoutError}</p>}
      <MergeHistoryBanner patientId={patient.id} />
      {/* ALV-N027 (D-07, brief 5.2-5.4): the top row is the layout's groups (or every tab, in "All tabs"); the second row is the current group's sub-tabs.
          Each tab keeps its own address, so links, bookmarks and a refresh land on the same sub-tab. */}
      <div className="alv-workspace__tabbar">
        <nav aria-label="Patient workspace sections">
          <div className="alv-workspace__tabs alv-tabs" role="tablist" aria-label="Patient workspace sections">
            {groups.map((g) => {
              const selected = g === current;
              const counted = g.tabs.length === 1 ? countFor(g.tabs[0].id) : undefined;   // a single-tab group IS its destination; groups never carry totals
              const descId = `${countIdBase}-g-${g.id}`;
              return (
                <Link key={g.id} role="tab" aria-selected={selected} aria-current={selected ? "page" : undefined} title={g.hint}
                  aria-describedby={counted ? descId : undefined}
                  className={`alv-tab alv-workspace__tab${selected ? " alv-workspace__tab--active" : ""}`}
                  to={linkTo(firstOrRememberedPath(patient.id, g))}>
                  {g.label}
                  {counted && <TabCount id={descId} kind={counted.kind} count={counted.count} />}
                </Link>
              );
            })}
          </div>
          {current && current.tabs.length > 1 && (
            <div className="alv-workspace__subtabs alv-tabs" role="tablist" aria-label={`${current.label} sections`}>
              {current.tabs.map((t) => {
                const selected = t.path === subPath;
                const counted = countFor(t.id);
                const descId = `${countIdBase}-t-${t.id}`;
                return (
                  <Link key={t.id} role="tab" aria-selected={selected} aria-current={selected ? "page" : undefined} aria-describedby={counted ? descId : undefined}
                    className={`alv-tab alv-workspace__tab${selected ? " alv-workspace__tab--active" : ""}`} to={linkTo(t.path)}>
                    {t.label}
                    {counted && <TabCount id={descId} kind={counted.kind} count={counted.count} />}
                  </Link>
                );
              })}
            </div>
          )}
        </nav>
      </div>
      <WorkspaceCountRefreshContext.Provider value={refreshCount}>
        <Outlet context={{ patient, reload } satisfies WorkspaceOutlet} />
      </WorkspaceCountRefreshContext.Provider>
    </div>
  );
}

/** ALV-N039 Phase B: the count pill after a tab label. The pill is hidden from assistive technology; the tab's description (the hidden span) carries the count,
 * so the tab's accessible name stays exactly its label. */
function TabCount({ id, kind, count }: { id: string; kind: WorkspaceCountKind; count: WorkspaceCount }) {
  return (
    <>
      <span className="alv-tab-count" aria-hidden="true">{countPillText(count)}</span>
      <span id={id} hidden>{countDescription(kind, count)}</span>
    </>
  );
}

export function PatientDetailsTab() {
  const { patient, reload } = useOutletContext<WorkspaceOutlet>();
  const { hasPermission } = useAuth();
  const canExport = !patient.mergedAtUtc && (hasPermission("ExportPatientData") || hasPermission("ExportPatientReadableRecord"));
  return (
    <>
      {/* ALV-N027 F6 (row 12): Details is read-only; editing is its own page (details/edit) */}
      <PatientDetailsView patient={patient} onChanged={reload} />
      {/* ALV-N027 (U-034): the patient's file and exports sit with the patient's details, not above every tab; permissions unchanged */}
      {canExport && (
        <section className="alv-workspace__exports" aria-labelledby="alv-exports-title">
          <h2 id="alv-exports-title" className="alv-workspace__section-title">Patient file and exports</h2>
          {hasPermission("ExportPatientData") && <ExportPatientButton patientId={patient.id} />}
          {hasPermission("ExportPatientReadableRecord") && <DownloadReadableRecordButton patientId={patient.id} />}
        </section>
      )}
    </>
  );
}

export function PatientHouseholdTab() {
  const { patient, reload } = useOutletContext<WorkspaceOutlet>();
  return <HouseholdGuarantorPanel patient={patient} onChanged={reload} />;
}

export function PatientFormsTab() {
  const { patient } = useOutletContext<WorkspaceOutlet>();
  return <PatientFormsPanel patient={patient} />;
}

export function PatientDocumentsTab() {
  const { patient } = useOutletContext<WorkspaceOutlet>();
  const { hasPermission } = useAuth();
  return <DocumentsPanel patient={patient} canImport={hasPermission("ImportDocuments")} canManage={hasPermission("ManageDocuments")} />;
}

export function PatientFormTab() {
  const { patient } = useOutletContext<WorkspaceOutlet>();
  const { formId = "" } = useParams();
  return <PatientFormView key={formId} patient={patient} formId={formId} />;
}

export function PatientClinicalTab() {
  const { patient } = useOutletContext<WorkspaceOutlet>();
  const { hasPermission } = useAuth();
  return (
    <>
      {/* ALV-N027 (U-034): the clinical record copy (PDF) sits with the clinical notes; permission unchanged */}
      {!patient.mergedAtUtc && hasPermission("ExportPatientReadableRecord") && <div className="alv-fu-actions"><ClinicalRecordCopyButton patientId={patient.id} /></div>}
      <PatientClinicalPanel patient={patient} />
    </>
  );
}

export function PatientSafetyTab() {
  const { patient } = useOutletContext<WorkspaceOutlet>();
  return <SafetyPanel patient={patient} />;
}

export function PatientOdontogramTab() {
  const { patient } = useOutletContext<WorkspaceOutlet>();
  const { hasPermission } = useAuth();
  return <OdontogramPanel patient={patient} canWrite={hasPermission("ManageClinicalNotes")} canManageConditions={hasPermission("ManageClinicalTemplates")} />;
}

export function PatientPerioTab() {
  const { patient } = useOutletContext<WorkspaceOutlet>();
  const { hasPermission } = useAuth();
  return <PerioPanel patient={patient} canWrite={hasPermission("ManageClinicalNotes")} />;
}

export function PatientDiagnosesTab() {
  const { patient } = useOutletContext<WorkspaceOutlet>();
  const { hasPermission } = useAuth();
  return <DiagnosesPanel patient={patient} canWrite={hasPermission("ManageClinicalNotes")} />;
}

export function PatientPrescriptionsTab() {
  const { patient } = useOutletContext<WorkspaceOutlet>();
  const { hasPermission } = useAuth();
  return <PrescriptionsListPage patient={patient} canPrescribe={hasPermission("ManagePrescriptions")} />;
}

/** STORY-009: the patient's follow-up tasks. Anyone who may view them sees the list; people who may manage them can also create, edit, complete and cancel. */
export function PatientFollowUpsTab() {
  const { patient } = useOutletContext<WorkspaceOutlet>();
  const { hasPermission } = useAuth();
  return <FollowUpsPanel patientId={patient.id} canManage={hasPermission("ManageFollowUps")} />;
}

/** ALV-009-C02: the patient's referrals and lab cases. Anyone who may view them reads the list and the timeline; people who may manage them can also start a case. */
export function PatientExternalCasesTab() {
  const { patient } = useOutletContext<WorkspaceOutlet>();
  const { hasPermission } = useAuth();
  return <PatientExternalCasesPanel patientId={patient.id} canManage={hasPermission("ManageExternalCases")} />;
}

/**
 * ALV-N042: the composer routes (`prescriptions/new`, `prescriptions/drafts/:draftId`). They sit inside the ViewPrescriptions guard; a person without ManagePrescriptions (effective permission, never the role name)
 * is sent to the list (replace) before the composer mounts, so no draft is ever requested for them.
 */
export function PatientPrescriptionComposerTab() {
  const { patient } = useOutletContext<WorkspaceOutlet>();
  const { hasPermission } = useAuth();
  if (!hasPermission("ManagePrescriptions")) return <Navigate to={`/patients/${patient.id}/prescriptions`} replace />;
  return <PrescriptionComposerPage patientId={patient.id} />;
}

/** ALV-N042: the retired "Write a prescription" tab's URL replaces itself with the prescriptions list. */
export function LegacyPrescriptionComposerRedirect() {
  const { patient } = useOutletContext<WorkspaceOutlet>();
  return <Navigate to={`/patients/${patient.id}/prescriptions`} replace />;
}

export function PatientTreatmentPlanTab() {
  const { patient } = useOutletContext<WorkspaceOutlet>();
  const { hasPermission } = useAuth();
  return <TreatmentPlansPanel patient={patient} canWrite={hasPermission("ManageTreatmentPlans")} />;
}

export function PatientBillingTab() {
  const { patient } = useOutletContext<WorkspaceOutlet>();
  const { hasPermission } = useAuth();
  return <BillingPanel patient={patient} canWrite={hasPermission("ManageBilling")} canCollect={hasPermission("CollectPayments")} canViewClinical={hasPermission("ViewClinicalDocumentation")} />;
}

export function PatientEncounterTab() {
  const { patient } = useOutletContext<WorkspaceOutlet>();
  const { encounterId = "" } = useParams();
  return <EncounterView key={encounterId} patient={patient} encounterId={encounterId} />;
}

export function PatientHistoryTab() {
  const { patient } = useOutletContext<WorkspaceOutlet>();
  return <PatientHistoryPanel patient={patient} />;
}
