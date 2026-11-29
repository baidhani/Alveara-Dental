/**
 * ALV-N025 (F-042) introduced ConfirmInline, the app's own confirmation drawn in the page. ALV-N027 S3-11 (Amendment A4 R03 §2.3, F1): it is now the
 * shared modal ConfirmDialog, with the same props and the same safe default (Cancel focused, Escape cancels). This alias stays until the last caller is
 * moved to ConfirmDialog by name.
 */
export { ConfirmDialog as ConfirmInline } from "./surface/ConfirmDialog";
