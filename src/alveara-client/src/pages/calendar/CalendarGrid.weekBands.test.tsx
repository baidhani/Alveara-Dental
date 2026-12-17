import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SchedulingSnapshot } from "../../services/configApi";
import { CalendarGrid } from "./CalendarGrid";

// ALV-N028 preflight G5 (U-069): in the week view, providers with the same working hours on a day must not give two bands with one React key.
const week = ["2030-01-14", "2030-01-15", "2030-01-16", "2030-01-17", "2030-01-18", "2030-01-19", "2030-01-20"];
const weekdays = [1, 2, 3, 4, 5];
const provider = (providerId: string, displayName: string, extra: { dayOfWeek: number; startLocal: string; endLocal: string }[] = []) => ({
  providerId, displayName, specialty: "General",
  weeklyAvailability: [...weekdays.map((dayOfWeek) => ({ dayOfWeek, startLocal: "08:00", endLocal: "17:00" })), ...extra],
});

function renderWeek(providers: SchedulingSnapshot["providers"]) {
  const snapshot = { providers, operatories: [], appointmentTypes: [] } as unknown as SchedulingSnapshot;
  return render(<CalendarGrid view="week" days={week} appointments={[]} snapshot={snapshot} providers={providers} selectedId={null} canBook={false} onOpen={() => {}} onSlot={() => {}} />);
}

describe("CalendarGrid week view working-hour bands (U-069)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("draws one band per distinct window when providers share hours, with no duplicate-key warning", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { container } = renderWeek([provider("p1", "Dr One"), provider("p2", "Dr Two"), provider("p3", "Dr Three")] as unknown as SchedulingSnapshot["providers"]);
    expect(error.mock.calls.filter((c) => String(c[0]).includes("same key"))).toEqual([]);
    const monday = container.querySelector('[data-day="2030-01-14"]')!;
    expect([...monday.querySelectorAll(".cal__working")].map((e) => e.getAttribute("data-working"))).toEqual(["08:00-17:00"]);
    expect(container.querySelectorAll(".cal__working")).toHaveLength(5);   // weekdays only
  });

  it("keeps different windows on the same day as separate bands", () => {
    const { container } = renderWeek([provider("p1", "Dr One"), provider("p2", "Dr Two", [{ dayOfWeek: 1, startLocal: "18:00", endLocal: "20:00" }])] as unknown as SchedulingSnapshot["providers"]);
    const monday = container.querySelector('[data-day="2030-01-14"]')!;
    expect([...monday.querySelectorAll(".cal__working")].map((e) => e.getAttribute("data-working"))).toEqual(["08:00-17:00", "18:00-20:00"]);
  });
});
