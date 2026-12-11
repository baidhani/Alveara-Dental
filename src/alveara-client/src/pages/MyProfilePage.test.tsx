import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MyProfilePage } from "./MyProfilePage";

/** ALV-N035 (D-N35-7): the signed-in person's own profile, read-only; a sign-in with no profile is told so; a failure is shown. */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
afterEach(() => vi.unstubAllGlobals());

function stub(answer: () => Response) {
  vi.stubGlobal("fetch", vi.fn().mockImplementation(() => Promise.resolve(answer())));
}

describe("MyProfilePage", () => {
  it("shows the profile read-only, with what is still to complete", async () => {
    stub(() => json({ id: "s1", displayName: "Pat Lee", firstName: "Pat", middleInitial: null, lastName: "Lee", jobTitle: "Hygienist", hasPhoto: false,
      missingFields: ["phone"], private: { phone: null, email: "pat@example.test" } }));
    render(<MyProfilePage />);
    expect(await screen.findByText("Pat Lee")).toBeInTheDocument();
    expect(screen.getByText("pat@example.test")).toBeInTheDocument();
    expect(screen.getByText(/To complete: phone/)).toBeInTheDocument();
    expect(screen.getByText("No photo.")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("a sign-in without a staff profile is told so", async () => {
    stub(() => json({ error: "no_staff_profile", message: "No staff profile." }, 404));
    render(<MyProfilePage />);
    expect(await screen.findByText("This sign-in has no staff profile.")).toBeInTheDocument();
  });

  it("a server failure is shown, not hidden", async () => {
    stub(() => json({ error: "internal_error", message: "x" }, 500));
    render(<MyProfilePage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be loaded");
  });
});
