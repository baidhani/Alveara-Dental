/**
 * ALV-N028 U-135 (owner Option A, 2026-12-15): the completion form's performed-time default and its conflict explanation. Pure functions only.
 *
 * The default no longer comes from the workstation clock, which may run behind or ahead of the server, and it is no longer cut DOWN to the second (an
 * acceptance recorded at hh:mm:21.400 and a form opened at hh:mm:21.900 used to propose hh:mm:21, which the server refuses). It is the later of the
 * server's time and the latest acceptance among the selected procedures, rounded UP to a whole second, and it is offered only when its practice-local
 * text maps back to exactly that instant (the server refuses local times that fall in a daylight-saving gap or overlap). Otherwise the person is asked to
 * enter the time. The server's performed-time rule is unchanged and still judges every submission.
 */
import type { CompletionReadiness } from "../../services/completionApi";
import { localInputText, toPracticeLocalInput } from "../../time/practiceTime";

const SECOND = 1000;
const DAY = 86_400_000;
const LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/** An instant rounded up to a whole second (a whole second stays as it is). */
export const ceilSecond = (ms: number): number => Math.ceil(ms / SECOND) * SECOND;

const localOf = (ms: number, zone: string): string | null => toPracticeLocalInput(ms, zone, { seconds: true });

/** The UTC offset of a zone at an instant, in ms (local wall clock minus UTC), or null when the zone cannot be used. */
function offsetAt(ms: number, zone: string): number | null {
  const local = localOf(Math.floor(ms / SECOND) * SECOND, zone);
  const m = local === null ? null : LOCAL.exec(local);
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)) - Math.floor(ms / SECOND) * SECOND;
}

/**
 * Every instant whose practice-local text (to the second) is `local`: one normally, none in a daylight-saving gap, two in an overlap. This mirrors the
 * server's practice-local validation, which accepts only the first case.
 */
export function instantsForLocal(local: string, zone: string): number[] {
  const text = localInputText(local, { seconds: true });
  const m = text === null ? null : LOCAL.exec(text);
  if (!m) return [];
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0));
  const offsets = new Set([wall - DAY, wall, wall + DAY].map((t) => offsetAt(t, zone)).filter((o): o is number => o !== null));
  const found = new Set<number>();
  const expected = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}`;
  for (const o of offsets) if (localOf(wall - o, zone) === expected) found.add(wall - o);
  return [...found].sort((a, b) => a - b);
}

/** The latest acceptance among the selected procedures (ms), or null when none of them carries one. */
export function latestAcceptance(readiness: CompletionReadiness, selected: ReadonlySet<string>): { at: number; itemNumber: number } | null {
  let latest: { at: number; itemNumber: number } | null = null;
  for (const item of readiness.items) {
    if (!selected.has(item.itemId) || !item.acceptedAtUtc) continue;
    const at = Date.parse(item.acceptedAtUtc);
    if (!Number.isNaN(at) && (latest === null || at > latest.at)) latest = { at, itemNumber: item.itemNumber };
  }
  return latest;
}

export type PerformedProposal = { value: string; problem: null } | { value: ""; problem: string };

export const ENTER_TIME = "Enter the time the procedure was performed.";
export const DST_TIME = "The suggested time falls in a daylight-saving change in the practice time zone, so it is not filled in. Enter the time the procedure was performed.";

/** The default: max(server time, latest selected acceptance), rounded up to a whole second, offered only if it round-trips through the practice-local form. */
export function proposePerformed(readiness: CompletionReadiness, selected: ReadonlySet<string>, zone: string | null): PerformedProposal {
  const server = readiness.serverTimeUtc ? Date.parse(readiness.serverTimeUtc) : NaN;
  if (!zone || Number.isNaN(server)) return { value: "", problem: ENTER_TIME };
  const accepted = latestAcceptance(readiness, selected);
  const proposed = ceilSecond(Math.max(server, accepted?.at ?? server));
  const local = localOf(proposed, zone);
  if (local === null || localInputText(local, { seconds: true }) === null) return { value: "", problem: ENTER_TIME };
  const back = instantsForLocal(local, zone);
  return back.length === 1 && back[0] === proposed ? { value: local, problem: null } : { value: "", problem: DST_TIME };
}

/**
 * Why a time the person entered is earlier than the acceptance of a selected procedure, or null when it is not (or cannot be judged here: an
 * incomplete text, or one in a daylight-saving gap or overlap, which the server explains itself). Nothing is changed for the person; they correct it.
 */
export function performedConflict(local: string, readiness: CompletionReadiness, selected: ReadonlySet<string>, zone: string | null): string | null {
  if (!zone) return null;
  const at = instantsForLocal(local, zone);
  const accepted = latestAcceptance(readiness, selected);
  if (at.length !== 1 || accepted === null || at[0] >= accepted.at) return null;
  const earliest = localOf(ceilSecond(accepted.at), zone);
  return `Procedure ${accepted.itemNumber} was recorded as accepted after the time entered, and a procedure cannot be performed before that. ` +
    `Change the performed time to ${earliest === null ? "a later time" : earliest.replace("T", " ")} or later, or unselect that procedure.`;
}
