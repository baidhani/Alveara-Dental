import { describe, it, expect } from "vitest";
import { ApiError } from "../../services/authApi";
import { explainRefusal } from "./explainRefusal";

/**
 * ALV-N027 S3-11 F3a, owner-approved F3 exception (2026-11-29): a NEW booking - on the Calendar and the Schedule page alike, one shared form - gets booking wording for a
 * refused permission and for a reused save key; a change to an existing appointment keeps its own wording.
 */
describe("explainRefusal: booking wording (owner-approved F3 exception)", () => {
  it("says the role may not book, for a booking, and may not change, for a change", async () => {
    const denied = new ApiError(403, "forbidden", "Forbidden");
    expect(await explainRefusal(denied, {}, "book")).toEqual(["Your role is not allowed to book appointments."]);
    expect(await explainRefusal(denied, {}, "change")).toEqual(["Your role is not allowed to change appointments."]);
  });

  it("tells the person to open the form again when a save key was already used for another booking, and that nothing was booked", async () => {
    const reused = new ApiError(409, "idempotency_key_reused", "Idempotency key reused");
    expect(await explainRefusal(reused, {}, "book")).toEqual(["That request was already used for a different appointment. Close the form, open it again and try again.", "Nothing was booked."]);
    expect(await explainRefusal(reused, {}, "change")).toEqual(["Idempotency key reused"]);
  });
});
