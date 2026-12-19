import type { ReactNode } from "react";
import { useDemographicOptions } from "./useDemographicOptions";
import type { PatientValues } from "./patientFields";
import { formatDateOnly } from "./dateOnly";
import { useDateFormat } from "../time/dateFormat";

/** ALV-N039 (U-101): an empty value is shown as a dash; screen readers hear "Not recorded" instead. */
export const NOT_RECORDED = "Not recorded";
const MISSING = null;
type Value = string | typeof MISSING;
interface Fact {
  label: string;
  value: Value;
  /** takes a whole row of the card (the address lines) */
  wide?: boolean;
  /** starts a new row on a wide card (Sex, under the name) */
  rowStart?: boolean;
}

/**
 * ALV-N027 S3-11 (A4 R03 F6, row 12): the same patient fields PatientFieldsForm edits, read-only. Labels are the form's labels without the "required"
 * mark (nothing is entered here); Sex reads "Not specified", as the form's own empty choice; Country and a US state show their names, as the form's lists do.
 * ALV-N039 (U-101, owner 2026-12-19): two cards, "Personal details" (First name · Middle · Last name, then Sex · Date of birth) and "Contact details"
 * (Phone · Email, the address lines, City · State, Postal code · Country; long values wrap). An empty optional value shows "—" with "Not recorded" for screen readers.
 * ALV-N039 addendum R04: `personalFooter` (the Patient status section, when the caller may show it) is placed below the personal fields, after a divider.
 */
export function PatientFieldsView({ values, personalFooter }: { values: PatientValues; personalFooter?: ReactNode }) {
  useDateFormat();
  const options = useDemographicOptions();
  const country = values.country || options.defaultCountry;
  const countryName = options.countries.find((c) => c.code === country)?.name ?? country;
  const us = country === "US" ? options.usStates.find((s) => s.code === values.state) : undefined;
  const text = (v: string | undefined): Value => (v && v.trim() !== "" ? v : MISSING);

  const personal: Fact[] = [
    { label: "First name", value: text(values.firstName) },
    { label: "Middle", value: text(values.middleName) },
    { label: "Last name", value: text(values.lastName) },
    { label: "Sex", value: values.sex ? values.sex : "Not specified", rowStart: true },
    { label: "Date of birth", value: text(values.dateOfBirth ? formatDateOnly(values.dateOfBirth) : values.dateOfBirth) },   // ALV-N027 slice 8 step 3c
  ];
  const contact: Fact[] = [
    { label: "Phone", value: text(values.phone) },
    { label: "Email", value: text(values.email) },
    { label: "Address", value: text(values.addressLine1), wide: true },
    { label: "Address line 2", value: text(values.addressLine2), wide: true },
    { label: "City", value: text(values.city) },
    { label: country === "US" ? "State" : "State / Province / Region", value: us ? `${us.name} (${us.code})` : text(values.state) },
    { label: "Postal code", value: text(values.postalCode) },
    { label: "Country", value: text(countryName) },
  ];

  const cards: [string, string, Fact[]][] = [["Personal details", "personal", personal], ["Contact details", "contact", contact]];
  return (
    <div className="alv-details-cards">
      {cards.map(([title, kind, facts]) => (
        <section key={title} className={`alv-details-card alv-details-card--${kind}`} aria-label={title}>
          <h3 className="alv-workspace__subtitle">{title}</h3>
          <dl className="alv-workspace__facts">
            {facts.map((f) => (
              <div key={f.label} className={[f.wide && "alv-details-fact--wide", f.rowStart && "alv-details-fact--row-start"].filter(Boolean).join(" ") || undefined}>
                <dt>{f.label}</dt>
                <dd>
                  {f.value ?? (
                    <>
                      <span aria-hidden="true">—</span>
                      <span className="visually-hidden">{NOT_RECORDED}</span>
                    </>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          {kind === "personal" && personalFooter && <div className="alv-details-card__footer">{personalFooter}</div>}
        </section>
      ))}
    </div>
  );
}
