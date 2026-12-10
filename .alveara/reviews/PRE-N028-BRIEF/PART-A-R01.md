# Combined pre-ALV-N028 brief, Part A (ALV-N034 Guided Practice Setup wizard): independent review R01

- **Decision:** CHANGES_REQUIRED (Part A only)
- **Reviewed snapshot:** commit `aae0a1d376ab0c44d693930c5485393a0f34d01a`; brief `docs/design/PRE_ALV-N028_COMBINED_BRIEF.md` revision 3, SHA-256 `9dcfc02ed91ccf1a9d076a8e93b13ebbd7d9bbbcd14d443d9bb72a2677ee9754` (verified by the reviewer against the request)
- **Request:** `.alveara/reviews/PRE-N028-BRIEF/PART-A-REVIEW-REQUEST.md`
- **Decision date:** 2026-12-10. Relayed by the owner; recorded by the implementation agent (session CC-20261123-q4vn) on the owner's Go. Part B is not covered by this decision.

## Reviewer's decision (verbatim)

Your request reached **Alveara Dental EHR Reviewer**, which is this chat. I reviewed Part A against commit `aae0a1d` and verified the committed brief’s SHA-256 against the request.

**Part A decision: `CHANGES_REQUIRED` for ALV-N034.** The wizard scope and execution order can stay as written. Two points need clarification before implementation:

1. **Define what happens when a save succeeds but its response is lost.** The brief promises duplicate-free retries while reusing existing configuration APIs. Staff creation already takes an idempotency key, but the location, operatory and appointment-type create actions do not take one. Specify when the wizard reloads saved data before offering a retry, and add a focused test proving that a lost response followed by resume creates no duplicate. Also correct the staff route in the brief to `POST /api/config/staff-members`. [Configuration controller](<C:/Users/firas/Documents/AI-Project-[Alveara-Dental]/src/Alveara.Api/Controllers/ConfigurationController.cs:115>) · [Staff controller](<C:/Users/firas/Documents/AI-Project-[Alveara-Dental]/src/Alveara.Api/Controllers/StaffMembersController.cs:19>)
2. **Align the handoff schema with the approved regression route.** The brief assigns ALV-N034’s broad regression to ALV-N028, while the schema’s explicit eligibility list omits ALV-N034. Update the schema to reflect the owner-approved route so the wizard can close on independent focused proof. [Handoff schema](<C:/Users/firas/Documents/AI-Project-[Alveara-Dental]/.alveara/HANDOFF_SCHEMA.md:26>)

The decision applies only to **Part A**. Commit `aae0a1d` remains untouched. I made no file changes, and the decision has not yet been recorded in `PART-A-R01.md`.

## Next (owner Go 2026-12-10)

Revision 4 of the brief addresses both findings; one planning amendment extends the deferred broad-regression route to ALV-N034, ALV-N035, ALV-N036, ALV-N031 and ALV-N032 (broad regression only; focused proof stays mandatory). The revised Part A goes back for independent review.
