import { describe, it, expect } from "vitest";
import { readSrc, token, ratio } from "./contrastSupport";
import type { RGBA, Theme } from "./contrastSupport";

// ALV-N039 Phase B (brief R03, OD-B7/OD-B8): the Grouped sub-tab strip. This reads the real colour-mix rules in PatientWorkspace.css and resolves them from the
// tokens, so changing a percentage or a token cannot quietly weaken the strip. Text needs 4.5:1; the selection accent and the focus outline (non-text) need 3:1.
// The strip, the selected fill against the strip and the left rule are decorative or supporting cues (selection is also carried by the accent, the weight and
// aria-current), so they have no minimum; they are reported for the record only.
const css = readSrc("pages/PatientWorkspace.css");

/** `color-mix(in srgb, var(--a) N%, var(--b))` for a custom property in the light block or the dark block. */
function mixRule(theme: Theme, prop: "subtab-strip" | "subtab-selected"): RGBA {
  const block = theme === "dark" ? css.slice(css.indexOf(':root[data-theme="dark"] .alv-workspace-page')) : css.slice(css.indexOf(".alv-workspace-page {"));
  const m = new RegExp(`--${prop}:\\s*color-mix\\(in srgb, var\\(--([\\w-]+)\\) (\\d+)%, var\\(--([\\w-]+)\\)\\);`).exec(block);
  if (!m) throw new Error(`--${prop} is not a colour-mix rule for ${theme}`);
  const [a, pct, b] = [token(theme, m[1]), Number(m[2]) / 100, token(theme, m[3])];
  if (a[3] !== 1 || b[3] !== 1) throw new Error(`--${prop} mixes a translucent token; resolve it before measuring`);
  return [0, 1, 2].map((i) => a[i] * pct + b[i] * (1 - pct)).concat(1) as RGBA;
}

describe.each<Theme>(["light", "dark"])("the Grouped sub-tab strip, %s theme", (theme) => {
  const strip = mixRule(theme, "subtab-strip");
  const selected = mixRule(theme, "subtab-selected");

  it("keeps every label readable (4.5:1)", () => {
    expect(ratio(token(theme, "color-text"), selected)).toBeGreaterThanOrEqual(4.5);          // selected label
    expect(ratio(token(theme, "color-text-muted"), strip)).toBeGreaterThanOrEqual(4.5);       // unselected labels
    expect(ratio(token(theme, "color-text"), token(theme, "color-surface"))).toBeGreaterThanOrEqual(4.5);   // the pill on the selected segment
    expect(ratio(token(theme, "color-text"), token(theme, "color-border"))).toBeGreaterThanOrEqual(4.5);    // the neutral pill
  });

  it("keeps the selection accent and the focus outline visible (3:1)", () => {
    expect(ratio(token(theme, "color-info"), selected)).toBeGreaterThanOrEqual(3);
    expect(ratio(token(theme, "color-focus-ring"), strip)).toBeGreaterThanOrEqual(3);
    expect(ratio(token(theme, "color-focus-ring"), selected)).toBeGreaterThanOrEqual(3);
  });

  it("makes the selected fill a step stronger than the strip (a supporting cue, no minimum)", () => {
    expect(ratio(selected, strip)).toBeGreaterThan(1.05);
  });
});
