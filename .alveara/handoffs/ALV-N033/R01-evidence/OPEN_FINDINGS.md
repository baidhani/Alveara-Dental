# ALV-N033 R01: open findings

| Item | State | Relation to ALV-N033 | Proposed disposition |
|---|---|---|---|
| U-105: stale `PermissionPolicyWriteTests` ImportDocuments test | OPEN (`ade7bfd`) | Sole G1-2 failure. Reproduced on the unchanged baseline `55cd95e` (BASELINE-1), so it is not caused by ALV-N033. | Test-only correction before ALV-N028's full backend run. Not fixed in this package. |
| Wrapper exit 255 on earlier server runs | unrecorded in the ledger | Separate from the `dotnet test` exit codes. G3's wrapper exit was 0. | Reviewer to decide whether it needs a U-number. |
| W-1 screenshot 10: the Practice Owner row's Disable button appears enabled | unverified observation | Account-disable UI, not MFA. Does not change W-2's 8/8. | Reviewer to decide whether it becomes a U-finding to be checked. |
| AC-2 indirect sub-items: old TOTP codes; outstanding login challenge | proof gap | Proven by design and by asserting the stamp rotation and the null secret. No direct test. | Reviewer disposition: accept as indirect, or require a direct test (a small server test). |
| V2: existing `MfaEnrollmentRequired.test.tsx` timing | corrected test-only | The same timing assumption is in the baseline source; how often it fails there is not established. | None further. |

The findings ledger (`docs/stabilization/UNASSIGNED_FINDINGS.md`) is not changed by this package. U-051 stays ASSIGNED to ALV-N033 until closure.
