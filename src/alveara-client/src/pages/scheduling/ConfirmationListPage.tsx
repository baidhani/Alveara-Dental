import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PageHeader } from "../../components/PageHeader";
import { Button, ButtonLink } from "../../components/Button";
import { EmptyState, ErrorState, LoadingState } from "../../components/StatePatterns";
import { ApiError } from "../../services/authApi";
import { confirmationList, REMINDER_STATE_LABEL } from "../../services/confirmationRemindersApi";
import type { ConfirmationList } from "../../services/confirmationRemindersApi";
import { showInstant } from "../../time/practiceTime";
import { useDateFormat } from "../../time/dateFormat";

type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "loaded"; data: ConfirmationList };
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * ALV-N031 (brief rev2 section 6): the appointments to confirm in a date range, opened from a confirmation reminder or summary. The range comes from the
 * address exactly as the notification saved it (from and to, practice dates), so a later calendar edit never shrinks what a summary shows. `appointment`
 * highlights the reminder's own appointment. Each row says whether it still needs confirming. Failure: a bad range or load error is shown, with a retry.
 */
export function ConfirmationListPage() {
  useDateFormat();
  const [params] = useSearchParams();
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const highlight = params.get("appointment");
  const valid = ISO_DATE.test(from) && ISO_DATE.test(to);
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(async () => {
    if (!valid) return;
    setState({ kind: "loading" });
    try { setState({ kind: "loaded", data: await confirmationList(from, to) }); }
    catch (err) { setState({ kind: "error", message: err instanceof ApiError ? err.message : "Check your connection and try again." }); }
  }, [from, to, valid]);
  useEffect(() => { void load(); }, [load]);

  const range = from === to ? from : `${from} to ${to}`;
  return (
    <>
      <PageHeader title="Appointments to confirm" description={valid ? `Appointments on ${range} (practice dates).` : undefined}
        actions={<ButtonLink to="/schedule">Schedule</ButtonLink>} />
      {!valid && <ErrorState title="This link does not name a date range" />}
      {valid && state.kind === "loading" && <LoadingState label="Loading appointments…" />}
      {valid && state.kind === "error" && <ErrorState title={`Could not load the appointments. ${state.message}`} action={<Button onClick={load}>Retry</Button>} />}
      {valid && state.kind === "loaded" && (
        state.data.items.length === 0 ? <EmptyState title="No appointments in this range" /> : (
          <table className="alv-table" aria-label={`Appointments ${state.data.from} to ${state.data.to}`}>
            <thead><tr><th scope="col">Time</th><th scope="col">Patient</th><th scope="col">Confirmation</th></tr></thead>
            <tbody>
              {state.data.items.map((i) => (
                <tr key={i.appointmentId} aria-current={i.appointmentId === highlight ? "true" : undefined}
                  style={i.appointmentId === highlight ? { fontWeight: 600, outline: "2px solid currentColor" } : undefined}>
                  <td>{showInstant(i.startUtc)}</td>
                  <td>{i.patientName}</td>
                  <td>{REMINDER_STATE_LABEL[i.state]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      )}
    </>
  );
}
