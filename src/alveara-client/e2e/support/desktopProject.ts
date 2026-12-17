import type { TestInfo } from "@playwright/test";

/**
 * ALV-N028 G10: the one project per run that a spec setting its own viewports runs in. "desktop" in the default Chromium run; "firefox-desktop" or
 * "msedge-desktop" when ALV_E2E_BROWSER picks another browser (playwright.config.ts). A check for the name "desktop" alone skipped these specs in every other browser.
 */
export const isDesktopProject = (testInfo: TestInfo): boolean => /^(?:[a-z]+-)?desktop$/.test(testInfo.project.name);
