import type { PatientValues } from "../components/patientFields";
import type { PatientDetail } from "../services/patientsApi";

/** A patient's stored details as the field values the Details view shows and the edit form starts from (moved unchanged from PatientDetailsPanel). */
export const patientValuesOf = (p: PatientDetail): PatientValues => ({
  firstName: p.firstName, middleName: p.middleName ?? "", lastName: p.lastName, dateOfBirth: p.dateOfBirth, sex: p.sex ?? "",
  phone: p.phone, email: p.email ?? "", addressLine1: p.addressLine1, addressLine2: p.addressLine2 ?? "", city: p.city, state: p.state, postalCode: p.postalCode,
  country: p.country ?? "",
});
