import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

/**
 * ALV-N027 S3-11 (Amendment A4 R03, F5; owner rules 2026-11-29): routing of a panel's EXISTING save messages while one of its dialogs is open.
 *
 * - A panel provides the scope (useDialogMessageScope + <DialogMessageScope>). A dialog in that panel declares itself open with useRoutedDialog(open).
 * - Every opening gets its own token. While a dialog is open the panel asks inDialog() at failure time: the failure is returned to the dialog's form (its own
 *   message slot) and a conflict is kept for THAT token only (dialogConflict), drawn inside the dialog with its Reload; the page stays quiet (dialogShown).
 * - Closing or unmounting releases the token (effect cleanup) and clears the dialog's state. A second dialog never inherits the first one's conflict.
 *   A conflict still held by the dialog that closed is handed back to the panel (onReleasedConflict), so normal page-level routing resumes with it.
 * - Nothing is module-level: all state belongs to the panel component that provides the scope.
 *
 * Used by the odontogram (rows 97, 99), patient safety (rows 104, 106) and treatment plans (rows 112, 114, 116).
 */
interface Router {
  open: (subject?: string | null) => number;
  close: (token: number) => void;
}

const RouterContext = createContext<Router | null>(null);

export function DialogMessageScope({ scope, children }: { scope: { router: Router }; children: ReactNode }) {
  return <RouterContext.Provider value={scope.router}>{children}</RouterContext.Provider>;
}

/** The panel side. `onReleasedConflict` receives a conflict that was still shown when its dialog closed. */
export function useDialogMessageScope<P>(onReleasedConflict: (problem: P) => void) {
  const current = useRef<number | null>(null);
  const next = useRef(0);
  const [openToken, setOpenToken] = useState<number | null>(null);
  const subjectRef = useRef<string | null>(null);   // F5 part 10: what the open dialog acts on (for example a record item id), for a Reload that must re-check it
  const [conflict, setConflictState] = useState<{ token: number; problem: P } | null>(null);
  const conflictRef = useRef<{ token: number; problem: P } | null>(null);
  const released = useRef(onReleasedConflict);
  released.current = onReleasedConflict;

  const router = useMemo<Router>(() => ({
    open: (subject?: string | null) => {
      const token = ++next.current;
      current.current = token;
      subjectRef.current = subject ?? null;
      conflictRef.current = null;
      setConflictState(null);
      setOpenToken(token);
      return token;
    },
    close: (token: number) => {
      if (current.current !== token) return;                            // a later dialog owns the scope now
      current.current = null;
      subjectRef.current = null;
      const held = conflictRef.current;
      conflictRef.current = null;
      setConflictState(null);
      setOpenToken(null);
      if (held && held.token === token) released.current(held.problem);
    },
  }), []);

  /** What the open dialog acts on, if it said (read at Reload time); null when none is open. */
  const dialogSubject = useCallback(() => subjectRef.current, []);
  /** True while a dialog of this panel is open (read at failure time). */
  const inDialog = useCallback(() => current.current !== null, []);
  /** Keeps a conflict for the dialog that is open now. */
  const setDialogConflict = useCallback((problem: P | null) => {
    const token = current.current;
    if (token === null) return;
    const value = problem === null ? null : { token, problem };
    conflictRef.current = value;
    setConflictState(value);
  }, []);

  return {
    router,
    inDialog,
    /** A dialog is open: the page shows no copy of its messages. */
    dialogShown: openToken !== null,
    dialogSubject,
    /** The open dialog's own conflict, or null. */
    dialogConflict: conflict && conflict.token === openToken ? conflict.problem : null,
    setDialogConflict,
  };
}

/** The dialog side: declare the dialog open while `open` is true (optionally naming what it acts on); closing or unmounting releases it. */
export function useRoutedDialog(open: boolean, subject?: string | null): void {
  const router = useContext(RouterContext);
  useEffect(() => {
    if (!open || !router) return;
    const token = router.open(subject);
    return () => router.close(token);
  }, [open, router, subject]);
}
