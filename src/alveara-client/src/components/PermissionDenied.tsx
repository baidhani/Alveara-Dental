import { ErrorState } from "./StatePatterns";

/**
 * ALV-001-C01's "clear permission-denied presentation" requirement. Deliberately distinct wording
 * from a generic error state — the caller is authenticated and the request worked, they simply
 * lack the specific permission, which is a different situation from "something went wrong" and
 * should never be presented as if the page itself failed.
 */
/** ALV-N027 (O-G1a): a permission in words for a message - "ViewAuditLog" becomes "View audit log". No user-facing message names a permission code. */
export function permissionInWords(code: string): string {
  const words = code.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").split(" ");
  return words.map((w, i) => (i === 0 ? w : /^[A-Z]{2,}$/.test(w) ? w : w.toLowerCase())).join(" ");
}

export function PermissionDenied({ requiredPermission }: { requiredPermission?: string }) {
  return (
    <ErrorState
      title="You don't have permission to view this"
      description={
        requiredPermission
          ? `This requires the "${permissionInWords(requiredPermission)}" permission, which your role does not currently hold. Contact an administrator if you believe this is incorrect.`
          : "Your role does not hold the permission this page requires. Contact an administrator if you believe this is incorrect."
      }
    />
  );
}
