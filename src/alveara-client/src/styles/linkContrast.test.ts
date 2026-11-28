import { describe, it, expect } from "vitest";
import { SURFACES, over, ratio, readSrc, token } from "./contrastSupport";
import type { Theme } from "./contrastSupport";

// ALV-N027 slice 2 (U-044, N27-S2-01/03): links and the Bootstrap-style buttons now draw on tokens. Every link state, and every text/background pair the
// `.btn` mapping in controls.css uses, must reach WCAG AA (4.5:1 for normal text) on every page surface in BOTH themes.

const THEMES: Theme[] = ["light", "dark"];
const controlsCss = readSrc("styles/controls.css");

describe("link contrast (U-044)", () => {
  it.each(THEMES)("--color-link and its hover reach 4.5:1 on every surface (%s)", (theme) => {
    for (const name of ["color-link", "color-link-hover"])
      for (const surface of SURFACES)
        expect(ratio(token(theme, name), token(theme, surface)), `${name} on ${surface}`).toBeGreaterThanOrEqual(4.5);
  });

  it("links no longer use the primary colour, which is a button background in the dark theme", () => {
    expect(controlsCss).toMatch(/:where\(a\)\s*\{\s*color:\s*var\(--color-link\)/);
    expect(readSrc("styles/global.css")).not.toMatch(/(^|\n)a\s*\{[^}]*--color-primary/);
    expect(ratio(token("dark", "color-primary"), token("dark", "color-surface"))).toBeLessThan(3);   // why: the old link colour
  });
});

describe("Bootstrap-style buttons mapped onto tokens (F-096, F-167, F-176)", () => {
  const pairs: [string, string, string][] = [
    ["btn-primary", "color-primary-contrast", "color-primary"],
    ["btn-primary hover", "color-primary-contrast", "color-primary-hover"],
    ["btn-outline-secondary", "color-text", "color-surface"],
    ["btn-outline-primary", "color-link", "color-surface"],
    ["outline hover/focus", "color-info", "color-surface"],
  ];

  it.each(THEMES)("every text/background pair reaches 4.5:1 (%s)", (theme) => {
    for (const [what, fg, bg] of pairs) expect(ratio(token(theme, fg), token(theme, bg)), what).toBeGreaterThanOrEqual(4.5);
    for (const surface of SURFACES)
      expect(ratio(token(theme, "color-danger"), over(token(theme, "color-danger-bg"), token(theme, surface))), `btn-outline-danger on ${surface}`).toBeGreaterThanOrEqual(4.5);
  });

  it("every rule has zero specificity, so a component's own class always wins", () => {
    const blocks = controlsCss.replace(/\/\*[\s\S]*?\*\//g, "").split("}").map((b) => b.split("{")[0].trim()).filter(Boolean);
    expect(blocks.length).toBeGreaterThan(15);
    for (const list of blocks)
      for (const s of list.split(/,\s*(?![^(]*\))/).map((x) => x.trim()))
        if (!s.startsWith(":root")) expect(s, s).toMatch(/^:where\(/);
  });
});

describe("notification banner tokens (F-168)", () => {
  const bellCss = readSrc("components/NotificationBell.css");
  it("uses no fixed colours", () => {
    expect(bellCss.match(/\.alv-bell-banner(--urgent)?\s*\{[^}]*\}/g)!.join("\n")).not.toMatch(/#[0-9a-f]{3,6}/i);
  });
  it.each(THEMES)("its text reaches 4.5:1 on the warning and danger tints over every surface (%s)", (theme) => {
    for (const tint of ["color-warning-bg", "color-danger-bg"])
      for (const surface of SURFACES)
        expect(ratio(token(theme, "color-text"), over(token(theme, tint), token(theme, surface))), `${tint} on ${surface}`).toBeGreaterThanOrEqual(4.5);
  });
});
