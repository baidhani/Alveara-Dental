import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { SidePanel } from "../../components/surface/SidePanel";
import { JustSavedLabel } from "../../components/surface/JustSavedLabel";
import { justSavedRowId, useJustSaved } from "../../components/surface/useJustSaved";
import { useJustSavedNew } from "../../components/surface/useJustSavedNew";
import { requestCloseActive } from "../../components/surface/useSurface";
import { SafeLink } from "../../components/SafeLink";
import type { FormEvent } from "react";
import { Button } from "../../components/Button";
import { ConcurrencyConflictBanner } from "../../components/ConcurrencyConflictBanner";
import { FormField } from "../../components/FormField";
import { EmptyState, ErrorState, LoadingState } from "../../components/StatePatterns";
import { PermissionDenied } from "../../components/PermissionDenied";
import { useNotifications } from "../../components/Notification";
import { confirmDiscard, useUnsavedChangesWarning } from "../../hooks/useUnsavedChangesWarning";
import { ApiError, isConcurrencyConflict } from "../../services/authApi";
import type { ConcurrencyConflictProblem } from "../../services/authApi";
import { BLOCKED_TIME_LABELS, addBlockedTime, blockOverlapsOf, getAvailability, listBlockedTime, listProviders, removeBlockedTime, replaceAvailability } from "../../services/configApi";
import type { BlockedTimeLabel } from "../../services/configApi";
import type { BlockOverlap, BlockedTime, ProviderRecord } from "../../services/configApi";
import { BlockOverlapNotice } from "./BlockOverlapNotice";
import { DAY_NAMES, validateWindows } from "./availabilityRules";
import type { WindowRow } from "./availabilityRules";
import { localWhen } from "../../services/schedulingApi";
import { useDateFormat } from "../../time/dateFormat";
import { useSaveGuard } from "../../components/SaveGuardContext";

let nextKey = 1;
const toRows = (windows: { dayOfWeek: number; startLocal: string; endLocal: string }[]): WindowRow[] =>
  windows.map((w) => ({ key: nextKey++, dayOfWeek: String(w.dayOfWeek), startLocal: w.startLocal, endLocal: w.endLocal }));
/** ALV-N034: order- and seconds-independent form of a schedule, for the wizard's save check. */
const windowsKey = (ws: { dayOfWeek: number | string; startLocal: string; endLocal: string }[]) =>
  ws.map((w) => `${w.dayOfWeek} ${w.startLocal.slice(0, 5)}-${w.endLocal.slice(0, 5)}`).sort().join(",");
const snapshot = (rows: WindowRow[]) => JSON.stringify(rows.map(({ dayOfWeek, startLocal, endLocal }) => ({ dayOfWeek, startLocal, endLocal })));

type ProvidersState = { kind: "loading" } | { kind: "denied" } | { kind: "error" } | { kind: "loaded"; providers: ProviderRecord[] };

/**
 * Provider weekly availability (practice-local wall-clock hours) and blocked time. The weekly
 * schedule is edited as a whole and replaced atomically, against the revision that was read; blocked
 * time is entered in practice-local time and the server converts it (rejecting a daylight-saving
 * gap/overlap rather than guessing).
 *
 * ALV-N003 R02/R03: asynchronous completion protection is bound to an EDITING SESSION, not to a
 * provider id. A session starts every time an editor is (re)populated - choosing a provider and every
 * successful (re)load - and `sessionRef` advances at each of those moments. Every request captures the
 * session it was issued in and its completion (success, error, notification, follow-up refresh) is
 * discarded unless that session is still current. Provider identity alone cannot do this: switching
 * A -> B -> A makes an abandoned session's response look current again. Within a session, a save also
 * must not clobber edits typed after the snapshot it submitted: a draft counter is captured at submit
 * and a changed draft keeps the user's newer rows (only the saved baseline and revision advance).
 */
export function AvailabilityTab({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  useDateFormat();
  const { notify } = useNotifications();
  const guard = useSaveGuard();
  const [providersState, setProvidersState] = useState<ProvidersState>({ kind: "loading" });
  const [providerId, setProviderId] = useState("");
  /** The provider whose schedule is actually in `rows`/`revision`/`blocked`; "" while nothing valid is loaded. */
  const [loadedFor, setLoadedFor] = useState("");
  const [rows, setRows] = useState<WindowRow[]>([]);
  const [saved, setSaved] = useState("[]");
  const [revision, setRevision] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<ConcurrencyConflictProblem | null>(null);
  const [reloadError, setReloadError] = useState<string | null>(null);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleFailed, setScheduleFailed] = useState(false);
  const [blocked, setBlocked] = useState<BlockedTime[]>([]);
  const labelId = useId();
  const [blockForm, setBlockForm] = useState<{ start: string; end: string; reason: string; label: BlockedTimeLabel | "" }>({ start: "", end: "", reason: "", label: "" });
  const [blockError, setBlockError] = useState<string | null>(null);
  /** ALV-N021 A2 (OD-17): what the last refused add would cover; "confirm" offers to add it anyway with a reason, "active" never does. */
  const [overlap, setOverlap] = useState<{ kind: "active" | "confirm"; overlaps: BlockOverlap[] } | null>(null);
  const [adding, setAdding] = useState(false);
  // ALV-N027 S3-11 (Amendment A4 R03, F3c, row 53): "Add blocked time" opens its form in a side panel; the new period is marked "Just saved"
  const [blockOpen, setBlockOpen] = useState(false);
  const justSaved = useJustSaved();
  const freshBlock = useJustSavedNew(blocked.map((b) => b.id), justSaved.mark);

  /** Advances whenever an editor is (re)populated; every async completion must match the session it started in. */
  const sessionRef = useRef(0);
  /** Request identity for loads, independent of provider identity. */
  const loadSeq = useRef(0);
  /** Incremented on every schedule edit / blocked-time form edit, to detect input typed during an in-flight write. */
  const draftRef = useRef(0);
  const blockDraftRef = useRef(0);
  const [saving, setSaving] = useState(false);

  const blockDirty = blockForm.start !== "" || blockForm.end !== "" || blockForm.reason !== "" || blockForm.label !== "";
  const scheduleDirty = loadedFor !== "" && snapshot(rows) !== saved;
  // ALV-N027 slice 6 Part C (F-025, O-E6b): the row errors follow the rows themselves - shown as a row changes, gone once it is valid (also after a revert or
  // a reload) - and are keyed by each row's stable identity, so removing a row can never move its error to another. Save waits for valid rows.
  const errors = useMemo(() => validateWindows(rows), [rows]);
  const rowsInvalid = Object.keys(errors).length > 0;
  const invalidNoteId = useId();
  const dirty = scheduleDirty || blockDirty;
  useUnsavedChangesWarning(dirty);
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  const loadProviders = useCallback(async () => {
    setProvidersState({ kind: "loading" });
    try {
      setProvidersState({ kind: "loaded", providers: await listProviders(false) });
    } catch (err) {
      setProvidersState(err instanceof ApiError && err.status === 403 ? { kind: "denied" } : { kind: "error" });
    }
  }, []);

  useEffect(() => {
    loadProviders();
  }, [loadProviders]);

  /**
   * Loads one provider's schedule. `keepDraftOnFailure` is for conflict recovery, where the user's
   * draft is still on screen: only a SUCCESSFUL reload may replace it, a failed one leaves it intact.
   */
  async function loadSchedule(id: string, keepDraftOnFailure = false) {
    const seq = ++loadSeq.current;
    if (!keepDraftOnFailure) {
      setScheduleLoading(true);
      setScheduleFailed(false);
    }
    try {
      const [schedule, blocks] = await Promise.all([getAvailability(id), listBlockedTime(id)]);
      if (seq !== loadSeq.current) return; // superseded by a newer selection/load: discard
      sessionRef.current += 1;             // a freshly populated editor is a new editing session
      draftRef.current += 1;
      blockDraftRef.current += 1;
      setSaving(false);
      const loadedRows = toRows(schedule.windows);
      setRows(loadedRows);
      setSaved(snapshot(loadedRows));
      setRevision(schedule.revision);
      setBlocked(blocks);
      setLoadedFor(id);
      setConflict(null);
      setReloadError(null);
      setSaveError(null);
    } catch (err) {
      if (seq !== loadSeq.current) return;
      if (keepDraftOnFailure) {
        setReloadError(err instanceof ApiError ? err.message : "Could not reload the current schedule. Check your connection and try again.");
      } else {
        setScheduleFailed(true);
      }
    } finally {
      if (seq === loadSeq.current) setScheduleLoading(false);
    }
  }

  function chooseProvider(id: string) {
    if (!confirmDiscard(dirty)) return;
    loadSeq.current += 1;    // invalidate any load still in flight
    sessionRef.current += 1; // abandon the current editing session: its write completions must now be ignored
    draftRef.current += 1;
    blockDraftRef.current += 1;
    setSaving(false);
    setProviderId(id);
    // Clear everything bound to the previous provider immediately, so it can never be shown or saved under the new one.
    setLoadedFor("");
    setRows([]);
    setSaved("[]");
    setRevision(0);
    setBlocked([]);
    setOverlap(null);
    setSaveError(null);
    setConflict(null);
    setReloadError(null);
    setScheduleFailed(false);
    setScheduleLoading(false);
    setBlockForm({ start: "", end: "", reason: "", label: "" });
    setBlockError(null);
    if (id) loadSchedule(id);
  }

  function updateRow(key: number, patch: Partial<WindowRow>) {
    draftRef.current += 1;
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function addWindow() {
    draftRef.current += 1;
    setRows((prev) => [...prev, { key: nextKey++, dayOfWeek: "1", startLocal: "09:00", endLocal: "17:00" }]);
  }

  function removeWindow(key: number) {
    draftRef.current += 1;
    setRows((prev) => prev.filter((r) => r.key !== key));
  }

  function editBlockForm(patch: Partial<{ start: string; end: string; reason: string; label: BlockedTimeLabel | "" }>) {
    blockDraftRef.current += 1;
    setOverlap(null);   // a different request: the old list no longer applies
    setBlockForm((prev) => ({ ...prev, ...patch }));
  }

  async function saveSchedule() {
    const targetId = loadedFor; // the provider these rows were loaded for
    if (targetId === "" || saving) return;
    setSaveError(null);
    if (Object.keys(validateWindows(rows)).length > 0) return;   // the button is disabled then; this guards any other route in

    const session = sessionRef.current;     // the editing session this write belongs to
    const draftAtSubmit = draftRef.current; // what the user had typed when they submitted
    setSaving(true);
    try {
      const windows = rows.map((r) => ({ dayOfWeek: Number(r.dayOfWeek), startLocal: r.startLocal, endLocal: r.endLocal }));
      const result = await guard(() => replaceAvailability(targetId, windows, revision), () => ({ kind: "update", noun: "availability", label: "weekly availability",
        submitted: { schedule: windowsKey(windows) }, reload: async () => [await getAvailability(targetId)].map((s) => ({ ...s, schedule: windowsKey(s.windows) })),
        find: (all) => all[0] }));
      if (session !== sessionRef.current) return; // abandoned session (even if the same provider is open again): ignore
      setRevision(result.revision);
      setConflict(null);
      const savedRows = toRows(result.windows);
      if (draftRef.current === draftAtSubmit) {
        setRows(savedRows);
      }
      // else: the user kept typing while the save was in flight - keep their newer rows, which now differ
      // from the new saved baseline and so remain dirty and saveable at the new revision.
      setSaved(snapshot(savedRows));
      notify("success", "Weekly availability saved.");
    } catch (err) {
      if (session !== sessionRef.current) return;
      if (isConcurrencyConflict(err)) {
        setConflict(err.body);
        setReloadError(null);
      } else {
        setSaveError(err instanceof ApiError ? err.message : "Could not save availability. Check your connection and try again.");
      }
    } finally {
      if (session === sessionRef.current) setSaving(false);
    }
  }

  async function submitBlock(event: FormEvent) {
    event.preventDefault();
    await addBlock(false);
  }

  /** Closes the blocked-time panel and drops what was typed (the panel has asked first when anything was). */
  function closeBlock() {
    blockDraftRef.current += 1;
    setBlockForm({ start: "", end: "", reason: "", label: "" });
    setBlockError(null);
    setOverlap(null);
    setBlockOpen(false);
  }

  async function addBlock(confirmOverlaps: boolean) {
    const targetId = loadedFor;
    if (targetId === "") return;
    setBlockError(null);
    if (!blockForm.start || !blockForm.end) {
      setBlockError("Enter both a start and an end.");
      return;
    }
    if (blockForm.end <= blockForm.start) {
      setBlockError("Blocked time must end after it starts.");
      return;
    }
    if (!blockForm.label) {
      setBlockError("Choose how the blocked time is shown on the calendar.");
      return;
    }
    const label = blockForm.label;
    if (confirmOverlaps && !blockForm.reason.trim()) {
      setBlockError("Give a reason for blocking time over booked appointments.");
      return;
    }
    const session = sessionRef.current;
    const blockDraftAtSubmit = blockDraftRef.current;
    setAdding(true);
    freshBlock.arm();
    try {
      await addBlockedTime(targetId, blockForm.start, blockForm.end, blockForm.reason.trim(), label, confirmOverlaps);
      const blocks = await listBlockedTime(targetId);
      if (session !== sessionRef.current) return;
      if (blockDraftRef.current === blockDraftAtSubmit) setBlockForm({ start: "", end: "", reason: "", label: "" }); // never wipe newer typing
      setBlocked(blocks);
      setOverlap(null);
      setBlockOpen(false);
      notify("success", confirmOverlaps ? "Blocked time added; the appointments it covers are flagged for the front desk." : "Blocked time added.");
    } catch (err) {
      freshBlock.disarm();
      if (session !== sessionRef.current) return;
      const overlaps = err instanceof ApiError ? blockOverlapsOf(err.body) : [];
      if (err instanceof ApiError && overlaps.length > 0 && (err.code === "block_overlaps_active_visit" || err.code === "block_overlaps_appointments")) {
        setOverlap({ kind: err.code === "block_overlaps_active_visit" ? "active" : "confirm", overlaps });
        return;
      }
      setBlockError(err instanceof ApiError ? err.message : "Could not add blocked time.");
    } finally {
      if (session === sessionRef.current) setAdding(false);
    }
  }

  async function removeBlock(id: string) {
    const targetId = loadedFor;
    if (targetId === "") return;
    const session = sessionRef.current;
    try {
      await removeBlockedTime(targetId, id);
      const blocks = await listBlockedTime(targetId);
      if (session !== sessionRef.current) return;
      setBlocked(blocks);
      notify("success", "Blocked time removed.");
    } catch (err) {
      if (session !== sessionRef.current) return;
      notify("danger", err instanceof ApiError ? err.message : "Could not remove blocked time.");
    }
  }

  if (providersState.kind === "loading") return <LoadingState label="Loading providers…" />;
  if (providersState.kind === "denied") return <PermissionDenied requiredPermission="ManagePracticeConfiguration" />;
  if (providersState.kind === "error") {
    return <ErrorState title="Could not load providers" action={<Button onClick={loadProviders}>Retry</Button>} />;
  }
  if (providersState.providers.length === 0) {
    return <EmptyState title="No active providers yet" description="Add a provider on the Providers tab, then set their working hours here."
      action={<SafeLink to="/admin/configuration?tab=providers">Go to Providers</SafeLink>} />;   // ALV-N027 (F-200)
  }

  const editorReady = providerId !== "" && loadedFor === providerId && !scheduleLoading && !scheduleFailed;

  return (
    <section className="alv-config-panel" aria-label="Availability">
      <div className="alv-form-field">
        <label className="alv-form-field__label" htmlFor="availability-provider">
          Provider
        </label>
        <select id="availability-provider" className="alv-form-field__input" value={providerId} onChange={(e) => chooseProvider(e.target.value)}>
          <option value="">Select a provider…</option>
          {providersState.providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.displayName} - {p.specialty}
            </option>
          ))}
        </select>
      </div>

      {providerId && scheduleLoading && <LoadingState label="Loading schedule…" />}
      {providerId && scheduleFailed && <ErrorState title="Could not load this provider's schedule" action={<Button onClick={() => loadSchedule(providerId)}>Retry</Button>} />}

      {editorReady && (
        <>
          <h2 className="alv-config-panel__form-title">Weekly hours</h2>
          <p className="alv-config-panel__note">Times are practice-local wall-clock hours; they mean the same hours before and after a daylight-saving change.</p>
          {conflict && <ConcurrencyConflictBanner problem={conflict} onReload={() => loadSchedule(providerId, true)} />}
          {reloadError && (
            <p className="alv-form-field__error" role="alert">
              {reloadError} Your edits are still here - use "Reload current version" to try again.
            </p>
          )}
          {rows.length === 0 && <EmptyState title="No weekly hours yet" description="Add a window to make this provider schedulable." />}
          {rows.map((row, i) => (
            <div key={row.key} className="alv-config-panel__window" role="group" aria-label={`Window ${i + 1}`}>
              <label>
                <span className="alv-visually-hidden">Day for window {i + 1}</span>
                <select value={row.dayOfWeek} onChange={(e) => updateRow(row.key, { dayOfWeek: e.target.value })}>
                  {DAY_NAMES.map((name, d) => (
                    <option key={name} value={d}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="alv-visually-hidden">Start time for window {i + 1}</span>
                <input type="time" value={row.startLocal} onChange={(e) => updateRow(row.key, { startLocal: e.target.value })} />
              </label>
              <label>
                <span className="alv-visually-hidden">End time for window {i + 1}</span>
                <input type="time" value={row.endLocal} onChange={(e) => updateRow(row.key, { endLocal: e.target.value })} />
              </label>
              <Button type="button" onClick={() => removeWindow(row.key)} aria-label={`Remove window ${i + 1}`}>
                Remove
              </Button>
              {errors[row.key] && (
                <p className="alv-form-field__error" role="alert">
                  {errors[row.key]}
                </p>
              )}
            </div>
          ))}
          {saveError && (
            <p className="alv-form-field__error" role="alert">
              {saveError}
            </p>
          )}
          <div className="alv-config-panel__form-actions">
            <Button type="button" onClick={addWindow}>
              Add window
            </Button>
            <Button type="button" variant="primary" onClick={saveSchedule} disabled={!scheduleDirty || saving || rowsInvalid}
              aria-describedby={scheduleDirty && rowsInvalid ? invalidNoteId : undefined}>
              {saving ? "Saving…" : "Save weekly hours"}
            </Button>
            {scheduleDirty && <span className="alv-config-panel__dirty">Unsaved changes</span>}
            {scheduleDirty && rowsInvalid && <span id={invalidNoteId} className="alv-config-panel__note">Correct the marked windows to save.</span>}
          </div>

          <h2 className="alv-config-panel__form-title">Blocked time</h2>
          {blocked.length === 0 && <EmptyState title="No blocked time" description="Add time off, meetings, or other periods this provider cannot be booked." />}
          {blocked.length > 0 && (
            <div className="alv-table-scroll" role="region" aria-label="Blocked time (table)" tabIndex={0}>{/* ALV-N028 G8 (U-103): scrolls inside at a phone width, never the page */}
              <table className="alv-config-panel__table">
                <thead>
                  <tr>
                    <th>From (practice time)</th>
                    <th>To (practice time)</th>
                    <th>On the calendar</th>
                    <th>Reason (private)</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {blocked.map((b) => (
                    <tr key={b.id} id={justSavedRowId(b.id)}>
                      <td>{localWhen(b.startLocal)}{justSaved.is(b.id) && <JustSavedLabel />}</td>
                      <td>{localWhen(b.endLocal)}</td>
                      <td>{BLOCKED_TIME_LABELS.find((l) => l.code === b.calendarLabel)?.label ?? "Blocked time"}</td>
                      <td>{b.reason ?? "-"}</td>
                      <td>
                        <Button onClick={() => removeBlock(b.id)} aria-label={`Remove blocked time starting ${localWhen(b.startLocal)}`}>
                          Remove
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="alv-config-panel__form-actions">
            <Button type="button" onClick={() => setBlockOpen(true)}>Add blocked time</Button>
          </div>
          <SidePanel open={blockOpen} title="Add blocked time" dirty={blockDirty} busy={adding} onClose={closeBlock}>
          {blockOpen && (
          <form className="alv-config-panel__form" onSubmit={submitBlock} noValidate aria-label="Add blocked time">
            <FormField label="Blocked from" type="datetime-local" value={blockForm.start} onChange={(e) => editBlockForm({ start: e.target.value })} />
            <FormField label="Blocked until" type="datetime-local" value={blockForm.end} onChange={(e) => editBlockForm({ end: e.target.value })} />
            {/* ALV-N021 A2 (F-052): what the calendar shows comes from this list; the reason below is only seen here */}
            <div className="alv-form-field">
              <label htmlFor={labelId} className="alv-form-field__label">Shown on the calendar as *</label>
              <select id={labelId} className="alv-form-field__input" value={blockForm.label} onChange={(e) => editBlockForm({ label: e.target.value as BlockedTimeLabel | "" })}>
                <option value="">Choose…</option>
                {BLOCKED_TIME_LABELS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
            </div>
            <FormField label={overlap?.kind === "confirm" ? "Private reason (required over booked appointments; not shown on the calendar)" : "Private reason (optional; not shown on the calendar)"} type="text" maxLength={200} value={blockForm.reason}
              onChange={(e) => { blockDraftRef.current += 1; setBlockForm((prev) => ({ ...prev, reason: e.target.value })); }} />
            {blockError && (
              <p className="alv-form-field__error" role="alert">
                {blockError}
              </p>
            )}
            {overlap && <BlockOverlapNotice kind={overlap.kind} overlaps={overlap.overlaps} busy={adding} onConfirm={() => void addBlock(true)} onBack={() => setOverlap(null)} />}
            {!overlap && (
              <div className="alv-config-panel__form-actions">
                <Button type="submit" variant="primary" disabled={adding}>
                  Add blocked time
                </Button>
                <Button type="button" onClick={() => requestCloseActive(closeBlock)} disabled={adding}>Cancel</Button>
              </div>
            )}
          </form>
          )}
          </SidePanel>
        </>
      )}
    </section>
  );
}
