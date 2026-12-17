# ALV-N036 R01: package exclusions

- **Nothing deleted.** The walkthrough produced five screenshots; all are committed and packaged, each opened and checked (no password, temporary password or token). The spec captures only the calendar drawer and the cancellations report.
- **Logs:** scanned for password and token patterns before packaging (`s1`-`s5`: only two mocked test titles mention "Password"; `s0`: only schema names such as `SetupTokens` and `TemporaryPasswordExpiresAtUtc` and a compiler-warning file path). No secret value.
- `Test-Data/` is untracked, not committed, not packaged.
- **History:** ALV-N036 commits add no secret file. The existing push hold is unchanged.
