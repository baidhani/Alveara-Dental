/**
 * ALV-N027 S3-11 (Amendment A4 R03 §2.5): the helpers every form-presentation conversion test uses, so each conversion proves the same contract.
 */
import { screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { expect } from "vitest";

/** Clicks the opener and returns the open surface, asserting its accessible name is `title`. */
export async function openSurface(user: UserEvent, opener: string | HTMLElement, title: string): Promise<HTMLElement> {
  const button = typeof opener === "string" ? await screen.findByRole("button", { name: opener }) : opener;
  await user.click(button);
  const surface = await screen.findByRole("dialog", { name: title });
  expectFocusInside(surface);
  return surface;
}

export function expectFocusInside(surface: HTMLElement): void {
  expect(surface.contains(document.activeElement)).toBe(true);
}

/** The surface is gone and focus is back on the opener. */
export function expectClosedAndFocusReturned(title: string, opener: HTMLElement): void {
  expect(screen.queryByRole("dialog", { name: title })).not.toBeInTheDocument();
  expect(opener).toHaveFocus();
}

/** Escape on a dirty surface shows the discard step (the same surface, now an alertdialog) with Keep editing focused. */
export async function closeDirty(user: UserEvent): Promise<HTMLElement> {
  await user.keyboard("{Escape}");
  const question = await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" });
  expect(within(question).getByRole("button", { name: "Keep editing" })).toHaveFocus();
  return question;
}

/** CR-2: exactly `count` dialog-semantic surfaces, never one nested inside another. */
export function expectSemanticSurfaces(count: number): void {
  const all = Array.from(document.querySelectorAll("[role='dialog'], [role='alertdialog']"));
  expect(all).toHaveLength(count);
  for (const el of all) expect(el.parentElement?.closest("[role='dialog'], [role='alertdialog']")).toBeNull();
}

/** The number of calls a fetch mock received for one method and URL pattern (used to prove a single submit). */
export function callsTo(fetchMock: { mock: { calls: unknown[][] } }, method: string, url: RegExp): number {
  return fetchMock.mock.calls.filter(([input, init]) => {
    const u = typeof input === "string" ? input : input instanceof URL ? input.href : (input as Request).url;
    const m = ((init as RequestInit | undefined)?.method ?? "GET").toUpperCase();
    return m === method && url.test(u);
  }).length;
}
