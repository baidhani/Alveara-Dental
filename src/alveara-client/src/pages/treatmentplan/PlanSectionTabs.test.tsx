import { describe, it, expect, vi } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import { PlanSectionTabs } from "./PlanSectionTabs";

/**
 * ALV-N038 (AC-4, AC-11): the plan sections are WAI-ARIA tabs with MANUAL activation. Arrow keys and Home/End only move focus (wrapping); Enter, Space or a click selects;
 * only the selected tab is in the Tab order; a panel is mounted when its section is first selected and then kept (hidden) so what was opened in it survives.
 */
function Harness({ onSelect }: { onSelect?: (id: string) => void }) {
  const [selected, setSelected] = useState("a");
  const [mounted, setMounted] = useState<ReadonlySet<string>>(new Set(["a"]));
  return (
    <>
      <button type="button">before</button>
      <PlanSectionTabs idBase="t" label="Sections of Test plan" selected={selected} mounted={mounted}
        onSelect={(id) => { onSelect?.(id); setSelected(id); setMounted((m) => new Set([...m, id])); }}
        sections={[{ id: "a", label: "Alpha", content: <p>alpha body</p> }, { id: "b", label: "Beta", content: <input aria-label="beta field" /> }, { id: "c", label: "Gamma", content: <p>gamma body</p> }]} />
    </>
  );
}
const tab = (name: string) => screen.getByRole("tab", { name });

describe("plan section tabs", () => {
  it("names the tablist, ties each tab to its panel and puts only the selected tab in the Tab order", () => {
    render(<Harness />);
    expect(screen.getByRole("tablist", { name: "Sections of Test plan" })).toBeInTheDocument();
    expect(tab("Alpha")).toHaveAttribute("aria-selected", "true");
    expect(tab("Alpha")).toHaveAttribute("tabindex", "0");
    expect(tab("Beta")).toHaveAttribute("tabindex", "-1");
    const panel = screen.getByRole("tabpanel", { name: "Alpha" });
    expect(tab("Alpha")).toHaveAttribute("aria-controls", panel.id);
    expect(panel).toHaveTextContent("alpha body");
  });

  it("moves focus with the arrows (wrapping) and Home/End without selecting anything, and selects with Enter or Space", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);
    await user.click(screen.getByRole("button", { name: "before" }));
    await user.tab();
    expect(tab("Alpha")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(tab("Beta")).toHaveFocus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(tab("Alpha")).toHaveFocus();                                     // wrapped
    await user.keyboard("{ArrowLeft}");
    expect(tab("Gamma")).toHaveFocus();                                     // wrapped back
    await user.keyboard("{Home}");
    expect(tab("Alpha")).toHaveFocus();
    await user.keyboard("{End}");
    expect(tab("Gamma")).toHaveFocus();
    expect(onSelect).not.toHaveBeenCalled();                                // focus moves select nothing
    expect(tab("Alpha")).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByText("gamma body")).not.toBeInTheDocument();      // and mount nothing
    await user.keyboard("{Enter}");
    expect(tab("Gamma")).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("gamma body")).toBeVisible();
    await user.keyboard("{ArrowLeft}");
    await user.keyboard(" ");
    expect(tab("Beta")).toHaveAttribute("aria-selected", "true");
    expect(onSelect.mock.calls.map((c) => c[0])).toEqual(["c", "b"]);
  });

  it("after the tablist, Tab goes into the selected panel", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(tab("Beta"));
    await user.tab();
    expect(screen.getByRole("tabpanel", { name: "Beta" })).toHaveFocus();
  });

  it("keeps a panel that was opened (hidden, with what was typed in it) when another tab is selected", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(tab("Beta"));
    await user.type(screen.getByRole("textbox", { name: "beta field" }), "kept");
    await user.click(tab("Alpha"));
    expect(screen.queryByRole("textbox", { name: "beta field" })).not.toBeInTheDocument();   // hidden: not in the accessibility tree
    await user.click(tab("Beta"));
    expect(screen.getByRole("textbox", { name: "beta field" })).toHaveValue("kept");
  });

  it("scrolls a tab that receives focus into view (a sideways-scrolling tab row on a narrow screen)", async () => {
    const user = userEvent.setup();
    const scroll = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: scroll });
    render(<Harness />);
    tab("Alpha").focus();
    await user.keyboard("{End}");
    expect(scroll).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
    expect(scroll.mock.contexts.at(-1)).toBe(tab("Gamma"));
    delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it("has no accessibility violations", async () => {
    const { container } = render(<Harness />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
