import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "../components/Button";
import { PageHeader } from "../components/PageHeader";
import { PermissionDenied } from "../components/PermissionDenied";
import { ErrorState, LoadingState } from "../components/StatePatterns";
import { useNotifications } from "../components/Notification";
import { useAuth } from "../contexts/AuthContext";
import { ApiError } from "../services/authApi";
import {
  getArchives, getBackupHistory, getBackupNotifications, getBackupStatus, getRestoreDrills, runManualBackup, sendTestNotification,
} from "../services/backupApi";
import type { ArchiveInfo, BackupNotification, BackupRecord, BackupStatus, RestoreDrill } from "../services/backupApi";
import { ArchivePanel } from "./backup/ArchivePanel";
import { BackupStatusPanel } from "./backup/BackupStatusPanel";
import { RecoveryKeyPanel } from "./backup/RecoveryKeyPanel";
import { BackupSettingsForm } from "./backup/BackupSettingsForm";
import { BackupHistory, NotificationList, RestoreDrillList } from "./backup/BackupLists";
import { RESTORE_OPENER_ATTR, openerKey, restoreUrl } from "./backup/restoreLinks";
import type { BackupPageReturn, RestoreOpenState, RestoreSource } from "./backup/restoreLinks";
import { describeBackupError } from "./backup/backupMessages";
import "./BackupRecoveryPage.css";

interface Loaded {
  status: BackupStatus;
  history: BackupRecord[];
  drills: RestoreDrill[];
  archives: ArchiveInfo[];
  notifications: BackupNotification[];
}

type PageState = { kind: "loading" } | { kind: "denied" } | { kind: "error" } | { kind: "loaded"; data: Loaded };

/**
 * ALV-N004's Backup & Recovery admin page. Everyone with ViewBackupStatus sees status, history and
 * failures (so a failed backup cannot go unnoticed); only ManageBackups holders see the actions
 * (recovery key, settings, manual backup, verification, restore wizard). The server enforces both. After the first
 * load, refreshes update in place - they never unmount an open wizard or an on-screen recovery key.
 */
export function BackupRecoveryPage() {
  const { hasPermission } = useAuth();
  const { notify } = useNotifications();
  const canManage = hasPermission("ManageBackups");
  const [state, setState] = useState<PageState>({ kind: "loading" });
  const navigate = useNavigate();
  const location = useLocation();
  // ALV-N027 F6 (row 82): the restore wizard is its own page; coming back, focus goes to the action that opened it once the page has rendered,
  // or to this page's heading (a direct deep link, or the row is gone). The navigation state is then dropped so a refresh does not repeat it.
  const [pendingFocus, setPendingFocus] = useState<BackupPageReturn["focus"] | null>((location.state as BackupPageReturn | null)?.focus ?? null);
  const openRestore = (source: RestoreSource) => navigate(restoreUrl(source), { state: { fromBackupPage: true } satisfies RestoreOpenState });
  const [running, setRunning] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const generation = useRef(0);
  // The permission set can arrive (or change) after the page has loaded. `load` reads it through a ref so its identity - and therefore the
  // blocking initial load, which shows the loading state and unmounts everything - does not depend on it (ALV-N004 R06).
  const canManageRef = useRef(canManage);
  useEffect(() => {
    canManageRef.current = canManage;
  }, [canManage]);

  const load = useCallback(async (initial: boolean) => {
    const mine = ++generation.current;
    if (initial) setState({ kind: "loading" });
    try {
      const [status, history] = await Promise.all([getBackupStatus(), getBackupHistory()]);
      const [drills, archives, notifications] = await Promise.all([
        canManageRef.current ? getRestoreDrills() : Promise.resolve<RestoreDrill[]>([]),
        canManageRef.current ? getArchives().catch(() => [] as ArchiveInfo[]) : Promise.resolve<ArchiveInfo[]>([]),
        getBackupNotifications().catch(() => [] as BackupNotification[]),
      ]);
      if (mine !== generation.current) return; // a newer refresh superseded this one
      setState({ kind: "loaded", data: { status, history, drills, archives, notifications } });
    } catch (err) {
      if (mine !== generation.current) return;
      if (err instanceof ApiError && err.status === 403) setState({ kind: "denied" });
      else setState((prev) => (prev.kind === "loaded" ? prev : { kind: "error" })); // a failed REFRESH keeps what is already on screen
    }
  }, []);

  useEffect(() => {
    load(true);
  }, [load]);

  // When the permission set changes after the first load, fetch what the new permissions allow IN PLACE: the form being edited stays mounted and keeps its edit.
  const permissionsSeen = useRef(canManage);
  useEffect(() => {
    if (permissionsSeen.current === canManage) return;
    permissionsSeen.current = canManage;
    load(false);
  }, [canManage, load]);

  const refresh = useCallback(() => load(false), [load]);

  useEffect(() => {
    if (!pendingFocus || state.kind === "loading") return;
    const opener = pendingFocus.kind === "heading" ? null
      : document.querySelector<HTMLElement>(`[${RESTORE_OPENER_ATTR}="${CSS.escape(openerKey(pendingFocus))}"]`);
    const target = opener ?? document.querySelector<HTMLElement>(".alv-page-header__title");
    if (target && target.tagName === "H1" && !target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target?.focus();
    setPendingFocus(null);
    navigate(".", { replace: true, state: null });
  }, [pendingFocus, state.kind, navigate]);

  // ALV-N026 (F-154): the result of the last action stays on the page until the next one (a toast alone was easy to miss)
  const [lastResult, setLastResult] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  async function backupNow() {
    if (running) return;
    setRunning(true);
    setActionError(null);
    setLastResult(null);
    try {
      await runManualBackup();
      notify("success", "Backup completed.");
      setLastResult("The backup completed.");
    } catch (err) {
      setActionError(describeBackupError(err));
    } finally {
      setRunning(false);
      refresh();
    }
  }

  async function testNotification() {
    if (testing) return;
    setTesting(true);
    setLastResult(null);
    try {
      const result = await sendTestNotification();
      const text = result.delivery === "Delivered" ? "The test notification was delivered." : "The test notification could NOT be delivered - check the notification folder.";
      notify(result.delivery === "Delivered" ? "success" : "danger", text);
      setLastResult(text);
    } catch (err) {
      notify("danger", describeBackupError(err));
      setLastResult(`The test notification failed: ${describeBackupError(err)}`);
    } finally {
      setTesting(false);
    }
    refresh();
  }

  return (
    <>
      <PageHeader
        title="Backup & recovery"
        description="Encrypted full-state backups of the database, documents and encryption keys - with proof they can be restored. Restoring always goes to an isolated copy first."
      />

      {state.kind === "loading" && <LoadingState label="Loading backup status…" />}
      {state.kind === "denied" && <PermissionDenied requiredPermission="ViewBackupStatus" />}
      {state.kind === "error" && <ErrorState title="Could not load backup status" action={<Button onClick={() => load(true)}>Retry</Button>} />}

      {state.kind === "loaded" && (
        <>
          <BackupStatusPanel status={state.data.status} />

          {canManage && (
            <section className="alv-config-panel" aria-label="Backup actions">
              <div className="alv-config-panel__form-actions">
                <Button variant="primary" onClick={backupNow} disabled={running || !state.data.status.settings.recoveryKeyConfigured}>
                  {running ? "Backing up…" : "Run backup now"}
                </Button>
                <Button onClick={testNotification} disabled={testing}>{testing ? "Sending…" : "Send test notification"}</Button>
              </div>
              {actionError && (
                <p className="alv-form-field__error" role="alert">
                  Backup failed: {actionError}
                </p>
              )}
              {lastResult && <p className="alv-config-panel__result" role="status">{lastResult}</p>}
            </section>
          )}

          {canManage && <RecoveryKeyPanel settings={state.data.status.settings} onChanged={refresh} />}
          {canManage && <BackupSettingsForm settings={state.data.status.settings} onSaved={refresh} />}

          {canManage && <ArchivePanel archives={state.data.archives} onRestore={(a) => openRestore({ kind: "archive", ref: a.ref })} />}

          <BackupHistory records={state.data.history} canManage={canManage} onChanged={refresh} onRestore={(r) => openRestore({ kind: "backup", id: r.id })} />
          {canManage && <RestoreDrillList drills={state.data.drills} onChanged={refresh} />}
          <NotificationList notifications={state.data.notifications} />
        </>
      )}
    </>
  );
}
