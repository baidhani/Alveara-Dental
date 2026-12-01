import { useEffect, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SidePanel } from "./SidePanel";
import { ModalDialog } from "./ModalDialog";
import { ConfirmDialog } from "./ConfirmDialog";
import { SurfaceFooter } from "./SurfaceFooter";
import { SurfaceFeedbackProvider } from "./SurfaceFeedback";
import { UnsavedChangesProvider } from "../../contexts/UnsavedChangesContext";
import { useUnsavedChangesWarning } from "../../hooks/useUnsavedChangesWarning";
import { requestCloseActive, requestOpen, requestReplace, resetSurfacesForTests } from "./useSurface";
import { closeDirty, expectClosedAndFocusReturned, expectSemanticSurfaces, openSurface } from "../../test/surfaceHarness";

afterEach(() => resetSurfacesForTests());

/** A page with one opener and a panel holding a small form; `modal` passes through. */
function Harness({ modal = true, onSave = vi.fn() }: { modal?: boolean; onSave?: (v: string) => Promise<void> | void }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const close = () => { setOpen(false); setValue(""); };
  return (
    <div>
      <h1 id="list-heading" tabIndex={-1}>List</h1>
      <button type="button" onClick={() => requestOpen(() => setOpen(true))}>Add thing</button>
      <button type="button">Outside</button>
      <SidePanel open={open} modal={modal} title="Add thing" description="A thing for the list." dirty={value !== ""} busy={busy} onClose={close}
        footer={<SurfaceFooter primaryLabel="Save thing" onCancel={() => requestCloseActive(close)} form="f" busy={busy} />}>
        <form id="f" onSubmit={async (e) => { e.preventDefault(); setBusy(true); await onSave(value); setBusy(false); close(); }}>
          <label>Name <input value={value} onChange={(e) => setValue(e.target.value)} /></label>
        </form>
      </SidePanel>
    </div>
  );
}

describe("ALV-N027 S3-11 SidePanel (modal, the default)", () => {
  it("is closed until asked, then opens with an accessible title and description, focus on the first field, and the page inert", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const panel = await openSurface(user, "Add thing", "Add thing");
    expect(panel).toHaveAttribute("aria-modal", "true");
    expect(panel).toHaveAccessibleDescription("A thing for the list.");
    expect(screen.getByLabelText("Name")).toHaveFocus();
    expect(screen.getByRole("button", { name: "Outside", hidden: true }).closest("[inert]")).not.toBeNull();
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("keeps Tab and Shift+Tab inside the panel", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const panel = await openSurface(user, "Add thing", "Add thing");
    for (let i = 0; i < 6; i++) { await user.tab(); expect(panel.contains(document.activeElement)).toBe(true); }
    for (let i = 0; i < 6; i++) { await user.tab({ shift: true }); expect(panel.contains(document.activeElement)).toBe(true); }
  });

  it("closes at once on Escape or Cancel when clean, returns focus to the opener and lifts the isolation", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Add thing" });
    await openSurface(user, opener, "Add thing");
    await user.keyboard("{Escape}");
    expectClosedAndFocusReturned("Add thing", opener);
    expect(document.querySelector("[inert]")).toBeNull();
    await openSurface(user, opener, "Add thing");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expectClosedAndFocusReturned("Add thing", opener);
  });

  it("asks before closing when dirty: the same surface becomes the question; Keep editing restores the form and the field focus", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await openSurface(user, "Add thing", "Add thing");
    await user.type(screen.getByLabelText("Name"), "Crown");
    const question = await closeDirty(user);
    expectSemanticSurfaces(1);                                                   // CR-2: one semantic surface, nothing nested
    expect(question).toHaveAccessibleDescription('The changes you made in "Add thing" will be lost.');
    await user.click(within(question).getByRole("button", { name: "Keep editing" }));
    const panel = screen.getByRole("dialog", { name: "Add thing" });
    expectSemanticSurfaces(1);
    await vi.waitFor(() => expect(screen.getByLabelText("Name")).toHaveFocus());
    expect(screen.getByLabelText("Name")).toHaveValue("Crown");                 // the input survived the question
    expect(panel).toBeInTheDocument();
  });

  it("Cancel on a dirty panel asks the same question as Escape (A4 F2: requestCloseActive)", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await openSurface(user, "Add thing", "Add thing");
    await user.type(screen.getByLabelText("Name"), "Crown");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" })).toBeInTheDocument();
  });

  it("counts any edit inside the panel as unsaved input when the form reports no dirty state of its own", async () => {
    const user = userEvent.setup();
    function Untracked() {
      const [open, setOpen] = useState(false);
      return (<div><button onClick={() => setOpen(true)}>Open</button>
        <SidePanel open={open} title="Untracked" onClose={() => setOpen(false)}><label>Field <input /></label><button onClick={() => requestCloseActive(() => setOpen(false))}>Cancel</button></SidePanel></div>);
    }
    render(<Untracked />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();             // clean: closes at once
    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.type(screen.getByLabelText("Field"), "x");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" })).toBeInTheDocument();
  });

  it("Discard changes closes and returns focus; a backdrop click on a dirty panel asks too", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Add thing" });
    await openSurface(user, opener, "Add thing");
    await user.type(screen.getByLabelText("Name"), "Crown");
    await user.click(document.querySelector(".alv-surface__backdrop") as HTMLElement);
    const question = await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" });
    await user.click(within(question).getByRole("button", { name: "Discard changes" }));
    expectClosedAndFocusReturned("Add thing", opener);
  });

  it("blocks closing and a second submit while the save is pending", async () => {
    const user = userEvent.setup();
    let finish: () => void = () => {};
    const onSave = vi.fn(() => new Promise<void>((r) => { finish = r; }));
    render(<Harness onSave={onSave} />);
    await openSurface(user, "Add thing", "Add thing");
    await user.type(screen.getByLabelText("Name"), "Crown");
    await user.click(screen.getByRole("button", { name: "Save thing" }));
    expect(screen.getByRole("button", { name: "Save thing" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Save thing" }));
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Add thing" })).toBeInTheDocument();
    expect(onSave).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    expect(screen.queryByRole("dialog", { name: "Add thing" })).not.toBeInTheDocument();
  });

  it("returns focus to the fallback element when the opener has gone", async () => {
    const user = userEvent.setup();
    function Gone() {
      const [open, setOpen] = useState(false);
      return (<div><h2 id="fallback" tabIndex={-1}>Heading</h2>{!open && <button onClick={() => setOpen(true)}>Open</button>}
        <SidePanel open={open} title="P" onClose={() => setOpen(false)} returnFocusTo="fallback"><p>Body</p></SidePanel></div>);
    }
    render(<Gone />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.keyboard("{Escape}");
    expect(screen.getByRole("heading", { name: "Heading" })).toHaveFocus();
  });
});

describe("ALV-N027 S3-11 SidePanel modal={false} (Calendar and Visit Board only, OQ-1)", () => {
  it("sets no aria-modal, no inert and no focus trap, but still moves focus in, closes on Escape and returns focus", async () => {
    const user = userEvent.setup();
    render(<Harness modal={false} />);
    const opener = screen.getByRole("button", { name: "Add thing" });
    const panel = await openSurface(user, opener, "Add thing");
    expect(panel).not.toHaveAttribute("aria-modal");
    expect(document.querySelector("[inert]")).toBeNull();
    expect(document.querySelector(".alv-surface__backdrop")).toBeNull();
    screen.getByRole("button", { name: "Outside" }).focus();                  // the page stays usable
    expect(screen.getByRole("button", { name: "Outside" })).toHaveFocus();
    screen.getByLabelText("Name").focus();
    await user.keyboard("{Escape}");
    expectClosedAndFocusReturned("Add thing", opener);
  });

  it("is isolated only while the discard question shows", async () => {
    const user = userEvent.setup();
    render(<Harness modal={false} />);
    await openSurface(user, "Add thing", "Add thing");
    await user.type(screen.getByLabelText("Name"), "Crown");
    const question = await closeDirty(user);
    expect(question).toHaveAttribute("aria-modal", "true");
    expect(document.querySelector("[inert]")).not.toBeNull();
    await user.click(within(question).getByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("dialog", { name: "Add thing" })).not.toHaveAttribute("aria-modal");
    expect(document.querySelector("[inert]")).toBeNull();
  });

  it("replaces its context at once when clean, and asks first when dirty (Keep editing keeps it, Discard replaces it)", async () => {
    const user = userEvent.setup();
    function Grid() {
      const [item, setItem] = useState("A");
      const [note, setNote] = useState("");
      const pick = (next: string) => requestReplace(() => { setItem(next); setNote(""); });
      return (<div>
        <button onClick={() => pick("A")}>Item A</button><button onClick={() => pick("B")}>Item B</button>
        <SidePanel open modal={false} title={`Item ${item}`} dirty={note !== ""} onClose={() => {}}>
          <label>Note <input value={note} onChange={(e) => setNote(e.target.value)} /></label>
        </SidePanel></div>);
    }
    render(<Grid />);
    await user.click(screen.getByRole("button", { name: "Item B" }));
    expect(screen.getByRole("dialog", { name: "Item B" })).toBeInTheDocument();   // clean: replaced at once
    await user.type(screen.getByLabelText("Note"), "x");
    await user.click(screen.getByRole("button", { name: "Item A" }));
    let question = await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" });
    await user.click(within(question).getByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("dialog", { name: "Item B" })).toBeInTheDocument();   // kept
    expect(screen.getByLabelText("Note")).toHaveValue("x");
    await user.click(screen.getByRole("button", { name: "Item A" }));
    question = await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" });
    await user.click(within(question).getByRole("button", { name: "Discard changes" }));
    expect(screen.getByRole("dialog", { name: "Item A" })).toBeInTheDocument();   // replaced
    expect(screen.getByLabelText("Note")).toHaveValue("");
  });
});

describe("ALV-N027 S3-11 one surface at a time", () => {
  it("opening another surface closes a clean one, and asks first when the open one is dirty", async () => {
    const user = userEvent.setup();
    function Two() {
      const [which, setWhich] = useState<"none" | "one" | "two">("none");
      const [v, setV] = useState("");
      const close = () => { setWhich("none"); setV(""); };
      return (<div>
        <button onClick={() => requestOpen(() => setWhich("one"))}>Open one</button>
        <button onClick={() => requestOpen(() => setWhich("two"))}>Open two</button>
        <SidePanel open={which === "one"} modal={false} title="One" dirty={v !== ""} onClose={close}><label>V <input value={v} onChange={(e) => setV(e.target.value)} /></label></SidePanel>
        <SidePanel open={which === "two"} modal={false} title="Two" onClose={close}><p>two</p></SidePanel></div>);
    }
    render(<Two />);
    await user.click(screen.getByRole("button", { name: "Open one" }));
    await user.click(screen.getByRole("button", { name: "Open two" }));
    expect(screen.queryByRole("dialog", { name: "One" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Two" })).toBeInTheDocument();
    expectSemanticSurfaces(1);
    await user.click(screen.getByRole("button", { name: "Open one" }));
    await user.type(screen.getByLabelText("V"), "x");
    await user.click(screen.getByRole("button", { name: "Open two" }));
    const question = await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" });
    expectSemanticSurfaces(1);
    await user.click(within(question).getByRole("button", { name: "Discard changes" }));
    expect(screen.getByRole("dialog", { name: "Two" })).toBeInTheDocument();
    expectSemanticSurfaces(1);
  });
});

describe("ALV-N027 S3-11 ModalDialog and ConfirmDialog", () => {
  it("ConfirmDialog is a modal alertdialog named by its question, Cancel focused first, Escape answers no", async () => {
    const user = userEvent.setup();
    const onAnswer = vi.fn();
    render(<div><button>Behind</button><ConfirmDialog title="Remove it?" message="This cannot be undone." confirmLabel="Remove" cancelLabel="Keep it" onAnswer={onAnswer} /></div>);
    const dialog = screen.getByRole("alertdialog", { name: "Remove it?" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleDescription("This cannot be undone.");
    expect(within(dialog).getByRole("button", { name: "Keep it" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Behind", hidden: true }).closest("[inert]")).not.toBeNull();
    await user.keyboard("{Escape}");
    expect(onAnswer).toHaveBeenCalledWith(false);
    await user.click(within(dialog).getByRole("button", { name: "Remove" }));
    expect(onAnswer).toHaveBeenLastCalledWith(true);
  });

  it("a non-dismissible dialog ignores Escape until its own content ends it", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<ModalDialog open title="Shown once" dismissible={false} onClose={onClose}><button>Done</button></ModalDialog>);
    await user.keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Shown once" })).toBeInTheDocument();
  });
});

// ALV-N027 S3-11: three fixes found while converting the clinical forms (A4 F2c)
describe("ALV-N027 S3-11 opener, disabled opener and page feedback (found in F2c)", () => {
  /** Like a screen that disables every action while a save is pending, with a form whose first field has autoFocus (EntryForm). */
  function BusyPage({ feedback = null }: { feedback?: string | null }) {
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const save = async () => { setBusy(true); setOpen(false); await Promise.resolve(); setTimeout(() => setBusy(false), 20); };
    return (
      <SurfaceFeedbackProvider value={feedback ? <p role="alert">{feedback}</p> : null}>
        <h1 id="busy-heading" tabIndex={-1}>Section</h1>
        <p role="status">{feedback}</p>
        <button type="button" disabled={busy} onClick={() => setOpen(true)}>Change item</button>
        <SidePanel open={open} title="Change item" onClose={() => setOpen(false)} returnFocusTo="busy-heading">
          {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the case under test */}
          <label>Name <input autoFocus /></label>
          <button type="button" onClick={() => void save()}>Save item</button>
        </SidePanel>
      </SurfaceFeedbackProvider>
    );
  }

  it("remembers the real opener even when a field in the panel takes focus with autoFocus", async () => {
    const user = userEvent.setup();
    render(<BusyPage />);
    const opener = screen.getByRole("button", { name: "Change item" });
    await user.click(opener);
    expect(screen.getByLabelText("Name")).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(opener).toHaveFocus();
  });

  it("gives focus back to an opener that is disabled while the save finishes, once it is enabled again", async () => {
    const user = userEvent.setup();
    render(<BusyPage />);
    const opener = screen.getByRole("button", { name: "Change item" });
    await user.click(opener);
    await user.click(screen.getByRole("button", { name: "Save item" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.getElementById("busy-heading")).toHaveFocus();                 // parked, never lost, while the opener is disabled
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it("repeats a page-level failure inside an open modal panel, where the page behind it cannot be reached", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<BusyPage />);
    await user.click(screen.getByRole("button", { name: "Change item" }));
    expect(within(screen.getByRole("dialog")).queryByRole("alert")).not.toBeInTheDocument();
    rerender(<BusyPage feedback="Not saved: someone else changed this." />);
    expect(within(screen.getByRole("dialog")).getByRole("alert")).toHaveTextContent("Not saved: someone else changed this.");
  });
});

/**
 * A panel that does not report its own dirty state, holding a form with a controlled select whose choice reveals a second box (like the diagnosis form's Source).
 * The form uses the app's unsaved-changes registry, as the real forms do: the registry's re-render is what reached the select between its two events.
 */
function SourceForm() {
  const [source, setSource] = useState("");
  useUnsavedChangesWarning(source !== "");
  return (
    <>
      <label>Source <select value={source} onChange={(e) => setSource(e.target.value)}><option value="">Entered here</option><option value="Mapped">Mapped</option></select></label>
      {source !== "" && <label>Source note <input /></label>}
    </>
  );
}
function SelectPage() {
  const [open, setOpen] = useState(false);
  return (
    <UnsavedChangesProvider>
      <button type="button" onClick={() => setOpen(true)}>Add thing</button>
      <SidePanel open={open} title="Add thing" onClose={() => setOpen(false)}>{open && <SourceForm />}</SidePanel>
    </UnsavedChangesProvider>
  );
}

describe("ALV-N027 S3-11 Surface: the first edit in a panel that tracks input itself (found in A4 F2d)", () => {
  it("keeps the first choice made from a list, and Escape straight after it still asks before discarding", async () => {
    const user = userEvent.setup();
    render(<SelectPage />);
    await user.click(screen.getByRole("button", { name: "Add thing" }));
    await user.selectOptions(screen.getByLabelText("Source"), "Mapped");                 // the first edit: it used to be reset before its change event
    expect(screen.getByLabelText("Source")).toHaveValue("Mapped");
    expect(screen.getByLabelText("Source note")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" })).toBeInTheDocument();
  });
});

// ALV-N027 F5 part 16 (owner 2026-11-30): after Discard changes the caller's action owns where focus goes; the surface never puts it back into the discarded
// form, and uses its title only when nothing connected received focus. Keep editing still restores the exact field.
describe("ALV-N027 F5 part 16 focus after the discard question", () => {
  /** A panel with a Note (always there) and a step with its own field; the step's Back asks first when the step has typing. */
  function Stepped({ focusOpener = true }: { focusOpener?: boolean }) {
    const [step, setStep] = useState(false);
    const [typed, setTyped] = useState("");
    const [other, setOther] = useState("");
    const [pending, setPending] = useState(false);
    useEffectOnce(pending, () => { if (focusOpener) document.getElementById("opener-step")?.focus(); setPending(false); });
    const back = () => requestReplace(() => { setStep(false); setTyped(""); setPending(true); });
    return (
      <SidePanel open modal={false} title="Appointment" dirty={typed !== ""} onClose={() => {}}>
        <label>Note <textarea value={other} onChange={(e) => setOther(e.target.value)} /></label>
        {step ? (<div><label>Step field <input value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
          <label>Second <input /></label><button onClick={back}>Back</button></div>)
          : <button id="opener-step" onClick={() => setStep(true)}>Open step</button>}
      </SidePanel>
    );
  }

  it("Keep editing restores the exact field that had focus, with its value", async () => {
    const user = userEvent.setup();
    render(<Stepped />);
    await user.click(screen.getByRole("button", { name: "Open step" }));
    await user.type(screen.getByLabelText("Step field"), "11:15");
    await user.click(screen.getByLabelText("Second"));
    act(() => { requestCloseActive(() => {}); });
    await user.click(within(await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" })).getByRole("button", { name: "Keep editing" }));
    expect(screen.getByLabelText("Second")).toHaveFocus();
    expect(screen.getByLabelText("Step field")).toHaveValue("11:15");
  });

  it("discarding a step lets the caller focus the action that opened it (not the Note, not the title)", async () => {
    const user = userEvent.setup();
    render(<Stepped />);
    await user.click(screen.getByRole("button", { name: "Open step" }));
    await user.type(screen.getByLabelText("Step field"), "x");
    await user.click(screen.getByRole("button", { name: "Back" }));
    await user.click(within(await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" })).getByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Open step" })).toHaveFocus());
    expect(screen.getByLabelText("Note")).not.toHaveFocus();
  });

  it("when the caller's destination is genuinely unavailable, the removed field never sends focus to an unrelated first field: the title is the fallback", async () => {
    const user = userEvent.setup();
    render(<Stepped focusOpener={false} />);
    await user.click(screen.getByRole("button", { name: "Open step" }));
    await user.type(screen.getByLabelText("Step field"), "x");
    await user.click(screen.getByRole("button", { name: "Back" }));
    await user.click(within(await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" })).getByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Appointment" })).toHaveFocus());
    expect(screen.getByLabelText("Note")).not.toHaveFocus();
  });

  it("discarding while closing a modal gives focus back to its opener", async () => {
    const user = userEvent.setup();
    function Modal() {
      const [open, setOpen] = useState(false);
      const [v, setV] = useState("");
      return (<div><button onClick={() => setOpen(true)}>Open modal</button>
        <ModalDialog open={open} title="Edit" dirty={v !== ""} onClose={() => { setOpen(false); setV(""); }}>
          <label>Value <input value={v} onChange={(e) => setV(e.target.value)} /></label></ModalDialog></div>);
    }
    render(<Modal />);
    await user.click(screen.getByRole("button", { name: "Open modal" }));
    await user.type(screen.getByLabelText("Value"), "x");
    await user.keyboard("{Escape}");
    await user.click(within(await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" })).getByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Open modal" })).toHaveFocus());
  });

  it("discarding during a context replacement lets the new context take focus", async () => {
    const user = userEvent.setup();
    function Grid() {
      const [item, setItem] = useState("A");
      const [note, setNote] = useState("");
      const [pending, setPending] = useState(false);
      useEffectOnce(pending, () => { document.getElementById("ctx-heading")?.focus(); setPending(false); });
      const pick = (next: string) => requestReplace(() => { setItem(next); setNote(""); setPending(true); });
      return (<div><button onClick={() => pick("B")}>Item B</button>
        <SidePanel open modal={false} title="Item" dirty={note !== ""} onClose={() => {}}>
          <label>Note <input value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <h3 id="ctx-heading" tabIndex={-1}>{`Details of ${item}`}</h3>
        </SidePanel></div>);
    }
    render(<Grid />);
    await user.type(screen.getByLabelText("Note"), "x");
    await user.click(screen.getByRole("button", { name: "Item B" }));
    await user.click(within(await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" })).getByRole("button", { name: "Discard changes" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Details of B" })).toHaveFocus());
    expect(screen.getByLabelText("Note")).not.toHaveFocus();
  });
});

/** Runs `fn` after render whenever `when` is true (the post-render focus pattern the callers use). */
function useEffectOnce(when: boolean, fn: () => void) {
  useEffect(() => { if (when) fn(); }, [when]); // eslint-disable-line react-hooks/exhaustive-deps
}
