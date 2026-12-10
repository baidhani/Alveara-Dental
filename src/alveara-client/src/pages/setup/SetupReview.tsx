import { useEffect, useState } from "react";
import { Button } from "../../components/Button";
import { ErrorState, LoadingState } from "../../components/StatePatterns";
import { getAvailability, getPractice, listAppointmentTypes, listLocations, listOperatories, listProviders, listStaff } from "../../services/configApi";

interface Row { step: number; title: string; names: string[] }

/** Reads every step's data with the existing GET routes; active records only. */
async function loadSummary(): Promise<Row[]> {
  const [practice, locations, staff, providers, operatories, types] = await Promise.all([
    getPractice(), listLocations(false), listStaff(false), listProviders(false), listOperatories(false), listAppointmentTypes(false),
  ]);
  const schedules = await Promise.all(providers.map((p) => getAvailability(p.id)));
  const withHours = providers.filter((_, i) => schedules[i].windows.length > 0);
  return [
    { step: 1, title: "Practice and location", names: [practice.name ?? "(practice name not set)", ...locations.map((l) => `Location: ${l.name}`)] },
    { step: 2, title: "Staff members", names: staff.map((s) => s.displayName) },
    { step: 3, title: "Providers", names: providers.map((p) => `${p.displayName ?? "-"} (${p.specialty})`) },
    { step: 4, title: "Operatories", names: operatories.map((o) => o.name) },
    { step: 5, title: "Appointment types", names: types.map((t) => `${t.name} (${t.defaultDurationMinutes} min)`) },
    { step: 6, title: "Providers with weekly hours", names: withHours.map((p) => p.displayName ?? "-") },
  ];
}

/** ALV-N034 step 7: what was configured, a "Go back to step" link per step, and Finish setup (the server completes once; a repeat is a no-op). */
export function SetupReview({ onGoToStep, onFinish, busy }: { onGoToStep: (step: number) => void; onFinish: () => void; busy: boolean }) {
  const [rows, setRows] = useState<Row[] | null | "error">(null);
  useEffect(() => {
    let cancelled = false;
    loadSummary().then((r) => { if (!cancelled) setRows(r); }).catch(() => { if (!cancelled) setRows("error"); });
    return () => { cancelled = true; };
  }, []);

  if (rows === null) return <LoadingState label="Loading the setup summary…" />;
  if (rows === "error") return <ErrorState title="The summary could not be loaded" description="Check your connection, then open this step again." />;
  return (
    <div className="alv-setup-review">
      <dl>
        {rows.map((r) => (
          <div key={r.step} className="alv-setup-review__row" data-testid={`setup-review-step-${r.step}`}>
            <dt>{r.title} ({r.step === 1 ? locationCount(r.names) : r.names.length})</dt>
            <dd>{r.names.length === 0 ? "None yet" : r.names.join(", ")}</dd>
            <dd><Button onClick={() => onGoToStep(r.step)} disabled={busy}>Go back to step {r.step}</Button></dd>
          </div>
        ))}
      </dl>
      <Button variant="primary" onClick={onFinish} disabled={busy}>Finish setup</Button>
    </div>
  );
}

const locationCount = (names: string[]) => `${names.length - 1} location${names.length - 1 === 1 ? "" : "s"}`;
