import { useEffect, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { getSetupWizard } from "../../services/setupWizardApi";
import type { PracticeSetupView } from "../../services/setupWizardApi";

/**
 * ALV-N034: the setup progress for the signed-in Practice Owner, or null for everyone else (they are never offered the wizard, so the route is
 * not even called). A failed read is logged and treated as "nothing to offer"; the wizard page itself reports its own load errors.
 */
export function usePracticeSetup(): PracticeSetupView | null {
  const { state } = useAuth();
  const isOwner = state.kind === "signed-in" && state.isPracticeOwner === true;
  const [view, setView] = useState<PracticeSetupView | null>(null);
  useEffect(() => {
    if (!isOwner) return;
    let cancelled = false;
    getSetupWizard()
      .then((v) => { if (!cancelled) setView(v); })
      .catch((err) => console.warn(JSON.stringify({ level: "warn", service: "client", event: "setup_progress_read_failed", error_class: err?.code ?? "Unreachable" })));
    return () => { cancelled = true; };
  }, [isOwner]);
  return isOwner ? view : null;
}
