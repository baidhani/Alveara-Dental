/**
 * ALV-N027 S3-11 (A4 R03 F6, row 82; Addendum 01 approved 2026-11-30): the restore page's address and what it hands back to /admin/backup.
 * The address carries exactly one parameter - a server-issued backup id or an archive ref from the archives list - built with URLSearchParams,
 * never a secret and never a path.
 */

export const RESTORE_PATH = "/admin/backup/restore";
export const BACKUP_PATH = "/admin/backup";

export type RestoreSource = { kind: "backup"; id: string } | { kind: "archive"; ref: string };

/** Parsed address: a source, or why it is not one. */
export type ParsedSource = RestoreSource | { kind: "invalid" };

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function restoreUrl(source: RestoreSource): string {
  const params = new URLSearchParams(source.kind === "backup" ? { backupId: source.id } : { archiveRef: source.ref });
  return `${RESTORE_PATH}?${params.toString()}`;
}

/** Exactly one parameter with exactly one value: backupId (a GUID) or archiveRef (non-empty). Anything else - both, neither, duplicates, other keys, a malformed id - is invalid. */
export function parseRestoreSource(search: string): ParsedSource {
  const params = new URLSearchParams(search);
  const keys = [...params.keys()];
  if (keys.length !== 1) return { kind: "invalid" };
  const [key] = keys;
  if (key === "backupId") {
    const id = params.get("backupId") ?? "";
    return GUID.test(id) ? { kind: "backup", id } : { kind: "invalid" };
  }
  if (key === "archiveRef") {
    const ref = params.get("archiveRef") ?? "";
    return ref.trim() !== "" ? { kind: "archive", ref } : { kind: "invalid" };
  }
  return { kind: "invalid" };
}

/** Navigation state from the backup page's opener (so the way back can focus it) and back to the backup page (what to focus). */
export interface RestoreOpenState { fromBackupPage: true }
export interface BackupPageReturn { focus: RestoreSource | { kind: "heading" } }

/** The data attribute each restore opener on the backup page carries, to find it again after render. */
export const RESTORE_OPENER_ATTR = "data-restore-source";
export const openerKey = (source: RestoreSource) => (source.kind === "backup" ? `backup:${source.id}` : `archive:${source.ref}`);
