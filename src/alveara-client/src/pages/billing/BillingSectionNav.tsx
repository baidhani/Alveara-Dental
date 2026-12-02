import { Link } from "react-router-dom";
import { BILLING_SECTIONS, billingSectionPath } from "./billingSections";
import type { BillingSection } from "./billingSections";

interface Props {
  patientId: string;
  current: BillingSection;
  /** Whether the Guarantor account sub-tab is offered (slice 4 N27-S4-03); every other sub-tab is always offered. */
  showGuarantor: boolean;
}

/** ALV-N027 slice 4 (D-09): the row of Billing sub-tabs, drawn like the workspace's own sub-tabs; each is a link to its own address. */
export function BillingSectionNav({ patientId, current, showGuarantor }: Props) {
  return (
    <nav aria-label="Billing sections">
      <div className="alv-workspace__subtabs alv-tabs alv-bill__sections" role="tablist" aria-label="Billing sections">
        {BILLING_SECTIONS.filter((s) => s.id !== "guarantor" || showGuarantor).map((s) => {
          const selected = s.id === current;
          return (
            <Link key={s.id} role="tab" aria-selected={selected} aria-current={selected ? "page" : undefined}
              className={`alv-tab alv-workspace__tab${selected ? " alv-workspace__tab--active" : ""}`}
              to={`/patients/${patientId}/${billingSectionPath(s.id)}`}>
              {s.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
