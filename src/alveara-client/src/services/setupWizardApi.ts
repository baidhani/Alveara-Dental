import { request, requestWithCsrf } from "./authApi";

/** ALV-N034 (brief rev4 section 3, D-2): the practice-level setup progress record. Only the current Practice Owner may read or change it (403 not_practice_owner). */
export type PracticeSetupState = "NotStarted" | "InProgress" | "Completed" | "Dismissed";

export interface PracticeSetupView {
  state: PracticeSetupState;
  lastStep: number | null;
  startedAtUtc: string | null;
  completedAtUtc: string | null;
  dismissedAtUtc: string | null;
}

export const SETUP_STEP_COUNT = 7;

export const getSetupWizard = () => request<PracticeSetupView>("/api/setup-wizard", { cache: "no-store" });

/** visit (with step 1..7) starts or resumes; finish completes once (a repeat is a no-op); dismiss keeps all progress. */
export const changeSetupWizard = (action: "visit" | "finish" | "dismiss", step?: number) =>
  requestWithCsrf<PracticeSetupView>("/api/setup-wizard", "PUT", { action, step: step ?? null });
