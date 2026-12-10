import { useEffect, useId, useState } from "react";
import { Button } from "../../components/Button";
import { formatDateOnly } from "../../components/dateOnly";
import { useDateFormat } from "../../time/dateFormat";
import { WEEK_DAYS } from "../../services/loginPresentationApi";
import type { AdminLoginPresentation, RotationEntry, RotationOrder, RotationPeriod, ThemeMode, WeekDay } from "../../services/loginPresentationApi";
import { DISPLAY_MODES } from "../login/loginBackgrounds";
import type { LoginDisplayMode } from "../login/loginBackgrounds";
import { entryKey, MAX_ENTRIES, MIN_ENTRIES, oneYearAfter, shuffleEffectiveDate, themeName, weekStartDates } from "./themeScheduleDraft";
import type { ScheduleDraft } from "./themeScheduleDraft";

interface Props {
  data: AdminLoginPresentation;
  draft: ScheduleDraft;
  saved: ScheduleDraft;
  today: string;
  disabled: boolean;
  onChange: (patch: Partial<ScheduleDraft>) => void;
}

/**
 * ALV-N029 (brief 3.10): Manual or Scheduled; in Scheduled, Daily or Weekly, Sequential or Random, the ordered list (add from the catalog, remove, move up or
 * down, a display mode per entry), the week-start day (Weekly), the start date (Weekly offers only week-start days; the server rule stays authoritative) and
 * "Shuffle again" (Random). Entries the server reports as unusable are flagged. Every control is a native, labelled form control, so the whole editor works
 * from the keyboard; after a move the focus follows the moved entry.
 */
export function ThemeScheduleFields({ data, draft, saved, today, disabled, onChange }: Props) {
  useDateFormat();
  const id = useId();
  const [adding, setAdding] = useState("");
  const [focusAfterMove, setFocusAfterMove] = useState<string | null>(null);
  useEffect(() => {
    if (focusAfterMove) { document.getElementById(focusAfterMove)?.focus(); setFocusAfterMove(null); }
  }, [focusAfterMove]);

  const usable = new Map((data.schedule?.rotation ?? []).map((e) => [entryKey(e), e.usable]));
  const catalog: RotationEntry[] = [
    ...data.bundled.map((b): RotationEntry => ({ kind: "Bundled", bundledKey: b.key, addedImageId: null, displayMode: b.suggestedDisplayMode })),
    ...data.added.filter((a) => a.isActive).map((a): RotationEntry => ({ kind: "Added", bundledKey: null, addedImageId: a.id, displayMode: a.suggestedDisplayMode })),
  ];
  const inList = new Set(draft.rotation.map(entryKey));
  const addable = catalog.filter((c) => !inList.has(entryKey(c)));
  const tileAllowed = (e: RotationEntry) => e.kind === "Added" || (data.bundled.find((b) => b.key === e.bundledKey)?.tileAllowed ?? true);

  const setRotation = (rotation: RotationEntry[]) => onChange({ rotation });
  function move(index: number, by: -1 | 1) {
    const next = [...draft.rotation];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    setRotation(next);
    const target = index + by;
    const edge = (by === -1 && target === 0) || (by === 1 && target === next.length - 1);
    setFocusAfterMove(`${id}-${by === -1 ? (edge ? "down" : "up") : (edge ? "up" : "down")}-${entryKey(next[target])}`);
  }

  const weekly = draft.period === "Weekly";
  const startChoices = weekly ? weekStartDates(today, draft.weekStartDay) : [];
  if (weekly && draft.startDate && !startChoices.includes(draft.startDate)) startChoices.unshift(draft.startDate);
  const effective = shuffleEffectiveDate(draft, today);
  const scheduledFrom = data.schedule?.scheduledRandomOrderFrom ?? null;
  const unavailable = draft.rotation.some((e) => usable.get(entryKey(e)) === false);

  return (
    <fieldset className="alv-signin-config__schedule">
      <legend>Background schedule</legend>
      <div role="radiogroup" aria-label="Background schedule">
        {(["Manual", "Scheduled"] as ThemeMode[]).map((m) => (
          <label key={m} className="alv-signin-config__mode">
            <input type="radio" name="theme-mode" value={m} checked={draft.mode === m} disabled={disabled} onChange={() => onChange({ mode: m, newRandomOrder: false })} />
            <span><strong>{m}</strong> — {m === "Manual" ? "Always show the fixed background." : "Rotate through a list of backgrounds from a start date."}</span>
          </label>
        ))}
      </div>

      {draft.mode === "Scheduled" && (
        <>
          <fieldset>
            <legend>Change the background</legend>
            {(["Daily", "Weekly"] as RotationPeriod[]).map((p) => (
              <label key={p} className="alv-signin-config__mode">
                <input type="radio" name="rotation-period" value={p} checked={draft.period === p} disabled={disabled} onChange={() => onChange({ period: p })} />
                <span><strong>{p}</strong> — {p === "Daily" ? "at midnight, practice time." : "at midnight on the week-start day, practice time."}</span>
              </label>
            ))}
          </fieldset>

          <fieldset>
            <legend>Order</legend>
            {(["Sequential", "Random"] as RotationOrder[]).map((o) => (
              <label key={o} className="alv-signin-config__mode">
                <input type="radio" name="rotation-order" value={o} checked={draft.order === o} disabled={disabled} onChange={() => onChange({ order: o, newRandomOrder: false })} />
                <span><strong>{o}</strong> — {o === "Sequential" ? "In list order." : "A random order. While the schedule and the usable backgrounds stay unchanged and at least two are usable, the same background never shows twice in a row."}</span>
              </label>
            ))}
          </fieldset>

          {weekly && (
            <label className="alv-signin-config__field">
              Week starts on
              <select value={draft.weekStartDay} disabled={disabled} onChange={(e) => onChange({ weekStartDay: e.target.value as WeekDay })}>
                {WEEK_DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
          )}

          <label className="alv-signin-config__field">
            Start date
            {weekly ? (
              <select value={draft.startDate ?? ""} disabled={disabled} onChange={(e) => onChange({ startDate: e.target.value || null })} aria-describedby={`${id}-start-hint`}>
                <option value="">Choose a {draft.weekStartDay}</option>
                {startChoices.map((d) => <option key={d} value={d}>{formatDateOnly(d)}{d === saved.startDate ? " (saved)" : ""}</option>)}
              </select>
            ) : (
              <input type="date" value={draft.startDate ?? ""} min={today} max={oneYearAfter(today)} disabled={disabled} aria-describedby={`${id}-start-hint`}
                onChange={(e) => onChange({ startDate: e.target.value || null })} />
            )}
          </label>
          <p id={`${id}-start-hint`} className="alv-signin-config__hint">
            Until the start date the fixed background is shown. A new start date must be today or later and at most one year ahead{weekly ? `, and a ${draft.weekStartDay}` : ""}.
          </p>

          <h3 className="alv-signin-config__subheading" id={`${id}-list`}>Backgrounds in the rotation</h3>
          <p className="alv-signin-config__hint">{draft.rotation.length} of {MAX_ENTRIES}; at least {MIN_ENTRIES}.</p>
          <ol className="alv-signin-config__rotation" aria-labelledby={`${id}-list`}>
            {draft.rotation.map((e, i) => {
              const name = themeName(data, e);
              const key = entryKey(e);
              return (
                <li key={key}>
                  <span className="alv-signin-config__rotation-name">
                    {name}
                    {usable.get(key) === false && <strong className="alv-signin-config__unavailable"> (unavailable — skipped)</strong>}
                  </span>
                  <label>
                    <span className="visually-hidden">Display mode for {name}</span>
                    <select value={e.displayMode} disabled={disabled}
                      onChange={(ev) => setRotation(draft.rotation.map((x, j) => (j === i ? { ...x, displayMode: ev.target.value as LoginDisplayMode } : x)))}>
                      {DISPLAY_MODES.map((m) => <option key={m} value={m} disabled={m === "Tile" && !tileAllowed(e)}>{m}</option>)}
                    </select>
                  </label>
                  <Button type="button" id={`${id}-up-${key}`} disabled={disabled || i === 0} onClick={() => move(i, -1)} aria-label={`Move ${name} up`}>Up</Button>
                  <Button type="button" id={`${id}-down-${key}`} disabled={disabled || i === draft.rotation.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${name} down`}>Down</Button>
                  <Button type="button" disabled={disabled} onClick={() => setRotation(draft.rotation.filter((_, j) => j !== i))} aria-label={`Remove ${name} from the rotation`}>Remove</Button>
                </li>
              );
            })}
          </ol>
          {unavailable && (
            <p role="note" className="alv-signin-config__warning">
              An unavailable background is skipped. While the set of usable backgrounds changes, the background shown today may change and a background may repeat.
            </p>
          )}
          <div className="alv-signin-config__add-entry">
            <label>
              Add a background
              <select value={adding} disabled={disabled || addable.length === 0 || draft.rotation.length >= MAX_ENTRIES} onChange={(e) => setAdding(e.target.value)}>
                <option value="">Choose a background</option>
                {addable.map((c) => <option key={entryKey(c)} value={entryKey(c)}>{themeName(data, c)}</option>)}
              </select>
            </label>
            <Button type="button" disabled={disabled || !adding || draft.rotation.length >= MAX_ENTRIES}
              onClick={() => { const entry = addable.find((c) => entryKey(c) === adding); if (entry) { setRotation([...draft.rotation, entry]); setAdding(""); } }}>
              Add to rotation
            </Button>
          </div>

          {draft.order === "Random" && (
            <div className="alv-signin-config__shuffle">
              <Button type="button" aria-pressed={draft.newRandomOrder} disabled={disabled} onClick={() => onChange({ newRandomOrder: !draft.newRandomOrder })}>
                {draft.newRandomOrder ? "Cancel Shuffle again" : "Shuffle again"}
              </Button>
              <p className="alv-signin-config__hint" aria-live="polite">
                {draft.newRandomOrder && effective
                  ? `After you save, a new random order starts on ${formatDateOnly(effective)}. If Shuffle again is the only change, the background shown now stays until then; other schedule changes saved with it can take effect at once.`
                  : scheduledFrom ? `A new random order starts on ${formatDateOnly(scheduledFrom)}.` : "Shuffle again starts a new random order at the next change of background."}
              </p>
            </div>
          )}
        </>
      )}
    </fieldset>
  );
}
