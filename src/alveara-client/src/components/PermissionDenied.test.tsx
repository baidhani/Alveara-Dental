import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { PermissionDenied, permissionInWords } from "./PermissionDenied";

describe("ALV-N027 (O-G1a): no user-facing message names a permission code", () => {
  it.each([["ViewAuditLog", "View audit log"], ["ManageUsers", "Manage users"], ["ViewPermissionMatrix", "View permission matrix"], ["ExportPatientReadableRecord", "Export patient readable record"]])(
    "%s reads as %s", (code, words) => expect(permissionInWords(code)).toBe(words));

  it("the denied page says the permission in words, never its code", () => {
    render(<PermissionDenied requiredPermission="ViewAuditLog" />);
    expect(screen.getByText(/"View audit log" permission/)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("ViewAuditLog");
  });
});
