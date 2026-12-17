import { useCallback, useEffect, useId, useRef, useState } from "react";
import { requestReplace } from "../../components/surface/useSurface";
import type { FormEvent, KeyboardEvent } from "react";
import { Button, ButtonLink } from "../../components/Button";
import { ConcurrencyConflictBanner } from "../../components/ConcurrencyConflictBanner";
import type { SchedulingSnapshot } from "../../services/configApi";
import { ApiError, isConcurrencyConflict } from "../../services/authApi";
import type { ConcurrencyConflictProblem } from "../../services/authApi";
import {
  cancelAppointment, cancelCategoryLabel, dateOf, getAppointment, getAppointmentHistory, markNoShow, replaceAppointment, rescheduleAppointment, timeOf, updateAppointmentNotes,
} from "../../services/schedulingApi";
import type { Appointment, AppointmentEvent, BookableTreatment } from "../../services/schedulingApi";
import { assignVisit, getAppointmentActions, keepDespiteBlock, moveVisit, undoCheckIn } from "../../services/visitsApi";
import type { AppointmentActions, VisitAction } from "../../services/visitsApi";
import { AssignPanel } from "../flow/AssignPanel";
import { AppointmentHistory } from "./AppointmentHistory";
import { AppointmentTreatment, unlinkOpener } from "./AppointmentTreatment";
import { UnlinkTreatmentStep } from "./UnlinkTreatmentStep";
import { CheckoutPanel } from "../flow/CheckoutPanel";
import { ReasonForm } from "../flow/ReasonForm";
import { flowWord, statusWord } from "./calendarLayout";
import { CancelForm } from "./CancelForm";
import { explainRefusal } from "./explainRefusal";
import type { Placement } from "./PlacementFields";
import { RescheduleStep } from "./RescheduleStep";
import { ReplaceStep } from "./ReplaceStep";
import { ReplacementLink } from "./ReplacementLink";
import { CompleteStep, COMPLETE_KEEP_ID } from "./CompleteStep";
import { showInstant } from "../../time/practiceTime";
import { useDateFormat } from "../../time/dateFormat";
import { formatDateOnly } from "../../components/dateOnly";

interface Props {
  appointment: Appointment;
  snapshot: SchedulingSnapshot;
  /** May edit the appointment's note (the only change not decided by the server's actions list). */
  canManage: boolean;
  /** Kept for the page's interface; the no-show rule now comes with the server's actions. */
  nowLocal?: string;
  onChanged: (appointment: Appointment) => void;
  /** ALV-N021 A2: open the booking drawer for this patient again (offered by the server as "rebook" on a cancelled or no-show appointment). */
  onRebook?: (appointment: Appointment) => void;
  /** ALV-N027 F5 part 13 (row 25): whether a reason step holds unsaved input and whether a change is being saved, so the drawer can ask before discarding and
   *  block closing, Back and switching appointments while it saves. */
  onStateChange?: (state: { appointmentId: string; dirty: boolean; busy: boolean }) => void;
}

type Mode = "details" | "reschedule" | "cancel" | "undo" | "keep" | "assign" | "complete" | "unlink" | "replace";
/** ALV-N027 F5 part 13 (A4 R03 D-5, row 25): the reason flows are steps of the drawer; each is tied to the server action that offers it. F5 part 16 (U-071):
 *  Reschedule and Complete visit are steps too; Change provider or room is tied to whichever of its two actions opened it. One step at a time, no stacked modal. */
// row 118b (U-078): unlinking a booked procedure is a step too; it is not a server visit action, so its code only marks the step
const STEP_CODE: Partial<Record<Mode, string>> = { cancel: "cancel", undo: "undo_check_in", keep: "keep_despite_block", reschedule: "reschedule", complete: "complete", unlink: "unlink_treatment", replace: "replace" };
type AssignCode = "reassign_provider" | "change_room";

/** Whether a placement differs from where the appointment is now (a duration typed counts: it would change the booking). */
const placementDiffers = (next: Placement, now: Placement) =>
  next.providerId !== now.providerId || next.operatoryId !== now.operatoryId || next.date !== now.date || next.time !== now.time || next.duration.trim() !== "";


/** Visit moves and visit-level changes (the "Patient flow" group); booking changes are a separate group. */
const FLOW_CODES = new Set(["confirm", "check_in", "mark_ready", "seat", "start_treatment", "end_treatment", "complete", "undo_check_in", "keep_despite_block"]);
const DONE: Record<string, string> = {
  confirm: "Confirmed.", check_in: "Patient checked in.", mark_ready: "Marked ready.", seat: "Patient seated.", start_treatment: "Treatment started.",
  end_treatment: "Treatment ended; ready for checkout.", complete: "Visit completed.",
};

/**
 * ALV-004-C01: one appointment in the drawer - details, history and the changes that can be made to it, each carrying the version this panel loaded (a change
 * someone else made first is refused and reported, never applied on top). Cancelled and no-show appointments stay readable with their category, who/when and history.
 *
 * ALV-N021 A2: every button comes from the server's list of actions for the signed-in user (GET appointments/{id}/actions) - the same list the Visit board uses -
 * so the calendar and the board can never offer different things. A blocked action stays visible but disabled with the server's reason. Moves go through the one
 * visit path (no STORY-011 shortcuts); cancel asks for a category; provider/room changes move the booking. The panel says who the visit waits for.
 */
export function AppointmentPanel({ appointment, snapshot, canManage, onChanged, onRebook, onStateChange }: Props) {
  useDateFormat();
  const [current, setCurrent] = useState(appointment);
  const [actions, setActions] = useState<AppointmentActions | null>(null);
  const [actionsFailed, setActionsFailed] = useState(false);
  const [mode, setMode] = useState<Mode>("details");
  const [place, setPlace] = useState<Placement>(() => placementOf(appointment));
  const [note, setNote] = useState(appointment.notes ?? "");
  const [history, setHistory] = useState<AppointmentEvent[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [saved, setSaved] = useState<string | null>(null);
  const [conflict, setConflict] = useState<ConcurrencyConflictProblem | null>(null);
  const noteId = useId();
  const [reloadFailed, setReloadFailed] = useState(false);
  /** Where focus goes once the next render is on screen (a step heading, the details heading, or the action that opened a step): no timers. */
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);
  const [assignCode, setAssignCode] = useState<AssignCode>("reassign_provider");
  const stepCode = mode === "assign" ? assignCode : STEP_CODE[mode];
  // row 118b: the procedure whose unlink step is open, and a counter that makes the treatment list read itself again after an unlink
  const [unlinkItem, setUnlinkItem] = useState<BookableTreatment | null>(null);
  const [treatmentRefresh, setTreatmentRefresh] = useState(0);
  const [focusTreatmentItem, setFocusTreatmentItem] = useState<{ appointmentId: string; itemId: string } | null>(null);

  // ALV-N027 F5 part 13 regression: the drawer is told in the same event that changed the state (an input, a submit, Back, a success), never from an
  // after-paint effect - a key press straight after typing must already find the drawer dirty. The drawer keys this by appointment, so it cannot leak.
  // F5 part 16 (U-071 e): the open step's input and the inline Note are two separate parts of that answer; the latest of each is kept in a ref, so every
  // report (from either part, or busy) carries both at once.
  const live = useRef({ step: false, note: false, busy: false });
  const report = () => onStateChange?.({ appointmentId: current.id, dirty: live.current.step || live.current.note, busy: live.current.busy });
  const stepDirtyNow = (dirty: boolean) => { live.current.step = dirty; report(); };
  const noteDirtyNow = (dirty: boolean) => { if (live.current.note === dirty) return; live.current.note = dirty; report(); };
  const busyNow = (b: boolean) => { live.current.busy = b; setBusy(b); report(); };
  useEffect(() => {
    if (!pendingFocus) return;
    const target = document.querySelector<HTMLElement>(pendingFocus) ?? document.getElementById("cal-drawer-title") ?? document.querySelector<HTMLElement>(".alv-page-header__title");
    if (target && !target.hasAttribute("tabindex") && target.tabIndex < 0) target.setAttribute("tabindex", "-1");
    target?.focus();
    setPendingFocus(null);
  }, [pendingFocus, mode, current]);

  const version = current.rowVersion ?? "";
  useEffect(() => {
    const controller = new AbortController();
    getAppointmentHistory(current.id, controller.signal).then(setHistory).catch(() => { if (!controller.signal.aborted) setHistory([]); });
    getAppointmentActions(current.id, controller.signal)
      .then((x) => { setActions(x); setActionsFailed(false); })
      .catch(() => { if (!controller.signal.aborted) { setActions(null); setActionsFailed(true); } });
    return () => controller.abort();
  }, [current.id, version]);

  const adopt = (a: Appointment, message?: string) => {
    setFocusTreatmentItem(null);                                       // a pending row 118b focus request never outlives a change of the appointment
    setCurrent(a);
    setPlace(placementOf(a));
    setNote(a.notes ?? "");
    setMode("details");
    setLines([]);
    setConflict(null);
    setSaved(message ?? null);
    stepDirtyNow(false);
    noteDirtyNow(false);                 // the note now shows what is stored
    setReloadFailed(false);
    onChanged(a);
    // the button that was just used is gone or disabled, so keyboard focus would be lost: once the details are back on screen, focus the appointment's heading
    setPendingFocus("#cal-drawer-title");
  };

  async function run(action: () => Promise<Appointment>, message: string) {
    if (busy) return;
    busyNow(true);
    setLines([]);
    setSaved(null);
    try {
      const a = await action();
      const next = await getAppointmentActions(a.id).catch(() => null);   // announce who the visit waits for now (the effect also refreshes the list)
      adopt(a, next?.nextActorText ? `${message} ${next.nextActorText}` : message);
    } catch (err) {
      // the open form (reschedule, cancel, a reason) stays open so the user can try again
      if (isConcurrencyConflict(err)) setConflict(err.body);
      else if (err instanceof ApiError) {
        setLines(await explainRefusal(err, {
          provider: snapshot.providers.find((p) => p.providerId === place.providerId)?.displayName,
          operatory: snapshot.operatories.find((o) => o.id === place.operatoryId)?.name,
        }));
      } else setLines(["We could not confirm whether that was saved - the connection dropped. Reload to see the appointment as it is now, then try again."]);
    } finally {
      busyNow(false);
    }
  }

  async function reload() {
    const code = stepCode;
    if (!code) {
      try {
        adopt(await getAppointment(current.id));
      } catch {
        setLines(["Could not reload the appointment."]);
      }
      return;
    }
    // ALV-N027 F5 part 13 (row 25): Reload inside a reason step. Kept: the action is still offered, so the step stays with what was entered and now uses the
    // version just read. Gone: the action is no longer offered; back to the details, which show the appointment as it is now. Failed: said inside, Reload again.
    setReloadFailed(false);
    let fresh: Appointment;
    let offered: AppointmentActions;
    try {
      fresh = await getAppointment(current.id);
      offered = await getAppointmentActions(current.id);
    } catch {
      setConflict(null);
      setLines([]);
      setReloadFailed(true);
      setPendingFocus("#cal-step-reload");
      return;
    }
    setActions(offered);
    setActionsFailed(false);
    if (offered.actions.some((x) => x.code === code && x.enabled)) {
      setCurrent(fresh);
      setConflict(null);
      setLines([]);
      onChanged(fresh);
      setPendingFocus("#cal-step-title");
      return;
    }
    adopt(fresh, "The appointment changed meanwhile, so that action is no longer offered. It is shown as it is now.");
  }

  const press = (x: VisitAction) => {
    setLines([]); setSaved(null);
    if (x.code === "cancel" || x.code === "undo_check_in" || x.code === "keep_despite_block" || x.code === "reschedule" || x.code === "complete" || x.code === "replace") {
      stepDirtyNow(false); setConflict(null); setReloadFailed(false);
      setPendingFocus(x.code === "complete" ? `#${COMPLETE_KEEP_ID}` : "#cal-step-title");   // Complete: the safe action has the first focus
    }
    switch (x.code) {
      case "reschedule": setPlace(placementOf(current)); setMode("reschedule"); return;
      case "cancel": setMode("cancel"); return;
      case "replace": setMode("replace"); return;   // ALV-N036
      case "undo_check_in": setMode("undo"); return;
      case "keep_despite_block": setMode("keep"); return;
      case "complete": setMode("complete"); return;
      case "reassign_provider": case "change_room": enterAssign(x.code); return;
      case "no_show": void run(() => markNoShow(current.id, version), "Marked as a no-show."); return;
      default: if (x.targetState) { const t = x.targetState; void run(() => moveVisit(current.id, t, version), DONE[x.code] ?? "Saved."); }
    }
  };

  const submitReschedule = (event: FormEvent) => {
    event.preventDefault();
    if (!place.providerId || !place.operatoryId || !place.date || !place.time) { setLines(["Choose the provider, operatory, date and start time."]); return; }
    void run(() => rescheduleAppointment(current.id, {
      providerId: place.providerId, operatoryId: place.operatoryId, startLocal: `${place.date}T${place.time}`,
      durationMinutes: place.duration.trim() === "" ? null : Number(place.duration),
    }, version), "Appointment rescheduled.");
  };
  const submitNote = (event: FormEvent) => {
    event.preventDefault();
    void run(() => updateAppointmentNotes(current.id, note, version), "Note saved.");
  };

  const list = actions?.actions ?? [];
  const flowActions = list.filter((x) => FLOW_CODES.has(x.code));
  const bookingActions = list.filter((x) => x.code === "reschedule" || x.code === "replace" || x.code === "cancel" || x.code === "no_show");
  const canRebook = list.some((x) => x.code === "rebook");
  const canOpenPatient = list.some((x) => x.code === "open_patient");
  const allowProvider = list.some((x) => x.code === "reassign_provider");
  const allowRoom = list.some((x) => x.code === "change_room");
  const flow = current.flowState ?? "Scheduled";
  const flowLabel = flowWord(current);
  const noteDirty = note.trim() !== (current.notes ?? "").trim();
  const flagged = actions?.blockFlagged ?? current.blockFlagged ?? false;
  function enterUnlink(item: BookableTreatment) {
    setLines([]); setSaved(null); setConflict(null); setReloadFailed(false); stepDirtyNow(false);
    setUnlinkItem(item);
    setMode("unlink");
    setPendingFocus("#cal-step-title");
  }
  const clearTreatmentFocus = useCallback(() => setFocusTreatmentItem(null), []);
  const unlinked = (message: string) => {
    setMode("details"); setUnlinkItem(null); stepDirtyNow(false);
    setSaved(message);                                   // stored: a failed list refresh afterwards does not undo it
    setTreatmentRefresh((n) => n + 1);
    setPendingFocus("#cal-drawer-title");
  };
  function enterAssign(code: AssignCode) {
    setLines([]); setSaved(null); setConflict(null); setReloadFailed(false); stepDirtyNow(false);
    setAssignCode(code);
    setMode("assign");
    setPendingFocus("#cal-step-title");
  }
  const changePlace = (next: Placement) => { setPlace(next); stepDirtyNow(placementDiffers(next, placementOf(current))); };
  // ALV-N027 F5 part 13 (row 25): Back from a step asks first when something was entered (the drawer's discard step, as Escape and Close panel do); F5 part 16:
  // with nothing entered in the step it goes straight back (an edited Note elsewhere in the drawer is not discarded by Back). Discard clears the step's values
  // first. Focus then returns to the action that opened the step, or to the appointment heading if it is no longer offered.
  const stepBack = () => {
    if (busy) return;
    const opener = mode === "unlink" && unlinkItem ? unlinkOpener(unlinkItem.itemId) : mode === "assign" ? '[data-action="assign"]' : stepCode ? `[data-action="${stepCode}"]` : null;
    const backToItem = mode === "unlink" && unlinkItem ? { appointmentId: current.id, itemId: unlinkItem.itemId } : null;
    const leave = () => {
      setMode("details"); setLines([]); setConflict(null); setReloadFailed(false); setPlace(placementOf(current)); stepDirtyNow(false); setUnlinkItem(null);
      // row 118b: the treatment list is read again after the step, so it focuses its own "Unlink" once rendered
      if (backToItem) setFocusTreatmentItem(backToItem); else setPendingFocus(opener ?? "#cal-drawer-title");
    };
    if (live.current.step) requestReplace(leave); else leave();
  };
  // the Complete step holds nothing editable: Escape goes back to the details (and does nothing while the completion is sent) instead of closing the drawer
  const completeKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    if (!busy) stepBack();
  };

  const button = (x: VisitAction, primary: boolean) => {
    const hintId = `cal-${current.id}-${x.code}-blocked`;
    return (
      <span key={x.code} className="cal-panel__action">
        <Button variant={x.code === "cancel" ? "danger" : primary && x.enabled ? "primary" : undefined} disabled={busy || !x.enabled}
          aria-describedby={x.enabled ? undefined : hintId} data-action={x.code} onClick={() => press(x)}>{x.code === "cancel" ? "Cancel appointment" : x.label}</Button>
        {!x.enabled && x.blockedText && <span id={hintId} className="alv-workspace__note">{x.blockedText}</span>}
      </span>
    );
  };

  if (stepCode) {
    // ALV-N027 F5 part 13 (A4 R03 D-5, row 25): a reason step replaces the drawer's body; its messages are said once, inside it
    const messages = (
      <>
        {conflict && <ConcurrencyConflictBanner problem={conflict} onReload={() => void reload()} />}
        {reloadFailed && (
          <div className="alv-schedule__refusal" role="alert">
            <p>Could not reload the appointment. Check your connection and try again.</p>
            <Button type="button" id="cal-step-reload" onClick={() => void reload()}>Reload current version</Button>
          </div>
        )}
        {lines.length > 0 && <div className="alv-schedule__refusal" role="alert">{lines.map((l) => <p key={l}>{l}</p>)}</div>}
      </>
    );
    const when = `${formatDateOnly(dateOf(current.startLocal))} ${timeOf(current.startLocal)}–${timeOf(current.endLocal)}`;   // ALV-N027 slice 8 step 3a
    const assignTitle = `${allowProvider ? "Change provider or room" : "Change room"} for ${current.patientName}`;
    const heading = mode === "cancel" ? `Cancel the appointment for ${current.patientName}` : mode === "undo" ? `Undo check-in for ${current.patientName}`
      : mode === "keep" ? `Keep the appointment for ${current.patientName}` : mode === "reschedule" ? `Reschedule the appointment for ${current.patientName}`
      : mode === "assign" ? assignTitle : mode === "replace" ? `Replace the appointment for ${current.patientName}` : mode === "unlink" ? `Unlink ${unlinkItem?.procedureCode ?? ""} from this appointment` : `Complete the visit for ${current.patientName}`;
    const placed = mode === "reschedule" || mode === "assign" || mode === "complete" || mode === "unlink" || mode === "replace";
    return (
      <div className="cal-panel" onKeyDown={mode === "complete" ? completeKeys : undefined}>
        <h3 className="alv-workspace__section-title" id="cal-step-title" tabIndex={-1}>{heading}</h3>
        {/* where the appointment is now (after a Reload, the version just read) */}
        <p className="alv-workspace__note">{placed ? `Now ${when} (${current.durationMinutes} min) with ${current.providerName} in ${current.operatoryName}` : `${when} with ${current.providerName}`}</p>
        {mode === "cancel" && (
          <CancelForm busy={busy} onBack={stepBack} onDirtyChange={stepDirtyNow}
            onSubmit={(category, n) => void run(() => cancelAppointment(current.id, category, n, version), "Appointment cancelled.")}>{messages}</CancelForm>
        )}
        {mode === "undo" && (
          <ReasonForm title={`Undo check-in for ${current.patientName}`} explanation="The patient goes back to the state before check-in. The check-in stays in the history."
            submitLabel="Undo check-in" busy={busy} backLabel="Back to appointment" onDirtyChange={stepDirtyNow} onCancel={stepBack}
            onSubmit={(r) => void run(() => undoCheckIn(current.id, r, version), "Check-in undone.")}>{messages}</ReasonForm>
        )}
        {mode === "keep" && (
          <ReasonForm title={`Keep the appointment for ${current.patientName}`} explanation="The appointment stays where it is despite the provider's blocked time, and can be checked in."
            submitLabel="Keep appointment" busy={busy} backLabel="Back to appointment" onDirtyChange={stepDirtyNow} onCancel={stepBack}
            onSubmit={(r) => void run(() => keepDespiteBlock(current.id, r, version), "Appointment kept despite the blocked time.")}>{messages}</ReasonForm>
        )}
        {mode === "reschedule" && (
          <RescheduleStep snapshot={snapshot} values={place} onChange={changePlace} durationMinutes={current.durationMinutes} busy={busy}
            onSubmit={submitReschedule} onBack={stepBack}>{messages}</RescheduleStep>
        )}
        {mode === "replace" && (
          <ReplaceStep snapshot={snapshot} appointment={current} startPassed={Date.parse(current.startUtc) <= Date.now()} busy={busy} onBack={stepBack} onDirtyChange={stepDirtyNow}
            onSubmit={(input, key) => void run(async () => (await replaceAppointment(current.id, input, version, key)).original,
              "Appointment replaced. The new appointment is on the calendar; this one is kept as Replaced.")}>{messages}</ReplaceStep>
        )}
        {mode === "assign" && (
          <AssignPanel snapshot={snapshot} providerId={current.providerId} operatoryId={current.operatoryId} patientName={current.patientName}
            allowProvider={allowProvider} allowRoom={allowRoom} busy={busy} onCancel={stepBack} onDirtyChange={stepDirtyNow} backLabel="Back to appointment"
            onSave={(pr, o, r) => void run(() => assignVisit(current.id, pr, o, version, r), pr !== current.providerId ? "Provider changed." : "Room changed.")}>{messages}</AssignPanel>
        )}
        {mode === "unlink" && unlinkItem && (
          <UnlinkTreatmentStep key={`${current.id}:${unlinkItem.itemId}`} item={unlinkItem} busy={busy} onBusy={busyNow} onDirtyChange={stepDirtyNow}
            onBack={stepBack} onUnlinked={unlinked}>{messages}</UnlinkTreatmentStep>
        )}
        {mode === "complete" && (
          <CompleteStep patientName={current.patientName} busy={busy} onBack={stepBack}
            onConfirm={() => void run(() => moveVisit(current.id, "Completed", version), DONE.complete)}>{messages}</CompleteStep>
        )}
      </div>
    );
  }

  return (
    <div className="cal-panel">
      <h3 className="alv-workspace__section-title" id="cal-drawer-title" tabIndex={-1}>{current.patientName}</h3>
      <p className="cal-panel__status">
        {/* ALV-N021 A2 (F-055): one chip for where the appointment stands - the visit's state once it has one, otherwise the booking's status */}
        {!flowLabel && <span className={`cal-badge cal-badge--${current.status.toLowerCase()}`}>{statusWord(current.status, current.cancelCategory)}</span>}
        {flowLabel && <span className={`cal-badge cal-badge--flow-${flow.toLowerCase()}`} data-testid="flow-badge">{flowLabel}</span>}
        {flagged && <span className="cal-badge cal-badge--blocked" data-testid="block-flag">Blocked time</span>}
      </p>
      <dl className="alv-form-answers">
        <div className="alv-form-answers__row"><dt>When</dt><dd>{formatDateOnly(dateOf(current.startLocal))} {timeOf(current.startLocal)}–{timeOf(current.endLocal)} ({current.durationMinutes} min)</dd></div>
        <div className="alv-form-answers__row"><dt>Provider</dt><dd>{current.providerName}</dd></div>
        <div className="alv-form-answers__row"><dt>Operatory</dt><dd>{current.operatoryName}</dd></div>
        <div className="alv-form-answers__row"><dt>Type</dt><dd>{current.appointmentTypeName}</dd></div>
        {flowLabel && current.flowChangedAtUtc && <div className="alv-form-answers__row"><dt>{flowLabel} at</dt><dd>{showInstant(current.flowChangedAtUtc)}</dd></div>}
        {current.status === "Cancelled" && (
          <>
            <div className="alv-form-answers__row"><dt>Why cancelled</dt><dd>{cancelCategoryLabel(current.cancelCategory)}{current.shortNotice ? " · short notice (under 24 hours)" : ""}</dd></div>
            {current.cancelReason && <div className="alv-form-answers__row"><dt>Note</dt><dd>{current.cancelReason}</dd></div>}
          </>
        )}
        <ReplacementLink appointment={current} disabled={busy} onOpen={(linked) => adopt(linked)} />   {/* ALV-N036 */}
        {current.statusChangedAtUtc && current.status !== "Scheduled" && <div className="alv-form-answers__row"><dt>{statusWord(current.status, current.cancelCategory)} at</dt><dd>{showInstant(current.statusChangedAtUtc)}</dd></div>}
      </dl>
      {current.status === "Scheduled" && actions?.nextActorText && <p className="cal-panel__next">{actions.nextActorText}</p>}

      <p className={saved ? "alv-workspace__saved" : "alv-workspace__saved-slot"} role="status">{saved}</p>
      {conflict && <ConcurrencyConflictBanner problem={conflict} onReload={() => void reload()} />}
      {lines.length > 0 && <div className="alv-schedule__refusal" role="alert">{lines.map((l) => <p key={l}>{l}</p>)}</div>}
      {actionsFailed && <p className="alv-workspace__note" role="alert">Could not load what you can do with this appointment. <Button onClick={() => void reload()}>Reload</Button></p>}

      {mode === "details" && (flowActions.length > 0 || allowProvider || allowRoom) && (
        <div className="cal-panel__actions" role="group" aria-label="Patient flow">
          {flowActions.map((x, i) => button(x, i === 0))}
          {(allowProvider || allowRoom) && (
            <Button data-action="assign" onClick={() => enterAssign(allowProvider ? "reassign_provider" : "change_room")} disabled={busy}>{allowProvider ? "Change provider or room" : "Change room"}</Button>
          )}
        </div>
      )}
      {mode === "details" && bookingActions.length > 0 && (
        <div className="cal-panel__actions" role="group" aria-label="Booking">{bookingActions.map((x) => button(x, false))}</div>
      )}

      {mode === "details" && (canRebook || canOpenPatient) && (
        <div className="cal-panel__actions" role="group" aria-label="Next steps">
          {canRebook && onRebook && <Button variant="primary" onClick={() => onRebook(current)}>Rebook</Button>}
          {canOpenPatient && <ButtonLink to={`/patients/${current.patientId}`}>Open patient</ButtonLink>}
        </div>
      )}

      {mode === "details" && current.status === "Scheduled" && flow === "CheckedOut" && (
        <CheckoutPanel appointmentId={current.id} patientName={current.patientName}
          onRecorded={() => void getAppointmentActions(current.id).then(setActions).catch(() => setActionsFailed(true))} />
      )}


      <form className="alv-workspace__form" onSubmit={submitNote} noValidate aria-label="Appointment note">
        <div className="alv-form-field">
          <label htmlFor={noteId} className="alv-form-field__label">Note</label>
          <textarea id={noteId} className="alv-form-field__input alv-form-inputs__textarea" rows={2} maxLength={1000} value={note} onChange={(e) => { setNote(e.target.value); noteDirtyNow(e.target.value.trim() !== (current.notes ?? "").trim()); }} disabled={busy || !canManage} />
        </div>
        {canManage && <div><Button type="submit" disabled={busy || !noteDirty}>Save note</Button></div>}
      </form>

      <AppointmentTreatment key={current.id} appointmentId={current.id} canManage={canManage} disabled={busy} refresh={treatmentRefresh} onUnlink={enterUnlink}
        focusItem={focusTreatmentItem} onFocused={clearTreatmentFocus} />   {/* ALV-N023 (OQ-1) */}
      <AppointmentHistory history={history} />
    </div>
  );
}

function placementOf(a: Appointment): Placement {
  return { providerId: a.providerId, operatoryId: a.operatoryId, date: dateOf(a.startLocal), time: timeOf(a.startLocal), duration: "" };
}
