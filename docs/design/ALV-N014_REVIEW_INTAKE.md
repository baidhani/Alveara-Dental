# ALV-N014 review intake

ALV-N014 is the Security and Privacy Engineering Readiness story. This file collects questions that need its review. Items are recorded here and wait for that story. Recording an item here changes no approved policy.

## N014-I1: patient-access and legal-hold needs versus message-content exclusion

- **Recorded:** 2026-12-12, ALV-N028 preflight G5 (session CC-20261123-q4vn), by owner order.
- **Background:** data packages leave out message subjects, bodies, the content hash and the sender's replay key (commit 7a00f04). The rule comes from D12 in `NOTIFICATION_CENTER_AND_MESSAGING_PROPOSAL.md`: no bulk access and no content export. The owner accepted the exclusion and the documentation correction in `docs/PATIENT_PORTABILITY.md`. The OD-10 permission requirements for the messages domain are unchanged, so `ViewMessageAuditContent` is still required.
- **Open questions for ALV-N014:**
  1. **Patient access request.** Does a patient's right of access to their record cover internal staff messages that are linked to the patient? If so, which messages, and through which route? The route would be a reviewed one-message-at-a-time disclosure, not the bulk package.
  2. **Legal hold.** Must message content be kept and producible under a legal hold or litigation request? If so, who may produce it, how is the production audited, and how does a hold interact with the existing retention rules?
  3. **Permission.** Should the package's messages domain keep requiring the break-glass permission now that it carries only metadata? This was raised in G5. The owner kept it for now.
- **Constraints until reviewed:** the approved break-glass policy (one message at a time, audited) and the retention policies stay exactly as they are. No content export path may be added before ALV-N014 decides.
- **Evidence:** `docs/design/evidence/ALV-N028/g5/G5_MESSAGE_CONTENT_EVIDENCE.md`.
