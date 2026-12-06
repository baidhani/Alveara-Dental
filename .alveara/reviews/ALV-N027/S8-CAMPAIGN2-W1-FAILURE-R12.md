# ALV-N027 slice 8 campaign 2 W1 failure review R12

Date: 2026-12-05  
Decision: STOP campaign 2. Authorize one unchanged, standalone W1 recurrence check without additional diagnostic capture. Do not begin campaign 3 yet. No product or test fix, push, checkpoint or closure is approved.

## Evidence checked

- The saved `W1.log` records seven passing calendar tests, then the NO-SHOW test failing at `gotoCalendar` on the exact `Calendar` heading; five tests did not run. Exit 1. The failed locator is unrelated to date formatting.
- The automatic Playwright `error-context.md` shows the loaded app shell and the calendar error state: “Could not load the calendar. Check your connection and reload the page.” It does not identify the failed request or its cause. The snapshot is 18,627 bytes, SHA-256 `ed69f0a7ae4b4e7618d78f7494236436a09e916efc7306e3bd0cdccd0b558c84`.
- Campaign 2 reports P1–P8 passed, backend 339/339, W1 stopped at about 1,734 seconds, and residue `1 0 0`. The repository working tree still has only the three expected entries. W2–W9, CH and K1–K4 did not run.
- Earlier W1 passes are evidence of variability, not proof that this failure was transient. No cause or product fault has been established.

## Authorized next run

1. Before any run, preserve a byte-identical copy of the automatic `error-context.md` outside the repository, verify its hash against the value above, and leave campaign 2's logs and scratchpad untouched. A rerun may overwrite ignored `test-results/`.
2. Record U-096 as an **open observed failure of unknown cause**: W1's calendar data-load error during NO-SHOW, with this log and snapshot as evidence. Do not label it transient or resolved.
3. Run the **whole W1 calendar walkthrough once**, not only NO-SHOW, on the unchanged frozen tree `f7b5dbb`, with the same W1 config, `CALENDAR_E2E_OUT`, and build behavior, but a fresh output folder and full saved log outside the repository. Check the tree, the 72-file `Test-Data/` inventory, and residue before and after. Cap 5 minutes. Do not enable an API log, trace or other new capture.
4. Stop and report either result, including exact test counts, exit code, wall time, residue and the saved output path. If it fails, preserve any automatically created failure context before another Playwright run. No further rerun or capture is authorized by this decision.

This targeted check avoids repeating the 28 backend classes before learning whether W1 recurs. If it passes, campaign 2 remains stopped and a new full campaign still requires its own reviewed plan and Go. If it fails again, bring the evidence back for a capture decision.
