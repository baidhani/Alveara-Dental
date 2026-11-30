import { describe, it, expect } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import { DialogMessageScope, useDialogMessageScope, useRoutedDialog } from "./dialogMessageRouting";

// ALV-N027 S3-11 (A4 F5; owner 2026-11-29): the shared routing of a panel's messages while one of its dialogs is open.

function Dialog({ name, open, onFail }: { name: string; open: boolean; onFail: () => void }) {
  useRoutedDialog(open);
  if (!open) return null;
  return <section aria-label={`Dialog ${name}`}><button type="button" onClick={onFail}>Fail {name}</button></section>;
}

function Panel({ showB = true }: { showB?: boolean }) {
  const [pageConflict, setPageConflict] = useState<string | null>(null);
  const scope = useDialogMessageScope<string>(setPageConflict);
  const [openA, setOpenA] = useState(false);
  const [openB, setOpenB] = useState(false);
  const fail = (what: string) => { if (scope.inDialog()) scope.setDialogConflict(what); else setPageConflict(what); };
  return (
    <DialogMessageScope scope={scope}>
      {pageConflict && !scope.dialogShown && <p role="alert">Page: {pageConflict}</p>}
      {scope.dialogConflict && <p role="alert">In dialog: {scope.dialogConflict}</p>}
      <button type="button" onClick={() => setOpenA((o) => !o)}>Toggle A</button>
      <button type="button" onClick={() => setOpenB((o) => !o)}>Toggle B</button>
      <button type="button" onClick={() => fail("page failure")}>Fail on the page</button>
      <button type="button" onClick={() => setPageConflict(null)}>Reload page</button>
      <Dialog name="A" open={openA} onFail={() => fail("conflict A")} />
      {showB && <Dialog name="B" open={openB} onFail={() => fail("conflict B")} />}
    </DialogMessageScope>
  );
}

const click = (name: string) => act(() => { screen.getByRole("button", { name }).click(); });

describe("dialog message routing", () => {
  it("routes a failure to the open dialog only, once, and hands a held conflict back to the page when the dialog closes", () => {
    render(<Panel />);
    click("Toggle A");
    click("Fail A");
    expect(screen.getAllByRole("alert")).toHaveLength(1);                                    // one live region, inside the dialog
    expect(screen.getByRole("alert")).toHaveTextContent("In dialog: conflict A");
    click("Toggle A");                                                                         // close
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent("Page: conflict A");                 // normal page routing resumes with the conflict
  });

  it("does not route anything while no dialog is open", () => {
    render(<Panel />);
    click("Fail on the page");
    expect(screen.getByRole("alert")).toHaveTextContent("Page: page failure");
  });

  it("keeps the page quiet while a dialog is open, even with an older page conflict", () => {
    render(<Panel />);
    click("Fail on the page");
    click("Toggle A");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();                             // the page copy is not shown behind the dialog
    click("Toggle A");
    expect(screen.getByRole("alert")).toHaveTextContent("Page: page failure");
  });

  it("does not let a second dialog inherit the first one's conflict", () => {
    render(<Panel />);
    click("Toggle A");
    click("Fail A");
    click("Toggle A");                                                                         // A closes; its conflict goes to the page
    click("Reload page");
    click("Toggle B");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();                             // B starts clean
    click("Fail B");
    expect(screen.getByRole("alert")).toHaveTextContent("In dialog: conflict B");
  });

  it("clears the routing when a dialog unmounts while open", () => {
    const { rerender } = render(<Panel />);
    click("Toggle B");
    click("Fail B");
    expect(screen.getByRole("alert")).toHaveTextContent("In dialog: conflict B");
    rerender(<Panel showB={false} />);                                                        // B unmounts without closing
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent("Page: conflict B");                 // released to the page, not left in a dead dialog
    click("Fail on the page");                                                                // no dialog open any more: page routing
    expect(screen.getByRole("alert")).toHaveTextContent("Page: page failure");
  });

  it("does not let a dialog that closes late release the scope of a newer dialog", () => {
    render(<Panel />);
    click("Toggle A");
    click("Toggle B");                                                                         // B opens while A is still open (the newer owns the scope)
    click("Toggle A");                                                                         // A closes late
    click("Fail B");
    expect(screen.getByRole("alert")).toHaveTextContent("In dialog: conflict B");           // still routed to B
  });
});
