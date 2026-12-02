import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { openShellMenuIfFolded } from "./shellMenu";

/** ALV-N027 slice 4 (F-193): opens Billing settings from the side menu (Practice setup), as a person would. */
export async function openBillingSettings(page: Page) {
  await openShellMenuIfFolded(page);
  const group = page.getByRole("button", { name: /Practice setup$/i });
  if ((await group.getAttribute("aria-expanded")) === "false") await group.click();
  await page.getByRole("link", { name: "Billing settings", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Billing settings", exact: true })).toBeVisible();
}

/** ALV-N027 slice 4 (D-09): the Billing tab's sub-tabs, by their visible names. */
export type BillingSectionName = "Account" | "Procedures to bill" | "Statements & receipts" | "Timeline" | "Guarantor account";

/** Opens a Billing sub-tab through its link, as a person would, and waits until it is the current one. */
export async function openBillingSection(page: Page, name: BillingSectionName) {
  const tab = page.getByRole("tablist", { name: "Billing sections" }).getByRole("tab", { name, exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute("aria-current", "page");
}
