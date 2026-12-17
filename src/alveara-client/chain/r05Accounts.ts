// ALV-N028 G9 (manifest S01.0150, R05 rows D1-D6 / raw log 113-117): the six staff logins the manual test week used, created in stage 1 and used by the
// later stages (for example manager1 in the Q-5cl permission and document checks). Not a test file (the chain config runs only stage-*.spec.ts).

export const R05_PASSWORD = "r05-staff-password-1!";
/** username -> role, as in R05 D1-D6. */
export const R05_STAFF = {
  frontdesk1: "FrontDesk",
  dentist1: "Dentist",
  hygienist1: "Hygienist",
  assistant1: "Assistant",
  billing1: "Billing",
  manager1: "OfficeManager",
} as const;
export type R05User = keyof typeof R05_STAFF;
