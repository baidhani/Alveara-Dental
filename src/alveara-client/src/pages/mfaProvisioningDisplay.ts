/**
 * ALV-N030-C02 Stage 1 (brief 19.3 item 5): display helpers for the MFA enrolment screen. Pure; nothing here stores or sends the secret.
 */

/** The key in groups of four for reading and typing ("ABCD EFGH IJKL"). Display only: the copied value is the ungrouped key. */
export function groupKey(base32: string): string {
  const clean = base32.replace(/[\s=]/g, "").toUpperCase();
  return (clean.match(/.{1,4}/g) ?? []).join(" ");
}

/** The ungrouped key, as an authenticator expects it when pasted. */
export function copyableKey(base32: string): string {
  return base32.replace(/[\s=]/g, "").toUpperCase();
}

/** The issuer and account name carried in the provisioning link's label ("DentalKeep:username"), for manual entry. */
export function accountFromLink(otpauthUri: string): { issuer: string; account: string } | null {
  const match = /^otpauth:\/\/totp\/([^?]*)/.exec(otpauthUri);
  if (!match) return null;
  let label: string;
  try {
    label = decodeURIComponent(match[1]);
  } catch {
    return null;
  }
  const colon = label.indexOf(":");
  return colon < 0 ? { issuer: "", account: label } : { issuer: label.slice(0, colon), account: label.slice(colon + 1) };
}

/** The SVG as an <img> source. A data URL keeps the picture inert (an <img> never runs script) and needs no innerHTML. */
export function svgDataUrl(svg: string): string {
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
