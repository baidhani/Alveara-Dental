import { useCallback, useEffect, useState } from "react";
import { Button } from "../../components/Button";
import { ApiError } from "../../services/authApi";
import { getCalendar, getReminderSettings } from "../../services/confirmationRemindersApi";
import type { PracticeCalendar, ReminderSettings } from "../../services/confirmationRemindersApi";
import { PracticeCalendarPanel } from "./PracticeCalendarPanel";
import { ReminderSettingsPanel } from "./ReminderSettingsPanel";
import { LateNoShowSettingsPanel } from "./LateNoShowSettingsPanel";
import { getLateNoShowSettings } from "../../services/lateNoShowApi";
import type { LateNoShowSettings } from "../../services/lateNoShowApi";

/**
 * ALV-N031: the "Calendar and reminders" configuration tab; ALV-N032 adds the late and no-show settings (same permission, same practice row).
 * ALV-N031: Loads the calendar (one snapshot) and the reminder settings; a calendar change reloads the
 * settings, because confirming (or changing) the calendar decides whether reminders are paused. Panels remount on a new version, so a form starts from
 * the saved values. Before the practice information is saved there is no practice row: the server refuses every change (practice_not_configured), so the tab
 * says to save it first instead of showing a calendar it cannot keep. Failure: a load error is shown with a retry.
 */
export const NOT_CONFIGURED = "Save the practice information on the Practice tab first. The calendar and reminders can be set after that.";

export function CalendarRemindersTab() {
  const [calendar, setCalendar] = useState<PracticeCalendar | null>(null);
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [late, setLate] = useState<LateNoShowSettings | null>(null);   // ALV-N032
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [c, s, l] = await Promise.all([getCalendar(), getReminderSettings(), getLateNoShowSettings()]);
      setCalendar(c);
      setSettings(s);
      setLate(l);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load the calendar and reminder settings. Check your connection and try again.");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const calendarChanged = useCallback((c: PracticeCalendar) => {
    setCalendar(c);
    getReminderSettings().then(setSettings).catch(() => setError("The calendar was saved, but the reminder settings could not be refreshed. Reload the page."));
  }, []);

  if (error) return <div role="alert"><p className="alv-form-field__error">{error}</p><Button type="button" variant="secondary" onClick={() => void load()}>Try again</Button></div>;
  if (!calendar || !settings || !late) return <p role="status">Loading...</p>;
  if (!calendar.configured || !settings.configured)
    return <p className="alv-config-panel__note" role="status">{NOT_CONFIGURED}</p>;
  return (
    <div className="alv-config-panel">
      <ReminderSettingsPanel key={`s-${settings.rowVersion}-${settings.paused}`} settings={settings} onSaved={setSettings} onReload={() => void load()} />
      <LateNoShowSettingsPanel key={`l-${late.rowVersion}`} settings={late} onSaved={setLate} onReload={() => void load()} />
      <PracticeCalendarPanel key={`c-${calendar.version}-${calendar.confirmedVersion}`} calendar={calendar} onChanged={calendarChanged} onReload={() => void load()} />
    </div>
  );
}
