import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { MfaSettingsPage } from "./MfaSettingsPage";
import { AuthProvider } from "../contexts/AuthContext";
import { signedInSession } from "../test/signedInSession";
import { accountFromLink, copyableKey, groupKey, svgDataUrl } from "./mfaProvisioningDisplay";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29"><rect x="0" y="0" width="29" height="29" fill="#ffffff"/><path fill="#000000" d="M4 4h7v1h-7z"/></svg>';
const LINK = "otpauth://totp/DentalKeep:dr%20zo%C3%AB%40clinic?secret=ABCDEFGHIJKLMNOP&issuer=DentalKeep&algorithm=SHA1&digits=6&period=30";

function enrollment(secret = "ABCDEFGHIJKLMNOP", recoveryCodes = ["AAAA1111", "BBBB2222"]) {
  return { base32Secret: secret, otpauthUri: LINK, qrSvg: SVG, recoveryCodes };
}

function stubApi(enrollHandler: (init?: RequestInit) => Response) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.includes("/api/auth/permissions")) return Promise.resolve(jsonResponse(signedInSession({ role: "Dentist", permissions: [] })));
      if (u.includes("/api/auth/csrf-token")) return Promise.resolve(jsonResponse({ token: "tok" }));
      if (u.includes("/api/auth/mfa/enroll") && init?.method === "POST") return Promise.resolve(enrollHandler(init));
      return Promise.resolve(jsonResponse({}));
    })
  );
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <MfaSettingsPage />
      </AuthProvider>
    </MemoryRouter>
  );
}

// userEvent.setup() installs its own clipboard on navigator, so a test clipboard must be put in place after it (undefined = no clipboard API at all).
async function startEnrollment(clipboard?: { writeText: (text: string) => Promise<void> } | "none") {
  renderPage();
  const user = userEvent.setup();
  if (clipboard !== undefined)
    Object.defineProperty(navigator, "clipboard", { value: clipboard === "none" ? undefined : clipboard, configurable: true });
  await waitFor(() => expect(screen.getByRole("button", { name: "Set up an authenticator app" })).toBeInTheDocument());
  await user.click(screen.getByRole("button", { name: "Set up an authenticator app" }));
  await waitFor(() => expect(screen.getByTestId("mfa-secret")).toBeInTheDocument());
  return user;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("MfaSettingsPage", () => {
  it("shows the secret and recovery codes after starting enrollment, inert until confirmed", async () => {
    stubApi(() => jsonResponse(enrollment()));
    await startEnrollment();
    expect(screen.getByTestId("mfa-secret")).toHaveTextContent("ABCD EFGH IJKL MNOP");
    expect(screen.getByTestId("mfa-recovery-codes")).toHaveTextContent("AAAA1111");
  });

  it("asks for the current password before replacing an already-active factor", async () => {
    stubApi((init) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      return body.currentPassword ? jsonResponse(enrollment("SECRETKEY", [])) : jsonResponse({ error: "current_password_required" }, 400);
    });
    renderPage();
    const user = userEvent.setup();
    await waitFor(() => expect(screen.getByRole("button", { name: "Set up an authenticator app" })).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Set up an authenticator app" }));

    await waitFor(() => expect(screen.getByLabelText("Current password")).toBeInTheDocument());
    await user.type(screen.getByLabelText("Current password"), "my-password");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => expect(screen.getByTestId("mfa-secret")).toHaveTextContent("SECR ETKE Y"));
  });

  // ---------- S47 (ALV-N030-C02) ----------

  it("S47: shows the QR picture with its alternative text, the corrected wording, and the issuer and account", async () => {
    stubApi(() => jsonResponse(enrollment()));
    await startEnrollment();

    const img = screen.getByRole("img", { name: "QR code for your authenticator app" });
    expect(img).toHaveAttribute("src", svgDataUrl(SVG));
    expect(img.getAttribute("src")).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
    expect(screen.getByText(/Scan this QR code with your authenticator app\. If you cannot scan it, type the key below\./)).toBeInTheDocument();
    expect(screen.queryByText(/Scan this into your authenticator app/)).not.toBeInTheDocument();
    expect(screen.getByTestId("mfa-account")).toHaveTextContent("IssuerDentalKeep");
    expect(screen.getByTestId("mfa-account")).toHaveTextContent("Accountdr zoë@clinic");
  });

  it("S47: Copy key copies the ungrouped key and says so", async () => {
    stubApi(() => jsonResponse(enrollment()));
    const writeText = vi.fn().mockResolvedValue(undefined);
    const user = await startEnrollment({ writeText });

    await user.click(screen.getByRole("button", { name: "Copy key" }));
    await waitFor(() => expect(screen.getByTestId("mfa-copy-message")).toHaveTextContent("Key copied"));
    expect(writeText).toHaveBeenCalledWith("ABCDEFGHIJKLMNOP");
    expect(screen.getByRole("status")).toHaveTextContent("Key copied");
  });

  it("S47: a blocked clipboard gives an explicit instruction, never silence", async () => {
    stubApi(() => jsonResponse(enrollment()));
    const user = await startEnrollment({ writeText: vi.fn().mockRejectedValue(new Error("denied")) });

    await user.click(screen.getByRole("button", { name: "Copy key" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Could not copy. Select the key and copy it yourself."));
  });

  it("S47: no clipboard API at all gives the same explicit instruction", async () => {
    stubApi(() => jsonResponse(enrollment()));
    const user = await startEnrollment("none");

    await user.click(screen.getByRole("button", { name: "Copy key" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Could not copy. Select the key and copy it yourself."));
  });

  it("S47: nothing secret is written to browser storage", async () => {
    stubApi(() => jsonResponse(enrollment()));
    const setLocal = vi.spyOn(Storage.prototype, "setItem");
    await startEnrollment();
    for (const call of setLocal.mock.calls) {
      expect(String(call[1])).not.toContain("ABCDEFGHIJKLMNOP");
      expect(String(call[1])).not.toContain("otpauth");
    }
  });
});

describe("mfaProvisioningDisplay", () => {
  it("groups the key in fours for display and copies it without spaces or padding", () => {
    expect(groupKey("abcdefghijklmnopqr==")).toBe("ABCD EFGH IJKL MNOP QR");
    expect(copyableKey("ABCD EFGH ==")).toBe("ABCDEFGH");
    expect(groupKey("")).toBe("");
  });

  it("reads the issuer and account from the link label, and refuses a malformed link", () => {
    expect(accountFromLink(LINK)).toEqual({ issuer: "DentalKeep", account: "dr zoë@clinic" });
    expect(accountFromLink("https://example.test/")).toBeNull();
    expect(accountFromLink("otpauth://totp/%E0%A4%A?secret=X")).toBeNull();
  });
});
