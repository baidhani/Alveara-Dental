import type { MenuGroupId, ModuleDefinition } from "./moduleRegistry";

/**
 * ALV-N027 (D-05, owner 2026-11-27 option A: collapsible groups, remembered per browser; ask the owner before rejecting).
 * - Every group is open by default; the group holding the current page is always open, whatever was saved.
 * - The collapsed set is kept in this browser's localStorage, keyed by the signed-in account id - never on the server, never audited.
 * - A storage read or write that fails (private mode, blocked storage, a damaged value) is logged and the menu falls back to all groups open.
 * - Without an account id (an older server) nothing is remembered.
 */
const KEY_PREFIX = "alveara-menu-collapsed:";
export const menuStorageKey = (userId: string) => `${KEY_PREFIX}${userId}`;

export function loadCollapsed(userId: string | undefined): Set<MenuGroupId> {
  if (!userId) return new Set();
  try {
    const raw = localStorage.getItem(menuStorageKey(userId));
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new TypeError("the saved menu state is not a list");
    return new Set(parsed.filter((x): x is MenuGroupId => typeof x === "string"));
  } catch (err) {
    console.warn("Reading the saved menu groups failed; every group is shown open", err);
    return new Set();
  }
}

export function saveCollapsed(userId: string | undefined, collapsed: Set<MenuGroupId>): void {
  if (!userId) return;
  try {
    localStorage.setItem(menuStorageKey(userId), JSON.stringify([...collapsed].sort()));
  } catch (err) {
    console.warn("Saving the menu groups failed; they will open again on the next visit", err);
  }
}

/** Whether an entry is the current page: its own rule, or the path itself (exact for the dashboard, a prefix otherwise). */
export function isCurrent(mod: ModuleDefinition, pathname: string): boolean {
  if (mod.activeWhen) return mod.activeWhen(pathname);
  if (mod.path === "/") return pathname === "/";
  return pathname === mod.path || pathname.startsWith(`${mod.path}/`);
}

/** The group the current page belongs to, if any. */
export function currentGroup(visible: ModuleDefinition[], pathname: string): MenuGroupId | undefined {
  return visible.find((m) => m.group && isCurrent(m, pathname))?.group;
}

/** A group is open unless it was collapsed - and the current page's group is open regardless. */
export const isGroupOpen = (id: MenuGroupId, collapsed: Set<MenuGroupId>, current: MenuGroupId | undefined) => id === current || !collapsed.has(id);
