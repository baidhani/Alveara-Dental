import { useEffect, useId, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "../../components/Button";
import { FormField } from "../../components/FormField";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "../../components/StatePatterns";
import { JustSavedLabel } from "../../components/surface/JustSavedLabel";
import { SidePanel } from "../../components/surface/SidePanel";
import { justSavedRowId, useJustSaved } from "../../components/surface/useJustSaved";
import { useAuth } from "../../contexts/AuthContext";
import { getSchedulingSnapshot } from "../../services/configApi";
import type { SchedulingSnapshot } from "../../services/configApi";
import type { PatientSummary } from "../../services/patientsApi";
import { getPatient } from "../../services/patientsApi";
import { dateOf, listAppointments, timeOf } from "../../services/schedulingApi";
import type { Appointment } from "../../services/schedulingApi";
import { NewAppointmentPanel } from "../calendar/NewAppointmentPanel";
import type { BookedWith, BookingStart } from "../calendar/NewAppointmentPanel";
import { flowWord, statusWord } from "../calendar/calendarLayout";
import "./SchedulePage.css";
import { sessionToday, addDaysToDate } from "../../time/practiceTime";
import { formatDateOnly } from "../../components/dateOnly";
import { useDateFormat } from "../../time/dateFormat";

type Load = { kind: "loading" } | { kind: "error" } | { kind: "loaded"; options: SchedulingSnapshot };

// ALV-N021 A3: the practice's tomorrow (date-only arithmetic on the practice day); empty without a practice zone
const tomorrow = () => {
  const today = sessionToday();
  return today === null ? "" : addDaysToDate(today, 1);
};

/** The non-patient choices the page keeps between bookings (owner decision 2026-11-29: the fast-repeat front-desk workflow). */
type Kept = Pick<BookingStart, "providerId" | "operatoryId" | "appointmentTypeId" | "date" | "time" | "duration" | "durationTyped">;

/**
 * STORY-004: schedule an appointment without conflicts, and see that day's schedule. The server decides every conflict; the booking explains the answer in plain
 * words, naming the appointment already holding the time, and a retry after a dropped connection can never book twice (one key per distinct request).
 *
 * ALV-N027 S3-11 (Amendment A4 R03, F3a, row 26; owner decisions 2026-11-29): booking is the Calendar's own form (NewAppointmentPanel) in a side panel
 * "Book an appointment" - there is no second booking form. The page keeps the fast-repeat workflow: after a booking the panel closes, the confirmation is shown on
 * the page, the day list moves to the booked day with the new row marked, the patient is cleared, and provider, operatory, appointment type, date and time are
 * kept for the next booking in this page session (a reload starts again at tomorrow 09:00). A patient named in the address (?patient=, from a patient's
 * Appointments tab) is preselected as a plain choice, not as a rebooking, until a booking is made.
 */
export function SchedulePage() {
  useDateFormat();
  const { hasPermission } = useAuth();
  const canBook = hasPermission("ManageAppointments");
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [params, setParams] = useSearchParams();
  const preset = params.get("patient");
  const [presetPatient, setPresetPatient] = useState<PatientSummary | null>(null);
  const [kept, setKept] = useState<Kept>(() => ({ date: tomorrow(), time: "09:00" }));
  const [booking, setBooking] = useState(false);
  const [bookingKey, setBookingKey] = useState(0);   // a fresh form for every opening
  const [confirmed, setConfirmed] = useState<Appointment | null>(null);
  const [day, setDay] = useState(tomorrow);
  const [rows, setRows] = useState<Appointment[] | null>(null);
  const [dayFailed, setDayFailed] = useState(false);
  const [filterProvider, setFilterProvider] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const justSaved = useJustSaved();
  const openedForPreset = useRef<string | null>(null);
  const filterId = useId();

  useEffect(() => {
    const controller = new AbortController();
    getSchedulingSnapshot()
      .then((options) => { if (!controller.signal.aborted) setLoad({ kind: "loaded", options }); })
      .catch(() => { if (!controller.signal.aborted) setLoad({ kind: "error" }); });
    return () => controller.abort();
  }, []);

  // ALV-N027 (N27-S3-12, F-083): "Book another appointment" from a patient's Appointments tab opens this page with ?patient=<id>; the booking opens with that
  // patient chosen (plain preset; it can still be changed)
  useEffect(() => {
    if (!preset) { setPresetPatient(null); return; }
    const controller = new AbortController();
    getPatient(preset, controller.signal)
      .then((p) => { if (!controller.signal.aborted) setPresetPatient({ id: p.id, firstName: p.firstName, middleName: p.middleName ?? null, lastName: p.lastName, dateOfBirth: p.dateOfBirth,
        age: p.age, sex: p.sex ?? null, phone: p.phone, city: p.city, state: p.state, isActive: p.isActive, mrn: p.mrn }); })
      .catch((err) => { if (!controller.signal.aborted) console.warn("Loading the patient to book for failed; choose the patient instead", err); });
    return () => controller.abort();
  }, [preset]);

  // arriving to book for a named patient opens the booking at once (once per patient named)
  useEffect(() => {
    if (!canBook || !presetPatient || load.kind !== "loaded" || openedForPreset.current === presetPatient.id) return;
    openedForPreset.current = presetPatient.id;
    setBookingKey((k) => k + 1);
    setBooking(true);
  }, [canBook, presetPatient, load.kind]);

  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    const controller = new AbortController();
    listAppointments(day, day, filterProvider || undefined, controller.signal)
      .then((list) => { setDayFailed(false); setRows(list); })
      .catch(() => { if (!controller.signal.aborted) setDayFailed(true); });
    return () => controller.abort();
  }, [day, filterProvider, refreshKey]);

  if (load.kind === "loading") return <LoadingState label="Loading scheduling options…" />;
  if (load.kind === "error") return <ErrorState title="Could not load the scheduling options" description="Check your connection and reload the page." />;
  const { options } = load;

  function openBooking() {
    setConfirmed(null);
    setBookingKey((k) => k + 1);
    setBooking(true);
  }

  function booked(a: Appointment, shown: BookedWith) {
    setBooking(false);
    setConfirmed(a);
    // keep every non-patient choice for the next booking; the patient is cleared for safety (the address's patient too)
    // F3-EX-2 (owner 2026-11-29): the five choices and the duration the form displayed (typed or not) are kept; patient, linked procedures and note start empty
    setKept({ providerId: a.providerId, operatoryId: a.operatoryId, appointmentTypeId: a.appointmentTypeId, date: dateOf(a.startLocal), time: timeOf(a.startLocal), duration: shown.duration, durationTyped: shown.durationTyped });
    if (preset) { const next = new URLSearchParams(params); next.delete("patient"); setParams(next, { replace: true }); }
    setPresetPatient(null);
    setDay(dateOf(a.startLocal));
    justSaved.mark(a.id);
    setRefreshKey((k) => k + 1);
  }

  return (
    <>
      <PageHeader title="Schedule appointment" description="Book a patient with a provider in an operatory. The system refuses any time the provider or operatory is already taken." />
      {canBook ? (
        <div className="alv-clinical__row-actions">
          <Button type="button" variant="primary" onClick={openBooking}>Book an appointment</Button>
        </div>
      ) : (
        <p className="alv-workspace__note">Your role can view the schedule but not book appointments.</p>
      )}
      <div role="status" className={confirmed ? "alv-schedule__result" : "alv-schedule__result-slot"}>
        {confirmed && (
          <>
            <strong>Appointment booked.</strong> {confirmed.patientName} with {confirmed.providerName} in {confirmed.operatoryName},{" "}
            {formatDateOnly(dateOf(confirmed.startLocal))} {timeOf(confirmed.startLocal)}–{timeOf(confirmed.endLocal)} ({confirmed.appointmentTypeName}).
          </>
        )}
      </div>

      <SidePanel open={canBook && booking} title="Book an appointment" onClose={() => setBooking(false)} returnFocusTo="alv-day-title">
        {canBook && booking && (
          <NewAppointmentPanel key={bookingKey} snapshot={options} initial={{ ...kept, patient: presetPatient }} onBooked={booked} />
        )}
      </SidePanel>

      <section className="alv-schedule__day" aria-labelledby="alv-day-title">
        <h2 id="alv-day-title" className="alv-workspace__section-title" tabIndex={-1}>Appointments on {formatDateOnly(day)}</h2>
        <div className="alv-schedule__day-controls">
          <FormField label="Day" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          <SelectField id={filterId} label="Provider" value={filterProvider} onChange={setFilterProvider} blank="All providers"
            options={options.providers.map((p) => ({ value: p.providerId, label: p.displayName }))} />
        </div>
        {dayFailed ? (
          <ErrorState title="Could not load the schedule" />
        ) : rows === null ? (
          <LoadingState label="Loading the schedule…" />
        ) : rows.length === 0 ? (
          <EmptyState title="Nothing booked" description="No appointments on this day for this selection." />
        ) : (
          <table className="alv-workspace__table">
            <caption className="alv-workspace__caption">Booked appointments, earliest first</caption>
            <thead>
              <tr><th scope="col">Time</th><th scope="col">Patient</th><th scope="col">Status</th><th scope="col">Provider</th><th scope="col">Operatory</th><th scope="col">Type</th></tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id} id={justSavedRowId(a.id)}>
                  {/* ALV-N021 A2 (F-069): each row opens the appointment in the calendar and the patient's record, and says where it stands */}
                  <td><Link to={`/calendar?day=${dateOf(a.startLocal)}&appointment=${a.id}`} aria-label={`${timeOf(a.startLocal)}–${timeOf(a.endLocal)}: open the appointment of ${a.patientName} in the calendar`}>{timeOf(a.startLocal)}–{timeOf(a.endLocal)}</Link>{justSaved.is(a.id) && <JustSavedLabel />}</td>
                  <td><Link to={`/patients/${a.patientId}`}>{a.patientName}</Link></td>
                  <td>{flowWord(a) ?? statusWord(a.status)}</td>
                  <td>{a.providerName}</td>
                  <td>{a.operatoryName}</td>
                  <td>{a.appointmentTypeName} ({a.durationMinutes} min)</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

function SelectField({ id, label, value, onChange, options, disabled, blank = "Choose…" }: {
  id: string; label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; disabled?: boolean; blank?: string;
}) {
  return (
    <div className="alv-form-field">
      <label htmlFor={id} className="alv-form-field__label">{label}</label>
      <select id={id} className="alv-form-field__input" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        <option value="">{blank}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}
