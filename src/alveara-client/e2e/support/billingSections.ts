import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

/** ALV-N027 slice 4 (D-09): the Billing tab's sub-tabs, by their visible names. */
export type BillingSectionName = "Account" | "Procedures to bill" | "Statements & receipts" | "Timeline";

/** Opens a Billing sub-tab through its link, as a person would, and waits until it is the current one. */
export async function openBillingSection(page: Page, name: BillingSectionName) {
  const tab = page.getByRole("tablist", { name: "Billing sections" }).getByRole("tab", { name, exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute("aria-current", "page");
}
