import { useState } from "react";
import { createBrowserRouter, createRoutesFromElements, Outlet, Route, RouterProvider, useLocation } from "react-router-dom";
import { AppShell } from "./app/AppShell";
import { NavigationGuard } from "./app/NavigationGuard";
import { StartupGate } from "./app/StartupGate";
import { RequireAnyPermission, RequireAuth, RequirePermission } from "./app/RouteGuards";
import { DashboardPage } from "./pages/DashboardPage";
import { ShowcasePage } from "./pages/ShowcasePage";
import { SystemStatusPage } from "./pages/SystemStatusPage";
import { MyProfilePage } from "./pages/MyProfilePage";
import { LoginPage } from "./pages/LoginPage";
import { MfaChallengePage } from "./pages/MfaChallengePage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { SetupPage } from "./pages/SetupPage";
import { RecoveryPage } from "./pages/RecoveryPage";
import { ChangePasswordPage } from "./pages/ChangePasswordPage";
import { LoginLayout } from "./pages/login/LoginLayout";
import { AdminUsersPage } from "./pages/AdminUsersPage";
import { AdminUserDetailPage } from "./pages/AdminUserDetailPage";
import { MfaSettingsPage } from "./pages/MfaSettingsPage";
import { MfaRecoveryVerifyPage } from "./pages/MfaRecoveryVerifyPage";
import { PermissionMatrixPage } from "./pages/PermissionMatrixPage";
import { AuditLogPage } from "./pages/AuditLogPage";
import { ConfigurationHubPage } from "./pages/ConfigurationHubPage";
import { PracticeSetupWizardPage } from "./pages/setup/PracticeSetupWizardPage";
import { BackupRecoveryPage } from "./pages/BackupRecoveryPage";
import { RestoreWizardPage } from "./pages/backup/RestoreWizardPage";
import { DocumentSettingsPage } from "./pages/documents/DocumentSettingsPage";
import { DocumentStoragePage } from "./pages/documents/DocumentStoragePage";
import { ProcedureCatalogPage } from "./pages/ProcedureCatalogPage";
import { PatientRegistrationPage } from "./pages/PatientRegistrationPage";
import { PatientRegistrationSettingsPage } from "./pages/PatientRegistrationSettingsPage";
import { PatientSearchPage } from "./pages/PatientSearchPage";
import { DemographicReviewPage } from "./pages/DemographicReviewPage";
import { PatientClinicalTab, PatientDetailsTab, PatientDetailsEditTab, PatientSafetyTab, PatientOdontogramTab, PatientPerioTab, PatientDiagnosesTab, PatientPrescriptionsTab, PatientPrescriptionComposerTab, LegacyPrescriptionComposerRedirect, PatientFollowUpsTab, PatientExternalCasesTab, PatientTreatmentPlanTab, PatientBillingTab, PatientEncounterTab, PatientDocumentsTab, PatientFormTab, PatientFormsTab, PatientHistoryTab, PatientHouseholdTab, PatientWorkspacePage } from "./pages/PatientWorkspacePage";
import { PatientAppointmentsTab } from "./pages/appointments/PatientAppointmentsTab";
import { FormTemplatesPage } from "./pages/forms/FormTemplatesPage";
import { TemplateEditorPage } from "./pages/forms/TemplateEditorPage";
import { LegacyPatientTemplatesRedirect, PracticeTemplatesPage } from "./pages/clinical/notes/PracticeTemplatesPage";
import { SchedulePage } from "./pages/scheduling/SchedulePage";
import { ConfirmationListPage } from "./pages/scheduling/ConfirmationListPage";
import { CalendarPage } from "./pages/calendar/CalendarPage";
import { FlowBoardPage } from "./pages/flow/FlowBoardPage";
import { NotificationsPage } from "./pages/notifications/NotificationsPage";
import { MyFollowUpsPage } from "./pages/followups/MyFollowUpsPage";
import { WorkQueuePage } from "./pages/followups/WorkQueuePage";
import { RecallSettingsPage } from "./pages/followups/RecallSettingsPage";
import { BillingSettingsPage } from "./pages/billing/BillingSettingsPage";
import { ExternalCasesPage } from "./pages/externalcases/ExternalCasesPage";
import { ExternalCaseDetailPage } from "./pages/externalcases/ExternalCaseDetailPage";
import { ExternalPartiesPage } from "./pages/externalcases/ExternalPartiesPage";
import { PatientMergePage } from "./pages/patientmerge/PatientMergePage";
import { PatientImportPage } from "./pages/portability/PatientImportPage";
import { ExportCenterPage } from "./pages/exports/ExportCenterPage";
import { ImportBatchPage } from "./pages/imports/ImportBatchPage";
import { ImportBatchesPage } from "./pages/imports/ImportBatchesPage";
import { ReportsHubPage } from "./pages/reports/ReportsHubPage";
import { MessagesPage, MessageDetailPage } from "./pages/notifications/MessagesPage";
import { AdminNotificationsPage } from "./pages/notifications/AdminNotificationsPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { NotificationProvider } from "./components/Notification";
import { AuthProvider } from "./contexts/AuthContext";
import { UnsavedChangesProvider } from "./contexts/UnsavedChangesContext";
import { DisconnectedBanner } from "./components/DisconnectedBanner";
import { useConnectionStatus } from "./hooks/useConnectionStatus";
import { ConnectionStatusContext } from "./contexts/connectionStatusContext";
import { applyStoredTheme } from "./app/useAppTheme";

const SIGN_IN_PATHS = ["/login", "/mfa-challenge", "/reset-password", "/setup", "/change-password", "/recovery", "/enroll-mfa", "/verify-mfa-recovery"];

/**
 * ALV-N009: rendered above every route (auth pages included, not just the signed-in shell) -
 * "can't reach the server" is a connectivity fact independent of whether the caller happens to
 * be signed in yet, and the caller needs to see it on the login screen just as much as anywhere
 * else (a failed permissions check during a genuine outage should never look like a plain
 * "session expired" with no further explanation).
 *
 * ALV-N003 R02: also hosts the NavigationGuard. Blocking a route transition needs a data router
 * (`useBlocker`), which is why the app now uses createBrowserRouter/RouterProvider rather than
 * <BrowserRouter>; every route below is otherwise unchanged.
 */
function RootLayout() {
  const connectionStatus = useConnectionStatus();
  const { pathname } = useLocation();
  // ALV-N020 (F-156): the saved theme applies before any page renders, the sign-in page included (the shell keeps its own toggle).
  useState(applyStoredTheme);
  return (
    <ConnectionStatusContext.Provider value={connectionStatus}>
      {connectionStatus === "disconnected" && <DisconnectedBanner variant={SIGN_IN_PATHS.includes(pathname) ? "sign-in" : "app"} />}
      <NavigationGuard />
      {/* ALV-N030 (16.2a): the server's mode first - not installed, upgrade waiting, or first-run setup - before any sign-in */}
      <StartupGate>
        <Outlet />
      </StartupGate>
    </ConnectionStatusContext.Provider>
  );
}

function createAppRouter() {
  return createBrowserRouter(
    createRoutesFromElements(
      <Route element={<RootLayout />}>
        {/* Unauthenticated auth flows render outside the app shell - there's no signed-in
            identity yet for the shell's nav/patient-context regions to reflect. */}
        {/* ALV-N020-C01: the three sign-in pages share the DentalKeep sign-in layout (background, logo, footer notice). */}
        <Route path="/login" element={<LoginLayout><LoginPage /></LoginLayout>} />
        <Route path="/mfa-challenge" element={<LoginLayout><MfaChallengePage /></LoginLayout>} />
        <Route path="/reset-password" element={<LoginLayout><ResetPasswordPage /></LoginLayout>} />
        {/* ALV-N030: first-run setup (anonymous) and the forced or voluntary password change (signed in, outside the shell) */}
        <Route path="/setup" element={<LoginLayout><SetupPage /></LoginLayout>} />
        {/* ALV-N030-C01 (brief 18.6): Deployment Administrator recovery with a console token (anonymous; linked from nowhere) */}
        <Route path="/recovery" element={<LoginLayout><RecoveryPage /></LoginLayout>} />
        <Route path="/change-password" element={<LoginLayout><ChangePasswordPage /></LoginLayout>} />
        {/* ALV-N030-C02 (brief 19.5 item 5): the required MFA enrolment, outside the shell like the forced password change (no shell requests while gated) */}
        <Route path="/enroll-mfa" element={<LoginLayout><MfaSettingsPage standalone /></LoginLayout>} />
        {/* ALV-N033 (brief 7): the employee enters the administrator's recovery code, outside the shell, then goes on to /enroll-mfa */}
        <Route path="/verify-mfa-recovery" element={<LoginLayout><MfaRecoveryVerifyPage /></LoginLayout>} />

        {/* ALV-N009: every route behind the shell requires a real session - RequireAuth denies
            (redirecting to /login) before AppShell or any child route even mounts, so a
            direct/deep-link URL can never flash protected content or start a protected data
            fetch first. Permission-specific routes additionally require RequirePermission;
            the server remains the actual authority for both checks (see RouteGuards.tsx). */}
        <Route
          element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          }
        >
          <Route path="/" element={<DashboardPage />} />
          {import.meta.env.DEV && <Route path="/showcase" element={<ShowcasePage />} />}{/* ALV-N021 A2 (F-064): a developer page, never in a production build */}
          <Route path="/system-status" element={<SystemStatusPage />} />
          <Route
            path="/admin/users"
            element={
              <RequireAnyPermission permissions={["ManageUsers", "ManageAccountStatus", "RevokeSessions"]} shown="ManageUsers">
                <AdminUsersPage />
              </RequireAnyPermission>
            }
          />
          <Route
            path="/admin/users/:userId"
            element={
              <RequireAnyPermission permissions={["ManageUsers", "ManageAccountStatus", "RevokeSessions"]} shown="ManageUsers">
                <AdminUserDetailPage />
              </RequireAnyPermission>
            }
          />
          <Route
            path="/admin/permissions"
            element={
              <RequirePermission permission="ViewPermissionMatrix">
                <PermissionMatrixPage />
              </RequirePermission>
            }
          />
          <Route
            path="/admin/audit-log"
            element={
              <RequirePermission permission="ViewAuditLog">
                <AuditLogPage />
              </RequirePermission>
            }
          />
          <Route
            path="/admin/configuration"
            element={
              <RequirePermission permission="ManagePracticeConfiguration">
                <ConfigurationHubPage />
              </RequirePermission>
            }
          />
          <Route
            path="/setup-wizard"
            element={
              <RequirePermission permission="ManagePracticeConfiguration">
                <PracticeSetupWizardPage />
              </RequirePermission>
            }
          />
          <Route
            path="/admin/patient-registration"
            element={
              <RequirePermission permission="ManagePracticeConfiguration">
                <PatientRegistrationSettingsPage />
              </RequirePermission>
            }
          />
          <Route
            path="/admin/form-templates"
            element={
              <RequirePermission permission="ManageFormTemplates">
                <FormTemplatesPage />
              </RequirePermission>
            }
          />
          {/* ALV-N027 S3-11 (A4 R03 F6, row 60): the template editor on its own page, under the list's guard exactly */}
          <Route
            path="/admin/form-templates/new"
            element={
              <RequirePermission permission="ManageFormTemplates">
                <TemplateEditorPage />
              </RequirePermission>
            }
          />
          <Route
            path="/admin/form-templates/:templateId"
            element={
              <RequirePermission permission="ManageFormTemplates">
                <TemplateEditorPage />
              </RequirePermission>
            }
          />
          <Route
            path="/admin/documents"
            element={
              <RequirePermission permission="ManageDocumentSettings">
                <DocumentSettingsPage />
              </RequirePermission>
            }
          />
          <Route
            path="/admin/document-storage"
            element={
              <RequirePermission permission="ManageDocumentStorage">
                <DocumentStoragePage />
              </RequirePermission>
            }
          />
          <Route
            path="/admin/backup"
            element={
              <RequirePermission permission="ViewBackupStatus">
                <BackupRecoveryPage />
              </RequirePermission>
            }
          />
          {/* ALV-N027 S3-11 (A4 R03 F6, row 82): the restore wizard on its own page; the backup page's guard and ManageBackups, which every restore action needs */}
          <Route
            path="/admin/backup/restore"
            element={
              <RequirePermission permission="ViewBackupStatus">
                <RequirePermission permission="ManageBackups">
                  <RestoreWizardPage />
                </RequirePermission>
              </RequirePermission>
            }
          />
          <Route
            path="/procedures"
            element={
              <RequirePermission permission="ViewBilling">
                <ProcedureCatalogPage />
              </RequirePermission>
            }
          />
          <Route
            path="/calendar"
            element={
              <RequirePermission permission="ViewSchedule">
                <CalendarPage />
              </RequirePermission>
            }
          />
          <Route
            path="/flow"
            element={
              <RequirePermission permission="ViewSchedule">
                <FlowBoardPage />
              </RequirePermission>
            }
          />
          <Route
            path="/schedule"
            element={
              <RequirePermission permission="ViewSchedule">
                <SchedulePage />
              </RequirePermission>
            }
          />
          {/* ALV-N031: the appointments to confirm in a saved date range, opened from a confirmation reminder or summary */}
          <Route
            path="/schedule/confirmations"
            element={
              <RequirePermission permission="ViewSchedule">
                <ConfirmationListPage />
              </RequirePermission>
            }
          />
          <Route
            path="/patients/register"
            element={
              <RequirePermission permission="RegisterPatients">
                <PatientRegistrationPage />
              </RequirePermission>
            }
          />
          <Route
            path="/patients/demographic-review"
            element={
              <RequirePermission permission="EditPatients">
                <DemographicReviewPage />
              </RequirePermission>
            }
          />
          <Route
            path="/patients"
            element={
              <RequirePermission permission="ViewPatientRecords">
                <PatientSearchPage />
              </RequirePermission>
            }
          />
          <Route
            path="/patients/:patientId"
            element={
              <RequirePermission permission="ViewPatientRecords">
                <PatientWorkspacePage />
              </RequirePermission>
            }
          >
            <Route index element={<PatientDetailsTab />} />
            {/* ALV-N027 S3-11 (A4 R03 F6, row 12): editing the details is its own page; EditPatients inside the workspace's ViewPatientRecords guard */}
            <Route path="details/edit" element={<RequirePermission permission="EditPatients"><PatientDetailsEditTab /></RequirePermission>} />
            <Route path="household" element={<PatientHouseholdTab />} />
            <Route path="history" element={<PatientHistoryTab />} />
            <Route path="forms" element={<RequirePermission permission="ViewSignedForms"><PatientFormsTab /></RequirePermission>} />
            <Route path="forms/:formId" element={<RequirePermission permission="ViewSignedForms"><PatientFormTab /></RequirePermission>} />
            <Route path="documents" element={<RequirePermission permission="ViewDocuments"><PatientDocumentsTab /></RequirePermission>} />
            <Route path="clinical" element={<RequirePermission permission="ViewClinicalDocumentation"><PatientClinicalTab /></RequirePermission>} />
            <Route path="safety" element={<RequirePermission permission="ViewClinicalDocumentation"><PatientSafetyTab /></RequirePermission>} />
            <Route path="odontogram" element={<RequirePermission permission="ViewClinicalDocumentation"><PatientOdontogramTab /></RequirePermission>} />
            <Route path="periodontal" element={<RequirePermission permission="ViewClinicalDocumentation"><PatientPerioTab /></RequirePermission>} />
            <Route path="diagnoses" element={<RequirePermission permission="ViewClinicalDocumentation"><PatientDiagnosesTab /></RequirePermission>} />
            <Route path="prescriptions" element={<RequirePermission permission="ViewPrescriptions"><PatientPrescriptionsTab /></RequirePermission>} />
            {/* ALV-N042: one prescriptions page; the composer has its own URLs (writers only); the old composer URL replaces itself with the list */}
            <Route path="prescriptions/new" element={<RequirePermission permission="ViewPrescriptions"><PatientPrescriptionComposerTab /></RequirePermission>} />
            <Route path="prescriptions/drafts/:draftId" element={<RequirePermission permission="ViewPrescriptions"><PatientPrescriptionComposerTab /></RequirePermission>} />
            <Route path="prescription-composer" element={<RequirePermission permission="ViewPrescriptions"><LegacyPrescriptionComposerRedirect /></RequirePermission>} />
            <Route path="appointments" element={<RequirePermission permission="ViewSchedule"><PatientAppointmentsTab /></RequirePermission>} />{/* ALV-N027 (F-083) */}
            <Route path="follow-ups" element={<RequirePermission permission="ViewFollowUps"><PatientFollowUpsTab /></RequirePermission>} />
            <Route path="external-cases" element={<RequirePermission permission="ViewExternalCases"><PatientExternalCasesTab /></RequirePermission>} />
            <Route path="treatment-plan" element={<RequirePermission permission="ViewClinicalDocumentation"><PatientTreatmentPlanTab /></RequirePermission>} />
            <Route path="billing/*" element={<RequirePermission permission="ViewBilling"><PatientBillingTab /></RequirePermission>} />
            <Route path="clinical/templates" element={<LegacyPatientTemplatesRedirect />} />{/* ALV-N022 A3 (Q-5j): the old patient URL redirects to the practice page */}
            <Route path="clinical/:encounterId" element={<RequirePermission permission="ViewClinicalDocumentation"><PatientEncounterTab /></RequirePermission>} />
          </Route>
          <Route path="/follow-ups" element={<RequirePermission permission="ViewFollowUps"><MyFollowUpsPage /></RequirePermission>} />
          <Route path="/work-queue" element={<RequirePermission permission="ViewFollowUps"><WorkQueuePage /></RequirePermission>} />
          <Route path="/admin/recall" element={<RequirePermission permission="ManageRecallSettings"><RecallSettingsPage /></RequirePermission>} />
          {/* ALV-N027 slice 4 (N27-S4-02, F-193): payment methods are a practice setting; ManageBilling is the permission that edits them */}
          <Route path="/admin/billing-settings" element={<RequirePermission permission="ManageBilling"><BillingSettingsPage /></RequirePermission>} />
          <Route path="/clinical/templates" element={<RequirePermission permission="ViewClinicalDocumentation"><PracticeTemplatesPage /></RequirePermission>} />
          <Route path="/external-cases" element={<RequirePermission permission="ViewExternalCases"><ExternalCasesPage /></RequirePermission>} />
          <Route path="/external-cases/:route/:id" element={<RequirePermission permission="ViewExternalCases"><ExternalCaseDetailPage /></RequirePermission>} />
          <Route path="/admin/patient-merge" element={<RequirePermission permission="MergePatients"><PatientMergePage /></RequirePermission>} />
          <Route path="/admin/patient-import" element={<RequirePermission permission="ImportPatientData"><PatientImportPage /></RequirePermission>} />
          <Route
            path="/admin/exports"
            element={
              <RequireAnyPermission permissions={["ExportPatientData", "ExportAllPatientData", "ExportPatientReadableRecord"]} shown="ExportPatientData">
                <ExportCenterPage />
              </RequireAnyPermission>
            }
          />
          <Route
            path="/reports/:reportId?"
            element={
              <RequireAnyPermission permissions={["ViewOperationalReports", "ViewFinancialReports", "ViewClinicalReports", "ViewMeasurementReports"]} shown="ViewOperationalReports">
                <ReportsHubPage />
              </RequireAnyPermission>
            }
          />
          <Route path="/admin/data-import" element={<RequirePermission permission="BulkImportData"><ImportBatchesPage /></RequirePermission>} />
          <Route path="/admin/data-import/:batchId" element={<RequirePermission permission="BulkImportData"><ImportBatchPage /></RequirePermission>} />
          <Route path="/admin/external-parties" element={<RequirePermission permission="ManageExternalParties"><ExternalPartiesPage /></RequirePermission>} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/messages" element={<MessagesPage />} />
          <Route path="/messages/:id" element={<MessageDetailPage />} />
          <Route path="/admin/notifications" element={<RequirePermission permission="ViewNotificationAuditHistory"><AdminNotificationsPage /></RequirePermission>} />
          <Route path="/settings/mfa" element={<MfaSettingsPage />} />
          <Route path="/my-profile" element={<MyProfilePage />} />{/* ALV-N035: the signed-in person's own staff profile, read-only */}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    )
  );
}

export function App() {
  // Created once per mount (not at module load) so it reads the location the app actually starts at.
  const [router] = useState(createAppRouter);

  return (
    <NotificationProvider>
      <AuthProvider>
        <UnsavedChangesProvider>
          <RouterProvider router={router} />
        </UnsavedChangesProvider>
      </AuthProvider>
    </NotificationProvider>
  );
}
