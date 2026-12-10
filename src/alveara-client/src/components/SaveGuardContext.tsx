import { createContext, useCallback, useContext, useState } from "react";
import type { ReactNode } from "react";
import { reconcileSave } from "../services/saveReconcile";
import type { PendingCheck, ReconcileSpec } from "../services/saveReconcile";

/**
 * ALV-N034 (brief rev4 section 3): the narrow way an existing configuration tab uses the wizard's save check. The wizard renders the tabs inside
 * <SaveGuardProvider>; there, a save whose outcome is not definite is reloaded and compared before any retry. Everywhere else (manual Practice
 * Configuration) there is no provider and the hook runs the save exactly as before - the spec is not even consulted.
 */
const SaveGuardContext = createContext<PendingCheck | null>(null);

export function SaveGuardProvider({ children }: { children: ReactNode }) {
  // One store per wizard: an unknown outcome stays pending across re-renders and step changes within the wizard
  const [pending] = useState<PendingCheck>(() => ({ current: new Map() }));
  return <SaveGuardContext.Provider value={pending}>{children}</SaveGuardContext.Provider>;
}

/** True inside the wizard: lets a tab choose wizard-only request details (the staff Idempotency-Key per submission) without changing manual configuration. */
export function useInSaveGuard(): boolean {
  return useContext(SaveGuardContext) !== null;
}

export type SaveGuard = <R, T extends object>(save: () => Promise<R>, spec: () => ReconcileSpec<T>) => Promise<R | T>;

export function useSaveGuard(): SaveGuard {
  const pending = useContext(SaveGuardContext);
  return useCallback<SaveGuard>((save, spec) => (pending ? reconcileSave(save, spec(), pending) : save()), [pending]);
}
