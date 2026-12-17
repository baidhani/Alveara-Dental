import { useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../components/Button";
import { useNotifications } from "../../components/Notification";
import { ApiError } from "../../services/authApi";
import { addClosure, confirmCalendar, isCalendarChanged, removeClosure, saveOpeningDays, WEEKDAYS } from "../../services/confirmationRemindersApi";
import type { OpeningDay, PracticeCalendar } from "../../services/confirmationRemindersApi";
import { showInstant } from "../../time/practiceTime";
import { useDateFormat } from "../../time/dateFormat";

const CHANGED = "Someone else changed the practice calendar after this screen loaded it. Reload to review the current calendar.";
const sameWeek = (a: OpeningDay[], b: OpeningDay[]) => JSON.stringify(a) === JSON.stringify(b);

/**
 * ALV-N031 (brief rev2 sections 2-3): the practice's opening days and times and its closure dates, which decide what a business day is for confirmation
 * reminders. Every change and the confirmation send the calendar version this screen loaded (one consistent snapshot, IO-1); a change made meanwhile by
 * someone else is refused (409 calendar_changed) and the screen asks for a reload instead of overwriting it. "Confirm practice calendar" confirms exactly the
 * version shown; reminders stay paused until a confirmation succeeds. The confirmation is set once and kept through later edits (server), so once confirmed the
 * button stays disabled whatever the current version (review R01 item 2). Failure: any other error is shown and nothing changes.
 */
export function PracticeCalendarPanel({ calendar, onChanged, onReload }: { calendar: PracticeCalendar; onChanged: (c: PracticeCalendar) => void; onReload: () => void }) {
  useDateFormat();   // U-113 (ALV-N028 preflight G4): re-render when the practice date format changes
  const { notify } = useNotifications();
  const [week, setWeek] = useState<OpeningDay[]>(calendar.days);
  const [closureDate, setClosureDate] = useState("");
  const [closureLabel, setClosureLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const dirty = !sameWeek(week, calendar.days);

  async function run(action: () => Promise<PracticeCalendar>, done: string) {
    setError(null);
    setBusy(true);
    try {
      const next = await action();
      onChanged(next);
      notify("success", done);
      return true;
    } catch (err) {
      if (isCalendarChanged(err)) setStale(true);
      else setError(err instanceof ApiError ? err.message : "Could not save. Check your connection and try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const setDay = (i: number, patch: Partial<OpeningDay>) => setWeek((w) => w.map((d, j) => (j === i ? { ...d, ...patch } : d)));

  async function saveWeek(event: FormEvent) {
    event.preventDefault();
    await run(() => saveOpeningDays(week, calendar.version), "Opening days saved. Confirm the practice calendar to use them for reminders.");
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!closureDate) { setError("Choose the date the practice is closed."); return; }
    if (await run(() => addClosure(closureDate, closureLabel.trim() || null, calendar.version), "Closure date added.")) { setClosureDate(""); setClosureLabel(""); }
  }

  return (
    <section className="alv-config-panel__form" aria-label="Practice calendar">
      <h2 className="alv-config-panel__form-title">Practice calendar</h2>
      <p className="alv-config-panel__note">
        {calendar.confirmed
          ? `Confirmed (version ${calendar.confirmedVersion})${calendar.confirmedAtUtc ? ` on ${showInstant(calendar.confirmedAtUtc)}` : ""}.`
          : "Not confirmed. Reminders stay paused until the calendar shown here is confirmed."}{" "}
        Showing version {calendar.version}.
      </p>
      {stale && (
        <div className="alv-form-field__error" role="alert">
          {CHANGED} <Button type="button" variant="secondary" onClick={onReload}>Reload calendar</Button>
        </div>
      )}
      <form onSubmit={saveWeek} noValidate aria-label="Opening days">
        <fieldset className="alv-config-panel__fields" disabled={busy || stale}>
          <legend className="alv-config-panel__note">Opening days and times. Reminders are sent at the opening time of a business day.</legend>
          {week.map((d, i) => (
            <div key={d.dayOfWeek} style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
              <label style={{ minWidth: "10rem" }}>
                <input type="checkbox" checked={d.isOpen} onChange={(e) => setDay(i, { isOpen: e.target.checked, opensAt: e.target.checked ? d.opensAt ?? "08:00" : null })} />
                {WEEKDAYS[d.dayOfWeek]}
              </label>
              {d.isOpen && (
                <label>
                  Opens at <input type="time" aria-label={`${WEEKDAYS[d.dayOfWeek]} opening time`} value={d.opensAt ?? ""} onChange={(e) => setDay(i, { opensAt: e.target.value || null })} />
                </label>
              )}
            </div>
          ))}
        </fieldset>
        <div className="alv-config-panel__form-actions">
          <Button type="submit" variant="primary" disabled={!dirty || busy || stale}>Save opening days</Button>
          {dirty && <span className="alv-config-panel__dirty">Unsaved changes</span>}
        </div>
      </form>
      <h3 className="alv-config-panel__form-title">Closure dates</h3>
      {calendar.closures.length === 0 ? <p className="alv-config-panel__note">No closure dates.</p> : (
        <ul aria-label="Closure dates">
          {calendar.closures.map((c) => (
            <li key={c.date}>
              {c.date}{c.label ? ` - ${c.label}` : ""}{" "}
              <Button type="button" variant="secondary" disabled={busy || stale}
                onClick={() => void run(() => removeClosure(c.date, calendar.version), "Closure date removed.")}>Remove {c.date}</Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} noValidate aria-label="Add closure date">
        <fieldset className="alv-config-panel__fields" disabled={busy || stale}>
          <label>Closed on <input type="date" value={closureDate} onChange={(e) => setClosureDate(e.target.value)} /></label>{" "}
          <label>Reason (optional) <input type="text" maxLength={100} value={closureLabel} onChange={(e) => setClosureLabel(e.target.value)} /></label>{" "}
          <Button type="submit" variant="secondary" disabled={busy || stale}>Add closure date</Button>
        </fieldset>
      </form>
      {error && <p className="alv-form-field__error" role="alert">{error}</p>}
      <div className="alv-config-panel__form-actions">
        <Button type="button" variant="primary" disabled={busy || stale || dirty || calendar.confirmed}
          onClick={() => void run(() => confirmCalendar(calendar.version), "Practice calendar confirmed.")}>Confirm practice calendar</Button>
        {dirty && <span className="alv-config-panel__note">Save or discard the opening-day changes before confirming.</span>}
      </div>
    </section>
  );
}
