# ALV-N035 R01: next-story impact

- **ALV-N036, ALV-N031, ALV-N032:** staff are created with first/last name and phone; any new test or fixture creating staff uses `staffMemberNames`/`fillStaffNames` (e2e) or `TestStaffFields` (server). Display names may be shared: look staff up by id or username, never by name.
- **ALV-N028:** rows N35-1 to N35-5; U-110 preflight; the 14 changed real-backend specs; mask the secret screenshots; the new spec needs `playwright.staff-profile.config.ts` and a SetUp database.
- **Any staff picker:** use `distinguishStaffNames` for labels and keep the option value = id.
- **Photos:** any future blob-backed field must also be counted by `DocumentIntegrityService`, as `PhotoBlobId` is.
