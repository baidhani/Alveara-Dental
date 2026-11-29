import { useEffect, useRef } from "react";

/**
 * ALV-N027 S3-11 (A4 D-10): for a save whose answer does not name the new record (the caller only learns that it succeeded), `arm()` is called just before the save
 * with nothing else changed; the first id that then appears in `ids` is passed to `mark` (useJustSaved's). `disarm()` is called when the save is refused.
 */
export function useJustSavedNew(ids: readonly string[], mark: (id: string) => void) {
  const before = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!before.current) return;
    const added = ids.find((id) => !before.current!.has(id));
    if (added) { before.current = null; mark(added); }
  }, [ids, mark]);
  return {
    arm: () => { before.current = new Set(ids); },
    disarm: () => { before.current = null; },
  };
}
