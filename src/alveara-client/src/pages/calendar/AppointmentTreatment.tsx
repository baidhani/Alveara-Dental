import { useEffect, useState } from "react";
import { ApiError } from "../../services/authApi";
import { getAppointmentTreatment } from "../../services/schedulingApi";
import type { BookableTreatment } from "../../services/schedulingApi";
import { bookableLabel } from "./bookableTreatmentText";

/** The data attribute each "Unlink {code}" button carries, so focus can return to it after Back. */
export const unlinkOpener = (itemId: string) => `[data-unlink-item="${itemId}"]`;

/**
 * ALV-N023 (owner decision OQ-1): the accepted procedures this appointment books, as the front desk may see them (code, description, tooth, plan reference - no plan title or diagnosis). A person who
 * manages appointments can remove one with a reason; the procedure is then not booked again, and its follow-up comes back. Unlinking never cancels the appointment.
 * ALV-N027 S3-11 (row 118b, U-078): "Unlink {code}" opens the drawer's unlink step (UnlinkTreatmentStep) instead of a form under the list; each button is named
 * with its own procedure, so several procedures stay distinct. `refresh` changes after an unlink so the list is read again.
 */
export function AppointmentTreatment({ appointmentId, canManage, disabled, refresh, onUnlink, focusItem, onFocused }: {
  appointmentId: string; canManage: boolean; disabled: boolean; refresh: number; onUnlink: (item: BookableTreatment) => void;
  /** After Back from an unlink step: a one-shot request naming the appointment and the treatment item (by id) whose "Unlink" gets focus once the list has been
   *  read again; the appointment heading if the item is no longer listed. Ignored for any other appointment. onFocused clears it. */
  focusItem?: { appointmentId: string; itemId: string } | null; onFocused?: () => void;
}) {
  const [items, setItems] = useState<BookableTreatment[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getAppointmentTreatment(appointmentId, controller.signal).then((r) => { setItems(r.items); setFailed(false); })
      .catch((err) => { if (!controller.signal.aborted) { setFailed(!(err instanceof ApiError && err.status === 403)); setItems([]); } });
    return () => controller.abort();
  }, [appointmentId, refresh]);

  // the list is read again after the step closed, so focus is applied once it has rendered (no timer); then the request is cleared
  useEffect(() => {
    if (!focusItem || (items === null && !failed)) return;
    if (focusItem.appointmentId !== appointmentId) { onFocused?.(); return; }          // the context changed before the list loaded: drop the request
    const target = document.querySelector<HTMLElement>(unlinkOpener(focusItem.itemId)) ?? document.getElementById("cal-drawer-title");
    target?.focus();
    onFocused?.();                                                                       // one shot: later reads of the list never move focus
  }, [focusItem, items, failed, onFocused, appointmentId]);

  if (failed) return <p className="alv-dx__message" role="alert">The treatment this appointment books could not be loaded.</p>;
  if (items === null || items.length === 0) return null;
  return (
    <section aria-label="Treatment this appointment books">
      <h4>Treatment this appointment books</h4>
      <ul>
        {items.map((t) => (
          <li key={t.itemId}>
            {bookableLabel(t)}{" "}
            {canManage && (
              <button type="button" className="btn btn-outline-secondary btn-sm" data-unlink-item={t.itemId} disabled={disabled} onClick={() => onUnlink(t)}>Unlink {t.procedureCode}</button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
