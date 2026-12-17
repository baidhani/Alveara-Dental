import { test, expect } from "./harness";   // G9 R01: every step runs under the 14.e / 14.f checks
import type { Page } from "@playwright/test";
import { call, signIn } from "./stage3-support";
import { R05_PASSWORD } from "./r05Accounts";
import { searchPatients } from "./patientSearch";

// ALV-N028 G9: stage 2, first file - patient registration (R05 2.02-2.13; manifest S02.0010 to S02.0110). Runs after stage 1, which already registered Alice
// Anderson and Brian Baker (S01.0070, the minimal 2.01), so 2.02 opens Alice's record instead of creating her again and 2.08 adds Carla and Daniel next to the
// existing Brian. Everything is done as the R05 front desk (frontdesk1, enabled with its role in S01.0150).
// Names, phones and addresses are distinct from the ones stage 3 looks up by exact full name (Alice Anderson, Brian Baker, Cara Carter, Dev Dalton).

test.describe.configure({ mode: "serial" });

type Detail = { id: string; firstName: string; lastName: string; dateOfBirth: string; phone: string; addressLine1: string; city: string; state: string; postalCode: string; rowVersion: string;
  guarantor: { id: string } | null; guaranteeFor: { id: string }[] };
type Summary = { id: string; firstName: string; lastName: string; dateOfBirth: string; phone: string };

let desk: Page;
const ids: Record<string, string> = {};
const person = (firstName: string, lastName: string, extra: Record<string, unknown> = {}) => ({
  firstName, lastName, dateOfBirth: "1990-06-15", sex: "Female", phone: "555-020-0200", addressLine1: "20 Elm St", city: "Springfield", state: "IL", postalCode: "62702", ...extra,
});
const register = (body: Record<string, unknown>, key: string) => call(desk, "post", "/api/patients", body, { "Idempotency-Key": `chain-stage2-${key}` });
const search = async (q: string) => searchPatients<Summary>(desk, q);
const detail = async (id: string) => (await (await desk.request.get(`/api/patients/${id}`)).json()) as Detail;
const named = async (first: string, last: string) => (await search(last)).filter((p) => p.firstName === first && p.lastName === last);

test.beforeAll(async ({ browser }) => {
  desk = await (await browser.newContext()).newPage();
  await signIn(desk, "frontdesk1", R05_PASSWORD);
});

test("[S02.0010] 2.02 Alice's record (registered in S01.0070) opens with the fields she was registered with", async () => {
  const [alice] = await named("Alice", "Anderson");
  expect(alice, "Alice Anderson is registered").toBeTruthy();
  ids.alice = alice.id;
  expect(await detail(alice.id)).toMatchObject({ firstName: "Alice", lastName: "Anderson", dateOfBirth: "1985-03-14", phone: "555-010-0102", addressLine1: "1 Main St", city: "Springfield", state: "IL", postalCode: "62701" });
  await desk.goto(`/patients/${alice.id}`);
  await expect(desk.getByText("Alice Anderson").first()).toBeVisible();
  await expect(desk.getByText("03/14/1985").first()).toBeVisible();                                     // the practice date format (default MDY)
});

test("[S02.0020] 2.03 registering the identical person again is refused as an exact duplicate and names the existing record", async () => {
  const again = await register(person("Alice", "Anderson", { dateOfBirth: "1985-03-14", phone: "555-010-0102", addressLine1: "1 Main St", postalCode: "62701" }), "alice-again");
  expect([again.status, again.body.error, again.body.existingPatientId]).toEqual([409, "duplicate_patient", ids.alice]);
  expect(await named("Alice", "Anderson")).toHaveLength(1);
});

test("[S02.0030] 2.04 a near match (Alicia, same birth date and address) is returned with the candidates to compare; registering anyway needs a reason (F-036, D-02a)", async () => {
  const alicia = person("Alicia", "Anderson", { dateOfBirth: "1985-03-14", addressLine1: "1 Main St", postalCode: "62701", phone: "555-020-0201" });
  const warned = await register(alicia, "alicia");
  expect([warned.status, warned.body.error]).toEqual([409, "possible_duplicate"]);
  const candidates = warned.body.candidates as { id: string }[];
  expect(candidates.map((c) => c.id)).toContain(ids.alice);
  const noReason = await register({ ...alicia, acknowledgedDuplicateIds: candidates.map((c) => c.id) }, "alicia");
  expect([noReason.status, noReason.body.error]).toEqual([400, "override_reason_required"]);
  expect(await named("Alicia", "Anderson")).toHaveLength(0);                                              // nothing registered without the reason
  const anyway = await register({ ...alicia, acknowledgedDuplicateIds: candidates.map((c) => c.id), overrideReason: "Different person: Alice's sister, confirmed at the desk" }, "alicia");
  expect(anyway.status, JSON.stringify(anyway.body)).toBe(201);
  ids.alicia = anyway.body.id as string;
});

test("[S02.0040] 2.05 phone '5550' is refused with a field error on the phone and nothing is registered", async () => {
  const r = await register(person("Fay", "Field", { phone: "5550" }), "fay-phone");
  expect([r.status, r.body.error]).toEqual([400, "validation_failed"]);
  expect(Object.keys(r.body.fieldErrors as Record<string, string>)).toEqual(["phone"]);
  expect(await named("Fay", "Field")).toHaveLength(0);
});

test("[S02.0050] 2.06 a future birth date and '31/02/1990' are each refused with a field error on the date of birth", async () => {
  for (const [dob, key] of [["2030-01-01", "future"], ["31/02/1990", "bad"]] as const) {
    const r = await register(person("Fay", "Field", { dateOfBirth: dob }), `fay-dob-${key}`);
    expect([r.status, r.body.error], dob).toEqual([400, "validation_failed"]);
    expect(Object.keys(r.body.fieldErrors as Record<string, string>), dob).toEqual(["dateOfBirth"]);
  }
  expect(await named("Fay", "Field")).toHaveLength(0);
});

test("[S02.0060] 2.07 'Zoë O'Neil' with its accent and apostrophe round-trips unchanged through the API, the list and the record header", async () => {
  const r = await register(person("Zoë", "O'Neil", { dateOfBirth: "1994-09-09", phone: "555-020-0207", addressLine1: "7 Oak St" }), "zoe");
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  ids.zoe = r.body.id as string;
  expect(await detail(ids.zoe)).toMatchObject({ firstName: "Zoë", lastName: "O'Neil" });
  expect((await search("O'Neil")).map((p) => `${p.firstName} ${p.lastName}`)).toEqual(["Zoë O'Neil"]);
  await desk.goto("/patients");
  // U-124 (owner ruling 2026-12-13): the screen's search sends the name in the request body, never in the URL (the 14.e scan watches every URL as well)
  const urls: string[] = [];
  const watch = (r: { url(): string }) => { urls.push(r.url()); };
  desk.on("request", watch);
  const searched = desk.waitForRequest((r) => r.url().endsWith("/api/patients/search") && r.method() === "POST" && (r.postDataJSON() as { q?: string } | null)?.q === "O'Neil");
  await desk.getByLabel("Search patients").fill("O'Neil");
  const sent = await searched;
  expect(sent.postDataJSON()).toEqual({ q: "O'Neil", includeInactive: false, take: 25 });
  await expect(desk.getByRole("link", { name: /Zoë O'Neil/ })).toBeVisible();
  desk.off("request", watch);
  expect(urls.filter((u) => /o'neil|o%27neil|oneil/i.test(decodeURIComponent(u))), "no URL carries the name").toEqual([]);
  // negative control: the old address form is refused by the server and returns nobody
  const old = await desk.request.get(`/api/patients?q=${encodeURIComponent("O'Neil")}`);
  expect([old.status(), ((await old.json()) as { error: string }).error]).toEqual([400, "search_term_in_url"]);
  await desk.goto(`/patients/${ids.zoe}`);
  await expect(desk.getByText("Zoë O'Neil").first()).toBeVisible();
});

test("[S02.0070] 2.08 Carla and Daniel (at Carla's address) are added next to Brian (S01.0070): each of the three exists exactly once", async () => {
  const carla = await register(person("Carla", "Diaz", { dateOfBirth: "1970-02-20", phone: "555-020-0208", addressLine1: "8 Pine St" }), "carla");
  const daniel = await register(person("Daniel", "Diaz", { dateOfBirth: "2008-05-05", sex: "Male", phone: "555-020-0209", addressLine1: "8 Pine St" }), "daniel");
  expect([carla.status, daniel.status], JSON.stringify([carla.body, daniel.body])).toEqual([201, 201]);
  ids.carla = carla.body.id as string;
  ids.daniel = daniel.body.id as string;
  for (const [first, last] of [["Brian", "Baker"], ["Carla", "Diaz"], ["Daniel", "Diaz"]] as const) expect(await named(first, last), `${first} ${last}`).toHaveLength(1);
  ids.brian = (await named("Brian", "Baker"))[0].id;
});

test("[S02.0080] 2.09 two simultaneous registrations with one idempotency key create one patient; a double-click on Register patient creates one patient", async () => {
  const body = person("Erin", "Evans", { dateOfBirth: "1981-01-01", phone: "555-020-0210", addressLine1: "10 Birch St" });
  const [a, b] = await Promise.all([register(body, "erin-race"), register(body, "erin-race")]);
  expect([a.status, b.status].sort()).toEqual([200, 201]);                                               // one created, the other replayed
  expect(a.body.id).toBe(b.body.id);
  expect(await named("Erin", "Evans")).toHaveLength(1);

  await desk.goto("/patients/register");
  await desk.getByLabel("First name *").fill("Gus");
  await desk.getByLabel("Last name *").fill("Grant");
  await desk.getByLabel("Date of birth *").fill("1977-07-07");
  await desk.getByLabel("Phone *").fill("555-020-0211");
  await desk.getByLabel("Address *").fill("11 Cedar St");
  await desk.getByLabel("City *").fill("Springfield");
  await desk.getByLabel("State *").selectOption("IL");
  await desk.getByLabel("Postal code *").fill("62703");
  await desk.getByRole("button", { name: "Register patient" }).dblclick();
  await expect(desk.getByRole("status", { name: "Registration complete" })).toContainText("Gus Grant");
  expect(await named("Gus", "Grant")).toHaveLength(1);
});

test("[S02.0090] 2.10 search by last name, a name fragment, the birth date and the phone each finds the expected patients; no match shows the empty state", async () => {
  const names = (rows: Summary[]) => rows.map((p) => `${p.firstName} ${p.lastName}`).sort();
  expect(names(await search("Diaz"))).toEqual(["Carla Diaz", "Daniel Diaz"]);
  expect(names(await search("Alic"))).toEqual(["Alice Anderson", "Alicia Anderson"]);
  expect(names(await search("1985-03-14"))).toEqual(["Alice Anderson", "Alicia Anderson"]);
  expect(names(await search("555-020-0207"))).toEqual(["Zoë O'Neil"]);
  expect(await search("Nobodyhere")).toEqual([]);
  await desk.goto("/patients");
  await desk.getByLabel("Search patients").fill("Nobodyhere");
  await expect(desk.getByText("No patients found")).toBeVisible();
});

test("[S02.0100] 2.11 editing Brian's phone and reloading shows the new phone", async () => {
  const before = await detail(ids.brian);
  const { id: _id, rowVersion, guarantor: _g, guaranteeFor: _f, ...fields } = before;
  const r = await call(desk, "put", `/api/patients/${ids.brian}`, { ...fields, sex: "Male", phone: "555-010-0199", rowVersion });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  expect((await detail(ids.brian)).phone).toBe("555-010-0199");
  await desk.goto(`/patients/${ids.brian}`);
  await desk.reload();
  await expect(desk.getByText("555-010-0199").first()).toBeVisible();
  const stale = await call(desk, "put", `/api/patients/${ids.brian}`, { ...fields, sex: "Male", phone: "555-010-0198", rowVersion });
  expect(stale.status, "an edit on the old version is refused, never a silent overwrite").toBe(409);
});

test("[S02.0110] 2.13 Carla as Daniel's guarantor shows on both records", async () => {
  const r = await call(desk, "put", `/api/patients/${ids.daniel}/guarantor`, { guarantorPatientId: ids.carla, rowVersion: (await detail(ids.daniel)).rowVersion });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  expect((await detail(ids.daniel)).guarantor?.id).toBe(ids.carla);
  expect((await detail(ids.carla)).guaranteeFor.map((g) => g.id)).toEqual([ids.daniel]);
});
