import { describe, it, expect, vi, afterEach } from "vitest";
import { ApiError } from "./authApi";
import { mfaActionErrorMessage, reissueMfaRecoveryCode, resetAccountMfa, verifyMfaRecovery, verifyOutcome } from "./mfaRecoveryApi";

// ALV-N033 (brief 5, 6 and 7): the request shapes and the error mapping. Stable server codes win over the "server unreachable" reading, because
// admin_guard_busy and mfa_recovery_unavailable are 503s the server decided.

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const INPUT = { currentPassword: "pw", mfaCode: "123456", reasonCode: "DeviceLostOrStolen", verificationMethod: "InPersonPhotoId" };

describe("requests", () => {
  it("reset, reissue and verify post to their routes with the CSRF header and the exact bodies", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      if (String(url).includes("csrf-token")) return Promise.resolve(jsonResponse({ token: "tok" }));
      if (String(url).includes("/mfa/reset")) return Promise.resolve(jsonResponse({ changed: true, recoveryCode: "K7MP-V4TX-9RDC", expiresAtUtc: "2026-12-10T12:00:00Z" }));
      if (String(url).includes("/reissue")) return Promise.resolve(jsonResponse({ recoveryCode: "AAAA-BBBB-CCCC", expiresAtUtc: "2026-12-10T12:00:00Z" }));
      return Promise.resolve(jsonResponse({ verified: true }));
    }));

    expect(await resetAccountMfa("abc", INPUT)).toEqual({ changed: true, recoveryCode: "K7MP-V4TX-9RDC", expiresAtUtc: "2026-12-10T12:00:00Z" });
    expect((await reissueMfaRecoveryCode("abc", INPUT)).recoveryCode).toBe("AAAA-BBBB-CCCC");
    await verifyMfaRecovery("K7MP-V4TX-9RDC");

    const posts = calls.filter((c) => c.init?.method === "POST");
    expect(posts.map((c) => c.url)).toEqual(["/api/auth/abc/mfa/reset", "/api/auth/abc/mfa/recovery/reissue", "/api/auth/mfa/recovery/verify"]);
    for (const p of posts) expect((p.init!.headers as Record<string, string>)["X-CSRF-Token"]).toBe("tok");
    expect(JSON.parse(String(posts[0].init!.body))).toEqual(INPUT);
    expect(JSON.parse(String(posts[2].init!.body))).toEqual({ code: "K7MP-V4TX-9RDC" });
    // nothing reaches the URL but the account id
    for (const c of calls) expect(c.url).not.toMatch(/K7MP|pw|123456/);
  });
});

describe("mfaActionErrorMessage", () => {
  it.each([
    [400, "invalid_current_password", "Your password was not accepted."],
    [403, "mfa_required", "Enter the current code from your authenticator app."],
    [403, "invalid_mfa_code", "That authenticator code is not correct. Recovery codes are not accepted here."],
    [423, "account_locked", "Too many failed attempts. Your account is locked for now; try again later."],
    [403, "actor_mfa_required", "Set up your own authenticator app before you reset another account's MFA."],
    [409, "mfa_not_enabled", "This account has no active authenticator to reset. Nothing was changed."],
    [409, "mfa_recovery_not_required", "This account is no longer in MFA recovery. Nothing was changed. Close this and check the list."],
    [503, "admin_guard_busy", "Another administrator change is in progress. Nothing was changed. Try again in a moment."],
    [404, "account_not_found", "This account no longer exists. Close this and check the list."],
  ])("%i %s", (status, code, text) => expect(mfaActionErrorMessage(new ApiError(status, code, "x"))).toBe(text));

  it("names each target rule", () => {
    const rule = (r: string) => mfaActionErrorMessage(new ApiError(403, "account_target_not_allowed", "x", { rule: r }));
    expect(rule("self_mfa_reset")).toBe("You cannot reset your own MFA here.");
    expect(rule("deployment_administrator_console_recovery_only")).toBe("The Deployment Administrator's MFA can only be recovered at the server console.");
    expect(rule("mfa_reset_requires_deployment_administrator")).toBe("Only the Deployment Administrator can reset MFA for an Administrator or the Practice Owner.");
    expect(rule("unknown")).toBe("You cannot reset MFA for this account.");
  });

  it("a permission refusal without a known code, and an unreachable server whose result is unknown", () => {
    expect(mfaActionErrorMessage(new ApiError(403, "permission_denied", "x"))).toBe("You do not have permission to reset MFA.");
    expect(mfaActionErrorMessage(new TypeError("Failed to fetch"))).toMatch(/result is not known/);
    expect(mfaActionErrorMessage(new ApiError(502, "unknown_error", "x"))).toMatch(/result is not known/);
  });
});

describe("verifyOutcome", () => {
  it.each([
    ["mfa_recovery_code_invalid", 400, /not correct.*five wrong attempts/],
    ["mfa_recovery_expired", 410, /has expired\. Ask your administrator for a new code/],
    ["mfa_recovery_not_pending", 409, /can no longer be used here.*another session.*new code/],
    ["mfa_recovery_unavailable", 503, /^Recovery could not be completed right now\. Try again in a moment\. If your code is no longer accepted, ask your administrator for a new code\.$/],
  ])("%s", (code, status, text) => {
    const outcome = verifyOutcome(new ApiError(status, code, "x"));
    expect(outcome.kind).toBe("message");
    if (outcome.kind === "message") expect(outcome.text).toMatch(text);
  });

  it("re-reads the identity when the session is no longer held by the recovery gate", () => {
    expect(verifyOutcome(new ApiError(409, "mfa_recovery_not_required", "x"))).toEqual({ kind: "refresh" });
    expect(verifyOutcome(new ApiError(403, "password_change_required", "x"))).toEqual({ kind: "refresh" });
  });

  it("a 503 never claims the code still works", () => {
    const outcome = verifyOutcome(new ApiError(503, "mfa_recovery_unavailable", "x"));
    expect(outcome.kind === "message" && outcome.text).not.toMatch(/still works/);
  });

  it("an unreachable server", () => {
    const outcome = verifyOutcome(new TypeError("Failed to fetch"));
    expect(outcome.kind === "message" && outcome.text).toMatch(/did not answer/);
  });
});
