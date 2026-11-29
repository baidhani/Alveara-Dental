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
