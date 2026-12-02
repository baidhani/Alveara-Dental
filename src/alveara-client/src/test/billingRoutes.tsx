import type { ReactElement } from "react";
import { render, screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { BillingSection } from "../pages/billing/billingSections";
import { billingSectionPath } from "../pages/billing/billingSections";

/** The current address, drawn so a test can read where a link or a redirect took the person. */
function Where() {
  const location = useLocation();
  return <span hidden data-testid="billing-test-location">{location.pathname}</span>;   // a plain span: an <output> would add a second "status" role
}

/**
 * ALV-N027 slice 4 (D-09): renders a BillingPanel (or anything else under the Billing tab) at a Billing sub-tab's real address, inside the same route shape as
 * App.tsx (/patients/:patientId/billing/*), so sub-tab links, deep links and the unknown-address fallback work as in the product. `rest` names an address that
 * is not a sub-tab (for the fallback test).
 */
export function renderBillingPanel(ui: ReactElement, options: { patientId: string; section?: BillingSection; rest?: string }) {
  const path = options.rest !== undefined ? `billing/${options.rest}` : billingSectionPath(options.section ?? "account");
  return render(
    <MemoryRouter initialEntries={[`/patients/${options.patientId}/${path}`]}>
      <Routes>
        <Route path="/patients/:patientId/billing/*" element={<>{ui}<Where /></>} />
      </Routes>
    </MemoryRouter>,
  );
}

/** Opens a Billing sub-tab through its link, as a person would. */
export async function openBillingSection(ue: UserEvent, name: "Account" | "Procedures to bill" | "Statements & receipts" | "Timeline" | "Guarantor account") {
  await ue.click(screen.getByRole("tab", { name }));
}

/** The address the test router is at now. */
export const billingLocation = () => screen.getByTestId("billing-test-location").textContent;
