/** ALV-N032 R02 (brief 5.1): the board day asked for in the URL (?date=YYYY-MM-DD), or "" (use the session day) when it is missing or not a real date. */
export function boardDayFrom(search: URLSearchParams): string {
  const d = search.get("date") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return "";
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d ? d : "";
}
