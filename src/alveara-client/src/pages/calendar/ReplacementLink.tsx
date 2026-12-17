import { useEffect, useState } from "react";
import { Button } from "../../components/Button";
import { dateOf, getAppointment, timeOf } from "../../services/schedulingApi";
import type { Appointment } from "../../services/schedulingApi";
import { formatDateOnly } from "../../components/dateOnly";
import { useDateFormat } from "../../time/dateFormat";

interface Props {
  appointment: Appointment;
  disabled?: boolean;
  /** Show the linked appointment in the drawer. */
  onOpen: (linked: Appointment) => void;
}

/**
 * ALV-N036 (brief rev3 section 7): the replacement link, both ways. A replaced original says "Replaced by <type> on <date time> with <provider>"; a replacement says "Replaces <type> on
 * <date time>". The button opens the other appointment in the drawer. Nothing is shown when there is no link; a failed read says so instead of guessing.
 */
export function ReplacementLink({ appointment: a, disabled, onOpen }: Props) {
  useDateFormat();   // U-113 (ALV-N028 preflight G4): re-render when the practice date format changes
  const linkedId = a.replacedByAppointmentId ?? a.replacesAppointmentId ?? null;
  const [linked, setLinked] = useState<Appointment | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setLinked(null); setFailed(false);
    if (!linkedId) return;
    const controller = new AbortController();
    getAppointment(linkedId, controller.signal).then(setLinked).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [linkedId]);
  if (!linkedId) return null;

  const by = !!a.replacedByAppointmentId;
  const label = by ? "Replaced by" : "Replaces";
  const text = linked
    ? `${linked.appointmentTypeName} on ${formatDateOnly(dateOf(linked.startLocal))} ${timeOf(linked.startLocal)}${by ? ` with ${linked.providerName}` : ""}`
    : failed ? "Could not load the linked appointment." : "Loading…";
  return (
    <div className="alv-form-answers__row" data-testid={by ? "replaced-by" : "replaces"}>
      <dt>{label}</dt>
      <dd>
        {text}{" "}
        {linked && <Button type="button" onClick={() => onOpen(linked)} disabled={disabled} data-action={by ? "open-replacement" : "open-original"}>
          {by ? "Open new appointment" : "Open original"}</Button>}
      </dd>
    </div>
  );
}
