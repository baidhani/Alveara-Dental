import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

/**
 * ALV-N027 S3-11 (Amendment A4 R03, F5; owner rule 2026-11-29): wraps a dialog's form. When a failed submission puts a new message in it (an element with
 * role="alert", or one whose text changed), focus moves to the first invalid field if the form marks one (aria-invalid="true"), otherwise to the message itself
 * (made focusable). Focus never leaves the dialog: only elements inside this wrapper are considered. The form inside is not changed.
 */
export function FocusFirstError({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || typeof MutationObserver === "undefined") return;
    const seen = new Map<Element, string>();
    root.querySelectorAll('[role="alert"]').forEach((e) => seen.set(e, e.textContent ?? ""));
    const observer = new MutationObserver(() => {
      const fresh = Array.from(root.querySelectorAll<HTMLElement>('[role="alert"]')).filter((e) => (e.textContent ?? "") !== "" && seen.get(e) !== (e.textContent ?? ""));
      Array.from(root.querySelectorAll('[role="alert"]')).forEach((e) => seen.set(e, e.textContent ?? ""));
      if (fresh.length === 0) return;
      const invalid = root.querySelector<HTMLElement>('[aria-invalid="true"]');
      const target = invalid ?? fresh[0];
      if (!invalid && !target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus();
    });
    observer.observe(root, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, []);
  return <div ref={ref}>{children}</div>;
}
