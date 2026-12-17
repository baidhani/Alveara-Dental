import { describe, it, expect, vi, afterEach } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import type { Appointment, AppointmentEvent } from "../../services/schedulingApi";
import type { SchedulingSnapshot } from "../../services/configApi";
import * as schedulingApi from "../../services/schedulingApi";
import { ReplaceStep } from "./ReplaceStep";
import { ReplacementLink } from "./ReplacementLink";
import { AppointmentHistory } from "./AppointmentHistory";
import { statusWord } from "./calendarLayout";
import { setRenderDateFormat } from "../../time/dateFormat";

/**
 * ALV-N036 (brief rev3 section 7): the Replace appointment step starts from the original's type, provider, room and time (empty time when its start has passed, Q-7), needs a reason, refuses
 * "nothing would change" before sending, sends only what differs (the server keeps the original's room and start), and keeps one Idempotency-Key per opened step. The replacement link reads
 * both ways; history and the calendar say "Replaced". The server rules are proven by AppointmentReplacementTests.
 */
const snapshot: SchedulingSnapshot = {
  timeZoneId: "America/Chicago", activeLocationId: "l1", activeLocationName: "Main",
  providers: [{ providerId: "p1", displayName: "Dr. Rivera", specialty: "General", weeklyAvailability: [] }, { providerId: "p2", displayName: "Dr. Patel", specialty: "General", weeklyAvailability: [] }],
  operatories: [{ id: "o1", name: "Op 1" }, { id: "o2", name: "Op 2" }],
  appointmentTypes: [{ id: "t1", name: "Exam", defaultDurationMinutes: 60 }, { id: "t2", name: "Crown prep", defaultDurationMinutes: 90 }],
};
const original: Appointment = {
  id: "a1", patientId: "pa", patientName: "Ann Lee", providerId: "p1", providerName: "Dr. Rivera", operatoryId: "o1", operatoryName: "Op 1",
  appointmentTypeId: "t1", appointmentTypeName: "Exam", startUtc: "2030-01-14T15:00:00Z", endUtc: "2030-01-14T16:00:00Z", startLocal: "2030-01-14T09:00", endLocal: "2030-01-14T10:00",
  durationMinutes: 60, status: "Scheduled", createdAtUtc: "2029-12-01T00:00:00Z", rowVersion: "AAA=",
};

const renderStep = (startPassed = false) => {
  const onSubmit = vi.fn();
  const onDirtyChange = vi.fn();
  const view = render(<ReplaceStep snapshot={snapshot} appointment={original} startPassed={startPassed} busy={false} onSubmit={onSubmit} onBack={() => {}} onDirtyChange={onDirtyChange} />);
  return { onSubmit, onDirtyChange, view };
};

afterEach(() => vi.restoreAllMocks());

describe("the Replace appointment step", () => {
  it("starts from the original and sends only the changes, with a reason and one key per opened step", async () => {
    const { onSubmit, onDirtyChange, view } = renderStep();
    expect((screen.getByLabelText("Appointment type *") as HTMLSelectElement).value).toBe("t1");
    expect((screen.getByLabelText("Date *") as HTMLInputElement).value).toBe("2030-01-14");
    await userEvent.selectOptions(screen.getByLabelText("Appointment type *"), "t2");
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByTestId("replace-summary")).toHaveTextContent("books Crown prep (90 min) on 01/14/2030 09:00 with Dr. Rivera in Op 1");
    await userEvent.click(screen.getByRole("button", { name: "Replace appointment" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Give a reason");
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText("Reason *"), "  Exam became a crown prep ");
    await userEvent.click(screen.getByRole("button", { name: "Replace appointment" }));
    await userEvent.click(screen.getByRole("button", { name: "Replace appointment" }));
    expect(onSubmit).toHaveBeenCalledTimes(2);
    const [input, key] = onSubmit.mock.calls[0];
    expect(input).toEqual({ appointmentTypeId: "t2", providerId: "p1", durationMinutes: null, operatoryId: null, startLocal: null, reason: "Exam became a crown prep" });
    expect(onSubmit.mock.calls[1][1]).toBe(key);   // a repeated click is the same request: the server returns the first result
    expect(await axe(view.container)).toHaveNoViolations();
  });

  it("refuses nothing-would-change before sending and points to Reschedule", async () => {
    const { onSubmit } = renderStep();
    await userEvent.type(screen.getByLabelText("Reason *"), "Move it");
    await userEvent.clear(screen.getByLabelText("Start time *"));
    await userEvent.type(screen.getByLabelText("Start time *"), "11:00");
    await userEvent.click(screen.getByRole("button", { name: "Replace appointment" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Nothing would change");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("Q-7: when the original's time has passed, the date and time start empty and must be chosen", async () => {
    const { onSubmit } = renderStep(true);
    expect(screen.getByText(/time has passed/)).toBeInTheDocument();
    expect((screen.getByLabelText("Date *") as HTMLInputElement).value).toBe("");
    await userEvent.selectOptions(screen.getByLabelText("Provider *"), "p2");
    await userEvent.type(screen.getByLabelText("Reason *"), "Dr. Rivera is away");
    await userEvent.click(screen.getByRole("button", { name: "Replace appointment" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Choose the provider, operatory, date and start time.");
    await userEvent.type(screen.getByLabelText("Date *"), "2030-01-15");
    await userEvent.type(screen.getByLabelText("Start time *"), "14:00");
    await userEvent.click(screen.getByRole("button", { name: "Replace appointment" }));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ providerId: "p2", startLocal: "2030-01-15T14:00", operatoryId: null });
  });
});

describe("the replacement link and wording", () => {
  it("a replaced original names its replacement and opens it", async () => {
    const replacement: Appointment = { ...original, id: "a2", appointmentTypeId: "t2", appointmentTypeName: "Crown prep", providerName: "Dr. Patel", replacesAppointmentId: "a1" };
    vi.spyOn(schedulingApi, "getAppointment").mockResolvedValue(replacement);
    const onOpen = vi.fn();
    render(<dl><ReplacementLink appointment={{ ...original, status: "Cancelled", cancelCategory: "replaced", replacedByAppointmentId: "a2" }} onOpen={onOpen} /></dl>);
    const row = await screen.findByText(/Crown prep on 01\/14\/2030 09:00 with Dr. Patel/);
    expect(within(row.closest("[data-testid='replaced-by']") as HTMLElement).getByText("Replaced by")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Open new appointment" }));
    expect(onOpen).toHaveBeenCalledWith(replacement);
  });

  it("shows nothing without a link, and says Replaced in the calendar and the history", () => {
    const { container } = render(<dl><ReplacementLink appointment={original} onOpen={() => {}} /></dl>);
    expect(container.querySelector("[data-testid]")).toBeNull();
    expect(statusWord("Cancelled", "replaced")).toBe("Replaced");
    expect(statusWord("Cancelled", "patient")).toBe("Cancelled");
    const e = (over: Partial<AppointmentEvent>): AppointmentEvent => ({ eventType: "Replaced", actorUserId: "u1", actorName: "Olga Office", occurredAtUtc: "2030-01-10T13:00:00Z", detail: "x",
      previousStartLocal: null, previousProviderName: null, previousOperatoryName: null, ...over });
    render(<AppointmentHistory history={[e({ reason: "Crown prep", category: "replaced", newStartLocal: "2030-01-14T09:00", newProviderName: "Dr. Patel", newOperatoryName: "Op 1" })]} />);
    expect(screen.getByText("Replaced by a new appointment")).toBeInTheDocument();
    expect(screen.getByText("New appointment 01/14/2030 09:00 with Dr. Patel in Op 1 · Reason: Crown prep")).toBeInTheDocument();
  });
});

describe("dates follow the practice date format (U-113, ALV-N028 preflight G4)", () => {
  afterEach(() => act(() => setRenderDateFormat("MDY")));

  it("the step's summary re-renders in the new format when the setting changes, without reloading", async () => {
    renderStep();
    await userEvent.selectOptions(screen.getByLabelText("Appointment type *"), "t2");
    const summary = screen.getByTestId("replace-summary");
    expect(summary).toHaveTextContent("on 01/14/2030 09:00");
    act(() => setRenderDateFormat("DMY"));
    expect(summary).toHaveTextContent("on 14/01/2030 09:00");                                    // the same element, re-rendered
  });

  it("the replacement link re-renders in the new format when the setting changes", async () => {
    vi.spyOn(schedulingApi, "getAppointment").mockResolvedValue({ ...original, id: "a2", appointmentTypeName: "Crown prep", providerName: "Dr. Patel", replacesAppointmentId: "a1" });
    render(<dl><ReplacementLink appointment={{ ...original, status: "Cancelled", cancelCategory: "replaced", replacedByAppointmentId: "a2" }} onOpen={() => {}} /></dl>);
    const row = await screen.findByText(/Crown prep on 01\/14\/2030 09:00/);
    act(() => setRenderDateFormat("DMY"));
    expect(row).toHaveTextContent("Crown prep on 14/01/2030 09:00");
  });
});
