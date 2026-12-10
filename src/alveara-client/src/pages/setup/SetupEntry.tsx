import { Navigate, Link } from "react-router-dom";
import { usePracticeSetup } from "./usePracticeSetup";

export const SETUP_ROUTE = "/setup-wizard";

/**
 * ALV-N034 (brief D-1) on the dashboard, for the Practice Owner only (usePracticeSetup is null for everyone else):
 * - NotStarted: the dashboard is the first page after sign-in and the forced password change, so the wizard opens from here; opening it
 *   records step 1 (InProgress), so this happens once;
 * - InProgress: the card "Continue practice setup" stays until setup is Completed or Dismissed.
 */
export function SetupDashboardEntry() {
  const view = usePracticeSetup();
  if (view?.state === "NotStarted") return <Navigate to={SETUP_ROUTE} replace />;
  if (view?.state !== "InProgress") return null;
  return (
    <section className="alv-dashboard-notice alv-setup-card" role="region" aria-label="Practice setup">
      <p>Practice setup is not finished yet{view.lastStep ? ` (you stopped at step ${view.lastStep} of 7)` : ""}.</p>
      <Link to={SETUP_ROUTE}>Continue practice setup</Link>
    </section>
  );
}

/** ALV-N034 in Practice Configuration: the Practice Owner can (re)open guided setup until it is Completed; it resumes at the last visited step. */
export function OpenGuidedSetupLink() {
  const view = usePracticeSetup();
  if (!view || view.state === "Completed") return null;
  return <Link to={SETUP_ROUTE}>Open guided setup</Link>;
}
