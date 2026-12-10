import { formatDateOnly } from "../../components/dateOnly";
import { useDateFormat } from "../../time/dateFormat";
import type { AdminLoginPresentation } from "../../services/loginPresentationApi";
import { themeName } from "./themeScheduleDraft";

/**
 * ALV-N029 (brief 3.10): the server-computed preview of the SAVED settings: the current period and the next three, with "until the start date: the fixed
 * background" when the rotation has not started, the date a scheduled new random order starts, and a note when an entry is unavailable (D-9). It never
 * computes a theme itself, so it cannot disagree with the sign-in page; while there are unsaved changes it says so.
 */
export function ThemeSchedulePreview({ data, unsaved }: { data: AdminLoginPresentation; unsaved: boolean }) {
  useDateFormat();
  const schedule = data.schedule;
  if (!schedule) return null;
  const rows = schedule.preview;
  const notStarted = schedule.mode === "Scheduled" && schedule.startDate !== null && schedule.today < schedule.startDate;

  return (
    <section className="alv-signin-config__preview-schedule" aria-labelledby="signin-schedule-preview">
      <h3 id="signin-schedule-preview" className="alv-signin-config__subheading">What the sign-in page shows</h3>
      {unsaved && <p className="alv-signin-config__hint">This preview shows the saved settings. Save to see your changes here.</p>}
      <ul className="alv-signin-config__preview-list">
        {rows.map((r, i) => {
          const name = themeName(data, r);
          const when = notStarted && i === 0 && schedule.startDate
            ? `Until ${formatDateOnly(schedule.startDate)}`
            : schedule.mode === "Manual" ? `From ${formatDateOnly(r.from)}` : i === 0 && !notStarted ? `Now (since ${formatDateOnly(r.from)})` : `From ${formatDateOnly(r.from)}`;
          return (
            <li key={`${r.from}-${i}`}>
              <strong>{when}:</strong> {name} ({r.displayMode}){r.isFixed && " — the fixed background"}{r.isFallback && " — the default, because no listed background can be shown"}
            </li>
          );
        })}
      </ul>
      {schedule.mode === "Scheduled" && schedule.scheduledRandomOrderFrom && (
        <p className="alv-signin-config__hint">A new random order starts on {formatDateOnly(schedule.scheduledRandomOrderFrom)}.</p>
      )}
      {schedule.mode === "Scheduled" && schedule.hasUnavailableEntry && (
        <p role="note" className="alv-signin-config__warning">
          A background in the list is unavailable and is skipped. Because the usable set changed, the background shown now may differ from before and one may repeat.
        </p>
      )}
    </section>
  );
}
