import { useDemographicOptions } from "./useDemographicOptions";
import type { PatientValues } from "./patientFields";
import { formatDateOnly } from "./dateOnly";
import { useDateFormat } from "../time/dateFormat";

const NOT_RECORDED = "Not recorded";

/**
 * ALV-N027 S3-11 (A4 R03 F6, row 12): the same patient fields PatientFieldsForm edits, read-only, in the same two groups and order. Labels are the form's
 * labels without the "required" mark (nothing is entered here). An empty optional field reads "Not recorded"; Sex reads "Not specified", as the form's
 * own empty choice; Country and a US state show their names, as the form's lists do.
 */
export function PatientFieldsView({ values }: { values: PatientValues }) {
  useDateFormat();
  const options = useDemographicOptions();
  const country = values.country || options.defaultCountry;
  const countryName = options.countries.find((c) => c.code === country)?.name ?? country;
  const us = country === "US" ? options.usStates.find((s) => s.code === values.state) : undefined;
  const text = (v: string | undefined) => (v && v.trim() !== "" ? v : NOT_RECORDED);

  const demographics: [string, string][] = [
    ["First name", text(values.firstName)],
    ["Middle name", text(values.middleName)],
    ["Last name", text(values.lastName)],
    ["Date of birth", text(values.dateOfBirth ? formatDateOnly(values.dateOfBirth) : values.dateOfBirth)],   // ALV-N027 slice 8 step 3c
    ["Sex", values.sex ? values.sex : "Not specified"],
  ];
  const contact: [string, string][] = [
    ["Phone", text(values.phone)],
    ["Email", text(values.email)],
    ["Address", text(values.addressLine1)],
    ["Address line 2", text(values.addressLine2)],
    ["City", text(values.city)],
    ["Country", text(countryName)],
    [country === "US" ? "State" : "State / Province / Region", us ? `${us.name} (${us.code})` : text(values.state)],
    ["Postal code", text(values.postalCode)],
  ];

  return (
    <>
      {([["Demographics", demographics], ["Contact details", contact]] as const).map(([title, rows]) => (
        <section key={title} className="alv-patient-fields" aria-label={title}>
          <h3 className="alv-workspace__subtitle">{title}</h3>
          <dl className="alv-workspace__facts">
            {rows.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </>
  );
}
