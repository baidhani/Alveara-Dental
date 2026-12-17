/**
 * ALV-N032 S4: the client side of late arrivals, automatic no-shows and the no-show fee. The server decides everything (the Late flag, the notice state, the history
 * label, the fee); these tests prove the screens show what it sends: the settings in words and their validation, the Late badge (icon plus word) on the calendar and the
 * board, the late notice's state, the automatic no-show's history row, the fee's label and Reverse action on the ledger, and the report lines and their drill links.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { ComponentProps } from "react";
import { NotificationProvider } from "./components/Notification";
import { LateNoShowSettingsPanel, lateNoShowErrors } from "./pages/configuration/LateNoShowSettingsPanel";
import { CalendarGrid } from "./pages/calendar/CalendarGrid";
import { VisitCardView } from "./pages/flow/VisitCardView";
import { AppointmentHistory } from "./pages/calendar/AppointmentHistory";
import { BillingLedger } from "./pages/billing/BillingLedger";
import { openChargesOf } from "./pages/billing/billingLedgerView";
import { LedgerProof } from "./pages/reports/LedgerProof";
import { LINE_LABELS, NO_SHOW_FEE_LINES } from "./pages/reports/reportFormat";
import { stateLabel } from "./pages/notifications/noticeState";
import { entryKindLabel } from "./services/billingApi";
import type { BillingAccount, BillingEntry } from "./services/billingApi";
import { lateNoShowWords } from "./services/lateNoShowApi";
import type { LateNoShowSettings } from "./services/lateNoShowApi";
import type { NotificationView } from "./services/notificationsApi";
import type { Appointment, AppointmentEvent } from "./services/schedulingApi";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
afterEach(() => vi.unstubAllGlobals());

// ---------- settings ----------

const settings = (over: Partial<LateNoShowSettings> = {}): LateNoShowSettings => ({
  configured: true, lateMinutes: 10, noShowMinutes: 30, autoNoShowEnabled: false, autoNoShowEnabledAtUtc: null, feeEnabled: false, feeAmount: null, rowVersion: "rv1", ...over,
});
const form = (over: Partial<Parameters<typeof lateNoShowErrors>[0]> = {}) => ({ lateMinutes: "10", noShowMinutes: "30", autoNoShowEnabled: true, feeEnabled: false, feeAmount: "", ...over });

describe("ALV-N032 late and no-show settings", () => {
  it("states what the settings do, and says automatic no-show and the fee are off until turned on", () => {
    expect(lateNoShowWords({ lateMinutes: 10, noShowMinutes: 30, autoNoShowEnabled: false, feeEnabled: true, feeAmount: 25 })).toEqual([
      "An appointment shows as Late, and the front desk and its provider are notified, 10 minutes after the start if the patient has not arrived.",
      "Automatic no-show is off: staff mark no-shows themselves, and no fee is charged.",
    ]);
    const on = lateNoShowWords({ lateMinutes: 10, noShowMinutes: 30, autoNoShowEnabled: true, feeEnabled: true, feeAmount: 25 });
    expect(on[1]).toContain("30 minutes after the start");
    expect(on[1]).toContain("left to staff");
    expect(on[2]).toBe("A no-show fee of $25.00 is added to the patient's account with each automatic no-show. It can be reversed from the account.");
  });

  it("checks the same rules as the server before sending", () => {
    expect(lateNoShowErrors(form())).toEqual({});
    expect(lateNoShowErrors(form({ lateMinutes: "0" })).lateMinutes).toMatch(/between 1 and 120/);
    expect(lateNoShowErrors(form({ lateMinutes: "121" })).lateMinutes).toMatch(/between 1 and 120/);
    expect(lateNoShowErrors(form({ noShowMinutes: "10" })).noShowMinutes).toBe("The automatic no-show must come later than the late flag.");
    expect(lateNoShowErrors(form({ noShowMinutes: "241" })).noShowMinutes).toMatch(/at most 240/);
    expect(lateNoShowErrors(form({ feeEnabled: true })).feeAmount).toBe("Enter the fee amount to charge a no-show fee.");
    expect(lateNoShowErrors(form({ feeAmount: "abc" })).feeAmount).toMatch(/dollars and cents/);
    expect(lateNoShowErrors(form({ feeAmount: "0" })).feeAmount).toMatch(/dollars and cents/);
    expect(lateNoShowErrors(form({ feeEnabled: true, feeAmount: "25.00" }))).toEqual({});
  });

  const renderPanel = (s: LateNoShowSettings, onSaved = vi.fn()) =>
    render(<NotificationProvider><LateNoShowSettingsPanel settings={s} onSaved={onSaved} onReload={vi.fn()} /></NotificationProvider>);

  it("turns automatic no-show and the fee on with the version it read, and refuses a fee without an amount without sending", async () => {
    const sent: unknown[] = [];
    vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (String(url).includes("/api/auth/csrf-token")) return Promise.resolve(json({ token: "csrf" }));
      sent.push(JSON.parse(String(init?.body)));
      return Promise.resolve(json(settings({ autoNoShowEnabled: true, autoNoShowEnabledAtUtc: "2030-01-14T15:00:00Z", feeEnabled: true, feeAmount: 25, rowVersion: "rv2" })));
    }));
    const onSaved = vi.fn();
    renderPanel(settings(), onSaved);
    expect(screen.getByText("Automatic no-show and the no-show fee stay off until you turn them on.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("checkbox", { name: "Mark no-shows automatically" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Charge a no-show fee with each automatic no-show" }));
    await userEvent.click(screen.getByRole("button", { name: "Save late and no-show settings" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter the fee amount to charge a no-show fee.");
    expect(sent).toEqual([]);

    await userEvent.type(screen.getByRole("textbox", { name: /Fee amount/ }), "25.00");
    expect(screen.getByText(/A no-show fee of \$25.00 is added/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save late and no-show settings" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sent).toEqual([{ lateMinutes: 10, noShowMinutes: 30, autoNoShowEnabled: true, feeEnabled: true, feeAmount: 25, rowVersion: "rv1" }]);
  });

  it("says since when automatic no-show applies, and shows the server's field error beside its box", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string) => String(url).includes("/api/auth/csrf-token")
      ? Promise.resolve(json({ token: "csrf" }))
      : Promise.resolve(json({ error: "late_no_show_invalid", message: "x", fieldErrors: { noShowMinutes: "The automatic no-show must come later than the late flag." } }, 400))));
    renderPanel(settings({ autoNoShowEnabled: true, autoNoShowEnabledAtUtc: "2030-01-14T15:00:00Z" }));
    expect(screen.getByText(/^On since .*Appointments that started before then are left to staff\.$/)).toBeInTheDocument();
    await userEvent.clear(screen.getByRole("spinbutton", { name: /Late after/ }));
    await userEvent.type(screen.getByRole("spinbutton", { name: /Late after/ }), "12");
    await userEvent.click(screen.getByRole("button", { name: "Save late and no-show settings" }));
    expect(await screen.findByText("The automatic no-show must come later than the late flag.")).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: /No-show after/ })).toHaveAttribute("aria-invalid", "true");
  });
});

// ---------- the Late badge ----------

const appointment = (over: Partial<Appointment> = {}): Appointment => ({
  id: "a1", patientId: "p1", patientName: "Ann Lee", providerId: "pr1", providerName: "Dr. Okafor", operatoryId: "o1", operatoryName: "Op 1", appointmentTypeId: "t1",
  appointmentTypeName: "Exam", startUtc: "2030-01-14T15:00:00Z", endUtc: "2030-01-14T16:00:00Z", startLocal: "2030-01-14T09:00", endLocal: "2030-01-14T10:00",
  durationMinutes: 60, status: "Scheduled", createdAtUtc: "2030-01-01T00:00:00Z", flowState: "Scheduled", ...over,
});
type Grid = ComponentProps<typeof CalendarGrid>;
const snapshot = { providers: [], operatories: [], appointmentTypes: [] } as unknown as Grid["snapshot"];
const columns = [{ providerId: "pr1", name: "Dr. Okafor", displayName: "Dr. Okafor", weeklyAvailability: [{ dayOfWeek: 1, startLocal: "08:00", endLocal: "17:00" }] }] as unknown as Grid["providers"];
const grid = (a: Appointment) => render(<CalendarGrid view="day" days={["2030-01-14"]} appointments={[a]} snapshot={{ ...snapshot, providers: columns } as Grid["snapshot"]} providers={columns} selectedId={null} canBook={false} onOpen={vi.fn()} onSlot={vi.fn()} />);
type Card = ComponentProps<typeof VisitCardView>;
const card = (a: Appointment) => render(<MemoryRouter><VisitCardView card={{ appointment: a } as Card["card"]} nowMs={Date.parse("2030-01-14T15:11:00Z")} snapshot={snapshot}
  busy={false} error={null} onMove={vi.fn()} onAssign={vi.fn()} onAskReason={vi.fn()} onAskComplete={vi.fn()} onCheckoutRecorded={vi.fn()} /></MemoryRouter>);

describe("ALV-N032 Late badge", () => {
  it("shows Late on the calendar as an icon and a word, and names it for screen readers", () => {
    grid(appointment({ late: true }));
    const block = screen.getByRole("button", { name: /Ann Lee/ });
    expect(block).toHaveAccessibleName(expect.stringContaining(", late"));
    const badge = within(block).getByText("Late");
    expect(badge.closest("[data-late]")?.querySelector("svg[aria-hidden='true']")).not.toBeNull();
  });

  it("shows nothing when the server does not say late", () => {
    grid(appointment({ late: false }));
    expect(screen.queryByText("Late")).toBeNull();
    expect(screen.getByRole("button", { name: /Ann Lee/ })).not.toHaveAccessibleName(expect.stringContaining("late"));
  });

  it("shows Late on the board card, from the server's flag only", () => {
    card(appointment({ late: true }));
    expect(screen.getByText("Late")).toBeInTheDocument();
    expect(screen.getByText(/The patient has not arrived\./)).toBeInTheDocument();
  });

  it("an undone check-in waiting again past the threshold shows Late too (owner decision S4: staff should look; the job leaves it alone)", () => {
    card(appointment({ late: true, flowState: "Scheduled", flowChangedAtUtc: "2030-01-14T15:04:00Z" }));
    expect(screen.getByText("Late")).toBeInTheDocument();
  });

  it("a checked-in visit is not late", () => {
    card(appointment({ late: false, flowState: "CheckedIn", flowChangedAtUtc: "2030-01-14T15:02:00Z" }));
    expect(screen.queryByText("Late")).toBeNull();
  });
});

// ---------- history and notices ----------

describe("ALV-N032 history and the late notice", () => {
  const event = (over: Partial<AppointmentEvent>): AppointmentEvent => ({ eventType: "NoShow", actorUserId: null, occurredAtUtc: "2030-01-14T15:31:00Z", detail: null,
    previousStartLocal: null, previousProviderName: null, previousOperatoryName: null, ...over });

  it("an automatic no-show shows the server's label and System as the actor; a manual one shows the person", () => {
    render(<AppointmentHistory history={[event({ automatic: true, actorName: "System", label: "No-show (automatic)" }), event({ actorUserId: "u1", actorName: "Dana Desk" })]} />);
    const table = screen.getByRole("table", { name: /What happened to this appointment/ });
    const auto = within(within(table).getByText("No-show (automatic)").closest("tr") as HTMLElement);
    expect(auto.getByText("System")).toBeInTheDocument();
    const manual = within(within(table).getByText("Dana Desk").closest("tr") as HTMLElement);
    expect(manual.queryByText("No-show (automatic)")).toBeNull();
  });

  const notice = (over: Partial<NotificationView>): NotificationView => ({ id: "n1", kind: "appointment.late", priority: "Important", createdAtUtc: "2030-01-14T15:10:00Z", readAtUtc: null,
    messageId: null, senderName: null, hasPatientLink: false, ...over });

  it("words the late notice's three states, and keeps the confirmation reminder's own words", () => {
    expect(stateLabel(notice({ reminderState: "Open" }))).toBe("Not arrived yet");
    expect(stateLabel(notice({ reminderState: "Rescheduled" }))).toBe("Rescheduled");
    expect(stateLabel(notice({ reminderState: "Resolved" }))).toBe("Resolved");
    expect(stateLabel(notice({ kind: "appointment.confirm_reminder", reminderState: "Open" }))).toBe("Not yet confirmed");
  });
});

// ---------- ledger and reports ----------

const entry = (over: Partial<BillingEntry>): BillingEntry => ({ entryNumber: 1, kind: "NoShowFee", amount: 25, balanceAfter: 25, planItemId: null, procedureCode: null,
  procedureDescription: null, paymentMethod: null, reason: null, recordedAtUtc: "2030-01-14T15:31:00Z", recordedByName: "System (automatic no-show)",
  appointmentStartUtc: "2030-01-14T15:00:00Z", ...over });
const account = (entries: BillingEntry[], standing: BillingAccount["standing"]): BillingAccount =>
  ({ patientId: "p1", exists: true, balanceOwed: 25, currency: "USD", rowVersion: "rv", entries, allocations: [], standing } as unknown as BillingAccount);

describe("ALV-N032 the no-show fee on the ledger", () => {
  const fee = entry({});
  const open = { entryNumber: 1, isReversed: false, reversedByEntryNumber: null, paidAmount: 0, openAmount: 25, appliedAmount: null, unappliedAmount: null };

  it("names the fee and its appointment, says what is open, and offers Reverse to someone who may change the account", async () => {
    const onReverse = vi.fn();
    render(<BillingLedger account={account([fee], [open])} onReverse={onReverse} />);
    const row = within(screen.getByRole("table", { name: "Account history" })).getByText("No-show fee").closest("tr") as HTMLElement;
    expect(within(row).getByText("No-show fee - appointment 01/14/2030 9:00 AM")).toBeInTheDocument();
    expect(within(row).getByText(/Paid \$0\.00, open \$25\.00/)).toBeInTheDocument();
    expect(within(row).getByText("System (automatic no-show)")).toBeInTheDocument();
    await userEvent.click(within(row).getByRole("button", { name: "Reverse entry 1" }));
    expect(onReverse).toHaveBeenCalledWith(fee);
  });

  it("offers no Reverse to someone who may only read, and none once reversed", () => {
    const { unmount } = render(<BillingLedger account={account([fee], [open])} />);
    expect(screen.queryByRole("button", { name: "Reverse entry 1" })).toBeNull();
    unmount();
    render(<BillingLedger account={account([fee, entry({ entryNumber: 2, kind: "Reversal", amount: -25, balanceAfter: 0, reversesEntryNumber: 1, reason: "Waived", appointmentStartUtc: null })],
      [{ ...open, isReversed: true, reversedByEntryNumber: 2 }])} onReverse={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Reverse entry 1" })).toBeNull();
    expect(screen.getByText(/Reversed by entry 2/)).toBeInTheDocument();
  });

  it("a payment can be applied to the fee like a charge", () => {
    expect(openChargesOf(account([fee], [open]))).toEqual([{ entryNumber: 1, label: expect.stringMatching(/^Entry 1: No-show fee - appointment /), open: 25 }]);
  });

  it("words the kind and the two report lines, and both reports open the fee lines", () => {
    expect(entryKindLabel("NoShowFee")).toBe("No-show fee");
    expect(entryKindLabel("Charge")).toBe("Charge");
    expect(NO_SHOW_FEE_LINES.map((l) => LINE_LABELS[l])).toEqual(["No-show fees", "No-show fees reversed"]);
    const onOpen = vi.fn();
    render(<LedgerProof proof={{ scope: "All", lines: [{ line: "NoShowFees", entries: 1, amount: 25 }, { line: "NoShowFeeReversals", entries: 1, amount: -25 }],
      linesEntries: 2, linesTotal: 0, ledgerEntries: 2, ledgerTotal: 0, reconciled: true } as unknown as ComponentProps<typeof LedgerProof>["proof"]}
      opens={NO_SHOW_FEE_LINES} onOpen={onOpen} />);
    expect(screen.getByRole("rowheader", { name: "No-show fees" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "No-show fees reversed" })).toBeInTheDocument();
  });
});
