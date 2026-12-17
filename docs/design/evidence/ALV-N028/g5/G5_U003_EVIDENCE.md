# ALV-N028 preflight G5 - U-003 (note editor: saved text written over the clinician's edit)

Session CC-20261123-q4vn, 2026-12-11. Decision OD-4: the editor is unavailable until its note has loaded, without discarding intended input; the test
is corrected; a delayed-load test is added.

## Root cause
G3 reproduced it under load (2-4 failures per 120-160 runs, `g3/G3f_probe2_load.log`): right after `user.clear` the box held "Original" again, and
the typing was appended ("OriginalMy version"). The mechanism is in `NoteEditor`:
- the encounter, with its notes, arrives from a fetch, so React renders the editor at default priority and leaves its passive effects pending;
- the server-copy sync effect compared a `text` value captured by that render: `if (text === lastServer.current) setText(saved)`;
- when the clinician's first edit arrives before those effects have run, React runs the pending effect first. It saw the stale `text === "Original"`
  and queued `setText("Original")` after the edit's `setText("")`.

A second, related way to lose input: a box the clinician cleared, which happens to equal an older server copy, was treated as untouched and replaced
when a late note arrived.

## Change (`src/pages/clinical/notes/NoteEditor.tsx`)
- The sync decides on the box's live value (`boxNow` ref, set on every change), not on a value captured by an earlier render.
- `touched`: once the clinician has typed, the server copy never writes over the box. It is reset when the server holds exactly the box's text (an
  accepted save), so a later change, such as a Reload bringing in another clinician's edit, is followed again as before.
- OD-4: the box is `readOnly` (and `aria-busy`) until its first sync has run, so no typing can land before the saved note is in place. Nothing is
  discarded: the box is never cleared, and typing simply waits.

## Tests
- New `src/pages/clinical/notes/NoteEditor.test.tsx`, 5 tests:
  - ready with its note;
  - a late note does not write over a cleared box (the delayed-load test);
  - an untouched box follows the server;
  - after an accepted save, later server changes are followed;
  - **the race, deterministic:** rendered outside `act` at default priority; a MutationObserver edits the box after React commits it and before its
    effects run. The box must be read-only at that moment, and the edit must survive.
- Proof that the deterministic test reproduces the bug: on the old editor (from HEAD) the race test fails, and with the read-only assertion
  temporarily commented out it fails with `expected 'Original' to be ''`, the G3 symptom. The cleared-box test also fails on the old editor. Files
  restored afterwards.
- Negative control (the old stale comparison put back into the fixed editor): the cleared-box test fails; restored.
- Test correction in `src/ClinicalNotes.test.tsx` (stale tab): the test now waits until the box holds "Original" and is editable before editing (it
  waited only for the page heading).
- Clinical tests 46/46; every test file that renders clinical notes (17 files) 325/325; `tsc` clean.
- Real-backend `playwright.clinical-companion.config.ts` (types into notes): 9/9, 84 s wall.

## Repetition attempt (disclosed)
A temporary stress copy (stale-tab test with `repeats: 60`, 4 parallel processes) passed on the OLD editor as well, so warm repeats do not reproduce
the timing; it was deleted and is not evidence for the fix. G3's cold method (separate file runs, 28 s each) would need more than 10 minutes for a
meaningful sample, so it was not repeated. The deterministic race test replaces it, and it is the stronger proof.
