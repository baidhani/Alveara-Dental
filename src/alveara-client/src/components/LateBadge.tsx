import "./LateBadge.css";

/**
 * ALV-N032 (brief section 7): the patient has not arrived and the late threshold has passed. The server decides (`late` on the appointment, one rule for the calendar, the board and the job);
 * this only shows it, as a clock icon plus the word, never colour alone. An undone check-in that is waiting again shows it too: staff should look, while the job leaves that visit alone.
 */
export function LateBadge() {
  return (
    <span className="alv-late" data-late="true">
      <svg className="alv-late__icon" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
        <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      Late
    </span>
  );
}
