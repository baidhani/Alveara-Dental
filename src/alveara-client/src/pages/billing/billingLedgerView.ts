import type { AllocationInput, BillingAccount, BillingEntry, BillingEntryStanding } from "../../services/billingApi";
import { formatMoney, isChargeable } from "../../services/billingApi";
import { showInstant } from "../../time/practiceTime";
import { MONEY_FORMAT_MESSAGE, parseMoney } from "./moneyInput";

export interface OpenCharge {
  entryNumber: number;
  label: string;
  open: number;
}

/** What the server says an entry stands for now (reversed, paid, open, applied, unapplied); an account from an older server has none. */
export const standingOf = (account: BillingAccount, entryNumber: number): BillingEntryStanding | undefined => account.standing?.find((s) => s.entryNumber === entryNumber);

/** ALV-N032: "No-show fee - appointment 01/14/2030 9:00 AM" (the brief's label, in the practice's date format and the app's short time), or "No-show fee" when the appointment's time is not known. */
export function noShowFeeLabel(entry: Pick<BillingEntry, "appointmentStartUtc">): string {
  return entry.appointmentStartUtc ? `No-show fee - appointment ${showInstant(entry.appointmentStartUtc, "date")} ${showInstant(entry.appointmentStartUtc, "time")}` : "No-show fee";
}

function chargeLabel(e: BillingEntry): string {
  if (e.kind === "NoShowFee") return `Entry ${e.entryNumber}: ${noShowFeeLabel(e)}`;
  return `Charge ${e.entryNumber}: ${e.procedureCode ?? ""} ${e.procedureDescription ?? ""}`.trim();
}

/** The charges that still have something to pay, in the order they were made: what a payment can be applied to. The numbers are the server's. */
export function openChargesOf(account: BillingAccount): OpenCharge[] {
  return account.entries
    .filter((e) => isChargeable(e.kind))
    .map((e) => ({ entry: e, standing: standingOf(account, e.entryNumber) }))
    .filter((c) => c.standing && !c.standing.isReversed && (c.standing.openAmount ?? 0) > 0)
    .map((c) => ({ entryNumber: c.entry.entryNumber, label: chargeLabel(c.entry), open: c.standing!.openAmount! }));
}

/** A short plain-words statement of what an entry stands for now, or null when there is nothing to add. */
export function standingText(entry: BillingEntry, standing: BillingEntryStanding | undefined): string | null {
  if (entry.kind === "Reversal") return entry.reversesEntryNumber ? `Reverses entry ${entry.reversesEntryNumber}` : null;
  if (entry.kind === "Refund") return entry.refundsEntryNumber ? `Refunds payment ${entry.refundsEntryNumber}` : null;
  if (!standing) return null;
  if (standing.isReversed) return `Reversed by entry ${standing.reversedByEntryNumber}`;
  if (isChargeable(entry.kind)) return `Paid ${formatMoney(standing.paidAmount ?? 0)}, open ${formatMoney(standing.openAmount ?? 0)}`;
  const replaces = entry.replacesEntryNumber ? `Replaces entry ${entry.replacesEntryNumber}. ` : "";
  if (entry.kind === "Payment") {
    const refunded = (standing.refundedAmount ?? 0) > 0 ? `, refunded ${formatMoney(standing.refundedAmount ?? 0)}` : "";
    return `${replaces}Applied ${formatMoney(standing.appliedAmount ?? 0)}, unapplied ${formatMoney(standing.unappliedAmount ?? 0)}${refunded}`;
  }
  return replaces === "" ? null : replaces.trim();
}

/** The allocations a person typed, as the server takes them (a charge with no amount is left out), and which charge each one is, so a refusal can be shown beside the right box. */
export function namedAllocations(charges: OpenCharge[], typed: Record<number, string>): { allocations: AllocationInput[]; order: number[] } {
  const named = charges.filter((c) => (typed[c.entryNumber] ?? "").trim() !== "");
  return { allocations: named.map((c) => ({ chargeEntryNumber: c.entryNumber, amount: Number(typed[c.entryNumber]) })), order: named.map((c) => c.entryNumber) };
}

/** ALV-N027 (U-014): the per-charge boxes that hold something that is not dollars and cents, each with the message to show beside it. */
export function invalidAllocationBoxes(charges: OpenCharge[], typed: Record<number, string>): Record<number, string> {
  const result: Record<number, string> = {};
  for (const c of charges) if (parseMoney(typed[c.entryNumber] ?? "") === "invalid") result[c.entryNumber] = MONEY_FORMAT_MESSAGE;
  return result;
}

/** The server's per-allocation messages ("allocations[2]") turned into messages per charge number, using the order the allocations were sent in. */
export function allocationErrorsByCharge(fields: Record<string, string>, order: number[]): Record<number, string> {
  const result: Record<number, string> = {};
  for (const [key, message] of Object.entries(fields)) {
    const match = /^allocations\[(\d+)\]$/.exec(key);
    if (match && order[Number(match[1])] !== undefined) result[order[Number(match[1])]] = message;
  }
  return result;
}
