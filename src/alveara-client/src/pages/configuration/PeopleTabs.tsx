import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConfirmStaffInactivation, UnlinkLoginAction } from "./StaffLoginDialogs";
import { StaffPhotoAction } from "./StaffPhotoAction";
import { LegacyLoginAction, TemporaryPasswordPanel } from "./StaffMemberDialogs";
import type { IssuedLogin } from "./StaffMemberDialogs";
import type { StaffMemberCreated } from "../../services/accountsApi";
import { useAuth } from "../../contexts/AuthContext";
import { useNotifications } from "../../components/Notification";
import { ConfigEntityPanel } from "../../components/ConfigEntityPanel";
import type { ConfigField } from "../../components/ConfigEntityPanel";
import { ApiError, listUsers } from "../../services/authApi";
import { useInSaveGuard, useSaveGuard } from "../../components/SaveGuardContext";
import { addStaffMember, derivedDisplayName, getPracticeOwner, WORKING_ROLES } from "../../services/accountsApi";
import { newStaffProfile, staffDetailsInput, staffProfileFields, staffProfileValues, toCompleteText } from "./staffProfileFields";
import { distinguishStaffNames } from "../../services/staffNameLabels";
import {
  createProvider, listProviders, listStaff, setProviderActive, setStaffActive,
  updateProvider, updateStaff,
} from "../../services/configApi";
import type { ProviderRecord, StaffRecord } from "../../services/configApi";
import { Button } from "../../components/Button";
import { CATALOGUE_FAILED, useSpecialtyCatalogue } from "./specialtyCatalogue";

interface TabProps {
  onDirtyChange: (dirty: boolean) => void;
}

const PERMISSION = "ManagePracticeConfiguration";

/** Stable codes from "Add staff member", in the screen's own words. */
/** ALV-N030-C01 (brief 18.8): shown beside the owner's disabled Inactivate button. */
export const OWNER_PROTECTED = "This person is the Practice Owner. Transfer the Practice Owner designation first.";
/** ALV-N027 (U-053): shown beside the signed-in account's own Disable control; the server refuses a self-disable for every role regardless. */
export const SELF_DISABLE = "You cannot disable your own account.";

/** Also used by the dashboard's Add Practice Owner panel (ALV-N027 S3-02), which calls the same endpoint. */
export const ADD_STAFF_ERRORS: Record<string, string> = {
  unknown_field: "This screen is out of date. Reload the page and try again.",
  username_taken: "That username is already in use.",
  username_required: "Enter a username.",
  role_invalid: "Choose a role.",
  target_is_admin: "Only an administrator can create an administrator login.",
  target_exceeds_actor: "You can only create a login whose permissions you hold yourself.",
  owner_must_be_administrator: "The Practice Owner must sign in with the Administrator role. Choose Administrator as the role.",
  owner_already_designated: "A Practice Owner has already been designated. Nobody was added; untick \"Make this person the Practice Owner\" to add this person as staff.",
  owner_designation_requires_administrator: "Only an Administrator can add the Practice Owner.",
};

/**
 * ALV-N030 (brief section 9, R01 CR-1): staff are added WITH their login ("Add staff member": display name, job title, username, role, and - while no
 * Practice Owner exists - "Make this person the Practice Owner"). The temporary password is shown once. There is no profile-only create and no
 * "link an existing account" picker; a record created before logins were required is labelled "Legacy record without a login" and offers
 * "Create a login for this legacy staff record". Adding needs Manage users as well (it creates a login); the server enforces both.
 */
export function StaffTab({ onDirtyChange }: TabProps) {
  const { hasPermission, state, refresh: refreshIdentity } = useAuth();
  // ALV-N030-C01 (brief 18.8, E4): the owner's profile cannot be inactivated until the designation is transferred; the server refuses regardless
  const [ownerStaffId, setOwnerStaffId] = useState<string | null>(null);
  const { notify } = useNotifications();
  const canManageUsers = hasPermission("ManageUsers");
  const ownerExists = state.kind === "signed-in" && state.practiceOwnerExists === true;
  const [refreshKey, setRefreshKey] = useState(0);
  const guard = useSaveGuard();
  // ALV-N034: in the wizard each new submission gets its own Idempotency-Key, reused only to retry that same submission, so a new submission with
  // the same username and different details reaches the server's username check (a conflict) instead of replaying the first one.
  // Manual configuration keeps the username-derived key.
  const inWizard = useInSaveGuard();
  const submission = useRef<{ values: string; key: string } | null>(null);
  const keyFor = (values: Record<string, string>) => {
    if (!inWizard) return undefined;
    const fingerprint = JSON.stringify(Object.keys(values).sort().map((k) => [k, (values[k] ?? "").trim()]));
    if (submission.current?.values !== fingerprint) submission.current = { values: fingerprint, key: `staff-member:${crypto.randomUUID()}` };
    return submission.current.key;
  };
  useEffect(() => {
    if (!canManageUsers || !ownerExists) return;
    let cancelled = false;
    getPracticeOwner()
      .then((r) => { if (!cancelled) setOwnerStaffId(r.owner?.staffProfileId ?? null); })
      .catch((err) => console.warn("Reading the Practice Owner failed; the server still refuses inactivating the owner", err));
    return () => { cancelled = true; };
  }, [canManageUsers, ownerExists, refreshKey]);

  const loginLabel = useCallback((row: StaffRecord) => (row.userAccountId ? "Has a login" : "Legacy record without a login"), []);

  // ALV-N020 (F-021): inactivating a profile with a login asks first (the login will be disabled); the panel waits for the answer.
  // Inactivation and unlinking also need ManageUsers (review decision 1); the server enforces it, the screen says so first.
  const [pending, setPending] = useState<{ row: StaffRecord; resolve: (ok: boolean) => void } | null>(null);
  const beforeSetActive = useCallback(
    (row: StaffRecord, active: boolean) => {
      if (active) return Promise.resolve(true);
      if (!canManageUsers) {
        notify("warning", "Deactivating a staff member also disables their login, which needs the Manage users permission.");
        return Promise.resolve(false);
      }
      return row.userAccountId ? new Promise<boolean>((resolve) => setPending({ row, resolve })) : Promise.resolve(true);
    },
    [canManageUsers, notify]
  );
  const answer = (ok: boolean) => {
    pending?.resolve(ok);
    setPending(null);
  };

  const fields = useMemo<ConfigField[]>(() => {
    // ALV-N035: the staff profile fields; the private section only for a person who also holds Manage users (the server enforces it)
    const list: ConfigField[] = [
      ...staffProfileFields(canManageUsers),
      { name: "username", label: "Username", type: "text", required: true, maxLength: 256, createOnly: true, hint: "The name this person signs in with." },
      { name: "role", label: "Role", type: "select", required: true, createOnly: true, options: WORKING_ROLES.map((r) => ({ value: r.value, label: r.label })),
        // ALV-N030-C01 (brief 18.8, owner decision 4): the owner box presets and locks the role; the server refuses any other role (E2)
        lockedBy: ownerExists ? undefined : { field: "practiceOwner", value: "Admin",
          hint: "The Practice Owner signs in with the Administrator role so they can configure and run the practice. Their job title and provider profile still describe their clinical work." } },
    ];
    if (!ownerExists) list.push({ name: "practiceOwner", label: "Make this person the Practice Owner", type: "checkbox", createOnly: true,
      hint: "No Practice Owner has been designated yet. Only one person can be the Practice Owner." });
    return list;
  }, [ownerExists, canManageUsers]);

  // ALV-N035 (D-N35-2): same-name staff are told apart in the list by a display-only qualifier; with Manage users the usernames are joined in
  const [labels, setLabels] = useState<Map<string, string>>(new Map());
  const [usernames, setUsernames] = useState<Map<string, string>>(new Map());
  const loadStaff = useCallback(async (includeInactive: boolean) => {
    const [rows, users] = await Promise.all([listStaff(includeInactive), canManageUsers ? listUsers() : Promise.resolve([])]);
    const byAccount = new Map(users.map((u) => [u.id, u.username]));
    const names = new Map(rows.flatMap((r) => (r.userAccountId && byAccount.has(r.userAccountId) ? [[r.id, byAccount.get(r.userAccountId)!] as const] : [])));
    setUsernames(names);
    setLabels(distinguishStaffNames(rows.map((r) => ({ id: r.id, displayName: r.displayName, jobTitle: r.jobTitle, username: names.get(r.id) }))));
    return rows;
  }, [canManageUsers]);

  return (
    <>
    {pending && <ConfirmStaffInactivation row={pending.row} loginLabel={loginLabel(pending.row).toLowerCase()} onAnswer={answer} />}
    <ConfigEntityPanel<StaffRecord>
      noun="staff member"
      nounPlural="staff members"
      permission={PERMISSION}
      onDirtyChange={onDirtyChange}
      refreshKey={refreshKey}
      createDisabledReason={canManageUsers ? undefined : "Adding a staff member also creates their login, which needs the Manage users permission."}
      fields={fields}
      columns={[
        { header: "Name", render: (r) => labels.get(r.id) ?? r.displayName },
        { header: "Job title", render: (r) => r.jobTitle ?? "-" },
        { header: "Profile", render: (r) => {
          const missing = toCompleteText(r);
          return missing ? <span className="alv-status-badge alv-status-badge--review" title={missing}>Profile incomplete<span className="alv-form-field__hint"> {missing}</span></span> : "Complete";
        } },
        { header: "Login account", render: (r) => (usernames.has(r.id) ? `${loginLabel(r)} (${usernames.get(r.id)})` : loginLabel(r)) },
      ]}
      load={loadStaff}
      create={async (v) => {
        let created;
        try {
          // ALV-N034: in the wizard an unknown outcome is reloaded and compared first; a retry of the same submission reuses its own Idempotency-Key (keyFor)
          const key = keyFor(v);
          const profile = newStaffProfile(v);
          created = await guard(() => addStaffMember(profile, v.username.trim(), v.role, v.practiceOwner === "true", key), () => ({
            kind: "create", noun: "staff member", label: v.username.trim(),
            submitted: { firstName: profile.firstName, middleInitial: profile.middleInitial.replace(/\.$/, "").toUpperCase(), lastName: profile.lastName,
              jobTitle: profile.jobTitle, role: v.role, phone: profile.phone },
            reload: staffWithLogins, find: (rows) => rows.find((r) => r.username.toLowerCase() === v.username.trim().toLowerCase()) })) as StaffMemberCreated;
        } catch (err) {
          throw err instanceof ApiError && ADD_STAFF_ERRORS[err.code] ? new ApiError(err.status, err.code, ADD_STAFF_ERRORS[err.code], err.body) : err;
        }
        if (!created.temporaryPassword) {
          notify("warning", "This staff member was already added. If the temporary password was lost, reissue it in Security Administration.");
          return created;
        }
        if (created.practiceOwner) {
          // ALV-N030-C01 (brief 18.4): one server call made the person and the designation together, so there is no partial outcome to report
          notify("success", `${derivedDisplayName(newStaffProfile(v))} is now the Practice Owner.`);
          await refreshIdentity();
        }
        return created;
      }}
      // ALV-N027 S3-11 (A4 D-5, row 52; owner 2026-11-29): the "Add staff member" panel itself turns into the one-time temporary-password step
      afterCreate={(result, v) => {
        const created = result as StaffMemberCreated;
        if (!created?.temporaryPassword) return null;
        const issued: IssuedLogin = { displayName: derivedDisplayName(newStaffProfile(v)), username: created.username, temporaryPassword: created.temporaryPassword, expiresAtUtc: created.temporaryPasswordExpiresAtUtc };
        return { title: "Temporary password", render: (done) => <TemporaryPasswordPanel issued={issued} onDismiss={done} /> };
      }}
      update={(row, v) => updateStaff(row.id, staffDetailsInput(v, staffProfileValues(row), canManageUsers), row.rowVersion)}
      activeToggleDisabledReason={(row) => (canManageUsers && ownerExists && row.isActive && row.id === ownerStaffId ? OWNER_PROTECTED : undefined)}
      setActive={(row, active) => setStaffActive(row.id, active, row.rowVersion)}
      toValues={staffProfileValues}
      searchText={(r) => `${r.displayName} ${usernames.get(r.id) ?? ""}`}
      beforeSetActive={beforeSetActive}
      rowActions={(row, reload) => (
        <>
          {row.isActive && <StaffPhotoAction row={row} onDone={reload} />}{/* ALV-N035: the photo follows Manage practice configuration (D-N35-9) */}
          {canManageUsers && <UnlinkLoginAction row={row} onDone={reload} />}
          {canManageUsers && <LegacyLoginAction row={row} onDone={() => setRefreshKey((k) => k + 1)} />}
        </>
      )}
    />
    </>
  );
}

/** Provider profiles: a clinical profile that belongs to exactly one active staff member. */
export function ProvidersTab({ onDirtyChange }: TabProps) {
  const guard = useSaveGuard();
  const [staff, setStaff] = useState<StaffRecord[]>([]);
  const [providers, setProviders] = useState<ProviderRecord[]>([]);
  const [optionsKey, setOptionsKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listStaff(false), listProviders(true)])
      .then(([s, p]) => {
        if (cancelled) return;
        setStaff(s);
        setProviders(p);
      })
      .catch(() => undefined); // the panel surfaces its own load errors
    return () => {
      cancelled = true;
    };
  }, [optionsKey]);

  // Only active staff without a provider profile yet can become one.
  const options = useMemo(() => {
    const taken = new Set(providers.map((p) => p.staffProfileId));
    // ALV-N035 (D-N35-2): the value is always the staff id; two people with the same name get different labels
    const labels = distinguishStaffNames(staff.map((s) => ({ id: s.id, displayName: s.displayName, jobTitle: s.jobTitle })));
    return staff.filter((s) => !taken.has(s.id)).map((s) => ({ value: s.id, label: labels.get(s.id) ?? s.displayName }));
  }, [staff, providers]);

  // ALV-N027 slice 6 Part B (Addendum 05 section 6): the specialty is chosen from the server's catalogue, read afresh on each opening of the form
  const { state: catalogueState, start: startCatalogue, stop: stopCatalogue } = useSpecialtyCatalogue();
  const onFormOpenChange = useCallback((open: boolean) => (open ? startCatalogue() : stopCatalogue()), [startCatalogue, stopCatalogue]);
  const ready = catalogueState.kind === "ready" ? catalogueState.entries : null;
  const requiresText = (code: string | undefined) => !!ready?.find((e) => e.code === code)?.requiresText;

  const providerFields: ConfigField[] = [
    { name: "staffProfileId", label: "Staff member", type: "select", required: true, createOnly: true, options },
  ];
  // Failed: the select is not shown as an empty list (the alert below replaces it)
  if (catalogueState.kind !== "failed") {
    providerFields.push(
      { name: "specialtyCode", label: "Specialty", type: "select", required: true,
        options: ready?.map((e) => ({ value: e.code, label: e.label })) ?? [],
        disabled: !ready, placeholder: ready ? undefined : "Loading specialties…" },
      { name: "specialtyCustomText", label: "Custom specialty", type: "text", required: true, minLength: 2, maxLength: 100,
        visibleWhen: (v) => requiresText(v.specialtyCode) },
    );
  }
  const customTextFor = (v: Record<string, string>) => (requiresText(v.specialtyCode) ? v.specialtyCustomText : null);
  // ALV-N035 (D-N35-2): providers of same-name staff are told apart by the staff id (display-only)
  const [providerLabels, setProviderLabels] = useState<Map<string, string>>(new Map());
  const loadProviders = useCallback(async (includeInactive: boolean) => {
    const rows = await listProviders(includeInactive);
    setProviderLabels(distinguishStaffNames(rows.map((r) => ({ id: r.id, displayName: r.displayName }))));
    return rows;
  }, []);

  return (
    <ConfigEntityPanel<ProviderRecord>
      noun="provider"
      nounPlural="providers"
      permission={PERMISSION}
      onDirtyChange={onDirtyChange}
      createDisabledReason={options.length === 0 ? "Every active staff member already has a provider profile. Add a staff profile first." : undefined}
      fields={providerFields}
      onFormOpenChange={onFormOpenChange}
      submitDisabled={!ready}
      formNotice={catalogueState.kind === "failed" && (
        <div className="alv-form-field" role="alert">
          <p className="alv-form-field__error">{CATALOGUE_FAILED}</p>
          <Button type="button" onClick={startCatalogue}>Try again</Button>
        </div>
      )}
      columns={[
        { header: "Provider", render: (r) => (
          <>
            {providerLabels.get(r.id) ?? r.displayName ?? "-"}
            {r.needsReview && (
              <>
                {" "}<span className="alv-status-badge alv-status-badge--review">Needs review</span>
                <span className="alv-form-field__hint">{NEEDS_REVIEW}</span>
              </>
            )}
          </>
        ) },
        { header: "Specialty", render: (r) => r.specialty },
      ]}
      load={loadProviders}
      create={async (v) => {
        const submitted = { staffProfileId: v.staffProfileId, specialtyCode: v.specialtyCode, specialtyCustomText: customTextFor(v) };
        const created = await guard(() => createProvider(v.staffProfileId, v.specialtyCode, customTextFor(v)), () => ({ kind: "create", noun: "provider",
          label: options.find((o) => o.value === v.staffProfileId)?.label ?? "this staff member", submitted,
          reload: () => listProviders(true), find: (rows) => rows.find((r) => r.staffProfileId === v.staffProfileId) }));
        setOptionsKey((k) => k + 1);
        return created;
      }}
      update={(row, v) => guard(() => updateProvider(row.id, v.specialtyCode, customTextFor(v), row.rowVersion), () => ({ kind: "update", noun: "provider",
        label: row.displayName ?? row.specialty, submitted: { specialtyCode: v.specialtyCode, specialtyCustomText: customTextFor(v) },
        reload: () => listProviders(true), find: (rows) => rows.find((r) => r.id === row.id) }))}
      setActive={(row, active) => setProviderActive(row.id, active, row.rowVersion)}
      // A provider that needs review can be deactivated, but not edited or reactivated (the server refuses both with 409 provider_needs_review)
      canEdit={(r) => !r.needsReview}
      canToggleActive={(r) => !r.needsReview || r.isActive}
      toValues={(r) => ({ staffProfileId: r.staffProfileId, specialtyCode: r.specialtyCode, specialtyCustomText: r.specialtyCustomText ?? "" })}
      searchText={(r) => r.displayName ?? r.specialty}
    />
  );
}

/** Addendum 05 section 5: the eligibility sentence shown with the "Needs review" badge. */
export const NEEDS_REVIEW = "This provider needs review: only a dentist or hygienist can be a provider. Change the staff member's account role to Dentist or Hygienist first.";

/** ALV-N034: staff joined to their logins, so the wizard's save check can find a person by the username it sent. ALV-N035: compared on the new fields. */
async function staffWithLogins() {
  const [staff, users] = await Promise.all([listStaff(true), listUsers()]);
  return staff.flatMap((s) => {
    const u = users.find((x) => x.id === s.userAccountId);
    return u ? [{ firstName: s.firstName ?? "", middleInitial: (s.middleInitial ?? "").trim(), lastName: s.lastName ?? "", jobTitle: s.jobTitle ?? "",
      username: u.username, role: u.role, phone: s.private?.phone ?? "" }] : [];
  });
}
