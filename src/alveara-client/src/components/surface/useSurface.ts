/**
 * ALV-N027 S3-11 (Amendment A4 R03, D-3, D-5, §2.2): the single "one surface at a time" coordinator.
 *
 * Each open surface registers an entry. `requestOpen` asks the open surface first: if it is dirty it shows its discard step, and the new surface opens
 * only after Discard; if it is clean it closes at once. `requestReplace` (non-modal context panels: Calendar, Visit Board) runs the same discard
 * decision but keeps the panel open, so the caller can swap the appointment or visit it shows.
 *
 * A module-level stack, not a React context: there is one application, and the components stay usable in isolated tests without a provider.
 */

export interface SurfaceEntry {
  id: string;
  /** Runs `then` at once when clean; when dirty, shows the discard step and runs `then` only if the user chooses Discard changes. */
  confirmDiscard: (then: () => void) => void;
  /** Closes the surface without asking (used after the discard decision). */
  close: () => void;
}

const stack: SurfaceEntry[] = [];

export function registerSurface(entry: SurfaceEntry): () => void {
  stack.push(entry);
  return () => {
    const i = stack.lastIndexOf(entry);
    if (i >= 0) stack.splice(i, 1);
  };
}

/** The surface currently on top, if any. */
export function activeSurface(): SurfaceEntry | null {
  return stack.length > 0 ? stack[stack.length - 1] : null;
}

/** Opens another surface: the open one is closed first (after the discard decision if it is dirty). */
export function requestOpen(open: () => void): void {
  const current = activeSurface();
  if (!current) { open(); return; }
  current.confirmDiscard(() => { current.close(); open(); });
}

/** Replaces the context of the open (non-modal) panel: the discard decision first if it is dirty; the panel stays open. */
export function requestReplace(replace: () => void): void {
  const current = activeSurface();
  if (!current) { replace(); return; }
  current.confirmDiscard(replace);
}

export function useSurface() {
  return { requestOpen, requestReplace, requestCloseActive };
}

/** Test support only: forget every registered surface between tests. */
export function resetSurfacesForTests(): void {
  stack.length = 0;
}

/**
 * A4 F2 (D-2, D-3): Cancel inside a form that sits in a surface goes through here, so it behaves exactly like Escape: it closes at once when clean and
 * asks the discard question when there is unsaved input. With no surface open it runs `fallback` (the form's own close).
 */
export function requestCloseActive(fallback?: () => void): void {
  const current = activeSurface();
  if (!current) { fallback?.(); return; }
  current.confirmDiscard(() => current.close());
}
