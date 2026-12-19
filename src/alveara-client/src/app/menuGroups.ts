import type { MenuGroupId, ModuleDefinition } from "./moduleRegistry";

import { MENU_GROUPS } from "./moduleRegistry";

/**
 * ALV-N027 (D-05): the collapsible menu groups.
 * ALV-N039 review addendum R02 (supersedes the remembered state of D-05 and of N039 Phase A): the open/closed state is temporary.
 * - Nothing is read from or written to storage. Each navigation or reload starts with every group closed except the destination's own;
 *   a standalone destination (Dashboard, Patients) starts with every group closed.
 * - Manual and expand/collapse-all toggles last only while the person stays on the page (AppShell).
 */

/** Every group closed except the one holding the destination (none for a standalone page). */
export function closedExcept(current: MenuGroupId | undefined): Set<MenuGroupId> {
  return new Set(MENU_GROUPS.map((g) => g.id).filter((id) => id !== current));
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

/** A group is open unless it is in the collapsed set. */
export const isGroupOpen = (id: MenuGroupId, collapsed: Set<MenuGroupId>) => !collapsed.has(id);
