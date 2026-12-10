# ALV-N034 R02: acceptance evidence

Criteria: brief `PRE_ALV-N028_COMBINED_BRIEF.md` section 3, "Acceptance (ALV-N034)" 1 to 8 (approved rev4 `1bcb15d0…a8219`; wording correction disclosed in `docs/design/evidence/ALV-N034/BRIEF_CORRECTION.md`, corrected blob `cc819f28…edbe5f`). Runs:
- **server G1-2:** 38/38;
- **client C-1:** 174/174;
- **real-backend W-3:** 10/10;
- **real-backend W-6 (R02 follow-up, `practice-setup-wizard-resume-real-backend.spec.ts`, steps R0 to R2):** 3/3 (W-5 also 3/3; its committed log is incomplete, see `TEST_RESULTS.md`).

Walkthrough steps are named W0 to W9 and R0 to R2, as in the specs. Proposed: **8 of 8 passed.** Relative to R01, only AC-3 and AC-5 change: the sub-items R01 flagged are now exercised in the browser (W-6). AC-1, 2, 4, 6, 7 and 8 are R01's text unchanged.

## AC-1: Practice Owner taken to the wizard after first sign-in and password change; nobody else offered it; a direct call by any other account refused and audited. **Passed.**
- **Server (G1-2):**
  - `Anyone_but_the_owner_is_refused_and_audited_and_nothing_changes` ×3: Administrator, Deployment Administrator, front desk. Each gets 403 `not_practice_owner`, a `PracticeSetupRefused` audit row and no progress change.
  - `After_an_ownership_transfer_..._the_former_owner_is_refused`.
  - `The_owner_starts_..._audited_once`.
- **Client (C-1):**
  - "the dashboard opens the wizard while NotStarted".
  - "anyone but the Practice Owner is refused with the explanation".
  - `usePracticeSetup` does not call the route for non-owners: the code returns null before the request.
- **W-3 W0:**
  - The Deployment Administrator's dashboard shows the new notice and no setup card (`W0-01-deployment-notice.png`), and `GET /api/setup-wizard` returns 403 for that account.
  - The owner's first sign-in leads to `/change-password`, and after the change the URL is `/setup-wizard` at step 1 with server state InProgress (`W0-02-wizard-opened.png`).

## AC-2: Steps 1 to 6 create and edit through the existing APIs and permission checks; repeating or reloading creates no duplicates. **Passed.**
- **No new write path:** the wizard renders the existing tabs, which call the unchanged `configApi`/`accountsApi` functions. The diff adds only the GET/PUT `/api/setup-wizard` routes.
- **W-3 W1 to W8:** the location, staff, provider, operatory, appointment type and availability were created or edited through the wizard. After each lost answer or repeated save, the API count is exactly one (W1 location, W4 staff, W5 staff, W6 provider, W7 operatory and appointment type, W8 availability windows). W2 and W3 reload the page and edit again without duplicates.
- **W-3 W9 review step:** 1 location, 3 staff, 2 providers, 1 operatory, 1 appointment type, 1 provider with hours (`W9-review.png`).

## AC-3: Leaving and returning (including sign-out and sign-in) resumes at the last visited step; completed data is shown, not re-entered. **Passed.**
- **Server:** `Dismiss_keeps_progress_and_reopening_resumes_at_the_same_step`; `The_owner_starts_moves_and_reads_back...` (the last step is stored on the server, per practice, not per browser session).
- **Client:** "resumes at the last visited step recorded by the server" (Dismissed with step 5 opens at step 5).
- **W-3 W4:** the owner leaves the wizard for `/admin/users/{id}`, then returns to `/setup-wizard` and is back at step 2.
- **W-6 R1 (sign-out and sign-in, real browser):**
  - The owner saves practice information (name, phone) and a location on step 1, then an operatory on step 4. The server records `InProgress`, last step 4 (`R1-01-step4-saved.png`).
  - **Sign out** from the shell, then `GET /api/setup-wizard` answers 401: the session ended.
  - **Sign in** with the chosen password: the dashboard card reads "Practice setup is not finished yet (you stopped at step 4 of 7)." (`R1-02-dashboard-after-sign-in.png`).
  - **Continue practice setup** opens the wizard at step 4, whose step button carries `aria-current="step"` (`R1-03-resumed-step4.png`).
  - **Data shown, not re-entered:** the operatory is listed on step 4; on step 1 the practice name and phone fields hold the saved values and the location is listed. The API shows one practice record with those values, one location and one operatory. The server state is still `InProgress`, last step 4.

## AC-4: The review step shows what was configured and links back to each step; Finish marks setup Completed once; a repeated Finish is a no-op. **Passed.**
- **Server:** `Finish_completes_once_and_nothing_afterwards_undoes_it`; rules `Finish_completes_once` ×3, `A_repeated_finish_changes_nothing`, `Dismiss_..._never_undoes_completion`.
- **Client:** "Finish on the review step completes setup".
- **W-3 W9:**
  - The review lists each step's names (`W9-review.png`), and "Go back to step 4" opens step 4.
  - Finish shows "Practice setup is complete." and returns to the Dashboard, and the server state is Completed.
  - A second `finish` PUT returns the same `completedAtUtc`.

## AC-5: Dismiss possible at any step; manual configuration remains; dashboard card gone after Completed or Dismissed; after a dismissal the owner can reopen from Practice Configuration and resumes at the last step with progress intact. **Passed.**
- **Server:** `Dismiss_keeps_progress_and_reopening_resumes_at_the_same_step`; rules `Dismiss_keeps_the_progress...` ×4.
- **Client:**
  - "after a dismissal Practice Configuration offers Open guided setup".
  - "resumes at the last visited step" (from Dismissed).
  - "the dashboard shows Continue practice setup while InProgress".
  - The manual Practice Configuration tests are unchanged and pass.
- **Dismiss at any step:** the "Close guided setup" button is in the page header that every step renders. W-6 clicks it on step 4.
- **W-6 R2 (real browser):**
  - **Close guided setup** shows "Guided setup closed. Your progress is kept; reopen it from Practice Configuration." and returns to the Dashboard.
  - **No card after Dismissed:** there is no "Practice setup" region and no "Continue practice setup" link (`R2-01-dashboard-no-card.png`). The server records `Dismissed`, last step 4, `dismissedAtUtc` set. After a full reload of the dashboard there is still no card and no redirect to the wizard.
  - **Reopen from Practice Configuration:** "Open guided setup" opens the wizard at step 4 (`aria-current="step"`, `R2-03-reopened-step4.png`). The operatory, practice name, phone and location are shown, and the same values are in the API. The server state is `InProgress` again, last step 4.
  - `R2-02-configuration-open-link.png` caught Practice Configuration while its tabs were still loading. The link's presence and its result are proven by the assertions after that frame, not by the image.
- **W-3 W9:** after Completed the dashboard has no "Continue practice setup" card, and Practice Configuration has no "Open guided setup" link.
- **Manual configuration remains:** Practice Configuration opens normally after the dismissal (W-6 R2), and the manual tests are unchanged (C-1).

## AC-6: Refused or failed saves leave no partial state and show the existing message; the wizard's own routes are CSRF-protected and audited. **Passed.**
- **Server:**
  - `Malformed_changes_are_refused_without_a_write_and_the_change_route_needs_the_csrf_token`.
  - Audit events on start, resume, finish, dismiss and refusal (tests above).
  - `Concurrent_requests_leave_one_consistent_row_and_one_audit_row_per_event`.
- **Client:** a refusal (400/403/404/other 409) is passed through unchanged with no reload (unit test). The manual-configuration test shows the existing message.
- **W-3:** every conflict leaves the record unchanged (API checks in W2, W3, W5, W6, W7, W8).

## AC-7: After a save whose response is lost, resuming reloads before any retry and creates no duplicate; exactly one record exists and is shown as saved. **Passed.**
- **W-3:** `route.fetch()` sends each request to the real server, then `route.abort()` drops its response.
  - W1 location: one POST, one record, "Added the location."
  - W4 staff: one POST, no second POST, one profile; reissue proven (below).
  - W6 provider: one record for the staff member.
  - W7 operatory and appointment type: one record each.
  - Also practice information (W1), visit workflow (W2), location edit (W3) and availability (W8), each confirmed after a reload.
- **W-3 W5:** a staff request that never arrived is not saved. The retry carries the same per-submission key and produces exactly one profile and one login (`/api/auth/users` and `/api/config/staff` counts).
- **Client:** wizard tests for operatory (commit-and-drop and drop-before), staff, and reload failure (pending, no second write).
- **Password reissue after a confirmed staff save (W-3 W4):** assertions only, no image.
  - The owner opens the account in Security Administration, chooses "Reissue temporary password" and confirms.
  - The dialog "Temporary password reissued" appears, and `getByTestId("temporary-password")` matches `/\S{8,}/`.
  - The test passed (W-3 output, W4 line 49: `ok 5 ... the owner can reissue the password`).
  - The two screenshots of that dialog are excluded from the package.

## AC-8: A same-name record with different details (create) or a record changed elsewhere (PUT, stale row version or revision) is a conflict, never shown as saved; nothing written until the owner chooses; a stale retry of a PUT that had succeeded is a confirmed save. **Passed (usability limitation disclosed).**
- **W-3 conflicts:**
  - W2 practice information renamed elsewhere: conflict shown with both values (`W2-practice-conflict.png`). A repeated stale save still overwrites nothing; after reloading, the owner inspects and edits the current record successfully.
  - W3 location renamed elsewhere: conflict, then reload and edit.
  - W5 staff (same Practice Owner, same username, different details): new key, conflict, no new profile.
  - W6 provider with another specialty: conflict, the existing HYG kept (`W6-provider-conflict.png`).
  - W7 operatory `ROOM 1` vs `Room 1`: conflict, count 1. Appointment type `Exam` 45 vs 30: conflict, values unchanged.
  - W8 availability replaced elsewhere: conflict, the other schedule kept (`W8-availability-conflict.png`).
- **Stale retry of a PUT that succeeded (W-3 W2):** exactly one visit-workflow PUT, a reload GET before "Visit workflow saved". The direct probe with the old row version returns 200 with the same row version, and nothing is written. See the brief correction.
- **Client:** unit tests for stale retry (confirmed) and changed elsewhere (conflict); wizard tests for same-name conflict and same-owner staff conflict.
- **Limitation:** the conflict message uses system field names and raw values, its closing words mention "change the name" where no name applies, and the choices are text guidance (owner-accepted when reload, inspect and edit work, as shown in W2 and W3).
