import { useCallback, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { confirmDiscard } from "../hooks/useUnsavedChangesWarning";
import { PracticeTab } from "./configuration/PracticeTab";
import { StaffTab, ProvidersTab } from "./configuration/PeopleTabs";
import { OperatoriesTab, AppointmentTypesTab } from "./configuration/SimpleTabs";
import { AvailabilityTab } from "./configuration/AvailabilityTab";
import { SchedulingPreviewTab } from "./configuration/SchedulingPreviewTab";
import { SignInScreenTab } from "./configuration/SignInScreenTab";
import { CalendarRemindersTab } from "./configuration/CalendarRemindersTab";
import { useAuth } from "../contexts/AuthContext";
import { OpenGuidedSetupLink } from "./setup/SetupEntry";
import "./ConfigurationHubPage.css";

const TABS = [
  { id: "practice", label: "Practice" },
  { id: "staff", label: "Staff" },
  { id: "providers", label: "Providers" },
  { id: "operatories", label: "Operatories" },
  { id: "appointment-types", label: "Appointment types" },
  { id: "availability", label: "Availability" },
  { id: "preview", label: "Scheduling preview" },
  // ALV-N031: practice calendar (business days) and confirmation reminder settings
  { id: "calendar-reminders", label: "Calendar and reminders" },
  // ALV-N020-C01: shown only to the holder of the account permission ManageLoginPresentation.
  { id: "sign-in-screen", label: "Sign-in screen" },
] as const;

type TabId = (typeof TABS)[number]["id"];

/**
 * ALV-N003's Admin Configuration hub. One tab per kind of configuration, each built on the shared
 * configuration pattern (ConfigEntityPanel). The route is gated on ManagePracticeConfiguration and
 * the server enforces the same permission on every call; switching tabs with unsaved edits asks
 * before discarding them.
 */
export function ConfigurationHubPage() {
  // ALV-N027 (F-200): the open tab is part of the address (?tab=providers), so a "Go to ..." link can open it and a refresh keeps it
  const [params, setParams] = useSearchParams();
  const [dirty, setDirty] = useState(false);
  const onDirtyChange = useCallback((value: boolean) => setDirty(value), []);
  const { hasPermission } = useAuth();
  const tabs = TABS.filter((t) => t.id !== "sign-in-screen" || hasPermission("ManageLoginPresentation"));
  const requested = params.get("tab");
  const active: TabId = tabs.find((t) => t.id === requested)?.id ?? "practice";

  function selectTab(id: TabId) {
    if (id === active) return;
    if (!confirmDiscard(dirty)) return;
    setDirty(false);
    setParams(id === "practice" ? {} : { tab: id }, { replace: true });
  }

  return (
    <>
      <PageHeader
        title="Practice configuration"
        description="Set up the practice, its staff and providers, operatories, appointment types, and working hours. Changes are audited; nothing is ever deleted, only deactivated."
        actions={<OpenGuidedSetupLink />}
      />
      <div role="tablist" aria-label="Configuration sections" className="alv-config-tabs alv-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`config-tab-${tab.id}`}
            aria-selected={active === tab.id}
            aria-controls="config-tabpanel"
            className={`alv-tab alv-config-tabs__tab${active === tab.id ? " alv-config-tabs__tab--active" : ""}`}
            onClick={() => selectTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="config-tabpanel" aria-labelledby={`config-tab-${active}`}>
        {active === "practice" && <PracticeTab onDirtyChange={onDirtyChange} />}
        {active === "staff" && <StaffTab onDirtyChange={onDirtyChange} />}
        {active === "providers" && <ProvidersTab onDirtyChange={onDirtyChange} />}
        {active === "operatories" && <OperatoriesTab onDirtyChange={onDirtyChange} />}
        {active === "appointment-types" && <AppointmentTypesTab onDirtyChange={onDirtyChange} />}
        {active === "availability" && <AvailabilityTab onDirtyChange={onDirtyChange} />}
        {active === "preview" && <SchedulingPreviewTab />}
        {active === "calendar-reminders" && <CalendarRemindersTab />}
        {active === "sign-in-screen" && hasPermission("ManageLoginPresentation") && <SignInScreenTab onDirtyChange={onDirtyChange} />}
      </div>
    </>
  );
}
