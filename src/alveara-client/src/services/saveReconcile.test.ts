import { describe, expect, it, vi } from "vitest";
import { ApiError } from "./authApi";
import { classifySaveFailure, differingFields, reconcileSave, SaveConflictError, SaveNotConfirmedError } from "./saveReconcile";
import type { ReconcileSpec } from "./saveReconcile";

/** ALV-N034 (brief rev4 section 3, focused proof "client unit tests of the classifier and the compare rule"). Disposable data only. */
vi.spyOn(console, "warn").mockImplementation(() => undefined);

const stale = () => new ApiError(409, "concurrency_conflict", "changed", { error: "concurrency_conflict", entityType: "Practice", entityId: "x" });

describe("classifySaveFailure: every outcome row", () => {
  it.each([
    [new TypeError("Failed to fetch"), "unknown"],
    [new ApiError(500, "unknown_error", "x"), "unknown"],
    [new ApiError(503, "x", "x"), "unknown"],
    [new ApiError(400, "validation_failed", "x"), "refused"],
    [new ApiError(403, "forbidden", "x"), "refused"],
    [new ApiError(404, "not_found", "x"), "refused"],
    [new ApiError(409, "provider_inactive", "x"), "refused"],
    [new ApiError(409, "location_name_taken", "x"), "keyConflict"],
    [new ApiError(409, "operatory_name_taken", "x"), "keyConflict"],
    [new ApiError(409, "appointment_type_name_taken", "x"), "keyConflict"],
    [new ApiError(409, "provider_exists", "x"), "keyConflict"],
    [new ApiError(409, "username_taken", "x"), "keyConflict"],
    [stale(), "stale"],
  ])("%s -> %s", (err, expected) => expect(classifySaveFailure(err)).toBe(expected));
});

describe("differingFields: field-by-field equality", () => {
  it("equal values, blank vs null, and order of keys do not differ", () => {
    expect(differingFields({ name: "A", phone: "" }, { phone: null, name: "A", extra: 1 })).toEqual([]);
  });
  it("any different field is named; case counts", () => {
    expect(differingFields({ name: "Room 1", minutes: 30 }, { name: "room 1", minutes: 45 })).toEqual(["name", "minutes"]);
  });
});

function spec<T extends object>(kind: "create" | "update", rows: T[], submitted: Record<string, unknown>, find: (r: T[]) => T | undefined): ReconcileSpec<T> {
  return { kind, noun: "practice information", label: "Test Practice", submitted, reload: vi.fn().mockResolvedValue(rows), find };
}

describe("reconcileSave", () => {
  it("a definite answer is returned as-is and nothing is reloaded", async () => {
    const s = spec("create", [], { name: "A" }, () => undefined);
    await expect(reconcileSave(async () => "ok", s)).resolves.toBe("ok");
    expect(s.reload).not.toHaveBeenCalled();
  });

  it("a refusal is rethrown without a reload", async () => {
    const s = spec("create", [], { name: "A" }, () => undefined);
    const refused = new ApiError(400, "validation_failed", "bad");
    await expect(reconcileSave(() => Promise.reject(refused), s)).rejects.toBe(refused);
    expect(s.reload).not.toHaveBeenCalled();
  });

  it("stale PUT retry of a save that had in fact succeeded: confirmed save, with the new row version adopted", async () => {
    const saved = { name: "Test Practice", phone: "555", rowVersion: "v2" };
    const s = spec("update", [saved], { name: "Test Practice", phone: "555" }, (r) => r[0]);
    await expect(reconcileSave(() => Promise.reject(stale()), s)).resolves.toBe(saved);
  });

  it("PUT changed elsewhere: conflict with both values, never saved", async () => {
    const s = spec("update", [{ name: "Other Name", phone: "555" }], { name: "Test Practice", phone: "555" }, (r) => r[0]);
    const err = await reconcileSave(() => Promise.reject(stale()), s).catch((e) => e);
    expect(err).toBeInstanceOf(SaveConflictError);
    expect(err.message).toMatch(/^This practice information was changed elsewhere\. Nothing was overwritten\./);
    expect(err.differences).toEqual([{ field: "name", existing: "Other Name", yours: "Test Practice" }]);
  });

  it("create with a lost answer and no record: not confirmed (the retry is the first real write)", async () => {
    const s = spec<{ name: string }>("create", [], { name: "A" }, (r) => r.find((x) => x.name === "A"));
    await expect(reconcileSave(() => Promise.reject(new TypeError("Failed to fetch")), s)).rejects.toBeInstanceOf(SaveNotConfirmedError);
  });

  it("a reload that fails is reported as not confirmed, never as saved", async () => {
    const s = { ...spec("create", [], { name: "A" }, () => undefined), reload: vi.fn().mockRejectedValue(new TypeError("Failed to fetch")) };
    const err = await reconcileSave(() => Promise.reject(new TypeError("Failed to fetch")), s).catch((e) => e);
    expect(err).toBeInstanceOf(SaveNotConfirmedError);
    expect(err.message).toMatch(/Could not check whether/);
  });

  it("a key conflict on a record the reload cannot show keeps the server's own answer", async () => {
    const original = new ApiError(409, "location_name_taken", "taken");
    const s = spec("create", [], { name: "A" }, () => undefined);
    await expect(reconcileSave(() => Promise.reject(original), s)).rejects.toBe(original);
  });
});

describe("reconcileSave: a lost answer whose reload also fails stays pending", () => {
  it("the next Save retries the reload, sends no second write, and compares against the original submission", async () => {
    const pending = { current: new Map() };
    const save = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    const reload = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue([{ name: "Room 1" }]);
    const s = (name: string): ReconcileSpec<{ name: string }> => ({ kind: "create", noun: "operatory", label: name, submitted: { name }, reload, find: (r) => r.find((x) => x.name === "Room 1") });
    await expect(reconcileSave(save, s("Room 1"), pending)).rejects.toBeInstanceOf(SaveNotConfirmedError);
    await expect(reconcileSave(save, s("Room 1 edited"), pending)).rejects.toBeInstanceOf(SaveNotConfirmedError);   // still unknown
    await expect(reconcileSave(save, s("Room 1 edited"), pending)).resolves.toEqual({ name: "Room 1" });          // confirmed against the ORIGINAL
    expect(save).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(3);
    expect(pending.current.size).toBe(0);
  });
});
