import { ApiError } from "./authApi";

/**
 * ALV-N034 (brief rev4 section 3, "Save-outcome reconciliation"): what a failed configuration save means, and what the wizard does about it.
 * The APIs are unchanged; only staff creation carries an Idempotency-Key. Every other create is protected by a uniqueness 409, every replace by its
 * row version (availability: revision). So after a save whose outcome is not definite, the wizard reloads with the existing GET route and compares
 * BEFORE any retry is offered. Used only inside the wizard (see SaveGuardContext); manual Practice Configuration keeps its current behaviour.
 *
 * Failure modes handled: no response / network error / timeout / 5xx (unknown), *_name_taken / provider_exists / username_taken (key conflict),
 * stale row version or revision (stale). Not handled: a reload that itself fails - reported as "not confirmed" so the next Save runs the check again.
 */
export type SaveFailure = "refused" | "unknown" | "keyConflict" | "stale";

const KEY_CONFLICT_CODES = new Set(["staff_name_taken", "location_name_taken", "operatory_name_taken", "appointment_type_name_taken", "provider_exists", "username_taken"]);
const STALE_CODES = new Set(["concurrency_conflict", "stale_revision", "availability_revision_stale", "revision_conflict"]);

export function classifySaveFailure(err: unknown): SaveFailure {
  if (!(err instanceof ApiError)) return "unknown";                       // fetch rejected: dropped connection, abort, timeout
  if (err.status >= 500 || err.status === 408) return "unknown";
  if (err.status === 409 && KEY_CONFLICT_CODES.has(err.code)) return "keyConflict";
  if (err.status === 409 && (STALE_CODES.has(err.code) || err.body.error === "concurrency_conflict")) return "stale";
  return "refused";
}

const norm = (v: unknown) => (v === undefined || v === "" ? null : v);

/** Field-by-field equality of what was sent against what the server now holds; returns the differing field names. */
export function differingFields(submitted: Record<string, unknown>, server: Record<string, unknown>): string[] {
  return Object.keys(submitted).filter((k) => JSON.stringify(norm(submitted[k])) !== JSON.stringify(norm(server[k])));
}

/** A same-name record (create) or a record changed elsewhere (PUT): never shown as saved, nothing written. */
export class SaveConflictError extends ApiError {
  differences: { field: string; existing: unknown; yours: unknown }[];
  constructor(message: string, differences: { field: string; existing: unknown; yours: unknown }[]) {
    super(409, "save_conflict", message, { error: "save_conflict" });
    this.differences = differences;
  }
}

/** Create only: the reload shows the first save did not happen; the next Save is the first real write. */
export class SaveNotConfirmedError extends ApiError {
  constructor(message: string) {
    super(0, "save_not_confirmed", message, { error: "save_not_confirmed" });
  }
}

export interface ReconcileSpec<T> {
  kind: "create" | "update";
  noun: string;
  /** The natural key shown to the owner (a name), or for a PUT a short description. */
  label: string;
  /** Every field the save sent, named as the record returned by the reload names it. */
  submitted: Record<string, unknown>;
  /** Re-reads the step's data with its existing GET route. */
  reload: () => Promise<T[]>;
  /** Finds the record by natural key (create) or id (update). */
  find: (rows: T[]) => T | undefined;
}

function show(v: unknown): string {
  const n = norm(v);
  return n === null ? "(blank)" : typeof n === "object" ? JSON.stringify(n) : String(n);
}

function log(outcome: string, errorClass: string, noun: string): void {
  // Brief: every reconcile outcome other than "saved" is logged with an error class.
  console.warn(JSON.stringify({ level: "warn", service: "client", event: "setup_save_reconciled", outcome, error_class: errorClass, context: { noun } }));
}

/**
 * Runs one save. On a definite answer it behaves exactly like the save. Otherwise it reloads and compares first:
 * confirmed save -> resolves with the reloaded record; conflict -> SaveConflictError; not found -> SaveNotConfirmedError; refused -> the original error.
 */
/**
 * An outcome still unknown because the reload failed too. While one is pending for a noun, the next Save sends NO write: it retries the reload
 * and compares against the ORIGINAL submission. It clears once the outcome is definite (saved, conflict, or not found).
 */
export interface PendingCheck {
  current: Map<string, { spec: ReconcileSpec<object>; err: unknown }>;
}

export async function reconcileSave<R, T extends object>(save: () => Promise<R>, spec: ReconcileSpec<T>, pending?: PendingCheck): Promise<R | T> {
  const key = `${spec.kind}:${spec.noun}`;
  const held = pending?.current.get(key);
  if (held) return check(held.spec as unknown as ReconcileSpec<T>, held.err, key, pending);
  try {
    return await save();
  } catch (err) {
    if (classifySaveFailure(err) === "refused") throw err;
    return check(spec, err, key, pending);
  }
}

async function check<T extends object>(spec: ReconcileSpec<T>, err: unknown, key: string, pending?: PendingCheck): Promise<T> {
  {
    const failure = classifySaveFailure(err);
    const errorClass = failure === "unknown" ? "SaveOutcomeUnknown" : failure === "stale" ? "StaleOnSave" : "KeyConflictOnSave";
    let rows: T[];
    try {
      rows = await spec.reload();
    } catch (reloadErr) {
      log("reload_failed", reloadErr instanceof ApiError ? `ReloadFailed:${reloadErr.status}` : "ReloadUnreachable", spec.noun);
      pending?.current.set(key, { spec: spec as unknown as ReconcileSpec<object>, err });
      throw new SaveNotConfirmedError(`Could not check whether the ${spec.noun} was saved. Check your connection, then save again; it is checked first and nothing is sent until then.`);
    }
    pending?.current.delete(key);
    const match = spec.find(rows);
    if (!match) {
      if (spec.kind === "create" && failure === "unknown") {
        log("not_found", errorClass, spec.noun);
        throw new SaveNotConfirmedError(`The ${spec.noun} was not saved. You can save it again.`);
      }
      throw err; // a key conflict on a record this list cannot show, or a PUT on a record that is gone: the server's own answer stands
    }
    const diffs = differingFields(spec.submitted, match as Record<string, unknown>);
    if (diffs.length === 0) {
      log("confirmed_save", errorClass, spec.noun);
      return match;
    }
    log("conflict", errorClass, spec.noun);
    const differences = diffs.map((field) => ({ field, existing: (match as Record<string, unknown>)[field], yours: spec.submitted[field] }));
    const detail = differences.map((d) => `${d.field}: saved ${show(d.existing)}, yours ${show(d.yours)}`).join("; ");
    const lead = spec.kind === "create"
      ? `${/^[aeiou]/i.test(spec.noun) ? "An" : "A"} ${spec.noun} named ${spec.label} already exists with different details. Nothing was saved.`
      : `This ${spec.noun} was changed elsewhere. Nothing was overwritten.`;
    throw new SaveConflictError(`${lead} ${detail}. Keep the existing one, edit it after reloading, or change the name.`, differences);
  }
}
