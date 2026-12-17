import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { createRoot } from "react-dom/client";
import userEvent from "@testing-library/user-event";
import { NoteEditor } from "./NoteEditor";

// ALV-N028 preflight G5 (U-003, OD-4): the saved note never writes over what the clinician has typed, including a cleared box; an untouched box follows the server.
function editor(saved: string) {
  const onSave = vi.fn(async () => null);
  const view = render(<NoteEditor section="Plan" saved={saved} required={false} starterUnchanged={false} editable updatedBy={null} onSave={onSave} />);
  const rerender = (next: string) => view.rerender(<NoteEditor section="Plan" saved={next} required={false} starterUnchanged={false} editable updatedBy={null} onSave={onSave} />);
  return { box: () => screen.getByRole("textbox", { name: "Plan" }) as HTMLTextAreaElement, rerender, onSave };
}

describe("NoteEditor and the saved text arriving or changing (U-003)", () => {
  it("is ready for typing only with its saved note in it", () => {
    const { box } = editor("Original");
    expect(box()).toHaveValue("Original");
    expect(box()).not.toHaveAttribute("readonly");
  });

  it("a note loaded late does not write over a box the clinician cleared", async () => {
    const user = userEvent.setup();
    const { box, rerender } = editor("");
    await user.type(box(), "x");
    await user.clear(box());               // cleared on purpose: equal to the old server copy ("") but typed
    rerender("Original");                  // the saved note arrives late
    expect(box()).toHaveValue("");
    await user.type(box(), "My version");
    expect(box()).toHaveValue("My version");   // never "OriginalMy version"
  });

  it("an untouched box follows the server's copy", () => {
    const { box, rerender } = editor("");
    rerender("Original");
    expect(box()).toHaveValue("Original");
  });

  it("once the server holds exactly the typed text, a later server change is followed again", async () => {
    const user = userEvent.setup();
    const { box, rerender } = editor("Original");
    await user.clear(box());
    await user.type(box(), "Mine");
    rerender("Mine");                      // the clinician's save was accepted
    rerender("Someone else's");            // a reload brings a later change
    expect(box()).toHaveValue("Someone else's");
  });

  it("an edit arriving before the editor's effects have run is kept, and the box is read-only until then (the U-003 race, deterministic)", async () => {
    // The G3 race: the note is rendered at default priority (a fetch result), so its effects are still pending when the clinician's first edit arrives; React runs the
    // pending sync effect first, and the old code queued the saved text after the edit ("OriginalMy version"). Rendered outside act, and edited from a MutationObserver,
    // which runs after React has put the box on the page and before its effects.
    const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const previous = actEnv.IS_REACT_ACT_ENVIRONMENT;
    actEnv.IS_REACT_ACT_ENVIRONMENT = false;
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    let readOnlyAtEdit: boolean | null = null;
    try {
      const edited = new Promise<void>((resolve) => {
        const observer = new MutationObserver(() => {
          const box = host.querySelector("textarea");
          if (!box) return;
          observer.disconnect();
          readOnlyAtEdit = box.readOnly;
          Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, "");
          box.dispatchEvent(new Event("input", { bubbles: true }));
          resolve();
        });
        observer.observe(host, { childList: true, subtree: true });
      });
      root.render(<NoteEditor section="Plan" saved="Original" required={false} starterUnchanged={false} editable updatedBy={null} onSave={async () => null} />);
      await edited;
      await waitFor(() => expect(host.querySelector("textarea")!.readOnly).toBe(false));
      expect(readOnlyAtEdit).toBe(true);                        // OD-4: no typing before the saved note is in place
      expect(host.querySelector("textarea")!.value).toBe("");   // the edit was not overwritten by the saved text
    } finally {
      root.unmount();
      host.remove();
      actEnv.IS_REACT_ACT_ENVIRONMENT = previous;
    }
  });
});
