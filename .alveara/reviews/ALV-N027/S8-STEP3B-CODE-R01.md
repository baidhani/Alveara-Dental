# ALV-N027 slice 8 Step 3b code — review R01

- Date: 2026-12-05
- Decision: **GO for the focused Step 3b runs after one accessibility assertion is added.** Commit, push and checkpoint remain separate decisions.

The code converts the listed blocked-time and patient-appointment date displays using `formatDateOnly`/`localWhen`. The date input, URL, comparison and request values remain ISO. The new range sentence in `SchedulingPreviewTab.tsx:95` is a genuine group C inventory gap and belongs in Step 3b; record it as gap 3. Its containing component and the `ProviderBlocks` child subscribe to the format store. The reported type check and plain-Node authoring check are not run evidence, so retain the proposed hard checks.

One visible accessibility string is changed but has no exact assertion: `AvailabilityTab.tsx:422` now says `Remove blocked time starting 01/14/2030 12:00`. In the existing `ConfigurationHubPage.test.tsx` test that creates and checks the 2030-01-14 Lunch row, assert that row's Remove button has this exact accessible name. Keep the existing row, POST body, saved notice and business assertions. This pins the date-bearing label separately from the start cell. The existing delayed-REMOVE test can keep its broader locator.

The patient-appointments gap-capture test still has `pre-change capture` in its title after conversion. Update the title and adjacent comment to describe the current formatted display while retaining the same link and ISO href assertions.

Then run type check, hard guard and hook check with saved renderer list, K4, and G2 separately with full saved output and the existing stop rules. Do not run a broad suite under this approval. The PROGRESS correction for Step 3a should be a new tagged entry in the next documents commit; preserve the original entry. U-094 stays open, and `ScheduleView.tsx:59` remains for Step 3c review.
