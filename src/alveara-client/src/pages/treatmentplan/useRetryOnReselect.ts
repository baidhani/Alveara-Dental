import { useEffect, useRef, useState } from "react";

/**
 * ALV-N038 review finding 1: a plan's Activity and Versions panels stay mounted once opened, so a failed load would otherwise stay on screen even though its message says
 * "try again". Before N038, closing and reopening the section remounted it and so retried. This keeps that: when the panel's tab is deliberately selected again (it was
 * not selected, now it is) while the last load failed, `retry` is called and the returned attempt number goes up, which the panel's load effect depends on.
 * A focus move over the tab never selects it (manual activation), and a panel that loaded successfully is not reloaded by reselection.
 */
export function useRetryOnReselect(selected: boolean, failed: boolean, retry: () => void): number {
  const [attempt, setAttempt] = useState(0);
  const wasSelected = useRef(selected);
  useEffect(() => {
    if (selected && !wasSelected.current && failed) {
      retry();
      setAttempt((a) => a + 1);
    }
    wasSelected.current = selected;
    // `retry` is a fresh closure on each render; only a change of selection or of the failure state should run this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, failed]);
  return attempt;
}
