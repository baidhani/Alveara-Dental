import { useCallback, useEffect, useRef, useState } from "react";

const JUST_SAVED_MS = 8000;

/**
 * ALV-N027 S3-11 (Amendment A4 R03, D-10): after a save the new or changed row is brought into view and labelled "Just saved" for a few seconds - a
 * text label, never colour alone. `mark(id)` is called with the saved record's id; `is(id)` tells a row to show the label (render <JustSavedLabel /> from JustSavedLabel.tsx).
 * The row element must carry `id={justSavedRowId(id)}` so it can be scrolled into view.
 */
export function useJustSaved() {
  const [id, setId] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  useEffect(() => {
    if (!id) return;
    const t = setTimeout(() => document.getElementById(justSavedRowId(id))?.scrollIntoView?.({ block: "nearest" }), 0);   // after the list has redrawn
    return () => clearTimeout(t);
  }, [id]);
  const mark = useCallback((saved: string | null | undefined) => {
    setId(saved ?? null);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setId(null), JUST_SAVED_MS);
  }, []);
  const is = useCallback((rowId: string) => id === rowId, [id]);
  return { mark, is };
}

export const justSavedRowId = (id: string) => `alv-saved-row-${id}`;
