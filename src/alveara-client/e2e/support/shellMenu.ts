import type { Page } from "@playwright/test";

/**
 * ALV-N027 slice 2 (F-161): at widths up to 820 px the shell's menu, bell, account and theme controls fold behind one "Menu" button (aria-expanded).
 * Specs written before that reach those controls through this helper: it opens the menu when it is folded and does nothing on a wide screen.
 * Waits for the shell first (it mounts only after the authenticated session resolves).
 */
export async function openShellMenuIfFolded(page: Page): Promise<void> {
  const toggle = page.locator(".alv-shell__menu-toggle");
  const theme = page.getByRole("button", { name: /Light|Dark/ });
  await Promise.race([toggle.waitFor({ state: "visible" }), theme.waitFor({ state: "visible" })]);
  if ((await toggle.isVisible()) && (await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
}

/**
 * ALV-N039 review addendum R02: the menu groups' open state is temporary - every navigation or reload closes every group except the destination's.
 * Specs that click or expect a visible entry inside a group open that group first through this helper (it does nothing when the group is open or
 * the entry is a standalone link). Absence checks query with includeHidden instead, so a collapsed group's links still count.
 */
export async function openMenuGroupOf(page: Page, linkName: string): Promise<void> {
  const link = page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: linkName, exact: true, includeHidden: true });
  await link.waitFor({ state: "attached" });
  const heading = link.locator("xpath=ancestor::div[contains(concat(' ', @class, ' '), ' alv-shell__nav-group ')]/button");
  if ((await heading.count()) > 0 && (await heading.getAttribute("aria-expanded")) === "false") await heading.click();
}
