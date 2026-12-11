/**
 * ALV-N035 (brief section 3.3, owner decision D-N35-2; review R02 check 1): two staff members may share a display name, so lists and pickers tell them
 * apart. An entry whose name is unique in the list shows the name alone. Entries sharing a name get a qualifier: the job title and the username when
 * present; if that still leaves two entries alike (same name, same job title, no login), an id tail is added: 4 characters, or 8, or the whole id, the shortest that tells them apart (review R01). The qualifier
 * is display-only: it is never stored, the stored display name is never rewritten, and selection always uses the id.
 */
export interface NamedEntry {
  id: string;
  displayName: string | null | undefined;
  jobTitle?: string | null;
  username?: string | null;
}

const compactId = (id: string) => id.replace(/-/g, "");

/** ALV-N035 R02 (review R01 item 2): the shortest id tail of 4, then 8 characters, then the whole id, that is unique within one group of alike entries. */
function tailLength(group: readonly NamedEntry[]): number {
  for (const n of [4, 8]) {
    if (new Set(group.map((e) => compactId(e.id).slice(-n))).size === group.length) return n;
  }
  return Number.MAX_SAFE_INTEGER;
}

export function distinguishStaffNames(entries: readonly NamedEntry[]): Map<string, string> {
  const name = (e: NamedEntry) => (e.displayName ?? "").trim();
  const count = new Map<string, number>();
  for (const e of entries) count.set(name(e), (count.get(name(e)) ?? 0) + 1);

  // the qualifier from job title and username, for entries whose name is shared
  const parts = new Map<string, string[]>();
  for (const e of entries) {
    if ((count.get(name(e)) ?? 0) < 2) continue;
    parts.set(e.id, [e.jobTitle?.trim(), e.username?.trim()].filter((p): p is string => !!p));
  }
  // entries that still look alike (same name and same qualifier) are grouped; each group gets id tails long enough to be unique within it
  const groups = new Map<string, NamedEntry[]>();
  for (const e of entries) {
    const q = parts.get(e.id);
    if (!q) continue;
    const key = `${name(e)}\u0000${q.join(", ")}`;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const tails = new Map<string, string>();
  for (const group of groups.values()) {
    const qualifierEmpty = parts.get(group[0].id)!.length === 0;
    if (group.length < 2 && !qualifierEmpty) continue;
    const n = tailLength(group);
    for (const e of group) tails.set(e.id, `staff ${compactId(e.id).slice(-n)}`);
  }

  const labels = new Map<string, string>();
  for (const e of entries) {
    const q = parts.get(e.id);
    if (!q) { labels.set(e.id, name(e)); continue; }
    const all = [...q, tails.get(e.id)].filter((p): p is string => !!p);
    labels.set(e.id, `${name(e)} (${all.join(", ")})`);
  }
  return labels;
}

/** The label of one entry within its list (the name alone when the list has no duplicate). */
export const staffLabel = (labels: Map<string, string>, id: string, fallback: string) => labels.get(id) ?? fallback;
