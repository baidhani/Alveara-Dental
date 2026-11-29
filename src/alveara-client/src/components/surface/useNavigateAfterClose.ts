import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useUnsavedChangesRegistry } from "../../contexts/unsavedChangesStore";

/**
 * ALV-N027 S3-11 (Amendment A4, F4): navigate away once a panel's work is done. A panel still counts as unsaved in the step that closes it, so navigating in that
 * same step is stopped by the leave-page question (NavigationGuard). The returned function records where to go; the navigation happens once the panel is closed
 * (`open` false) and nothing on the page counts as unsaved any more.
 */
export function useNavigateAfterClose(open: boolean): (to: string) => void {
  const navigate = useNavigate();
  const anyDirty = useUnsavedChangesRegistry()?.anyDirty ?? false;
  const [to, setTo] = useState<string | null>(null);
  useEffect(() => {
    if (to === null || open || anyDirty) return;
    const timer = window.setTimeout(() => { setTo(null); navigate(to); }, 0);
    return () => window.clearTimeout(timer);
  }, [to, open, anyDirty, navigate]);
  return setTo;
}
