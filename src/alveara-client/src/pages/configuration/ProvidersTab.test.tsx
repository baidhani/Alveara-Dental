import { describe, it, expect, vi, afterEach } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotificationProvider } from "../../components/Notification";
import { NEEDS_REVIEW, ProvidersTab } from "./PeopleTabs";
import { CATALOGUE_FAILED, parseCatalogue } from "./specialtyCatalogue";

/**
 * ALV-N027 slice 6 Part B, Step 4 (Addendum 05 rev 4, sections 6 and 8 "Client"): the provider form's specialty select, custom text and field errors;
 * the catalogue read's Loading / Ready / Failed states, malformed answers, late and aborted answers; the "Needs review" badge; the display strings.
 * All names and values here are disposable test data.
 */

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const CATALOGUE = [
  { code: "GEN", label: "General Dentistry", requiresText: false },
  { code: "HYG", label: "Dental Hygiene", requiresText: false },
  { code: "CUSTOM", label: "Other / custom specialty", requiresText: true },
];

const provider = (over: Record<string, unknown> = {}) => ({
  id: "p1", staffProfileId: "s1", displayName: "Dr. Test One", specialty: "General Dentistry", specialtyCode: "GEN", specialtyCustomText: null,
  needsReview: false, isActive: true, rowVersion: "v1", ...over,
});
const freeStaff = { id: "s9", displayName: "Dr. Test New", jobTitle: null, userAccountId: "u9", isActive: true, rowVersion: "sv" };

/** A catalogue read the test answers by hand; it also rejects with AbortError when its signal aborts, as fetch does. */
interface PendingRead { signal: AbortSignal; resolve: (r: Response) => void; reject: (e: unknown) => void }

function stub(opts: { providers?: unknown[]; catalogue?: () => Response | Promise<Response>; manual?: boolean; save?: (url: string, init: RequestInit) => Response } = {}) {
  const reads: PendingRead[] = [];
  const saves: { url: string; method: string; body: Record<string, unknown> }[] = [];
  const fetchMock = vi.fn().mockImplementation((url: RequestInfo | URL, init: RequestInit = {}) => {
    const u = String(url);
    if (u.includes("/api/config/provider-specialties")) {
      if (!opts.manual) return Promise.resolve(opts.catalogue ? opts.catalogue() : json(CATALOGUE));
      return new Promise<Response>((resolve, reject) => {
        const signal = init.signal as AbortSignal;
        reads.push({ signal, resolve, reject });
        signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      });
    }
    if (u.includes("/api/auth/csrf-token")) return Promise.resolve(json({ token: "csrf" }));
    if (u.includes("/api/config/staff")) return Promise.resolve(json([freeStaff]));
    if (u.includes("/api/config/providers") && init.method && init.method !== "GET") {
      saves.push({ url: u, method: init.method, body: JSON.parse(String(init.body)) });
      return Promise.resolve(opts.save ? opts.save(u, init) : json(provider({ id: "p2" })));
    }
    if (u.includes("/api/config/providers")) return Promise.resolve(json(opts.providers ?? [provider()]));
    return Promise.resolve(json([]));
  });
  vi.stubGlobal("fetch", fetchMock);
  return { reads, saves };
}

function renderTab() {
  render(
    <NotificationProvider>
      <ProvidersTab onDirtyChange={() => undefined} />
    </NotificationProvider>
  );
}

const form = () => within(screen.getByRole("form", { name: /provider/ }));
async function openAdd() {
  await screen.findByText("Dr. Test One");
  await waitFor(() => expect(screen.getByRole("button", { name: "Add provider" })).toBeEnabled());
  await userEvent.click(screen.getByRole("button", { name: "Add provider" }));
  await screen.findByRole("form", { name: "Add provider" });
}
const saveButton = () => form().getByRole("button", { name: "Add provider" });
async function cancel() {
  await userEvent.click(form().getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByRole("form", { name: /provider/ })).not.toBeInTheDocument());
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Provider form: specialty select, custom text and field errors", () => {
  it("offers exactly the server's catalogue and sends a standard code with no custom text", async () => {
    const { saves } = stub();
    renderTab();
    await openAdd();
    const select = await form().findByLabelText("Specialty");
    await waitFor(() => expect(select).toBeEnabled());
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["Select…", "General Dentistry", "Dental Hygiene", "Other / custom specialty"]);
    expect(form().queryByLabelText("Custom specialty")).not.toBeInTheDocument();
    await userEvent.selectOptions(form().getByLabelText("Staff member"), "s9");
    await userEvent.selectOptions(select, "HYG");
    await userEvent.click(saveButton());
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0]).toMatchObject({ method: "POST", body: { staffProfileId: "s9", specialtyCode: "HYG", specialtyCustomText: null } });
    expect(saves[0].body).not.toHaveProperty("specialty");
  });

  it("shows a required custom-text field only for \"Other / custom specialty\" and sends the typed text", async () => {
    const { saves } = stub();
    renderTab();
    await openAdd();
    await userEvent.selectOptions(form().getByLabelText("Staff member"), "s9");
    await waitFor(() => expect(form().getByLabelText("Specialty")).toBeEnabled());
    await userEvent.selectOptions(form().getByLabelText("Specialty"), "CUSTOM");
    const custom = form().getByLabelText("Custom specialty");
    await userEvent.click(saveButton());
    expect(await form().findByText("Custom specialty is required.")).toBeInTheDocument();
    await userEvent.type(custom, "X");
    await userEvent.click(saveButton());
    expect(await form().findByText("Custom specialty must be at least 2 characters.")).toBeInTheDocument();
    expect(saves).toHaveLength(0);
    await userEvent.type(custom, "-ray sleep care");
    await userEvent.click(saveButton());
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0].body).toMatchObject({ specialtyCode: "CUSTOM", specialtyCustomText: "X-ray sleep care" });
  });

  it("drops custom text typed before switching back to a standard specialty", async () => {
    const { saves } = stub();
    renderTab();
    await openAdd();
    await userEvent.selectOptions(form().getByLabelText("Staff member"), "s9");
    await waitFor(() => expect(form().getByLabelText("Specialty")).toBeEnabled());
    await userEvent.selectOptions(form().getByLabelText("Specialty"), "CUSTOM");
    await userEvent.type(form().getByLabelText("Custom specialty"), "Sleep care");
    await userEvent.selectOptions(form().getByLabelText("Specialty"), "GEN");
    await userEvent.click(saveButton());
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0].body).toMatchObject({ specialtyCode: "GEN", specialtyCustomText: null });
  });

  it("shows each server field error beside its own field, not as a form-level message", async () => {
    stub({ save: () => json({ error: "specialty_custom_length", message: "top-level text", fieldErrors: { specialtyCustomText: "Type a specialty of 2 to 100 characters." } }, 400) });
    renderTab();
    await openAdd();
    await userEvent.selectOptions(form().getByLabelText("Staff member"), "s9");
    await waitFor(() => expect(form().getByLabelText("Specialty")).toBeEnabled());
    await userEvent.selectOptions(form().getByLabelText("Specialty"), "CUSTOM");
    await userEvent.type(form().getByLabelText("Custom specialty"), "Sleep care");
    await userEvent.click(saveButton());
    const message = await form().findByText("Type a specialty of 2 to 100 characters.");
    expect(form().getByLabelText("Custom specialty")).toHaveAttribute("aria-describedby", expect.stringContaining(message.id));
    expect(form().queryByText("top-level text")).not.toBeInTheDocument();
  });

  it("shows the ineligible-staff refusal beside the Staff member select", async () => {
    const text = "Only a dentist or hygienist can be a provider. Give this staff member a Dentist or Hygienist account first.";
    stub({ save: () => json({ error: "provider_role_ineligible", message: text, fieldErrors: { staffProfileId: text } }, 400) });
    renderTab();
    await openAdd();
    await userEvent.selectOptions(form().getByLabelText("Staff member"), "s9");
    await waitFor(() => expect(form().getByLabelText("Specialty")).toBeEnabled());
    await userEvent.selectOptions(form().getByLabelText("Specialty"), "GEN");
    await userEvent.click(saveButton());
    const message = await form().findByText(text);
    expect(message.id).toBe("cfg-staffProfileId-error");
    expect(form().getAllByText(text)).toHaveLength(1);
  });

  it("an error without fieldErrors stays a form-level message", async () => {
    stub({ save: () => json({ error: "provider_needs_review", message: "Refused for a reason with no field." }, 409) });
    renderTab();
    await openAdd();
    await userEvent.selectOptions(form().getByLabelText("Staff member"), "s9");
    await waitFor(() => expect(form().getByLabelText("Specialty")).toBeEnabled());
    await userEvent.selectOptions(form().getByLabelText("Specialty"), "GEN");
    await userEvent.click(saveButton());
    expect(await form().findByText("Refused for a reason with no field.")).toBeInTheDocument();
  });

  it("edits a custom provider with its code and text prefilled and sends both", async () => {
    const { saves } = stub({ providers: [provider({ specialty: "Custom: Sleep care", specialtyCode: "CUSTOM", specialtyCustomText: "Sleep care" })] });
    renderTab();
    await userEvent.click(await screen.findByRole("button", { name: "Edit Dr. Test One" }));
    const custom = await form().findByLabelText("Custom specialty");
    expect(form().getByLabelText("Specialty")).toHaveValue("CUSTOM");
    expect(custom).toHaveValue("Sleep care");
    await userEvent.clear(custom);
    await userEvent.type(custom, "Sleep medicine");
    await userEvent.click(form().getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0]).toMatchObject({ method: "PUT", body: { specialtyCode: "CUSTOM", specialtyCustomText: "Sleep medicine", rowVersion: "v1" } });
  });
});

describe("Provider form: catalogue read states (R01 finding 5)", () => {
  it("Loading: the select is disabled and says \"Loading specialties…\", and Save is disabled", async () => {
    const { reads } = stub({ manual: true });
    renderTab();
    await openAdd();
    const select = form().getByLabelText("Specialty");
    expect(select).toBeDisabled();
    expect(within(select).getByRole("option", { name: "Loading specialties…" })).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
    await act(async () => reads[0].resolve(json(CATALOGUE)));
    await waitFor(() => expect(form().getByLabelText("Specialty")).toBeEnabled());
    expect(saveButton()).toBeEnabled();
  });

  const failures: [string, () => Response | Promise<Response>][] = [
    ["HTTP 500", () => json({ error: "server_error", message: "SERVER SECRET TEXT" }, 500)],
    ["HTTP 403", () => json({ error: "forbidden", message: "SERVER SECRET TEXT" }, 403)],
    ["an unreachable server", () => Promise.reject(new TypeError("Failed to fetch"))],
  ];
  for (const [name, answer] of failures) {
    it(`Failed on ${name}: the alert shows, no empty select, Save disabled; Try again then succeeds and enables Save`, async () => {
      let first = true;
      stub({ catalogue: () => { if (first) { first = false; return answer(); } return json(CATALOGUE); } });
      renderTab();
      await openAdd();
      await userEvent.selectOptions(form().getByLabelText("Staff member"), "s9");
      const alert = await form().findByRole("alert");
      expect(alert).toHaveTextContent(CATALOGUE_FAILED);
      expect(form().queryByText(/SERVER SECRET TEXT/)).not.toBeInTheDocument();
      expect(form().queryByLabelText("Specialty")).not.toBeInTheDocument();
      expect(saveButton()).toBeDisabled();
      await userEvent.click(form().getByRole("button", { name: "Try again" }));
      await waitFor(() => expect(form().getByLabelText("Specialty")).toBeEnabled());
      expect(form().queryByText(CATALOGUE_FAILED)).not.toBeInTheDocument();
      expect(saveButton()).toBeEnabled();
      expect(form().getByLabelText("Staff member")).toHaveValue("s9");   // the form's other values are kept
    });
  }

  const malformed: [string, unknown][] = [
    ["not an array", { entries: CATALOGUE }],
    ["an empty array", []],
    ["a missing label", [{ code: "GEN", requiresText: false }, CATALOGUE[2]]],
    ["duplicate codes", [CATALOGUE[0], CATALOGUE[0], CATALOGUE[2]]],
    ["no CUSTOM", [CATALOGUE[0], CATALOGUE[1]]],
  ];
  for (const [name, body] of malformed) {
    it(`a malformed answer (${name}) is Failed`, async () => {
      expect(parseCatalogue(body)).toBeNull();
      stub({ catalogue: () => json(body) });
      renderTab();
      await openAdd();
      expect(await form().findByRole("alert")).toHaveTextContent(CATALOGUE_FAILED);
      expect(form().queryByLabelText("Specialty")).not.toBeInTheDocument();
      expect(saveButton()).toBeDisabled();
    });
  }

  it("parseCatalogue also refuses a second requiresText entry, a non-boolean requiresText and an empty code", () => {
    expect(parseCatalogue(CATALOGUE)).toEqual(CATALOGUE);
    expect(parseCatalogue([...CATALOGUE, { code: "X2", label: "Two", requiresText: true }])).toBeNull();
    expect(parseCatalogue([{ code: "GEN", label: "General Dentistry", requiresText: "no" }, CATALOGUE[2]])).toBeNull();
    expect(parseCatalogue([{ code: "", label: "Blank", requiresText: false }, CATALOGUE[2]])).toBeNull();
  });

  it("a late SUCCESS for a closed form never changes the reopened form", async () => {
    // the first read's answer is delivered after the form was reopened, even though that read was aborted (an answer already on its way)
    const reads: { resolve: (r: Response) => void }[] = [];
    vi.stubGlobal("fetch", vi.fn().mockImplementation((url: RequestInfo | URL) => {
      const u = String(url);
      if (u.includes("/api/config/provider-specialties")) return new Promise<Response>((resolve) => reads.push({ resolve }));   // ignores abort on purpose
      if (u.includes("/api/config/staff")) return Promise.resolve(json([freeStaff]));
      if (u.includes("/api/config/providers")) return Promise.resolve(json([provider()]));
      return Promise.resolve(json([]));
    }));
    renderTab();
    await openAdd();
    await cancel();
    await openAdd();
    expect(reads).toHaveLength(2);
    await act(async () => reads[1].resolve(json(CATALOGUE)));
    await waitFor(() => expect(form().getByLabelText("Specialty")).toBeEnabled());
    // the first read's answer (a different catalogue) arrives last
    await act(async () => reads[0].resolve(json([{ code: "ZZZ", label: "Stale entry", requiresText: false }, CATALOGUE[2]])));
    expect(form().queryByRole("option", { name: "Stale entry" })).not.toBeInTheDocument();
    expect(form().getByRole("option", { name: "General Dentistry" })).toBeInTheDocument();
  });

  it("a late FAILURE for a closed form never changes the reopened form", async () => {
    // the first read's failure is delivered as a refusal (not an abort) after the form was reopened
    const reads: { resolve: (r: Response) => void }[] = [];
    vi.stubGlobal("fetch", vi.fn().mockImplementation((url: RequestInfo | URL) => {
      const u = String(url);
      if (u.includes("/api/config/provider-specialties")) return new Promise<Response>((resolve) => reads.push({ resolve }));   // ignores abort on purpose
      if (u.includes("/api/config/staff")) return Promise.resolve(json([freeStaff]));
      if (u.includes("/api/config/providers")) return Promise.resolve(json([provider()]));
      return Promise.resolve(json([]));
    }));
    renderTab();
    await openAdd();
    await cancel();
    await openAdd();
    await act(async () => reads[1].resolve(json(CATALOGUE)));
    await waitFor(() => expect(form().getByLabelText("Specialty")).toBeEnabled());
    await act(async () => reads[0].resolve(json({ error: "server_error", message: "late" }, 500)));
    expect(form().queryByRole("alert")).not.toBeInTheDocument();
    expect(form().getByLabelText("Specialty")).toBeEnabled();
    expect(saveButton()).toBeEnabled();
  });

  it("closing the form aborts its read, and the aborted read shows no alert", async () => {
    const { reads } = stub({ manual: true });
    renderTab();
    await openAdd();
    await cancel();
    expect(reads[0].signal.aborted).toBe(true);
    await openAdd();
    expect(form().queryByRole("alert")).not.toBeInTheDocument();
    expect(form().getByLabelText("Specialty")).toBeDisabled();   // the new read is Loading, untouched by the aborted one
  });

  it("each opening reads afresh (nothing cached across openings)", async () => {
    const fetchSpy = (() => { stub(); return globalThis.fetch as unknown as ReturnType<typeof vi.fn>; })();
    renderTab();
    await openAdd();
    await waitFor(() => expect(form().getByLabelText("Specialty")).toBeEnabled());
    await cancel();
    await openAdd();
    await waitFor(() => expect(form().getByLabelText("Specialty")).toBeEnabled());
    expect(fetchSpy.mock.calls.filter(([u]) => String(u).includes("/provider-specialties"))).toHaveLength(2);
  });
});

describe("Provider list: display strings and the \"Needs review\" badge", () => {
  it("shows the display string for standard and custom specialties", async () => {
    stub({ providers: [provider(), provider({ id: "p3", displayName: "Dr. Test Two", specialty: "Custom: Sleep care", specialtyCode: "CUSTOM", specialtyCustomText: "Sleep care" })] });
    renderTab();
    expect(await screen.findByText("General Dentistry")).toBeInTheDocument();
    expect(screen.getByText("Custom: Sleep care")).toBeInTheDocument();
  });

  it("an active provider that needs review: badge and sentence, no Edit, Inactivate offered", async () => {
    stub({ providers: [provider({ needsReview: true }), provider({ id: "p3", displayName: "Dr. Test Two" })] });
    renderTab();
    const row = (await screen.findByText("Dr. Test One")).closest("tr")!;
    expect(within(row).getByText("Needs review")).toBeInTheDocument();
    expect(within(row).getByText(NEEDS_REVIEW)).toBeInTheDocument();
    expect(within(row).queryByRole("button", { name: /^Edit/ })).not.toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Inactivate Dr. Test One" })).toBeInTheDocument();
    const other = screen.getByText("Dr. Test Two").closest("tr")!;
    expect(within(other).queryByText("Needs review")).not.toBeInTheDocument();
    expect(within(other).getByRole("button", { name: "Edit Dr. Test Two" })).toBeInTheDocument();
  });

  it("an inactive provider that needs review: Reactivate is not offered (an eligible inactive one keeps it)", async () => {
    stub({ providers: [provider({ needsReview: true, isActive: false }), provider({ id: "p3", displayName: "Dr. Test Two", isActive: false })] });
    renderTab();
    const row = (await screen.findByText("Dr. Test One")).closest("tr")!;
    expect(within(row).getByText("Needs review")).toBeInTheDocument();
    expect(within(row).queryByRole("button", { name: /^Reactivate/ })).not.toBeInTheDocument();
    expect(within(row).queryByRole("button", { name: /^Edit/ })).not.toBeInTheDocument();
    const other = screen.getByText("Dr. Test Two").closest("tr")!;
    expect(within(other).getByRole("button", { name: "Reactivate Dr. Test Two" })).toBeInTheDocument();
  });
});
