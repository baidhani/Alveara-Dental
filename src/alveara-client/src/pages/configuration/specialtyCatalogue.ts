import { useCallback, useEffect, useRef, useState } from "react";
import { listProviderSpecialties } from "../../services/configApi";
import type { SpecialtyOption } from "../../services/configApi";

/**
 * ALV-N027 slice 6 Part B (Addendum 05 rev 4, section 6, R01 finding 5): the provider form's read of the server's specialty catalogue.
 * Each opening of the form starts its own read with its own AbortController; nothing is cached across openings. The form is in exactly one of
 * Loading, Ready (only after a valid answer) or Failed. An answer or failure for a read that was aborted or replaced is ignored.
 */
export type CatalogueState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ready"; entries: SpecialtyOption[] }
  | { kind: "failed" };

export const CATALOGUE_FAILED = "The list of specialties could not be loaded. Try again, or close the form and open it again.";
export const CUSTOM_CODE = "CUSTOM";

/**
 * A valid answer: a non-empty array; every entry has a non-empty string code and label and a boolean requiresText; codes are unique; and
 * exactly one entry, CUSTOM, has requiresText true. Anything else is null (treated as Failed).
 */
export function parseCatalogue(raw: unknown): SpecialtyOption[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const entries: SpecialtyOption[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) return null;
    const { code, label, requiresText } = item as Record<string, unknown>;
    if (typeof code !== "string" || code === "" || typeof label !== "string" || label === "" || typeof requiresText !== "boolean") return null;
    entries.push({ code, label, requiresText });
  }
  if (new Set(entries.map((e) => e.code)).size !== entries.length) return null;
  const withText = entries.filter((e) => e.requiresText);
  if (withText.length !== 1 || withText[0].code !== CUSTOM_CODE) return null;
  return entries;
}

export function useSpecialtyCatalogue() {
  const [state, setState] = useState<CatalogueState>({ kind: "idle" });
  const current = useRef<AbortController | null>(null);

  /** Starts a fresh read (on opening the form, or Try again); the previous read, if any, is aborted and its answer ignored. */
  const start = useCallback(() => {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setState({ kind: "loading" });
    listProviderSpecialties(controller.signal).then(
      (raw) => {
        if (current.current !== controller) return;
        const entries = parseCatalogue(raw);
        setState(entries ? { kind: "ready", entries } : { kind: "failed" });
      },
      (err: unknown) => {
        // An aborted read is not a failure and shows nothing; a refusal (ApiError), an unreachable server (TypeError) or anything else is Failed.
        if (current.current !== controller || controller.signal.aborted) return;
        console.warn("Reading the specialty catalogue failed", err instanceof Error ? err.name : typeof err);
        setState({ kind: "failed" });
      }
    );
  }, []);

  /** Closing the form aborts its read. */
  const stop = useCallback(() => {
    current.current?.abort();
    current.current = null;
    setState({ kind: "idle" });
  }, []);

  useEffect(() => () => current.current?.abort(), []);

  return { state, start, stop };
}
