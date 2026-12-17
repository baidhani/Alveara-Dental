import { describe, it, expect, afterEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { NotificationProvider } from "../../components/Notification";
import { PracticeCalendarPanel } from "./PracticeCalendarPanel";
import type { PracticeCalendar } from "../../services/confirmationRemindersApi";
import { setRenderDateFormat } from "../../time/dateFormat";

/** U-113 (ALV-N028 preflight G4): the practice calendar's "Confirmed ... on <date>" line follows the practice date format and re-renders when it changes. */
const calendar: PracticeCalendar = {
  configured: true, version: 3, confirmed: true, confirmedAtUtc: "2030-01-14T15:00:00Z", confirmedVersion: 3,
  days: [], closures: [],
};

afterEach(() => act(() => setRenderDateFormat("MDY")));

describe("the practice calendar's confirmation date", () => {
  it("re-renders in the new format when the setting changes, without reloading", () => {
    render(<NotificationProvider><PracticeCalendarPanel calendar={calendar} onChanged={() => {}} onReload={() => {}} /></NotificationProvider>);
    const line = screen.getByText(/^Confirmed \(version 3\) on /);
    expect(line).toHaveTextContent(/on 01\/14\/2030/);
    act(() => setRenderDateFormat("DMY"));
    expect(line).toHaveTextContent(/on 14\/01\/2030/);                                            // the same element, re-rendered
  });
});
