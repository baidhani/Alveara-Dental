# ALV-N027 V4 Q1 probe Go — R60

Date: 2026-12-08
Decision: GO for Q1 only, once, on the approved R3 source and manifest. Q2–Q4, V4 and BR-7 remain held.

## Verified immediately before Go

- Approved manifest `v4-r3.sha256`: SHA-256 `59b67390cfc71d54fc3141fe24db5d3e2e2cea22de79aebc45be3e7c90531554`.
- Four on-disk R3 source hashes match review R59, including `v4.sh` `489cc68d500f0cac48901607e48c2b1b42dd894803b86ae4abccf82c57486085`.
- Repository HEAD is `1b0083eb0b1b86b7bde4aa32643b36949fbb1b8b`; the 13 expected status entries remain, and `git diff -- src` hashes to `bd18e2d2b52bbfb8b5f9ba928cec8a3236426e0a58906b7b34b776d440253f84`.
- `scratchpad/v4-probes/Q1` does not exist.

## Authorized execution

From Git Bash, run once:

```bash
V4_MANIFEST_SHA=59b67390cfc71d54fc3141fe24db5d3e2e2cea22de79aebc45be3e7c90531554 bash /c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/v4-plan-r3/v4.sh q1 /c/Users/firas/AppData/Local/Temp/claude/dfe629a69afb811c/afb95fc1-46b3-41b8-895f-3a50adaec3d9/scratchpad/v4-probes/Q1
```

Q1 creates its fresh scratchpad evidence folder and starts an independent sentinel, a timeout child and a plain exit-137 child, plus short-lived read-only identity checks. The after-gate reads repository, `Test-Data/`, ports and SQL state; it does not create or drop a database. The sentinel is expected to exit on its own after about 180 seconds; do not stop it manually.

Require the reported Q1 checks: timeout status and raw code; child PID plus start time and confirmed termination; sentinel PID plus start time matching before and after; plain exit 137 classified as `EXIT 137`; post-run gates PASS; Q1 exit 0. Save full logs and SHA-256 hashes. If the timeout attribution or identity is ambiguous, any check fails, or the command does not complete within the previously accepted 15-minute observation deadline, stop observation and report what is known and NOT_VERIFIED. Do not retry, kill processes manually, clean up by hand, or proceed to Q2 without a separate decision.

