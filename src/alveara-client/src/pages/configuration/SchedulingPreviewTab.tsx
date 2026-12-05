import { useCallback, useEffect, useState } from "react";
import { Button } from "../../components/Button";
import { EmptyState, ErrorState, LoadingState } from "../../components/StatePatterns";
import { PermissionDenied } from "../../components/PermissionDenied";
import { ApiError } from "../../services/authApi";
import { getSchedulingSnapshot } from "../../services/configApi";
import type { SchedulingSnapshot } from "../../services/configApi";
import { listCalendarBlocks } from "../../services/schedulingApi";
import type { CalendarBlock } from "../../services/schedulingApi";
import { addDaysToDate, practiceToday } from "../../time/practiceTime";
import { DAY_NAMES } from "./availabilityRules";
import { formatDateOnly } from "../../components/dateOnly";
import { useDateFormat } from "../../time/dateFormat";

/** ALV-N027 slice 6 Part C (F-026, N27-7; owner 2026-12-03): blocked time is shown for 14 practice-local calendar dates, today through day 13 inclusive. */
export const BLOCKED_TIME_PREVIEW_DAYS = 14;

type BlocksState = { kind: "loading" } | { kind: "failed" } | { kind: "loaded"; from: string; blocks: CalendarBlock[] };

/** One block as the preview shows it: practice-local date and times plus the calendar label - never the private reason (the calendar read has none). */
export function blockText(b: CalendarBlock): string {
  const [sd, st] = [b.startLocal.slice(0, 10), b.startLocal.slice(11, 16)];
  const [ed, et] = [b.endLocal.slice(0, 10), b.endLocal.slice(11, 16)];
  return sd === ed ? `${formatDateOnly(sd)} ${st}-${et} ${b.displayLabel}` : `${formatDateOnly(sd)} ${st} to ${formatDateOnly(ed)} ${et} ${b.displayLabel}`;   // ALV-N027 slice 8 step 3b: dates in the practice format; sd/ed stay ISO for the comparison
}

type State = { kind: "loading" } | { kind: "denied" } | { kind: "error" } | { kind: "loaded"; snapshot: SchedulingSnapshot };

/**
 * Previews exactly what the scheduling module will be offered (active configuration only), read
 * from the same read model scheduling itself consumes - so what an administrator sees here is what
 * a front-desk user will be able to book.
 */
export function SchedulingPreviewTab() {
  useDateFormat();
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      setState({ kind: "loaded", snapshot: await getSchedulingSnapshot() });
    } catch (err) {
      setState(err instanceof ApiError && err.status === 403 ? { kind: "denied" } : { kind: "error" });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // The blocked time is a second, independent read (the calendar's own, ViewSchedule, labels only): if it fails, the summary above stays usable and says so.
  const zone = state.kind === "loaded" ? state.snapshot.timeZoneId : null;
  const [blocks, setBlocks] = useState<BlocksState>({ kind: "loading" });
  const [blocksAttempt, setBlocksAttempt] = useState(0);
  const from = zone === null ? null : practiceToday(zone);   // null with an unusable zone: shown as a failed read (below), never a browser-local day
  useEffect(() => {
    if (from === null) return;
    const controller = new AbortController();
    listCalendarBlocks(from, addDaysToDate(from, BLOCKED_TIME_PREVIEW_DAYS - 1), undefined, controller.signal)
      .then((list) => { if (!controller.signal.aborted) setBlocks({ kind: "loaded", from, blocks: list }); })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;   // the tab was left or a newer read started: nothing to report
        console.warn("Scheduling preview: blocked time could not be loaded", err instanceof ApiError ? err.status : "network");
        setBlocks({ kind: "failed" });
      });
    return () => controller.abort();
  }, [from, blocksAttempt]);

  if (state.kind === "loading") return <LoadingState label="Loading scheduling preview…" />;
  if (state.kind === "denied") return <PermissionDenied requiredPermission="ViewSchedule" />;
  if (state.kind === "error") return <ErrorState title="Could not load the scheduling preview" action={<Button onClick={load}>Retry</Button>} />;

  const { snapshot } = state;
  const blocksShown: BlocksState = from === null ? { kind: "failed" } : blocks;
  const nothing = snapshot.providers.length === 0 && snapshot.operatories.length === 0 && snapshot.appointmentTypes.length === 0;
  if (nothing) {
    return <EmptyState title="Nothing is schedulable yet" description="Add a location, operatory, appointment type, and provider with weekly hours to see what scheduling will offer." />;
  }

  return (
    <section className="alv-config-panel" aria-label="Scheduling preview">
      <p className="alv-config-panel__note">
        Active location: {snapshot.activeLocationName ?? "none"} - times in {snapshot.timeZoneId}.
      </p>

      <h2 className="alv-config-panel__form-title">Providers</h2>
      {blocksShown.kind === "loading" && <p className="alv-config-panel__note">Loading blocked time…</p>}
      {blocksShown.kind === "failed" && (
        <p className="alv-form-field__error" role="alert">
          Blocked time could not be loaded, so it is not shown below; the rest of this summary is current.{" "}
          <Button onClick={() => { setBlocks({ kind: "loading" }); setBlocksAttempt((n) => n + 1); }}>Retry blocked time</Button>
        </p>
      )}
      {blocksShown.kind === "loaded" && (
        <p className="alv-config-panel__note">Blocked time is shown for {BLOCKED_TIME_PREVIEW_DAYS} days, {formatDateOnly(blocksShown.from)} to {formatDateOnly(addDaysToDate(blocksShown.from, BLOCKED_TIME_PREVIEW_DAYS - 1))}.</p>
      )}
      {snapshot.providers.length === 0 && <p className="alv-config-panel__note">No active providers.</p>}
      <ul>
        {snapshot.providers.map((p) => (
          <li key={p.providerId}>
            <strong>{p.displayName}</strong> ({p.specialty}):{" "}
            {p.weeklyAvailability.length === 0
              ? "no weekly hours set - not bookable yet"
              : p.weeklyAvailability.map((w) => `${DAY_NAMES[w.dayOfWeek]} ${w.startLocal}-${w.endLocal}`).join(", ")}
            {blocksShown.kind === "loaded" && <ProviderBlocks blocks={blocksShown.blocks.filter((b) => b.providerId === p.providerId)} />}
          </li>
        ))}
      </ul>

      <h2 className="alv-config-panel__form-title">Operatories</h2>
      {snapshot.operatories.length === 0 && <p className="alv-config-panel__note">No active operatories.</p>}
      <ul>
        {snapshot.operatories.map((o) => (
          <li key={o.id}>{o.name}</li>
        ))}
      </ul>

      <h2 className="alv-config-panel__form-title">Appointment types</h2>
      {snapshot.appointmentTypes.length === 0 && <p className="alv-config-panel__note">No active appointment types.</p>}
      <ul>
        {snapshot.appointmentTypes.map((t) => (
          <li key={t.id}>
            {t.name} - {t.defaultDurationMinutes} min
          </li>
        ))}
      </ul>
    </section>
  );
}

function ProviderBlocks({ blocks }: { blocks: CalendarBlock[] }) {
  useDateFormat();
  if (blocks.length === 0) return <div className="alv-config-panel__note">No blocked time in the next {BLOCKED_TIME_PREVIEW_DAYS} days.</div>;
  return (
    <ul aria-label="Blocked time">
      {blocks.map((b) => <li key={b.id}>{blockText(b)}</li>)}
    </ul>
  );
}
