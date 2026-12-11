/**
 * ALV-N035 (brief section 3.3, owner decision D-N35-2; review R02 check 1): two staff members may share a display name, so lists and pickers tell them
 * apart. An entry whose name is unique in the list shows the name alone. Entries sharing a name get a qualifier: the job title and the username when
 * present; if that still leaves two entries alike (same name, same job title, no login), the last four characters of the id are added. The qualifier
 * is display-only: it is never stored, the stored display name is never rewritten, and selection always uses the id.
 */
export interface NamedEntry {
  id: string;
  displayName: string | null | undefined;
  jobTitle?: string | null;
  username?: string | null;
}

const idTail = (id: string) => `staff ${id.replace(/-/g, "").slice(-4)}`;

export function distinguishStaffNames(entries: readonly NamedEntry[]): Map<string, string> {
  const name = (e: NamedEntry) => (e.displayName ?? "").trim();
  const count = new Map<string, number>();
  for (const e of entries) count.set(name(e), (count.get(name(e)) ?? 0) + 1);

  const first = new Map<string, string>();
  for (const e of entries) {
    if ((count.get(name(e)) ?? 0) < 2) { first.set(e.id, name(e)); continue; }
    const parts = [e.jobTitle?.trim(), e.username?.trim()].filter((p): p is string => !!p);
    first.set(e.id, `${name(e)} (${parts.length ? parts.join(", ") : idTail(e.id)})`);
  }
  const labelCount = new Map<string, number>();
  for (const label of first.values()) labelCount.set(label, (labelCount.get(label) ?? 0) + 1);

  const labels = new Map<string, string>();
  for (const e of entries) {
    const label = first.get(e.id)!;
    labels.set(e.id, (labelCount.get(label) ?? 0) < 2 || label.endsWith(`${idTail(e.id)})`) ? label : `${label.slice(0, -1)}, ${idTail(e.id)})`);
  }
  return labels;
}

/** The label of one entry within its list (the name alone when the list has no duplicate). */
export const staffLabel = (labels: Map<string, string>, id: string, fallback: string) => labels.get(id) ?? fallback;
