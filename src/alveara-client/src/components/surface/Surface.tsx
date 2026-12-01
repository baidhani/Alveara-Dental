import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { createPortal } from "react-dom";
import { Button } from "../Button";
import { useUnsavedChangesWarning } from "../../hooks/useUnsavedChangesWarning";
import { containTab, initialFocusTarget, restoreFocus } from "./focusTrap";
import { registerSurface } from "./useSurface";
import { useSurfaceFeedback } from "./SurfaceFeedback";
import "./Surface.css";

export interface SurfaceProps {
  open: boolean;
  title: string;
  description?: string;
  /** The form reports unsaved input; a close attempt then shows the discard step (D-3). When left out, the surface counts any edit the user makes
   *  inside it (an input or change event in its body) as unsaved input until it closes (A4 F2: forms that do not track their own dirty state). */
  dirty?: boolean;
  /** A save is pending: close, Escape and the backdrop are blocked (D-12). */
  busy?: boolean;
  /** Called only once the close is allowed: clean, or the user chose Discard changes. */
  onClose: () => void;
  footer?: ReactNode;
  children?: ReactNode;
  /** False only when the surface must stay open until its own content ends it (for example a one-time password shown once). Default true. */
  dismissible?: boolean;
  /** Element that gets the first focus instead of the D-4 default (ConfirmDialog: its Cancel button). */
  initialFocus?: RefObject<HTMLElement | null>;
  /** Element id focused on close when the opener is no longer on the page (D-4), for example the list heading. */
  returnFocusTo?: string;
}

interface InternalProps extends SurfaceProps {
  kind: "panel" | "dialog";
  modal: boolean;
  role: "dialog" | "alertdialog";
  width?: "normal" | "wide";
}

const DISCARD_TITLE = "Discard unsaved changes?";

/**
 * ALV-N027 S3-11 (Amendment A4 R03 §2): the one implementation behind SidePanel and ModalDialog. It renders into a portal on document.body, so a surface
 * never clips inside a scrolling list. One semantic surface at a time: the discard question is a STATE of this surface (its title, description and role
 * change), never a dialog nested inside it (CR-2).
 */
export function Surface(props: InternalProps) {
  const { open, title, description, dirty: reportedDirty, busy = false, onClose, footer, children, dismissible = true, initialFocus, returnFocusTo, kind, modal, role, width = "normal" } = props;
  const titleId = useId();
  const descId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const resumeFocusRef = useRef<HTMLElement | null>(null);
  // ALV-N027 S3-11 (found in A4 F2c): the opener is read while the surface renders open, BEFORE its children mount - a child with autoFocus (EntryForm's Name)
  // takes focus during the commit, ahead of the layout effect below, and would otherwise be remembered as the opener.
  const wasOpenRef = useRef(false);
  const openingFocusRef = useRef<HTMLElement | null>(null);
  if (open && !wasOpenRef.current) openingFocusRef.current = typeof document !== "undefined" && document.activeElement instanceof HTMLElement ? document.activeElement : null;
  wasOpenRef.current = open;
  const [discardThen, setDiscardThen] = useState<(() => void) | null>(null);
  const [touched, setTouched] = useState(false);
  // ALV-N027 S3-11 (found in A4 F2d): the first edit is noted in a ref at once and in state only after the event is over. Setting state DURING the body's
  // "input" event made the surface dirty, its unsaved-changes registration re-rendered every registry user - the form too - before the select's "change"
  // event, and React put the controlled select back to its old value: the first choice made from a list in a panel was lost. The ref keeps the discard
  // question exact meanwhile.
  const touchedNow = useRef(false);
  const markTouched = useCallback(() => {
    if (touchedNow.current) return;
    touchedNow.current = true;
    setTimeout(() => { if (touchedNow.current) setTouched(true); }, 0);
  }, []);
  const dirty = reportedDirty ?? touched;
  const discarding = discardThen !== null;
  const isolated = open && (modal || discarding);
  const feedback = useSurfaceFeedback();   // P-4: a page-level save failure is repeated where the user can see and act on it

  // Latest values for the handlers registered once per open.
  const live = useRef({ dirty, busy, onClose, dismissible, tracksInput: reportedDirty === undefined });
  live.current = { dirty, busy, onClose, dismissible, tracksInput: reportedDirty === undefined };

  useUnsavedChangesWarning(open && dirty);

  const confirmDiscard = useCallback((then: () => void) => {
    if (!live.current.dirty && !(live.current.tracksInput && touchedNow.current)) { then(); return; }
    resumeFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDiscardThen(() => then);
  }, []);

  const requestClose = useCallback(() => {
    const { busy: b, dismissible: d } = live.current;
    if (b || !d) return;
    confirmDiscard(() => live.current.onClose());
  }, [confirmDiscard]);

  // Background isolation (D-6): everything else on the page is inert and does not scroll, for modal surfaces and during the discard step.
  // Declared BEFORE the focus effect: React runs layout cleanups in declaration order, so the page is no longer inert when focus goes back to the opener
  // (a browser cannot focus an element inside an inert subtree).
  useLayoutEffect(() => {
    if (!isolated) return;
    const host = rootRef.current?.closest("[data-surface-host]");
    const others = Array.from(document.body.children).filter((el) => el !== host && !el.hasAttribute("inert")) as HTMLElement[];
    others.forEach((el) => el.setAttribute("inert", ""));
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { others.forEach((el) => el.removeAttribute("inert")); document.body.style.overflow = overflow; };
  }, [isolated]);

  // Remember the opener, move focus in (D-4), and give it back on close.
  useLayoutEffect(() => {
    if (!open) return;
    openerRef.current = openingFocusRef.current ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    openingFocusRef.current = null;
    const root = rootRef.current;
    if (root) (initialFocus?.current ?? initialFocusTarget(root, titleRef.current))?.focus();
    const opener = openerRef.current;
    return () => restoreFocus(opener, returnFocusTo);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- runs once per opening; the focus targets are read at that moment

  // One surface at a time (D-5): register while open.
  useEffect(() => {
    if (!open) return;
    return registerSurface({ id: titleId, confirmDiscard, close: () => live.current.onClose() });
  }, [open, titleId, confirmDiscard]);

  // Entering the discard step focuses Keep editing. Leaving it: Keep editing restores the field that had focus (the form is visible again, values intact).
  // ALV-N027 F5 part 16 (owner 2026-11-30): Discard changes never restores focus into the discarded form - the caller's action owns where focus goes (a step's
  // Back: the action that opened it; a close: the opener, via the close cleanup; a context replacement: the new context). This effect runs after the caller's
  // own focus effects of the same commit, so it only steps in when no connected element outside the vanished question received focus: then the surface title,
  // never an arbitrary first field.
  const wasDiscarding = useRef(false);
  const leftBy = useRef<"keep" | "discard">("keep");
  useEffect(() => {
    if (discarding) { keepRef.current?.focus(); wasDiscarding.current = true; return; }
    if (!wasDiscarding.current) return;
    wasDiscarding.current = false;
    const root = rootRef.current;
    if (!root) return;                                // closed: the close cleanup gives focus back to the opener
    if (leftBy.current === "discard") {
      const active = document.activeElement;
      const landed = active instanceof HTMLElement && active !== document.body && active.isConnected;
      if (!landed) titleRef.current?.focus();
      return;
    }
    const back = resumeFocusRef.current;
    if (back && back.isConnected && root.contains(back)) back.focus();
    else initialFocusTarget(root, titleRef.current)?.focus();
  }, [discarding]);
  useEffect(() => { if (!open) { setDiscardThen(null); setTouched(false); touchedNow.current = false; } }, [open]);

  // Escape reaches an isolated surface even if focus has slipped outside it (inside it, the surface's own handler answers first).
  useEffect(() => {
    if (!isolated) return;
    const onDocKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || rootRef.current?.contains(e.target as Node)) return;
      if (discardThen !== null) { leftBy.current = "keep"; setDiscardThen(null); } else requestClose();
    };
    document.addEventListener("keydown", onDocKey);
    return () => document.removeEventListener("keydown", onDocKey);
  }, [isolated, discardThen, requestClose]);

  if (!open) return null;

  const keepEditing = () => { leftBy.current = "keep"; setDiscardThen(null); };
  const discard = () => { const then = discardThen; leftBy.current = "discard"; setDiscardThen(null); then?.(); };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") { e.stopPropagation(); if (discarding) keepEditing(); else requestClose(); return; }
    if ((modal || discarding) && rootRef.current) containTab(e, rootRef.current);
  };

  const classes = ["alv-surface", `alv-surface--${kind}`, width === "wide" ? "alv-surface--wide" : null, discarding ? "alv-surface--discarding" : null].filter(Boolean).join(" ");
  const shownTitle = discarding ? DISCARD_TITLE : title;
  const shownDescription = discarding ? `The changes you made in "${title}" will be lost.` : description;

  return createPortal(
    <div data-surface-host="">
      {isolated && <div className="alv-surface__backdrop" aria-hidden="true" onClick={discarding ? undefined : requestClose} />}
      <div ref={rootRef} className={classes} role={discarding ? "alertdialog" : role} aria-modal={isolated ? true : undefined}
        aria-labelledby={titleId} aria-describedby={shownDescription ? descId : undefined} onKeyDown={onKeyDown}>
        <header className="alv-surface__header">
          <h2 id={titleId} ref={titleRef} tabIndex={-1} className="alv-surface__title">{shownTitle}</h2>
          {shownDescription && <p id={descId} className="alv-surface__description">{shownDescription}</p>}
        </header>
        <div className="alv-surface__body" hidden={discarding}
          onInput={reportedDirty === undefined ? markTouched : undefined} onChange={reportedDirty === undefined ? markTouched : undefined}>{modal && feedback && <div className="alv-surface__feedback">{feedback}</div>}{children}</div>
        {discarding ? (
          <div className="alv-surface__footer">
            <Button ref={keepRef} type="button" onClick={keepEditing}>Keep editing</Button>
            <Button type="button" variant="danger" onClick={discard}>Discard changes</Button>
          </div>
        ) : footer ? <div className="alv-surface__footer">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}
