# ALV-N035 R01: package exclusions

Three screenshots were **deleted from the working tree before any commit**; they are not in Git and not in this ZIP. They were produced by specs this story did not add (ALV-N034 wizard, ALV-N030 account bootstrap), on disposable `AlveraWalk_*` databases dropped after each run. No hash was recorded (the files were removed without being stored).

| Deleted file | Why |
|---|---|
| `W1a_screens/W4b-password-reissued.png` | shows a reissued temporary password (same shot as the ALV-N034 exclusions) |
| `W2b_screens/04-temporary-password.png` | shows the new owner's temporary password |
| `W2b_screens/02-setup-page.png` | shows the first-run setup token in clear (single-use, consumed) |

- **What replaces them:** the passing assertions of W1a W4 and W2b S14-b/S14-d in `W1a_output.txt` and `W2b_output.txt`.
- **Retained images:** all 30 opened and checked; none shows a password, temporary password or token.
- **Logs:** scanned for temporary-password, token and password patterns; only checksums and test titles matched.
- **Follow-up (ALV-N028, not done here):** make those two specs skip or mask the secret before the screenshot.
- **History:** ALV-N035 commits contain none of these. The ALV-N034 push hold (`35e0d0b`) is unchanged.
