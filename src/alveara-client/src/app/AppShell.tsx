import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { BackupAlertBanner } from "./BackupAlertBanner";
import { useEffect, useRef, useState } from "react";
import { usePersistedTheme } from "./useAppTheme";
import { useServerConnection } from "../contexts/connectionStatusContext";
import { MENU_GROUPS, moduleRegistry } from "./moduleRegistry";
import type { MenuGroupId, ModuleDefinition } from "./moduleRegistry";
import { closedExcept, currentGroup, isGroupOpen } from "./menuGroups";
import { useAuth } from "../contexts/AuthContext";
import { useUnsavedChangesRegistry } from "../contexts/unsavedChangesStore";
import { confirmDiscard } from "../hooks/useUnsavedChangesWarning";
import { PatientContextProvider } from "../contexts/PatientContext";
import { PatientRequirementsProvider } from "../contexts/PatientRequirementsContext";
import { PatientHeader } from "./PatientHeader";
import { showsPatientBar } from "./patientBarRoutes";
import { NotificationBell } from "../components/NotificationBell";
import "./AppShell.css";

/**
 * The application shell: responsive frame, module-registry-driven navigation (ALV-N009: filtered
 * by the signed-in caller's real permissions), account identity/sign-out menu, session-expiry
 * notice, and the shared patient-context header. This component only ever renders behind
 * RequireAuth (see App.tsx), so `state.kind === "signed-in"` here except for the instant before
 * that guard has resolved - hooks below tolerate that instant by falling back to empty/hidden.
 */
export function AppShell() {
  const { theme, setTheme } = usePersistedTheme();
  const { state, hasPermission, logout, sessionExpiringSoon, connectionLost, identityEpoch, practiceZoneChangedTo, dismissPracticeZoneChange } = useAuth();
  const server = useServerConnection();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const unsaved = useUnsavedChangesRegistry();
  // ALV-N027 (F-161): at narrow widths (phones, 200 % zoom) the menu, bell, account and theme controls fold behind one Menu button, so the page starts
  // near the top. Wide screens ignore this state (the stylesheet always shows the sidebar there). Any navigation closes it.
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [pathname]);

  // ALV-N020 (F-037): another person is now signed in in this browser (found by revalidation, e.g. a sign-in in another tab): never stay on the previous
  // person's page. The patient in context clears itself on the same signal (PatientContextProvider).
  const seenEpoch = useRef(identityEpoch);
  useEffect(() => {
    if (seenEpoch.current === identityEpoch) return;
    seenEpoch.current = identityEpoch;
    if (state.kind === "signed-in") navigate("/", { replace: true });
  }, [identityEpoch, state.kind, navigate]);

  const isAdmin = state.kind === "signed-in" && state.role === "Admin";
  const visibleModules = moduleRegistry.filter((mod) => (!mod.requiredPermission || hasPermission(mod.requiredPermission)) && (!mod.anyPermission || mod.anyPermission.some((p) => hasPermission(p)))
    && (!mod.requiredRole || (state.kind === "signed-in" && state.role === mod.requiredRole)));

  // ALV-N027 (D-05): the grouped menu. ALV-N039 review addendum R02 (temporary state): nothing is read from or saved to storage. Each navigation or
  // reload starts with every group closed except the destination's own; manual and bulk toggles last only while the person stays on this page.
  const current = currentGroup(visibleModules, pathname);
  const standalone = visibleModules.filter((m) => !m.group);
  const groups = MENU_GROUPS.map((g) => ({ ...g, entries: visibleModules.filter((m) => m.group === g.id) })).filter((g) => g.entries.length > 0);
  const menuKey = `${pathname}|${current ?? ""}`;
  const [menuState, setMenuState] = useState(() => ({ key: menuKey, collapsed: closedExcept(current) }));
  let collapsed = menuState.collapsed;
  if (menuState.key !== menuKey) {
    // a new destination: reset during render (React's "adjust state on a prop change" pattern), so the first paint is already right
    collapsed = closedExcept(current);
    setMenuState({ key: menuKey, collapsed });
  }
  function applyCollapsed(next: Set<MenuGroupId>) {
    setMenuState({ key: menuKey, collapsed: next });
  }
  function toggleGroup(id: MenuGroupId) {
    const next = new Set(collapsed);
    if (next.has(id)) next.delete(id); else next.add(id);
    applyCollapsed(next);
  }
  // ALV-N039 (U-102): one toggle for every visible group. Any group open: it collapses them all; all closed: it expands them all.
  const anyGroupOpen = groups.some((g) => isGroupOpen(g.id, collapsed));
  function toggleAllGroups() {
    const next = new Set(collapsed);
    for (const g of groups) if (anyGroupOpen) next.add(g.id); else next.delete(g.id);
    applyCollapsed(next);
  }
  const toggleAllLabel = anyGroupOpen ? "Collapse all groups" : "Expand all groups";
  const renderLink = (mod: ModuleDefinition) =>
    mod.activeWhen ? (
      // An entry with its own notion of "current" (e.g. Patients, which must not light up on /patients/register) is a plain
      // link whose aria-current follows that rule; NavLink would always treat a path prefix as current.
      <Link key={mod.id} to={mod.path} aria-current={mod.activeWhen(pathname) ? "page" : undefined}
        className={`alv-shell__nav-link${mod.activeWhen(pathname) ? " alv-shell__nav-link--active" : ""}`}>
        {mod.label}
      </Link>
    ) : (
      <NavLink key={mod.id} to={mod.path} end={mod.path === "/"} className={({ isActive }) => `alv-shell__nav-link${isActive ? " alv-shell__nav-link--active" : ""}`}>
        {mod.label}
      </NavLink>
    );

  async function handleSignOut() {
    // Signing out discards any open draft, so it asks first like every other voluntary exit.
    if (!confirmDiscard(unsaved?.anyDirty ?? false)) return;
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <PatientRequirementsProvider>
    <PatientContextProvider>
    <div className="alv-shell">
      <a href="#alv-main-content" className="skip-link">
        Skip to main content
      </a>

      <aside className={`alv-shell__sidebar${menuOpen ? " alv-shell__sidebar--open" : ""}`}>
        <div className="alv-shell__brand">
          <div className="alv-shell__brand-mark">DK</div>
          <div className="alv-shell__brand-text">
            DentalKeep
            <small>Application</small>
          </div>
          <button type="button" className="alv-shell__menu-toggle" aria-expanded={menuOpen} aria-controls="alv-shell-menu" onClick={() => setMenuOpen((o) => !o)}>
            {menuOpen ? "Close menu" : "Menu"}
          </button>
        </div>

        <div id="alv-shell-menu" className="alv-shell__menu">

        <nav className="alv-shell__nav" aria-label="Primary navigation">
          {/* ALV-N039 addendum R02: Dashboard on the left and the icon-only expand/collapse-all toggle on the right of the same row; two separate controls */}
          {standalone.map((mod) => mod.id === "dashboard" && groups.length > 0 ? (
            <div key={mod.id} className="alv-shell__nav-row">
              {renderLink(mod)}
              <button type="button" className="alv-shell__nav-toggle-all" aria-label={toggleAllLabel} title={toggleAllLabel} onClick={toggleAllGroups}>
                <span aria-hidden="true">{anyGroupOpen ? "⊟" : "⊞"}</span>
              </button>
            </div>
          ) : renderLink(mod))}
          {/* ALV-N027 (D-05): the frozen groups; each heading is a button that collapses its group (for this page only, addendum R02) */}
          {groups.map((g) => {
            const open = isGroupOpen(g.id, collapsed);
            const holdsCurrentClosed = g.id === current && !open;
            return (
              <div key={g.id} className={`alv-shell__nav-group${open ? " alv-shell__nav-group--open" : ""}`}>
                <button type="button" className="alv-shell__nav-group-toggle" aria-expanded={open} aria-controls={`alv-nav-group-${g.id}`} onClick={() => toggleGroup(g.id)}
                  aria-describedby={holdsCurrentClosed ? `alv-nav-group-${g.id}-current` : undefined}>
                  <span className="alv-shell__nav-group-arrow" aria-hidden="true">{open ? "▾" : "▸"}</span>
                  <span className="alv-shell__nav-group-label">{g.label}</span>
                  {/* ALV-N039 addendum R02: a closed group holding the current page shows a location marker at the trailing edge (shape, not colour) and is
                      described as "Contains current page". The fixed-width slot is always reserved, so the marker can never make a heading wrap. */}
                  <span className="alv-shell__nav-group-marker">
                    {holdsCurrentClosed && (
                      <svg className="alv-shell__nav-group-marker-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
                        <title>Contains current page</title>
                        <path d="M8 1a5 5 0 0 0-5 5c0 3.6 5 9 5 9s5-5.4 5-9a5 5 0 0 0-5-5zm0 7a2 2 0 1 1 0-4 2 2 0 0 1 0 4z" fill="currentColor" />
                      </svg>
                    )}
                  </span>
                </button>
                {holdsCurrentClosed && <span id={`alv-nav-group-${g.id}-current`} className="visually-hidden">Contains current page</span>}
                <div id={`alv-nav-group-${g.id}`} className="alv-shell__nav-group-items" hidden={!open}>
                  {g.entries.map(renderLink)}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="alv-shell__sidebar-footer">
          <NotificationBell />
          {state.kind === "signed-in" && (
            <div className="alv-shell__account" aria-label="Account">
              <div className="alv-shell__account-identity">
                <span className="alv-shell__account-username">{state.username}</span>
                <span className="alv-shell__account-role">{state.role}</span>
                <Link to="/my-profile" className="alv-shell__account-profile">My profile</Link>
              </div>
              <button type="button" className="alv-shell__sign-out" onClick={handleSignOut}>
                Sign out
              </button>
            </div>
          )}
          <button
            type="button"
            className="alv-shell__theme-toggle"
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            aria-pressed={theme === "dark"}
          >
            {theme === "light" ? "☀ Light" : "🌙 Dark"}
          </button>
        </div>
        </div>
      </aside>

      <div className="alv-shell__main-wrap">
        {/* ALV-N020 (F-155): the session check is failing with a server error while the server itself answers (the outage banner covers "cannot be
            reached" with its unchanged wording, PD-01). The screen and unsaved work stay; the check is retried. */}
        {connectionLost && server !== "disconnected" && (
          <div className="alv-shell__session-warning" role="status">
            The server is not answering normally. Your screen and unsaved work are kept, and the connection is being retried.
          </div>
        )}
        {sessionExpiringSoon && (
          <div className="alv-shell__session-warning" role="alert">
            Your session will expire soon. Save your work and sign in again to continue.
          </div>
        )}
        {/* ALV-N021 A3 (briefing 4.1-4): without a usable practice zone no time is shown at all - never one in the browser's zone. */}
        {state.kind === "signed-in" && state.practiceTimeZoneId === null && (
          <div className="alv-shell__session-warning" role="alert">
            Times cannot be shown: the practice time zone is not available.
          </div>
        )}
        {/* ALV-N021 A3 (briefing 4.1-5): a newer session answer carried a different zone (a reconnect after a redeployment); the times were re-rendered. */}
        {practiceZoneChangedTo !== null && (
          <div className="alv-shell__session-warning" role="status">
            Your session was refreshed; times are shown in {practiceZoneChangedTo}.{" "}
            <button type="button" className="alv-shell__link-button" onClick={dismissPracticeZoneChange}>Dismiss</button>
          </div>
        )}

        {/* ALV-N026 (PD-25): the administrators' banner for unacknowledged backup and restore failures */}
        {isAdmin && <BackupAlertBanner />}

        {/* ALV-003-C01: the shared patient identity header (the placeholder this region held until patients existed). */}
        {showsPatientBar(pathname) && <PatientHeader />}

        <main id="alv-main-content" className="alv-shell__content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
    </PatientContextProvider>
    </PatientRequirementsProvider>
  );
}
