# ALV-N027 Slice 8 Step 4a commit review R05

Status: Step 4a commit accepted. APPROVED for the Step 4b partial-work restore procedure only.

## Commit inspected

- Local HEAD is `4b25a92a238169f5107415a606479a8e2fca2704`.
- Its 24 paths are the ten Step 4a code files, nine evidence files, four unchanged review records, and `PROGRESS.md`. No parked Step 4b path or unrelated file is in the commit.
- The committed evidence note makes the ten code-file blob hashes primary and retains the failed build, intentional diagnostic failure, passing 5/5 migration and 5/5 inventory runs, clean EF model check, and missing-import process deviation.
- Git status still shows only the unrelated execution-plan edit and ALV-N013 draft.
- The sole stash entry is SHA `b5a018f4c995c7761448753ace6bbf01d930f6cd`, with the expected Step 4b message. Its path list has exactly the ten inventoried Step 4b files.

## Restore ruling

Follow implementation-plan revision 4's recorded-SHA procedure. First recheck the ten scratchpad copies and the two unrelated files' hashes. Confirm the exact stash SHA still exists, then `git stash apply b5a018f4c995c7761448753ace6bbf01d930f6cd` (no positional reference and no `pop`). Check all ten restored **working-copy** SHA-256 values against the plan's inventory, including `Alveara.Api.csproj` with its original Windows line endings. Confirm the two unrelated files remain unchanged and the stash contains no unexpected path.

If apply conflicts or any hash differs, stop with the stash and scratchpad copies retained; report the exact mismatch. If every hash matches, the plan permits dropping only the stash entry whose SHA is the recorded one, then removing the verified scratchpad copies. Report the resulting status and the ten hash checks.

This is restoration of parked, previously reviewed partial work, not approval to finish Step 4b code, build, test, commit, push, or checkpoint.
