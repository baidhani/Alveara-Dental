# ALV-N027 slice 7 final verification — P2 ruling and Go

- Date: 2026-12-04
- Freeze commit: `4fe9fcdd91aca95bffede4b34d3f20a3d24b674e`
- Frozen manifest SHA-256: `ac6bb8111a961c10f9dcccef0fc6e12d049aeb19a1d78d60ede02f93f4400ce5`
- Decision: **P2 exception approved; GO for the frozen campaign.**

I independently checked the diff from `dc241e9` to `4fe9fcd`. It contains exactly four documents: the manifest, PROGRESS.md, and the two manifest review records. The committed hashes of the manifest and both review records match their reviewed copies. No product or test file changed in the freeze commit.

For **pre-run check P2 only**, treat the exact following four-file list as passing:

1. `.alveara/reviews/ALV-N027/S7-FINAL-MANIFEST-R01.md` — SHA-256 `3cb1c219bab85569914fb1b6758618bb5587f78dba397d108335f875cb2f33ba`;
2. `.alveara/reviews/ALV-N027/S7-FINAL-MANIFEST-R02.md` — SHA-256 `41be3a7d846a2ee6342ba6b3c8cf50c338295245d4fde30f5ac5b98067915632`;
3. `PROGRESS.md`;
4. `docs/design/ALV-N027_S7_FINAL_VERIFICATION_MANIFEST.md` — SHA-256 `ac6bb8111a961c10f9dcccef0fc6e12d049aeb19a1d78d60ede02f93f4400ce5`.

Every other pre-run check, class, command, known-failure signature, cap and stop rule in the frozen manifest remains binding. `HEAD` must still be `4fe9fcd` when the campaign starts. Do **not** copy or commit this ruling into the repository before the campaign; that would change the P2 diff and the frozen HEAD. Preserve this ruling for the closure record after the runs.

Run one entry at a time, stop on any unknown failure, and record actual N/M and duration. The full client suite is not green if U-054 or U-072 recurs, even when signatures match. No push, checkpoint or slice 7 closure is authorized here.
