import { useId, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../components/Button";
import { SidePanel } from "../../components/surface/SidePanel";
import { SurfaceFooter } from "../../components/surface/SurfaceFooter";
import { requestCloseActive } from "../../components/surface/useSurface";
import { caseErrorMessage, CONTACT_MAX, createParty, isStaleCaseChange, PARTY_NAME_MAX, updateParty } from "../../services/externalCasesApi";
import type { ExternalParty, PartyKind } from "../../services/externalCasesApi";
import { partyKindLabel } from "./externalCaseFormat";

export type PartyPanelMode = { kind: "add" } | { kind: "edit"; party: ExternalParty };

interface Props {
  mode: PartyPanelMode;
  onClose: () => void;
  /** The save succeeded: the message for the status line and the saved party's id (for the "Just saved" label). */
  onSaved: (message: string, id: string | null) => void;
  /** Someone else changed the list meanwhile: close and reload. */
  onReload: () => void;
}

/**
 * ALV-N027 S3-11 (Amendment A4 R03, F1, rows 62a/62b): the outside-party side panel. The fields, the checks, the calls and the payloads are the ones the
 * page used before (P-1, P-2): add sends kind, name and contact; edit sends name and contact with the row version the list showed (P-4). The kind is not
 * editable, as before. Errors stay in the panel with the input kept.
 */
export function PartyPanel({ mode, onClose, onSaved, onReload }: Props) {
  const editing = mode.kind === "edit" ? mode.party : null;
  const formId = useId();
  const [kind, setKind] = useState<PartyKind>("LabVendor");
  const [name, setName] = useState(editing?.name ?? "");
  const [contact, setContact] = useState(editing?.contactDetails ?? "");
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);

  const dirty = editing
    ? name !== editing.name || contact !== (editing.contactDetails ?? "")
    : name !== "" || contact !== "" || kind !== "LabVendor";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const n = name.trim(); const c = contact.trim();
    if (editing) {
      if (n === "" || n.length > PARTY_NAME_MAX || c.length > CONTACT_MAX) { setError("Check the name and the contact details."); return; }
    } else {
      if (n === "" || n.length > PARTY_NAME_MAX) { setError(`Write the name (up to ${PARTY_NAME_MAX} characters).`); return; }
      if (c.length > CONTACT_MAX) { setError(`Keep the contact details to ${CONTACT_MAX} characters.`); return; }
    }
    setBusy(true); setError(null);
    try {
      if (editing) {
        await updateParty(editing.id, n, c === "" ? null : c, editing.rowVersion);
        onSaved(`Saved: ${n}.`, editing.id);
      } else {
        const created = await createParty(kind, n, c === "" ? null : c);
        onSaved(`Added: ${n}.`, created?.id ?? null);
      }
    } catch (err) {
      setError(caseErrorMessage(err)); setStale(isStaleCaseChange(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SidePanel open title={editing ? `Edit ${editing.name}` : "Add outside party"} dirty={dirty} busy={busy} onClose={onClose} returnFocusTo="alv-parties-title"
      footer={<SurfaceFooter primaryLabel={editing ? "Save" : "Add the party"} onCancel={() => requestCloseActive(onClose)} form={formId} busy={busy} />}>
      <form id={formId} className="alv-fu-form" onSubmit={submit} aria-label={editing ? `Edit ${editing.name}` : "Add an outside party"} noValidate>
        <div className="alv-form-field">
          <label htmlFor="alv-party-kind" className="alv-form-field__label">Kind</label>
          {editing
            ? <p id="alv-party-kind">{partyKindLabel(editing.kind)}</p>
            : <select id="alv-party-kind" value={kind} onChange={(e) => setKind(e.target.value as PartyKind)}><option value="LabVendor">Lab vendor</option><option value="ReferralProvider">Referral provider</option></select>}
        </div>
        <div className="alv-form-field">
          <label htmlFor="alv-party-name" className="alv-form-field__label">Name *</label>
          <input id="alv-party-name" className="alv-form-field__input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </div>
        <div className="alv-form-field">
          <label htmlFor="alv-party-contact" className="alv-form-field__label">Contact details (optional)</label>
          <input id="alv-party-contact" className="alv-form-field__input" value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="off" />
        </div>
        {error && <p role="alert" className="alv-fu-error">{error}</p>}
        {stale && <Button type="button" onClick={onReload}>Reload the list</Button>}
      </form>
    </SidePanel>
  );
}
