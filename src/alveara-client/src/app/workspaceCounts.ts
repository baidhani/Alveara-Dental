import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { listForPatient } from "../services/followUpsApi";
import { listDrafts } from "../services/prescriptionWorkflowApi";

/**
 * ALV-N039 Phase B (brief R03, count rules from R02 section 2): the counts shown on workspace destination tabs. Existing endpoints only, no polling.
 * - Follow-ups: open tasks for the patient (`?status=open`; Completed and Cancelled are excluded by the server). The server lists at most 200 and reports `more`
 *   beyond that, so the count is exact unless `more` is set, when the pill reads "200+".
 * - Prescriptions: the patient's open drafts (the list's default excludes Finalized and Discarded). Requested only with effective ViewPrescriptions AND
 *   ManagePrescriptions, so a view-only account makes no draft request.
 * A count exists only once its own request succeeded for the patient on screen: nothing while loading, after a failure, at zero or without access. A patient
 * switch drops every count at once (they are stored with their patient id) and aborts the old requests; a late answer is ignored by its generation number.
 *
 * Failure modes handled: a failed or aborted request (no count, a warning in the console; the tab's own panel reports the failure); a late answer after a
 * switch or a newer refresh (ignored). Not handled: changes made by other users (seen at the next patient open or refresh; no polling, by decision).
 */
export type WorkspaceCountKind = "follow-ups" | "prescriptions";
export interface WorkspaceCount { value: number; more: boolean }
type Counts = Partial<Record<WorkspaceCountKind, WorkspaceCount>>;

const KINDS: WorkspaceCountKind[] = ["follow-ups", "prescriptions"];

/** Which counts this account may see (effective permissions, never a role name). */
export function permittedCountKinds(hasPermission: (p: string) => boolean): WorkspaceCountKind[] {
  return KINDS.filter((k) => (k === "follow-ups" ? hasPermission("ViewFollowUps") : hasPermission("ViewPrescriptions") && hasPermission("ManagePrescriptions")));
}

/** The workspace tab a count belongs to (its destination). */
export const countKindOfTab = (tabId: string): WorkspaceCountKind | undefined => (tabId === "follow-ups" || tabId === "prescriptions" ? tabId : undefined);

function fetchCount(kind: WorkspaceCountKind, patientId: string, signal: AbortSignal): Promise<WorkspaceCount> {
  if (kind === "follow-ups") return listForPatient(patientId, "open", signal).then((p) => ({ value: p.count, more: p.more }));
  return listDrafts(patientId, signal).then((r) => ({ value: r.drafts.length, more: false }));
}

/** The visible pill text: "3", or "200+" when the source says there are more. */
export const countPillText = (c: WorkspaceCount) => (c.more ? `${c.value}+` : String(c.value));

/** The tab's accessible description (its name stays the label). */
export function countDescription(kind: WorkspaceCountKind, c: WorkspaceCount): string {
  const noun = kind === "follow-ups" ? "open follow-up" : "open prescription draft";
  if (c.more) return `more than ${c.value} ${noun}s`;
  return `${c.value} ${noun}${c.value === 1 ? "" : "s"}`;
}

function withoutCount(s: { patientId: string; counts: Counts }, patientId: string, kind: WorkspaceCountKind) {
  const counts = s.patientId === patientId ? { ...s.counts } : {};
  delete counts[kind];
  return { patientId, counts };
}

export function useWorkspaceCounts(patientId: string, hasPermission: (p: string) => boolean) {
  const kinds = permittedCountKinds(hasPermission);
  const kindsKey = kinds.join(",");
  const [state, setState] = useState<{ patientId: string; counts: Counts }>({ patientId, counts: {} });
  const generation = useRef<Record<WorkspaceCountKind, number>>({ "follow-ups": 0, prescriptions: 0 });
  const controllers = useRef<Partial<Record<WorkspaceCountKind, AbortController>>>({});
  // Review R01: which patient the workspace shows NOW. A panel's write that started for an earlier patient can finish after a switch and call the refresh it captured
  // then; that call must change nothing (no cleared state, no aborted request, no new generation, no fetch).
  const currentPatient = useRef(patientId);
  useLayoutEffect(() => { currentPatient.current = patientId; }, [patientId]);

  /** Requests one count; an older request for the same count is aborted and its answer ignored. */
  const load = useCallback((kind: WorkspaceCountKind) => {
    const gens = generation.current;
    controllers.current[kind]?.abort();
    const controller = new AbortController();
    controllers.current[kind] = controller;
    const mine = ++gens[kind];
    fetchCount(kind, patientId, controller.signal)
      .then((c) => {
        if (gens[kind] !== mine) return;
        setState((s) => ({ patientId, counts: { ...(s.patientId === patientId ? s.counts : {}), [kind]: c } }));
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || gens[kind] !== mine) return;
        console.warn(`Loading the workspace ${kind} count failed`, err);
        setState((s) => withoutCount(s, patientId, kind));
      });
  }, [patientId]);

  useEffect(() => {
    const gens = generation.current;
    const open = controllers.current;
    for (const kind of kindsKey ? (kindsKey.split(",") as WorkspaceCountKind[]) : []) load(kind);
    return () => {
      for (const kind of KINDS) { open[kind]?.abort(); gens[kind]++; }
    };
  }, [load, kindsKey]);

  // After the user's own change the old value is dropped at once (plain label) until the new one arrives.
  // (A plain function: the React Compiler memoizes it; nothing depends on its identity.)
  const refresh = (kind: WorkspaceCountKind) => {
    if (currentPatient.current !== patientId || !kinds.includes(kind)) return;   // a refresh captured for a previous patient, or a count this account may not see
    setState((s) => withoutCount(s, patientId, kind));
    load(kind);
  };
  // Only the counts stored for THIS patient and still permitted are ever returned, so a switch never shows the previous patient's numbers, not even for one frame.
  const counts: Counts = state.patientId === patientId ? Object.fromEntries(Object.entries(state.counts).filter(([k, c]) => kinds.includes(k as WorkspaceCountKind) && c.value > 0)) : {};
  return { counts, refresh };
}

/** Lets a tab's panel ask for its count to be reloaded after the user's own change. Outside the workspace (a panel rendered alone) it does nothing. */
export const WorkspaceCountRefreshContext = createContext<(kind: WorkspaceCountKind) => void>(() => undefined);
export const useWorkspaceCountRefresh = () => useContext(WorkspaceCountRefreshContext);
