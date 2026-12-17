import { useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../components/Button";
import { ConcurrencyConflictBanner } from "../../components/ConcurrencyConflictBanner";
import { useNotifications } from "../../components/Notification";
import { ApiError, isConcurrencyConflict } from "../../services/authApi";
import type { ConcurrencyConflictProblem } from "../../services/authApi";
import { LATE_MINUTES_MAX, lateNoShowWords, NO_SHOW_MINUTES_MAX, saveLateNoShowSettings } from "../../services/lateNoShowApi";
import type { LateNoShowSettings } from "../../services/lateNoShowApi";
import { showInstant } from "../../time/practiceTime";
import { useDateFormat } from "../../time/dateFormat";
import { MONEY_FORMAT_MESSAGE, parseMoney } from "../billing/moneyInput";

interface Form { lateMinutes: string; noShowMinutes: string; autoNoShowEnabled: boolean; feeEnabled: boolean; feeAmount: string }
type Field = "lateMinutes" | "noShowMinutes" | "feeAmount";

const pick = (s: LateNoShowSettings): Form => ({
  lateMinutes: String(s.lateMinutes), noShowMinutes: String(s.noShowMinutes), autoNoShowEnabled: s.autoNoShowEnabled, feeEnabled: s.feeEnabled,
  feeAmount: s.feeAmount === null ? "" : s.feeAmount.toFixed(2),
});
const whole = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v.trim()) : null);

/** The same rules as the server (LateNoShowRules), checked first so the person sees the problem beside the box; the server still decides. */
export function lateNoShowErrors(f: Form): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  const late = whole(f.lateMinutes);
  const noShow = whole(f.noShowMinutes);
  if (late === null || late < 1 || late > LATE_MINUTES_MAX) errors.lateMinutes = `Late must be between 1 and ${LATE_MINUTES_MAX} minutes after the start.`;
  if (noShow === null || noShow > NO_SHOW_MINUTES_MAX) errors.noShowMinutes = `The automatic no-show must be at most ${NO_SHOW_MINUTES_MAX} minutes after the start.`;
  else if (late !== null && noShow <= late) errors.noShowMinutes = "The automatic no-show must come later than the late flag.";
  const amount = parseMoney(f.feeAmount);
  if (amount === "invalid" || (amount !== null && amount <= 0)) errors.feeAmount = MONEY_FORMAT_MESSAGE;
  else if (f.feeEnabled && amount === null) errors.feeAmount = "Enter the fee amount to charge a no-show fee.";
  return errors;
}

/**
 * ALV-N032 (brief rev2 section 2, D-1): the late threshold, the automatic no-show threshold and switch, and the no-show fee. Both switches are off until an administrator
 * turns them on (the opt-in safeguard); turning automatic no-show on applies only to appointments that start afterwards, and the panel says since when. The fee applies only
 * to automatic no-shows. What the settings do is stated in words before saving. Saved on the practice row's version; a stale version shows the shared conflict banner.
 */
export function LateNoShowSettingsPanel({ settings, onSaved, onReload }: { settings: LateNoShowSettings; onSaved: (s: LateNoShowSettings) => void; onReload: () => void }) {
  useDateFormat();
  const { notify } = useNotifications();
  const [form, setForm] = useState<Form>(pick(settings));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
  const [conflict, setConflict] = useState<ConcurrencyConflictProblem | null>(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(pick(settings));
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const amount = parseMoney(form.feeAmount);
  const words = lateNoShowWords({
    lateMinutes: whole(form.lateMinutes) ?? settings.lateMinutes, noShowMinutes: whole(form.noShowMinutes) ?? settings.noShowMinutes,
    autoNoShowEnabled: form.autoNoShowEnabled, feeEnabled: form.feeEnabled, feeAmount: typeof amount === "number" ? amount : null,
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const found = lateNoShowErrors(form);
    setFieldErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      const saved = await saveLateNoShowSettings({
        lateMinutes: Number(form.lateMinutes), noShowMinutes: Number(form.noShowMinutes), autoNoShowEnabled: form.autoNoShowEnabled, feeEnabled: form.feeEnabled,
        feeAmount: typeof amount === "number" ? amount : null, rowVersion: settings.rowVersion,
      });
      onSaved(saved);
      notify("success", "Late and no-show settings saved.");
    } catch (err) {
      if (isConcurrencyConflict(err)) setConflict(err.body);
      else if (err instanceof ApiError && err.body.fieldErrors && typeof err.body.fieldErrors === "object") setFieldErrors(err.body.fieldErrors as Partial<Record<Field, string>>);
      else setError(err instanceof ApiError ? err.message : "Could not save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  const fieldError = (f: Field) => fieldErrors[f] && <span className="alv-form-field__error" id={`lns-${f}-error`} role="alert">{fieldErrors[f]}</span>;
  const described = (f: Field) => (fieldErrors[f] ? `lns-${f}-error` : undefined);

  return (
    <form className="alv-config-panel__form" onSubmit={submit} noValidate aria-label="Late arrivals and no-shows">
      <h2 className="alv-config-panel__form-title">Late arrivals and no-shows</h2>
      {conflict && <ConcurrencyConflictBanner problem={conflict} onReload={onReload} />}
      <fieldset className="alv-config-panel__fields" disabled={saving}>
        <legend className="alv-config-panel__note">Automatic no-show and the no-show fee stay off until you turn them on.</legend>
        <label style={{ display: "block" }}>Late after (minutes after the start){" "}
          <input type="number" min={1} max={LATE_MINUTES_MAX} value={form.lateMinutes} aria-invalid={!!fieldErrors.lateMinutes} aria-describedby={described("lateMinutes")}
            onChange={(e) => set({ lateMinutes: e.target.value })} /></label>
        {fieldError("lateMinutes")}
        <label style={{ display: "block" }}><input type="checkbox" checked={form.autoNoShowEnabled} onChange={(e) => set({ autoNoShowEnabled: e.target.checked })} />Mark no-shows automatically</label>
        {settings.autoNoShowEnabled && settings.autoNoShowEnabledAtUtc && (
          <p className="alv-config-panel__note">On since {showInstant(settings.autoNoShowEnabledAtUtc)}. Appointments that started before then are left to staff.</p>
        )}
        <label style={{ display: "block" }}>No-show after (minutes after the start){" "}
          <input type="number" min={2} max={NO_SHOW_MINUTES_MAX} value={form.noShowMinutes} aria-invalid={!!fieldErrors.noShowMinutes} aria-describedby={described("noShowMinutes")}
            onChange={(e) => set({ noShowMinutes: e.target.value })} /></label>
        {fieldError("noShowMinutes")}
        <label style={{ display: "block" }}><input type="checkbox" checked={form.feeEnabled} onChange={(e) => set({ feeEnabled: e.target.checked })} />Charge a no-show fee with each automatic no-show</label>
        <label style={{ display: "block" }}>Fee amount ($){" "}
          <input type="text" inputMode="decimal" value={form.feeAmount} aria-invalid={!!fieldErrors.feeAmount} aria-describedby={described("feeAmount")}
            onChange={(e) => set({ feeAmount: e.target.value })} /></label>
        {fieldError("feeAmount")}
      </fieldset>
      <div className="alv-config-panel__note" aria-live="polite">{words.map((w) => <p key={w}>{w}</p>)}</div>
      {error && <p className="alv-form-field__error" role="alert">{error}</p>}
      <div className="alv-config-panel__form-actions">
        <Button type="submit" variant="primary" disabled={!dirty || saving}>Save late and no-show settings</Button>
        {dirty && <span className="alv-config-panel__dirty">Unsaved changes</span>}
      </div>
    </form>
  );
}
