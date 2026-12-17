import type { Page } from "@playwright/test";

/**
 * U-124 (ALV-N028 preflight, owner ruling 2026-12-13): the chain looks patients up the way the product does - the search term in the body of
 * POST /api/patients/search, never in the URL (the server refuses ?q= with 400 search_term_in_url). Returns the summary list.
 */
export async function searchPatients<T>(page: Page, q: string, includeInactive = false, take = 25): Promise<T[]> {
  const res = await page.request.post("/api/patients/search", { data: { q, includeInactive, take } });
  if (!res.ok()) throw new Error(`patient search failed: ${res.status()}`);
  return (await res.json()) as T[];
}
