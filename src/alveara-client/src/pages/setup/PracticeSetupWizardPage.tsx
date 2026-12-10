import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "../../components/PageHeader";
import { Button } from "../../components/Button";
import { ErrorState, LoadingState } from "../../components/StatePatterns";
import { useNotifications } from "../../components/Notification";
import { SaveGuardProvider } from "../../components/SaveGuardContext";
import { confirmDiscard } from "../../hooks/useUnsavedChangesWarning";
import { ApiError } from "../../services/authApi";
import { changeSetupWizard, getSetupWizard, SETUP_STEP_COUNT } from "../../services/setupWizardApi";
import { PracticeTab } from "../configuration/PracticeTab";
import { ProvidersTab, StaffTab } from "../configuration/PeopleTabs";
import { AppointmentTypesTab, OperatoriesTab } from "../configuration/SimpleTabs";
import { AvailabilityTab } from "../configuration/AvailabilityTab";
import { SetupReview } from "./SetupReview";
import "./PracticeSetupWizardPage.css";

export const SETUP_STEPS = [
  "Practice information, location and visit workflow",
  "Staff members",
  "Providers",
  "Operatories",
  "Appointment types",
  "Availability",
  "Review and finish",
] as const;

export const NOT_OWNER = "Guided practice setup is only for the Practice Owner. Practice Configuration is still available to everyone who can manage it.";

type Load = { kind: "loading" } | { kind: "denied" } | { kind: "error" } | { kind: "ready"; step: number };

/**
 * ALV-N034 (brief rev4 section 3): the guided Practice Setup. Each step renders the EXISTING configuration tab inside SaveGuardProvider, so the
 * tab's own saves (and only here) are reloaded and compared before any retry; the wizard adds no write path of its own. The server records the
 * last step visited, so leaving (or signing out) and returning resumes there; Dismiss keeps all progress, and Finish completes once.
 */
export function PracticeSetupWizardPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onDirtyChange = useCallback((value: boolean) => setDirty(value), []);

  const visit = useCallback(async (step: number) => {
    setBusy(true);
    setError(null);
    try {
      const view = await changeSetupWizard("visit", step);
      setDirty(false);
      setLoad({ kind: "ready", step: view.lastStep ?? step });
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) setLoad({ kind: "denied" });
      else setError("The setup step could not be opened. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    getSetupWizard()
      .then((view) => { if (!cancelled) void visit(view.state === "Completed" ? SETUP_STEP_COUNT : view.lastStep ?? 1); })
      .catch((err) => { if (!cancelled) setLoad(err instanceof ApiError && err.status === 403 ? { kind: "denied" } : { kind: "error" }); });
    return () => { cancelled = true; };
  }, [visit]);

  function goTo(step: number) {
    if (load.kind !== "ready" || step === load.step || busy) return;
    if (!confirmDiscard(dirty)) return;   // the existing dirty-change guard
    void visit(step);
  }

  async function end(action: "finish" | "dismiss") {
    if (action === "dismiss" && !confirmDiscard(dirty)) return;
    setBusy(true);
    setError(null);
    try {
      await changeSetupWizard(action);
      notify("success", action === "finish" ? "Practice setup is complete." : "Guided setup closed. Your progress is kept; reopen it from Practice Configuration.");
      navigate("/");
    } catch (err) {
      setError(err instanceof ApiError && err.status === 403 ? NOT_OWNER : "That did not go through. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (load.kind === "loading") return <LoadingState label="Loading practice setup…" />;
  if (load.kind === "denied") return <><PageHeader title="Practice setup" /><p role="alert">{NOT_OWNER}</p></>;
  if (load.kind === "error") return <ErrorState title="Practice setup could not be loaded" description="Check your connection and reload the page." />;

  const step = load.step;
  return (
    <>
      <PageHeader
        title="Practice setup"
        description="Set up the practice step by step. Everything is saved as you go; you can leave and come back where you stopped."
        actions={<Button onClick={() => void end("dismiss")} disabled={busy}>Close guided setup</Button>}
      />
      <ol className="alv-setup-steps" aria-label="Setup steps">
        {SETUP_STEPS.map((label, i) => (
          <li key={label}>
            <button type="button" className={`alv-setup-steps__step${i + 1 === step ? " alv-setup-steps__step--current" : ""}`}
              aria-current={i + 1 === step ? "step" : undefined} onClick={() => goTo(i + 1)} disabled={busy}>
              {i + 1}. {label}
            </button>
          </li>
        ))}
      </ol>
      {error && <p role="alert" className="alv-form-field__error">{error}</p>}
      <section aria-label={`Step ${step}: ${SETUP_STEPS[step - 1]}`} className="alv-setup-step">
        <SaveGuardProvider>
          {step === 1 && <PracticeTab onDirtyChange={onDirtyChange} />}
          {step === 2 && <StaffTab onDirtyChange={onDirtyChange} />}
          {step === 3 && <ProvidersTab onDirtyChange={onDirtyChange} />}
          {step === 4 && <OperatoriesTab onDirtyChange={onDirtyChange} />}
          {step === 5 && <AppointmentTypesTab onDirtyChange={onDirtyChange} />}
          {step === 6 && <AvailabilityTab onDirtyChange={onDirtyChange} />}
          {step === 7 && <SetupReview onGoToStep={goTo} onFinish={() => void end("finish")} busy={busy} />}
        </SaveGuardProvider>
      </section>
      <div className="alv-setup-nav">
        {step > 1 && <Button onClick={() => goTo(step - 1)} disabled={busy}>Back</Button>}
        {step < SETUP_STEP_COUNT && <Button variant="primary" onClick={() => goTo(step + 1)} disabled={busy}>Next</Button>}
      </div>
    </>
  );
}
