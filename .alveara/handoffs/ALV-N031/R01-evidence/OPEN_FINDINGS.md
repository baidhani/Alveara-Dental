# ALV-N031 R01: open findings and deferred work

- **Fixed in this story:** S1 calendar read (snapshot isolation unavailable, row lock instead); S3 EF day ordering and AT TIME ZONE zone id; S4 tab on an unconfigured practice; S5 spec missing from `REAL_BACKEND_SPECS`.
- **NC-5 (resolved by owner option A):** the original control was not caught because the conditional insert prevents every duplicate before the unique index; T-5b now proves the index fallback.
- **AC-6 flag:** no test scans stored notification rows and audit details for PHI (schema checks and inspection only).
- **Deferred to ALV-N028:** rows N31-1 (full backend), N31-2 (migration on a populated copy), N31-3 (full client), N31-4 (the new spec and neighbours in the consolidated run), N31-5 (repository checks and leak accounting).
- No new U-finding.
