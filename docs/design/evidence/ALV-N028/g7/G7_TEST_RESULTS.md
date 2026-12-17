# ALV-N028 preflight G7 (harness part): strict exit run and register agreement

Session CC-20261123-q4vn, 2026-12-11, base `9658ec0`, Node v24.19.0. The closure part of G7 comes after G9. Every run took under 10 minutes (the group ran in about 1 s).

## Changes (class T, harness)
- `scripts/Invoke-AccumulatedChain.ps1`: new `-RequireNoBlocking` switch, forwarded to the evidence builder as `--require-no-blocking` (the frozen exit run passes it); self-test hook `-PrintBuilderArgs` prints the builder's extra arguments and exits before anything starts.
- `scripts/stabilization/trackedExceptions.mjs`: `dispositionFindingIds()` reads the disposition register; `unregisteredStepFindings()` lists finding ids that steps name but that are neither an entry nor in `noExceptionFindingIds`; the validator checks `noExceptionFindingIds` (finding ids, not also entries, known to the disposition register).
- `scripts/chain/Build-ChainEvidence.mjs`: the register is loaded with the disposition register's ids (an unknown entry refuses the run, exit 2), and a step naming an unregistered finding refuses the run (exit 2, evidence kept). `--register`/`--disposition` exist for tests only.
- `docs/stabilization/TRACKED_EXCEPTIONS.json`: `noExceptionFindingIds: [F-007, F-049, F-151]` (named by stage-1 1.01 and 1.03 and stage-3 3.08; none has an entry). The 22 entries are unchanged.
- `docs/design/ALV-N028_BLOCKING_EXCEPTION_MAP.md`: the 22 entries mapped to their owner's approving review, the acceptance evidence naming each finding, and today's tagged steps (only F-021, F-037, F-155).

## Tests (`tests/stabilization/chain-strict-register.test.mjs`, 7/7, `G7_strict_register_tests.log`)
(a) every step PASS plus an unrelated OPEN blocking entry: non-strict 0, strict 1; (b) a register entry, or a no-exception id, unknown to the disposition register: refused (2); (c) a step naming a finding in neither list: refused (2); (d) a clean register (the only entry CLOSED with closedEvidence) with every step PASS: 0, strict too; the no-exception list's own validation; the runner check (`-PrintBuilderArgs` with and without `-RequireNoBlocking`); and the committed register agreeing with the disposition register and with every finding the committed chain specs name.

## Negative controls
- `G7_nc1_forwarding_removed.log`: the runner's forwarding line removed -> the runner test fails (1 of 7).
- `G7_nc2_refusal_removed.log`: the builder's refusal disabled -> case (c) fails (1 of 7).
Both files were restored from copies; `git diff` afterwards shows only the intended changes.

## Neighbouring harness tests
`G7_harness_group.log`: tracked-exceptions, chain-evidence, chain-strict-register, disposition-completeness, docs-hygiene: 52 tests, 51 pass, 0 fail, 1 skipped (pre-existing: the real Manual E2E log case runs only when `DISPOSITION_RAW_LOG` is set).
