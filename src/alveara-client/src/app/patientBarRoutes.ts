/**
 * ALV-N027 (N27-S3-03 F-034, N27-S3-04 F-035; owner decision N27-6: the patient bar is hidden by context). The shared patient bar belongs to patient work;
 * on administration, report and registration pages it is not shown, so a patient chosen earlier never appears beside unrelated work - and Register
 * patient never shows the previously selected patient. The patient in context is kept, not cleared: it returns on the next patient page.
 */
const HIDDEN_PREFIXES = ["/admin", "/reports", "/system-status", "/settings"];

export function showsPatientBar(pathname: string): boolean {
  if (pathname === "/patients/register" || pathname.startsWith("/patients/register/")) return false;
  return !HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
