import { useEffect, useState } from "react";
import { Button } from "../../components/Button";
import { ModalDialog } from "../../components/surface/ModalDialog";
import { useNotifications } from "../../components/Notification";
import { ApiError } from "../../services/authApi";
import type { StaffRecord } from "../../services/configApi";
import { removeStaffPhoto, replaceStaffPhoto, staffPhotoUrl } from "../../services/staffPhotoApi";

const PHOTO_ERRORS: Record<string, string> = {
  photo_too_large: "The image can be at most 5 MB.",
  photo_type_not_allowed: "Choose a PNG or JPEG image.",
  photo_dimensions: "Each side of the image must be between 64 and 4,096 pixels.",
  photo_unreadable: "The image could not be read. Choose another file.",
  photo_file_required: "Choose an image file.",
};

/** The message for a failed photo change. The current photo is untouched by any failure (brief section 6.1), so the screen says so. */
export function photoErrorText(err: unknown): string {
  if (err instanceof ApiError && PHOTO_ERRORS[err.code]) return `${PHOTO_ERRORS[err.code]} The current photo was kept.`;
  if (err instanceof ApiError && err.status === 409) return "Someone else changed this profile. Close, reload and try again. The current photo was kept.";
  return "The photo could not be changed. The current photo was kept. Please try again.";
}

/**
 * ALV-N035 (brief sections 6 and 6.1): a staff row's "Photo" action. It shows the current photo (fetched with the session, never cached), lets the
 * person upload a replacement or remove it, and reloads the list after a change. A refused or failed upload shows the reason and leaves the
 * current photo shown, because the server leaves it unchanged.
 */
export function StaffPhotoAction({ row, onDone }: { row: StaffRecord; onDone: () => Promise<void> }) {
  const { notify } = useNotifications();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !row.hasPhoto) { setPreview(null); return; }
    let url: string | null = null;
    let cancelled = false;
    void (async () => {
      const res = await fetch(staffPhotoUrl(row.id), { credentials: "same-origin" });
      if (!res.ok) { console.warn("Staff photo: the current photo could not be loaded", res.status); return; }
      url = URL.createObjectURL(await res.blob());
      if (!cancelled) setPreview(url);
    })().catch((err: unknown) => console.warn("Staff photo: the current photo could not be loaded", err));
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [open, row.id, row.hasPhoto, row.photoSha256]);

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      notify("success", done);
      setOpen(false);
      setFile(null);
      await onDone();
    } catch (err) {
      setError(photoErrorText(err));
    } finally {
      setBusy(false);
    }
  }

  const close = () => { setOpen(false); setFile(null); setError(null); };
  const label = `Photo of ${row.displayName}`;
  return (
    <>
      <Button onClick={() => { setError(null); setOpen(true); }} aria-label={`Change photo of ${row.displayName}`}>Photo</Button>
      <ModalDialog open={open} title={label} busy={busy} onClose={close}>
        {open && (
          <div role="group" aria-label={label}>
            {preview ? <img src={preview} alt={label} className="alv-staff-photo" width={160} /> : <p>{row.hasPhoto ? "Loading the photo…" : "No photo."}</p>}
            <label>
              New photo (PNG or JPEG, at most 5 MB)
              <input type="file" accept="image/png,image/jpeg" disabled={busy} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
            {error && <p role="alert">{error}</p>}
            <Button onClick={close} disabled={busy}>Close</Button>
            {row.hasPhoto && (
              <Button onClick={() => void run(() => removeStaffPhoto(row.id, row.rowVersion), `Removed the photo of ${row.displayName}.`)} disabled={busy}>Remove photo</Button>
            )}
            <Button variant="primary" disabled={busy || !file}
              onClick={() => file && void run(() => replaceStaffPhoto(row.id, file, row.rowVersion), `Saved the photo of ${row.displayName}.`)}>
              Upload photo
            </Button>
          </div>
        )}
      </ModalDialog>
    </>
  );
}
