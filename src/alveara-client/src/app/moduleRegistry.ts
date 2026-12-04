/**
 * Module registry for the shell's navigation.
 *
 * ALV-N009: nav entries are filtered by `requiredPermission` (AppShell, via
 * useAuth().hasPermission()) - an entry with no `requiredPermission` is visible to every signed-in
 * user; hiding a nav link is a UX courtesy only, never the access-control decision itself, which
 * the server always re-checks via [RequirePermission] regardless of what the client shows or
 * hides (see RouteGuards.tsx's RequirePermission, which also re-derives this same check at the
 * route level so a caller can't reach a page by typing its URL even if the link is hidden).
 */
export interface ModuleDefinition {
  id: string;
  label: string;
  path: string;
  requiredPermission?: string;
  /** ALV-N018: the entry shows for a caller who holds any one of these (used instead of `requiredPermission`). */
  anyPermission?: string[];
  /** ALV-N026 (D-06): the entry shows only for this role (System Status is administrator-only, whatever permissions are granted). */
  requiredRole?: string;
  /** Optional override of when this entry is highlighted (default: the current path starts with `path`). */
  activeWhen?: (pathname: string) => boolean;
  /** ALV-N027 (D-05): the menu group this entry sits in; none for the stand-alone Dashboard and Patients. */
  group?: MenuGroupId;
}

/** ALV-N027 (D-05): the menu groups, in menu order, with their headings (shown in capitals). */
export type MenuGroupId = "patient-records" | "schedule" | "daily-work" | "practice-setup" | "administration" | "my-account";
export const MENU_GROUPS: { id: MenuGroupId; label: string }[] = [
  { id: "patient-records", label: "Patient records" },
  { id: "schedule", label: "Schedule" },
  { id: "daily-work", label: "Daily work" },
  { id: "practice-setup", label: "Practice setup" },
  { id: "administration", label: "Administration" },
  { id: "my-account", label: "My account" },
];

/** ALV-N021 A2 (F-064): the developer Component Showcase - in a development build only; a production build has neither this entry nor the page. */
const SHOWCASE: ModuleDefinition = { id: "showcase", label: "Component Showcase", path: "/showcase" };

/** The navigation for a build: `isDevelopment` decides whether the developer-only entries are in it (pure, so both builds can be tested). */
export function modulesFor(isDevelopment: boolean): ModuleDefinition[] {
  return isDevelopment ? baseRegistry : baseRegistry.filter((m) => m.id !== SHOWCASE.id);
}

/**
 * ALV-N027 (D-05, owner-approved 2026-11-27; ask the owner before rejecting): the frozen side menu, in this order. Dashboard and Patients stand alone above
 * the groups; every other entry belongs to one group. Every entry keeps its existing permission rule; a group with no visible entry is not shown. This list
 * is the source for the table-driven per-role menu test. "Billing settings" (F-193) joined PRACTICE SETUP with its page in slice 4.
 */
const baseRegistry: ModuleDefinition[] = [
  { id: "dashboard", label: "Dashboard", path: "/" },
  { id: "patients", label: "Patients", path: "/patients", requiredPermission: "ViewPatientRecords", activeWhen: (p) => p.startsWith("/patients") && p !== "/patients/register" },

  { id: "register-patient", group: "patient-records", label: "Register patient", path: "/patients/register", requiredPermission: "RegisterPatients" },
  { id: "patient-merge", group: "patient-records", label: "Duplicate patients", path: "/admin/patient-merge", requiredPermission: "MergePatients" },
  { id: "patient-import", group: "patient-records", label: "Import a patient", path: "/admin/patient-import", requiredPermission: "ImportPatientData" },
  { id: "patient-exports", group: "patient-records", label: "Export patient data", path: "/admin/exports", anyPermission: ["ExportPatientData", "ExportAllPatientData", "ExportPatientReadableRecord"] },

  { id: "calendar", group: "schedule", label: "Calendar", path: "/calendar", requiredPermission: "ViewSchedule" },
  { id: "visit-board", group: "schedule", label: "Visit board", path: "/flow", requiredPermission: "ViewSchedule" },
  { id: "schedule", group: "schedule", label: "Schedule", path: "/schedule", requiredPermission: "ViewSchedule" },

  { id: "work-queue", group: "daily-work", label: "Work queue", path: "/work-queue", requiredPermission: "ViewFollowUps" },
  { id: "follow-ups", group: "daily-work", label: "My follow-ups", path: "/follow-ups", requiredPermission: "ViewFollowUps" },
  { id: "external-cases", group: "daily-work", label: "Referrals & labs", path: "/external-cases", requiredPermission: "ViewExternalCases", activeWhen: (p) => p.startsWith("/external-cases") },
  { id: "messages", group: "daily-work", label: "Messages", path: "/messages" },
  { id: "reports", group: "daily-work", label: "Reports", path: "/reports", anyPermission: ["ViewOperationalReports", "ViewFinancialReports", "ViewClinicalReports", "ViewMeasurementReports"], activeWhen: (p) => p.startsWith("/reports") },

  { id: "practice-config", group: "practice-setup", label: "Practice configuration", path: "/admin/configuration", requiredPermission: "ManagePracticeConfiguration" },
  { id: "procedures", group: "practice-setup", label: "Procedures & fees", path: "/procedures", requiredPermission: "ViewBilling" },
  { id: "billing-settings", group: "practice-setup", label: "Billing settings", path: "/admin/billing-settings", requiredPermission: "ManageBilling" },   // ALV-N027 slice 4 (F-193)
  { id: "patient-requirements", group: "practice-setup", label: "Patient registration requirements", path: "/admin/patient-registration", requiredPermission: "ManagePracticeConfiguration" },
  { id: "form-templates", group: "practice-setup", label: "Form templates", path: "/admin/form-templates", requiredPermission: "ManageFormTemplates" },
  { id: "recall-settings", group: "practice-setup", label: "Recall settings", path: "/admin/recall", requiredPermission: "ManageRecallSettings" },
  { id: "external-parties", group: "practice-setup", label: "Outside parties", path: "/admin/external-parties", requiredPermission: "ManageExternalParties" },
  { id: "document-settings", group: "practice-setup", label: "Document settings", path: "/admin/documents", requiredPermission: "ManageDocumentSettings" },

  { id: "admin-users", group: "administration", label: "Security administration", path: "/admin/users", anyPermission: ["ManageUsers", "ManageAccountStatus", "RevokeSessions"] },
  { id: "admin-permissions", group: "administration", label: "Permission matrix", path: "/admin/permissions", requiredPermission: "ViewPermissionMatrix" },
  { id: "audit-log", group: "administration", label: "Audit log", path: "/admin/audit-log", requiredPermission: "ViewAuditLog" },
  { id: "notification-history", group: "administration", label: "Notification history", path: "/admin/notifications", requiredPermission: "ViewNotificationAuditHistory" },
  { id: "data-import", group: "administration", label: "Data import", path: "/admin/data-import", requiredPermission: "BulkImportData" },
  { id: "document-storage", group: "administration", label: "Document storage", path: "/admin/document-storage", requiredPermission: "ManageDocumentStorage" },
  { id: "backup-recovery", group: "administration", label: "Backup & recovery", path: "/admin/backup", requiredPermission: "ViewBackupStatus" },
  { id: "system-status", group: "administration", label: "System status", path: "/system-status", requiredRole: "Admin" },
  { ...SHOWCASE, group: "administration" },

  { id: "mfa-settings", group: "my-account", label: "Multi-factor authentication", path: "/settings/mfa" },
];

export const moduleRegistry: ModuleDefinition[] = modulesFor(import.meta.env.DEV);
