# ALV-N027 slice 8 K2-only supplemental run: evidence note

- **Session:** CC-20261123-q4vn
- **Date:** 2026-12-05
- **Authority:**
  - the frozen plan `docs/design/ALV-N027_S8_K2_SUPPLEMENTAL_PLAN.md` revision 2 (SHA-256 `65de8c7e82ade2487a764d3746e41d2806e9741f367f3dc3f46d11918631f0c3`), frozen in `b1698a2` (review R24);
  - run Go R25 (`93ad6e61…e910`);
  - results review R26 (`f96c8dfb…989c`).
- **Status:** a **green supplemental K2 run**. It is a separate record, the fifth.
  - It is **not** a passing end-to-end campaign, and it does not continue or replace campaign 3.
  - **Campaign 3 stays permanently stopped** at its own K2, **2799/2801, not green** (`../campaign-3-stopped/`).
  - Campaigns 1 and 2 and the supplemental K3/K4 run stay separate.
  - **U-054 and U-072 remain open,** although neither appeared in this attempt.
  - This record does not close slice 8. A later, separate closure review decides that.

## Tree

- **HEAD:** `b1698a264675fe5611f1827cf8913ae273479f74`, the plan's freeze commit.
- **Source equivalence:** `git diff --name-only 239a417 HEAD -- src scripts` printed nothing before and after. So the client and server source equals the campaign 3 frozen tree `239a417`, which in turn equals `36eadde`.

## Result (`K2.log`)

| Item | Value |
|---|---|
| Command | `npx vitest run`, from `/C/Users/firas/Documents/AI-Project-[Alveara-Dental]/src/alveara-client` (the plan's upper-case path) |
| Attempts | one; no retry, capture or extra reporter |
| Test files | **207 passed (207)** |
| Tests | **2801 passed (2801)**; 0 failed, 0 skipped, 0 todo |
| Exit code | **0** |
| Time | 223 s wall clock (Vitest: 220.86 s), inside the 300 s cap |
| Plan outcome | the first, **2801/2801, green** (§4) |
| U-054, U-072 | did not occur |

## Checks (`checks.txt`), before and after, all passing

| Check | Result |
|---|---|
| P1 | HEAD `b1698a2` |
| P2 | `src`/`scripts` diff from `239a417`: 0 paths |
| P3 (before only) | the diff from `336a4a5` is exactly the plan and PROGRESS.md |
| P4 | exactly four working-tree entries: the two unrelated files, `Test-Data/`, and the uncommitted closure draft. The draft's SHA-256 `d643a642988cbf7bec2383a61b46f1790c134d1f5d7666f977b5227bd36086b4` was unchanged before and after |
| P5 | all 72 `Test-Data/` paths and hashes match the frozen inventory |
| P6 | residue `1 0 0` |

## Disclosures

1. **Header path:** the plan asks for the header's HEAD to be taken with `git -C` on the repository root's upper-case path.
   - The `/C/Users/…` form fails with "not a git repository". The same failure emptied the K3/K4 headers.
   - After a read-only test, the header used the Windows form `C:/Users/firas/Documents/AI-Project-[Alveara-Dental]`, which is the same upper-case root. It recorded the full HEAD above.
   - The client command itself ran from the plan's `/C/…/src/alveara-client` path, so the command under test is unchanged.
2. **Cap:** the 300 s cap was enforced as a hard `timeout 300` around the command. The run finished at 223 s, so the timeout never triggered.

## Files

| File | Source SHA-256 (in `…\scratchpad\s8-k2-supplemental\`, preserved) |
|---|---|
| `K2.log` | `cfdde6d71df2e413ce260f10c21223a72fecef1a9478a6bf7d0ba33b819a0c9c` |
| `checks.txt` | `5432d3a38a080bf7defbf042746009ad7ca61121574a9218a5490bcecda43521` |
| this note | — |

- **Line endings:** both files contain no CR, so their committed blobs equal the source hashes.
- **Evidence scan:** no secrets and no patient data.

## Committed-blob hashes (primary)

SHA-256 of each file's blob as committed (`git show <commit>:<path>`), taken from the staged index before the commit and re-verified after it. Neither file was normalised: each blob equals its source hash.

| File | Committed-blob SHA-256 |
|---|---|
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/supplemental-k2/K2.log` | `cfdde6d71df2e413ce260f10c21223a72fecef1a9478a6bf7d0ba33b819a0c9c` |
| `docs/design/evidence/ALV-N027_S8_FINAL_VERIFICATION/supplemental-k2/checks.txt` | `5432d3a38a080bf7defbf042746009ad7ca61121574a9218a5490bcecda43521` |

Review records, committed byte-unchanged in `.alveara/reviews/ALV-N027/`: S8-EVIDENCE-COMMITS-R21 (`9092dfb5…3d67`), S8-CLOSURE-DRAFT-R22 (`84a7e40a…8ba1`), S8-CLOSURE-AND-K2-PLAN-R23 (`9669cb3a…28d4`), S8-K2-PLAN-FREEZE-R24 (`b66cd144…2d2c`), S8-K2-SUPPLEMENTAL-GO-R25 (`93ad6e61…e910`), S8-K2-SUPPLEMENTAL-RESULTS-R26 (`f96c8dfb…989c`), S8-K2-EVIDENCE-COMMIT-R27 (`ae0bc32e…2102`).

**Commit count (R27): 11 files.** These are the 3 files of this folder, the seven review records R21–R27 and PROGRESS.md.
