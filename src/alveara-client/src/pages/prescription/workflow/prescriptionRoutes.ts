/** ALV-N042: the prescriptions URLs of one patient, and the history state passed between the list and the composer. */
export function composerUrls(patientId: string) {
  const list = `/patients/${patientId}/prescriptions`;
  return { list, new: `${list}/new`, draft: (draftId: string) => `${list}/drafts/${draftId}` };
}

/** Set when the list opened the composer (a push), so Close can be a guarded Back; absent on a direct visit. `notice` carries the amendment message. */
export interface ComposerEntryState { fromList?: boolean; notice?: string }

/** Set when the composer returns to the list after finalizing or discarding: the message to announce and the record to focus. */
export interface ListReturnState { status: string; finalizedId?: string }

/** What the ownership check decided about a draft link before anything of the draft is drawn. */
export type DraftLinkRefusal = "wrong-patient" | "not-found" | "closed" | "failed";

export const REFUSAL_TEXT: Record<DraftLinkRefusal, string> = {
  "wrong-patient": "This draft does not belong to this patient.",
  "not-found": "This draft was not found.",
  closed: "This draft is no longer open.",
  failed: "This draft could not be loaded. Check your connection and try again.",
};
