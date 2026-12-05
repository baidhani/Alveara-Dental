import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/Button";
import { EmptyState, ErrorState, LoadingState } from "../../components/StatePatterns";
import { PermissionDenied } from "../../components/PermissionDenied";
import { useAuth } from "../../contexts/AuthContext";
import { ApiError } from "../../services/authApi";
import { listPatientAppointments, localWhen } from "../../services/schedulingApi";
import type { PatientAppointmentsPage } from "../../services/schedulingApi";
import { usePatientWorkspace } from "../PatientWorkspacePage";
import { useDateFormat } from "../../time/dateFormat";

const PAGE_SIZE = 25;

type State = { kind: "loading" } | { kind: "denied" } | { kind: "error" } | { kind: "loaded"; data: PatientAppointmentsPage };

/**
 * ALV-N027 (N27-S3-12, F-083): the patient's appointments in the workspace (Visits & Orders -> Appointments), upcoming soonest first, then past ones. Read-only here;
 * "Book another appointment" opens the scheduler with this patient already chosen. Needs ViewSchedule (the tab is hidden without it, and the server refuses).
 */
export function PatientAppointmentsTab() {
  useDateFormat();
  const { patient } = usePatientWorkspace();
  const { hasPermission } = useAuth();
  const [page, setPage] = useState(1);
  const [state, setState] = useState<State>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ kind: "loading" });
    listPatientAppointments(patient.id, page, PAGE_SIZE, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setState({ kind: "loaded", data }); })
      .catch((err) => {
        if (controller.signal.aborted) return;
        console.warn("Loading the patient's appointments failed", err);
        setState(err instanceof ApiError && err.status === 403 ? { kind: "denied" } : { kind: "error" });
      });
    return () => controller.abort();
  }, [patient.id, page, attempt]);

  const pages = state.kind === "loaded" ? Math.max(1, Math.ceil(state.data.total / state.data.pageSize)) : 1;
  return (
    <section aria-labelledby="alv-appts-title">
      <h2 id="alv-appts-title" className="alv-workspace__section-title">Appointments</h2>
      {hasPermission("ManageAppointments") && (
        <p><Link className="alv-button alv-button--secondary" to={`/schedule?patient=${patient.id}`}>Book another appointment</Link></p>
      )}
      {state.kind === "loading" && <LoadingState label="Loading appointments…" />}
      {state.kind === "denied" && <PermissionDenied requiredPermission="ViewSchedule" />}
      {state.kind === "error" && <ErrorState title="Could not load the appointments" action={<Button onClick={() => setAttempt((n) => n + 1)}>Retry</Button>} />}
      {state.kind === "loaded" && state.data.total === 0 && <EmptyState title="No appointments yet" description="This patient has never been booked." />}
      {state.kind === "loaded" && state.data.total > 0 && (
        <>
          <div className="alv-table-scroll" role="region" aria-label="Appointments (table)" tabIndex={0}>
            <table className="alv-workspace__table">
              <caption className="alv-workspace__caption">Upcoming first, then past appointments</caption>
              <thead><tr><th scope="col">When</th><th scope="col">Type</th><th scope="col">Provider</th><th scope="col">Operatory</th><th scope="col">Status</th></tr></thead>
              <tbody>
                {state.data.items.map((a) => (
                  <tr key={a.id}>
                    <td><Link to={`/calendar?day=${a.startLocal.slice(0, 10)}&appointment=${a.id}`}>{localWhen(a.startLocal)}</Link></td>
                    <td>{a.appointmentTypeName}</td>
                    <td>{a.providerName}</td>
                    <td>{a.operatoryName}</td>
                    <td>{a.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="alv-fu-actions" role="group" aria-label="Pages">
              <Button onClick={() => setPage((p) => p - 1)} disabled={page <= 1}>Previous page</Button>
              <span>Page {page} of {pages}</span>
              <Button onClick={() => setPage((p) => p + 1)} disabled={page >= pages}>Next page</Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
