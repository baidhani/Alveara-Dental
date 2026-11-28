import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AppShell } from "./AppShell";
import { AuthProvider } from "../contexts/AuthContext";
import { signedInSession } from "../test/signedInSession";

// ALV-N027 (F-161): at narrow widths the menu, bell, account and theme controls fold behind one Menu button. jsdom applies no media queries, so the
// behaviour (state, ARIA, closing on navigation) is tested here and the stylesheet's narrow rules are pinned below; the layout is measured in a real browser.

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

function renderShell() {
  vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string) =>
    Promise.resolve(String(url).includes("/api/auth/permissions")
      ? json(signedInSession({ username: "test-user", role: "Admin", permissions: ["ViewPatients"], sessionExpiresAtUtc: new Date(Date.now() + 1_800_000).toISOString() }))
      : json({ status: "ok" }))));
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <AuthProvider>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<div>Dashboard content</div>} />
            <Route path="*" element={<div>Other page</div>} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("AppShell narrow-width menu (ALV-N027, F-161)", () => {
  it("one Menu button controls the menu region, opens and closes it, and any navigation closes it", async () => {
    renderShell();
    const ue = userEvent.setup();
    const toggle = await screen.findByRole("button", { name: "Menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "alv-shell-menu");
    const menu = document.getElementById("alv-shell-menu")!;
    expect(menu).toContainElement(screen.getByRole("navigation", { name: "Primary navigation" }));
    expect(menu).toContainElement(screen.getByRole("button", { pressed: false, name: /Light|Dark/ }));

    await ue.click(toggle);
    expect(screen.getByRole("button", { name: "Close menu" })).toHaveAttribute("aria-expanded", "true");
    expect(menu.closest("aside")).toHaveClass("alv-shell__sidebar--open");

    const links = screen.getAllByRole("link").filter((a) => menu.contains(a) && a.getAttribute("aria-current") !== "page");
    expect(links.length).toBeGreaterThan(0);
    await ue.click(links[0]);                                                                       // any navigation from the menu
    await waitFor(() => expect(screen.getByRole("button", { name: "Menu" })).toHaveAttribute("aria-expanded", "false"));
    expect(menu.closest("aside")).not.toHaveClass("alv-shell__sidebar--open");
  });

  it("the stylesheet hides the folded menu only at narrow widths and shows the Menu button only there", () => {
    const css = readFileSync(`${process.cwd()}/src/app/AppShell.css`, "utf-8");
    const narrow = css.slice(css.indexOf("@media (max-width: 820px)"));
    expect(narrow).toMatch(/\.alv-shell__sidebar:not\(\.alv-shell__sidebar--open\) \.alv-shell__menu \{ display: none; \}/);
    expect(narrow).toMatch(/\.alv-shell__menu-toggle \{ display: inline-flex; \}/);
    expect(css.slice(0, css.indexOf("@media (max-width: 820px)"))).toMatch(/\.alv-shell__menu-toggle \{[^}]*display: none;/);
  });
});
