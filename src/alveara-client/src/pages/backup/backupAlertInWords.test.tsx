import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { backupAlertInWords } from "./backupMessages";
import { NotificationList } from "./BackupLists";
import type { BackupNotification } from "../../services/backupApi";

// U-129 (ALV-N028 preflight, owner ruling 2026-12-13, Option A): backup alerts show known failure codes in plain words; the stored alert is unchanged.
describe("backupAlertInWords (U-129)", () => {
  it("replaces each known code and keeps the rest of the stored text", () => {
    expect(backupAlertInWords("Backup 1a2b FAILED (destination_unavailable): The backup destination is not available or not writable."))
      .toBe("Backup 1a2b FAILED (The backup destination is not available or not writable): The backup destination is not available or not writable.");
    expect(backupAlertInWords("Restore drill 9f FAILED (hash_mismatch).")).toContain("does not match the hash recorded");
  });
  it("leaves unknown codes, ids and ordinary words as stored", () => {
    for (const s of ["Backup 1a2b completed and was written to the configured destination.", "Backup 3c FAILED (some_new_code): x", "file a_b_c_destination_unavailable"])
      expect(backupAlertInWords(s)).toBe(s);
    expect(backupAlertInWords(null)).toBe("");
  });
});

describe("NotificationList (U-129)", () => {
  it("negative control: the stored raw code never reaches the screen and the alert object is not changed", () => {
    const stored = "Backup 1a2b FAILED (destination_unavailable): The backup destination is not available or not writable.";
    const n = { id: "n1", kind: "BackupFailed", message: stored, createdAtUtc: "2026-01-15T15:00:00Z", delivery: "Delivered" } as unknown as BackupNotification;
    const { container } = render(<NotificationList notifications={[n]} />);
    expect(container.textContent).not.toMatch(/destination_unavailable/);
    expect(container.textContent).toMatch(/BackupFailed: Backup 1a2b FAILED \(The backup destination is not available or not writable\)/);
    expect(n.message).toBe(stored);
  });
});
