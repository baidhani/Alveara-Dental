# ALV-N034 R03: test results

R03 ran **no tests**. It ran only `npx playwright test --list`, four times, from `src/alveara-client` (output committed in `3230f1c`):

| Listing | Result |
|---|---|
| M-0 mocked `desktop` + `tablet`, before the fix (`playwright.config.ts` as at `385a97d`) | 254 tests in 19 files; 26 wizard entries |
| M-1 the same, after the fix | 228 tests in 17 files; 0 wizard entries |
| M-2 `playwright.practice-setup-wizard.config.ts` | 10 tests in 1 file |
| M-3 `playwright.practice-setup-wizard-resume.config.ts` | 3 tests in 1 file |

Carried forward unchanged, per review R02 ("carry forward W-3 and W-6 with the equivalence documented"):
- G1-2: 38/38
- C-1: 174/174
- W-3: 10/10 (`R01-evidence/TEST_RESULTS.md`)
- W-6: 3/3 (`R02-evidence/TEST_RESULTS.md`)

The equivalence is set out in `R03.md`.

## Committed file hashes (SHA-256 of `git show 3230f1c:<path>`)

| File | SHA-256 |
|---|---|
| `docs/design/evidence/ALV-N034/r03/M-0_mocked_list_before.txt` | `64196a5cf0aedf11805da246da7c85e0e428bab8febcf0cbd597c4011c0d0197` |
| `docs/design/evidence/ALV-N034/r03/M-1_mocked_list_after.txt` | `49bf018f580d7f375fa2158fafa31cdefa67130754871bad7eb42e1a9bb4b681` |
| `docs/design/evidence/ALV-N034/r03/M-2_wizard_config_list.txt` | `19707dcc480c748d7e869c3836fdc77fa05f6b5bbc6a92a8972d9c042b7b668f` |
| `docs/design/evidence/ALV-N034/r03/M-3_resume_config_list.txt` | `a5b5e270b97780217cbf85ef0af2323dff3edf4739427264366b0ade981a771f` |
| `src/alveara-client/playwright.config.ts` | `d02b115d81e9f388ebdccf5d3905b420989f1c3f37f06eab30fa17ca2eb49240` |
