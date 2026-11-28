import { patientWorkspaceTabs } from "./patientWorkspaceTabs";
import type { PatientWorkspaceTab } from "./patientWorkspaceTabs";

/**
 * ALV-N027 (brief 5.2-5.4, frozen; ask the owner before rejecting). Layouts are DATA: one tab list with its permissions (patientWorkspaceTabs) plus, per layout, a
 * group-and-order table. A layout only arranges tabs the permission filter already allows - it can never show a tab the filter removed. A future layout is a new
 * table here and a new allowed value on the server; no new screen or rule.
 */
export type WorkspaceTabLayout = "Grouped" | "AllTabs";
export const WORKSPACE_TAB_LAYOUTS: { id: WorkspaceTabLayout; label: string }[] = [
  { id: "Grouped", label: "Grouped" },
  { id: "AllTabs", label: "All tabs" },
];

export interface WorkspaceGroupDefinition { id: string; label: string; hint?: string; tabIds: string[] }

/** Section 5.2: the grouped layout, in order. Billing's own sub-tabs come with slice 4. */
const GROUPED: WorkspaceGroupDefinition[] = [
  { id: "patient", label: "Patient", tabIds: ["details", "household", "history"] },
  { id: "visits", label: "Visits & Orders", hint: "Appointments, follow-ups, referrals & labs", tabIds: ["appointments", "follow-ups", "external-cases"] },
  { id: "clinical", label: "Clinical", tabIds: ["safety", "clinical", "diagnoses", "treatment-plan"] },
  { id: "tooth-chart", label: "Tooth chart", tabIds: ["odontogram", "perio"] },
  { id: "prescriptions", label: "Prescriptions", hint: "Prescriptions", tabIds: ["prescriptions", "prescription-composer"] },
  { id: "documents", label: "Documents & forms", tabIds: ["documents", "forms"] },
  { id: "billing", label: "Billing", tabIds: ["billing"] },
];

/** "All tabs": every visible tab at top level, in the 5.2 order. */
const ALL_TABS: WorkspaceGroupDefinition[] = GROUPED.flatMap((g) => g.tabIds.map((id) => {
  const tab = patientWorkspaceTabs.find((t) => t.id === id)!;
  return { id: `tab-${id}`, label: tab.label, tabIds: [id] };
}));

const TABLES: Record<WorkspaceTabLayout, WorkspaceGroupDefinition[]> = { Grouped: GROUPED, AllTabs: ALL_TABS };

/** An unknown or missing value (an older server) means Grouped. */
export const layoutOrDefault = (value: string | null | undefined): WorkspaceTabLayout => (value === "AllTabs" ? "AllTabs" : "Grouped");

/** The tabs the permission filter allows - the only tabs any layout may arrange. */
export const visibleWorkspaceTabs = (hasPermission: (p: string) => boolean): PatientWorkspaceTab[] =>
  patientWorkspaceTabs.filter((t) => !t.requiredPermission || hasPermission(t.requiredPermission));

export interface WorkspaceGroup { id: string; label: string; hint?: string; tabs: PatientWorkspaceTab[] }

/** The layout's groups with only the visible tabs in them; a group with nothing visible is not shown. */
export function arrangeWorkspace(layout: WorkspaceTabLayout, visible: PatientWorkspaceTab[]): WorkspaceGroup[] {
  const byId = new Map(visible.map((t) => [t.id, t]));
  return TABLES[layout]
    .map((g) => ({ id: g.id, label: g.label, hint: g.hint, tabs: g.tabIds.map((id) => byId.get(id)).filter((t): t is PatientWorkspaceTab => t !== undefined) }))
    .filter((g) => g.tabs.length > 0);
}

/** The group holding the tab at this sub-path ("" is Details). */
export const groupOfPath = (groups: WorkspaceGroup[], subPath: string) => groups.find((g) => g.tabs.some((t) => t.path === subPath));

// Sub-tab memory (5.3): the last sub-tab used in each group, per patient, for this browser session only. A convenience: any failure falls back to the first sub-tab.
const memoryKey = (patientId: string, groupId: string) => `alveara-workspace-subtab:${patientId}:${groupId}`;
export function rememberSubTab(patientId: string, groupId: string, path: string): void {
  try { sessionStorage.setItem(memoryKey(patientId, groupId), path); } catch (err) { console.warn("Remembering the workspace sub-tab failed", err); }
}
export function firstOrRememberedPath(patientId: string, group: WorkspaceGroup): string {
  try {
    const saved = sessionStorage.getItem(memoryKey(patientId, group.id));
    if (saved !== null && group.tabs.some((t) => t.path === saved)) return saved;
  } catch (err) {
    console.warn("Reading the remembered workspace sub-tab failed", err);
  }
  return group.tabs[0].path;
}
