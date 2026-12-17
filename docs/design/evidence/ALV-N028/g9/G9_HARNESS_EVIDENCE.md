# ALV-N028 G9, step 1: harness and manifest corrections (review G9-BRIEF-R02)

Session CC-20261123-q4vn, 2026-12-12. Owner order: record both G9 reviews verbatim, then implement, starting with the harness and the R02 manifest corrections. Development runs of up to 45 minutes are authorized; each qualifying diagnostic run still needs its own approval. Push on hold.

## Reviews recorded verbatim
- `.alveara/reviews/ALV-N028/G9-BRIEF-R01.md`: CHANGES_REQUIRED, on snapshot 3ad67f7 (byte-identical copy of the reviewer's file).
- `.alveara/reviews/ALV-N028/G9-BRIEF-R02.md`: APPROVED_FOR_IMPLEMENTATION with mandatory checks, on snapshot 467e19d.

## Pinned R02 snapshot (historical bytes, never edited)
`pinned-R02-467e19d/` holds the reviewed bytes, taken with `git show 467e19d:<path>`:

| File | sha256 |
|---|---|
| brief | `0879653f11ed0011436158623d1f45c451f9ef1e4e1e39d5cafa7cf05bca255f` (as the review states) |
| manifest | `345c401b54a7437c41c484ab99555b5cb5ee479e31d4b6a61ad0e16c99844720` (as the review states) |
| overrides | `fc1230d45f8845e55b4dd9cb887ba0e4e5751b2402b440f063108e50ae36b93b` |
| generator | `10da5d621c0514378ad202efe546282979d49e45b60f741c30c4049e477f8c5a` |

`.gitattributes` marks `docs/design/evidence/ALV-N028/g9/**` as `-text`, so git never converts these bytes.

## R02 mandatory checks, and how each is met

| Check | Done |
|---|---|
| **Stable identity and order** | Every chain test title starts with `[<stepId>] <sourceId>`. The 40 existing tests were renamed this way; only the titles changed. `scripts/chain/ChainManifest.mjs` `checkRun` identifies each executed test by that id, checks its file, title prefix and blocking-finding tags against the manifest, and checks the actual execution order (sorted by each test's first `startTime` in the Playwright report), not the order in which suites are listed. The six `3.12` tests in stage 4 each have their own id (S04.0020 to S04.0070) |
| **Tags prove nothing on their own** | Each tag now has a state: `IN_PLACE`, `VERIFY`, `ADD` or `TO_BUILD`. A test title must carry exactly the blocking ids whose state is `IN_PLACE`; the check refuses a title claiming a finding that is not proven, or dropping one that is. Today only F-021, F-037 and F-155 are `IN_PLACE`. The stage-4 hosts are `VERIFY` (F-053, F-059, F-063, F-065) or `ADD` (F-061, F-071) and are confirmed in the re-verification step |
| **Hash provenance** | The generator hashes canonical text (UTF-8, CRLF to LF) and writes LF bytes; the folder is `-text`. Now the overrides file's raw and canonical hashes are identical (`5b2c8446...0205`), and the R05 hash `a2dfc619...9d5d` equals the committed R05 blob. **Current manifest: `171f1711c104b3d9e9d3d6d042121dd1d7d89d63a20e32fae0b06d73cfdd0229`** (raw = canonical). Generator `8e1c434c...9229`. Three repeat builds give the same bytes. The generator also refuses to change an id already written into a test title |
| **F-103 adoption** | The S07.0040 assertion now names (a) completion, (b) **adoption** of a procedure completed outside the plan, and (c) the append-only completion amendment, each attributed to the same patient's finalized encounter. After each one, the encounter's narrative, sections, signature and provenance must read back unchanged. Diagnosis refusal stays separate (S06 F-103-dx). OD-06 as amended governs |
| **Development ordering** | Checking the existing stages 0, 1, 3 and 4 before stage 2 exists is a **PARTIAL diagnostic**, labelled `PARTIAL` in the evidence, and is not a 0-4 prefix. Once stage 2 is built, 0-4 is proved in numeric accumulated order before any later stage. A PARTIAL check expects only the built steps of its selected stages. A FULL run (no `-OnlyStage`) expects every manifest step and is refused while any step is TO_BUILD |

## Harness changes
- Spec files are zero-padded: `stage-00/01/03/04.spec.ts` (git mv; titles only changed). `-OnlyStage N` filters `stage-NN[a-z]?\.spec\.ts`, so it includes substages. Checked: `--list` shows 40 tests in numeric order, and the stage-04 filter selects 7.
- `Invoke-AccumulatedChain.ps1`:
  - pins the manifest's canonical hash at the start and always passes `--manifest` and `--expect-manifest-sha`;
  - refuses `-RequireNoBlocking -OnlyStage` (exit 2) before anything starts.
- `Build-ChainEvidence.mjs`:
  - with `--manifest`, adds `manifestCheck { mode, manifestSha256, problems }` to the evidence;
  - any problem makes the run red (exit 1);
  - a `-OnlyStage` run is labelled `PARTIAL`;
  - `--require-no-blocking` without `--manifest` is refused (exit 2);
  - records carry the stable step id.
- A strict run refuses all of these:
  - a PARTIAL run;
  - a resumed run;
  - a manifest with TO_BUILD steps;
  - a manifest that was not pinned at the start, or whose hash changed during the run.

## Negative controls (`tests/stabilization/chain-manifest.test.mjs`, 10 tests, about 0.1 s)
Each refusal is checked on a synthetic report:
- missing step; duplicate step; two steps swapped; stage-10 before stage-02;
- skipped step; no result; interrupted step; `test.fail()` (expected status failed);
- empty report; partial report offered as FULL; unidentified title; unknown extra id; wrong file;
- blocking tag removed; blocking tag claimed but not proven; resumed run;
- **same source id collision**: two `3.12` tests swapping ids, or sharing one;
- PARTIAL never certifiable; FULL with an unbuilt step; manifest not pinned or changed;
- manifest validation: duplicate id, unordered stages, dangling consolidation, untagged blocking finding, tag claimed without IN_PLACE;
- a built test whose step still says TO_BUILD;
- the committed manifest checked against the register's 22 blocking findings and the committed specs;
- the canonical hash is the same for LF and CRLF;
- end to end through `run()`: a missing step gives exit 1 with a `MANIFEST` line; a full run gives exit 0; a partial run is labelled PARTIAL; strict without a manifest gives exit 2.

Mutation check: with the order comparison disabled, the two order tests fail; restored.

## Results
- `chain-manifest.test.mjs` 10/10. `chain-strict-register.test.mjs` 7/7: strict fixtures now carry a matching manifest, the builder-args test expects the manifest arguments, and there is a new strict + `-OnlyStage` refusal case. `chain-evidence` and `chain-runner-resilience` pass on their own.
- **Pre-existing, unrelated failures, logged as U-121, not fixed here:**
  - `production-composition.test.mjs`: 2 tests expect the pre-ALV-N032 clock registration text in `Program.cs`;
  - `dev-script-refusals.test.mjs` S-01/S-06: the test copies `Start-DevApi.ps1` without the `RestartLoop.ps1` it now calls.
  None of these files was touched in G9. When all files run in one `node --test` process, the runner self-tests also collide (they pass alone); run them per file.
- `node scripts/chain/ChainManifest.mjs --check-specs`: clean.
