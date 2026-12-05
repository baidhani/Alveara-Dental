import { useEffect, useState } from "react";
import { getPatientTimeline } from "../../services/workQueueApi";
import type { TimelineEntry } from "../../services/workQueueApi";
import { actorWords, dueDetail, EVENT_LABEL, formatWhen } from "./followUpFormat";

/** ALV-N027 slice 5 Part D2 (F-136): what a recall-plan entry says - the field names only, never a value; a legacy change or a reset is generic. */
export function recallWords(e: TimelineEntry): string | null {
  if (e.eventKind === "RecallPlanReset") return "Recall plan reset to the practice default";
  if (e.eventKind !== "RecallPlanChanged") return null;
  return e.changedFields && e.changedFields.length > 0 ? `Recall plan changed (${e.changedFields.join(", ")})` : "Recall plan changed";
}
import "./followups.css";
import { useDateFormat } from "../../time/dateFormat";

/**
 * ALV-009-C01: everything that happened to one patient's follow-ups, newest first: who did what, to which task, and when (the reminder and the tasks the system made or closed are the system's own entries). It reloads
 * whenever <paramref name="version"/> changes (the panel changes it after every action), says it could not load rather than showing an empty timeline, and shows no task text beyond the title.
 */
export function PatientFollowUpTimeline({ patientId, version }: { patientId: string; version: number }) {
  useDateFormat();
  const [entries, setEntries] = useState<TimelineEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getPatientTimeline(patientId, controller.signal).then((e) => { setEntries(e); setFailed(false); }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [patientId, version]);

  return (
    <section aria-labelledby={`alv-fu-timeline-${patientId}`} className="alv-fu-timeline">
      <h3 id={`alv-fu-timeline-${patientId}`}>Timeline</h3>
      {failed && <p role="alert" className="alv-fu-error">Could not load the timeline. Do not assume nothing happened.</p>}
      {!failed && entries === null && <p role="status">Loading the timeline…</p>}
      {entries !== null && entries.length === 0 && <p className="alv-clinical__meta">Nothing has happened to this patient&apos;s follow-ups yet.</p>}
      {entries !== null && entries.length > 0 && (
        <ol className="alv-fu-history" aria-label="Follow-up timeline">
          {entries.map((e, i) => (
            <li key={`${e.taskId ?? "recall"}-${e.eventKind}-${e.occurredAtUtc}-${i}`}>
              {recallWords(e)
                ? <><strong>{recallWords(e)}</strong> by {actorWords(e.actorName, e.actorUserId)}, {formatWhen(e.occurredAtUtc)}</>
                : <><strong>{EVENT_LABEL[e.eventKind] ?? e.eventKind}</strong>: {e.taskTitle} by {actorWords(e.actorName, e.actorUserId)}, {formatWhen(e.occurredAtUtc)}
                  {dueDetail(e.detail) ? ` (${dueDetail(e.detail)})` : ""}</>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
