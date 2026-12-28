Written for: the owner, who runs the final manual E2E on RC-PRE-N013 R05 (and the reviewer who later reads its results).

# RC-PRE-N013 R05 manual E2E: setup note R01 (2026-12-22)

This note goes with `MANUAL_E2E_RUN_SHEET_R05_R01.md`, which is unchanged. Where they differ, the commands in this note replace the run sheet's sections 2, 3 and 5.

The accepted Stage 2 record (`.alveara/reviews/RC-PRE-N013-RESUME/R02.md`) and both original window verdicts are unchanged: R04 Window 1 PASS, R05 Window 2 FAIL at W41.

## 1. Owner approval recorded

The owner approved on 2026-12-22, covering:

- **FR-4:** a fresh, dedicated synthetic database for the manual E2E;
- a **private copy** of the manual E2E launcher that serves the verified R05 test build;
- **one** empty start-and-stop smoke test against a new throwaway `AlveraWalk_owner_<id>` database.

Not approved: starting the owner's manual E2E, creating the real manual session, or N013 coding.

## 2. Synthetic dataset approach (FR-4)

- Each manual session creates a new `AlveraWalk_owner_<8 hex>` database on `.\SQLEXPRESS`, migrated at R05 and left **Fresh** (Setup mode).
- All data in it is synthetic and entered by hand during the run sheet. There are no accounts or patients until you create them.
- Never AlveraDev, an existing test database, or a restored old checkpoint.
- The session database and its folder are removed by the verified teardown when you stop.

## 3. The private launcher

The launcher is kept outside git, in the private RC-PRE-N013 evidence folder (`manual-e2e-prep\launcher\Start-OwnerE2E-R05.ps1`, SHA-256 `f63b8b3c…dd18`). It was generated from the frozen R05 `scripts/Start-OwnerWalkthrough.ps1` by anchored replacements, and the diff is kept beside it.

It changes only these things:

1. It dot-sources the frozen R05 scripts from their own folder.
2. **No `dotnet build`.** It uses the prebuilt product API; migrations still run with `dotnet ef database update --no-build`, against the new session database only.
3. **No Vite dev server.** It sets `ClientBuildPath` to the R05 `src\alveara-client\dist`, so the product API serves the verified build on `http://127.0.0.1:5072`.
4. Before it reports ready, it runs `scripts/stage2/ClientServingCheck.mjs` against the accepted R04 Window 1 build identity, and fails on any difference.

Every refusal, the session file, the API supervisor and the teardown are unchanged. There are no test-support routes, no ChainHost, no account seeding and no setup token. The R05 worktree and its checked-in launcher are untouched.

## 4. Smoke test verdict: PASS (session `<session>`, the one authorized session)

| Check | Result |
|---|---|
| Starting point | R05 at `bd413ad5…`, clean; build identity PASS against Window 1; product `Alveara.Api.dll` equal to the recorded build. 38 databases on the instance (AlveraDev, the 33 pre-existing test databases, 4 system), no AlveraWalk database; ports 5072 and 5173 free |
| Start | exit 0 in 25 s. Created only `AlveraWalk_owner_<session>` (its two files in the test-data database folder) and the session folder (`Backup`, `Keys`, `PdfWork`, `Storage`, session file, supervisor log) |
| Running | the product API (`src\Alveara.Api\bin\Debug\net10.0\Alveara.Api.dll`) under its supervisor; no dev server (5173 not listening); `GET /api/setup/status` → `{"mode":"setup","setupAvailable":true}`; 106 migrations, no bootstrap row (Fresh) |
| Served build | **PASS**: 11 of 11 files match build `108b01293149e19c` (the recorded identity); the shell has no `/@vite/client` |
| Not done | no setup token, no accounts, no MFA, no data, no checklist step |
| Teardown | frozen `Stop-OwnerWalkthrough.ps1`: supervisor and API stopped and confirmed gone; database dropped and confirmed gone; session folder deleted and confirmed gone |
| After | database list and leak inventory **identical** to the start; ports free; R05 clean; product binaries and build identity unchanged |

The stop script exited with **2**, which means "clean, but residue is not 1 0 0". It reported residue `33 0 0`: those are the 33 pre-existing `AlveraTest_` databases you asked to protect, with no AlveraWalk and no chain database left. Its built-in "1 0 0" expectation predates those databases. So expect exit 2 with `33 0 0` after your own session too. Any other figure is a finding.

The smoke evidence is kept privately: start and stop logs, session record, inventories, build identity before and after.

## 5. Your commands

Each block starts in the frozen R05 worktree.

**Start** (refuses if ports 5072 or 5173 are busy, or if anything with the new name exists):

```powershell
Set-Location -LiteralPath '<r05-worktree>'
& '<private-evidence-root>\RC-PRE-N013\manual-e2e-prep\launcher\Start-OwnerE2E-R05.ps1'
```

Expect:
- `PASS client serving manual-e2e-start: 11 of 11 files match build 108b01293149e19c`;
- then `Ready. Session file: …\owner-walkthrough\<id>\session.json`.

Keep that session file path.

**Setup token.** Run this only in your own interactive PowerShell window. Don't paste the token into any chat.

```powershell
Set-Location -LiteralPath '<r05-worktree>'
.\scripts\Show-OwnerSetupToken.ps1 -SessionFile '<session file>'
```

Then open a fresh private browser window at **`http://127.0.0.1:5072/setup`**. Use that address even if a message names port 5173, because no dev server runs.

**Recheck the served build at any time:**

```powershell
Set-Location -LiteralPath '<r05-worktree>'
node scripts\stage2\ClientServingCheck.mjs --dist src\alveara-client\dist --base http://127.0.0.1:5072 --expect '<test-data-root>\Temp\rc-pre-n013-stage2\20261221-225159-w1-fdc1f361\reports\build-identity.json' --when manual-e2e-recheck
```

**Stop** when you're done, or if anything goes wrong:

```powershell
Set-Location -LiteralPath '<r05-worktree>'
.\scripts\Stop-OwnerWalkthrough.ps1 -SessionFile '<session file>'
```

Expect each step "confirmed gone", and residue `33 0 0` with exit 2 (see section 4).

## 6. Where results go

- Fill in the run sheet's Observation column.
- Keep screenshots, exported files and your notes in the private RC-PRE-N013 evidence folder, in a new `manual-e2e\<date>` subfolder. Never put them in git or a chat.
- The reviewer gets a summary: case numbers, PASS / FAIL / BLOCKED, and finding text without patient-like values.

## 7. Step 13.06: the restore check

13.06 needs a checkpoint taken **during your real session**, after checklist section 3 (scheduling). **No backup was taken now.**

**Take it.** Do this with the session running, and before section 4. Replace `<id>`; `<session folder>` is the folder that holds `session.json`.

```powershell
Set-Location -LiteralPath '<r05-worktree>'
$db  = 'AlveraWalk_owner_<id>'
$bak = '<session folder>\Backup\checkpoint-after-section3.bak'   # a folder the SQL Server service can write
sqlcmd -S '.\SQLEXPRESS' -E -b -Q "BACKUP DATABASE [$db] TO DISK = N'$bak' WITH COPY_ONLY, INIT, CHECKSUM"
sqlcmd -S '.\SQLEXPRESS' -E -b -Q "RESTORE VERIFYONLY FROM DISK = N'$bak' WITH CHECKSUM"
sqlcmd -S '.\SQLEXPRESS' -E -W -Q "RESTORE HEADERONLY FROM DISK = N'$bak'" | Select-String $db
```

Check that:
- the database name is exactly the session's `AlveraWalk_owner_<id>`, never AlveraDev;
- `VERIFYONLY` reports the backup set is valid;
- `HEADERONLY` shows that database name and `IsCopyOnly` = 1.

Then copy the `.bak` into your private `manual-e2e\<date>` folder. The session Backup folder is deleted at teardown.

**Restore for 13.06** (agent-assisted on your say-so; the same database name only; the API reconnects):

```powershell
sqlcmd -S '.\SQLEXPRESS' -E -b -Q "ALTER DATABASE [$db] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; RESTORE DATABASE [$db] FROM DISK = N'$bak' WITH REPLACE, CHECKSUM; ALTER DATABASE [$db] SET MULTI_USER;"
```

Then sign in, and check that the data is as it was at the checkpoint and whether documents uploaded after it are still on disk.

**If you skip the checkpoint,** mark 13.06 **BLOCKED** and carry it into the clearance decision.

## 8. Still needed before you begin

- An authenticator app.
- Two strong passwords.
- Browser zoom, Narrator, and 1440 / 390 px window sizes (run sheet section 3).

No blocker remains on the tooling side.

All services are stopped.
