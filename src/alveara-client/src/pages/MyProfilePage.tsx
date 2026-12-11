import { useEffect, useState } from "react";
import { ApiError } from "../services/authApi";
import { getMyStaffProfile } from "../services/configApi";
import type { StaffRecord } from "../services/configApi";
import { formatDateOnly as formatDate } from "../components/dateOnly";
import { useDateFormat } from "../time/dateFormat";
import { toCompleteText } from "./configuration/staffProfileFields";

type State = { kind: "loading" } | { kind: "none" } | { kind: "failed" } | { kind: "loaded"; profile: StaffRecord; photoUrl: string | null };

/**
 * ALV-N035 (brief section 5, D-N35-7): "My profile" - the signed-in person's own staff profile, read-only. Changes are made by someone with Manage
 * practice configuration (and Manage users for the private fields). A sign-in with no staff profile (a Deployment Administrator) is told so.
 */
export function MyProfilePage() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    (async () => {
      try {
        const profile = await getMyStaffProfile();
        if (profile.hasPhoto) {
          const r = await fetch("/api/me/staff-profile/photo", { credentials: "same-origin" });
          if (r.ok) url = URL.createObjectURL(await r.blob());
          else console.warn("My profile: the photo could not be loaded", r.status);
        }
        if (!cancelled) setState({ kind: "loaded", profile, photoUrl: url });
      } catch (err) {
        if (!cancelled) setState(err instanceof ApiError && err.code === "no_staff_profile" ? { kind: "none" } : { kind: "failed" });
      }
    })();
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, []);

  return (
    <section className="alv-page" aria-labelledby="my-profile-title">
      <h1 id="my-profile-title">My profile</h1>
      {state.kind === "loading" && <p>Loading…</p>}
      {state.kind === "none" && <p>This sign-in has no staff profile.</p>}
      {state.kind === "failed" && <p role="alert">Your profile could not be loaded. Please try again.</p>}
      {state.kind === "loaded" && <ProfileDetails profile={state.profile} photoUrl={state.photoUrl} />}
    </section>
  );
}

function ProfileDetails({ profile, photoUrl }: { profile: StaffRecord; photoUrl: string | null }) {
  useDateFormat();   // re-render when the practice date format changes (ALV-N027 slice 8 guard)
  const p = profile.private;
  const todo = toCompleteText(profile);
  const contact = [p?.emergencyContactName, p?.emergencyContactRelationship ? `(${p.emergencyContactRelationship})` : null, p?.emergencyContactPhone]
    .filter(Boolean).join(" ");
  const rows: [string, string][] = [
    ["Name", profile.displayName],
    ["First name", profile.firstName || "-"],
    ["Middle initial", profile.middleInitial || "-"],
    ["Last name", profile.lastName || "-"],
    ["Job title", profile.jobTitle || "-"],
    ["Phone", p?.phone || "-"],
    ["Email", p?.email || "-"],
    ["Date of birth", p?.dateOfBirth ? formatDate(p.dateOfBirth) : "-"],
    ["Emergency contact", contact || "-"],
  ];
  return (
    <>
      {photoUrl ? <img src={photoUrl} alt={`Photo of ${profile.displayName}`} className="alv-staff-photo" width={160} /> : <p>No photo.</p>}
      {todo && <p className="alv-status-badge alv-status-badge--review">{todo}. Ask your practice administrator to complete it.</p>}
      <dl className="alv-details-list">
        {rows.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      <p className="alv-form-field__hint">Your profile is read-only here. Your practice administrator makes changes.</p>
    </>
  );
}
