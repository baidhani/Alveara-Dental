/**
 * ALV-N027 (U-014, owner decision 2026-11-27: refuse on save): the one reading of a typed money amount for every billing money box. Typing is never blocked;
 * on save a box that is not dollars and cents is refused beside it with {@link MONEY_FORMAT_MESSAGE} and nothing is sent. The server's own checks stay.
 *
 * Accepted: digits, optionally one decimal point with one or two digits after it, optionally a leading "$" and surrounding spaces; a leading "-" only when
 * {@link MoneyOptions.allowNegative} (adjustments and their corrections). Not accepted: letters, thousands separators, more than two decimal places, "1.", ".5".
 */
export const MONEY_FORMAT_MESSAGE = "Enter an amount in dollars and cents, like 25.00";

export interface MoneyOptions {
  allowNegative?: boolean;
}

/** `null` for an empty box, the amount for a valid one, `"invalid"` otherwise. */
export function parseMoney(text: string, options: MoneyOptions = {}): number | null | "invalid" {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const pattern = options.allowNegative ? /^-?\$?(\d+)(\.\d{1,2})?$/ : /^\$?(\d+)(\.\d{1,2})?$/;
  if (!pattern.test(trimmed)) return "invalid";
  return Number(trimmed.replace("$", ""));
}
