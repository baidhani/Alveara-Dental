import { useEffect, useId, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { boardDayFrom } from "./boardDay";
import { Button } from "../../components/Button";
import { ConcurrencyConflictBanner } from "../../components/ConcurrencyConflictBanner";
import { PageHeader } from "../../components/PageHeader";
import { ErrorState, LoadingState } from "../../components/StatePatterns";
import { useAuth } from "../../contexts/AuthContext";
import { isConcurrencyConflict } from "../../services/authApi";
import type { ConcurrencyConflictProblem } from "../../services/authApi";
import { getSchedulingSnapshot } from "../../services/configApi";
import type { SchedulingSnapshot } from "../../services/configApi";
import { dateOf, getAppointment } from "../../services/schedulingApi";
import type { Appointment, PatientFlowState } from "../../services/schedulingApi";
import { assignVisit, getAppointmentActions, getVisitBoard, keepDespiteBlock, moveVisit, undoCheckIn } from "../../services/visitsApi";
import type { VisitBoard, VisitCard } from "../../services/visitsApi";
import { addDays, dayLabel } from "../calendar/calendarLayout";
import { VisitCardView } from "./VisitCardView";
import { VisitCompleteDialog } from "./VisitCompleteDialog";
import { VisitReasonDialog } from "./VisitReasonDialog";
import type { ReasonOutcome } from "./VisitReasonDialog";
import { DONE_LABELS, STATE_LABELS, explainVisitRefusal } from "./visitLabels";
import { boardNowMs } from "./visitTime";
import { sessionNow, sessionToday, showInstant } from "../../time/practiceTime";
import "./FlowBoard.css";
import { useDateFormat } from "../../time/dateFormat";

const POLL_MS = 15_000;
const REQUEST_TIMEOUT_MS = 10_000;
const CLOCK_TICK_MS = 30_000;

type Load = { kind: "loading" } | { kind: "error" } | { kind: "loaded"; snapshot: SchedulingSnapshot };

const clock = (ms: number) => showInstant(ms, "time-seconds");   // ALV-N021 A3: the board's "now" in the practice zone

/**
 * ALV-011-C01: the live visit board - a shared view of where every patient is today and what happens next.
 *
 * - <b>Persisted truth only.</b> Every card comes from the server's stored state. After any change the board takes the server's answer and then re-reads the
 *   whole board; every 15 seconds (and when the tab becomes visible again) it re-reads it too, so what one person does shows for everyone. A read that fails or
 *   takes more than 10 seconds keeps the last good board on screen and says it is out of date, then tries again at the next refresh - it never blanks the board.
 * - <b>No silent overwrites.</b> Each move and each reassignment carries the version the card was read at; if someone else changed the visit first the shared
 *   conflict banner says so and nothing is applied. Reloading shows the current state.
 * - <b>Honest times.</b> Elapsed figures use the server's clock (moved forward by the time since the board was fetched), never the browser's clock itself.
 * - Buttons are offered only for the moves the server says come next AND this person's role may make; the server still decides every time.
 *   ALV-N021 A2: each card's buttons come from the server's per-user actions list on the board (no client-side rules); after a change the card takes this user's fresh
 *   list and the live region says what happened and who the visit now waits for.
 */
export function FlowBoardPage({ pollMs = POLL_MS }: { pollMs?: number }) {
  useDateFormat();
  const { hasPermission } = useAuth();
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [params] = useSearchParams();
  // ALV-N032 R02 (brief 5.1): a late notice opens the board on its own day via ?date=YYYY-MM-DD; anything else falls back to the session day
  const [day, setDay] = useState(() => boardDayFrom(params));
  const [board, setBoard] = useState<VisitBoard | null>(null);
  const [fetchedAt, setFetchedAt] = useState(0);
  const [outOfDate, setOutOfDate] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [clientNow, setClientNow] = useState(() => Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [conflict, setConflict] = useState<ConcurrencyConflictProblem | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const busy = useRef(false);
  const focusAfter = useRef<string | null>(null);
  /** ALV-N027 F5 part 16 (row 28b): where focus goes when the moved card is no longer on the board (its destination column heading, else the page heading). */
  const focusFallback = useRef<string | null>(null);
  const [completeFor, setCompleteFor] = useState<{ card: VisitCard; target: PatientFlowState } | null>(null);
  /** ALV-N027 F5 part 13 (row 28): the visit whose reason dialog is open (the card as it was when opened, used only if it has left the board). */
  const [reasonFor, setReasonFor] = useState<{ card: VisitCard; kind: "undo" | "keep" } | null>(null);
  const dateId = useId();

  useEffect(() => {
    const controller = new AbortController();
    getSchedulingSnapshot()
      .then((snapshot) => {
        if (controller.signal.aborted) return;
        setDay((d) => d || (sessionToday() ?? ""));   // ALV-N021 A3-R02: the session practice day, never the snapshot's zone
        setLoad({ kind: "loaded", snapshot });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoad({ kind: "error" });
      });
    return () => controller.abort();
  }, []);

  // read the board now, then again on a timer and whenever the tab comes back into view
  useEffect(() => {
    if (!day) return;
    let alive = true;
    let latest = 0;
    let inflight: AbortController | null = null;
    const read = () => {
      if (busy.current) return; // never re-read underneath a change that is being made
      inflight?.abort();
      const mine = ++latest;
      const controller = new AbortController();
      inflight = controller;
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      getVisitBoard(day, controller.signal)
        .then((b) => {
          if (!alive || mine !== latest) return;
          setBoard(b);
          setFetchedAt(Date.now());
          setOutOfDate(false);
        })
        .catch(() => {
          if (alive && mine === latest) setOutOfDate(true); // keep the last good board; say it is stale
        })
        .finally(() => clearTimeout(timer));
    };
    read();
    const poll = setInterval(() => { if (!document.hidden) read(); }, pollMs);
    const visible = () => { if (!document.hidden) read(); };
    document.addEventListener("visibilitychange", visible);
    return () => {
      alive = false;
      inflight?.abort();
      clearInterval(poll);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [day, refreshKey, pollMs]);

  useEffect(() => {
    const t = setInterval(() => setClientNow(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (focusAfter.current) {
      // the pressed button is gone or changed: keep keyboard focus on the visit, or (F5 part 16) on where it went, or on the page heading
      const target = document.getElementById(`visit-title-${focusAfter.current}`)
        ?? (focusFallback.current ? document.getElementById(focusFallback.current) : null) ?? document.querySelector<HTMLElement>(".alv-page-header__title");
      if (target && target.tabIndex < 0 && !target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target?.focus();
      focusAfter.current = null;
      focusFallback.current = null;
    }
  });

  if (load.kind === "loading") return <LoadingState label="Loading the visit board…" />;
  if (load.kind === "error") return <ErrorState title="Could not load the visit board" description="Check your connection and reload the page." />;
  const { snapshot } = load;
  // ALV-N021 A3-R02 (CR-1): one zone source - the session's practice zone; without it the board cannot tell which day it is
  const nowLocal = sessionNow();
  if (nowLocal === null) return <ErrorState title="Times cannot be shown" description="The practice time zone is not available, so the board cannot tell which day it is. Reload the page or sign in again." />;
  const today = dateOf(nowLocal);
  const refresh = () => setRefreshKey((k) => k + 1);
  const canMove = hasPermission("UpdateVisitFlow") || hasPermission("UpdateChairsideFlow");
  const shown = board && board.date === day ? board : null; // never show another day's board under this day's heading

  async function act(card: VisitCard, work: () => Promise<Appointment>, done: string, operatoryId?: string) {
    if (busy.current) return;
    const id = card.appointment.id;
    busy.current = true;
    setBusyId(id);
    setErrors((e) => ({ ...e, [id]: "" }));
    setConflict(null);
    try {
      const updated = await work();
      // ALV-N021 A2: the card's buttons must come from the server; take this user's fresh actions now (the board re-read follows) and announce who the visit waits for
      const actions = await getAppointmentActions(id).catch(() => null);
      setBoard((b) => (b ? { ...b, visits: b.visits.map((v) => (v.appointment.id === id ? { ...v, appointment: updated, readiness: null, actions } : v)) } : b));
      setAnnouncement(`${card.appointment.patientName} ${done}.${actions?.nextActorText ? ` ${actions.nextActorText}` : ""}`);
      focusAfter.current = id;
      busy.current = false;
      refresh(); // then take the whole board from the server
    } catch (err) {
      if (isConcurrencyConflict(err)) setConflict(err.body);
      else setErrors((e) => ({ ...e, [id]: explainVisitRefusal(err, { operatory: snapshot.operatories.find((o) => o.id === operatoryId)?.name }) }));
    } finally {
      busy.current = false;
      setBusyId(null);
    }
  }

  const onMove = (card: VisitCard, target: PatientFlowState) =>
    void act(card, () => moveVisit(card.appointment.id, target, card.appointment.rowVersion ?? ""), `is now ${DONE_LABELS[target] ?? target}`, card.appointment.visitOperatoryId ?? card.appointment.operatoryId);
  const onAssign = (card: VisitCard, providerId: string, operatoryId: string, reason: string | undefined) =>
    void act(card, () => assignVisit(card.appointment.id, providerId, operatoryId, card.appointment.rowVersion ?? "", reason),
      providerId !== card.appointment.providerId ? "was moved to another provider" : "was moved to another room", operatoryId);
  // ALV-N027 F5 part 13 (row 28): a reason action answers its dialog instead of writing to the card or the page. On success the board update is handed back,
  // so the card closes the dialog and applies it in one render; the effect above then focuses the visit's heading wherever the card now is.
  async function actForReason(card: VisitCard, work: () => Promise<Appointment>, done: string): Promise<ReasonOutcome> {
    if (busy.current) return { kind: "refused", text: "Another change is being saved. Try again in a moment." };
    const id = card.appointment.id;
    busy.current = true;
    setBusyId(id);
    try {
      const updated = await work();
      const actions = await getAppointmentActions(id).catch(() => null);
      return {
        kind: "done",
        apply: () => {
          setBoard((b) => (b ? { ...b, visits: b.visits.map((v) => (v.appointment.id === id ? { ...v, appointment: updated, readiness: null, actions } : v)) } : b));
          setAnnouncement(`${card.appointment.patientName} ${done}.${actions?.nextActorText ? ` ${actions.nextActorText}` : ""}`);
          focusAfter.current = id;
          refresh();
        },
      };
    } catch (err) {
      if (isConcurrencyConflict(err)) return { kind: "conflict", problem: err.body };
      return { kind: "refused", text: explainVisitRefusal(err, {}) };
    } finally {
      busy.current = false;
      setBusyId(null);
    }
  }
  const onReloadCard = async (card: VisitCard, code: string): Promise<"kept" | "gone"> => {
    const id = card.appointment.id;
    const [appointment, actions] = await Promise.all([getAppointment(id), getAppointmentActions(id)]);
    setBoard((b) => (b ? { ...b, visits: b.visits.map((v) => (v.appointment.id === id ? { ...v, appointment, actions } : v)) } : b));
    if (actions.actions.some((x) => x.code === code && x.enabled)) return "kept";
    refresh();
    return "gone";
  };
  const onUndoCheckIn = (card: VisitCard, reason: string) =>
    actForReason(card, () => undoCheckIn(card.appointment.id, reason, card.appointment.rowVersion ?? ""), "is no longer checked in");
  const onCheckoutRecorded = (card: VisitCard) => {
    const id = card.appointment.id;
    void getAppointmentActions(id).then((actions) => setBoard((b) => (b ? { ...b, visits: b.visits.map((v) => (v.appointment.id === id ? { ...v, actions } : v)) } : b))).catch(() => refresh());
  };
  const onComplete = (card: VisitCard, target: PatientFlowState) => {
    focusFallback.current = `flow-col-${target}`;
    return actForReason(card, () => moveVisit(card.appointment.id, target, card.appointment.rowVersion ?? ""), `is now ${DONE_LABELS[target] ?? target}`);
  };
  const onKeep = (card: VisitCard, reason: string) =>
    actForReason(card, () => keepDespiteBlock(card.appointment.id, reason, card.appointment.rowVersion ?? ""), "keeps the appointment despite the blocked time");

  const nowMs = shown ? boardNowMs(shown.serverNowUtc, fetchedAt, clientNow) : clientNow;
  const inChain = (v: VisitCard, s: string) => v.appointment.status === "Scheduled" && (v.appointment.flowState ?? "Scheduled") === s;
  const closed = shown?.visits.filter((v) => v.appointment.status !== "Scheduled") ?? [];
  const cardFor = (v: VisitCard) => (
    <li key={v.appointment.id}>
      <VisitCardView card={v} nowMs={nowMs} snapshot={snapshot} busy={busyId !== null} error={errors[v.appointment.id] || null}
        onMove={onMove} onAssign={onAssign} onAskReason={(card, kind) => setReasonFor({ card, kind })}
        onAskComplete={(card, target) => setCompleteFor({ card, target })} onCheckoutRecorded={onCheckoutRecorded} />
    </li>
  );

  // the dialog works on the visit as the board shows it now (a Reload or a re-read may have changed it)
  const reasonCard = reasonFor ? (shown?.visits.find((v) => v.appointment.id === reasonFor.card.appointment.id) ?? reasonFor.card) : null;
  const completeCard = completeFor ? (shown?.visits.find((v) => v.appointment.id === completeFor.card.appointment.id) ?? completeFor.card) : null;

  return (
    <div className="flow-board">
      {reasonFor && reasonCard && (
        <VisitReasonDialog key={`${reasonCard.appointment.id}-${reasonFor.kind}`} kind={reasonFor.kind} card={reasonCard} returnFocusTo={`visit-title-${reasonCard.appointment.id}`}
          onClose={() => setReasonFor(null)}
          onSubmit={(r) => (reasonFor.kind === "undo" ? onUndoCheckIn(reasonCard, r) : onKeep(reasonCard, r))}
          onReload={() => onReloadCard(reasonCard, reasonFor.kind === "undo" ? "undo_check_in" : "keep_despite_block")} />
      )}
      {completeFor && completeCard && (
        <VisitCompleteDialog key={completeCard.appointment.id} card={completeCard} returnFocusTo={`visit-title-${completeCard.appointment.id}`}
          onClose={() => setCompleteFor(null)} onConfirm={() => onComplete(completeCard, completeFor.target)} onReload={() => onReloadCard(completeCard, "complete")} />
      )}
      <PageHeader title="Visit board" description="Where every patient is today and what happens next. It refreshes on its own, so what one person does shows for everyone." />
      <div className="flow-toolbar" role="toolbar" aria-label="Board controls">
        <div className="flow-toolbar__group" role="group" aria-label="Move">
          <Button onClick={() => setDay(addDays(day, -1))} aria-label="Previous day">←</Button>
          <Button onClick={() => setDay(today)} disabled={day === today}>Today</Button>
          <Button onClick={() => setDay(addDays(day, 1))} aria-label="Next day">→</Button>
        </div>
        <div className="alv-form-field flow-toolbar__field">
          <label htmlFor={dateId} className="alv-form-field__label">Date</label>
          <input id={dateId} type="date" className="alv-form-field__input" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
        </div>
        <Button onClick={refresh}>Refresh now</Button>
      </div>

      <h2 className="alv-workspace__section-title" aria-live="polite">{dayLabel(day)}</h2>
      <p className="alv-workspace__note" role="status">
        {shown ? `Updated ${clock(fetchedAt)}.` : "Loading the board…"}
        {outOfDate && <strong className="flow-stale"> Could not refresh just now - this is the board as of {clock(fetchedAt)}. Trying again shortly.</strong>}
      </p>
      {!canMove && <p className="alv-workspace__note">You can see the board but your role cannot change it.</p>}
      <p className="alv-workspace__saved-slot" role="status">{announcement}</p>
      {conflict && <ConcurrencyConflictBanner problem={conflict} onReload={() => { setConflict(null); refresh(); }} />}

      {!shown ? (
        outOfDate ? <ErrorState title="Could not load the board" action={<Button onClick={refresh}>Retry</Button>} /> : <LoadingState label="Loading the visits…" />
      ) : (
        <>
          <div className="flow-columns">
            {shown.states.map((s) => {
              const here = shown.visits.filter((v) => inChain(v, s));
              return (
                <section key={s} className={`flow-column${here.length === 0 ? " flow-column--empty" : ""}`} aria-labelledby={`flow-col-${s}`}>
                  <h3 id={`flow-col-${s}`} className="flow-column__title" tabIndex={-1}>{STATE_LABELS[s]} <span className="flow-column__count">({here.length})</span></h3>
                  {here.length === 0 ? <p className="flow-column__empty">No patients</p> : <ul className="flow-list">{here.map(cardFor)}</ul>}
                </section>
              );
            })}
          </div>
          <section className="flow-closed" aria-labelledby="flow-closed-title">
            <h3 id="flow-closed-title" className="flow-column__title">Cancelled and no-show <span className="flow-column__count">({closed.length})</span></h3>
            <p className="alv-workspace__note">These no longer hold the time and are not part of the visit chain.</p>
            {closed.length === 0 ? <p className="flow-column__empty">None today</p> : <ul className="flow-list flow-list--closed">{closed.map(cardFor)}</ul>}
          </section>
        </>
      )}
    </div>
  );
}
