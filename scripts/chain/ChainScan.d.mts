// Types for ChainScan.mjs (ALV-N028 G9 R01, 14.e/14.f), used by src/alveara-client/chain/harness.ts.
export const BUDGET_MS: number;
export const LONG_OPERATIONS: [string, RegExp, string][];
export type Violation = { kind: string; where: string };
export type Timing = { method: string; url: string; ms: number };
export type Observation = { title: string; responsesScanned?: number; pagesScanned?: number; unreadBodies?: number; unread?: Unread[]; violations?: Violation[]; timings?: Timing[] };
export type StepRecord = {
  title: string; responsesScanned: number; pagesScanned: number; unreadBodies: number; unreadByClass: Record<UnreadClass, number>; violations14e: Violation[];
  timed: number; maxInteractiveMs: number; overBudget: { method: string; path: string; ms: number }[]; allowedLong: { method: string; path: string; ms: number; reason: string }[];
  pass14e: boolean; pass14f: boolean;
};
export function textHits(text: unknown): string[];
export function errorCodeOf(body: unknown): string | null;
export function patientNamesIn(value: unknown, into?: Set<string>): Set<string>;
export function urlNameHits(url: string, names: Set<string>): string[];
export function shownCodes(pageText: string, codes: Iterable<string>): string[];
export function safePath(url: string): string;
export function isInteractive(resourceType: string, url: string): boolean;
export function longOperation(method: string, url: string, list?: [string, RegExp, string][]): [string, RegExp, string] | null;
export function stepVerdict(obs: Observation, options?: { budgetMs?: number; longOps?: [string, RegExp, string][] }): StepRecord;
export function summarize(records: StepRecord[], executedTitles: string[]): { scan14e: { passed: boolean; detail: string }; timing14f: { passed: boolean; detail: string } };

export type UnreadClass = "request_failed" | "page_closed" | "discarded_by_navigation" | "empty_body" | "unexplained";
export type Unread = { cls: UnreadClass; method: string; path: string; status: number | null };
export const UNREAD_CLASSES: UnreadClass[];
export function classifyUnread(facts?: { failed?: boolean; pageClosed?: boolean; navigatedSince?: boolean; bodySize?: number | null }): UnreadClass;
export function errorCodesInSource(text: string): Set<string>;
export function serverErrorCodes(apiDir: string): Promise<Set<string>>;
